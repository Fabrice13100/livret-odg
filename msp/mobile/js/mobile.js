/* ==========================================================================
   Concepteur MSP : application mobile (PWA), partie « Évaluer un officier-élève »
   Dépend de (modules partagés avec la version web, dossier ../js/) : data-modele.js, data-fiches.js, listes.js, sanitize.js,
   model.js, bibliotheque.js, synchro.js. Aucune donnée de formation ni de stagiaire n'est écrite ici.
   - Contenu des MSP : MSP.biblio (modèle de 16 fiches + fiches créées dans la version web, publiées par js/data-fiches.js).
     Il est affiché en HTML assaini (MSP.sanitize), jamais reconstruit à partir d'objets.
   - Listes de stagiaires : créées dans la version web, reçues ici par le stockage central (MSP.synchro, lecture seule sur mobile) ;
     MSP.listes les relit dans le localStorage de cet appareil (cache local, utilisable hors connexion).
   - Saisies de l'évaluateur : document de MSP.model.documentStagiaire ; rattachement par ref + fv (jamais par position).
   - Sauvegarde automatique : même clé et même format v2 que la version web (concepteur_msp.autosave.<formation>.<code>.<id>),
     envoyée au stockage central par MSP.synchro (cache local + file d'envoi + règle de conflit : voir js/synchro.js).
   - Échange avec la version web : dossier JSON identique (MSP.model.serialiser), en import comme en export.
   Écrans (data-screen de #app) : home (choix de l'officier, de la situation et de la MSP), import, msp (6 étapes d'une MSP).
   ========================================================================== */
/* Audit statique (eslint-plugin-no-unsanitized) : les affectations à innerHTML de ce fichier sont toutes construites avec des
   constantes, esc() (texte) ou MSP.sanitize() (HTML des fiches), jamais avec une donnée brute. La règle ne peut pas le démontrer. */
