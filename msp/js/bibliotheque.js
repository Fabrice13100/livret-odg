/* ==========================================================================
   Concepteur MSP : bibliothèque de fiches MSP
   Une fiche = le contenu d'une MSP (titre, situation, ressources, problématiques, actions, grille d'évaluation),
   sans aucune saisie d'évaluateur (niveaux, observations, formateur, validation).
   - Socle : les 16 fiches de data-modele.js (MSP.MODELE_1), en lecture seule, ref « msp-N ».
   - Fiches créées : stockées dans le navigateur (localStorage) et écrites dans js/data-fiches.js (MSP.FICHES) quand le
     dossier de l'application est lié (API File System Access, Chrome et Edge). Les deux sources sont fusionnées au chargement.
   - Versions : chaque fiche garde ses versions. Une version « figée » (déjà utilisée dans une évaluation) n'est jamais
     modifiée : une modification crée la version suivante. Une MSP déjà évaluée garde ainsi le contenu qu'elle a reçu.
   - Publication automatique : une fiche entre dans la liste des évaluations dès que son titre et sa situation sont renseignés.
   - Archivage : une fiche archivée n'est plus proposée en évaluation, ses évaluations déjà faites sont conservées.
   Dépend de : sanitize.js, model.js, data-modele.js, data-portail.js (formation active), data-fiches.js (facultatif)
   ========================================================================== */
