/* ==========================================================================
   Concepteur MSP : données du portail (formations, codes de session, stagiaires)
   Source : livret_formation.html, js/livret_formation.js et js/stagiaires_odg.js du portail livret
   (liste ODG triée, 48 stagiaires fictifs de démonstration).
   Chargé par portail.html (sélection) et par index.html (contrôle de la sélection reçue).
   Données en script classique : pas de fetch(), bloqué sous file://.
   ========================================================================== */
(function (MSP) {
  'use strict';

  var GRADE_DEFAUT = 'Lieutenant';   // grade affiché pour tous les stagiaires tant que la liste n'en fournit pas
  var GRADE_FEMININ = 'Lieutenante'; // grade féminisé, appliqué uniquement aux stagiaires listés dans FEMININ
  var FORMATION_ACTIVE = 'ODG';      // seule formation active
  var INDEX_CODE_ACTIF = 0;          // seul le premier code de session est sélectionnable
  var NB_STAGIAIRES_ACTIFS = 12;     // les 12 officiers-élèves de la liste du livret sont actifs

  var FORMATIONS = [
    { sigle: "APS", libelle: "APS : Activités Physiques et Sportives" },
    { sigle: "CDG", libelle: "CDG : Chef de Groupe" },
    { sigle: "MRSC", libelle: "MRSC : Manageurs des Risques de Sécurité Civile" },
    { sigle: "ODG", libelle: "ODG : Officier de Garde" },
    { sigle: "OE", libelle: "OE : Officier d'Encadrement" },
    { sigle: "RCH4", libelle: "RCH4 : Risque Chimique" },
    { sigle: "SSSM", libelle: "SSSM : Cadre de santé" }
  ];

  /* Listes de démonstration : 2 codes par formation, 3 pour ODG (formation active, démonstrateur) */
  var CODES = {
    CDG: ["F-CDG-2026-01", "F-CDG-2026-02"],
    ODG: ["F-ODG-2027-02", "F-ODG-2026-02", "F-ODG-2026-03"],
    OE: ["F-OE-2026-01", "F-OE-2026-02"],
    APS: ["F-APS-2026-01", "F-APS-2026-02"],
    RCH4: ["F-RCH4-2026-01", "F-RCH4-2026-02"],
    MRSC: ["F-MRSC-2026-01", "F-MRSC-2026-02"],
    SSSM: ["F-SSSM-2026-01", "F-SSSM-2026-02"]
  };

  /* Liste des officiers-élèves : la même que celle du livret (AGENTS de ../js/config.js), identifiants « NOM Prénom ».
     Promo fictive de démonstration du 28/12/2026 : 12 noms, 8 lieutenants, 4 capitaines, 2 femmes (une lieutenante, une capitaine).
     Remplace la liste des 6 noms précédents, devenus les formateurs du livret (sauvegarde : sauvegardes/avant_parcours_formateurs/msp/js/data-portail.js à la racine du livret).
     Les évaluations déjà enregistrées sous les anciens noms ne sont pas supprimées : elles ne sont plus proposées ni lues. */
  var STAGIAIRES = {
    ODG: [
      "AUBERT Sophie",
      "BRUNET Antoine",
      "CARON Olivier",
      "DELMAS Thomas",
      "FABRE Romain",
      "FERRAND Nicolas",
      "GIRAUD Laurent",
      "LACOMBE Maxime",
      "MARCHAND Étienne",
      "PERRIN Mathieu",
      "ROCHE Julien",
      "VASSEUR Camille"
    ]
  };

  /* Capitaines (identifiants « NOM Prénom ») : grade « Capitaine » ; les autres officiers-élèves sont lieutenants. Liste explicite. */
  var CAPITAINES = ["AUBERT Sophie", "CARON Olivier", "GIRAUD Laurent", "PERRIN Mathieu"];

  /* Personnel féminin (identifiants « NOM Prénom » de la liste) : « Lieutenante » (« Capitaine » ne varie pas).
     Liste explicite, aucune déduction à partir du prénom. Tout officier-élève absent de cette liste garde « Lieutenant ». */
  var FEMININ = ["AUBERT Sophie", "VASSEUR Camille"];

  /* Grade d'un stagiaire (identifiant « NOM Prénom ») : féminisé si la personne figure dans FEMININ */
  function grade(complet) {
    var c = String(complet).trim();
    if (CAPITAINES.indexOf(c) !== -1) return 'Capitaine';
    return FEMININ.indexOf(c) !== -1 ? GRADE_FEMININ : GRADE_DEFAUT;
  }

  /* « NOM Prénom » -> { nom, prenom } : le nom est la suite de mots entièrement en majuscules en tête de chaîne */
  function scinder(complet) {
    var t = String(complet).trim().split(/\s+/);
    var i = 0;
    while (i < t.length - 1 && t[i] === t[i].toUpperCase() && t[i] !== t[i].toLowerCase()) i++;
    return { nom: t.slice(0, i).join(' '), prenom: t.slice(i).join(' ') };
  }

  /* Identité affichée dans les MSP : « Grade Prénom NOM » (champ « Grade, Prénom, Nom ») */
  function identite(complet) {
    var s = scinder(complet);
    return [grade(complet), s.prenom, s.nom].filter(Boolean).join(' ');
  }

  function liste(sigle) { return STAGIAIRES[sigle] || []; }

  /* ----- Listes importées (CSV, js/listes.js) et listes intégrées masquées -----
     Une liste importée est entièrement active : les limites de la phase d'essai ne concernent que les listes intégrées.
     Son identité (grade, prénom, nom) vient du fichier importé, jamais de scinder() ni de FEMININ. */
  /* Liste importée active : une liste importée masquée (champ masquee) est ignorée partout (menus, résolution d'une URL de l'éditeur) */
  function importee(f, c) {
    var l = MSP.listes ? MSP.listes.trouver(f, c) : null;
    return l && !l.masquee ? l : null;
  }
  function masquee(f, c) { return !!MSP.listes && MSP.listes.masquee(f, c); }

  /* Codes intégrés non masqués d'une formation */
  function codesIntegres(sigle) {
    return (CODES[sigle] || []).filter(function (c) { return !masquee(sigle, c); });
  }
  /* Codes importés non masqués d'une formation */
  function codesImportes(sigle) {
    return MSP.listes ? MSP.listes.toutes().filter(function (x) { return x.formation === sigle && !x.masquee; }).map(function (x) { return x.code; }) : [];
  }
  /* Codes proposés : intégrés visibles, puis importés (une liste importée prime sur un code intégré de même nom) */
  function codesVisibles(sigle) {
    var res = codesIntegres(sigle);
    codesImportes(sigle).forEach(function (c) { if (res.indexOf(c) < 0) res.push(c); });
    return res;
  }
  /* Formations proposées : intégrées ayant au moins une liste visible, puis formations créées par import ayant au moins une liste
     visible ; triées par sigle */
  function formationsVisibles() {
    var res = [], vus = {};
    FORMATIONS.forEach(function (f) {
      vus[f.sigle] = true;
      if (codesVisibles(f.sigle).length) res.push({ sigle: f.sigle, libelle: f.libelle });
    });
    if (MSP.listes) {
      MSP.listes.formationsImportees().forEach(function (f) {
        if (!vus[f.sigle] && codesImportes(f.sigle).length) { vus[f.sigle] = true; res.push({ sigle: f.sigle, libelle: f.libelle }); }
      });
    }
    return res.sort(function (a, b) { return a.sigle.localeCompare(b.sigle, 'fr'); });
  }
  /* Libellé d'un sigle de formation (intégrée, sinon importée), '' si le sigle est inconnu */
  function libelleFormation(sigle) {
    var lib = '';
    FORMATIONS.forEach(function (f) { if (f.sigle === sigle) lib = f.libelle; });
    return lib || (MSP.listes ? MSP.listes.libelleImporte(sigle) : '');
  }

  /* Règles d'activation des menus (phase d'essai pour les listes intégrées) */
  function formationActive(sigle) { return sigle === FORMATION_ACTIVE || codesImportes(sigle).length > 0; }
  function codeActif(sigle, code) {
    if (importee(sigle, code)) return true;
    return sigle === FORMATION_ACTIVE && (CODES[sigle] || []).indexOf(code) === INDEX_CODE_ACTIF;
  }
  function stagiaireActif(sigle, code, rang) { return importee(sigle, code) ? true : rang < NB_STAGIAIRES_ACTIFS; }

  /* Stagiaires d'une session (identifiants « NOM Prénom ») : liste importée, sinon liste intégrée de la formation */
  function stagiairesDe(sigle, code) {
    var imp = importee(sigle, code);
    return imp ? imp.stagiaires.map(function (s) { return s.id; }) : liste(sigle).slice();
  }

  /* Inventaire pour la fenêtre « +/- Liste stagiaires » : listes intégrées (masquées ou non), puis listes importées */
  function inventaire() {
    var res = [];
    FORMATIONS.forEach(function (f) {
      (CODES[f.sigle] || []).forEach(function (c) {
        res.push({ origine: 'integree', formation: f.sigle, libelle: f.libelle, code: c, nb: liste(f.sigle).length, masquee: masquee(f.sigle, c) });
      });
    });
    if (MSP.listes) {
      MSP.listes.toutes().forEach(function (x) {
        res.push({ origine: 'importee', formation: x.formation, libelle: libelleFormation(x.formation) || x.libelle, code: x.code, nb: x.stagiaires.length, masquee: !!x.masquee });
      });
    }
    return res;
  }

  /* Valide une sélection (formation, code, stagiaire) : renvoie l'objet stagiaire du document, ou null */
  function resoudre(f, c, s) {
    var imp = importee(f, c);
    if (imp) {
      for (var i = 0; i < imp.stagiaires.length; i++) {
        if (imp.stagiaires[i].id === s) return { formation: f, code: c, id: s, identite: imp.stagiaires[i].identite };
      }
      return null;
    }
    if (f !== FORMATION_ACTIVE) return null;
    var codes = CODES[f] || [];
    if (codes.indexOf(c) !== INDEX_CODE_ACTIF || masquee(f, c)) return null;
    var rang = liste(f).indexOf(s);
    if (rang < 0 || rang >= NB_STAGIAIRES_ACTIFS) return null;
    return { formation: f, code: c, id: s, identite: identite(s) };
  }

  /* Sélection transmise par le portail dans l'adresse de l'éditeur : ?f=ODG&c=F-ODG-2027-02&s=NOM%20Prénom */
  function depuisUrl(recherche) {
    var p = new URLSearchParams(recherche || '');
    return resoudre(p.get('f'), p.get('c'), p.get('s'));
  }

  MSP.portail = {
    GRADE_DEFAUT: GRADE_DEFAUT,
    GRADE_FEMININ: GRADE_FEMININ,
    grade: grade,
    FORMATION_ACTIVE: FORMATION_ACTIVE,
    INDEX_CODE_ACTIF: INDEX_CODE_ACTIF,
    NB_STAGIAIRES_ACTIFS: NB_STAGIAIRES_ACTIFS,
    formations: formationsVisibles,
    codes: codesVisibles,
    stagiaires: stagiairesDe,
    formationActive: formationActive,
    codeActif: codeActif,
    stagiaireActif: stagiaireActif,
    libelleFormation: libelleFormation,
    codeIntegreVisible: function (sigle, code) { return codesIntegres(sigle).indexOf(code) >= 0; },
    inventaire: inventaire,
    scinder: scinder,
    identite: identite,
    resoudre: resoudre,
    depuisUrl: depuisUrl
  };
})(window.MSP = window.MSP || {});
