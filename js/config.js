/* ==========================================================================
   Livret de formation ODG v2 : configuration commune (portail et livret).
   Chargé en premier (script classique, compatible file://). Espace de noms unique : window.LF.

   Sources (identiques au livret ODG actuel, js/config.js) :
   - Agents : liste fournie dans la demande (5 noms).
   - Rôles et accès : architecture_test_livret_ODG.xlsx, onglet "Rôles".

   Stockage : aucune base de données ni serveur. La sélection (agent + rôle) est gardée dans
   sessionStorage (onglet courant). Les saisies de chaque stagiaire sont gardées par js/store.js
   (localStorage, un JSON par stagiaire) ; la pièce jointe MSP est gardée dans IndexedDB (js/msp.js).
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- Officiers-élèves (promo fictive de démonstration : 12 noms, 8 lieutenants, 4 capitaines, 2 femmes) ----------
     Même liste que msp/js/data-portail.js (STAGIAIRES.ODG, CAPITAINES, FEMININ) : à modifier aux deux endroits.
     Le livret et msp se rejoignent par l'identifiant « NOM Prénom » (nom en majuscules). */
  const AGENTS = [
    { id: "aubert-sophie",    grade: "Cne", prenom: "Sophie",   nom: "AUBERT" },
    { id: "brunet-antoine",   grade: "Ltn", prenom: "Antoine",  nom: "BRUNET" },
    { id: "caron-olivier",    grade: "Cne", prenom: "Olivier",  nom: "CARON" },
    { id: "delmas-thomas",    grade: "Ltn", prenom: "Thomas",   nom: "DELMAS" },
    { id: "fabre-romain",     grade: "Ltn", prenom: "Romain",   nom: "FABRE" },
    { id: "ferrand-nicolas",  grade: "Ltn", prenom: "Nicolas",  nom: "FERRAND" },
    { id: "giraud-laurent",   grade: "Cne", prenom: "Laurent",  nom: "GIRAUD" },
    { id: "lacombe-maxime",   grade: "Ltn", prenom: "Maxime",   nom: "LACOMBE" },
    { id: "marchand-etienne", grade: "Ltn", prenom: "Étienne",  nom: "MARCHAND" },
    { id: "perrin-mathieu",   grade: "Cne", prenom: "Mathieu",  nom: "PERRIN" },
    { id: "roche-julien",     grade: "Ltn", prenom: "Julien",   nom: "ROCHE" },
    { id: "vasseur-camille",  grade: "Ltn", prenom: "Camille",  nom: "VASSEUR" }
  ];

  /* ---------- Formateurs (évaluateurs) : les 6 personnes de l'ancienne liste ----------
     Chacun choisit librement son rôle au portail : FORACC ou RP. Ils ne figurent plus dans la liste des officiers-élèves. */
  const FORMATEURS = [
    { id: "bagou-bruno",              grade: "Ltn-Col", prenom: "Bruno",  nom: "Bagou" },
    { id: "mas-erick",                grade: "Cdt",     prenom: "Erick",  nom: "Mas" },
    { id: "chauveau-walter",          grade: "Cdt",     prenom: "Walter", nom: "CHAUVEAU" },
    { id: "bouvie-cedric",            grade: "Ltn",     prenom: "Cédric", nom: "BOUVIE" },
    { id: "germano-carreira-acacio",  grade: "Ltn",     prenom: "Acacio", nom: "GERMANO-CARREIRA" },
    { id: "codogno-jean-michel",      grade: "Ltn",     prenom: "Jean-Michel", nom: "CODOGNO" }
  ];

  /* Promo suivie : formation et code de session communs au livret et à msp (msp/js/data-portail.js, CODES.ODG[0]) */
  const PROMO = { formation: "ODG", code: "F-ODG-2027-02" };

  /* RP référent de la promo : un seul par promo, affiché dans le bloc « Votre Responsable Pédagogique » de tous les livrets (3 profils).
     À changer à chaque promo : identifiant d'un formateur de la liste FORMATEURS ci-dessus.
     PROVISOIRE : premier formateur de la liste, en attendant le nom du RP référent. */
  const RP_REFERENT = "bagou-bruno";

  /* ---------- Rôles ---------- */
  /* label : libellé complet (portail) ; court : libellé du bouton de rôle du header (js/app.js, initEntete) ;
     actions : entrées du menu Imprimer/Exporter proposées au rôle (js/app.js, droitsExport) : print = Imprimer / PDF,
     export = Sauvegarder ce livret, import = Importer un livret, reset = Tout effacer, api = Export API (ligne grisée, inactive : branchement ultérieur). Entrée absente = masquée.
     choixPages : le rôle peut choisir les pages à imprimer (sous « Imprimer / PDF » de la modale Exporter, js/app.js, bloc « Choix des pages à imprimer »).
     Contrôle d'ergonomie côté navigateur, pas une sécurité : le rôle se change d'un clic (bouton de rôle du header). */
  const ROLES = [
    { id: "stagiaire", label: "Officier-élève",          court: "Officier-élève", actions: ["print"] },
    { id: "foracc",    label: "FORACC",                  court: "FORACC",    actions: ["print", "export"], choixPages: true },
    { id: "rp",        label: "RP référent",             court: "RP référent", actions: ["print", "export", "import", "reset", "api"], choixPages: true }
  ];

  const ALL = ["stagiaire", "foracc", "rp"];

  /* Version bêta : FORACC et « RP référent » (id rp) sont ouverts aux six formateurs. RP_REFERENT ne définit que le nom affiché dans le bloc
     « Votre Responsable Pédagogique ». Point d'extension : pour réserver un rôle à certains formateurs, renvoyer false ici (portail, session et menu de rôle l'appliquent). */
  function roleOuvert(roleId, formateurId) { return true; }

  /* Responsable pédagogique (valeurs du livret ODG actuel) : nom et photo affichés dans la barre latérale.
     photo : chemin de l'image du RP (carré ou portrait, JPG) ; sans fichier, le cercle affiche les initiales du nom.
     Provisoirement : l'image générique images/identite.jpg (remplacer par photos/rp.jpg quand la photo existe).
     mail : affiché dans la barre latérale et repris comme courriel du référent sur la fiche du stagiaire (page 2). */
  const RP = (function () {
    const f = findFormateur(RP_REFERENT);
    return { nom: f ? agentLabel(f) : "", mail: f ? agentMail(f) : "", photo: "images/identite.jpg" };
  })();

  /* ---------- Items du livret ----------
     id    : identifiant, aussi clé de rubrique (data-nav) des pages du livret.
     roles : rôles ayant accès (onglet "Rôles" du fichier xlsx).
     page  : true = l'item a des pages A4 dans le livret (content/).
     url   : lien externe, jamais imprimé : lien du menu si l'item n'a pas de page ; sinon bouton de la page de l'item
             (data-ext-link dans content/, URL lue ici). urlByRole : lien différent selon le rôle,
             qui remplace alors la page de l'item pour ce rôle, sauf si pageAvecLien est vrai
             (la page reste alors affichée et le bouton « Quitter le livret » n'apparaît que pour les rôles ayant un lien).
     menu  : libellé court facultatif pour le menu de gauche et le tableau de bord du Bilan de formation (sinon titre ; titre reste utilisé au sommaire et ailleurs).
     bord  : libellé facultatif propre au tableau de bord du Bilan de formation (sinon menu, sinon titre).
     auto  : l'état "réalisé" est calculé par js/app.js (itemFait). Sinon : réalisé seulement si le lien externe (url) a été cliqué ;
             un item sans critère reste « À faire » : plus de case à cocher à la main dans le menu. */
  const ITEMS = [
    /* Identité : fiche de l'officier (2e de couverture, page 2 du PDF), en tête du menu, rubrique 1. Tous les rôles y accèdent (FORACC en lecture seule) ;
       réalisée quand la fiche est validée (verrou n0-app, js/app.js itemFait). */
    { id: "identite", sur: "", titre: "Identité de l’Officier", menu: "Identité", bord: "Identité",
      roles: ALL, page: true, auto: true },

    { id: "autodiag", sur: "Entrée en formation", titre: "Autodiagnostique",
      roles: ["stagiaire", "rp"], page: true, auto: true },

    { id: "foad-discrimination", sur: "Enasis", titre: "FOAD - Discrimination",
      roles: ["stagiaire", "rp"], page: true, url: "https://enasis.fr/course/view.php?id=5593", auto: false },

    { id: "foad-odg", sur: "Enasis", titre: "FOAD - Officier de Garde",
      roles: ["stagiaire", "rp"], page: true, url: "https://enasis.fr/course/view.php?id=3653", auto: false },

    { id: "msp", sur: "Plateau technique", titre: "Mise en situation professionnelle", menu: "Mise en situation professionnelle",
      roles: ALL, page: true, auto: true,
      urlByRole: { foracc: "msp/index.html", rp: "msp/index.html" }, pageAvecLien: true },

    { id: "entretien", sur: "", titre: "Entretien managérial",
      roles: ALL, page: true, auto: true },

    { id: "paa", sur: "", titre: "Phase d’analyse de l’activité", menu: "PAA", bord: "Phase d’analyse de l’activité",
      roles: ["stagiaire", "rp"], page: true, auto: true },

    { id: "contrat", sur: "", titre: "Contrat pédagogique",
      roles: ["stagiaire", "rp"], page: true, auto: true },

    { id: "bilan", sur: "Fin de formation", titre: "Bilan de compétences",
      roles: ["stagiaire", "rp"], page: true, auto: true },

    { id: "mds", sur: "", titre: "Manière de servir",
      roles: ["stagiaire", "rp"], lectureSeule: ["stagiaire"], page: true, auto: true,
      bordTous: true }, /* saisie et validation par le RP ; l'officier-élève lit la page (grisée, cadenas au menu), hors de son parcours ; bloc du tableau de bord visible par tous les profils */

    { id: "synthese", sur: "", titre: "Synthèse et validation de la formation", menu: "Synthèse et Validation",
      parRole: { foracc: "Synthèse de la formation" }, /* le FORACC n'a pas la page « Validation de la formation » (content/manifest.json, champ roles) */
      roles: ALL, page: true, auto: false }
  /* Le bouton du menu ouvre la 1re page de la rubrique : 1/2 « Synthèse de la formation » (id synthese-bilan). Champ facultatif pageMenu (id de page) pour ouvrir une autre page, lu par buildMenu (js/app.js). */
  ];

  /* ---------- Enregistrement des saisies ----------
     mode : 'local' = enregistrement dans le navigateur (localStorage), seul mode actif aujourd'hui.
     Site en ligne (pas encore en place) : passer mode à 'serveur' et renseigner url ; le branchement se fait à un seul endroit,
     la fonction sauvegarder() de js/app.js, appelée par l'enregistrement automatique (anti-rebond 400 ms) et par tous les boutons « Enregistrer ».
     Rien n'est envoyé tant que mode vaut 'local'. */
  const SAVE = { mode: "local", url: "" };

  /* ---------- Accès protégé au stockage (navigation privée, quota, file://) ---------- */
  function read(k, store) {
    try { return (store || localStorage).getItem(k); } catch (e) { return null; }
  }
  function write(k, v, store) {
    try { (store || localStorage).setItem(k, v); return true; } catch (e) { return false; }
  }
  function remove(k, store) {
    try { (store || localStorage).removeItem(k); } catch (e) { /* sans effet */ }
  }

  /* ---------- Session (officier-élève, rôle, formateur) ----------
     agent : officier-élève dont le livret est ouvert ; role : stagiaire (l'officier-élève lui-même), foracc ou rp ;
     formateur : identifiant du formateur connecté, obligatoire pour foracc et rp, absent pour stagiaire. */
  const SESSION_KEY = "lfodg_session";
  function getSession() {
    try {
      const s = JSON.parse(read(SESSION_KEY, sessionStorage) || "null");
      if (s && findAgent(s.agent) && findRole(s.role) && (s.role === "stagiaire" || findFormateur(s.formateur)) && roleOuvert(s.role, s.formateur)) return s;
    } catch (e) { /* session illisible : ignorée */ }
    return null;
  }
  function setSession(agentId, roleId, formateurId) {
    if (roleId !== "stagiaire" && !roleOuvert(roleId, formateurId)) return false;   // « RP référent » réservé au référent
    const s = { agent: agentId, role: roleId };
    if (roleId !== "stagiaire") s.formateur = formateurId;
    return write(SESSION_KEY, JSON.stringify(s), sessionStorage);
  }
  function clearSession() { remove(SESSION_KEY, sessionStorage); }
  function getAgentId() { const s = getSession(); return s ? s.agent : null; }
  function getRoleId() { const s = getSession(); return s ? s.role : null; }
  function getFormateurId() { const s = getSession(); return s && s.formateur ? s.formateur : null; }

  /* ---------- Recherches ---------- */
  function findAgent(id) { return AGENTS.find(function (a) { return a.id === id; }) || null; }
  function findFormateur(id) { return FORMATEURS.find(function (f) { return f.id === id; }) || null; }
  function findRole(id) { return ROLES.find(function (r) { return r.id === id; }) || null; }
  function findItem(id) { return ITEMS.find(function (i) { return i.id === id; }) || null; }
  function agentLabel(a) { return a ? a.grade + " " + a.prenom + " " + a.nom : ""; }
  /* Identifiant « NOM Prénom » commun au livret et à msp (clé des sauvegardes MSP) */
  function agentMspId(a) { return a ? String(a.nom).toLocaleUpperCase("fr-FR") + " " + a.prenom : ""; }

  /* Adresse e-mail par défaut : prénom.nom@mail.fr (minuscules, sans accents, espaces en tirets) */
  function agentMail(a) {
    if (!a) return "";
    const clean = function (s) {
      return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
        .replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    };
    return clean(a.prenom) + "." + clean(a.nom) + "@example.com"; /* copie publiée : domaine fictif réservé (RFC 2606), aucune adresse réelle */
  }

  /* Clé de stockage propre à l'agent courant (pièce jointe MSP) */
  function key(suffix) { return "lfodg_" + (getAgentId() || "anonyme") + "_" + suffix; }

  function canAccess(itemId, roleId) {
    const item = findItem(itemId);
    return !!(item && item.roles.indexOf(roleId || getRoleId()) !== -1);
  }

  /* Rubrique consultable mais non modifiable par le rôle (champ lectureSeule) */
  function lectureSeule(itemId, roleId) {
    const item = findItem(itemId);
    return !!(item && item.lectureSeule && item.lectureSeule.indexOf(roleId || getRoleId()) !== -1);
  }

  /* Lien externe de l'item pour un rôle (urlByRole prioritaire), sinon null */
  function urlFor(itemId, roleId) {
    const item = findItem(itemId);
    if (!item) return null;
    const r = roleId || getRoleId();
    return (item.urlByRole && item.urlByRole[r]) || item.url || null;
  }

  /* L'item a-t-il des pages dans le livret pour ce rôle ? (accès, page prévue, pas remplacée par un lien) */
  function hasPages(itemId, roleId) {
    const item = findItem(itemId);
    const r = roleId || getRoleId();
    return !!(item && item.page && canAccess(itemId, r) && (item.pageAvecLien || !(item.urlByRole && item.urlByRole[r])));
  }

  /* Garde du livret : sans session, retour au portail (contrôle d'ergonomie côté navigateur, pas une sécurité) */
  function guard() {
    if (!getSession()) { location.replace("index.html"); return false; }
    return true;
  }

  window.LF = Object.freeze({
    AGENTS: AGENTS, FORMATEURS: FORMATEURS, PROMO: PROMO, RP_REFERENT: RP_REFERENT, roleOuvert: roleOuvert, ROLES: ROLES, ITEMS: ITEMS, RP: RP, SAVE: SAVE,
    read: read, write: write, remove: remove, key: key,
    getSession: getSession, setSession: setSession, clearSession: clearSession,
    getAgentId: getAgentId, getRoleId: getRoleId, getFormateurId: getFormateurId,
    findAgent: findAgent, findFormateur: findFormateur, findRole: findRole, findItem: findItem, agentLabel: agentLabel, agentMspId: agentMspId, agentMail: agentMail,
    canAccess: canAccess, lectureSeule: lectureSeule, urlFor: urlFor, hasPages: hasPages, guard: guard
  });
})();