(function (MSP) {
  'use strict';

  var CLE = 'concepteur_msp.bibliotheque';          // localStorage : { v, enregistreLe, fiches }
  var VERSION = 1;
  var FORMAT_EXPORT = 'concepteur-msp-fiches';       // fichier JSON d'export / import des fiches créées
  var DELAI_SAUVEGARDE = 500;                        // regroupement des frappes avant écriture locale (ms)
  var DELAI_DISQUE = 1500;                           // regroupement avant écriture dans le dossier (ms)
  var FICHIER_DISQUE = 'data-fiches.js';
  var IDB_NOM = 'concepteur_msp', IDB_STORE = 'handles', IDB_CLE = 'dossier';

  var MAX_SUPPRIMEES = 500;                          // brouillons supprimés mémorisés (évite leur retour depuis une ancienne copie)
  var etat = { fiches: [], supprimees: [], complexites: {} };   // fiches créées (hors socle) ; supprimees : [{ ref, le }] ;
                                                                // complexites : niveau des fiches du modèle (lecture seule) { 'msp-N': { c, maj } }
  var socleCache = null;
  var t = { save: 0, disque: 0 };
  var disque = { handle: null, etat: 'inconnu', ecriture: false, rejouer: false, derniere: '' };
  var ecouteurs = [];

  function maintenant() { return new Date().toISOString(); }
  function uid() { return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function brut(h) { return MSP.texteBrut(h || ''); }
  function formationDefaut() { return (MSP.portail && MSP.portail.FORMATION_ACTIVE) || 'ODG'; }
  function dateIso(v) {
    if (typeof v !== 'string' || v.length > 40) return '';
    var d = new Date(v);
    return isNaN(d.getTime()) ? '' : d.toISOString();
  }
  /* Niveau de complexité d'une fiche : « simple », « derivee », « complexe », ou chaîne vide (non renseigné) */
  function complexiteValide(v) { return MSP.model.COMPLEXITES.indexOf(v) >= 0 ? v : ''; }
  /* Niveaux des fiches du modèle, issus du stockage ou d'un fichier : { 'msp-N': { c: niveau, maj: date ISO } } (seules les références « msp-N » sont admises) */
  function complexitesValides(o) {
    var res = {};
    if (!o || typeof o !== 'object' || !o.complexites || typeof o.complexites !== 'object') return res;
    Object.keys(o.complexites).forEach(function (ref) {
      var v = o.complexites[ref];
      if (!/^msp-\d{1,4}$/.test(ref) || !v || typeof v !== 'object') return;
      res[ref] = { c: complexiteValide(v.c), maj: dateIso(v.maj) };
    });
    return res;
  }
  /* Fusion de deux séries de niveaux : pour chaque fiche, la modification la plus récente l'emporte (à égalité : la seconde série) */
  function fusionnerComplexites(a, b) {
    var res = {};
    [a, b].forEach(function (src) {
      Object.keys(src).forEach(function (ref) {
        if (!Object.prototype.hasOwnProperty.call(res, ref) || res[ref].maj <= src[ref].maj) res[ref] = src[ref];
      });
    });
    return res;
  }
  function num(n) { var x = parseInt(n, 10); return isNaN(x) ? Infinity : x; }
  function comparerNumero(a, b) {
    var x = num(a.numero), y = num(b.numero);
    if (x !== y) return x < y ? -1 : 1;
    return a.ref < b.ref ? -1 : (a.ref > b.ref ? 1 : 0);
  }
  /* Trie des pages (évaluation) par numéro puis par référence, en place */
  function trierPages(pages) { return pages.sort(comparerNumero); }

  /* ----- Contenu d'une fiche <-> page ----- */
  function contenuDepuisPage(p) {
    return {
      titre: p.titre, situation: p.situation, ressources: p.ressources, problematiques: p.problematiques, actions: p.actions,
      evaluation: {
        referentiel: p.evaluation.referentiel,
        lignes: p.evaluation.lignes.map(function (l) { return { label: l.label, texte: l.texte }; })
      }
    };
  }
  function appliquerContenu(p, c) {
    p.titre = c.titre; p.situation = c.situation; p.ressources = c.ressources; p.problematiques = c.problematiques; p.actions = c.actions;
    p.evaluation.referentiel = c.evaluation.referentiel;
    p.evaluation.lignes.forEach(function (l, i) { l.label = c.evaluation.lignes[i].label; l.texte = c.evaluation.lignes[i].texte; });
  }
  /* Contenu venant du stockage ou d'un fichier : toujours assaini (même règles que le modèle) */
  function s(v, mono, liens) { return typeof v === 'string' ? MSP.sanitize(v, mono, liens) : ''; }
  function contenuValide(c) {
    c = (c && typeof c === 'object') ? c : {};
    var def = MSP.model.nouvellePage('1');
    var ev = (c.evaluation && typeof c.evaluation === 'object') ? c.evaluation : {};
    var src = Array.isArray(ev.lignes) ? ev.lignes : [];
    return {
      titre: s(c.titre, true), situation: s(c.situation), ressources: s(c.ressources, false, true), problematiques: s(c.problematiques), actions: s(c.actions),
      evaluation: {
        referentiel: typeof ev.referentiel === 'string' ? s(ev.referentiel, true) : def.evaluation.referentiel,
        lignes: def.evaluation.lignes.map(function (d, i) {
          var l = (src[i] && typeof src[i] === 'object') ? src[i] : {};
          return { label: typeof l.label === 'string' ? s(l.label, true) : d.label, texte: s(l.texte) };
        })
      }
    };
  }

  /* ----- Fiches ----- */
  function ficheValide(f) {
    if (!f || typeof f !== 'object') return null;
    var ref = typeof f.ref === 'string' ? f.ref.replace(/[^\w-]/g, '').slice(0, 60) : '';
    if (!ref || /^msp-/.test(ref)) return null;   // « msp-N » est réservé au socle
    var versions = [];
    (Array.isArray(f.versions) ? f.versions : []).forEach(function (v) {
      if (!v || typeof v !== 'object') return;
      var n = parseInt(v.v, 10);
      if (!(n > 0) || n > 9999) return;
      if (versions.some(function (x) { return x.v === n; })) return;
      versions.push({ v: n, date: dateIso(v.date), figee: !!v.figee, contenu: contenuValide(v.contenu) });
    });
    if (!versions.length) return null;
    versions.sort(function (a, b) { return a.v - b.v; });
    return {
      ref: ref,
      formation: typeof f.formation === 'string' && f.formation ? f.formation.replace(/[^\w-]/g, '').slice(0, 20) : formationDefaut(),
      numero: String(f.numero == null ? '' : f.numero).replace(/\D/g, '').slice(0, 4),
      complexite: complexiteValide(f.complexite),
      categorie: MSP.model.categorieValide(f.categorie),
      publie: !!f.publie,
      archive: !!f.archive,
      maj: dateIso(f.maj),
      versions: versions
    };
  }
  function listeValide(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.fiches)) return [];
    return o.fiches.map(ficheValide).filter(Boolean);
  }
  /* Brouillons supprimés : [{ ref, le }] (le = date ISO de suppression). Une fiche dont la dernière modification n'est pas
     postérieure à sa suppression n'est pas rechargée depuis une ancienne copie (data-fiches.js exporté, autre fichier). */
  function suppresseesValides(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.supprimees)) return [];
    var res = [];
    o.supprimees.forEach(function (s) {
      if (!s || typeof s !== 'object' || typeof s.ref !== 'string') return;
      var ref = s.ref.replace(/[^\w-]/g, '').slice(0, 60), le = dateIso(s.le);
      if (ref && le) res.push({ ref: ref, le: le });
    });
    return res;
  }
  /* Une entrée par référence (la plus récente), au plus MAX_SUPPRIMEES */
  function fusionnerSupprimees(liste) {
    var m = new Map();
    liste.forEach(function (s) { if (!m.has(s.ref) || m.get(s.ref).le < s.le) m.set(s.ref, s); });
    return Array.from(m.values()).sort(function (a, b) { return a.le < b.le ? 1 : (a.le > b.le ? -1 : 0); }).slice(0, MAX_SUPPRIMEES);
  }

  /* Deux exemplaires de la même fiche : celui qui a le plus de versions l'emporte, à égalité le plus récent.
     Les versions figées d'un exemplaire restent figées dans le résultat. */
  function departager(x, y) {
    var gagnant = x, perdant = y;
    if (x.versions.length !== y.versions.length) {
      if (y.versions.length > x.versions.length) { gagnant = y; perdant = x; }
    } else if (y.maj > x.maj) { gagnant = y; perdant = x; }
    perdant.versions.forEach(function (pv) {
      if (!pv.figee) return;
      gagnant.versions.forEach(function (gv) { if (gv.v === pv.v) gv.figee = true; });
    });
    return gagnant;
  }
  /* Map et non objet simple : une référence comme « constructor » ou « __proto__ » (valide pour ficheValide) ne doit jamais
     être confondue avec une propriété héritée d'Object.prototype */
  function fusionner(a, b) {
    var m = new Map();
    a.concat(b).forEach(function (f) {
      m.set(f.ref, m.has(f.ref) ? departager(m.get(f.ref), f) : f);
    });
    return Array.from(m.values());
  }

  function socle() {
    if (socleCache) return socleCache;
    var d = MSP.model.valider(clone(MSP.MODELE_1));
    socleCache = [];
    d.pages.forEach(function (p) {
      var n = brut(p.numero);
      if (!n) return;
      socleCache.push({
        ref: 'msp-' + n, formation: formationDefaut(), numero: n, publie: true, archive: false, socle: true, complexite: p.complexite,
        categorie: p.categorie || MSP.model.categorieModele(n), maj: '',
        versions: [{ v: 1, date: '', figee: false, contenu: contenuDepuisPage(p) }]
      });
    });
    return socleCache;
  }
  function toutes() { return socle().concat(etat.fiches); }
  function fiche(ref) {
    var l = toutes();
    for (var i = 0; i < l.length; i++) if (l[i].ref === ref) return l[i];
    return null;
  }
  function derniere(f) { return f.versions[f.versions.length - 1]; }
  /* Niveau de complexité d'une fiche : propriété de la fiche (jamais d'une version). Fiche du modèle : la surcharge enregistrée l'emporte */
  function complexiteDe(f) {
    if (f.socle && Object.prototype.hasOwnProperty.call(etat.complexites, f.ref)) return etat.complexites[f.ref].c;
    return f.complexite || '';
  }
  function publiable(c) { return brut(c.titre) !== '' && brut(c.situation) !== ''; }

  function prochainNumero() {
    var max = 0;
    toutes().forEach(function (f) { var n = parseInt(f.numero, 10); if (n > max) max = n; });
    return String(max + 1);
  }

  /* Page (structure du modèle de données) construite depuis une version de fiche, saisies d'évaluateur vierges */
  function pageDepuis(f, ver) {
    var p = MSP.model.nouvellePage(f.numero);
    appliquerContenu(p, clone(ver.contenu));
    p.ref = f.ref;
    p.fv = ver.v;
    p.complexite = complexiteDe(f);
    p.categorie = f.categorie || '';
    p.socle = !!f.socle;
    p.brouillon = !f.publie;
    return p;
  }
  /* Contenu figé d'une version donnée (MSP déjà évaluée) : renvoie faux si la version est inconnue */
  function appliquerVersion(p, v) {
    var f = fiche(p.ref);
    if (!f) return false;
    for (var i = 0; i < f.versions.length; i++) {
      if (f.versions[i].v === v) { appliquerContenu(p, clone(f.versions[i].contenu)); p.fv = v; return true; }
    }
    return false;
  }

  /* ----- Chargement et enregistrement local ----- */
  function lireLocal() {
    try {
      var b = localStorage.getItem(CLE);
      var o = b ? JSON.parse(b) : null;
      return { fiches: listeValide(o), supprimees: suppresseesValides(o), complexites: complexitesValides(o) };
    } catch { return { fiches: [], supprimees: [], complexites: {} }; }
  }
  function charger() {
    if (t.save) vider();   // modifications en attente : écrites avant de relire
    var disk, supprDisk, cxDisk;
    try { disk = MSP.FICHES ? listeValide(MSP.FICHES) : []; supprDisk = suppresseesValides(MSP.FICHES); cxDisk = complexitesValides(MSP.FICHES); } catch { disk = []; supprDisk = []; cxDisk = {}; }
    var loc = lireLocal();
    etat.supprimees = fusionnerSupprimees(supprDisk.concat(loc.supprimees));
    etat.complexites = fusionnerComplexites(cxDisk, loc.complexites);
    try { etat.fiches = fusionner(disk, loc.fiches); } catch { etat.fiches = disk; }
    etat.fiches = etat.fiches.filter(function (f) {
      return !etat.supprimees.some(function (s) { return s.ref === f.ref && f.maj <= s.le; });
    });
    etat.fiches.forEach(function (f) { if (!f.numero) f.numero = prochainNumero(); });
  }
  function ecrireLocal() {
    try {
      localStorage.setItem(CLE, JSON.stringify({ v: VERSION, enregistreLe: maintenant(), fiches: etat.fiches, supprimees: etat.supprimees, complexites: etat.complexites }));
      return true;
    } catch { return false; }
  }
  function planifier() {
    clearTimeout(t.save);
    t.save = setTimeout(vider, DELAI_SAUVEGARDE);
  }
  /* Écriture immédiate (fermeture de la page, retour à l'accueil) */
  function vider() {
    clearTimeout(t.save);
    t.save = 0;
    var ok = ecrireLocal();
    if (!ok && MSP.toast) MSP.toast('Enregistrement des fiches impossible dans ce navigateur (stockage plein ou indisponible).', 'err');
    planifierDisque();
    return ok;
  }

  /* ----- Listes ----- */
  /* Une formation qui a au moins une liste de stagiaires importée (js/listes.js, fenêtre « +/- Liste stagiaires ») reçoit toutes les MSP
     publiées et non archivées, y compris celles créées ou modifiées plus tard. Sinon : les MSP de sa formation (champ `formation`). */
  function recoitToutes(formation) {
    return !!MSP.listes && MSP.listes.toutes().some(function (l) { return l.formation === formation; });
  }
  function proposee(f, formation, partage) {
    return f.publie && !f.archive && (partage || f.formation === formation);
  }
  function pagesEvaluation(formation) {
    var tout = recoitToutes(formation);
    return trierPages(toutes().filter(function (f) { return proposee(f, formation, tout); })
      .map(function (f) { return pageDepuis(f, derniere(f)); }));
  }
  function nbEvaluation(formation) {
    var tout = recoitToutes(formation);
    return toutes().filter(function (f) { return proposee(f, formation, tout); }).length;
  }

  function nouveauBrouillon() {
    var p = MSP.model.nouvellePage(prochainNumero());
    p.ref = uid();
    p.fv = 1;
    p.socle = false;
    p.brouillon = true;
    return p;
  }
  /* Conception : une fiche vierge en tête (celle déjà affichée si elle n'a pas été touchée, son numéro est recalculé),
     puis les brouillons (les plus récents d'abord), puis les fiches publiées par numéro (modèle compris) */
  function pagesConception(vierge) {
    var brouillons = etat.fiches.filter(function (f) { return !f.publie && !f.archive; })
      .sort(function (a, b) { return a.maj < b.maj ? 1 : (a.maj > b.maj ? -1 : 0); })
      .map(function (f) { return pageDepuis(f, derniere(f)); });
    var tete;
    if (vierge && !fiche(vierge.ref)) { vierge.numero = prochainNumero(); tete = vierge; }
    else tete = nouveauBrouillon();
    var publiees = trierPages(toutes().filter(function (f) { return f.publie && !f.archive; })
      .map(function (f) { return pageDepuis(f, derniere(f)); }));
    return [tete].concat(brouillons, publiees);
  }

  /* ----- Modifications depuis la conception ----- */
  /**
   * Reporte le contenu de la page dans la bibliothèque (création de la fiche à la première saisie).
   * @returns {{publiee: boolean, retiree: boolean, version: number}|null}
   *   publiee : la fiche vient d'entrer dans la liste des évaluations ; retiree : elle en sort (titre ou situation vidé) ;
   *   version : numéro de la nouvelle version si la précédente était figée (0 sinon)
   */
  function majDepuisPage(p) {
    if (!p.ref || p.socle) return null;
    var evt = { publiee: false, retiree: false, version: 0 };
    var contenu = contenuDepuisPage(p), t0 = maintenant();
    var f = fiche(p.ref);
    if (!f) {
      f = { ref: p.ref, formation: formationDefaut(), numero: String(p.numero), complexite: complexiteValide(p.complexite),
        categorie: MSP.model.categorieValide(p.categorie), publie: false, archive: false, maj: t0,
        versions: [{ v: p.fv || 1, date: t0, figee: false, contenu: contenu }] };
      etat.fiches.push(f);
    }
    var cur = derniere(f);
    if (cur.figee) {
      cur = { v: cur.v + 1, date: t0, figee: false, contenu: contenu };
      f.versions.push(cur);
      evt.version = cur.v;
    } else {
      cur.contenu = contenu;
      cur.date = t0;
    }
    p.fv = cur.v;
    var pub = publiable(contenu);
    if (pub && !f.publie) { f.publie = true; evt.publiee = true; }
    else if (!pub && f.publie && !f.versions.some(function (v) { return v.figee; })) { f.publie = false; evt.retiree = true; }
    p.brouillon = !f.publie;
    f.maj = t0;
    planifier();
    return evt;
  }
  function existe(ref) { return !!fiche(ref); }
  function estPubliee(ref) { var f = fiche(ref); return !!(f && f.publie); }

  /**
   * Niveau de complexité d'une fiche (choix du formateur, en conception comme en évaluation). Propriété de la fiche, hors versions :
   * ne crée aucune version et ne fige rien. Fiche du modèle (lecture seule) : enregistré dans la surcharge `complexites`.
   * @returns {boolean} faux si la fiche n'existe pas encore dans la bibliothèque (brouillon vierge : le niveau est repris à sa création)
   */
  function definirComplexite(ref, c) {
    var f = fiche(ref);
    if (!f) return false;
    c = complexiteValide(c);
    if (f.socle) etat.complexites[ref] = { c: c, maj: maintenant() };
    else { f.complexite = c; f.maj = maintenant(); }
    planifier();
    return true;
  }

  /**
   * Catégorie de situation d'une fiche créée (choix du concepteur). Propriété de la fiche, hors versions : ne crée aucune version.
   * Fiches du modèle : catégorie fixe (table CATEGORIES_MODELE de model.js), jamais modifiée ici.
   * @returns {boolean} faux si la fiche est du modèle ou n'existe pas encore (brouillon vierge : la catégorie est reprise à sa création)
   */
  function definirCategorie(ref, c) {
    var f = fiche(ref);
    if (!f || f.socle) return false;
    f.categorie = MSP.model.categorieValide(c);
    f.maj = maintenant();
    planifier();
    return true;
  }

  /* Première saisie d'évaluation sur une version : elle ne sera plus jamais modifiée (voir majDepuisPage) */
  function figer(ref, v) {
    var f = fiche(ref);
    if (!f || f.socle) return;
    for (var i = 0; i < f.versions.length; i++) {
      if (f.versions[i].v === v) {
        if (!f.versions[i].figee) { f.versions[i].figee = true; planifier(); }
        return;
      }
    }
  }
  function archiver(ref) {
    var f = fiche(ref);
    if (!f || f.socle) return false;
    f.archive = true;
    f.maj = maintenant();
    planifier();
    return true;
  }
  /* Brouillon jamais publié ni évalué : suppression définitive */
  function supprimerBrouillon(ref) {
    var f = fiche(ref);
    if (!f || f.socle || f.publie || f.versions.some(function (v) { return v.figee; })) return false;
    etat.fiches = etat.fiches.filter(function (x) { return x.ref !== ref; });
    etat.supprimees = fusionnerSupprimees(etat.supprimees.concat([{ ref: ref, le: maintenant() }]));
    planifier();
    return true;
  }

  /* ----- Export et import (fichier JSON des fiches créées) ----- */
  function exporter() {
    return { format: FORMAT_EXPORT, version: VERSION, enregistreLe: maintenant(), fiches: clone(etat.fiches), complexites: clone(etat.complexites) };
  }
  /** @throws {Error} si l'objet n'est pas une bibliothèque de fiches MSP */
  function importer(obj) {
    if (!obj || typeof obj !== 'object' || obj.format !== FORMAT_EXPORT || !Array.isArray(obj.fiches)) {
      throw new Error('ce fichier n\'est pas une bibliothèque de fiches MSP');
    }
    var res = { ajoutees: 0, misesAJour: 0, renumerotees: 0 };
    obj.fiches.map(ficheValide).filter(Boolean).forEach(function (e) {
      /* import explicite d'une fiche supprimée : elle revient */
      etat.supprimees = etat.supprimees.filter(function (s) { return s.ref !== e.ref; });
      var idx = -1;
      etat.fiches.forEach(function (f, i) { if (f.ref === e.ref) idx = i; });
      if (idx >= 0) {
        var avant = etat.fiches[idx];
        var gagnant = departager(avant, e);
        if (gagnant !== avant) res.misesAJour++;
        etat.fiches[idx] = gagnant;
      } else {
        if (!e.numero || toutes().some(function (f) { return f.numero === e.numero; })) { e.numero = prochainNumero(); res.renumerotees++; }
        etat.fiches.push(e);
        res.ajoutees++;
      }
    });
    etat.complexites = fusionnerComplexites(etat.complexites, complexitesValides(obj));
    vider();
    return res;
  }

  /* ----- Écriture dans le dossier de l'application (js/data-fiches.js) ----- */
  function disqueSupporte() { return typeof window.showDirectoryPicker === 'function' && !!window.indexedDB; }

  function definirEtat(e) {
    disque.etat = e;
    ecouteurs.forEach(function (fn) { try { fn(e); } catch { /* un écouteur défaillant ne bloque pas les autres */ } });
  }
  function surEtat(fn) { ecouteurs.push(fn); }

  function idb() {
    return new Promise(function (ok, ko) {
      var r = indexedDB.open(IDB_NOM, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(IDB_STORE); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { ko(r.error); };
    });
  }
  function idbLire() {
    return idb().then(function (db) {
      return new Promise(function (ok, ko) {
        var q = db.transaction(IDB_STORE).objectStore(IDB_STORE).get(IDB_CLE);
        q.onsuccess = function () { ok(q.result || null); };
        q.onerror = function () { ko(q.error); };
      });
    });
  }
  function idbEcrire(h) {
    return idb().then(function (db) {
      return new Promise(function (ok, ko) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(h, IDB_CLE);
        tx.oncomplete = function () { ok(); };
        tx.onerror = function () { ko(tx.error); };
      });
    });
  }

  /* Contenu du fichier : sans horodatage, pour qu'une écriture identique soit reconnue et évitée */
  function texteDisque() {
    return '/* Concepteur MSP : fiches créées. Fichier généré automatiquement par l\'application : ne pas modifier à la main.\n' +
      '   Les 16 fiches du modèle restent dans data-modele.js. Chargé en script classique (compatible file://). */\n' +
      '(function (MSP) {\n  \'use strict\';\n  MSP.FICHES = ' + JSON.stringify({ v: VERSION, fiches: etat.fiches, supprimees: etat.supprimees, complexites: etat.complexites }, null, 1) + ';\n})(window.MSP = window.MSP || {});\n';
  }

  function ecrireFichier(dossier, nom, texte) {
    return dossier.getFileHandle(nom, { create: true }).then(function (fh) {
      return fh.createWritable().then(function (w) { return w.write(texte).then(function () { return w.close(); }); });
    });
  }
  /* Écrit js/data-fiches.js ; la version précédente est conservée dans data-fiches.js.bak */
  function ecrireDisque() {
    var texte = texteDisque();
    if (texte === disque.derniere) return Promise.resolve('inchange');
    return disque.handle.getDirectoryHandle('js').then(function (js) {
      return js.getFileHandle(FICHIER_DISQUE, { create: true }).then(function (fh) {
        return fh.getFile().then(function (f) { return f.text(); }).then(function (ancien) {
          if (ancien === texte) { disque.derniere = texte; return 'inchange'; }
          var sauve = ancien ? ecrireFichier(js, FICHIER_DISQUE + '.bak', ancien) : Promise.resolve();
          return sauve.then(function () { return ecrireFichier(js, FICHIER_DISQUE, texte); }).then(function () {
            disque.derniere = texte;
            return 'ok';
          });
        });
      });
    });
  }

  function obtenirHandle() {
    if (disque.handle) return Promise.resolve(disque.handle);
    return idbLire().then(function (h) { return h || null; }, function () { return null; });
  }

  /* Synchronise sans interaction : écrit seulement si le dossier est lié et l'autorisation encore valable */
  function synchroniser() {
    if (!disqueSupporte()) { definirEtat('telechargement'); return Promise.resolve(); }
    if (disque.ecriture) { disque.rejouer = true; return Promise.resolve(); }
    return obtenirHandle().then(function (h) {
      if (!h) { definirEtat('non-lie'); return null; }
      disque.handle = h;
      return h.queryPermission({ mode: 'readwrite' }).then(function (p) {
        if (p !== 'granted') { definirEtat('autorisation'); return null; }
        disque.ecriture = true;
        return ecrireDisque().then(function () { definirEtat('synchro'); }, function () { definirEtat('erreur'); }).then(function () {
          disque.ecriture = false;
          if (disque.rejouer) { disque.rejouer = false; return synchroniser(); }
        });
      });
    }).catch(function () { disque.ecriture = false; definirEtat('erreur'); });
  }
  function planifierDisque() {
    clearTimeout(t.disque);
    t.disque = setTimeout(synchroniser, DELAI_DISQUE);
  }

  /* Choix du dossier : à appeler depuis un clic (geste utilisateur obligatoire) */
  function lier() {
    return window.showDirectoryPicker({ id: 'concepteur-msp', mode: 'readwrite' }).then(function (dir) {
      return Promise.all([dir.getFileHandle('index.html'), dir.getDirectoryHandle('js')]).then(function () { return dir; }, function () {
        throw new Error('dossier');
      });
    }).then(function (dir) {
      disque.handle = dir;
      disque.derniere = '';
      return idbEcrire(dir).then(null, function () { /* mémorisation impossible : valable pour cette session seulement */ }).then(synchroniser);
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      if (e && e.message === 'dossier') { if (MSP.toast) MSP.toast('Dossier incorrect : choisir le dossier qui contient index.html.', 'err'); return; }
      definirEtat('erreur');
    });
  }
  /* Autorisation à renouveler (nouvelle session) : à appeler depuis un clic */
  function autoriser() {
    if (!disque.handle) return lier();
    return disque.handle.requestPermission({ mode: 'readwrite' }).then(function (p) {
      if (p === 'granted') return synchroniser();
      definirEtat('autorisation');
    }, function () { definirEtat('erreur'); });
  }
  /* Navigateurs sans accès au dossier (Firefox, Safari) : téléchargement du fichier à placer dans js/ */
  function telecharger() {
    var url = URL.createObjectURL(new Blob([texteDisque()], { type: 'text/javascript' }));
    var a = document.createElement('a');
    a.href = url; a.download = FICHIER_DISQUE;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    if (MSP.toast) MSP.toast('Fichier téléchargé : remplacer js/' + FICHIER_DISQUE + ' dans le dossier de l\'application.');
  }
  function actionDisque() {
    var e = disque.etat;
    if (e === 'telechargement') { telecharger(); return Promise.resolve(); }
    if (e === 'non-lie') return lier();
    if (e === 'autorisation' || (e === 'erreur' && disque.handle)) return autoriser();
    return synchroniser();
  }

  /* Texte et bouton de l'indicateur de la colonne MSP, selon l'état de l'écriture dans le dossier */
  function libelleEtat() {
    switch (disque.etat) {
      case 'synchro': return { texte: 'Fiches écrites dans le dossier de l\'application.', bouton: '' };
      case 'autorisation': return { texte: 'Autorisation d\'écriture à renouveler pour le dossier.', bouton: 'Autoriser' };
      case 'erreur': return { texte: 'Écriture dans le dossier impossible.', bouton: 'Réessayer' };
      case 'telechargement': return { texte: 'Fiches enregistrées dans ce navigateur. Écriture dans le dossier non prise en charge ici.', bouton: 'Exporter data-fiches.js' };
      default: return { texte: 'Fiches enregistrées dans ce navigateur.', bouton: 'Lier au dossier de l\'application' };
    }
  }

  function initialiser() {
    charger();
    window.addEventListener('pagehide', function () { if (t.save) vider(); });
    /* Deux onglets sur la même bibliothèque : le dernier qui écrit remplace la liste de l'autre. L'autre onglet est averti. */
    window.addEventListener('storage', function (e) {
      if (e.key === CLE && MSP.toast) {
        MSP.toast('Les fiches ont été modifiées dans un autre onglet : recharger cette page pour éviter d\'écraser ces modifications.', 'err');
      }
    });
    synchroniser();
  }

  MSP.biblio = {
    initialiser: initialiser,
    charger: charger,
    vider: vider,
    fiche: fiche,
    existe: existe,
    estPubliee: estPubliee,
    pageDepuis: pageDepuis,
    appliquerVersion: appliquerVersion,
    trierPages: trierPages,
    pagesEvaluation: pagesEvaluation,
    nbEvaluation: nbEvaluation,
    pagesConception: pagesConception,
    nouveauBrouillon: nouveauBrouillon,
    majDepuisPage: majDepuisPage,
    definirComplexite: definirComplexite,
    definirCategorie: definirCategorie,
    figer: figer,
    archiver: archiver,
    supprimerBrouillon: supprimerBrouillon,
    exporter: exporter,
    importer: importer,
    surEtat: surEtat,
    etatDisque: function () { return disque.etat; },
    libelleEtat: libelleEtat,
    actionDisque: actionDisque,
    synchroniser: synchroniser
  };
})(window.MSP = window.MSP || {});