/* eslint-disable no-unsanitized/property */
(function (MSP) {
  'use strict';

  /* ======================================================================
     1. Constantes
     ====================================================================== */
  var CLE_AUTOSAVE = 'concepteur_msp.autosave';          // identique à js/app.js (version web)
  var VERSION_AUTOSAVE = 2;
  var DUREE_AUTOSAVE_JOURS = 90;                         // minimisation des données (RGPD), comme la version web
  var CLE_ETAT = 'concepteur_msp.mobile.etat';           // dernier officier / MSP / étape, pour reprendre après fermeture
  var DELAI_AUTOSAVE = 600;                              // regroupement des frappes avant écriture (ms)
  var TAILLE_MAX_JSON = 20 * 1024 * 1024;                // identique à js/app.js
  var MAX_OBS = MSP.model.MAX_OBSERVATIONS;              // caractères des axes d'amélioration (3 lignes en page 7 du livret) ; un texte déjà plus long n'est jamais tronqué, seulement signalé
  var MAX_CMT = (MSP.model && MSP.model.MAX_COMMENTAIRE) || 100;   // caractères du commentaire de chaque critère (même plafond que la version web)
  var MAX_NOM = 120;                                     // « Grade, Prénom, Nom » du formateur
  /* Mémo vocal : dictée par la reconnaissance vocale du navigateur (SpeechRecognition). Le texte reconnu est ajouté aux axes
     d'amélioration ; aucun fichier audio n'est enregistré ni conservé PAR L'APPLICATION. Selon le navigateur, l'audio peut toutefois être envoyé à un
     service de reconnaissance en ligne (MDN, Web Speech API) : un avertissement s'affiche au premier usage (AVERTI_DICTEE).
     Mettre MEMO_VOCAL à false pour retirer le bouton. */
  var MEMO_VOCAL = true;
  var AVERTI_DICTEE = false;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;   // absent : le bouton explique l'indisponibilité

  var NIV = [{ k: 'A', t: 'Acquis' }, { k: 'ECA', t: 'En cours' }, { k: 'NA', t: 'Non acquis' }, { k: 'NE', t: 'Non évalué' }];
  var CX = [{ k: 'simple', t: 'Simple' }, { k: 'derivee', t: 'Dérivée' }, { k: 'complexe', t: 'Complexe' }];
  var STEPS = [
    { id: 'fiche', title: 'Fiche de la MSP', short: 'Fiche' },
    { id: 'ressources', title: 'Ressources réglementaires', short: 'Ressources' },
    { id: 'problematiques', title: 'Problématiques', short: 'Problématiques' },
    { id: 'actions', title: 'Actions', short: 'Actions' },
    { id: 'evaluation', title: 'Évaluation', short: 'Évaluation' },
    { id: 'observations', title: "Axes d'amélioration", short: "Axes d'amélioration" }
  ];
  var NB_LECTURE = 4;                                    // étapes 0 à 3 : « Lu » / « À lire »
  var IC_LIGNES = ['competence', 'savoiragir', 'attitudes', 'connaissances'];
  var IC = {
    situation: 'M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 3v2M3 12h2M12 19v2M19 12h2',
    ressources: 'M16 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1zM2 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1zM7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2',
    problematiques: 'M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01',
    actions: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z',
    evaluation: 'M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 14l2 2 4-4',
    observations: 'M22 7l-8.5 8.5-5-5L2 17M16 7h6v6',
    formateur: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M5 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M16 11l2 2 4-4',
    competence: 'M7 11v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3a4 4 0 0 0 4-4V6a2 2 0 0 1 4 0v5h3a2 2 0 0 1 2 2l-1 5a2 3 0 0 1-2 2h-7a3 3 0 0 1-3-3',
    savoiragir: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
    attitudes: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    connaissances: 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'
  };
  var P_CHECK = 'M20 6L9 17l-5-5';
  var P_MIC = 'M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8';
  var P_TRASH = 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6';
  var P_LOCK = 'M7.1,39.3h57.1c3.9,0,7.1,3.2,7.1,7.1v46.4c0,3.9-3.2,7.1-7.1,7.1H7.1c-3.9,0-7.1-3.2-7.1-7.1v-46.4c0-3.9,3.2-7.1,7.1-7.1ZM39.3,70.4v8.1c0,2-1.6,3.6-3.6,3.6s-3.6-1.6-3.6-3.6v-8.1c-3.4-2-4.6-6.3-2.6-9.8,2-3.4,6.3-4.6,9.8-2.6,3.4,2,4.6,6.3,2.6,9.8-.6,1.1-1.5,2-2.6,2.6ZM53.6,39.3v-10.7c0-9.9-8-17.9-17.9-17.9s-17.9,8-17.9,17.9v10.7H7.1v-10.7C7.1,12.8,19.9,0,35.7,0s28.6,12.8,28.6,28.6v10.7h-10.7Z';

  /* ======================================================================
     2. Utilitaires
     ====================================================================== */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function escTexte(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }   // texte -> HTML (même règle que js/model.js)
  function p2(n) { return String(n).padStart(2, '0'); }
  function plural(n, un, plu) { return n + ' ' + (n > 1 ? plu : un); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function svgTrash() { return '<svg class="line" viewBox="0 0 24 24" aria-hidden="true"><path d="' + P_TRASH + '"/></svg>'; }
  function svgLock() { return '<svg viewBox="0 0 71.4 100" aria-hidden="true"><path fill-rule="evenodd" d="' + P_LOCK + '"/></svg>'; }
  function brut(h) { return MSP.texteBrut(h || ''); }
  function nomFichier(base, ext) {                       // même règle que js/export.js
    /* eslint-disable-next-line no-control-regex */
    var b = String(base || 'MSP').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'MSP';
    return b + '.' + ext;
  }

  /* Texte riche (HTML assaini des fiches et des observations) <-> texte brut du champ de saisie mobile.
     Le HTML d'origine n'est jamais réécrit tant que l'évaluateur ne modifie pas le champ. */
  function htmlVersTexte(html) {
    var doc = new DOMParser().parseFromString('<body>' + (html || ''), 'text/html');
    var lignes = [], pend = '';
    function inline(n) {
      var t = '';
      for (var c = n.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) t += c.nodeValue;
        else if (c.nodeType === 1) {
          if (c.nodeName === 'BR') t += '\n';
          else if (c.nodeName !== 'UL' && c.nodeName !== 'OL') t += inline(c);
        }
      }
      return t;
    }
    function vider() { if (pend) { pend.split('\n').forEach(function (l) { lignes.push(l); }); pend = ''; } }
    function bloc(n) {
      var t = inline(n);
      if (n.lastChild && n.lastChild.nodeName === 'BR') t = t.replace(/\n$/, '');   // BR de remplissage d'un paragraphe vide
      t.split('\n').forEach(function (l) { lignes.push(l); });
    }
    for (var c = doc.body.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) { pend += c.nodeValue; continue; }
      if (c.nodeType !== 1) continue;
      if (c.nodeName === 'UL' || c.nodeName === 'OL') {
        vider();
        $$('li', c).forEach(function (li) { lignes.push('- ' + inline(li).replace(/\n+$/, '')); });
      } else if (c.nodeName === 'P' || c.nodeName === 'DIV') { vider(); bloc(c); }
      else { pend += c.nodeName === 'BR' ? '\n' : inline(c); }
    }
    vider();
    return lignes.join('\n').replace(/\u00a0/g, ' ').replace(/\n+$/, '');
  }
  function texteVersHtml(texte) {
    var t = String(texte || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    if (!t) return '<p><br></p>';
    return t.split('\n').map(function (l) { return l ? '<p>' + escTexte(l) + '</p>' : '<p><br></p>'; }).join('');
  }

  /* ======================================================================
     3. État
     ====================================================================== */
  /* S.st : stagiaire { formation, code, id, identite } ; S.doc : document MSP.model.documentStagiaire ; S.m : index de la MSP ;
     S.ui[j] : état d'affichage de la MSP j { i : étape, vis : étapes lues, tryVal, memo, memoT } ; S.orph : saisies sans fiche
     affichée (fiche archivée, version inconnue), conservées telles quelles à chaque sauvegarde (voir MSP.model.appliquerSaisies) */
  var S = { screen: 'home', sel: { f: '', c: '', s: '' }, st: null, doc: null, orph: [], m: 0, ui: [], menu: false, mo: false, modal: null, dernier: '', guard: false, alerteStockage: false, stale: false, sansPresel: true };   // sansPresel : accueil sans présélection (démarrage et bouton Accueil) jusqu'au choix d'une formation
  var T = { toast: 0, auto: 0, memo: 0, maj: 0 };
  var RECO = null;                                       // reconnaissance vocale en cours (dictée), null sinon
  var el = {};
  var lastFocus = null;
  var swReg = null, evInstall = null, majDemandee = false;

  function page() { return S.doc ? S.doc.pages[S.m] : null; }
  function ui() { return S.ui[S.m] || null; }
  function newUi() { return { i: 0, vis: [false, false, false, false], tryVal: false, memo: false, memoT: 0, memoR: -1 }; }   // memoR : cible de la dictée (-1 axes d'amélioration, 0 à 3 commentaire du critère)
  function titreDe(p) { return brut(p.titre); }
  function numeroDe(p, j) { return brut(p.numero) || String(j + 1); }
  function nomFormateur(p) { return brut(p.formateur.nom); }

  /* ----- Statuts et libellés ----- */
  function nbNiv(p) { return p.evaluation.lignes.filter(function (l) { return !!l.niveau; }).length; }
  /* Formateur connecté depuis le livret : son nom remplace un champ vide et son rôle est enregistré à la validation */
  function formateurCtx() { return MSP.contexte ? MSP.contexte.formateur() : null; }
  function nomOk(p) { return !!nomFormateur(p) || !!formateurCtx(); }
  function cxOk(p) { return MSP.model.COMPLEXITES.indexOf(p.complexite) >= 0; }
  /* Conditions de validation : la complexité choisie (Simple, Dérivée, Complexe), les 4 critères évalués ET le champ FORACC / Formateur renseigné (mémo vocal facultatif) */
  function canVal(p) { return cxOk(p) && nbNiv(p) === 4 && nomOk(p); }
  function msgValider(p) {
    var l = [];
    if (!cxOk(p)) l.push('Pour valider cette MSP, veuillez renseigner la complexité de la MSP (Simple, Dérivée ou Complexe).');
    if (nbNiv(p) < 4) l.push('Pour valider cette MSP, veuillez évaluer chaque critère en sélectionnant la réponse appropriée A, ECA, NA, NE.');
    if (!nomOk(p)) l.push('Pour valider cette MSP, veuillez renseigner le champ FORACC / Formateur (Grade, Prénom, Nom).');
    return l.join('\n');
  }
  function stat(p, u, k) {
    if (k === 4) { var n = nbNiv(p); return n === 4 ? { c: 'done', t: '4/4 niveaux' } : n ? { c: 'part', t: n + '/4 niveaux' } : { c: 'todo', t: 'À évaluer' }; }
    if (k === 5) return p.validation ? { c: 'done', t: 'Validée' } : (canVal(p) ? { c: 'part', t: 'Prête à valider' } : { c: 'todo', t: 'À valider' });
    return u.vis[k] ? { c: 'done', t: 'Lu' } : { c: 'todo', t: 'À lire' };
  }
  /* Horodatage de validation affiché : « Validée le jj/mm/aaaa à hh:mm » (sans secondes, comme la version web) */
  function stamp(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return '';
    return 'Validée le ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + ' à ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  /* ======================================================================
     4. Stockage : sauvegarde automatique (format v2 de la version web) et dernier écran
     ====================================================================== */
  function cleAutosave(st) { return st ? CLE_AUTOSAVE + '.' + st.formation + '.' + st.code + '.' + st.id : ''; }

  /* Étapes lues (étapes 0 à 3), par fiche : propre à l'application mobile, ajouté dans l'objet v2 (champ « mobile »),
     ignoré par la version web */
  function lusActuels() {
    var res = {};
    if (!S.doc) return res;
    S.doc.pages.forEach(function (p, j) {
      var v = S.ui[j] ? S.ui[j].vis : null;
      if (v && v.some(Boolean) && p.ref) res[p.ref] = v.slice(0, NB_LECTURE).map(Boolean);
    });
    return res;
  }
  function lusValides(m) {
    var res = {};
    if (!m || typeof m !== 'object' || !m.lus || typeof m.lus !== 'object') return res;
    Object.keys(m.lus).slice(0, 200).forEach(function (ref) {
      var a = m.lus[ref];
      if (/^[\w-]{1,60}$/.test(ref) && Array.isArray(a)) res[ref] = [0, 1, 2, 3].map(function (i) { return a[i] === true; });
    });
    return res;
  }
  /* Instantané de ce qui est écrit : saisies de l'évaluateur et étapes lues */
  function instantane() {
    return S.doc ? JSON.stringify({ s: MSP.model.saisies(S.doc), l: lusActuels() }) : '';
  }
  function planifierAuto() { clearTimeout(T.auto); T.auto = setTimeout(ecrireAuto, DELAI_AUTOSAVE); }
  /* Écrit la sauvegarde si l'état a changé ; renvoie faux si le stockage est plein ou indisponible */
  function ecrireAuto() {
    clearTimeout(T.auto);
    T.auto = 0;
    if (!S.doc || !S.st) return true;
    var snap = instantane();
    if (snap === S.dernier) return true;
    try {
      localStorage.setItem(cleAutosave(S.st), JSON.stringify({
        v: VERSION_AUTOSAVE, enregistreLe: new Date().toISOString(),
        saisies: MSP.model.saisies(S.doc).concat(S.orph), mobile: { lus: lusActuels() }
      }));
      S.dernier = snap;
      S.alerteStockage = false;
      if (MSP.bilanLivret) MSP.bilanLivret.publier(S.doc, S.st);   // instantané du bilan pour le livret (même navigateur)
      if (MSP.synchro) MSP.synchro.planifier();
      return true;
    } catch {
      if (!S.alerteStockage) {
        S.alerteStockage = true;
        toast('Sauvegarde automatique impossible (stockage plein ou indisponible). Utiliser « Sauvegarder (JSON) ».', 'err');
      }
      return false;
    }
  }
  /* Relit la sauvegarde d'un stagiaire : saisies validées (jamais de contenu de fiche), v2, ou v1 (dossier complet) */
  function lireAutosave(st) {
    try {
      var brutJson = localStorage.getItem(cleAutosave(st));
      if (!brutJson) return null;
      var o = JSON.parse(brutJson);
      if (!o) return null;
      if (o.v === 2) return { saisies: MSP.model.saisiesValides(o.saisies), lus: lusValides(o.mobile) };
      if (o.v === 1) return { saisies: MSP.model.saisies(MSP.model.valider(o.donnees)), lus: {} };
      return null;
    } catch { return null; }
  }
  /* Minimisation des données : sauvegardes non réécrites depuis DUREE_AUTOSAVE_JOURS jours effacées au démarrage.
     Une sauvegarde illisible ou sans date valide est conservée (rien n'est supprimé dans le doute). */
  function purger() {
    try {
      var limite = Date.now() - DUREE_AUTOSAVE_JOURS * 86400000, sup = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || (k.indexOf(CLE_AUTOSAVE + '.') !== 0 && k !== CLE_ETAT)) continue;
        try {
          var d = Date.parse(JSON.parse(localStorage.getItem(k)).enregistreLe);
          if (!isNaN(d) && d < limite) sup.push(k);
        } catch { /* illisible : conservée */ }
      }
      sup.forEach(function (k) { localStorage.removeItem(k); });
    } catch { /* stockage indisponible */ }
  }
  function ecrireEtat() {
    try {
      if (!S.st) { localStorage.removeItem(CLE_ETAT); return; }
      var u = ui();
      localStorage.setItem(CLE_ETAT, JSON.stringify({
        v: 1, enregistreLe: new Date().toISOString(), f: S.st.formation, c: S.st.code, s: S.st.id,
        screen: S.screen === 'msp' ? 'msp' : 'home', j: S.m, i: u ? u.i : 0, sit: sitValide(S.sel.sit)
      }));
    } catch { /* stockage indisponible : la reprise est facultative */ }
  }
  function lireEtat() {
    try {
      var o = JSON.parse(localStorage.getItem(CLE_ETAT));
      if (!o || o.v !== 1 || typeof o.f !== 'string' || typeof o.c !== 'string' || typeof o.s !== 'string') return null;
      return { f: o.f, c: o.c, s: o.s, screen: o.screen, j: parseInt(o.j, 10) || 0, i: parseInt(o.i, 10) || 0, sit: sitValide(o.sit) };
    } catch { return null; }
  }

  /* Les versions de fiches portant une saisie ne doivent plus être modifiées (MSP.biblio.figer), comme dans la version web */
  function figerSaisies(doc) {
    MSP.model.saisies(doc).forEach(function (s) { MSP.biblio.figer(s.ref, s.fv); });
  }

  /* ======================================================================
     5. Listes de stagiaires (MSP.listes) et ouverture d'un officier
     ====================================================================== */
  /* Listes intégrées (js/data-portail.js : phase d'essai, mêmes règles d'activation que la version web) + listes reçues par la
     synchronisation : MSP.portail les fusionne. Sans MSP.portail (fichier absent), repli sur les seules listes reçues. */
  function formations() {
    var P = MSP.portail;
    if (!P) return MSP.listes.formationsImportees().sort(function (a, b) { return a.sigle.localeCompare(b.sigle, 'fr'); });
    return P.formations().filter(function (x) { return codes(x.sigle).length > 0; });
  }
  function codes(f) {
    var P = MSP.portail;
    if (!P) return MSP.listes.toutes().filter(function (l) { return l.formation === f; }).map(function (l) { return l.code; }).sort();
    return P.codes(f).filter(function (c) { return P.codeActif(f, c); }).sort();
  }
  /* Évaluation verrouillée comme la version web : seul l'officier-élève transmis par le livret (MSP.contexte, js/contexte.js) est proposé ;
     sans contexte, aucune liste : la saisie est bloquée. Tous les chemins (menus, reprise, fichier JSON) passent par stagiaires() ou resoudre(). */
  function contexteSel() { return MSP.contexte ? MSP.contexte.selection() : null; }
  function stagiaires(f, c) {
    var ctx = contexteSel();
    if (!ctx) return [];
    if (f !== ctx.formation || c !== ctx.code) return [];
    var P = MSP.portail;
    if (!P) { var l = MSP.listes.trouver(f, c); return l ? l.stagiaires : []; }
    /* resoudre() applique les règles d'activation (3 premiers stagiaires des listes intégrées) et renvoie null pour les autres */
    return P.stagiaires(f, c).map(function (id) { return P.resoudre(f, c, id); }).filter(Boolean)
      .map(function (r) { return { id: r.id, identite: r.identite }; })
      .filter(function (x) { return x.id === ctx.id; });
  }
  /* Sélection (formation, code, stagiaire) -> { formation, code, id, identite }, ou null si elle ne figure pas dans une liste */
  function resoudre(f, c, s) {
    var res = null;
    stagiaires(f, c).forEach(function (x) { if (x.id === s) res = { formation: f, code: c, id: x.id, identite: x.identite }; });
    return res;
  }

  /* Ouvre le document d'un stagiaire : MSP publiées de la bibliothèque, puis saisies de la sauvegarde automatique.
     Renvoie faux (avec message) si l'ouverture est impossible. */
  function activer(st, saisiesImportees) {
    var doc;
    try {
      MSP.biblio.charger();
      doc = MSP.model.documentStagiaire(st);
    } catch (e) { toast('Ouverture impossible : ' + e.message + '.', 'err'); return false; }
    var a = saisiesImportees ? { saisies: saisiesImportees, lus: {} } : lireAutosave(st);
    var orph = [], lus = {};
    if (a) {
      var r = MSP.model.appliquerSaisies(doc, a.saisies);
      orph = r.orphelines; lus = a.lus;
      figerSaisies(doc);
      if (orph.length) toast(plural(orph.length, 'saisie conservée', 'saisies conservées') + ' sans MSP correspondante (fiche archivée ou version inconnue).', 'err');
    }
    S.st = st; S.doc = doc; S.orph = orph; S.m = 0; S.stale = false;
    S.ui = doc.pages.map(function (p) {
      var u = newUi();
      if (p.ref && lus[p.ref]) u.vis = lus[p.ref].slice();
      return u;
    });
    S.dernier = saisiesImportees ? '' : instantane();
    if (MSP.bilanLivret) MSP.bilanLivret.publier(doc, st);
    return true;
  }

  /* ======================================================================
     6. Messages
     ====================================================================== */
  function toast(t, type) {
    el.toast.textContent = t;
    el.toast.classList.add('show');
    clearTimeout(T.toast);
    T.toast = setTimeout(function () { el.toast.classList.remove('show'); }, type === 'err' ? 6500 : 2800);
  }
  MSP.toast = toast;     // MSP.biblio signale par là l'échec d'écriture de la bibliothèque
  function lockedToast() { toast('MSP validée : dévalider pour modifier.'); }

  /* ======================================================================
     7. Construction des écrans de la MSP courante
     ====================================================================== */
  /* Bloc = onglet bleu nuit + cadre (aplat clair), comme la page A4 */
  function pair(titre, ic, body, opt) {
    opt = opt || {};
    return '<h2 class="tab' + (opt.red ? ' tab-red' : '') + (opt.next ? ' tab-next' : '') + '">' + svg(IC[ic]) + '<span>' + esc(titre) + '</span></h2>' +
      '<div class="card' + (opt.red ? ' card-red' : '') + (opt.grow ? ' card-grow' : '') + '">' + body + '</div>';
  }
  /* HTML assaini d'une fiche (re-assaini ici : défense en profondeur, les liens https ne sont admis que dans les ressources) */
  function rich(html, classes, liens, vide) {
    var h = MSP.sanitize(html || '', false, !!liens);
    if (!brut(h)) return '<p class="ph-vide">' + esc(vide) + '</p>';
    return '<div class="rich ' + classes + '">' + h + '</div>';
  }
  /* Complexité : trois cases à choix unique (état posé par sync()), comme la version web. Propriété de la fiche, enregistrée
     dans la bibliothèque (ACT.cx), jamais dans les saisies du stagiaire */
  function cxBody() {
    return '<div class="cx" role="radiogroup" aria-label="Niveau de complexité de la MSP">' + CX.map(function (c) {
      return '<button type="button" class="cx-b" role="radio" aria-checked="false" data-act="cx" data-k="' + c.k + '"><span class="cx-box"><svg class="cx-ck" viewBox="0 0 24 24" aria-hidden="true"><path d="' + P_CHECK + '"/></svg></span>' + c.t + '</button>';
    }).join('') + '</div>';
  }
  function evalBody(p) {
    var ref = brut(p.evaluation.referentiel);
    return (ref ? '<span class="ev-ref">' + esc(ref) + '</span>' : '') + '<div class="ev-grid">' + p.evaluation.lignes.map(function (l, r) {
      var lib = brut(l.label).replace(/\s*:\s*$/, '') || NIV[0].t;
      return '<div class="ev"><h3 class="ev-h" id="evh' + r + '">' + svg(IC[IC_LIGNES[r]]) + esc(lib) + '</h3>' +
        '<div class="ev-d rich">' + (brut(l.texte) ? MSP.sanitize(l.texte) : '<span class="ph-vide">Texte du critère non renseigné.</span>') + '</div>' +
        '<div class="lvs" role="group" aria-labelledby="evh' + r + '">' + NIV.map(function (o) {
          return '<button type="button" class="lv" data-act="niv" data-r="' + r + '" data-k="' + o.k + '" aria-pressed="false"><span class="rb rb-' + o.k + '" aria-hidden="true">' + o.k + '</span><span class="lv-t">' + o.t + '</span></button>';
        }).join('') + '</div>' +
        '<div class="ev-note"><div class="ev-fld"><textarea class="ev-ta" id="cmt' + r + '" rows="2" maxlength="' + MAX_CMT + '" data-r="' + r + '" enterkeyhint="done" spellcheck="true" autocapitalize="sentences" placeholder="Commentaire (facultatif)" aria-label="Commentaire, ' + esc(lib) + '"></textarea><span class="ev-cnt" id="cnt' + r + '" aria-hidden="true"></span></div>' +
        (MEMO_VOCAL ? '<button type="button" class="memo memo-ev" data-act="memoev" data-r="' + r + '" aria-pressed="false" aria-label="Dicter le commentaire, ' + esc(lib) + '" title="Dicter le commentaire (reconnaissance vocale)"><span class="memo-ic" aria-hidden="true">' + svg(P_MIC) + '</span></button>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  function obsBody() {
    return '<textarea class="ob-ta" id="obsTa" maxlength="' + MAX_OBS + '" spellcheck="true" autocapitalize="sentences" placeholder="Axes d\'amélioration et observations de la MSP" aria-label="Axes d\'amélioration et observations"></textarea>' +
      '<div class="ob-row"><span class="ob-c" id="obsCount"></span>' +
      (MEMO_VOCAL ? '<button type="button" class="memo" id="btnMemo" data-act="memo" aria-pressed="false" title="Dicter les axes d\'amélioration (reconnaissance vocale)"><span class="memo-ic" aria-hidden="true">' + svg(P_MIC) + '</span><span id="memoTxt">Mémo vocal</span></button>' : '') + '</div>';
  }
  function foBody() {
    return '<label class="lbl" for="nomIn">Grade, Prénom, Nom</label><input id="nomIn" class="fo-in" type="text" maxlength="' + MAX_NOM + '" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Grade, Prénom, Nom du formateur">' +
      '<button type="button" class="val" id="valBtn" data-act="val" aria-describedby="valMiss"><span class="val-row">' + svg(P_CHECK) + '<span id="valTxt">Valider cette MSP</span></span><span class="val-ts" id="valTs"></span></button>' +
      '<p class="val-miss" id="valMiss" role="status"></p>' +
      '<p class="lock-n" id="lockN" hidden>MSP validée : niveaux, observations et formateur sont verrouillés. Toucher le bouton rouge permet de dévalider.</p>';
  }
  function slideInner(id, j) {
    var p = S.doc.pages[j];
    switch (id) {
      case 'fiche':
        return '<div class="card card-fiche"><div class="f-num">MSP N° ' + esc(numeroDe(p, j)) + '</div><h2 class="f-t">' + esc(titreDe(p)) + '</h2>' + cxBody() + '</div>' +
          pair('Situation', 'situation', rich(p.situation, 'orig', false, 'Situation non renseignée.'), { next: true });
      case 'ressources': return pair('Ressources réglementaires', 'ressources', rich(p.ressources, 'rich-res', true, 'Aucune ressource renseignée.'), { red: true });
      case 'problematiques': return pair('Problématiques', 'problematiques', rich(p.problematiques, 'orig', false, 'Aucune problématique renseignée.'));
      case 'actions': return pair('Actions', 'actions', rich(p.actions, 'orig', false, 'Aucune action renseignée.'));
      case 'evaluation': return pair('Évaluation', 'evaluation', evalBody(p));
      case 'observations':
        return pair("Axes d'amélioration", 'observations', obsBody(), { grow: true }) + pair('FORACC / Formateur', 'formateur', foBody(), { next: true });
    }
    return '';
  }
  function buildMsp() {
    var j = S.m, p = page(), u = ui();
    el.track.innerHTML = STEPS.map(function (s, k) {
      return '<section class="slide' + (s.id === 'observations' ? ' slide-fill' : '') + '" id="sl' + k + '" aria-label="' + esc(s.title) + '"><div class="slide-in">' + slideInner(s.id, j) + '</div></section>';
    }).join('');
    /* Zone défilante sans contenu focalisable : focalisable elle-même (accès clavier au défilement) */
    $$('.slide', el.track).forEach(function (sl) {
      if (!sl.querySelector('a[href],button,input,textarea,select')) sl.tabIndex = 0;
    });
    el.obsTa = $('#obsTa'); el.nomIn = $('#nomIn');
    el.obsTa.value = htmlVersTexte(p.observations);
    $$('.ev-ta', el.track).forEach(function (t) { t.value = htmlVersTexte(p.evaluation.lignes[+t.dataset.r].commentaire).slice(0, MAX_CMT); fitCmt(t); });
    el.nomIn.value = nomFormateur(p);
    el.track.style.transition = 'none';
    el.track.style.transform = 'translateX(' + (-u.i * 100) + '%)';
    void el.track.offsetWidth;
    el.track.style.transition = '';
    if (!u.vis[u.i] && u.i < NB_LECTURE) u.vis[u.i] = true;
  }

  /* ======================================================================
     8. Synchronisation de l'affichage avec l'état
     ====================================================================== */
  function sync() {
    var scr = S.screen, home = scr === 'home', imp = scr === 'import', p = page(), u = ui();
    el.app.dataset.screen = scr;

    el.btnHome.classList.toggle('on', home);
    if (home) el.btnHome.setAttribute('aria-current', 'page'); else el.btnHome.removeAttribute('aria-current');
    /* Sur l'accueil, le nom de l'officier est masqué (affichage seul : S.st, sauvegarde et reprise restent intacts) */
    var nomAffiche = !!S.st && !home;
    el.topT.textContent = nomAffiche ? S.st.identite : 'Aucun officier sélectionné';
    el.topT.classList.toggle('none', !nomAffiche);
    el.topK.textContent = home ? 'Évaluer un officier-élève' : (imp ? 'Importer des données' : 'MSP N° ' + numeroDe(p, S.m) + ' sur ' + S.doc.pages.length + ' · ' + titreDe(p));
    el.topLock.hidden = !(scr === 'msp' && p && p.validation);
    el.btnMenu.disabled = scr !== 'msp';
    /* Compteur : « 5/6 » visible, « Étape 5 sur 6 » pour les lecteurs d'écran (aria-label interdit sur un div sans rôle) */
    el.topCnt.textContent = '';
    el.topCnt.removeAttribute('aria-label');
    if (scr === 'msp' && u) {
      var cntVu = document.createElement('span');
      cntVu.setAttribute('aria-hidden', 'true');
      cntVu.textContent = (u.i + 1) + '/' + STEPS.length;
      var cntLu = document.createElement('span');
      cntLu.className = 'sr-only';
      cntLu.textContent = 'Étape ' + (u.i + 1) + ' sur ' + STEPS.length;
      el.topCnt.appendChild(cntVu);
      el.topCnt.appendChild(cntLu);
    }

    if (home) { syncHomeBar(); syncOverlayState(); return; }
    if (imp) { syncOverlayState(); return; }
    if (!p) return;

    var lock = !!p.validation, n = STEPS.length;
    var st = STEPS.map(function (s, k) { return stat(p, u, k); });

    /* Barre de segments (créée une fois) */
    if (!el.seg.children.length) {
      el.seg.innerHTML = STEPS.map(function (s, k) {
        return '<button type="button" class="seg-b" data-act="step" data-i="' + k + '"><span class="seg-bar"></span><span class="seg-n">' + esc(s.short) + '</span></button>';
      }).join('');
    }
    $$('.seg-b', el.seg).forEach(function (b, k) {
      b.className = 'seg-b ' + (k === u.i ? 'cur ' : '') + st[k].c;
      b.setAttribute('aria-label', 'Étape ' + (k + 1) + ' sur ' + n + ' : ' + STEPS[k].short + ', ' + st[k].t);
      if (k === u.i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });

    /* Diapositives */
    el.track.style.transform = 'translateX(' + (-u.i * 100) + '%)';
    $$('.slide', el.track).forEach(function (s, k) {
      s.toggleAttribute('inert', k !== u.i);
      s.setAttribute('aria-hidden', k !== u.i ? 'true' : 'false');
    });

    /* Ronds A / ECA / NA / NE */
    $$('[data-act=niv]', el.track).forEach(function (b) {
      var on = p.evaluation.lignes[+b.dataset.r].niveau === b.dataset.k;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (lock) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.classList.toggle('locked', lock);
      $('.rb', b).classList.toggle('on', on);
    });
    /* Complexité : case cochée = valeur de la fiche */
    $$('[data-act=cx]', el.track).forEach(function (b) {
      var on = p.complexite === b.dataset.k;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      if (lock) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.classList.toggle('locked', lock);
    });
    /* Observations, formateur */
    el.obsTa.readOnly = lock;
    el.nomIn.readOnly = lock;
    $$('.ev-ta', el.track).forEach(function (t) { t.readOnly = lock; majCmt(t); fitCmt(t); });
    var nObs = el.obsTa.value.length;
    $('#obsCount').textContent = nObs > MAX_OBS ? nObs + ' caractères sur ' + MAX_OBS + ' : trop long, à raccourcir (coupé en page 7 du livret)' : plural(nObs, 'caractère', 'caractères') + ' sur ' + MAX_OBS;
    $('#obsCount').classList.toggle('trop', nObs > MAX_OBS);
    syncMemo();

    /* Validation : possible seulement si la complexité est choisie, les 4 critères évalués et le formateur renseigné (mémo vocal facultatif).
       Le texte explicatif n'apparaît qu'après un appui sur le bouton « Valider cette MSP » désactivé. */
    var can = canVal(p), vb = $('#valBtn');
    if (can || lock) u.tryVal = false;
    vb.classList.toggle('on', lock);
    vb.setAttribute('aria-disabled', (!lock && !can) ? 'true' : 'false');
    vb.setAttribute('aria-pressed', lock ? 'true' : 'false');
    $('#valTxt').textContent = lock ? 'MSP validée' : 'Valider cette MSP';
    $('#valTs').textContent = lock ? stamp(p.validation) : '';
    var vm = $('#valMiss'), showMiss = !lock && !can && u.tryVal;
    vm.textContent = showMiss ? msgValider(p) : '';
    vm.hidden = !showMiss;
    $('#lockN').hidden = !lock;

    /* Barre de navigation */
    var last = u.i === n - 1;
    el.btnPrev.disabled = u.i === 0;
    $('#nextHint').textContent = last ? '' : 'Suivant';
    /* Dernière étape : retour à l'accueil (choix d'une autre MSP) possible seulement une fois la MSP validée (l'appui sinon explique pourquoi) */
    el.btnNext.setAttribute('aria-disabled', (last && !p.validation) ? 'true' : 'false');
    $('#nextLabel').textContent = last ? 'Choisir une MSP' : STEPS[u.i + 1].short;

    if (S.menu) renderDrawer();
    syncOverlayState();
  }

  /* Ligne d'une MSP (liste complète et tiroir) : cadenas rouge si validée */
  function mspItem(j) {
    var p = S.doc.pages[j], u = S.ui[j];
    var done = STEPS.filter(function (s, k) { return stat(p, u, k).c === 'done'; }).length;
    var travail = nbNiv(p) > 0 || !!brut(p.observations) || nomOk(p) || u.vis.some(Boolean);
    var state = p.validation ? 'Validée' : (travail ? 'En cours · ' + done + '/' + STEPS.length : 'À faire');
    return '<button type="button" class="dr-it' + (j === S.m ? ' cur' : '') + '" data-act="pickMsp" data-j="' + j + '"' + (j === S.m ? ' aria-current="true"' : '') + '><span class="dr-n">' + esc(numeroDe(p, j)) + '</span><span class="dr-m"><span class="dr-l">' + esc(titreDe(p)) + '</span><span class="dr-s' + (p.validation ? ' val-ok' : '') + '">' + state + '</span></span>' +
      (p.validation ? '<span class="dr-lock" role="img" aria-label="MSP validée">' + svgLock() + '</span>' : '') + '</button>';
  }
  function renderDrawer() {
    el.btnMo.setAttribute('aria-expanded', S.mo ? 'true' : 'false');
    if (!S.st || !S.doc) { el.drOfc.innerHTML = ''; el.drSteps.innerHTML = ''; el.drMsps.innerHTML = ''; $('#drDone').textContent = ''; return; }
    var p = page(), u = ui();
    $('#drMspsLbl').textContent = 'Toutes les MSP (' + S.doc.pages.length + ')';
    el.drOfc.innerHTML = '<div><div class="lbl">Officier évalué</div><div class="ofc-n">' + esc(S.st.identite) + '</div></div>';
    var st = STEPS.map(function (s, k) { return stat(p, u, k); });
    $('#drDone').textContent = st.filter(function (x) { return x.c === 'done'; }).length + ' sur ' + STEPS.length;
    el.drSteps.innerHTML = STEPS.map(function (s, k) {
      return '<button type="button" class="dr-it' + (k === u.i ? ' cur' : '') + '" data-act="step" data-i="' + k + '"' + (k === u.i ? ' aria-current="step"' : '') + '><span class="dr-n">' + (k + 1) + '</span><span class="dr-m"><span class="dr-l">' + esc(s.title) + '</span><span class="dr-s">' + esc(st[k].t) + '</span></span><span class="st st-' + st[k].c + '" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' + P_CHECK + '"/></svg></span></button>';
    }).join('');
    el.drMsps.hidden = !S.mo;
    el.drMsps.innerHTML = !S.mo ? '' : S.doc.pages.map(function (x, j) { return mspItem(j); }).join('');
  }
  function syncOverlayState() {
    /* Le reste de l'écran est inerte tant que le tiroir ou la fenêtre est ouvert (piège à focus) */
    var lock = S.menu || !!S.modal;
    ['top', 'seg', 'stage', 'bar', 'barHome', 'upd'].forEach(function (k) { el[k].toggleAttribute('inert', lock); });
    el.scrim.classList.toggle('open', S.menu);
    el.drawer.classList.toggle('open', S.menu);
    el.drawer.toggleAttribute('inert', !S.menu);
    el.drawer.setAttribute('aria-hidden', S.menu ? 'false' : 'true');
    el.modal.hidden = !S.modal;
  }

  /* ======================================================================
     9. Accueil : quatre menus en cascade (formation, code, stagiaire, situation), la liste des MSP de la situation, puis « Valider » -> ouverture directe de la MSP choisie
     ====================================================================== */
  function opt(v, t, sel) { return '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>'; }
  function fillHome() {
    MSP.listes.charger();
    var fs = formations(), s = S.sel;
    var ctx = contexteSel();
    if (ctx) { s.f = ctx.formation; s.c = ctx.code; s.s = ctx.id; }   // officier-élève imposé par le livret
    majVerrou(ctx);
    /* Une seule possibilité : présélectionnée (moins d'appuis) */
    if (!S.sansPresel && !s.f && fs.length === 1) s.f = fs[0].sigle;   // S.sansPresel : accueil remis à zéro par le bouton Accueil
    if (s.f && !fs.some(function (x) { return x.sigle === s.f; })) { s.f = ''; s.c = ''; s.s = ''; }
    majVide();
    el.selF.disabled = !fs.length;
    el.selF.innerHTML = opt('', 'Sélectionner une formation', !s.f) + fs.map(function (x) { return opt(x.sigle, x.libelle || x.sigle, s.f === x.sigle); }).join('');
    fillCodes(); fillStag();
  }
  /* Bandeau d'état : officier-élève verrouillé (contexte du livret) ou saisie bloquée ; menus de choix masqués dans les deux cas */
  function majVerrou(ctx) {
    var b = document.getElementById('acVerrou');
    if (!b) return;
    [el.selF, el.selC, el.selS].forEach(function (x) { if (x && x.closest('.ac-champ')) x.closest('.ac-champ').hidden = true; });
    [el.selSit].forEach(function (x) { if (x && x.closest('.ac-champ')) x.closest('.ac-champ').hidden = !ctx; });
    if (el.acVide) el.acVide.hidden = true;
    if (el.btnLoad) el.btnLoad.hidden = true;
    b.hidden = false;
    b.classList.toggle('ac-verrou-bloque', !ctx);
    b.replaceChildren();
    function ligne(classe, texte, gras) {
      var p = document.createElement('p');
      p.className = classe;
      if (gras) { var g = document.createElement('b'); g.textContent = gras; p.appendChild(g); }
      p.appendChild(document.createTextNode(texte));
      b.appendChild(p);
    }
    if (!ctx) {
      ligne('ac-verrou-t', 'Ouvre les MSP depuis le livret d\u2019un officier-\u00e9l\u00e8ve.');
      ligne('ac-verrou-s', 'La saisie est bloqu\u00e9e : aucun officier-\u00e9l\u00e8ve n\u2019est s\u00e9lectionn\u00e9.');
      return;
    }
    var fo = MSP.contexte.formateur();
    ligne('ac-verrou-t', ctx.identite, 'Officier-\u00e9l\u00e8ve : ');
    ligne('ac-verrou-s', fo.nom + ' (' + fo.libelle + ')', 'Formateur : ');
  }
  function fillCodes() {
    var s = S.sel, cs = s.f ? codes(s.f) : [];
    if (!S.sansPresel && s.f && !s.c && cs.length === 1) s.c = cs[0];
    if (s.c && cs.indexOf(s.c) < 0) { s.c = ''; s.s = ''; }
    el.selC.disabled = !s.f;
    el.selC.innerHTML = opt('', 'Sélectionner un code', !s.c) + cs.map(function (x) { return opt(x, x, s.c === x); }).join('');
  }
  function fillStag() {
    var s = S.sel, ls = (s.f && s.c) ? stagiaires(s.f, s.c) : [];
    if (s.s && !ls.some(function (x) { return x.id === s.s; })) s.s = '';
    el.selS.disabled = !(s.f && s.c);
    el.selS.innerHTML = opt('', 'Sélectionner un officier-élève', !s.s) + ls.map(function (x) { return opt(x.id, x.id, s.s === x.id); }).join('');
    fillSit();
  }

  /* Situation (4e menu) : catégories des MSP proposées au stagiaire (MSP.model.CATEGORIES), « Non classée » si besoin, puis « Voir toutes les MSP ».
     S.sel.sit : id de catégorie, SIT_AUCUNE ou SIT_TOUTES. Le choix filtre la liste des MSP (fillMsp). Menu inactif, donc non exigé,
     si la bibliothèque ne renvoie aucune MSP ou si le bloc est absent de la page. */
  var SIT_TOUTES = 'all', SIT_AUCUNE = 'none';
  function sitValide(v) { return (v === SIT_TOUTES || v === SIT_AUCUNE) ? v : MSP.model.categorieValide(v); }
  function dansSituation(p, v) { return !v || v === SIT_TOUTES || (v === SIT_AUCUNE ? !p.categorie : p.categorie === v); }
  function situationActive() { return !!el.selSit && !el.selSit.disabled; }
  function fillSit() {
    if (!el.selSit) return;
    var s = S.sel, pages = [], nb = {}, sans = 0, vals = [], h = '';
    if (s.f && s.c && s.s) { try { pages = MSP.biblio.pagesEvaluation(s.f); } catch { pages = []; } }
    pages.forEach(function (p) { if (p.categorie) nb[p.categorie] = (nb[p.categorie] || 0) + 1; else sans++; });
    function ajouter(v, t) { vals.push(v); h += opt(v, t, s.sit === v); }
    if (pages.length) ajouter(SIT_TOUTES, 'Voir toutes les MSP (' + pages.length + ')');   // en tête de liste, juste après l'invite
    MSP.model.CATEGORIES.forEach(function (c) { if (nb[c.id]) ajouter(c.id, c.libelle + ' (' + nb[c.id] + ')'); });
    if (sans) ajouter(SIT_AUCUNE, 'Non classée (' + sans + ')');
    if (s.sit && vals.indexOf(s.sit) < 0) s.sit = '';   // choix devenu sans objet
    el.selSit.disabled = !vals.length;
    el.selSit.innerHTML = opt('', 'Sélectionner une situation', !s.sit) + h;
    fillMsp();
  }

  /* Liste des MSP : MSP de la situation choisie, affichée dès le choix de la situation (cartes à cocher, comme la version web). Valeur = ref de la
     fiche (S.sel.msp) ; les index j restent ceux de S.doc.pages (retrouvés par ref dans validateHome). Masquée, donc non exigée, tant que la situation
     n'est pas choisie ou si elle ne contient aucune MSP. Contenu écrit en textContent (aucune donnée injectée en HTML). */
  function mspActive() { return !!el.acMsp && !el.acMsp.hidden; }
  function libCategorie(id) { var l = 'Non classée'; MSP.model.CATEGORIES.forEach(function (c) { if (c.id === id) l = c.libelle; }); return l; }
  /* Le titre de la MSP 1 de la bibliothèque commence par « MSP N° 1 : » : retiré à l'affichage (le numéro figure déjà dans la pastille) */
  function titreCourt(p) { var t = titreDe(p), c = t.replace(/^MSP\s*N°\s*\d+\s*:\s*/i, ''); return c || t; }
  function carteMsp(p, j, avecCat) {
    var li = document.createElement('li'), lab = document.createElement('label'), inp = document.createElement('input');
    lab.className = 'ac-msp-opt';
    inp.type = 'radio'; inp.name = 'acMspChoix'; inp.value = p.ref; inp.checked = S.sel.msp === p.ref;
    var carte = document.createElement('span'); carte.className = 'ac-msp-carte';
    var num = document.createElement('span'); num.className = 'ac-msp-num';
    var sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = 'MSP N° ';   // lecteur d'écran : « MSP N° 4 » (la pastille n'affiche que le numéro)
    num.appendChild(sr); num.appendChild(document.createTextNode(numeroDe(p, j)));
    var txt = document.createElement('span'); txt.className = 'ac-msp-txt';
    var ti = document.createElement('span'); ti.className = 'ac-msp-titre'; ti.textContent = titreCourt(p);
    txt.appendChild(ti);
    if (avecCat) { var ca = document.createElement('span'); ca.className = 'ac-msp-cat'; ca.textContent = libCategorie(p.categorie); txt.appendChild(ca); }   // utile seulement si la liste mélange plusieurs catégories
    var ck = document.createElement('span'); ck.className = 'ac-msp-ck'; ck.setAttribute('aria-hidden', 'true'); ck.innerHTML = svg(P_CHECK);   // constante
    carte.appendChild(num); carte.appendChild(txt); carte.appendChild(ck);
    lab.appendChild(inp); lab.appendChild(carte); li.appendChild(lab);
    return li;
  }
  function fillMsp() {
    if (!el.acMsp) return;
    var s = S.sel, pages = [], liste = [];
    if (s.f && s.c && s.s && s.sit) { try { pages = MSP.biblio.pagesEvaluation(s.f); } catch { pages = []; } }
    pages.forEach(function (p, j) { if (p.ref && dansSituation(p, s.sit)) liste.push({ p: p, j: j }); });
    if (s.msp && !liste.some(function (x) { return x.p.ref === s.msp; })) s.msp = '';   // choix devenu sans objet
    el.acMsp.hidden = !liste.length;
    el.acMspListe.replaceChildren();
    liste.forEach(function (x) { el.acMspListe.appendChild(carteMsp(x.p, x.j, s.sit === SIT_TOUTES)); });
    el.acMspNb.textContent = String(liste.length);
  }
  /* Après un choix de situation : amène le menu « Situation » en haut de l'écran (il reste modifiable) avec la liste des MSP juste dessous */
  function versListeMsp() {
    if (!el.acMsp || el.acMsp.hidden || !el.selSit || !el.home) return;
    requestAnimationFrame(function () {
      var h = el.home.getBoundingClientRect(), c = el.selSit.parentNode.getBoundingClientRect();
      var reduit = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      el.home.scrollTo({ top: Math.max(0, el.home.scrollTop + (c.top - h.top) - 10), behavior: reduit ? 'auto' : 'smooth' });
    });
  }
  function syncHomeBar() { el.btnStart.setAttribute('aria-disabled', (S.sel.s && (S.sel.sit || !situationActive()) && (S.sel.msp || !mspActive())) ? 'false' : 'true'); }

  /* Valider : ouvre le document de l'officier choisi puis directement la MSP choisie (étape 1) */
  function validateHome() {
    var s = S.sel;
    if (!contexteSel()) { toast('Ouvre les MSP depuis le livret d\u2019un officier-\u00e9l\u00e8ve : la saisie est bloqu\u00e9e.', 'err'); return; }
    if (!s.s || (situationActive() && !s.sit) || (mspActive() && !s.msp)) { toast("Choisir d'abord la formation, le code, l’officier-élève, la situation et la MSP."); return; }
    var st = resoudre(s.f, s.c, s.s);
    if (!st) { toast('Officier-élève introuvable dans la liste de cet appareil.', 'err'); fillHome(); return; }
    if (!S.st || S.st.formation !== st.formation || S.st.code !== st.code || S.st.id !== st.id || S.stale) {   // S.stale : sauvegarde mise à jour par le stockage central
      ecrireAuto();
      if (!activer(st)) return;
    }
    demanderStockagePersistant();
    var j = -1;
    S.doc.pages.forEach(function (p, k) { if (s.msp && p.ref === s.msp) j = k; });
    if (j < 0) { toast('MSP introuvable pour cet officier-élève : la choisir à nouveau.', 'err'); fillHome(); syncHomeBar(); return; }
    openMsp(j, 0);
  }

  /* ======================================================================
     10. Navigation
     ====================================================================== */
  function stopMemo() {
    if (T.memo) { clearInterval(T.memo); T.memo = 0; }
    S.ui.forEach(function (u) { u.memo = false; u.memoR = -1; });
    if (RECO) { var r = RECO; RECO = null; try { r.stop(); } catch { /* déjà arrêtée */ } }
  }
  function armerRetour() {          // entrée d'historique « garde » : le bouton Retour du système navigue dans l'application
    try { history.pushState({ msp: 1 }, ''); S.guard = true; } catch { /* historique indisponible */ }
  }
  function entrerEcran(scr) {
    stopMemo(); S.menu = false; S.modal = null; S.screen = scr;
    if (scr !== 'home' && !S.guard) armerRetour();
  }
  function goHome() {
    ecrireAuto();
    entrerEcran('home');
    fillHome(); sync(); ecrireEtat();
    el.home.scrollTop = 0;
  }
  function goImport() {
    entrerEcran('import');
    renderImport(); sync();
    el.imp.scrollTop = 0;
    el.impTitle.focus({ preventScroll: true });
  }
  /* Affiche l'étape i de la MSP j */
  function openMsp(j, i) {
    entrerEcran('msp'); S.m = j;
    S.sel.msp = S.doc.pages[j].ref || '';   // l'accueil retrouve la dernière MSP ouverte (effacée par fillMsp si hors de la situation choisie)
    var u = ui(); u.i = i || 0; u.tryVal = false;
    buildMsp(); sync(); ecrireEtat();
    focusSlide(u.i);
  }
  function go(i) {
    var u = ui(); if (!u) return;
    stopMemo(); u.i = i; if (i < NB_LECTURE) u.vis[i] = true;
    S.menu = false;
    var sl = $('#sl' + i); if (sl) sl.scrollTop = 0;
    sync(); planifierAuto(); ecrireEtat();
  }
  /* Place le focus sur le titre de l'étape affichée (lecteur d'écran, clavier) sans faire défiler */
  function focusSlide(i) {
    var h = $('#sl' + i + ' .tab');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  function openMenu() {
    if (S.screen !== 'msp') return;
    lastFocus = document.activeElement; S.menu = true; renderDrawer(); sync();
    /* Liste des MSP dépliée : amenée en haut du tiroir (sinon retour en haut) */
    el.drBody.scrollTop = S.mo ? Math.max(0, el.btnMo.offsetTop - el.drBody.offsetTop - 6) : 0;
    $('#btnClose').focus({ preventScroll: true });
  }
  function closeMenu(restore) {
    if (!S.menu) return;
    S.menu = false; sync();
    if (restore !== false) restoreFocus(el.btnMenu);
  }
  /* Rend le focus à l'élément d'origine s'il est encore visible, sinon à un repli */
  function restoreFocus(fallback) {
    var t = (lastFocus && document.contains(lastFocus) && !lastFocus.disabled && lastFocus.getClientRects().length) ? lastFocus : fallback;
    try { t.focus(); } catch { /* élément indisponible */ }
  }

  /* ----- Fenêtre de confirmation (dévalidation, suppression d'une liste, remplacement de saisies) ----- */
  function confirmer(o) {
    lastFocus = document.activeElement;
    S.modal = o;
    $('#mdlT').textContent = o.titre;
    $('#mdlD').textContent = o.texte;
    $('#mdlOk').textContent = o.ok || 'Confirmer';
    var d = $('#mdlDate'); d.textContent = o.date || ''; d.hidden = !o.date;
    $('#mdlIc').innerHTML = o.icone === 'lock' ? svgLock() : svgTrash();
    sync(); $('#mdlCancel').focus();
  }
  function closeModal(restore) {
    if (!S.modal) return;
    S.modal = null; sync();
    if (restore !== false) restoreFocus(S.screen === 'msp' ? el.btnMenu : el.btnHome);
  }

  /* ----- Mémo vocal : dictée vers les axes d'amélioration (voir MEMO_VOCAL) ----- */
  function syncMemo() {
    var u = ui(), b = $('#btnMemo');
    if (!b || !u) return;
    var lock = !!page().validation, off = lock || !SR, surObs = u.memo && u.memoR === -1;
    b.classList.toggle('on', surObs); b.classList.toggle('locked', off);
    b.setAttribute('aria-pressed', surObs ? 'true' : 'false');
    if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    $('#memoTxt').textContent = surObs ? 'Arrêter · ' + Math.floor(u.memoT / 60) + ':' + p2(u.memoT % 60) : 'Mémo vocal';
    /* Boutons de dictée des commentaires : un par critère, une seule dictée à la fois */
    $$('.memo-ev', el.track).forEach(function (m) {
      var on = u.memo && u.memoR === +m.dataset.r;
      m.classList.toggle('on', on); m.classList.toggle('locked', off);
      m.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (off) m.setAttribute('aria-disabled', 'true'); else m.removeAttribute('aria-disabled');
    });
  }
  /* Champ commentaire : hauteur de deux lignes, jusqu'à quatre si le texte l'exige (100 caractères tiennent en quatre lignes, même sur tablette) ;
     compteur visible à partir de 80 % de la limite */
  function fitCmt(t) {
    var cs = getComputedStyle(t), lh = parseFloat(cs.lineHeight) || 22, pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    t.style.height = 'auto';
    t.style.height = Math.min(Math.max(t.scrollHeight, 2 * lh + pad), 4 * lh + pad) + 'px';
  }
  function majCmt(t) {
    var c = $('#cnt' + t.dataset.r);
    if (!c) return;
    c.textContent = t.value.length + ' / ' + MAX_CMT;
    c.classList.toggle('on', t.value.length >= MAX_CMT * 0.8);
  }
  /* Ajoute le texte reconnu à la fin des axes d'amélioration, par le même chemin que la frappe (événement input :
     assainissement, plafond MAX_OBS, sauvegarde automatique). Ignoré si l'évaluateur a changé de MSP ou si la MSP est validée. */
  function dicter(j, texte, cible) {
    var t = String(texte || '').trim(), p = page();
    var champ = cible >= 0 ? $('#cmt' + cible) : el.obsTa, max = cible >= 0 ? MAX_CMT : MAX_OBS;
    if (!t || S.m !== j || !p || p.validation || !champ) return;
    var cur = champ.value;
    var v = cur + ((cur && !/\s$/.test(cur)) ? ' ' : '') + t;
    if (cur.length >= max) { if (cible < 0) toast('Axes d\u2019am\u00e9lioration limit\u00e9s \u00e0 ' + max + ' caract\u00e8res.'); return; }   // champ plein (ou texte plus long déjà saisi, jamais tronqué)
    champ.value = v.slice(0, max);
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    champ.scrollTop = champ.scrollHeight;
    if (cible >= 0 && v.length >= max) { stopMemo(); syncMemo(); toast('Commentaire limité à ' + max + ' caractères.'); }   // champ plein : la dictée s'arrête
  }
  var ERR_DICTEE = {
    'not-allowed': 'Accès au micro refusé : l\'autoriser dans les réglages du navigateur.',
    'service-not-allowed': 'Dictée vocale non autorisée sur cet appareil.',
    'audio-capture': 'Aucun micro détecté.',
    'network': 'Dictée impossible sans connexion (service de reconnaissance du navigateur).'
  };
  function startMemo(cible) {
    cible = typeof cible === 'number' ? cible : -1;       // -1 : axes d'amélioration ; 0 à 3 : commentaire du critère
    var u = ui(), p = page();
    if (p.validation) { lockedToast(); return; }
    if (u.memo) { stopMemo(); syncMemo(); return; }        // second appui : arrêt (le texte déjà reconnu est conservé)
    if (!SR) { toast('Dictée vocale indisponible sur ce navigateur.', 'err'); return; }
    var j = S.m, r;
    try {
      r = new SR();
      r.lang = 'fr-FR'; r.continuous = true; r.interimResults = false;
      r.onresult = function (ev) {
        var t = '';
        for (var i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) t += ev.results[i][0].transcript + ' ';
        dicter(j, t, cible);
      };
      r.onerror = function (ev) { var m = ERR_DICTEE[ev && ev.error]; if (m) toast(m, 'err'); };   // no-speech, aborted : silencieux
      r.onend = function () { if (RECO === r) { RECO = null; stopMemo(); syncMemo(); } };           // fin spontanée (silence prolongé)
      RECO = r;
      r.start();
    } catch {
      RECO = null;
      toast('Dictée vocale indisponible sur ce navigateur.', 'err');
      return;
    }
    if (!AVERTI_DICTEE) { AVERTI_DICTEE = true; toast('Dictée vocale : selon le navigateur, l’audio peut être traité par un service de reconnaissance en ligne.'); }
    u.memo = true; u.memoR = cible; u.memoT = 0;
    T.memo = setInterval(function () { var x = ui(); if (!x || !x.memo) { stopMemo(); return; } x.memoT++; syncMemo(); }, 1000);   // seul le libellé est mis à jour (pas de rendu du tiroir)
    syncMemo();
  }

  /* ======================================================================
     11. Actions
     ====================================================================== */
  var ACT = {
    home: function () { S.sel = { f: '', c: '', s: '' }; S.sansPresel = true; goHome(); },   // bouton Accueil : tous les champs de l'accueil remis à zéro (sans présélection de la valeur unique)
    menu: function () { openMenu(); },
    closeMenu: function () { closeMenu(); },
    mo: function () { S.mo = !S.mo; renderDrawer(); },
    step: function (t) {
      var depuisTiroir = !!t.closest('#drawer');
      go(+t.dataset.i);
      if (depuisTiroir) focusSlide(ui().i);
    },
    prev: function () { var u = ui(); if (u.i > 0) go(u.i - 1); },
    next: function () {
      var u = ui(), p = page();
      if (u.i < STEPS.length - 1) { go(u.i + 1); return; }
      if (p.validation) goHome();
      else toast("Valider la MSP pour revenir à l'accueil et choisir une autre MSP.");   // retour d'information sur le bouton désactivé
    },
    start: function () { validateHome(); },
    niv: function (t) {
      var p = page(); if (p.validation) { lockedToast(); return; }
      var l = p.evaluation.lignes[+t.dataset.r];
      l.niveau = l.niveau === t.dataset.k ? '' : t.dataset.k;
      touch(); sync();
    },
    cx: function (t) {
      var p = page(); if (p.validation) { lockedToast(); return; }
      var k = t.dataset.k; if (MSP.model.COMPLEXITES.indexOf(k) < 0) return;
      p.complexite = p.complexite === k ? '' : k;            // un second appui sur la case cochée la décoche (comme la version web)
      MSP.biblio.definirComplexite(p.ref, p.complexite);     // propriété de la fiche : pas de touch() (ne fige pas la version)
      sync();
    },
    memo: function () { if (MEMO_VOCAL) startMemo(-1); },
    memoev: function (t) { if (MEMO_VOCAL) startMemo(+t.dataset.r); },
    val: function () {
      var p = page(), u = ui();
      if (p.validation) {
        confirmer({ titre: 'Dévalider cette MSP ?', texte: 'La dévalidation déverrouille les niveaux, les observations et le formateur. Les saisies sont conservées.', ok: 'Dévalider', date: stamp(p.validation), icone: 'lock', fn: function () {
          p.validation = ''; touch(); sync();
          try { $('#valBtn').focus(); } catch { /* bouton absent */ }
          toast('MSP dévalidée : saisies déverrouillées.');
        } });
        return;
      }
      if (!canVal(p)) { u.tryVal = true; sync(); return; }
      stopMemo();
      var fo = formateurCtx();
      if (fo) { if (!nomFormateur(p)) p.formateur.nom = fo.nom.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); p.formateur.role = fo.libelle; }
      p.validation = new Date().toISOString(); touch(); sync(); toast('MSP validée.');
      ecrireAuto();   // une validation n'attend pas le regroupement des frappes
      /* Le bouton rouge reste entièrement visible au-dessus de la barre de navigation */
      try { $('#valBtn').scrollIntoView({ block: 'nearest' }); } catch { /* défilement indisponible */ }
    },
    mdlCancel: function () { closeModal(); },
    mdlOk: function () {
      var m = S.modal; if (!m) return;
      closeModal(false);
      m.fn();
    },
    pickMsp: function (t) { openMsp(+t.dataset.j, 0); },
    save: function () { exporterJson(); },
    goImport: function () { goImport(); },
    pickJson: function () { el.fileJson.value = ''; el.fileJson.click(); },
    syncNow: function () {
      if (!MSP.synchro) return;
      if (besoinReconnexion(MSP.synchro.etat())) { reconnecter(); return; }
      MSP.synchro.synchroniser();
    },
    install: function () {
      if (!evInstall) return;
      evInstall.prompt();
      evInstall.userChoice.then(function () { evInstall = null; renderInstall(); }, function () { /* refus ou abandon */ });
    },
    maj: function () {
      ecrireAuto();
      majDemandee = true;     // seul le choix de l'utilisateur recharge la page (jamais la première installation du service worker)
      if (swReg && swReg.waiting) swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
  };

  /* Première saisie sur une version de fiche : cette version ne sera plus modifiée (comme MSP.biblio dans la version web) */
  function touch() {
    var p = page();
    if (p && p.ref) MSP.biblio.figer(p.ref, p.fv);
    planifierAuto();
  }

  /* ======================================================================
     12. Export du dossier (JSON identique à celui de la version web)
     ====================================================================== */
  function telecharger(contenu, nom) {
    var url = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url; a.download = nom; a.hidden = true;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }
  function exporterJson() {
    if (!S.doc || !S.st) { toast('Aucun dossier à sauvegarder : choisir un officier.'); return; }
    ecrireAuto();
    var contenu = JSON.stringify(MSP.model.serialiser(S.doc), null, 2);
    /* Nom sans accents : certains navigateurs mobiles perdent le nom d'un fichier téléchargé qui en contient (observé sous Chromium) */
    var nom = nomFichier(S.doc.nom, 'json').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    var fichier;
    try { fichier = new File([contenu], nom, { type: 'application/json' }); } catch { fichier = null; }
    /* Feuille de partage du système (enregistrer dans Fichiers, envoyer) quand elle accepte les fichiers, sinon téléchargement */
    if (fichier && navigator.share && navigator.canShare && navigator.canShare({ files: [fichier] })) {
      navigator.share({ files: [fichier], title: nom }).then(function () { toast('Dossier partagé.'); }, function (e) {
        if (e && e.name === 'AbortError') return;      // partage annulé par l'utilisateur
        telecharger(contenu, nom); toast('Dossier téléchargé.');
      });
      return;
    }
    telecharger(contenu, nom);
    toast('Dossier téléchargé.');
  }

  /* ======================================================================
     13. Import : dossier d’un officier-élève (JSON). Les listes d’officiers-élèves viennent de la version web par le stockage central.
     ====================================================================== */
  function resultat(id, msg, err) {
    var n = $('#' + id); n.textContent = msg; n.classList.toggle('err', !!err);
  }
  function lireFichier(f, max, mode, ok, ko) {
    if (!f) return;
    if (f.size > max) { ko('fichier trop volumineux (' + Math.round(max / 1048576) + ' Mo au maximum)'); return; }
    var r = new FileReader();
    r.onerror = function () { ko('lecture du fichier impossible'); };
    r.onload = function () { ok(r.result); };
    if (mode === 'buffer') r.readAsArrayBuffer(f); else r.readAsText(f, 'utf-8');
  }

  function importerJson(f) {
    resultat('jsonRes', '');
    lireFichier(f, TAILLE_MAX_JSON, 'texte', function (texte) {
      var obj, doc;
      try { obj = JSON.parse(texte); } catch { resultat('jsonRes', 'Ouverture impossible : fichier JSON illisible.', true); return; }
      try { doc = MSP.model.valider(obj); } catch (e) { resultat('jsonRes', 'Ouverture impossible : ' + e.message + '.', true); return; }
      if (!doc.stagiaire) { resultat('jsonRes', 'Ouverture impossible : ce fichier ne désigne aucun officier-élève (dossier ouvert en mode évaluation requis).', true); return; }
      var st = resoudre(doc.stagiaire.formation, doc.stagiaire.code, doc.stagiaire.id);
      if (!st) {
        resultat('jsonRes', 'Ouverture impossible : ' + doc.stagiaire.id + ' ne figure pas dans la liste ' + doc.stagiaire.formation + ' ' + doc.stagiaire.code + ' de cet appareil. Synchroniser d\'abord les listes de la version web (bouton « Synchroniser » de cet écran).', true);
        return;
      }
      var base;
      try { MSP.biblio.charger(); base = MSP.model.documentStagiaire(st); }
      catch (e) { resultat('jsonRes', 'Ouverture impossible : ' + e.message + '.', true); return; }
      /* Seules les saisies de l'évaluateur sont reprises du fichier : le contenu des fiches reste celui de la bibliothèque */
      var res = MSP.model.fusionnerEvaluation(base, doc);
      var saisies = MSP.model.saisies(base).concat(res.orphelines);
      function appliquer() {
        ecrireAuto();
        if (!activer(st, saisies)) return;
        ecrireAuto();
        S.sel = { f: st.formation, c: st.code, s: st.id };
        var msg = '« ' + f.name + ' » ouvert : ' + plural(saisies.length, 'MSP avec saisies', 'MSP avec saisies') + ' pour ' + st.identite + '.';
        if (res.ignorees) msg += '\n' + plural(res.ignorees, 'saisie conservée', 'saisies conservées') + ' sans MSP correspondante (fiche archivée ou version inconnue).';
        resultat('jsonRes', msg, false);
        goHome();            // l'officier est présélectionné : choisir la situation puis la MSP
        toast(msg);
      }
      var ancienne = lireAutosave(st);
      if (ancienne && ancienne.saisies.length) {
        confirmer({ titre: 'Remplacer les saisies de cet appareil ?', texte: 'Des saisies sont déjà enregistrées sur cet appareil pour ' + st.identite + '. Elles seront remplacées par celles du fichier.', ok: 'Remplacer', icone: 'trash', fn: appliquer });
      } else appliquer();
    }, function (m) { resultat('jsonRes', 'Ouverture impossible : ' + m + '.', true); });
  }

  /* Listes reçues de la version web (lecture seule) et état du stockage central */
  function renderImport() {
    MSP.listes.charger();
    var ls = MSP.listes.toutes();
    el.impListes.innerHTML = ls.map(function (l) {
      return '<li><span>' + esc(l.formation + ' ' + l.code) + ' · ' + plural(l.stagiaires.length, 'officier-élève', 'officiers-élèves') + '</span></li>';
    }).join('');
    el.listeVide.hidden = ls.length > 0;
    renderSync();
    renderInstall();
  }
  /* État de la synchronisation : pastille de l'en-tête (toujours) et texte détaillé de l'écran d'import */
  function renderSync() {
    var e = MSP.synchro ? MSP.synchro.etat() : { statut: 'inactif', attente: 0, conflits: 0, derniere: '' };
    var txt = MSP.synchro ? MSP.synchro.libelle(e.statut) : 'Synchronisation indisponible';
    if (e.derniere && e.statut === 'ok') {
      var d = new Date(e.derniere);
      txt += ' à ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
    }
    if (e.conflits) txt += '. ' + plural(e.conflits, 'conflit conservé à part (la version la plus récente est utilisée)', 'conflits conservés à part (la version la plus récente est utilisée)');
    el.topSync.dataset.etat = e.statut === 'ok' && e.conflits ? 'conflit' : e.statut;
    el.topSync.title = txt;
    el.topSync.setAttribute('aria-label', txt);
    if (el.syncRes) el.syncRes.textContent = txt + '.';
    if (el.btnSync) el.btnSync.textContent = besoinReconnexion(e) ? 'Se reconnecter' : 'Synchroniser maintenant';
    majVide();
  }

  /* Session Cloudflare Access expirée (401 ou redirection vers l'identification) : se reconnecter règle le problème. 403 = compte ou configuration : non. */
  function besoinReconnexion(e) { return !!e && e.statut === 'auth' && e.detail !== '403'; }
  /* Recharge la page : Access redemande l'identification si la session a expiré. Saisies et reprise sont écrites au départ de la page (pagehide). */
  function reconnecter() { window.location.reload(); }

  /* Accueil sans liste (premier lancement, données du navigateur effacées) : dit pourquoi et propose l'action utile */
  function texteVide(e) {
    var d = e.detail;
    if (e.statut === 'en-cours') return 'Chargement des listes depuis la version web en cours.';
    if (e.statut === 'hors-ligne') return 'Aucune liste sur cet appareil et pas de connexion. Se connecter au réseau : les listes sont reçues une seule fois, puis restent disponibles hors connexion.';
    if (e.statut === 'auth') return d === '403' ? 'Accès refusé (403). Vérifier le compte utilisé ou prévenir l\'administrateur.' : 'Aucune liste sur cet appareil. Une connexion est requise (Cloudflare Access) pour les recevoir : appuyer sur « Se reconnecter », puis s\'identifier.';
    if (e.statut === 'indisponible') return d === '503' ? 'Stockage central non configuré (503). Prévenir l\'administrateur.' : 'Serveur indisponible' + (d ? ' (' + d + ')' : '') + '. Réessayer dans un instant.';
    if (e.statut === 'ok') return 'Connecté, mais aucune liste n\'a encore été créée dans la version web.';
    return 'Aucune liste d’officiers-élèves sur cet appareil. Les listes sont créées dans la version web et reçues ici par synchronisation.';
  }
  function majVide() {
    if (!el.acVide) return;
    var vide = formations().length === 0;
    el.acVide.hidden = !vide;
    if (el.btnLoad) el.btnLoad.hidden = !vide;
    if (!vide) return;
    var e = MSP.synchro ? MSP.synchro.etat() : { statut: 'inactif', detail: '' };
    el.acVide.textContent = texteVide(e);
    if (el.btnLoad) el.btnLoad.textContent = besoinReconnexion(e) ? 'Se reconnecter' : 'Charger les listes';
  }

  /* ======================================================================
     14. Installation et service worker
     ====================================================================== */
  function installee() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function estIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function renderInstall() {
    var t = $('#impInstallTxt'), b = $('#btnInstall');
    b.hidden = !evInstall;
    if (installee()) t.textContent = 'Application installée sur cet appareil.';
    else if (evInstall) t.textContent = 'Installer l\'application permet de l\'ouvrir en plein écran et de la lancer hors connexion.';
    else if (estIos()) t.textContent = 'Dans Safari, toucher le bouton Partager puis « Sur l\'écran d\'accueil ».';
    else t.textContent = 'Utiliser le menu du navigateur : « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».';
  }
  /* Stockage persistant : demande faite à la première ouverture d'un officier (le navigateur peut refuser sans le dire) */
  function demanderStockagePersistant() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(null, function () { /* refus */ }); } catch { /* indisponible */ }
  }
  function afficherMaj(reg) { swReg = reg; el.upd.hidden = false; }
  function enregistrerSW() {
    if (!('serviceWorker' in navigator)) return;
    var rechargement = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (rechargement || !majDemandee) return;
      rechargement = true; ecrireAuto(); location.reload();
    });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      swReg = reg;
      if (reg.waiting && navigator.serviceWorker.controller) afficherMaj(reg);
      reg.addEventListener('updatefound', function () {
        var nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', function () {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) afficherMaj(reg);
        });
      });
    }, function () { /* enregistrement impossible (http hors localhost, navigation privée...) : l'application reste utilisable en ligne */ });
    /* Au retour dans l'application : recherche d'une nouvelle version (au plus une fois par heure) */
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible' || !swReg || Date.now() - T.maj < 3600000) return;
      T.maj = Date.now();
      swReg.update().then(null, function () { /* hors connexion */ });
    });
  }

  /* ======================================================================
     15. Événements
     ====================================================================== */
  function bind() {
    el.app.addEventListener('click', function (e) {
      var t = e.target.closest('[data-act]');
      if (!t || !el.app.contains(t) || t.disabled) return;
      var fn = ACT[t.dataset.act]; if (fn) fn(t, e);
    });
    el.selF.addEventListener('change', function () { S.sansPresel = false; S.sel = { f: el.selF.value, c: '', s: '', sit: '', msp: '' }; fillCodes(); fillStag(); syncHomeBar(); });
    el.selC.addEventListener('change', function () { S.sel.c = el.selC.value; S.sel.s = ''; S.sel.sit = ''; S.sel.msp = ''; fillStag(); syncHomeBar(); });
    el.selS.addEventListener('change', function () { S.sel.s = el.selS.value; S.sel.sit = ''; S.sel.msp = ''; fillSit(); syncHomeBar(); });
    if (el.selSit) el.selSit.addEventListener('change', function () { S.sel.sit = sitValide(el.selSit.value); S.sel.msp = ''; fillMsp(); syncHomeBar(); versListeMsp(); });
    if (el.acMspListe) el.acMspListe.addEventListener('change', function (e) { if (e.target && e.target.name === 'acMspChoix') { S.sel.msp = e.target.value; syncHomeBar(); } });
    el.fileJson.addEventListener('change', function () { importerJson(el.fileJson.files[0]); });

    /* Saisie : observations (texte brut converti en paragraphes) et formateur (texte échappé) */
    el.track.addEventListener('input', function (e) {
      var p = page(); if (!p || p.validation) return;
      if (e.target.id === 'obsTa') { p.observations = texteVersHtml(e.target.value); touch(); sync(); }
      else if (e.target.id === 'nomIn') { p.formateur.nom = escTexte(e.target.value); touch(); sync(); }
      else if (e.target.classList && e.target.classList.contains('ev-ta')) {      // commentaire d'un critère : une seule ligne logique, 100 caractères au plus
        var c = e.target;
        if (/[\r\n]/.test(c.value)) c.value = c.value.replace(/\s*[\r\n]+\s*/g, ' ').slice(0, MAX_CMT);
        p.evaluation.lignes[+c.dataset.r].commentaire = escTexte(c.value);
        majCmt(c); fitCmt(c); touch(); sync();
      }
    });
    el.track.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('ev-ta')) e.preventDefault();   // pas de saut de ligne dans un commentaire
    });
    window.addEventListener('resize', function () { $$('.ev-ta', el.track).forEach(fitCmt); });   // rotation, clavier virtuel : hauteur des commentaires recalculée
    /* Un champ en lecture seule (MSP validée) touché explique le verrou */
    el.track.addEventListener('click', function (e) {
      var p = page(); if (p && p.validation && (e.target.id === 'obsTa' || e.target.id === 'nomIn' || (e.target.classList && e.target.classList.contains('ev-ta')))) lockedToast();
    });

    /* Balayage latéral : doigt ou stylet uniquement (la souris sélectionne du texte), défilement vertical préservé par
       touch-action:pan-y sur les zones défilantes (css/mobile.css) */
    var x0 = null, y0 = 0;
    el.stage.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' || !e.isPrimary || S.screen !== 'msp' || S.menu || S.modal || (e.target.closest && e.target.closest('textarea,input,select,a'))) { x0 = null; return; }
      x0 = e.clientX; y0 = e.clientY;
    });
    el.stage.addEventListener('pointerup', function (e) {
      if (x0 === null) return;
      var dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        var u = ui(), ni = Math.max(0, Math.min(STEPS.length - 1, u.i + (dx < 0 ? 1 : -1)));
        if (ni !== u.i) go(ni);
      }
    });
    el.stage.addEventListener('pointercancel', function () { x0 = null; });

    /* Piège à focus : Tab et Maj+Tab restent dans le tiroir ou la fenêtre ouverte */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var box = S.modal ? $('.mdl') : (S.menu ? el.drawer : null); if (!box) return;
      var f = $$('button:not(:disabled),a[href],[tabindex="0"]', box).filter(function (n) { return n.getClientRects().length; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (!box.contains(a) || (e.shiftKey && a === first)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (S.modal) closeModal(); else if (S.menu) closeMenu();
    });

    /* Bouton Retour du système : un niveau en arrière dans l'application, l'accueil est le dernier niveau */
    window.addEventListener('popstate', function () {
      S.guard = false;
      if (S.modal) { closeModal(); armerRetour(); return; }
      if (S.menu) { closeMenu(); armerRetour(); return; }
      if (S.screen === 'msp' || S.screen === 'import') { goHome(); return; }
      toast('Appuyer encore sur Retour pour quitter.');
    });

    /* Rien ne doit se perdre quand l'application passe en arrière-plan (ou est fermée par le système) */
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { ecrireAuto(); ecrireEtat(); } });
    window.addEventListener('pagehide', function () { ecrireAuto(); ecrireEtat(); });
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); evInstall = e; renderInstall(); });
    window.addEventListener('appinstalled', function () { evInstall = null; renderInstall(); });
  }

  /* ======================================================================
     16. Stockage central (MSP.synchro)
     ====================================================================== */
  /* Clé du stagiaire en cours d'évaluation (écran « MSP ») : sa sauvegarde n'est jamais remplacée sous les yeux de
     l'évaluateur ; une version reçue du serveur est différée jusqu'au retour à l'accueil */
  function cleOuverte() {
    return (S.st && S.screen === 'msp') ?MSP.synchro.cleSaisie(S.st.formation, S.st.code, S.st.id) : '';
  }
  function demarrerSynchro() {
    if (!MSP.synchro) { renderSync(); return; }
    MSP.synchro.definirOuvert(cleOuverte);
    MSP.synchro.surEtat(renderSync);
    MSP.synchro.surMaj(function (cles) {
      /* Listes ou sauvegardes reçues : écran courant remis à jour (jamais pendant la saisie d'une MSP) */
      if (S.st && cles.indexOf(MSP.synchro.cleSaisie(S.st.formation, S.st.code, S.st.id)) >= 0) S.stale = true;
      if (S.screen === 'home') { fillHome(); syncHomeBar(); }
      else if (S.screen === 'import') renderImport();
    });
    MSP.synchro.surConflit(function () { toast('Conflit de synchronisation : une version a été conservée à part, la plus récente est utilisée.', 'err'); });
    /* Les listes viennent de la version web : cet appareil les reçoit sans jamais les modifier ni les supprimer */
    MSP.synchro.demarrer({ lectureSeule: ['liste', 'masquees'] });
  }

  /* ======================================================================
     17. Démarrage
     ====================================================================== */
  function init() {
    ['app', 'top', 'seg', 'stage', 'track', 'home', 'imp', 'impTitle', 'bar', 'barHome', 'drawer', 'drBody', 'scrim', 'modal', 'toast', 'upd',
      'topK', 'topT', 'topLock', 'topCnt', 'btnHome', 'btnMenu', 'btnPrev', 'btnNext', 'btnStart', 'btnMo', 'drOfc', 'drSteps', 'drMsps',
      'selF', 'selC', 'selS', 'selSit', 'acMsp', 'acMspListe', 'acMspNb', 'acVide', 'btnLoad', 'btnSync', 'fileJson', 'impListes', 'listeVide', 'topSync', 'syncRes']
      .forEach(function (id) { el[id] = document.getElementById(id); });
    purger();
    try { history.replaceState({ msp: 0 }, ''); } catch { /* historique indisponible */ }   // entrée de base du bouton Retour
    try { MSP.biblio.charger(); } catch { /* bibliothèque illisible : l'ouverture d'un officier signalera l'erreur */ }
    bind();
    fillHome(); syncHomeBar(); renderInstall(); sync();
    /* Reprise : dernier officier, MSP et étape (si la liste et le stagiaire existent toujours). Un ancien état « liste » (écran supprimé) revient à l'accueil. */
    var e = lireEtat();
    if (e) {
      var st = resoudre(e.f, e.c, e.s);
      if (st) {
        S.sel = { f: st.formation, c: st.code, s: st.id, sit: sitValide(e.sit) };
        fillHome(); syncHomeBar();
        if (activer(st)) {
          if (e.screen === 'msp' && e.j >= 0 && e.j < S.doc.pages.length) { S.ui[e.j].i = Math.max(0, Math.min(STEPS.length - 1, e.i)); openMsp(e.j, S.ui[e.j].i); }
          else sync();
        }
      }
    }
    /* Démarrage sur l'accueil : tous les champs vides (la reprise ne préremplit les menus que pour une MSP ouverte) */
    if (S.screen === 'home') { S.sel = { f: '', c: '', s: '' }; fillHome(); syncHomeBar(); }
    enregistrerSW();
    demarrerSynchro();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.MSP = window.MSP || {});
