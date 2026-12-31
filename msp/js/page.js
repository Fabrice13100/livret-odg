/* ==========================================================================
   Concepteur MSP : construction d'une page A4 paysage (matrice MSP)
   MSP.construirePage(page, { editable, pageNo, total }) renvoie l'élément .msp-page.
   - editable : zones contenteditable + boutons de niveau actifs (page centrale)
   - verrouContenu : avec editable, contenu de la fiche figé (mode évaluation, fiches du modèle) ; seuls niveaux, observations,
                     formateur et validation restent saisissables
   - verrouEvaluation : avec editable, zones de l'évaluateur figées (mode conception) : niveaux, observations, officier évalué,
                     formateur, bouton de validation
   - verrouNumero : avec editable, numéro de la MSP figé (attribué automatiquement en conception)
   - sinon    : rendu statique (vignettes, export PDF, impression)
   ========================================================================== */
(function (MSP) {
  'use strict';

  var NIVEAUX = [
    { k: 'A', t: 'Acquis' },
    { k: 'ECA', t: "En cours d'acquisition" },
    { k: 'NA', t: 'Non acquis' },
    { k: 'NE', t: 'Non évalué' }
  ];
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* Pictogrammes 24 x 24 : onglets des blocs et lignes de l'évaluation (tracés Lucide, licence ISC ; pouce levé Tabler, licence MIT).
     SVG inline avec attributs de présentation explicites (ni currentColor ni <use>) : html2canvas sérialise
     chaque SVG isolément pour l'export PDF. Les pictogrammes sont hors des zones éditables : ils ne sont jamais enregistrés. */
  var ICONES = {
    situation: '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="12" r="5"/><path d="M12 3v2"/><path d="M3 12h2"/><path d="M12 19v2"/><path d="M19 12h2"/>',
    ressources: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    problematiques: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    actions: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    evaluation: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    apprenant: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
    observations: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
    formateur: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>',
    competence: '<path d="M7 11v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3a4 4 0 0 0 4-4V6a2 2 0 0 1 4 0v5h3a2 2 0 0 1 2 2l-1 5a2 3 0 0 1-2 2h-7a3 3 0 0 1-3-3"/>',
    savoiragir: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    attitudes: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
    connaissances: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>'
  };
  /* Pictogramme des 4 lignes de l'évaluation, par rang (Compétence, Savoir-agir, Attitudes, Connaissances) */
  var ICONES_EVAL = ['competence', 'savoiragir', 'attitudes', 'connaissances'];
  /* Texte indicatif du champ de saisie de chaque ligne (conception uniquement), même ordre */
  var PH_EVAL = ['Saisir la compétence évaluée', 'Saisir le savoir-agir attendu', 'Saisir les attitudes attendues', 'Saisir les connaissances mobilisées'];
  function icone(cle, couleur, classe) {
    return '<span class="' + classe + '" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false" fill="none" stroke="' + couleur +
      '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONES[cle] + '</svg></span>';
  }

  var LIBELLES = {
    numero: 'Numéro de la MSP',
    titre: 'Titre de la MSP',
    situation: 'Situation',
    ressources: 'Ressources réglementaires',
    problematiques: 'Problématiques',
    actions: 'Actions',
    observations: 'Axes d\'amélioration et observations',
    'apprenant.nom': 'Officier évalué, grade, prénom et nom', 'apprenant.prenom': 'Officier évalué, prénom', 'apprenant.date': 'Officier évalué, date',
    'formateur.nom': 'FORACC ou formateur, grade, prénom et nom', 'formateur.prenom': 'FORACC ou formateur, prénom', 'formateur.date': 'FORACC ou formateur, date',
    'evaluation.referentiel': 'Référentiel d\'évaluation'
  };
  function libelle(cle) {
    if (LIBELLES[cle]) return LIBELLES[cle];
    var m = /^evaluation\.lignes\.(\d)\.(label|texte|commentaire)$/.exec(cle);
    if (m) return 'Évaluation, ligne ' + (+m[1] + 1) + (m[2] === 'label' ? ', intitulé' : m[2] === 'commentaire' ? ', commentaire' : ', texte');
    return cle;
  }

  /* Zone de texte : contenteditable en mode édition, simple <div> sinon */
  function zone(page, cle, classes, opt) {
    opt = opt || {};
    var html = MSP.model.lire(page, cle) || '';
    var a = ' class="zone ' + classes + (opt.verrou ? ' zone-lock' : '') + '" data-key="' + cle + '"';
    if (opt.mono) a += ' data-single="1"';
    if (opt.ph) a += ' data-ph="' + esc(opt.ph) + '"';
    if (opt.verrou) a += ' title="Nom verrouillé : officier-élève choisi à l\'accueil"';
    else if (opt.titre) a += ' title="' + esc(opt.titre) + '"';
    if (opt.editable) {
      a += ' contenteditable="true" spellcheck="true" role="textbox" aria-label="' + esc(libelle(cle)) + '"' +
           ' aria-multiline="' + (opt.mono ? 'false' : 'true') + '"';
    }
    return '<div' + a + '>' + html + '</div>';
  }

  /* cle : pictogramme de l'onglet (voir ICONES), posé à gauche : bleu nuit sur les onglets bleu clair, blanc sur l'onglet rouge (couleurIcone) ;
     le libellé reste centré sur tout l'onglet */
  function bloc(classe, cle, titre, contenu, couleurIcone) {
    return '<section class="blk ' + classe + '"><div class="blk-tab">' + icone(cle, couleurIcone || '#0f2435', 'tab-ic') +
      '<span class="tab-lbl">' + titre + '</span></div>' + contenu + '</section>';
  }

  function champ(page, groupe, cle, label, ph, ed) {
    return '<div class="fld"><span class="fld-l">' + label + '</span>' +
      zone(page, groupe + '.' + cle, 'fld-v', { mono: true, ph: ph, editable: ed }) + '</div>';
  }

  /* Identité (FORACC / Formateur) : intitulé en gras, un seul champ « Grade, Prénom, Nom » (clé .nom), puis la date si sansDate est faux.
     La clé .prenom du modèle n'est plus affichée : model.js la fusionne dans .nom au chargement. */
  function identite(page, groupe, ed, sansDate) {
    return '<div class="id-lbl">Grade, Prénom, Nom</div>' +
      zone(page, groupe + '.nom', 'fld-v fld-id', { mono: true, editable: ed }) +
      (sansDate ? '' : champ(page, groupe, 'date', 'Date :', 'jj/mm/aaaa', ed));
  }

  /* Validation de la MSP : bouton dans l'éditeur, pastille statique ailleurs (vignettes, PDF, impression), puis horodatage.
     page.validation : date ISO ou chaîne vide. Hors éditeur, une MSP non validée n'affiche rien.
     Le pictogramme porte ses attributs de présentation (html2canvas sérialise chaque SVG isolément). */
  var ICO_VALIDE = '<svg class="val-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="#ffffff"' +
    ' stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function horodatage(iso) {
    var d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return '';
    return 'le ' + deux(d.getDate()) + '/' + deux(d.getMonth() + 1) + '/' + d.getFullYear() +
      ' à ' + deux(d.getHours()) + ':' + deux(d.getMinutes());
  }
  function blocValidation(page, ed) {
    var ts = horodatage(page.validation);
    var h = '<div class="val-zone">';
    if (ed) {
      h += '<button type="button" class="val-btn' + (ts ? ' on' : '') + '" data-valider aria-pressed="' + (ts ? 'true' : 'false') + '"' +
        (ts ? ' title="Cliquer pour retirer la validation"' : '') + '>' + (ts ? ICO_VALIDE + 'MSP validée' : 'Valider cette MSP') + '</button>';
    } else if (ts) {
      h += '<span class="val-btn on">' + ICO_VALIDE + 'MSP validée</span>';
    }
    if (ts) h += '<div class="val-ts">' + esc(ts) + '</div>';
    return h + '</div>';
  }

  /* Niveau de complexité de la MSP : trois cases carrées à choix unique (Simple, Dérivée, Complexe), choisies par le formateur.
     Boutons (role radio) dans l'éditeur, cases statiques ailleurs (vignettes, PDF, impression). Le pictogramme de coche porte ses
     attributs de présentation (html2canvas sérialise chaque SVG isolément) ; il n'est visible que sur la case cochée (voir concepteur.css). */
  var COMPLEXITES = [
    { k: 'simple', t: 'Simple' },
    { k: 'derivee', t: 'Dérivée' },
    { k: 'complexe', t: 'Complexe' }
  ];
  var ICO_COCHE = '<svg class="cx-ck" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="#ffffff"' +
    ' stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  function blocComplexite(page, ed) {
    var cur = page.complexite || '';
    var h = '<span class="pg-cx"' + (ed ? ' role="radiogroup" aria-label="Niveau de complexité de la MSP"' : '') + '>';
    COMPLEXITES.forEach(function (c) {
      var on = cur === c.k;
      var contenu = '<span class="cx-box">' + ICO_COCHE + '</span><span class="cx-lbl">' + c.t + '</span>';
      if (ed) {
        h += '<button type="button" class="cx-opt' + (on ? ' on' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false') +
          '" data-cx="' + c.k + '" title="Complexité : ' + c.t + '">' + contenu + '</button>';
      } else {
        h += '<span class="cx-opt' + (on ? ' on' : '') + '">' + contenu + '</span>';
      }
    });
    return h + '</span>';
  }

  /* Catégorie de situation de la MSP : propriété de la fiche, choisie en conception (fiches créées) ; verrouillée en évaluation et sur les
     fiches du modèle (classement fixe). sel : liste déroulante active. Le libellé visible est toujours un <span> (retour à la ligne possible,
     rendu identique dans les vignettes, le PDF et l'impression) ; la liste <select> est posée par-dessus, transparente (voir concepteur.css).
     Le chevron porte ses attributs de présentation (html2canvas sérialise chaque SVG isolément). */
  var ICO_CHEVRON = '<svg class="cat-ch" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="#0f2435"' +
    ' stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
  function blocCategorie(page, sel, ed) {
    var cur = MSP.model.categorieValide(page.categorie);
    var lib = 'Non classée';
    MSP.model.CATEGORIES.forEach(function (c) { if (c.id === cur) lib = c.libelle; });
    var h = '<div class="pg-tb pg-tb-cat' + (sel ? ' cat-actif' : '') + (cur ? '' : ' vide') + '"' +
      (ed && !sel ? ' title="Catégorie définie à la conception (non modifiable ici)"' : '') + '>' +
      '<span class="cat-txt">' + esc(lib) + '</span>';
    if (sel) {
      h += ICO_CHEVRON + '<select class="cat-sel" data-cat aria-label="Catégorie de la situation" title="Catégorie de la situation">' +
        '<option value=""' + (cur ? '' : ' selected') + '>Non classée</option>';
      MSP.model.CATEGORIES.forEach(function (c) {
        h += '<option value="' + c.id + '"' + (c.id === cur ? ' selected' : '') + '>' + esc(c.libelle) + '</option>';
      });
      h += '</select>';
    }
    return h + '</div>';
  }

  function boutonNiveau(ed, i, n, actif, label) {
    var cls = 'rb rb-' + n.k + (actif ? ' on' : '');
    var nom = n.k + ', ligne ' + (i + 1) + ' : ' + n.t;   // le nom commence par le texte visible (WCAG 2.5.3)
    if (ed) {
      return '<button type="button" class="' + cls + '" data-row="' + i + '" data-niv="' + n.k + '"' +
        ' aria-pressed="' + (actif ? 'true' : 'false') + '" aria-label="' + esc(nom) + '" title="' + esc(n.t) + '">' + n.k + '</button>';
    }
    return '<span class="' + cls + '">' + n.k + '</span>';
  }

  /* Mémo vocal : masqué par défaut (éditeur, vignettes, PDF, impression), visible uniquement
     dans la fiche exportée en HTML responsive (classe .mode-html sur .msp-page) */
  function boutonMemo() {
    return '<button type="button" class="memo-btn" data-memo aria-label="Enregistrer un mémo vocal">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/>' +
      '<path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/></svg><span>Enregistrer</span></button>';
  }

  /* edC : référentiel et textes des lignes modifiables (intitulés figés) ; ed : boutons de niveau et commentaire actifs (saisie de l'évaluateur) */
  function grilleEvaluation(page, edC, ed) {
    var ev = page.evaluation;
    var h = '<div class="ev-grid">';
    h += '<div class="ev-ref">' + zone(page, 'evaluation.referentiel', 'ev-refz', { mono: true, editable: edC }) + '</div>';
    ev.lignes.forEach(function (l, i) {
      h += '<div class="ev-item"><div class="ev-txt">' +
        '<div class="ev-lblrow">' + icone(ICONES_EVAL[i], '#0f2435', 'ev-ic') +
        zone(page, 'evaluation.lignes.' + i + '.label', 'ev-lbl', { mono: true, editable: false }) + '</div>' +
        zone(page, 'evaluation.lignes.' + i + '.texte', 'ev-desc', { editable: edC, ph: edC ? PH_EVAL[i] : '' }) + '</div>' +
        '<div class="ev-niv">' + NIVEAUX.map(function (n) {
          return boutonNiveau(ed, i, n, l.niveau === n.k);
        }).join('') + '</div>' +
        zone(page, 'evaluation.lignes.' + i + '.commentaire', 'ev-cmt', { mono: true, editable: ed, ph: ed ? 'Commentaire (facultatif, 100 caractères max.)' : '' }) +
        '</div>';
    });
    return h + '</div>';
  }

  /* Cases Simple / Dérivée / Complexe en lecture seule, réutilisées par la synthèse (page.complexite : valeur ou chaîne vide) */
  MSP.blocComplexite = blocComplexite;

  MSP.construirePage = function (page, opt) {
    opt = opt || {};
    var ed = !!opt.editable;
    /* MSP validée : contenu figé (zones sans contenteditable, niveaux statiques). Seul le bouton de validation reste actif (ed). */
    var sai = ed && !horodatage(page.validation);
    /* opt.verrouContenu (mode évaluation) : le contenu de la fiche est figé ; seuls niveaux, observations, formateur et
       validation restent saisissables. saiC : zones de contenu modifiables (conception). */
    var saiC = sai && !opt.verrouContenu;
    /* opt.verrouEvaluation (mode conception) : zones de l'évaluateur figées. saiE : zones de l'évaluateur modifiables. */
    var saiE = sai && !opt.verrouEvaluation;
    var h = '';

    /* Bandeau de titre en grille (positions définies dans concepteur.css) : rangée 1 = numéro + officier évalué (aplat clair) + logo bleu
       sans fond, rangée 2 = titre sur fond bleu nuit + catégorie de la situation (liste déroulante en conception, texte ailleurs) */
    h += '<div class="pg-title pg-msp">' +
      '<div class="pg-tb pg-tb-num"><span class="pg-num-l">MSP N°</span>' +
        zone(page, 'numero', 'z-num', { mono: true, editable: saiC && !opt.verrouNumero, ph: 'XX',
          titre: (ed && opt.verrouNumero) ? 'Numéro attribué automatiquement' : '' }) + '</div>' +
      blocComplexite(page, sai) +
      '<div class="pg-l1">' +
        (opt.code ? '<span class="pg-ref">' + esc(opt.code) + '</span><span class="pg-sep" aria-hidden="true"></span>' : '') +
        '<span class="pg-ofc-l">Officier évalué :</span>' +
        zone(page, 'apprenant.nom', 'z-ofc', { mono: true, editable: saiC && !opt.nomVerrouille && !opt.verrouEvaluation, verrou: sai && !!opt.nomVerrouille, ph: 'Grade, Prénom, Nom' }) + '</div>' +
      '<div class="pg-tb pg-tb-titre">' +
        zone(page, 'titre', 'z-title', { mono: true, editable: saiC, ph: 'Titre de la MSP' }) + '</div>' +
      '<div class="pg-tb pg-tb-logo"><img class="pg-logo" src="' + MSP.LOGO_BLEU + '" alt="ENSOSP"></div>' +
      blocCategorie(page, saiC && !!opt.verrouEvaluation, ed) + '</div>';

    h += bloc('blk-sit', 'situation', 'SITUATION', zone(page, 'situation', 'z-body', { editable: saiC }));
    h += bloc('blk-res', 'ressources', 'RESSOURCES RÉGLEMENTAIRES', zone(page, 'ressources', 'z-body', { editable: saiC }), '#ffffff');
    h += bloc('blk-prob', 'problematiques', 'PROBLÉMATIQUES', zone(page, 'problematiques', 'z-body', { editable: saiC }));
    h += bloc('blk-act', 'actions', 'ACTIONS', zone(page, 'actions', 'z-body', { editable: saiC }));
    h += bloc('blk-eval', 'evaluation', 'ÉVALUATION', grilleEvaluation(page, saiC, saiE));

    /* Pas de champ "Signature" : la fiche est dématérialisée */
    /* Rangée du bas : Axes d'amélioration, puis FORACC / Formateur (sans date) qui englobe la validation de la MSP à droite du champ */
    h += bloc('blk-obs', 'observations', 'Axes d\'amélioration / Observations',
      zone(page, 'observations', 'z-body', { editable: saiE }) + (ed ? '<span class="obs-cnt" data-obs-cnt role="status"></span>' : '') + boutonMemo());
    h += bloc('blk-for', 'formateur', 'FORACC / Formateur', identite(page, 'formateur', saiE, true) + blocValidation(page, ed && !opt.verrouEvaluation));

    var el = document.createElement('div');
    el.className = 'msp-page' + (sai ? ' editable' : ed ? ' locked' : '') + (ed && opt.verrouContenu && opt.verrouEvaluation ? ' lecture-seule' : '');
    el.setAttribute('data-pid', page.id);
    el.innerHTML = h;
    return el;
  };
})(window.MSP = window.MSP || {});
