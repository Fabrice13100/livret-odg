/* ==========================================================================
   Concepteur MSP : synchronisation avec le stockage central (Cloudflare D1, API /api/sync), commune à la version web et au mobile
   Principe : le localStorage de l'appareil reste le CACHE LOCAL (l'application fonctionne hors connexion, comme avant) ; ce module
   le recopie vers le serveur et inversement.
   - Documents synchronisés : listes de stagiaires (« liste:FORMATION|CODE »), listes intégrées masquées (« masquees »),
     saisies d'évaluation d'un stagiaire (« saisie:FORMATION|CODE|IDENTIFIANT », même contenu que la sauvegarde automatique v2).
     Les fiches MSP (bibliothèque) ne sont PAS concernées : elles restent publiées par js/data-fiches.js.
   - File d'envoi : calculée à partir du cache local (document modifié ou supprimé depuis la dernière synchronisation), donc conservée
     après fermeture de l'application. Elle part dès que la connexion est disponible (au démarrage, au retour en ligne, au retour dans
     l'application, toutes les 60 s, 1,5 s après une modification).
   - Conflit (dernière écriture gagne, par document) : le serveur accepte une écriture si l'appareil connaissait sa dernière révision
     ou si la modification est plus récente (horloge de l'appareil). Dans le cas contraire, l'appareil adopte la version du serveur.
     La version écartée, de l'un ou l'autre côté, est gardée dans le journal des conflits (concepteur_msp.synchro.conflits, 10 au plus).
     Le stagiaire ouvert à l'écran n'est jamais remplacé en cours de saisie : sa version locale est envoyée, celle du serveur est journalisée.
   - Sécurité : tout ce qui vient du serveur est revalidé avant d'être écrit (MSP.listes pour les listes, forme et taille pour les saisies).
   Dépend de : listes.js (MSP.listes.pourSynchro, appliquerDistante). Ne dépend d'aucun autre module.
   ========================================================================== */
