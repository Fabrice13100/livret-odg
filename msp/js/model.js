/* ==========================================================================
   Concepteur MSP : modèle de données
   Un document = { format, version, nom, pages[] }. Une page = une fiche MSP A4 paysage.
   Tous les champs texte riches sont du HTML assaini (voir sanitize.js).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var FORMAT = 'concepteur-msp';
  var VERSION = 1;
  var MAX_PAGES = 200;
  var NIVEAUX = ['A', 'ECA', 'NA', 'NE', ''];
  var COMPLEXITES = ['simple', 'derivee', 'complexe'];   // niveau de difficulté de la fiche (chaîne vide : non renseigné)

  /* Catégories de situation d'une fiche : propriété de la fiche, choisie en conception (chaîne vide : non classée) */
  var CATEGORIES = [
    { id: 'sante', libelle: 'Santé, aptitude et addictions' },
    { id: 'secu', libelle: 'Sécurité des personnels et contrôle des matériels' },
    { id: 'qvt', libelle: 'Harcèlement, violences et discriminations' },
    { id: 'mineurs', libelle: 'Protection des mineurs et section JSP' },
    { id: 'deonto', libelle: 'Déontologie, probité et neutralité' },
    { id: 'externe', libelle: 'Relations externes et institutionnelles' },
    { id: 'manage', libelle: 'Management, climat social et cohésion' }
  ];
  /* Classement des 16 fiches du modèle (lecture seule), par numéro : seul endroit à modifier pour reclasser une fiche du modèle */
  var CATEGORIES_MODELE = {
    '1': 'sante', '2': 'sante', '12': 'sante',
    '3': 'secu', '16': 'secu',
    '7': 'qvt', '14': 'qvt',
    '8': 'mineurs', '9': 'mineurs',
    '4': 'deonto', '10': 'deonto', '13': 'deonto',
    '5': 'externe', '6': 'externe',
    '11': 'manage', '15': 'manage'
  };
  function categorieValide(v) { return CATEGORIES.some(function (c) { return c.id === v; }) ? v : ''; }
  function categorieModele(numero) {
    var n = String(numero == null ? '' : numero).replace(/\D/g, '');
    return Object.prototype.hasOwnProperty.call(CATEGORIES_MODELE, n) ? CATEGORIES_MODELE[n] : '';
  }

  var ROUGE = '#c0141f';

  var PROBLEMATIQUES = [
    'T - Techniques :', 'H - Humaines :', 'E - Économiques :', 'E - Environnementales :',
    'O - Organisationnelles :', 'R - Réglementaires :', 'I - Image du Service :'
  ];
  var ACTIONS = ['- Immédiates :', '- Réfléchies :', '- Différées :'];
  var RESSOURCES = ['Code du Travail :', 'CGFP :', 'Règlement Intérieur du SDIS (RI) :', 'Règlement opérationnel du SDIS (RO) :', 'Code de la route :'];
  var LIGNES = ['Compétence :', 'Savoir-agir :', 'Attitudes :', 'Connaissances :'];

  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* ----- Contenu prédéfini d'une page vierge (titres de cellules, texte à saisir) ----- */
  function blancProblematiques() {
    return PROBLEMATIQUES.map(function (t) {
      return '<p><b>' + esc(t) + '</b></p><p><br></p>';
    }).join('<p><br></p>');
  }
  function blancActions() {
    return ACTIONS.map(function (t) {
      return '<p><b>' + esc(t) + '</b></p><ul><li><br></li></ul>';
    }).join('<p><br></p>');
  }
  function blancRessources() {
    return RESSOURCES.map(function (t) {
      return '<p><b style="color:' + ROUGE + ';font-size:9.5pt">• ' + esc(t) + '</b>&nbsp;</p>';
    }).join('<p><br></p>');
  }

  function nouvellePage(numero) {
    return {
      id: uid(),
      numero: String(numero || 1),
      complexite: '',
      categorie: '',
      titre: '',
      situation: '<p><br></p>',
      ressources: blancRessources(),
      problematiques: blancProblematiques(),
      actions: blancActions(),
      evaluation: {
        referentiel: 'RNAC ODG',
        lignes: LIGNES.map(function (l) { return { label: l, texte: '', niveau: '', commentaire: '' }; })
      },
      apprenant: { nom: '', prenom: '', date: '' },
      formateur: { nom: '', prenom: '', date: '', role: '' },
      observations: '<p><br></p>',
      validation: ''
    };
  }

  /* ----- Validation / normalisation d'un objet venant d'un fichier ou du brouillon ----- */
  function txt(v, mono, defaut, liens) {
    if (typeof v !== 'string') return defaut || '';
    return MSP.sanitize(v, mono, liens);
  }
  /* Migration : l'ancien prénom séparé est fusionné dans le champ unique « Grade, Prénom, Nom » (clé nom), sans perte de saisie */
  function identite(o) {
    var n = txt(o.nom, true), pr = txt(o.prenom, true);
    return { nom: (pr && n) ? pr + ' ' + n : (pr || n), prenom: '', date: txt(o.date, true) };
  }
  /* Horodatage de validation : date ISO normalisée, ou chaîne vide si absente ou invalide */
  function dateIso(v) {
    if (typeof v !== 'string' || v.length > 40) return '';
    var d = new Date(v);
    return isNaN(d.getTime()) ? '' : d.toISOString();
  }
  /* Commentaire de l'évaluateur sous les boutons de niveau : une ligne, MAX_COMMENTAIRE caractères au plus (texte brut, mesuré après assainissement) */
  var MAX_COMMENTAIRE = 100;
  /* Axes d'amélioration : MAX_OBSERVATIONS caractères au plus en saisie (3 lignes de la page 7 du livret et de la fiche Bilan MSP, sans coupure).
     Le plafond ne s'applique qu'à la saisie : un texte plus long déjà enregistré n'est ni tronqué ni effacé, il est seulement signalé. */
  var MAX_OBSERVATIONS = 140;
  function commentaire(v) {
    var t = txt(v, true);
    var brut = MSP.texteBrut(t);
    return brut.length <= MAX_COMMENTAIRE ? t : esc(brut.slice(0, MAX_COMMENTAIRE));
  }
  /* Rôle du formateur qui a validé la MSP (renseigné par la validation depuis le livret) : FORACC ou RP, sinon vide */
  function roleFormateur(v) { return v === 'FORACC' || v === 'RP' ? v : ''; }
  function pageValide(p) {
    p = (p && typeof p === 'object') ? p : {};
    var ev = (p.evaluation && typeof p.evaluation === 'object') ? p.evaluation : {};
    var src = Array.isArray(ev.lignes) ? ev.lignes : [];
    var ap = (p.apprenant && typeof p.apprenant === 'object') ? p.apprenant : {};
    var fo = (p.formateur && typeof p.formateur === 'object') ? p.formateur : {};
    var titre = txt(p.titre, true);
    var numero = typeof p.numero === 'string' ? txt(p.numero, true) : '';
    /* Migration : ancien format "MSP N° 1 : Titre" dans un seul champ */
    if (!numero) {
      var mig = /^(?:\s|&nbsp;)*MSP(?:\s|&nbsp;)*N°(?:\s|&nbsp;)*(\d+)(?:\s|&nbsp;)*:?(?:\s|&nbsp;)*/i.exec(titre);
      if (mig) { numero = mig[1]; titre = titre.slice(mig[0].length); }
    }
    /* ref : identifiant stable de la fiche dans la bibliothèque (biblio) ; fv : numéro de version du contenu de la fiche */
    var fv = parseInt(p.fv, 10);
    return {
      id: uid(),
      ref: typeof p.ref === 'string' ? p.ref.replace(/[^\w-]/g, '').slice(0, 60) : '',
      fv: (fv > 0 && fv < 10000) ? fv : 1,
      numero: numero,
      complexite: COMPLEXITES.indexOf(p.complexite) >= 0 ? p.complexite : '',
      categorie: categorieValide(p.categorie),
      titre: titre,
      situation: txt(p.situation),
      ressources: txt(p.ressources, false, '', true),   // seule zone où les liens https sont conservés
      problematiques: txt(p.problematiques),
      actions: txt(p.actions),
      evaluation: {
        referentiel: typeof ev.referentiel === 'string' ? txt(ev.referentiel, true) : 'RNAC ODG',
        lignes: LIGNES.map(function (defLabel, i) {
          var l = (src[i] && typeof src[i] === 'object') ? src[i] : {};
          return {
            label: typeof l.label === 'string' ? txt(l.label, true) : defLabel,
            texte: txt(l.texte),
            niveau: NIVEAUX.indexOf(l.niveau) >= 0 ? l.niveau : '',
            commentaire: commentaire(l.commentaire)
          };
        })
      },
      apprenant: identite(ap),
      formateur: Object.assign(identite(fo), { role: roleFormateur(fo.role) }),
      observations: txt(p.observations),
      validation: dateIso(p.validation)
    };
  }

  /* ----- Stagiaire du document (mode portail) : { formation, code, id, identite } -----
     id = « NOM Prénom » de la liste ; identite = « Grade Prénom NOM », écrite dans l'officier évalué des MSP */
  function ligne(v, max) {
    return typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max || 120) : '';
  }
  function stagiaireValide(o) {
    if (!o || typeof o !== 'object') return null;
    var s = { formation: ligne(o.formation, 20), code: ligne(o.code, 40), id: ligne(o.id, 120), identite: ligne(o.identite, 160) };
    return (s.formation && s.code && s.id) ? s : null;
  }
  /* Officier évalué : identité du stagiaire dans chaque page (champ verrouillé dans l'éditeur) */
  function appliquerIdentite(doc) {
    if (!doc.stagiaire || !doc.stagiaire.identite) return;
    var v = esc(doc.stagiaire.identite);
    doc.pages.forEach(function (p) { p.apprenant.nom = v; });
  }

  /* ----- Mode évaluation : seul ce que saisit l'évaluateur est modifiable et repris des sauvegardes -----
     Saisies de l'évaluateur : niveaux et commentaires des 4 lignes, observations (axes d'amélioration), formateur, validation.
     Tout le reste de la fiche (numéro, titre, situation, ressources, problématiques, actions, référentiel, intitulés et
     textes des lignes, officier évalué) provient du modèle et ne peut pas être altéré par une sauvegarde ou un fichier. */
  var CLES_EVALUATION = /^(observations|formateur\.(nom|date)|evaluation\.lignes\.[0-3]\.commentaire)$/;
  function cleEvaluation(k) { return CLES_EVALUATION.test(k); }

  function numeroBrut(p) { return MSP.texteBrut(p.numero || ''); }
  /* Clé de rattachement d'une page à sa fiche : ref de la bibliothèque ; anciens fichiers sans ref : « msp-<numéro> » (fiches du modèle) */
  function cleFiche(p) { return p.ref || ('msp-' + numeroBrut(p)); }
  /* Une page porte-t-elle un travail d'évaluateur (niveau, observations, formateur ou validation) */
  function aSaisie(p) {
    return !!p.validation || !!MSP.texteBrut(p.observations) ||
      !!MSP.texteBrut(p.formateur.nom) || !!MSP.texteBrut(p.formateur.date) ||
      p.evaluation.lignes.some(function (l) { return !!l.niveau || !!MSP.texteBrut(l.commentaire); });
  }

  /* Saisie compacte d'une fiche : ce que l'évaluateur a renseigné, avec la version de la fiche évaluée.
     Format de la sauvegarde automatique (v2) ; le contenu de la fiche n'y figure jamais. */
  function saisies(doc) {
    return doc.pages.filter(aSaisie).map(function (p) {
      return {
        ref: cleFiche(p), fv: p.fv || 1,
        niveaux: p.evaluation.lignes.map(function (l) { return l.niveau; }),
        commentaires: p.evaluation.lignes.map(function (l) { return l.commentaire || ''; }),
        observations: p.observations,
        formateur: { nom: p.formateur.nom, date: p.formateur.date, role: p.formateur.role || '' },
        validation: p.validation
      };
    });
  }
  function saisieValide(o) {
    if (!o || typeof o !== 'object' || typeof o.ref !== 'string') return null;
    var ref = o.ref.replace(/[^\w-]/g, '').slice(0, 60);
    if (!ref) return null;
    var fv = parseInt(o.fv, 10);
    var nv = Array.isArray(o.niveaux) ? o.niveaux : [];
    var cm = Array.isArray(o.commentaires) ? o.commentaires : [];   // absent des sauvegardes antérieures : commentaires vides
    var fo = (o.formateur && typeof o.formateur === 'object') ? o.formateur : {};
    return {
      ref: ref, fv: (fv > 0 && fv < 10000) ? fv : 1,
      niveaux: [0, 1, 2, 3].map(function (i) { return NIVEAUX.indexOf(nv[i]) >= 0 ? nv[i] : ''; }),
      commentaires: [0, 1, 2, 3].map(function (i) { return commentaire(cm[i]); }),
      observations: txt(o.observations),
      formateur: { nom: txt(fo.nom, true), date: txt(fo.date, true), role: roleFormateur(fo.role) },
      validation: dateIso(o.validation)
    };
  }
  function saisiesValides(arr) {
    return Array.isArray(arr) ? arr.slice(0, MAX_PAGES).map(saisieValide).filter(Boolean) : [];
  }

  /**
   * Reporte sur `base` (pages issues de la bibliothèque, modifiées en place) les saisies de l'évaluateur.
   * Rattachement par ref (jamais par position). Si la saisie porte sur une autre version de la fiche, le contenu de cette
   * version est restitué ; version inconnue : la saisie n'est pas appliquée.
   * @param {object} base
   * @param {object[]} liste  saisies validées (saisiesValides)
   * @returns {{ignorees: number, orphelines: object[]}} saisies sans fiche correspondante (fiche archivée, supprimée,
   *   version inconnue) : à conserver par l'appelant pour ne pas les perdre
   */
  function appliquerSaisies(base, liste) {
    var pris = [], orphelines = [];
    liste.forEach(function (s) {
      var p = null;
      base.pages.forEach(function (x) { if (!p && pris.indexOf(x) < 0 && cleFiche(x) === s.ref) p = x; });
      if (p && s.fv !== p.fv && !(MSP.biblio && MSP.biblio.appliquerVersion(p, s.fv))) p = null;
      if (!p) { orphelines.push(s); return; }
      pris.push(p);
      p.evaluation.lignes.forEach(function (l, i) { l.niveau = s.niveaux[i]; l.commentaire = s.commentaires[i]; });
      p.observations = s.observations;
      p.formateur.nom = s.formateur.nom;
      p.formateur.date = s.formateur.date;
      p.formateur.role = s.formateur.role;
      p.validation = s.validation;
    });
    return { ignorees: orphelines.length, orphelines: orphelines };
  }
  /* Document complet (fichier JSON de dossier, sauvegarde v1) : seules ses saisies sont reprises */
  function fusionnerEvaluation(base, saisie) {
    if (!saisie || !Array.isArray(saisie.pages)) return { ignorees: 0, orphelines: [] };
    return appliquerSaisies(base, saisies(saisie));
  }

  /* Conception : champs du contenu d'une fiche (jamais le numéro, attribué automatiquement, ni les saisies d'évaluateur) */
  var CLES_CONCEPTION = /^(titre|situation|ressources|problematiques|actions|evaluation\.referentiel|evaluation\.lignes\.[0-3]\.(label|texte))$/;
  function cleConception(k) { return CLES_CONCEPTION.test(k); }

  /** @throws {Error} si l'objet n'est pas un document Concepteur MSP exploitable */
  function valider(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('contenu inattendu');
    if (obj.format !== FORMAT) throw new Error('ce fichier n\'est pas un document Concepteur MSP');
    if (typeof obj.version !== 'number' || obj.version > VERSION) throw new Error('version de fichier non prise en charge');
    if (!Array.isArray(obj.pages) || obj.pages.length < 1) throw new Error('aucune page dans le fichier');
    if (obj.pages.length > MAX_PAGES) throw new Error('trop de pages (maximum ' + MAX_PAGES + ')');
    var doc = {
      format: FORMAT,
      version: VERSION,
      nom: (typeof obj.nom === 'string' ? obj.nom : '').replace(/[\r\n]+/g, ' ').slice(0, 120) || 'Sans titre',
      pages: obj.pages.map(pageValide)
    };
    var st = stagiaireValide(obj.stagiaire);
    if (st) doc.stagiaire = st;
    return doc;
  }

  /** Document prêt à enregistrer en JSON (sans les identifiants internes) */
  function serialiser(doc) {
    var o = {
      format: FORMAT,
      version: VERSION,
      nom: doc.nom,
      enregistreLe: new Date().toISOString()
    };
    if (doc.stagiaire) o.stagiaire = JSON.parse(JSON.stringify(doc.stagiaire));
    o.pages = doc.pages.map(function (p) {
      var c = JSON.parse(JSON.stringify(p));
      delete c.id;
      delete c.socle;       // indicateurs transitoires de la bibliothèque (conception)
      delete c.brouillon;
      return c;
    });
    return o;
  }

  /* ----- Accès par chemin ("evaluation.lignes.0.texte"), limité aux champs connus ----- */
  var CLES = /^(numero|titre|situation|ressources|problematiques|actions|observations|(apprenant|formateur)\.(nom|prenom|date)|evaluation\.referentiel|evaluation\.lignes\.[0-3]\.(label|texte|commentaire))$/;
  function cleValide(k) { return CLES.test(k); }
  function lire(page, cle) {
    return cle.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, page);
  }
  function ecrire(page, cle, val) {
    if (!cleValide(cle)) return false;
    var parts = cle.split('.');
    var o = page;
    for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = val;
    return true;
  }

  MSP.model = {
    FORMAT: FORMAT,
    VERSION: VERSION,
    NIVEAUX: NIVEAUX,
    MAX_COMMENTAIRE: MAX_COMMENTAIRE,
    MAX_OBSERVATIONS: MAX_OBSERVATIONS,
    COMPLEXITES: COMPLEXITES,
    CATEGORIES: CATEGORIES,
    categorieValide: categorieValide,
    categorieModele: categorieModele,
    nouvellePage: nouvellePage,
    /* Document d'un stagiaire : les MSP publiées de la bibliothèque (modèle et fiches créées), officier évalué renseigné
       (s = { formation, code, id, identite }) */
    documentStagiaire: function (s) {
      var st = stagiaireValide(s);
      if (!st) throw new Error('officier-élève invalide');
      var pages = MSP.biblio.pagesEvaluation(st.formation);
      if (!pages.length) throw new Error('aucune MSP disponible pour cette formation');
      var d = {
        format: FORMAT, version: VERSION,
        nom: (st.formation + ' ' + st.code + ' ' + st.id).slice(0, 120),
        pages: pages, stagiaire: st
      };
      appliquerIdentite(d);
      return d;
    },
    appliquerIdentite: appliquerIdentite,
    cleEvaluation: cleEvaluation,
    cleConception: cleConception,
    saisies: saisies,
    saisiesValides: saisiesValides,
    appliquerSaisies: appliquerSaisies,
    fusionnerEvaluation: fusionnerEvaluation,
    valider: valider,
    serialiser: serialiser,
    lire: lire,
    ecrire: ecrire
  };
})(window.MSP = window.MSP || {});