(function (MSP) {
  'use strict';

  var URL_API = '/api/sync';
  var CLE_ETAT = 'concepteur_msp.synchro';
  var CLE_CONFLITS = 'concepteur_msp.synchro.conflits';
  var PREFIXE_AUTOSAVE = 'concepteur_msp.autosave.';
  var DELAI_MODIF = 1500;          // regroupement des modifications avant envoi (ms)
  var PERIODE = 60000;             // contrôle périodique (ms)
  var DELAI_RESEAU = 20000;
  var MAX_DOC = 900 * 1024;        // identique au serveur
  var MAX_OPS = 50;
  var MAX_CONFLITS = 10;
  var RE_SIGLE = /^[A-Z0-9_-]{1,20}$/;
  var RE_CODE = /^[A-Za-z0-9_-]{1,40}$/;
  var RE_CLE_LISTE = /^liste:([A-Z0-9_-]{1,20})\|([A-Za-z0-9_-]{1,40})$/;
  var RE_CLE_SAISIE = /^saisie:([A-Z0-9_-]{1,20})\|([A-Za-z0-9_-]{1,40})\|([^\u0000-\u001f]{1,160})$/;

  /* etat.base[cle] = { rev, h, supprime? } : révision du serveur connue et empreinte du contenu local à ce moment-là.
     etat.differes[cle] = document reçu du serveur mais non appliqué parce que le stagiaire est ouvert à l'écran (appliqué après sa fermeture) */
  var etat = { v: 1, seq: 0, base: {}, differes: {} };
  var st = { statut: 'inactif', detail: '', derniere: '', attente: 0, conflits: 0, enCours: false, relance: false };
  var ecouteurs = { etat: [], maj: [], conflit: [] };
  var cleOuverte = function () { return ''; };
  var minuteurs = { modif: 0, periode: 0 };
  var demarre = false;
  var lectureSeule = {};           // types de documents jamais envoyés par cet appareil (le serveur fait foi) : { liste: true, masquees: true }

  /* ----- Utilitaires ----- */
  function hash(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16) + '.' + s.length;
  }
  function parse(s) { try { return JSON.parse(s); } catch { return null; } }
  function cleSaisie(f, c, id) { return 'saisie:' + f + '|' + c + '|' + id; }
  function cleListe(f, c) { return 'liste:' + f + '|' + c; }
  function cleLocale(cle) {                                  // « saisie:F|C|id » -> clé localStorage de la sauvegarde automatique
    var m = RE_CLE_SAISIE.exec(cle);
    return m ? PREFIXE_AUTOSAVE + m[1] + '.' + m[2] + '.' + m[3] : '';
  }
  function canonListe(l) {                                   // ordre des champs fixe : même texte sur tous les appareils
    var o = {
      formation: l.formation, libelle: l.libelle, code: l.code, creeLe: l.creeLe || '',
      stagiaires: l.stagiaires.map(function (s) { return { grade: s.grade, prenom: s.prenom, nom: s.nom }; })
    };
    if (l.masquee) o.masquee = true;                         // liste importée masquée ; champ absent si visible (texte des autres listes inchangé)
    return o;
  }
  function emettre(type, arg) { ecouteurs[type].forEach(function (f) { try { f(arg); } catch { /* un écouteur défaillant n'arrête pas la synchronisation */ } }); }

  /* ----- État persistant ----- */
  function chargerEtat() {
    var o = parse((function () { try { return localStorage.getItem(CLE_ETAT); } catch { return null; } })());
    etat = { v: 1, seq: 0, base: {}, differes: {} };
    if (!o || o.v !== 1 || typeof o.seq !== 'number' || !o.base || typeof o.base !== 'object') return;
    etat.seq = Math.max(0, o.seq | 0);
    Object.keys(o.base).forEach(function (k) {
      var b = o.base[k];
      if (b && typeof b.rev === 'number' && typeof b.h === 'string') etat.base[k] = { rev: b.rev, h: b.h, supprime: b.supprime === true };
    });
    if (o.differes && typeof o.differes === 'object') {
      Object.keys(o.differes).forEach(function (k) {
        var d = o.differes[k];
        if (d && d.cle === k && typeof d.rev === 'number' && typeof d.enregistreLe === 'string' && (d.valeur === null || typeof d.valeur === 'string')) etat.differes[k] = d;
      });
    }
  }
  function ecrireEtat() { try { localStorage.setItem(CLE_ETAT, JSON.stringify(etat)); } catch { /* stockage plein : la synchronisation reprendra à zéro au prochain démarrage */ } }

  /* ----- Journal des conflits ----- */
  function journaliser(cle, source, brut) {
    if (typeof brut !== 'string') return;
    var j = parse((function () { try { return localStorage.getItem(CLE_CONFLITS); } catch { return null; } })());
    if (!Array.isArray(j)) j = [];
    j.push({ cle: cle, source: source, le: new Date().toISOString(), valeur: brut.slice(0, MAX_DOC) });
    j = j.slice(-MAX_CONFLITS);
    try { localStorage.setItem(CLE_CONFLITS, JSON.stringify(j)); } catch { /* quota : le conflit reste signalé */ }
    st.conflits = j.length;
    emettre('conflit', { cle: cle, source: source });
  }
  function compterConflits() {
    var j = parse((function () { try { return localStorage.getItem(CLE_CONFLITS); } catch { return null; } })());
    st.conflits = Array.isArray(j) ? j.length : 0;
  }

  /* ----- Instantané du cache local : cle -> { type, brut, h, quand } ----- */
  function instantane() {
    var res = {};
    var L = MSP.listes && MSP.listes.pourSynchro ? MSP.listes.pourSynchro() : null;
    if (L) {
      L.listes.forEach(function (l) {
        var brut = JSON.stringify(canonListe(l));
        res[cleListe(l.formation, l.code)] = { type: 'liste', brut: brut, h: hash(brut), quand: 0 };
      });
      var m = L.masquees.slice().sort();
      var bm = etat.base.masquees;
      if (m.length || (bm && !bm.supprime)) { var bs = JSON.stringify(m); res.masquees = { type: 'masquees', brut: bs, h: hash(bs), quand: 0 }; }
    }
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf(PREFIXE_AUTOSAVE) !== 0) continue;
        var reste = k.slice(PREFIXE_AUTOSAVE.length);
        var p1 = reste.indexOf('.'), p2 = p1 < 0 ? -1 : reste.indexOf('.', p1 + 1);
        if (p2 < 0) continue;
        var f = reste.slice(0, p1), c = reste.slice(p1 + 1, p2), id = reste.slice(p2 + 1);
        if (!RE_SIGLE.test(f) || !RE_CODE.test(c) || !id || id.length > 160) continue;
        var brutS = localStorage.getItem(k);
        if (!brutS || brutS.length > MAX_DOC) continue;
        var o = parse(brutS);
        if (!o || o.v !== 2 || !Array.isArray(o.saisies)) continue;      // v1 (anciennes sauvegardes) : non synchronisée
        var t = Date.parse(o.enregistreLe);
        res[cleSaisie(f, c, id)] = { type: 'saisie', brut: brutS, h: hash(brutS), quand: isNaN(t) ? 0 : t };
      }
    } catch { /* stockage indisponible : aucune saisie à synchroniser */ }
    return res;
  }

  /* ----- Écriture locale d'un document reçu (revalidé). Renvoie le nouvel instantané du document, null si supprimé, undefined si refusé ----- */
  function appliquerLocal(cle, valeurBrute, supprime) {
    var mL = RE_CLE_LISTE.exec(cle), mS = RE_CLE_SAISIE.exec(cle);
    if (mL) {
      if (supprime) return MSP.listes.appliquerDistante({ retirer: [mL[1], mL[2]] }) ? null : undefined;
      var l = parse(valeurBrute);
      if (!l || l.formation !== mL[1] || l.code !== mL[2] || !MSP.listes.appliquerDistante({ liste: l })) return undefined;
      var loc = MSP.listes.pourSynchro().listes.filter(function (x) { return x.formation === mL[1] && x.code === mL[2]; })[0];
      return loc ? JSON.stringify(canonListe(loc)) : undefined;
    }
    if (cle === 'masquees') {
      if (supprime) return MSP.listes.appliquerDistante({ masquees: [] }) ? JSON.stringify([]) : undefined;
      var a = parse(valeurBrute);
      if (!Array.isArray(a) || !MSP.listes.appliquerDistante({ masquees: a })) return undefined;
      return JSON.stringify(MSP.listes.pourSynchro().masquees.slice().sort());
    }
    if (mS) {
      var k = cleLocale(cle);
      try {
        if (supprime) { localStorage.removeItem(k); return null; }
        var o = parse(valeurBrute);
        if (!o || o.v !== 2 || !Array.isArray(o.saisies) || o.saisies.length > 300 || typeof o.enregistreLe !== 'string' || valeurBrute.length > MAX_DOC) return undefined;
        localStorage.setItem(k, valeurBrute);
        return valeurBrute;
      } catch { return undefined; }
    }
    return undefined;
  }

  /* ----- Réception d'un document du serveur ----- */
  function typeDeCle(cle) { return cle === 'masquees' ? 'masquees' : (RE_CLE_LISTE.test(cle) ? 'liste' : (RE_CLE_SAISIE.test(cle) ? 'saisie' : '')); }

  /* forceServeur : le serveur a déjà tranché en sa faveur (réponse « conflit » à un envoi).
     Règles, dans l'ordre :
     1. révision déjà connue (dont l'écho de nos envois) : rien ;
     2. type en lecture seule (listes sur le mobile) : le serveur fait foi ;
     3. stagiaire ouvert à l'écran et non modifié : réception différée (jamais de remplacement sous les yeux de l'évaluateur) ;
     4. document modifié localement : dernière écriture gagne (forceServeur ou date plus récente côté serveur), la version perdante est journalisée ;
     5. sinon : le document du serveur est appliqué. */
  function recevoir(d, loc, forceServeur, majs) {
    var cle = d.cle, type = typeDeCle(cle);
    if (!type) return;
    var b = etat.base[cle], l = loc[cle];
    if (b && b.rev >= d.rev) { delete etat.differes[cle]; return; }
    var sale = l ? (!b || b.supprime || b.h !== l.h) : !!(b && !b.supprime);   // modifié (ou supprimé) localement depuis la dernière synchronisation
    var verrou = cle === cleOuverte();
    var tr = Date.parse(d.enregistreLe); if (isNaN(tr)) tr = 0;
    var tl = l ? (l.quand || Date.now()) : Date.now();

    if (lectureSeule[type]) { sale = false; verrou = false; }
    else if (verrou && !sale) { etat.differes[cle] = d; return; }

    var distantGagne = !verrou && (!sale || forceServeur || tr > tl);
    delete etat.differes[cle];
    if (!distantGagne) {
      /* Version locale conservée : envoyée avec la révision du serveur pour base ; la version du serveur est journalisée */
      if (!d.supprime) journaliser(cle, 'distant', d.valeur);
      etat.base[cle] = { rev: d.rev, h: b ? b.h : '', supprime: b ? b.supprime : false };
      return;
    }
    if (sale && l) journaliser(cle, 'local', l.brut);
    var apres = appliquerLocal(cle, d.valeur, !!d.supprime);
    if (apres === undefined) return;                                      // refusé à la validation : ignoré
    if (apres === null) etat.base[cle] = { rev: d.rev, h: '', supprime: true };
    else etat.base[cle] = { rev: d.rev, h: hash(apres), supprime: false };
    majs.push(cle);
  }

  /* Réceptions différées dont le stagiaire n'est plus ouvert (ou a été modifié depuis : résolution de conflit) */
  function traiterDifferes(majs) {
    var cles = Object.keys(etat.differes);
    if (!cles.length) return;
    var loc = instantane();
    cles.forEach(function (cle) { recevoir(etat.differes[cle], loc, false, majs); });
    ecrireEtat();
  }

  /* ----- Réseau ----- */
  function erreur(code, statut) { var e = new Error(code); e.code = code; e.statut = statut || 0; return e; }
  function appeler(methode, url, corps) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var minuteur = ctl ? setTimeout(function () { ctl.abort(); }, DELAI_RESEAU) : 0;
    var opts = { method: methode, credentials: 'same-origin', redirect: 'manual', cache: 'no-store', headers: { Accept: 'application/json' } };
    if (ctl) opts.signal = ctl.signal;
    if (corps) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(corps); }
    return fetch(url, opts).then(function (r) {
      clearTimeout(minuteur);
      if (r.type === 'opaqueredirect' || r.status === 401 || r.status === 403) throw erreur('auth', r.status);
      if (!r.ok) throw erreur('indisponible', r.status);
      return r.json().catch(function () { throw erreur('indisponible', r.status); });
    }, function () { clearTimeout(minuteur); throw erreur('hors-ligne'); });
  }

  function recuperer(majs) {
    traiterDifferes(majs);
    var loc = instantane();
    var reinitialise = false;
    function page() {
      return appeler('GET', URL_API + '?depuis=' + etat.seq).then(function (rep) {
        if (!rep || !Array.isArray(rep.docs) || typeof rep.seq !== 'number') throw erreur('indisponible');
        /* Le serveur est « en retard » sur le curseur de cet appareil (base restaurée ou recréée) : relecture complète, une seule fois par cycle */
        if (rep.seq < etat.seq && !reinitialise) { reinitialise = true; etat.seq = 0; return page(); }
        rep.docs.forEach(function (d) {
          if (d && typeof d.cle === 'string' && typeof d.rev === 'number' && typeof d.enregistreLe === 'string' && (d.valeur === null || typeof d.valeur === 'string')) recevoir(d, loc, false, majs);
        });
        etat.seq = Math.max(etat.seq, rep.seq);
        ecrireEtat();
        return rep.suite ? page() : null;
      });
    }
    return page();
  }

  /* Opérations à envoyer : documents locaux modifiés ou supprimés depuis la dernière synchronisation */
  function operations() {
    var loc = instantane(), ops = [];
    Object.keys(loc).forEach(function (cle) {
      var l = loc[cle], b = etat.base[cle];
      if (lectureSeule[l.type]) return;
      if (b && !b.supprime && b.h === l.h) return;
      ops.push({ cle: cle, valeur: parse(l.brut), baseRev: b ? b.rev : 0, enregistreLe: l.quand ? new Date(l.quand).toISOString() : new Date().toISOString(), h: l.h, brut: l.brut });
    });
    Object.keys(etat.base).forEach(function (cle) {
      var b = etat.base[cle];
      if (lectureSeule[typeDeCle(cle)]) return;
      if (!b.supprime && !loc[cle]) ops.push({ cle: cle, valeur: null, baseRev: b.rev, enregistreLe: new Date().toISOString(), h: '', brut: '' });
    });
    return ops;
  }

  function envoyer(majs) {
    traiterDifferes(majs);          // une saisie modifiée pendant le cycle ne doit jamais écraser, sans journal, une version reçue du serveur
    var ops = operations();
    if (!ops.length) return Promise.resolve(0);
    var lot = ops.slice(0, MAX_OPS);
    var progres = false;            // au moins un document accepté ou tranché par le serveur : la file diminue, la relance est utile
    return appeler('POST', URL_API, { ops: lot.map(function (o) { return { cle: o.cle, valeur: o.valeur, baseRev: o.baseRev, enregistreLe: o.enregistreLe }; }) }).then(function (rep) {
      if (!rep || !Array.isArray(rep.resultats)) throw erreur('indisponible');
      var loc = instantane();
      rep.resultats.forEach(function (r) {
        var op = lot.filter(function (o) { return o.cle === r.cle; })[0];
        if (!op) return;
        if (r.ok && typeof r.rev === 'number') { etat.base[op.cle] = { rev: r.rev, h: op.h, supprime: op.valeur === null }; progres = true; }
        else if (r.conflit && r.serveur && typeof r.serveur.rev === 'number') { recevoir(r.serveur, loc, true, majs); progres = true; }
        /* refus (erreur de validation) : le document reste « modifié » ; il sera retenté au prochain cycle */
      });
      ecrireEtat();
      return lot.length;
    }).then(function (n) { return (ops.length > n && progres) ? envoyer(majs).then(function (m) { return n + m; }) : n; });
  }

  /* ----- Cycle : réception, envoi, réception (écho) ----- */
  function definirStatut(statut, detail) {
    st.statut = statut; st.detail = detail || '';
    try { st.attente = operations().length; } catch { st.attente = 0; }
    compterConflits();
    emettre('etat', MSP.synchro.etat());
  }

  function synchroniser() {
    if (st.enCours) { st.relance = true; return Promise.resolve(); }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { definirStatut('hors-ligne'); return Promise.resolve(); }
    st.enCours = true;
    definirStatut('en-cours');
    var majs = [];
    return recuperer(majs).then(function () { return envoyer(majs); }).then(function (n) {
      return n ? recuperer(majs) : null;
    }).then(function () {
      st.derniere = new Date().toISOString();
      st.enCours = false;
      definirStatut('ok');
    }, function (e) {
      st.enCours = false;
      definirStatut(e && e.code ? e.code : 'indisponible', e && e.statut ? String(e.statut) : '');
    }).then(function () {
      if (majs.length) emettre('maj', majs.slice());
      if (st.relance) { st.relance = false; return synchroniser(); }
    });
  }

  /** À appeler après une modification locale (liste, saisie) : envoi regroupé */
  function planifier() {
    if (!demarre) return;
    clearTimeout(minuteurs.modif);
    minuteurs.modif = setTimeout(synchroniser, DELAI_MODIF);
    try { st.attente = operations().length; } catch { /* ignoré */ }
    emettre('etat', MSP.synchro.etat());
  }

  /** options.lectureSeule : types de documents que cet appareil ne fait que recevoir, par exemple ['liste', 'masquees'] (mobile) */
  function demarrer(options) {
    if (demarre) return;
    /* Page ouverte depuis un fichier (file://) : pas d'API, l'application reste un outil local comme avant */
    if (!/^https?:$/.test(window.location.protocol)) { definirStatut('inactif'); return; }
    demarre = true;
    lectureSeule = {};
    ((options && options.lectureSeule) || []).forEach(function (t) { lectureSeule[t] = true; });
    chargerEtat();
    compterConflits();
    window.addEventListener('online', function () { synchroniser(); });
    window.addEventListener('offline', function () { definirStatut('hors-ligne'); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') synchroniser(); });
    minuteurs.periode = setInterval(function () { if (document.visibilityState === 'visible') synchroniser(); }, PERIODE);
    synchroniser();
  }

  var LIBELLES = {
    inactif: 'Synchronisation inactive',
    'en-cours': 'Synchronisation en cours',
    ok: 'Synchronisé',
    'hors-ligne': 'Hors connexion : modifications conservées sur cet appareil',
    auth: 'Connexion requise (Cloudflare Access) : modifications conservées sur cet appareil',
    indisponible: 'Serveur indisponible : modifications conservées sur cet appareil'
  };

  MSP.synchro = {
    demarrer: demarrer,
    synchroniser: synchroniser,
    planifier: planifier,
    /** Fournit la clé du document ouvert à l'écran (cleSaisie), '' si aucun : ce document n'est jamais remplacé en cours de saisie */
    definirOuvert: function (fn) { if (typeof fn === 'function') cleOuverte = fn; },
    cleSaisie: cleSaisie,
    surEtat: function (fn) { if (typeof fn === 'function') ecouteurs.etat.push(fn); },
    surMaj: function (fn) { if (typeof fn === 'function') ecouteurs.maj.push(fn); },
    surConflit: function (fn) { if (typeof fn === 'function') ecouteurs.conflit.push(fn); },
    libelle: function (e) { var s = e || st.statut; return (LIBELLES[s] || LIBELLES.inactif) + (st.attente && s !== 'ok' && s !== 'en-cours' ? ' (' + st.attente + ' en attente)' : ''); },
    etat: function () { return { statut: st.statut, detail: st.detail, derniere: st.derniere, attente: st.attente, conflits: st.conflits }; }
  };
})(window.MSP = window.MSP || {});
