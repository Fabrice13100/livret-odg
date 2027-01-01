/* Livret de formation ODG v2 : application (d'après le js/app.js du livret de l'officier en formation).
   Rôle : assemblage des pages A4 selon le rôle (js/config.js), navigation (go, toggleSidebar, closeSidebar),
   identité du stagiaire, persistance (un JSON par stagiaire), validations verrouillantes (autodiagnostic, bilan, manière de servir),
   état d'avancement des items, contrôle de débordement A4, impression PDF, export/import JSON. */
'use strict';

const Livret = {
  manifest: null,
  order: [],        // ids des pages de saisie (data-kind="page") : rubriques du menu, contrôle de débordement
  all: [],          // ids de toutes les pages du PDF dans l'ordre (couvertures, sommaire, pages libres inclus) : navigation à l'écran
  pages: {},        // id -> élément <section class="page">
  items: [],        // items du livret ayant des pages pour le rôle courant (ordre du menu)
  num: {},          // id d'item -> numéro de rubrique affiché (1, 2, ...), propre au rôle courant
  locks: {},        // validations effectuées : { 'n1-app': true, ... }
  stamps: {},       // horodatage (ISO 8601) des validations qui en portent un : { 'n1-app': '2026-12-21T13:32:05.000Z' }
  done: {},         // items marqués réalisés à la main : { itemId: true }
  badges: {},       // badges de fin de formation déposés par le stagiaire (pages FOAD) : { idItem: image data URL redimensionnée } ; enregistrés dans son JSON (clé badges)
  rp: {},           // responsable pédagogique saisi par le RP (nom, mail, photo), copie conservée dans le JSON du stagiaire : { nom, mail, photo }
  mspBilan: null,   // bilan MSP figé (RP) : { n, A, ECA, NA, NE, le, source, code } ; copie des chiffres du Concepteur MSP, enregistrée dans le JSON du livret (clé mspBilan)
  photo: '',        // photo d'identité importée par le stagiaire (JPEG redimensionné, data URL) : enregistrée dans son JSON ; vide = photos/<id>.jpg ou image générique
  squares: []       // carrés du footer de pagination (un par page du PDF, même ordre que all)
};

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

const sidebar = $('#sidebar');
const overlay = $('#sidebarOverlay');
const stage = $('#stage');
const toggleBtn = $('.menu-toggle');
const ddToggle = $('#ddToggle');
const exportDlg = $('#exportDialog');
const aideDlg = $('#aideDialog');
const exportForm = $('#exportForm');
const isMobile = () => window.matchMedia('(max-width: 767px)').matches;

const ICON_CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const KINDS_HEADER = ['page', 'toc', 'filler'];
const KINDS_FOOTER = ['page', 'toc', 'filler'];
const KINDS_NUMBERED = ['page', 'toc', 'filler'];
const IDS_HEADER_LOGO = ['cv2'];     // pages isolées (par id) qui reçoivent un header avec le LOGO seul (sans identité du stagiaire)
const IDS_FOOTER = ['cv2'];   // pages isolées (par id) qui reçoivent aussi le footer
const IDS_NUMBERED = ['cv2']; // pages isolées (par id) qui reçoivent aussi la pagination
const ROLE = LF.getRoleId();
const AGENT = LF.findAgent(LF.getAgentId());

/* ---------- Sidebar (tiroir sous 768 px) ---------- */
function closeSidebar() {
  sidebar.classList.remove('open');
  overlay.classList.remove('open');
  toggleBtn.setAttribute('aria-expanded', 'false');
}

function toggleSidebar() {
  const ouvert = !sidebar.classList.contains('open');
  sidebar.classList.toggle('open', ouvert);
  overlay.classList.toggle('open', ouvert);
  toggleBtn.setAttribute('aria-expanded', String(ouvert));
}

/* ---------- Modale Imprimer/Exporter (topbar) ----------
   <dialog> natif ouvert par showModal() : focus piégé, reste de la page inerte, Échap ferme.
   Un seul choix par validation (radios natifs). L'action part dès la fermeture, dans le même geste utilisateur
   (requis par le sélecteur de fichier de l'import et par « Enregistrer sous » de l'export).
   La modale porte .chrome : jamais imprimée. L'interrupteur Animations agit aussitôt (setAnim), hors « Valider ». */
const ACTIONS_EXPORT = {
  print: () => printLivret(),
  export: () => exportJSON(),
  import: () => $('#fileImport').click(),
  reset: () => resetAll()
};

const choixExport = () => exportForm.elements['export-action'].value; // '' tant qu'aucun choix

/* Droits du rôle sur le menu : LF.ROLES[].actions (js/config.js). Rôle inconnu ou sans liste : Imprimer / PDF seulement.
   Entrées non permises : masquées (hidden) et désactivées (jamais atteintes au clavier ni envoyées par le formulaire). */
const actionsPermises = () => {
  const r = LF.findRole(ROLE);
  return r && Array.isArray(r.actions) ? r.actions : ['print'];
};

function droitsExport() {
  const permises = actionsPermises();
  $$('input[name="export-action"]', exportForm).forEach((r) => {
    const ok = permises.includes(r.value);
    r.disabled = !ok;
    const ligne = r.closest('.xd-opt');
    if (ligne) ligne.hidden = !ok;
  });
  const api = $('#exportApi'); // « Export API » : ligne grisée, inactive, visible du seul RP référent (action « api »)
  if (api) api.hidden = !permises.includes('api');
  // Un seul choix permis (stagiaire : Imprimer / PDF) : pas d'interrupteur à glisser (.xd-solo), la ligne devient un simple intitulé
  const solo = permises.length === 1;
  const groupe = $('.xd-group', exportForm);
  if (groupe) groupe.classList.toggle('xd-solo', solo);
  $$('input[name="export-action"]', exportForm).forEach((r) => { r.tabIndex = solo ? -1 : 0; });
}

function majExportGo() {
  const choix = choixExport();
  const go = $('#exportGo');
  const pagesKo = choix === 'print' && portee() === 'sel' && (!pagesTexteValide || !pagesChoisies.size); // lot illisible ou vide : rien à imprimer
  go.disabled = choix === '' || pagesKo;
  go.classList.toggle('xd-danger', choix === 'reset');
}

function openExportDialog() {
  if (exportDlg.open) return;
  closeSidebar();
  const permises = actionsPermises();
  // Un seul choix possible (stagiaire : Imprimer / PDF) : présélectionné, « Valider » est aussitôt actif
  $$('input[name="export-action"]', exportForm).forEach((r) => { r.checked = permises.length === 1 && r.value === permises[0]; });
  reinitPagesExport();
  majExportGo();
  majAnimUI();
  exportDlg.showModal();
}

/* ---------- Choix des pages à imprimer (FORACC et RP : LF.ROLES[].choixPages) ----------
   Commandes sous la ligne « Imprimer / PDF » de la modale : « Tout le livret » (défaut) ou « Choisir les pages ».
   Un champ texte (« 3, 5-8 ») et une liste de cases par rubrique restent synchronisés. Les numéros sont ceux du PDF du profil (pied de page, menu « Page n »),
   couvertures et sommaire compris. À l'impression, les pages non choisies reçoivent la classe .hors-impr (masquées par @media print, css/style.css) ;
   les marques sont retirées après l'impression (afterprint). Sans choix, rien n'est marqué : le livret s'imprime en entier comme avant. */
const choixPagesPermis = () => { const r = LF.findRole(ROLE); return !!(r && r.choixPages && actionsPermises().includes('print')); };
const nbPagesLivret = () => Livret.all.length;
let pagesChoisies = new Set(); // numéros de page PDF cochés (source de vérité de la liste de cases)
let pagesTexteValide = true;   // le champ texte est-il lisible ? (sinon « Valider » est désactivé)

/* Lecture du champ : « 3, 5-8 » (virgule, point-virgule ou espace ; tiret, demi-cadratin ou « à » pour les lots). Retourne { set, erreur } */
function lirePages(texte) {
  const n = nbPagesLivret();
  const set = new Set();
  const t = String(texte).trim().replace(/\s+à\s+/gi, '-').replace(/\s*[–—-]\s*/g, '-');
  if (!t) return { set, erreur: '' };
  for (const j of t.split(/[\s,;]+/).filter(Boolean)) {
    const m = j.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) return { set, erreur: 'Écriture non reconnue : « ' + j + ' ». Exemple : 3, 5-8.' };
    const a = Number(m[1]), b = m[2] === undefined ? a : Number(m[2]);
    if (a < 1 || b < 1 || a > n || b > n) return { set, erreur: 'La page ' + (a < 1 || a > n ? a : b) + ' n’existe pas (1 à ' + n + ').' };
    if (b < a) return { set, erreur: 'Lot à l’envers : « ' + j + ' ». Écrire ' + b + '-' + a + '.' };
    for (let k = a; k <= b; k++) set.add(k);
  }
  return { set, erreur: '' };
}

/* Écriture compacte d'une sélection : {1,3,5,6,7,8} devient « 1, 3, 5-8 » */
function ecrirePages(set) {
  const v = Array.from(set).sort((x, y) => x - y);
  const out = [];
  for (let i = 0; i < v.length; ) {
    let j = i;
    while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++;
    out.push(j > i ? v[i] + '-' + v[j] : String(v[i]));
    i = j + 1;
  }
  return out.join(', ');
}

/* Libellé d'une page dans la liste : titre de la page (pastille « 1/2 » conservée entre parenthèses) ; couvertures nommées à la main */
function libellePage(id) {
  const fixes = { cv1: '1re de couverture', cv2: 'Identité de l’Officier', cv3: '3e de couverture', cv4: '4e de couverture' };
  if (fixes[id]) return fixes[id];
  const h2 = $('.ph h2', Livret.pages[id]);
  if (!h2) return Livret.pages[id].dataset.kind;
  const c = h2.cloneNode(true);
  $$('.ph-part', c).forEach((p) => { p.textContent = ' (' + p.textContent + ')'; });
  return c.textContent.replace(/\s+/g, ' ').trim();
}

/* Liste de cases, groupée par rubrique du menu (couvertures et sommaire : groupe « Début du livret ») */
function construireListePages() {
  const racine = $('#exportPagesList');
  racine.innerHTML = '';
  const groupes = [];
  Livret.all.forEach((id, i) => {
    const cle = id === 'cv2' ? 'avant' : navKey(id); // la fiche Identité (page 2) est rangée avec les couvertures et le sommaire
    let g = groupes[groupes.length - 1];
    if (!g || g.cle !== cle) {
      const it = LF.findItem(cle);
      g = { cle, titre: it ? (Livret.num[it.id] ? Livret.num[it.id] + '. ' : '') + titreMenu(it) : (cle === 'avant' ? 'Couvertures, identité et sommaire' : 'Fin du livret'), pages: [] };
      groupes.push(g);
    }
    g.pages.push({ id, n: i + 1 });
  });
  groupes.forEach((g, gi) => {
    const bloc = elt('div', 'xd-pg-g');
    const tete = elt('label', 'xd-pg-gh');
    const cg = document.createElement('input');
    cg.type = 'checkbox';
    cg.dataset.groupe = String(gi);
    cg.setAttribute('aria-label', 'Toute la rubrique : ' + g.titre);
    tete.appendChild(cg);
    tete.appendChild(elt('b', '', g.titre));
    bloc.appendChild(tete);
    g.pages.forEach((p) => {
      const l = elt('label', 'xd-pg-p');
      const c = document.createElement('input');
      c.type = 'checkbox';
      c.dataset.n = String(p.n);
      c.dataset.groupe = String(gi);
      l.appendChild(c);
      l.appendChild(elt('span', 'xd-pg-n', String(p.n)));
      l.appendChild(elt('span', '', libellePage(p.id)));
      bloc.appendChild(l);
    });
    racine.appendChild(bloc);
  });
}

/* Cases (pages et cases de rubrique, état partiel compris) et bouton Valider d'après pagesChoisies */
function majCasesPages() {
  $$('#exportPagesList input[data-n]').forEach((c) => { c.checked = pagesChoisies.has(Number(c.dataset.n)); });
  $$('#exportPagesList input[data-groupe]:not([data-n])').forEach((cg) => {
    const pg = $$('#exportPagesList input[data-n][data-groupe="' + cg.dataset.groupe + '"]');
    const k = pg.filter((c) => c.checked).length;
    cg.checked = k === pg.length;
    cg.indeterminate = k > 0 && k < pg.length;
  });
}
function majInfoPages(erreur) {
  const info = $('#exportPagesInfo');
  const n = pagesChoisies.size;
  info.classList.toggle('err', !!erreur || (!n && portee() === 'sel'));
  info.textContent = erreur || (n ? n + (n > 1 ? ' pages sélectionnées' : ' page sélectionnée') + ' sur ' + nbPagesLivret() + '.' : 'Aucune page choisie.');
  majExportGo();
}
const portee = () => (choixPagesPermis() && exportForm.elements['print-scope'] ? exportForm.elements['print-scope'].value : 'all');
const pagesAImprimer = () => (choixExport() === 'print' && portee() === 'sel' ? Array.from(pagesChoisies).sort((a, b) => a - b).map((n) => Livret.all[n - 1]) : null);

function surTextePages() {
  const r = lirePages($('#exportPagesTxt').value);
  pagesTexteValide = !r.erreur;
  if (!r.erreur) { pagesChoisies = r.set; majCasesPages(); }
  majInfoPages(r.erreur);
}
function surCasePage(c) {
  const n = Number(c.dataset.n);
  if (c.dataset.n) { if (c.checked) pagesChoisies.add(n); else pagesChoisies.delete(n); }
  else $$('#exportPagesList input[data-n][data-groupe="' + c.dataset.groupe + '"]').forEach((p) => { if (c.checked) pagesChoisies.add(Number(p.dataset.n)); else pagesChoisies.delete(Number(p.dataset.n)); });
  ecrireTextePages();
}
function ecrireTextePages() {
  $('#exportPagesTxt').value = ecrirePages(pagesChoisies);
  pagesTexteValide = true;
  majCasesPages();
  majInfoPages('');
}
function surPortee() {
  const sel = portee() === 'sel';
  $('#exportPagesSel').hidden = !sel;
  if (sel && !pagesChoisies.size) { pagesChoisies = new Set([Livret.all.indexOf(Livret.courant) + 1].filter((n) => n > 0)); ecrireTextePages(); } // départ : la page affichée à l'écran
  else if (sel) ecrireTextePages();
  majExportGo();
}
/* Les deux options « Tout le livret » / « Choisir les pages » restent affichées en permanence (FORACC et RP) pour montrer les possibilités ;
   elles ne sont actives (et le champ avec la liste visibles) que lorsque « Imprimer / PDF » est sélectionné, sinon grisées. */
function majCommandesPages() {
  const zone = $('#exportPages');
  if (!zone) return;
  const permis = choixPagesPermis();
  zone.hidden = !permis;
  const actif = permis && choixExport() === 'print';
  zone.classList.toggle('is-off', !actif);
  $$('input[name="print-scope"]', zone).forEach((r) => { r.disabled = !actif; });
  $('#exportPagesSel').hidden = !(actif && portee() === 'sel');
  majExportGo();
}
function initPagesExport() {
  const zone = $('#exportPages');
  if (!zone) return;
  if (!choixPagesPermis()) { zone.hidden = true; return; }
  construireListePages();
  zone.addEventListener('change', (e) => {
    if (e.target.name === 'print-scope') surPortee();
    else if (e.target.matches('#exportPagesList input')) surCasePage(e.target);
  });
  $('#exportPagesTxt').addEventListener('input', surTextePages);
  $('#exportPagesCur').addEventListener('click', () => { pagesChoisies = new Set([Livret.all.indexOf(Livret.courant) + 1]); ecrireTextePages(); });
}
/* À l'ouverture de la modale : retour à « Tout le livret », sélection vide, aucune marque d'impression restante */
function reinitPagesExport() {
  retirerMarquesImpression();
  if (!choixPagesPermis()) return;
  const t = exportForm.elements['print-scope'];
  if (t) t.value = 'all';
  pagesChoisies = new Set();
  pagesTexteValide = true;
  $('#exportPagesTxt').value = '';
  $('#exportPagesSel').hidden = true;
  $('#exportPagesList').hidden = true;
  construireListePages(); // titres et numéros relus à chaque ouverture
  majCasesPages();
  majCommandesPages();
}

/* Marques d'impression : .hors-impr (page non choisie), .last-impr (dernière page imprimée : pas de saut de page final, donc pas de feuille blanche) */
function marquerImpression(ids) {
  const choisies = new Set(ids);
  Livret.all.forEach((id) => Livret.pages[id].classList.toggle('hors-impr', !choisies.has(id)));
  const derniere = Livret.all.filter((id) => choisies.has(id)).pop();
  Livret.all.forEach((id) => Livret.pages[id].classList.toggle('last-impr', id === derniere));
  document.body.classList.add('print-sel');
}
function retirerMarquesImpression() {
  document.body.classList.remove('print-sel');
  Livret.all.forEach((id) => Livret.pages[id].classList.remove('hors-impr', 'last-impr'));
}
window.addEventListener('afterprint', retirerMarquesImpression);

function validerExport(e) {
  e.preventDefault();
  const choix = choixExport();
  const action = ACTIONS_EXPORT[choix];
  if (!action || !actionsPermises().includes(choix)) return;
  if (choix === 'print' && portee() === 'sel' && (!pagesTexteValide || !pagesChoisies.size)) return; // sécurité : le bouton est déjà désactivé
  const ids = pagesAImprimer();
  exportDlg.close();
  if (choix === 'print') printLivret(ids); else action();
}

function bindExportDialog() {
  droitsExport();
  majAnimUI();
  ddToggle.addEventListener('click', openExportDialog);
  exportForm.addEventListener('submit', validerExport);
  exportForm.addEventListener('change', (e) => { if (e.target.name === 'export-action') { majExportGo(); majCommandesPages(); } });
  initPagesExport();
  $('#exportAnim').addEventListener('change', (e) => setAnim(e.target.checked));
  $('#exportClose').addEventListener('click', () => exportDlg.close());
  // Clic sur le voile (::backdrop) : ferme, sauf glissement de sélection parti de l'intérieur de la modale
  let appuiVoile = false;
  exportDlg.addEventListener('mousedown', (e) => { appuiVoile = e.target === exportDlg; });
  exportDlg.addEventListener('click', (e) => {
    if (appuiVoile && e.target === exportDlg) exportDlg.close();
    appuiVoile = false;
  });
}

/* ---------- Modale d'aide (bouton « ? » de la topbar) ----------
   <dialog> natif comme la modale Exporter : showModal(), Échap ferme, clic sur le voile ferme (sauf glissement de sélection parti de l'intérieur).
   Contenu : #aideCorps dans livret.html (notice : « À savoir pour tous » et un onglet par profil, celui du profil connecté s'ouvre en premier). Jamais imprimée (.chrome). */
function bindAideDialog() {
  const bouton = $('#aideToggle');
  if (!bouton || !aideDlg) return;
  const onglets = $$('.ai-tab', aideDlg);
  const panneaux = $$('.ai-pan', aideDlg);
  const choisirOnglet = (id, focus) => {
    onglets.forEach((o) => {
      const actif = o.dataset.ai === id;
      o.setAttribute('aria-selected', actif ? 'true' : 'false');
      o.tabIndex = actif ? 0 : -1;
      if (actif && focus) o.focus();
    });
    panneaux.forEach((p) => { p.hidden = p.dataset.ai !== id; });
    glisser();
  };
  const liste = $('.ai-tabs', aideDlg);
  function glisser() { // place le fond glissant sous l'onglet choisi (rien tant que la modale est fermée : largeurs nulles)
    const actif = onglets.find((o) => o.getAttribute('aria-selected') === 'true');
    if (!actif || !actif.offsetWidth) return;
    [['--gx', actif.offsetLeft], ['--gy', actif.offsetTop], ['--gw', actif.offsetWidth], ['--gh', actif.offsetHeight]].forEach(([n, v]) => liste.style.setProperty(n, v + 'px'));
    liste.classList.add('gliss');
  }
  if (window.ResizeObserver) new ResizeObserver(glisser).observe(liste); // largeur d'écran, onglets passant à la ligne
  onglets.forEach((o, i) => {
    o.addEventListener('click', () => choisirOnglet(o.dataset.ai));
    o.addEventListener('keydown', (e) => { // clavier : flèches gauche et droite, Début, Fin
      const n = onglets.length;
      const cible = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (cible < 0) return;
      e.preventDefault();
      choisirOnglet(onglets[cible].dataset.ai, true);
    });
  });
  bouton.addEventListener('click', () => {
    if (aideDlg.open) return;
    closeSidebar();
    choisirOnglet('savoir'); // la notice s'ouvre toujours sur « À savoir » (1er onglet)
    liste.classList.add('sans-anim'); // à l'ouverture, le fond est posé sans glisser
    aideDlg.showModal();
    glisser();
    void liste.offsetWidth;
    liste.classList.remove('sans-anim');
    $('#aideCorps', aideDlg).scrollTop = 0; // c'est le contenu qui défile (css/style.css, pied de la modale)
  });
  $('#aideClose').addEventListener('click', () => aideDlg.close());
  let appuiVoile = false;
  aideDlg.addEventListener('mousedown', (e) => { appuiVoile = e.target === aideDlg; });
  aideDlg.addEventListener('click', (e) => {
    if (appuiVoile && e.target === aideDlg) aideDlg.close();
    appuiVoile = false;
  });
}

/* ---------- Modale RGPD (bouton « RGPD » de la topbar, à droite du « ? ») ----------
   <dialog> natif comme l'aide : showModal() (focus piégé, Échap ferme), clic sur le voile ferme (sauf glissement de sélection parti de l'intérieur).
   Le focus revient sur le bouton à la fermeture (comportement natif du <dialog>). Contenu : #rgpdCorps dans livret.html. Jamais imprimée (.chrome). */
function bindRgpdDialog() {
  const bouton = $('#rgpdToggle');
  const dlg = $('#rgpdDialog');
  if (!bouton || !dlg) return;
  bouton.addEventListener('click', () => {
    if (dlg.open) return;
    closeSidebar();
    dlg.showModal();
    dlg.scrollTop = 0;
    const corps = $('#rgpdCorps', dlg);
    if (corps) corps.scrollTop = 0;
  });
  $('#rgpdClose').addEventListener('click', () => dlg.close());
  let appuiVoile = false;
  dlg.addEventListener('mousedown', (e) => { appuiVoile = e.target === dlg; });
  dlg.addEventListener('click', (e) => {
    if (appuiVoile && e.target === dlg) dlg.close();
    appuiVoile = false;
  });
}

/* ---------- Commutateur « Livret / Web » (header) ----------
   data-mode (« livret » ou « web ») sur #modeSwitch et sur <html>, évènement document « mode-change » (detail.mode) ; css/web.css habille le mode Web
   et appliquerMode() (section « Mode Web ») règle la navigation. Non enregistré : le livret s'ouvre toujours en mode Livret. Les libellés servent aussi de boutons. */
function bindMode() {
  const box = $('#modeSwitch');
  const sw = $('#modeToggle');
  if (!box || !sw) return;
  const poser = (web) => {
    const mode = web ? 'web' : 'livret';
    if (box.dataset.mode === mode && sw.checked === web) return;
    sw.checked = web;
    box.dataset.mode = mode;
    document.documentElement.dataset.mode = mode;
    document.dispatchEvent(new CustomEvent('mode-change', { detail: { mode } }));
  };
  document.documentElement.dataset.mode = 'livret';
  sw.addEventListener('change', () => poser(sw.checked));
  $('#modeLbLivret').addEventListener('click', () => poser(false));
  $('#modeLbWeb').addEventListener('click', () => poser(true));
}

/* ---------- Mode Web (commutateur « Livret / Web » du header) ----------
   Même contenu et mêmes champs que le livret (aucune page dupliquée) : seule la présentation change (css/web.css, écran uniquement). Le PDF reste le livret A4.
   - 1re de couverture, sommaire, 3e et 4e de couverture : réservés au PDF, absents du mode Web.
   - Les rubriques de WEB_FUSION sont fusionnées : leurs pages s'affichent ensemble, comme une seule page Web (PAA, contrat pédagogique, synthèse et validation).
   - Pas de pagination (compteur, pastilles, zoom masqués) ; les flèches du header et du clavier passent d'une page Web à l'autre. Le menu de gauche ne change pas. */
const WEB_FUSION = ['paa', 'contrat', 'synthese'];
const modeWeb = () => document.documentElement.dataset.mode === 'web';
const pageWebOk = (id) => { const n = navKey(id); return n !== 'avant' && n !== 'apres'; };
function webGroupe(id) { const n = navKey(id); return WEB_FUSION.includes(n) ? Livret.all.filter((k) => navKey(k) === n) : [id]; }
function webUnites() { return Livret.all.filter((id) => pageWebOk(id) && webGroupe(id)[0] === id); } // une entrée par page Web (1re page du groupe)
function appliquerWeb(id) {
  const g = webGroupe(id);
  Livret.all.forEach((k) => {
    const p = Livret.pages[k];
    const dans = g.includes(k);
    p.classList.toggle('web-on', dans);
    p.classList.toggle('web-first', dans && k === g[0]);
    p.classList.toggle('web-last', dans && k === g[g.length - 1]);
    if (dans) { p.removeAttribute('inert'); p.removeAttribute('aria-hidden'); } // le carrousel rend inertes les pages voisines : toutes les pages du groupe restent saisissables
  });
  const u = webUnites();
  const i = u.indexOf(g[0]);
  $('#btnPrev').disabled = i <= 0;
  $('#btnNext').disabled = i >= u.length - 1;
  majPositionWeb(u, i);
  majSommaireWeb(id);
}
/* Mode Web : texte entre les flèches du header (« 5 / 11 · Mise en situation professionnelle » : numéro de rubrique, total du profil, libellé du menu)
   et destination des flèches (infobulle + nom accessible). Les unités Web correspondent une à une aux rubriques du menu. */
function rubriqueWeb(id) {
  const it = Livret.items.find((x) => x.id === navKey(id));
  return it ? { n: Livret.num[it.id], titre: titreMenu(it) } : null;
}
function majPositionWeb(u, i) {
  const cur = rubriqueWeb(u[i]);
  const pos = $('#webPos');
  if (pos) {
    $('.wp-n', pos).textContent = cur ? cur.n + ' / ' + Livret.items.length : '';
    $('.wp-l', pos).textContent = cur ? cur.titre : '';
  }
  [['#btnPrev', u[i - 1], 'Rubrique précédente'], ['#btnNext', u[i + 1], 'Rubrique suivante']].forEach(([sel, cible, defaut]) => {
    const r = cible ? rubriqueWeb(cible) : null;
    const txt = r ? defaut + ' : ' + r.n + '. ' + r.titre : defaut;
    $(sel).title = txt;
    $(sel).setAttribute('aria-label', txt);
  });
}
function razPositionWeb() { // retour au mode Livret : infobulles et noms accessibles d'origine
  $('#btnPrev').removeAttribute('title'); $('#btnPrev').setAttribute('aria-label', 'Page précédente');
  $('#btnNext').removeAttribute('title'); $('#btnNext').setAttribute('aria-label', 'Page suivante');
}
/* ---------- Mode Web : sommaire flottant (PAA, Synthèse et validation) ----------
   Ces deux rubriques réunissent plusieurs pages dans une seule page Web (WEB_FUSION) : la languette « Rubrique · 1/6 » du bord droit le fait savoir.
   Un clic ouvre la liste des parties (titre, état : à faire / en cours / complète, barre de progression) ; un clic sur une partie y défile.
   État d'une partie = champs renseignés de la page (même règle que champsRenseignes, une page à la fois) ; une partie sans champ (tableau de bord) n'a pas d'état.
   Lecture seule : rien n'est écrit dans les saisies. Clavier : Entrée ou Espace sur la languette, Échap ferme et rend le focus à la languette, flèches haut et bas entre les parties.
   Éléments #sommaireWeb (livret.html), styles .sw-* (css/style.css), classe .chrome : jamais imprimés. */
const SOMMAIRE_WEB = {
  paa: { titre: 'PAA', parties: [['paa7', 'Bilan des compétences'], ['paa8', 'Rapport d’analyse de l’activité'], ['paa9', 'Vos remarques'], ['paa10', 'Entretiens'], ['paa12', 'Synthèse des entretiens'], ['paa14', 'Synthèse du mentor et validation']] },
  synthese: { titre: 'Synthèse et validation', parties: [['synthese-bilan', 'Synthèse de la formation'], ['synthese', 'Validation de la formation']] }
};
const swEtat = { nav: '', parties: [], actif: '', raf: 0, tempo: 0 };
const swOuvert = () => !$('#swPanel').hidden;
function champsPage(pg) { // champs renseignés d'une seule page : { fait, total } (un groupe de boutons radio = 1 champ)
  const groupes = new Map();
  let n = 0;
  $$(CHAMPS, pg).forEach((e) => {
    if (e.matches('.lv, [readonly]')) return;
    const cl = e.type === 'radio' ? 'r:' + e.name : 'e:' + (n++);
    const rempli = e.type === 'radio' || e.type === 'checkbox' ? e.checked : String(readEl(e) || '').trim() !== '';
    groupes.set(cl, (groupes.get(cl) || false) || rempli);
  });
  return { fait: Array.from(groupes.values()).filter(Boolean).length, total: groupes.size };
}
function swFermer(rendreFocus) {
  const tab = $('#swTab');
  $('#swPanel').hidden = true;
  tab.setAttribute('aria-expanded', 'false');
  if (rendreFocus) tab.focus();
}
function swOuvrir() {
  $('#swPanel').hidden = false;
  $('#swTab').setAttribute('aria-expanded', 'true');
  swMajEtats();
  const cur = $('#swListe .sw-it[aria-current="location"]') || $('#swListe .sw-it');
  if (cur) cur.focus();
}
function swMasquer() {
  swEtat.nav = '';
  swEtat.parties = [];
  swFermer(false);
  $('#sommaireWeb').hidden = true;
}
function swMajEtats() { // états de chaque partie, compteur et barre
  const lib = { ok: 'complète', part: 'en cours', todo: 'à faire', lect: 'à consulter' };
  let fillable = 0, completes = 0;
  swEtat.parties.forEach(([id]) => {
    const { fait, total } = champsPage(Livret.pages[id]);
    const zones = $$('[data-val^="save-"]', Livret.pages[id]).map((z) => z.dataset.val); // PAA : toutes les zones « Enregistrer » de la partie enregistrées = partie complète, même avec des champs vides
    const enregistree = zones.length > 0 && zones.every((z) => Livret.locks[z]);
    const e = enregistree ? 'ok' : (total === 0 ? 'lect' : (fait >= total ? 'ok' : (fait > 0 ? 'part' : 'todo')));
    if (total > 0 || e === 'ok') { fillable++; if (e === 'ok') completes++; }
    const b = $('#swListe .sw-it[data-sw="' + id + '"]');
    if (!b) return;
    const em = $('em', b);
    em.className = e;
    em.innerHTML = e === 'ok' ? ICON_CHECK : '';
    $('.sr-only', b).textContent = ', ' + lib[e];
  });
  $('#swSous').textContent = fillable ? completes + (completes > 1 ? ' parties complètes' : ' partie complète') + ' sur ' + fillable : 'Lecture seule';
  $('#swBarre').style.width = (fillable ? Math.round(completes / fillable * 100) : 0) + '%';
}
function swSuivi() { // partie affichée : dernière dont le haut est dans les 40 % supérieurs de l'écran
  swEtat.raf = 0;
  if (!swEtat.parties.length) return;
  const bas = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  let k = 0;
  const seuil = Math.max(90, window.innerHeight * 0.4); // partie affichée = celle qui occupe le haut de l'écran (40 % de la hauteur)
  swEtat.parties.forEach(([id], i) => { if (Livret.pages[id].getBoundingClientRect().top <= seuil) k = i; });
  if (bas && window.scrollY > 0) k = swEtat.parties.length - 1;
  const id = swEtat.parties[k][0];
  const n = swEtat.parties.length;
  $('#swPos').textContent = (k + 1) + '/' + n;
  $('#swTab').setAttribute('aria-label', 'Parties de la rubrique : ' + (k + 1) + ' sur ' + n + '. Ouvrir ou fermer la liste');
  if (id === swEtat.actif) return;
  swEtat.actif = id;
  $$('#swListe .sw-it').forEach((b) => { if (b.dataset.sw === id) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current'); });
}
function majSommaireWeb(id) { // appelé à chaque changement de page en mode Web
  const nav = navKey(id);
  const cfg = SOMMAIRE_WEB[nav];
  const parties = cfg ? cfg.parties.filter(([p]) => Livret.pages[p] && navKey(p) === nav) : [];
  if (!modeWeb() || parties.length < 2) { swMasquer(); return; }
  if (swEtat.nav !== nav) {
    swFermer(false);
    swEtat.nav = nav;
    swEtat.parties = parties;
    swEtat.actif = '';
    $('#swTitre').textContent = cfg.titre + ' : ' + parties.length + ' parties';
    $('#swListe').innerHTML = parties.map(([p, t], i) => '<li><button type="button" class="sw-it" data-sw="' + p + '"><b aria-hidden="true">' + (i + 1) + '</b><span>' + t + '<span class="sr-only"></span></span><em aria-hidden="true"></em></button></li>').join('');
  }
  $('#sommaireWeb').hidden = false;
  swMajEtats();
  swSuivi();
}
function swAller(id) {
  const p = Livret.pages[id];
  swFermer(false);
  const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: Math.max(0, p.getBoundingClientRect().top + window.scrollY - 64), behavior: reduit ? 'auto' : 'smooth' });
  p.setAttribute('tabindex', '-1'); // le focus suit la partie atteinte (lecteurs d'écran, clavier) ; tabindex retiré dès qu'il la quitte
  p.focus({ preventScroll: true });
  p.addEventListener('blur', () => p.removeAttribute('tabindex'), { once: true });
}
function bindSommaireWeb() {
  const sw = $('#sommaireWeb');
  if (!sw) return;
  $('#swTab').addEventListener('click', () => { if (swOuvert()) swFermer(false); else swOuvrir(); });
  $('#swX').addEventListener('click', () => swFermer(true));
  $('#swListe').addEventListener('click', (e) => { const b = e.target.closest('.sw-it'); if (b) swAller(b.dataset.sw); });
  sw.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && swOuvert()) { swFermer(true); return; }
    if (!swOuvert() || !e.target.closest('.sw-it')) return;
    const l = $$('#swListe .sw-it');
    const i = l.indexOf(e.target.closest('.sw-it'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      l[e.key === 'Home' ? 0 : e.key === 'End' ? l.length - 1 : Math.min(l.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation(); // pas de changement de rubrique depuis le panneau
  });
  document.addEventListener('pointerdown', (e) => { if (swOuvert() && !sw.contains(e.target)) swFermer(false); }); // clic ou toucher ailleurs
  window.addEventListener('scroll', () => { if (!swEtat.raf && swEtat.parties.length) swEtat.raf = requestAnimationFrame(swSuivi); }, { passive: true });
  window.addEventListener('resize', () => { if (swEtat.parties.length) swSuivi(); });
  const maj = () => { if (swOuvert()) { clearTimeout(swEtat.tempo); swEtat.tempo = setTimeout(swMajEtats, 250); } }; // états rafraîchis pendant la saisie
  stage.addEventListener('input', maj);
  stage.addEventListener('change', maj);
}
/* Largeur de la page Web : jusqu'à 1120 px, mise en page jamais plus étroite qu'une page A4 (zoom en dessous, comme le livret sur petit écran) */
function fitWeb() {
  const cote = isMobile() ? 0 : sidebar.offsetWidth;
  const dispo = Math.max(300, window.innerWidth - cote - 32);
  const largeur = Math.min(1120, dispo);
  const mise = Math.max(A4_W, largeur / 1.1); // zoom 1,1 au plus : texte courant ~14 px, comme les rubriques du menu (0,88 rem)
  const racine = document.documentElement.style;
  racine.setProperty('--web-lw', mise.toFixed(1) + 'px');
  racine.setProperty('--web-z', (largeur / mise).toFixed(4));
}
function appliquerMode() {
  if (!Livret.courant) return;
  if (modeWeb()) {
    stage.classList.remove('zoom-scroll');
    stage.style.zoom = '';
    fitWeb();
  } else {
    Livret.all.forEach((k) => Livret.pages[k].classList.remove('web-on', 'web-first', 'web-last'));
    razPositionWeb();
    swMasquer();
    fit();
  }
  go(Livret.courant);
}

/* ---------- Navigation ---------- */
/* Clé de rubrique d'une page : data-nav pour les pages de saisie ;
   'avant' (couvertures et sommaire) ou 'apres' (pages libres, 3e et 4e de couverture) pour les autres */
function navKey(id) {
  const nav = Livret.pages[id].dataset.nav;
  if (nav) return nav;
  return Livret.all.indexOf(id) < Livret.all.indexOf(Livret.order[0]) ? 'avant' : 'apres';
}

/* opt.fin       : navigation pilotée par allerA() (n'interrompt pas l'animation qu'elle vient de lancer)
   opt.keepScroll : ne remonte pas la page (déjà remontée en douceur par allerA) */
function go(id, opt = {}) {
  if (!Livret.all.includes(id)) id = Livret.order[0];
  if (!id) return;
  if (modeWeb() && !pageWebOk(id)) id = webUnites()[0]; // mode Web : pas de couvertures ni de sommaire
  if (!opt.fin) annulerNav(); // navigation directe (flèches, boutons) : interrompt un défilement animé en cours
  Livret.all.forEach((k) => Livret.pages[k].classList.toggle('on', k === id));

  const page = Livret.pages[id];
  const nav = navKey(id);
  $$('[data-nav-item]').forEach((b) => b.classList.toggle('act', b.dataset.navItem === nav));
  $$('.mg').forEach((g) => g.classList.toggle('act', g.dataset.group === nav));
  const actif = $('[data-nav-item].act'); // le menu défile pour garder la rubrique active visible (flèches < > du haut, clavier, pastilles) ; scroll-padding-bottom du .sidebar réserve la place du pied
  if (actif) actif.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

  const i = Livret.all.indexOf(id);
  $('#pageCount').textContent = 'Page ' + pdfPageOf(id) + ' / ' + stage.children.length;
  $('#btnPrev').disabled = i === 0;
  $('#btnNext').disabled = i === Livret.all.length - 1;
  updateSquares(i);
  Livret.courant = id;
  if (typeof Carousel !== 'undefined') Carousel.update(Livret.all, Livret.pages, id); // carrousel : pages voisines floutées
  if (modeWeb()) appliquerWeb(id);

  try { history.replaceState(null, '', '#' + id); } catch (e) { /* file:// restreint */ }
  if (!opt.keepScroll) window.scrollTo(0, 0);
  closeSidebar();
  checkOverflow(page);
  if (id === 'synthese' || id === 'synthese-bilan') renderSynthese();
}

/* ---------- Navigation animée (menu, carrés du footer) ----------
   Un clic vers une page éloignée fait défiler les pages intermédiaires dans le carrousel : animation continue
   pilotée par le temps (requestAnimationFrame, accélération puis freinage), donc fluide même si des images sont perdues.
   L'état (menu, compteur, carrés, adresse #) bascule aussitôt sur la page cible ; pendant le défilement,
   .stage.car-run coupe les transitions CSS et la disposition est calculée par page (styles en ligne, retirés à la fin).
   Sans carrousel, en zoom défilant ou avec prefers-reduced-motion : go() direct. Une seule page d'écart : transition standard. */
const NAV_ANIM = { base: 500, parPage: 45, max: 1400 }; // durée = base + parPage x distance, plafonnée (ms)

/* Disposition du carrousel selon l'écart à la page centrale : [écart, translateX %, échelle, opacité, flou px].
   Doit rester cohérent avec la section 3b du CSS (data-car -2 à +2). */
const CAR_POS = [
  [-2, -58, 0.84, 0, 4], [-1, -34, 0.92, 0.85, 3], [0, 0, 1, 1, 0], [1, 34, 0.92, 0.85, 3], [2, 58, 0.84, 0, 4]
];
let animNav = null; // { raf } pendant un défilement animé

/* Interpolation linéaire entre les deux dispositions entières encadrant l'écart o */
function dispoCarrousel(o) {
  const c = Math.max(-2, Math.min(2, o));
  const i = Math.min(3, Math.floor(c) + 2);
  const a = CAR_POS[i];
  const b = CAR_POS[i + 1];
  const t = c - a[0];
  return [1, 2, 3, 4].map((k) => a[k] + (b[k] - a[k]) * t);
}

function poserCar(page, valeur) {
  if (valeur === null) { if (page.hasAttribute('data-car')) page.removeAttribute('data-car'); return; }
  if (page.getAttribute('data-car') !== valeur) page.setAttribute('data-car', valeur);
}

/* Dessine une image : pos = position (fractionnaire) de la page centrale dans Livret.all, cible = page d'arrivée */
function dessinerNav(pos, cible) {
  Livret.all.forEach((id, n) => {
    const page = Livret.pages[id];
    const s = page.style;
    const o = n - pos;
    if (Math.abs(o) > 2) {
      s.transform = s.filter = s.zIndex = s.willChange = '';
      s.removeProperty('--shade');
      if (id === cible) { // la page « on » doit rester dans la grille du carrousel, invisible
        poserCar(page, o < 0 ? '-2' : '2');
        s.opacity = '0';
        s.visibility = 'hidden';
      } else {
        poserCar(page, null);
        s.opacity = s.visibility = '';
      }
      return;
    }
    const [tx, sc, op, flou] = dispoCarrousel(o);
    poserCar(page, String(Math.round(o)));
    s.transform = 'translateX(' + tx + '%) scale(' + sc + ')';
    s.opacity = String(op);
    s.filter = flou > 0.05 ? 'blur(' + flou + 'px)' : 'none';
    s.visibility = op < 0.01 ? 'hidden' : 'visible';
    s.zIndex = String(Math.round(5 - Math.abs(o) * 2));
    s.willChange = 'transform, opacity, filter';
    s.setProperty('--shade', String(Math.min(1, Math.abs(o))));
  });
}

/* Fin (ou interruption) du défilement : styles en ligne retirés, le CSS reprend la main.
   En cas d'interruption, la transition CSS standard rejoint la disposition de repos depuis la position atteinte. */
function annulerNav() {
  if (!animNav) return;
  cancelAnimationFrame(animNav.raf);
  animNav = null;
  stage.classList.remove('car-run');
  Livret.all.forEach((id) => {
    const s = Livret.pages[id].style;
    s.transform = s.opacity = s.filter = s.visibility = s.zIndex = s.willChange = '';
    s.removeProperty('--shade');
  });
  if (typeof Carousel !== 'undefined') Carousel.update(Livret.all, Livret.pages, Livret.courant);
}

/* ---------- Préférence d'animation de navigation ----------
   Par défaut, l'animation suit le réglage du système (prefers-reduced-motion ; Windows : Paramètres, Accessibilité,
   Effets visuels, Effets d'animation). Le choix explicite de l'utilisateur (menu Imprimer/Exporter ou bouton
   « Activer ici ») prime et est mémorisé sur cet appareil. */
const CLE_ANIM = 'livret.animNav';          // 'on' | 'off' : choix explicite
const CLE_ANIM_INFO = 'livret.animNavInfo'; // '1' : information déjà affichée
let prefMem = null;   // choix de la session (repli si le stockage est bloqué)
let infoVue = false;  // information déjà affichée dans la session (repli idem)

function prefLire(cle) { try { return localStorage.getItem(cle); } catch (e) { return null; } }
function prefEcrire(cle, v) { try { localStorage.setItem(cle, v); } catch (e) { /* stockage bloqué : valable pour la session */ } }
const systemeReduit = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function animActive() {
  const c = prefMem || prefLire(CLE_ANIM);
  return c === 'on' ? true : c === 'off' ? false : !systemeReduit();
}

function majAnimUI() {
  const b = $('#exportAnim');
  if (b) b.checked = animActive();
  // .anim-ok : autorise la transition du changement de rôle (fondu), même réglage que le défilement des pages
  document.documentElement.classList.toggle('anim-ok', animActive());
}

function fermerInfoAnim() {
  const note = $('#animNote');
  if (note) note.hidden = true;
}

function setAnim(on) {
  prefMem = on ? 'on' : 'off';
  prefEcrire(CLE_ANIM, prefMem);
  fermerInfoAnim();
  majAnimUI();
}

/* Information non bloquante, une seule fois : uniquement si l'animation est coupée par le système et sans choix explicite */
function infoAnim() {
  const note = $('#animNote');
  if (!note || infoVue || prefMem || prefLire(CLE_ANIM) || prefLire(CLE_ANIM_INFO) === '1' || !systemeReduit()) return;
  infoVue = true;
  prefEcrire(CLE_ANIM_INFO, '1');
  note.hidden = false;
}

function allerA(id) {
  annulerNav();
  if (modeWeb()) { go(id); return; } // mode Web : pas de défilement animé entre pages
  const de = Livret.all.indexOf(Livret.courant);
  const vers = Livret.all.indexOf(id);
  const carrousel = typeof Carousel !== 'undefined' && stage.classList.contains('car-ready') &&
    !stage.classList.contains('zoom-scroll');
  const loin = de >= 0 && vers >= 0 && Math.abs(vers - de) >= 2;
  if (carrousel && loin && !animActive()) infoAnim();
  if (!carrousel || !loin || !animActive()) { go(id); return; }

  const duree = Math.min(NAV_ANIM.max, NAV_ANIM.base + NAV_ANIM.parPage * Math.abs(vers - de));
  go(id, { fin: true, keepScroll: true });
  if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
  stage.classList.add('car-run');
  animNav = { raf: 0 };
  dessinerNav(de, id); // 1re image = disposition de départ, avant tout rendu
  const t0 = performance.now();
  const image = (t) => {
    const k = Math.max(0, Math.min(1, (t - t0) / duree));
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // easeInOutCubic
    if (k >= 1) { annulerNav(); return; }
    dessinerNav(de + (vers - de) * e, id);
    animNav.raf = requestAnimationFrame(image);
  };
  animNav.raf = requestAnimationFrame(image);
}

function step(delta) {
  if (modeWeb()) {
    const u = webUnites();
    const j = u.indexOf(webGroupe(Livret.courant)[0]) + delta;
    if (j >= 0 && j < u.length) go(u[j]);
    return;
  }
  const i = Livret.all.indexOf(Livret.courant) + delta;
  if (i >= 0 && i < Livret.all.length) go(Livret.all[i]);
}

function premierePage(nav) {
  return Livret.all.find((id) => navKey(id) === nav);
}

/* ---------- Footer de pagination (carrés) ---------- */
/* Un carré par page du PDF. Les pages repères sont la première page de chaque rubrique du menu
   (4, 5, 9, 16, 18 et 19 dans l'assemblage actuel) : déduites du manifest, elles suivent le contenu.
   Le clic est pris en charge par la délégation data-go (bind). */
function buildSquares() {
  const nav = $('#pgNav');
  if (!nav) return;
  nav.innerHTML = '';
  Livret.squares = [];
  const reperes = {};
  Livret.items.forEach((it) => { const id = premierePage(it.id); if (id) reperes[id] = libelleItem(it); });
  Livret.all.forEach((id, i) => {
    const b = document.createElement('button');
    const titre = 'Page ' + (i + 1) + (reperes[id] ? ' : ' + reperes[id] : '');
    b.type = 'button';
    b.className = 'pgsq' + (reperes[id] ? ' mark' : '');
    b.dataset.go = id;
    b.dataset.n = i + 1;
    b.title = titre;
    b.setAttribute('aria-label', titre);
    nav.appendChild(b);
    Livret.squares.push(b);
  });
}

function updateSquares(courant) {
  Livret.squares.forEach((b, k) => {
    b.classList.toggle('seen', k < courant);
    b.classList.toggle('now', k === courant);
    if (k === courant) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}

/* Pagination PDF d'un item : "Page 4" ou "Pages 5 à 8", calculée sur les pages réellement assemblées */
function pageRangeLabel(nav) {
  const nums = Livret.all.filter((id) => navKey(id) === nav).map(pdfPageOf);
  if (!nums.length) return '';
  const debut = Math.min(...nums);
  const fin = Math.max(...nums);
  return debut === fin ? 'Page ' + debut : 'Pages ' + debut + ' à ' + fin;
}

/* Libellé d'un item : « Entrée en formation : Autodiagnostique » */
const libelleItem = (it) => (it.parRole && it.parRole[ROLE]) || (it.sur && !/^FOAD\b/.test(it.titre) ? it.sur + ' : ' : '') + it.titre; // titres « FOAD - … » : déjà complets, sans préfixe « Enasis : »
const titreMenu = (it) => (it.parRole && it.parRole[ROLE]) || it.menu || it.titre; // libellé du menu de gauche et du tableau de bord (config.js, champ menu)
const titreBord = (it) => it.bord || titreMenu(it); // libellé du tableau de bord du Bilan de formation (config.js, champ bord)

const ICON_EXT = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3"/></svg>';
const ICON_LOCK = '<img class="ic-lock" src="images/lock.svg" alt="" aria-hidden="true">'; // cadenas fermé : fichier images/lock.svg (couleur du texte par CSS, .mk .ic-lock)

/* Menu : un groupe .mg par item du livret. Trois cas selon le rôle (js/config.js) :
   page(s) du livret (bouton), lien externe (jamais imprimé), accès refusé (grisé).
   La pastille .mk passe au vert seulement par un critère réel (itemFait) : aucune case à cocher à la main. */
function buildMenu() {
  const racine = $('#menu');
  racine.innerHTML = '';
  LF.ITEMS.forEach((it) => {
    const bloc = document.createElement('div');
    bloc.className = 'mg';
    bloc.dataset.group = it.id;
    const rang = document.createElement('div');
    rang.className = 'mrow';
    const acces = LF.canAccess(it.id, ROLE);
    const url = acces ? LF.urlFor(it.id, ROLE) : null;
    const pages = acces && LF.hasPages(it.id, ROLE);
    let b;
    if (pages) {
      b = document.createElement('button');
      b.type = 'button';
      b.dataset.go = (it.pageMenu && Livret.pages[it.pageMenu]) ? it.pageMenu : premierePage(it.id); // pageMenu (config.js) : page ouverte par le bouton quand ce n'est pas la première de la rubrique
      b.dataset.navItem = it.id;
      b.innerHTML = '<b class="mk"><em></em>' + ICON_CHECK + '</b><span></span>';
      b.querySelector('em').textContent = Livret.num[it.id] || '';
    } else if (url) {
      b = document.createElement('a');
      b.href = url;
      b.target = '_blank';
      b.rel = 'noopener noreferrer';
      b.innerHTML = '<b class="mk"><em>' + ICON_EXT + '</em>' + ICON_CHECK + '</b><span></span>';
      b.title = 'Ouvre le lien dans un nouvel onglet';
    } else {
      b = document.createElement('button');
      b.type = 'button';
      b.disabled = true;
      b.innerHTML = '<b class="mk"><em>' + ICON_LOCK + '</em>' + ICON_CHECK + '</b><span></span>';
      bloc.classList.add('locked');
    }
    b.classList.add('mi');
    const label = b.lastChild;
    label.textContent = titreMenu(it);
    const sous = document.createElement('small');
    sous.className = 'mp';
    if (pages) sous.textContent = (it.sur ? it.sur + ' · ' : '') + pageRangeLabel(it.id);
    else if (url) sous.textContent = (it.sur ? it.sur + ' · ' : '') + 'lien externe';
    else { sous.textContent = 'Non accessible'; b.title = 'Non accessible pour ce rôle'; } // texte court affiché ; l'info « pour ce rôle » reste en infobulle (title, lue aussi par les lecteurs d'écran)
    if (pages && LF.lectureSeule(it.id, ROLE)) { // le cadenas reste au menu, mais la page s'ouvre
      bloc.classList.add('lecture');
      b.querySelector('em').innerHTML = ICON_LOCK;
      sous.textContent = 'Lecture seule · ' + pageRangeLabel(it.id);
      b.title = 'Lecture seule : rubrique complétée par le responsable pédagogique';
    }
    label.appendChild(sous);
    rang.appendChild(b);
    bloc.appendChild(rang);
    if (pages || url) bloc.dataset.accessible = '1';
    racine.appendChild(bloc);
  });
}

/* ---------- Assemblage des pages ---------- */
function makeHeader(logoSeul) {
  const d = document.createElement('div');
  d.className = 'hd';
  d.innerHTML =
    '<div class="hd-logo"><img data-logo src="images/logo-ensosp.jpg" alt="Ensosp"><span class="logo-fb">ENSOSP</span></div>' +
    (logoSeul ? '' : '<div class="hd-id"><small>Formation Officier de Garde</small>' +
    '<span class="hd-name"><span data-sync="grade"></span> <span data-sync="prenom"></span> <b data-sync="nom"></b></span></div>');
  return d;
}

function makeFooter() {
  const f = document.createElement('footer');
  f.className = 'pf';
  f.innerHTML = '<span data-address></span><span class="pn"></span>';
  return f;
}

function makeFiller(n) {
  const t = document.createElement('template');
  t.innerHTML =
    '<section class="page print-only" id="fill' + n + '" data-kind="filler">' +
    '<div class="ph"><div class="num"></div><div class="tt"><h2>Notes</h2></div></div>' +
    '<div class="pbody"><div class="blank"></div></div></section>';
  return t.content.firstElementChild;
}

function decorate(page) {
  if (LF.lectureSeule(page.dataset.nav, ROLE)) page.classList.add('lecture-seule');
  const kind = page.dataset.kind;
  const rubrique = Livret.num[page.dataset.nav];
  if (rubrique) $$('[data-num]', page).forEach((e) => { e.textContent = rubrique; });
  if (rubrique) $$('.fp-title', page).forEach((e) => { e.dataset.webNum = rubrique; }); // fiche d'identité : numéro de rubrique affiché avant le titre en mode Web seulement (css/web.css)
  if (KINDS_HEADER.includes(kind)) page.prepend(makeHeader(false));
  else if (IDS_HEADER_LOGO.includes(page.id)) page.prepend(makeHeader(true));
  if (KINDS_FOOTER.includes(kind) || IDS_FOOTER.includes(page.id)) page.append(makeFooter());
  if (kind === 'page' || $('.fp', page)) { // pages de saisie, et page 2 (fiche) : avertissement de débordement
    const w = document.createElement('div');
    w.className = 'page-warn chrome';
    w.textContent = 'Contenu dépassant la page : le surplus sera coupé au PDF';
    page.append(w);
  }
}

function assemble(content) {
  const { manifest, files } = content;
  Livret.manifest = manifest;
  Livret.contenu = files; // HTML brut des pages (y compris celles absentes du livret de ce rôle) : sert au calcul d'avancement de la Manière de servir hors profil RP
  stage.innerHTML = '';

  // Items ayant des pages pour ce rôle, numérotés dans l'ordre du menu (config.js)
  Livret.items = LF.ITEMS.filter((it) => LF.hasPages(it.id, ROLE));
  Livret.items.forEach((it, n) => { Livret.num[it.id] = String(n + 1); });

  manifest.pages.forEach((p) => {
    if ((p.item && !LF.hasPages(p.item, ROLE)) || (p.roles && !p.roles.includes(ROLE))) { // page réservée à d'autres rôles : absente de ce livret ; ses saisies sont pourtant conservées à l'enregistrement (prefixesAbsents)
      const brut = files[p.file];
      const m = typeof brut === 'string' && brut.match(/<section\b[^>]*>/);
      if (m) {
        const kp = m[0].match(/\sdata-kp="([^"]+)"/), id = m[0].match(/\sid="([^"]+)"/);
        if (kp || id) prefixesAbsents.add((kp || id)[1]);
      }
      return;
    }
    const html = files[p.file];
    if (typeof html !== 'string') throw new Error('Page absente du contenu : ' + p.file);
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    const page = t.content.firstElementChild;
    if (!page || !page.matches('section.page') || !page.id || !page.dataset.kind) {
      throw new Error(p.file + ' : <section class="page" id data-kind> attendu');
    }
    if (Livret.pages[page.id]) throw new Error('id de page dupliqué : ' + page.id);
    decorate(page);
    Livret.pages[page.id] = page;
    stage.appendChild(page);
    if (page.dataset.kind === 'page') Livret.order.push(page.id);
  });

  // Pagination PDF : ajout automatique de pages libres désactivé (choix du 05/11/2026 : pas de page « Notes »).
  // Pour le rétablir (multiple de 4, pages libres avant la 3e de couverture) : const manque = (4 - stage.children.length % 4) % 4;
  const back3 = stage.querySelector('[data-kind="back3"]'); // null si absente : insertBefore(x, null) ajoute en fin
  const manque = 0;
  for (let n = 1; n <= manque; n++) {
    const libre = makeFiller(n);
    libre.append(makeFooter()); // adresse + pagination (renseignées plus bas : data-address, numberPages)
    Livret.pages[libre.id] = libre;
    stage.insertBefore(libre, back3);
  }
  Livret.all = Array.from(stage.children).map((p) => p.id); // ordre définitif, requis par navKey() et buildToc()
  Object.values(Livret.pages).forEach(adapterAuRole);

  $$('[data-address]').forEach((e) => { e.textContent = 'Ensosp - ' + manifest.address; }); // pied de page : « Ensosp - 1070 Rue ... »
  bindLiensExternes();
  $$('.lv').forEach((b) => setLv(b, ''));
  labelFields();
  numberPages();
  buildToc();
}

/* Textes propres au profil, posés sur une page (page du livret, ou copie lue par l'assistant) */
function adapterAuRole(page) {
  if (ROLE !== 'stagiaire') $$('.badge-txt', page).forEach((p) => { p.textContent = '«\u00a0Badge\u00a0» de fin de parcours transmis par l’Officier-élève.'; });
  if (page.id === 'synthese-bilan' && !Livret.pages.synthese) $$('.ph-part', page).forEach((e) => e.remove()); // profil sans la page Validation : plus de « 1/2 »
}

/* Boutons de sortie vers un site externe (a[data-ext-link] = id d'item de config.js) :
   l'URL est lue dans config.js, jamais écrite en dur dans les pages ; sans URL pour ce rôle, le bouton est masqué */
function bindLiensExternes() {
  $$('a[data-ext-link]').forEach((a) => {
    const url = LF.urlFor(a.dataset.extLink, ROLE);
    if (url) a.href = url; else a.hidden = true;
  });
  // [data-ext-for] = élément d'une page de lien externe (note, capture) à masquer quand le rôle n'a pas de lien pour cet item
  $$('[data-ext-for]').forEach((e) => { if (!LF.urlFor(e.dataset.extFor, ROLE)) e.hidden = true; });
}

function numberPages() {
  Array.from(stage.children).forEach((pg, i) => {
    $$('[data-pg]', pg).forEach((e) => { e.textContent = i + 1; }); // n° de page PDF du rôle affiché dans le titre de page (pages FOAD : « Enasis · page 5 »)
    const pn = $('.pn', pg);
    if (pn && (KINDS_NUMBERED.includes(pg.dataset.kind) || IDS_NUMBERED.includes(pg.id))) {
      pn.textContent = i + 1;
      // Livre imprimé : la 1re de couverture est un recto (page de droite) ; rang pair = page de gauche (numéro à gauche), impair = page de droite (numéro à droite).
      // Le rang est celui de la page dans le livret du rôle (stagiaire, RP ou FORACC), donc la parité suit le nombre de pages du rôle.
      pg.dataset.cote = (i + 1) % 2 === 0 ? 'gauche' : 'droite';
    }
  });
}

function pageNumberOf(nav) {
  const id = premierePage(nav);
  return id ? pdfPageOf(id) : '';
}

/* Numéro de page tel qu'il apparaît au PDF (position dans le stage, couvertures et sommaire comptés) */
function pdfPageOf(id) {
  return Array.from(stage.children).indexOf(Livret.pages[id]) + 1;
}

function buildToc() {
  const ol = $('[data-toc]');
  if (!ol) return;
  ol.innerHTML = '';
  Livret.items.forEach((it) => {
    const li = document.createElement('li');
    li.className = 'l1';
    li.innerHTML = '<b></b><span></span><i></i><em></em>';
    li.children[0].textContent = Livret.num[it.id];
    li.children[1].textContent = libelleItem(it);
    li.children[3].textContent = pageNumberOf(it.id);
    ol.appendChild(li);
  });
}

/* Accessibilité : nom accessible des champs éditables */
function labelFields() {
  $$('.f > .v[contenteditable="true"]').forEach((v) => {
    const s = v.previousElementSibling;
    v.setAttribute('role', 'textbox');
    if (s) v.setAttribute('aria-label', s.textContent);
    if (v.classList.contains('area')) v.setAttribute('aria-multiline', 'true');
  });
  $$('td[contenteditable="true"]').forEach((td) => {
    const tb = td.closest('table');
    const th = tb.tHead && tb.tHead.rows[0] && tb.tHead.rows[0].cells[td.cellIndex];
    const rh = td.parentElement.querySelector('th');
    td.setAttribute('role', 'textbox');
    td.setAttribute('aria-label', [rh && rh.textContent, th && th.textContent].filter(Boolean).join(' : ') || 'Champ');
  });
  /* Champs dont l'aria-label est écrit dans le contenu : sans rôle, il est ignoré par les lecteurs d'écran */
  $$('[contenteditable="true"][aria-label]:not([role])').forEach((v) => {
    v.setAttribute('role', 'textbox');
    if (v.classList.contains('area') || v.classList.contains('ct-cm')) v.setAttribute('aria-multiline', 'true');
  });
  $$('[data-age]').forEach((v) => {
    if (!v.getAttribute('role')) { v.setAttribute('role', 'textbox'); v.setAttribute('aria-readonly', 'true'); }
  });
}

/* ---------- Identité : stagiaire de la session (portail) vers l'en-tête de toutes les pages et la barre latérale ---------- */
function syncIdentity() {
  if (!AGENT) return;
  const valeurs = { grade: AGENT.grade, prenom: AGENT.prenom, nom: AGENT.nom };
  Object.keys(valeurs).forEach((k) => $$('[data-sync="' + k + '"]').forEach((t) => { t.textContent = valeurs[k]; }));
}

/* Barre du haut et barre latérale : rôle, responsable pédagogique */
function initEntete() {
  const role = LF.findRole(ROLE);
  const lbl = $('#roleLabel');
  const btnRole = $('#roleBtn');
  if (role && lbl && btnRole) {
    const court = role.court || role.label;
    lbl.textContent = court;
    // Nom accessible : contient le texte visible, avec le libellé complet quand il diffère (RP)
    btnRole.setAttribute('aria-label', 'Rôle actuel : ' + court + (court !== role.label ? ' (' + role.label + ')' : '') + '. Choisir un autre rôle');
  }
  rpReferentEnregistrer();
  initPhotoRp();
  initMailRp();
  const crayon = $('#sbRpEdit');
  if (crayon) { crayon.hidden = ROLE !== 'rp'; crayon.addEventListener('click', ouvrirModaleRp); } // modification réservée au rôle RP
  initPhotoStagiaire();
}

/* Photo du stagiaire (menu de gauche et fiche de la page 2) : photo importée (JSON du stagiaire) si elle existe, sinon
   photos/<id du stagiaire>.jpg si le fichier existe, sinon l'image générique déjà présente dans le HTML (images/identite.jpg) */
function poserPhoto() {
  $$('img[data-photo-stagiaire]').forEach((img) => {
    if (!img.dataset.generique) img.dataset.generique = img.getAttribute('src');
    let cible = img.dataset.generique;
    if (Livret.photo) {
      img.onerror = null;
      cible = Livret.photo;
    } else if (AGENT) {
      cible = 'photos/' + encodeURIComponent(AGENT.id) + '.jpg';
      img.onerror = () => { img.onerror = null; img.src = img.dataset.generique; };
    }
    if (img.getAttribute('src') !== cible) img.src = cible;
  });
  majInvitePhoto();
}
/* Mode Web : la photo n'y est pas affichée ; tant qu'aucune photo n'a été importée (celles du dossier photos/ ne comptent pas), la fiche de l'officier-élève l'invite à le faire en mode Livret.
   Masquée pour les autres profils et une fois la fiche validée (import verrouillé). Affichée en mode Web seulement (css/web.css), jamais imprimée (.chrome). */
function majInvitePhoto() {
  $$('[data-photo-invite]').forEach((e) => { e.hidden = ROLE !== 'stagiaire' || !!Livret.photo || !!Livret.locks['n0-app']; });
}
function initPhotoStagiaire() { poserPhoto(); }

/* Import de la photo d'identité : image redimensionnée et recadrée au format de la fiche (36 x 44 mm), JPEG, gardée dans le JSON du stagiaire */
const PHOTO_L = 300;
const PHOTO_H = 367;
const PHOTO_SOURCE_MAX = 15 * 1024 * 1024; // octets du fichier choisi
function importerPhoto(fichier) {
  if (!fichier) return;
  if (!/^image\//.test(fichier.type)) { showAlert('Le fichier choisi n’est pas une image.'); return; }
  if (fichier.size > PHOTO_SOURCE_MAX) { showAlert('L’image est trop lourde (15 Mo au maximum).'); return; }
  const url = URL.createObjectURL(fichier);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    if (!img.naturalWidth || !img.naturalHeight) { showAlert('Image illisible.'); return; }
    const c = document.createElement('canvas');
    c.width = PHOTO_L;
    c.height = PHOTO_H;
    const ctx = c.getContext('2d');
    const r = Math.max(PHOTO_L / img.naturalWidth, PHOTO_H / img.naturalHeight); // recadrage « cover »
    const w = img.naturalWidth * r;
    const h = img.naturalHeight * r;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, PHOTO_L, PHOTO_H);
    ctx.drawImage(img, (PHOTO_L - w) / 2, (PHOTO_H - h) / 2, w, h);
    Livret.photo = c.toDataURL('image/jpeg', 0.85);
    poserPhoto();
    scheduleSave();
  };
  img.onerror = () => { URL.revokeObjectURL(url); showAlert('Image illisible : choisissez un fichier JPEG, PNG ou WebP.'); };
  img.src = url;
}
/* ---------- Badges de fin de formation (pages FOAD ENASIS 5 et 6) ----------
   Le stagiaire dépose l'image de son badge (zone .badge-row[data-badge-zone] = id d'item de config.js). L'image est redimensionnée (600 px max., puis 420 et 300 si elle reste trop lourde),
   gardée en data URL dans le JSON du stagiaire (clé badges, comme la photo d'identité : elle suit la sauvegarde, l'import, « Tout effacer ») et imprimée dans le PDF.
   Dépose : rôle stagiaire seulement (comme la pièce MSP), une seule fois : le badge déposé est verrouillé. Déverrouillage (suppression du badge, nouvelle dépose possible) : rôle RP seulement ; les autres rôles voient le badge déposé. */
const BADGE_SOURCE_MAX = 15 * 1024 * 1024; // octets du fichier choisi
const BADGE_COTES = [600, 420, 300];       // côté maximal essayé, en pixels
const BADGE_MAX = 480000;                  // longueur maximale de la data URL enregistrée (caractères)
const badgeValide = (v) => typeof v === 'string' && v.length < 500000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

function poserBadges() {
  $$('.badge-row[data-badge-zone]').forEach((z) => {
    const url = Livret.badges[z.dataset.badgeZone] || '';
    const img = $('.badge-img', z);
    if (url) { if (img.getAttribute('src') !== url) img.src = url; } else img.removeAttribute('src');
    z.classList.toggle('has-badge', !!url);
    z.classList.toggle('can-edit', ROLE === 'stagiaire');
    z.classList.toggle('can-unlock', ROLE === 'rp');
  });
}

function importerBadge(id, fichier) {
  if (!fichier || ROLE !== 'stagiaire' || Livret.badges[id] || !$('.badge-row[data-badge-zone="' + id + '"]')) return; // badge déjà déposé : verrouillé, seul le RP peut le déverrouiller (supprimerBadge)
  if (!/^image\//.test(fichier.type)) { showAlert('Le fichier choisi n’est pas une image.'); return; }
  if (fichier.size > BADGE_SOURCE_MAX) { showAlert('L’image est trop lourde (15 Mo au maximum).'); return; }
  const zone = $('.badge-row[data-badge-zone="' + id + '"] [data-badge-drop]');
  if (zone && zone.classList.contains('is-loading')) return; // un dépôt est déjà en cours
  // cercle de progression (js/depot.js) : lecture du fichier, puis réduction de l'image
  (window.Depot && zone ? window.Depot.lire(zone, fichier) : Promise.resolve()).then(() => traiterBadge(id, fichier, zone)).catch(() => showAlert('Image illisible.'));
}

function traiterBadge(id, fichier, zone) {
  const fin = () => { if (window.Depot) window.Depot.fin(zone); };
  const url = URL.createObjectURL(fichier);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    fin();
    if (!img.naturalWidth || !img.naturalHeight) { showAlert('Image illisible.'); return; }
    const png = /^image\/(png|webp|gif)$/.test(fichier.type); // PNG conservé (fond transparent du badge) tant que la taille le permet
    let resultat = '';
    for (const cote of BADGE_COTES) {
      const r = Math.min(1, cote / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * r));
      c.height = Math.max(1, Math.round(img.naturalHeight * r));
      const ctx = c.getContext('2d');
      if (png) {
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const d = c.toDataURL('image/png');
        if (d.length < BADGE_MAX) { resultat = d; break; }
        ctx.clearRect(0, 0, c.width, c.height);
      }
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', 0.85);
      if (d.length < BADGE_MAX) { resultat = d; break; }
    }
    if (!badgeValide(resultat)) { showAlert('Impossible d’enregistrer cette image : elle reste trop lourde après réduction.'); return; }
    Livret.badges[id] = resultat;
    if (!Livret.stamps['badge-' + id]) Livret.stamps['badge-' + id] = new Date().toISOString(); // 1er dépôt : « Formation achevée le ... » ; « Remplacer » garde la date
    poserBadges();
    majProgression();
    majLiensExternes();
    scheduleSave();
  };
  img.onerror = () => { URL.revokeObjectURL(url); fin(); showAlert('Image illisible : choisissez un fichier JPEG, PNG ou WebP.'); };
  img.src = url;
}

/* Déverrouillage (rôle RP seulement) : supprime le badge et sa date « Formation achevée », le stagiaire peut alors déposer de nouveau son badge */
async function supprimerBadge(id) {
  if (ROLE !== 'rp' || !Livret.badges[id]) return;
  if (!await confirmer('Déverrouiller le badge', 'Le badge déposé sera supprimé pour permettre à l’officier-élève de déposer de nouveau son badge. Continuer ?', 'Déverrouiller')) return;
  delete Livret.badges[id];
  delete Livret.stamps['badge-' + id];
  poserBadges();
  majProgression();
  majLiensExternes();
  scheduleSave();
}

function bindBadges() {
  stage.addEventListener('change', (e) => {
    const t = e.target;
    if (!t.matches || !t.matches('[data-badge-in]')) return;
    importerBadge(t.dataset.badgeIn, t.files && t.files[0]);
    t.value = '';
  });
  stage.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-badge-unlock]');
    if (b) supprimerBadge(b.dataset.badgeUnlock);
  });
  // Glisser-déposer sur la zone de dépose (rôle stagiaire : la zone n'est affichée que pour lui)
  stage.addEventListener('dragover', (e) => {
    const z = e.target.closest && e.target.closest('[data-badge-drop]');
    if (!z) return;
    e.preventDefault();
    z.classList.add('is-over');
  });
  stage.addEventListener('dragleave', (e) => {
    const z = e.target.closest && e.target.closest('[data-badge-drop]');
    if (z) z.classList.remove('is-over');
  });
  stage.addEventListener('drop', (e) => {
    const z = e.target.closest && e.target.closest('[data-badge-drop]');
    if (!z) return;
    e.preventDefault();
    z.classList.remove('is-over');
    importerBadge($('[data-badge-in]', z).dataset.badgeIn, e.dataTransfer.files && e.dataTransfer.files[0]);
  });
}

/* Photo lue dans un JSON : seulement une image data URL de taille raisonnable (le JSON importé n'est pas de confiance) */
const photoValide = (v) => typeof v === 'string' && v.length < 400000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

/* ---------- Responsable pédagogique : nom, courriel et photo (bloc du menu de gauche) ----------
   Valeur affichée, champ par champ : RP connecté = saisie du poste, puis copie du JSON du stagiaire ; autres profils = copie du JSON, puis saisie du poste ;
   à défaut, js/config.js (LF.RP). Saisie du poste : clé locale commune à tous les stagiaires de cet appareil (le RP la saisit une fois) ;
   elle est recopiée dans le JSON du stagiaire ouvert à chaque enregistrement (collect), pour suivre le fichier. */
const CLE_RP_POSTE = 'livret.odg.rp-poste';
/* RP référent en cours sur cet appareil : identifiant du dernier formateur entré dans le livret avec le rôle « RP référent » (identifiant seulement ; nom et courriel viennent de LF.FORMATEURS).
   Tant qu'aucun RP référent ne s'est connecté, js/config.js (RP_REFERENT) fait foi. Un autre RP référent qui se connecte remplace le précédent dans tous les livrets de l'appareil. */
const CLE_RP_REFERENT = 'livret.odg.rp-referent';
function rpReferentId() {
  const id = LF.read(CLE_RP_REFERENT);
  return id && LF.findFormateur(id) ? id : '';
}
function rpReferentEnregistrer() {
  const id = LF.getFormateurId();
  if (ROLE === 'rp' && id && LF.findFormateur(id) && rpReferentId() !== id) LF.write(CLE_RP_REFERENT, id);
}
const RP_NOM_MAX = 80;
const RP_MAIL_MAX = 120;
const RP_MAIL_OK = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
function rpValide(o) { // données non fiables (localStorage, JSON importé) : seulement des textes courts et une image data URL
  const r = {};
  if (!o || typeof o !== 'object') return r;
  const nom = typeof o.nom === 'string' ? o.nom.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (nom && nom.length <= RP_NOM_MAX) r.nom = nom;
  const mail = typeof o.mail === 'string' ? o.mail.trim() : '';
  if (mail && mail.length <= RP_MAIL_MAX && RP_MAIL_OK.test(mail)) r.mail = mail;
  if (photoValide(o.photo)) r.photo = o.photo;
  return r;
}
function rpPoste() {
  try {
    const o = JSON.parse(localStorage.getItem(CLE_RP_POSTE) || '{}');
    if (ROLE === 'rp' && o && o.par && o.par !== LF.getFormateurId()) return {}; // saisie d'un autre formateur : le RP connecté n'en hérite pas
    const ref = rpReferentId();
    if (o && o.par && ref && o.par !== ref) return {}; // saisie d'un ancien RP référent : ignorée une fois qu'un autre s'est connecté
    return rpValide(o);
  } catch (e) { return {}; }
}
/* RP référent de la promo : un seul par promo, le même dans tous les livrets de l'appareil et pour les 3 profils. Il est défini par le dernier formateur entré avec le rôle « RP référent »
   (CLE_RP_REFERENT), à défaut par js/config.js (RP_REFERENT).
   Nom (grade compris) et courriel par défaut ; la modale du RP peut les remplacer par une saisie du poste. */
function rpDuFormateur() {
  const f = LF.findFormateur(rpReferentId());
  return f ? rpValide({ nom: LF.agentLabel(f), mail: LF.agentMail(f) }) : rpValide({ nom: LF.RP.nom, mail: LF.RP.mail });
}
function rpPosteEcrire(r) {
  try {
    if (Object.keys(r).length) localStorage.setItem(CLE_RP_POSTE, JSON.stringify(Object.assign({}, r, { par: LF.getFormateurId() || undefined }))); else localStorage.removeItem(CLE_RP_POSTE);
    return true;
  } catch (e) { return false; } // stockage bloqué ou plein
}
/* Copie automatique d'un ancien profil (nom et courriel d'un formateur de la liste, sans photo, enregistrés quand le formateur connecté faisait office de RP) :
   elle n'est plus prise en compte, pour que le RP référent de la configuration s'affiche partout. Un profil modifié à la main (autre nom, courriel ou photo) reste prioritaire. */
function rpCopieAuto(o) {
  return !!o && !o.photo && LF.FORMATEURS.some((f) => o.nom === LF.agentLabel(f) && (!o.mail || o.mail === LF.agentMail(f) || o.mail === LF.agentMail(f).replace(/@example\.com$/, '@ensosp.fr')));
}
function rpActuel() {
  const poste = rpPoste();
  const copie = rpCopieAuto(Livret.rp) ? {} : Livret.rp;
  // RP : sa saisie du poste fait foi (champ retiré = retiré) ; la copie du JSON ne sert que si rien n'est saisi sur ce poste
  const sources = ROLE === 'rp' ? (Object.keys(poste).length && !rpCopieAuto(poste) ? [poste] : [rpDuFormateur(), copie]) : [copie, rpCopieAuto(poste) ? {} : poste];
  const prendre = (k) => (sources.find((x) => x && x[k]) || {})[k] || rpDuFormateur()[k] || LF.RP[k] || '';
  return { nom: prendre('nom'), mail: prendre('mail'), photo: prendre('photo') };
}

/* Bloc du menu : texte et cercle photo (initiales d'abord, remplacées par l'image si elle se charge ; fichier absent = les initiales restent) */
function initPhotoRp() {
  const cercle = $('#sbRpPhoto');
  const img = $('#sbRpImg');
  if (!cercle || !img || !$('#sbRpIni')) return;
  img.addEventListener('load', () => cercle.classList.add('has'));
  img.addEventListener('error', () => cercle.classList.remove('has'));
  poserRp();
}
/* Bulle du courriel du RP : s'ouvre au survol (fermeture différée : la souris peut aller sur la bulle pour sélectionner l'adresse), au focus clavier et au clic ou toucher ;
   Échap ou un clic ailleurs la ferme. Le texte est sélectionnable (un clic sélectionne toute l'adresse) pour un copier-coller. */
let minuteurMailRp = null;
function ouvrirMailRp() {
  const b = $('#sbRpMailBtn'); const t = $('#sbRpMailTip');
  if (!b || !t || b.hidden) return;
  clearTimeout(minuteurMailRp);
  t.hidden = false; b.setAttribute('aria-expanded', 'true');
}
function fermerMailRp() {
  const b = $('#sbRpMailBtn'); const t = $('#sbRpMailTip');
  clearTimeout(minuteurMailRp);
  if (t) t.hidden = true;
  if (b) b.setAttribute('aria-expanded', 'false');
}
function initMailRp() {
  const b = $('#sbRpMailBtn'); const t = $('#sbRpMailTip');
  if (!b || !t) return;
  const sel = window.getSelection ? window.getSelection() : null;
  const differer = () => { clearTimeout(minuteurMailRp); minuteurMailRp = setTimeout(() => { if (!t.contains(document.activeElement) && !(sel && !sel.isCollapsed && t.contains(sel.anchorNode))) fermerMailRp(); }, 350); };
  [b, t].forEach((e) => { e.addEventListener('mouseenter', ouvrirMailRp); e.addEventListener('mouseleave', differer); });
  b.addEventListener('focus', ouvrirMailRp);
  b.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== b && !t.contains(document.activeElement)) differer(); }, 0));
  b.addEventListener('click', () => { if (t.hidden) ouvrirMailRp(); else fermerMailRp(); }); // toucher : ouvre/ferme
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !t.hidden) { fermerMailRp(); if (document.activeElement === b) b.focus(); } });
  document.addEventListener('pointerdown', (e) => { if (!t.hidden && !t.contains(e.target) && !b.contains(e.target)) fermerMailRp(); });
}
function poserRp() {
  const cercle = $('#sbRpPhoto');
  const img = $('#sbRpImg');
  const ini = $('#sbRpIni');
  if (!cercle || !img || !ini) return;
  const r = rpActuel();
  $('#sbRpNom').textContent = r.nom;
  $('#sbRpMail').textContent = r.mail;
  const bm = $('#sbRpMailBtn');
  if (bm) { bm.hidden = !r.mail; bm.setAttribute('aria-label', r.mail ? 'Courriel du responsable pédagogique : ' + r.mail : ''); if (!r.mail) fermerMailRp(); }
  const mots = String(r.nom || '').trim().split(/\s+/).filter(Boolean);
  ini.textContent = (mots.length > 1 ? mots[0][0] + mots[mots.length - 1][0] : (mots[0] || '?').slice(0, 2)).toUpperCase();
  if (!r.photo) { img.removeAttribute('src'); cercle.classList.remove('has'); }
  else if (img.getAttribute('src') !== r.photo) img.src = r.photo;
}

/* Modale du RP : nom (grade compris), courriel et photo recadrée dans un cercle (glisser, zoom curseur, molette, flèches ; + / - pour le zoom) */
const RP_APERCU = 168;  // diamètre de l'aperçu rond (px)
const RP_SORTIE = 240;  // côté de l'image enregistrée (JPEG carré, affichée en rond)
const RP_ZOOM_MAX = 4;
function ouvrirModaleRp() {
  if (ROLE !== 'rp' || $('#rpDialog')) return;
  const opener = document.activeElement;
  const courant = rpActuel();
  const dlg = document.createElement('dialog');
  dlg.id = 'rpDialog';
  dlg.className = 'xd chrome xd-alert xd-confirm xd-rp';
  dlg.setAttribute('aria-labelledby', 'rpTitle');
  dlg.innerHTML = '<form class="xd-in" novalidate><h2 class="xd-title" id="rpTitle">Mon profil de responsable pédagogique</h2>' +
    '<p class="rp-help">Ces informations s’affichent dans le menu de gauche de tous les officiers-élèves, en lecture seule.</p>' +
    '<div class="rp-crop-w"><div class="rp-crop" id="rpCrop" tabindex="0" role="group" aria-label="Photo : glisser pour déplacer, molette ou flèches haut et bas pour zoomer, flèches pour déplacer"><canvas id="rpCanvas" width="' + RP_APERCU + '" height="' + RP_APERCU + '"></canvas><span class="rp-vide" id="rpVide">Aucune photo</span></div>' +
    '<div class="rp-crop-ct"><label class="rp-zoom">Zoom<input type="range" id="rpZoom" min="1" max="' + RP_ZOOM_MAX + '" step="0.01" value="1" disabled></label>' +
    '<div class="rp-btns"><label class="rp-file">Importer une photo<input type="file" id="rpFile" accept="image/jpeg,image/png,image/webp"></label>' +
    '<button type="button" class="rp-lien" id="rpCentrer" disabled>Recentrer</button><button type="button" class="rp-lien" id="rpRetirer">Retirer la photo</button></div></div></div>' +
    '<label class="rp-lbl" for="rpNom">Nom (grade compris)</label><input class="rp-in" id="rpNom" type="text" maxlength="' + RP_NOM_MAX + '" autocomplete="off">' +
    '<label class="rp-lbl" for="rpMail">Courriel</label><input class="rp-in" id="rpMail" type="email" maxlength="' + RP_MAIL_MAX + '" autocomplete="off" aria-describedby="rpErr">' +
    '<p class="rp-err" id="rpErr" role="alert"></p>' +
    '<div class="xd-actions"><button type="button" class="xd-cancel">Annuler</button><button type="submit" class="xd-go">Enregistrer</button></div></form>';
  const f = (id) => $('#' + id, dlg);
  f('rpNom').value = courant.nom;
  f('rpMail').value = courant.mail;
  const cv = f('rpCanvas'), ctx = cv.getContext('2d'), zoom = f('rpZoom');
  // État du recadrage : image source, zoom (1 = l'image couvre juste le cercle), décalage du centre de l'image (px de l'aperçu)
  const st = { img: null, z: 1, ox: 0, oy: 0, modifie: false, retiree: false, url: null };
  const base = () => Math.max(RP_APERCU / st.img.naturalWidth, RP_APERCU / st.img.naturalHeight);
  const bornes = () => { const k = base() * st.z; return [Math.max(0, (st.img.naturalWidth * k - RP_APERCU) / 2), Math.max(0, (st.img.naturalHeight * k - RP_APERCU) / 2)]; };
  function dessiner(cible, taille) {
    const c = cible || ctx, t = taille || RP_APERCU, r = t / RP_APERCU;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, t, t);
    if (!st.img) return;
    const k = base() * st.z * r;
    const w = st.img.naturalWidth * k, h = st.img.naturalHeight * k;
    c.drawImage(st.img, t / 2 + st.ox * r - w / 2, t / 2 + st.oy * r - h / 2, w, h); // l'image reste toujours centrée sur le cercle, décalée de (ox, oy)
  }
  function caler() { const [bx, by] = bornes(); st.ox = Math.max(-bx, Math.min(bx, st.ox)); st.oy = Math.max(-by, Math.min(by, st.oy)); }
  function maj(modif) {
    if (st.img) caler();
    if (modif) st.modifie = true;
    dessiner();
    f('rpVide').hidden = !!st.img;
    zoom.disabled = !st.img;
    f('rpCentrer').disabled = !st.img;
    f('rpRetirer').disabled = !st.img && (st.retiree || !courant.photo);
  }
  function charger(src, modifie) {
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) { showAlert('Image illisible.'); return; }
      st.img = img; st.z = 1; st.ox = 0; st.oy = 0; st.retiree = false; zoom.value = '1';
      maj(modifie);
    };
    img.onerror = () => { if (modifie) showAlert('Image illisible : choisissez un fichier JPEG, PNG ou WebP.'); };
    img.src = src;
  }
  if (courant.photo) charger(courant.photo, false); // photo actuelle : aperçu, ré-ajustable
  else maj(false);
  f('rpFile').addEventListener('change', (e) => {
    const fic = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!fic) return;
    if (!/^image\//.test(fic.type)) { showAlert('Le fichier choisi n’est pas une image.'); return; }
    if (fic.size > PHOTO_SOURCE_MAX) { showAlert('L’image est trop lourde (15 Mo au maximum).'); return; }
    if (st.url) URL.revokeObjectURL(st.url);
    st.url = URL.createObjectURL(fic);
    charger(st.url, true);
  });
  f('rpRetirer').addEventListener('click', () => { st.img = null; st.retiree = true; st.modifie = false; maj(false); });
  f('rpCentrer').addEventListener('click', () => { st.z = 1; st.ox = 0; st.oy = 0; zoom.value = '1'; maj(true); });
  const regler = (z) => { st.z = Math.max(1, Math.min(RP_ZOOM_MAX, z)); zoom.value = String(st.z); maj(true); };
  zoom.addEventListener('input', () => { st.z = parseFloat(zoom.value) || 1; maj(true); });
  const zone = f('rpCrop');
  let prise = null;
  zone.addEventListener('pointerdown', (e) => { if (!st.img) return; prise = { x: e.clientX, y: e.clientY, ox: st.ox, oy: st.oy }; zone.setPointerCapture(e.pointerId); zone.classList.add('is-drag'); });
  zone.addEventListener('pointermove', (e) => { if (!prise) return; st.ox = prise.ox + e.clientX - prise.x; st.oy = prise.oy + e.clientY - prise.y; maj(true); });
  const lacher = () => { prise = null; zone.classList.remove('is-drag'); };
  zone.addEventListener('pointerup', lacher);
  zone.addEventListener('pointercancel', lacher);
  zone.addEventListener('wheel', (e) => { if (!st.img) return; e.preventDefault(); regler(st.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
  zone.addEventListener('keydown', (e) => {
    if (!st.img) return;
    const pas = e.shiftKey ? 20 : 6;
    const acts = { ArrowLeft: () => { st.ox -= pas; }, ArrowRight: () => { st.ox += pas; }, ArrowUp: () => { st.oy -= pas; }, ArrowDown: () => { st.oy += pas; } };
    if (acts[e.key]) { acts[e.key](); maj(true); e.preventDefault(); }
    else if (e.key === '+' || e.key === '=') { regler(st.z * 1.1); e.preventDefault(); }
    else if (e.key === '-' || e.key === '_') { regler(st.z / 1.1); e.preventDefault(); }
  });
  $('.xd-cancel', dlg).addEventListener('click', () => dlg.close());
  let appuiVoile = false;
  dlg.addEventListener('mousedown', (e) => { appuiVoile = e.target === dlg; });
  dlg.addEventListener('click', (e) => { if (appuiVoile && e.target === dlg) dlg.close(); appuiVoile = false; });
  $('form', dlg).addEventListener('submit', (e) => {
    e.preventDefault();
    const err = f('rpErr');
    const nom = f('rpNom').value.trim(), mail = f('rpMail').value.trim();
    if (mail && (mail.length > RP_MAIL_MAX || !RP_MAIL_OK.test(mail))) { err.textContent = 'Le courriel n’est pas valide (exemple : prenom.nom@example.com).'; f('rpMail').focus(); return; }
    err.textContent = '';
    const nouveau = {};
    if (nom) nouveau.nom = nom;
    if (mail) nouveau.mail = mail;
    if (st.img && st.modifie) { // photo importée ou ré-ajustée : image carrée recadrée
      const c = document.createElement('canvas');
      c.width = RP_SORTIE; c.height = RP_SORTIE;
      dessiner(c.getContext('2d'), RP_SORTIE);
      try { nouveau.photo = c.toDataURL('image/jpeg', 0.85); } catch (x) { showAlert('Cette photo ne peut pas être ré-ajustée ici : importez-la de nouveau depuis un fichier.'); return; }
    } else if (st.img && courant.photo) nouveau.photo = courant.photo; // photo inchangée
    // Photo retirée : le RP revient à l'image par défaut de la configuration ; sinon valeurs validées
    const ancien = rpActuel();
    const r = rpValide(nouveau);
    if (!rpPosteEcrire(r)) { showAlert('Enregistrement impossible : le stockage du navigateur est bloqué ou plein.'); return; }
    Livret.rp = r;
    poserRp();
    majDefautsRp(ancien);
    scheduleSave();
    dlg.close();
  });
  dlg.addEventListener('close', () => {
    if (st.url) URL.revokeObjectURL(st.url);
    dlg.remove();
    if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus();
  });
  document.body.appendChild(dlg);
  dlg.showModal();
  f('rpNom').focus();
}
/* Référent pédagogique de la page 2 (valeur proposée) : suit le RP tant que le champ porte encore l'ancienne valeur proposée et n'est pas verrouillé */
function majDefautsRp(ancien) {
  const r = rpActuel();
  $$('[data-defaut^="rp-"]').forEach((e) => {
    if (e.disabled || e.readOnly) return;
    const k = e.dataset.defaut === 'rp-nom' ? 'nom' : 'mail';
    if (String(readEl(e) || '').trim() === (ancien[k] || '')) writeEl(e, r[k]);
  });
}

/* Point d'entrée UNIQUE de l'enregistrement : enregistrement automatique (scheduleSave), flushSave et boutons « Enregistrer » (enregistrer) passent tous par ici.
   Aujourd'hui : stockage local du navigateur (Store, mode 'local' de config.js). Site en ligne, plus tard : brancher ici l'envoi vers LF.SAVE.url
   (mode 'serveur'), sans toucher aux appelants ; rien n'est envoyé tant que le mode vaut 'local'. Résout false si l'enregistrement a échoué. */
async function sauvegarder(etat) {
  const local = (await Store.save(etat)) !== false;
  // if (LF.SAVE.mode === 'serveur') { /* futur : envoyer etat à LF.SAVE.url, puis retourner local && réponse ok */ }
  return local;
}

/* Enregistre sans attendre le délai d'anti-rebond de scheduleSave (avant de quitter la page pour le portail) */
function flushSave() {
  clearTimeout(minuteurSave);
  try { sauvegarder(collect()); } catch (e) { /* le stockage a déjà signalé l'échec à la dernière sauvegarde */ }
}

/* Changement de rôle depuis le header : même stagiaire, autre rôle. Le menu de gauche, les pages et les droits dépendent du rôle
   et sont construits au chargement : le livret est donc rechargé avec le nouveau rôle (sessionStorage, comme au portail).
   Saisies enregistrées avant (flushSave). Transition sobre : fondu de 160 ms en sortie et 220 ms en entrée, seulement si les
   animations sont actives (réglage système et interrupteur Animations de la fenêtre Imprimer/Exporter). */
const CLE_FONDU_ROLE = 'livret.roleFondu';
const DUREE_FONDU_ROLE = 160;
const CLE_PAGE_ROLE = 'livret.pageRole'; // id de la page affichée au moment du changement de rôle (l'id, pas le numéro : la numérotation diffère selon le profil)

function changerRole(id) {
  if (id === ROLE || !LF.findRole(id) || (id === 'stagiaire') !== !LF.getFormateurId() || !LF.roleOuvert(id, LF.getFormateurId())) return; // un formateur ne devient pas officier-élève, et inversement
  flushSave();
  if (!LF.setSession(LF.getAgentId(), id, LF.getFormateurId())) { infoEtat('Changement de rôle impossible : stockage de session bloqué', true); return; }
  if (Livret.courant) LF.write(CLE_PAGE_ROLE, Livret.courant, sessionStorage); // le livret rouvre sur la même page après le rechargement
  const racine = document.documentElement;
  if (!animActive()) { location.reload(); return; }
  LF.write(CLE_FONDU_ROLE, '1', sessionStorage);
  racine.classList.add('role-out');
  setTimeout(() => location.reload(), DUREE_FONDU_ROLE + 20);
}

/* Après le rechargement d'un changement de rôle : fondu d'entrée (une seule fois) */
function fonduRoleEntree() {
  const marque = LF.read(CLE_FONDU_ROLE, sessionStorage);
  if (!marque) return;
  LF.remove(CLE_FONDU_ROLE, sessionStorage);
  if (!animActive()) return;
  const racine = document.documentElement;
  racine.classList.add('role-in');
  setTimeout(() => racine.classList.remove('role-in'), 500);
}

/* Bouton de rôle du header : liste des 3 rôles (LF.ROLES). Le rôle actuel est marqué (aria-current).
   Même panneau pour : survol souris (fermeture différée), focus clavier (Entrée, Espace, flèches haut et bas, Début, Fin, Échap, Tab)
   et clic/toucher. Un clic sur un menu ouvert par survol le laisse ouvert ; un menu ouvert au clic ou au clavier ne se ferme pas
   au départ de la souris. */
function bindRole() {
  const menu = $('#roleMenu');
  const btn = $('#roleBtn');
  const pop = $('#roleList');
  const liste = $('#roleItems');
  if (!menu || !btn || !pop || !liste) return;
  liste.textContent = '';
  // Formateur connecté : il agit comme FORACC ou RP (choix libre, 2 entrées) ; officier-élève : son seul rôle. Le nom du formateur est rappelé en tête du menu.
  const formateur = LF.findFormateur(LF.getFormateurId());
  if (formateur) {
    const qui = document.createElement('div');
    qui.className = 'tb-role-who';
    qui.textContent = 'Formateur : ' + LF.agentLabel(formateur);
    liste.appendChild(qui);
  }
  LF.ROLES.filter((r) => (formateur ? r.id !== 'stagiaire' && LF.roleOuvert(r.id, formateur.id) : r.id === 'stagiaire')).forEach((r) => {
    const it = document.createElement('button');
    it.type = 'button';
    it.className = 'tb-role-item';
    it.dataset.role = r.id;
    const court = r.court || r.label;
    const nom = document.createElement('span');
    nom.className = 'tb-role-nom';
    nom.textContent = court;
    if (court !== r.label) {
      const detail = document.createElement('small');
      detail.textContent = r.label;
      nom.appendChild(detail);
    }
    const coche = document.createElement('span');
    coche.className = 'tb-role-ck';
    coche.setAttribute('aria-hidden', 'true');
    coche.innerHTML = ICON_CHECK; // constante interne, aucune donnée saisie
    it.append(nom, coche);
    if (r.id === ROLE) it.setAttribute('aria-current', 'true');
    liste.appendChild(it);
  });
  // « Retour Accueil » sous les rôles : renvoie au portail (index.html) après enregistrement des saisies ; mêmes règles clavier que les rôles (flèches, Début, Fin, Échap)
  const sep = document.createElement('div');
  sep.className = 'tb-role-sep';
  sep.setAttribute('role', 'separator');
  liste.appendChild(sep);
  const acc = document.createElement('button');
  acc.type = 'button';
  acc.className = 'tb-role-item tb-role-home';
  acc.dataset.action = 'accueil';
  acc.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg><span class="tb-role-nom">Retour Accueil</span>'; // constante interne, aucune donnée saisie
  liste.appendChild(acc);
  const items = () => $$('.tb-role-item', liste);
  let minuteur = null;
  let parSurvol = false;
  const ouvert = () => !pop.hidden;
  const ouvrir = () => {
    clearTimeout(minuteur);
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    menu.classList.add('open');
  };
  const fermer = () => {
    clearTimeout(minuteur);
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    menu.classList.remove('open');
    parSurvol = false;
  };
  const focusItem = (i) => {
    const l = items();
    if (l.length) l[(i + l.length) % l.length].focus();
  };
  // Souris seulement : au toucher, pointerenter précède le clic et refermerait le menu aussitôt
  menu.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(minuteur);
    if (!ouvert()) { ouvrir(); parSurvol = true; }
  });
  menu.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse' || !ouvert() || !parSurvol) return;
    clearTimeout(minuteur);
    minuteur = setTimeout(fermer, 250);
  });
  btn.addEventListener('click', (e) => {
    if (parSurvol && e.detail > 0) { parSurvol = false; return; } // clic souris : le menu ouvert au survol reste ouvert
    if (ouvert()) fermer(); else ouvrir();
  });
  liste.addEventListener('click', (e) => {
    const it = e.target.closest('.tb-role-item');
    if (!it) return;
    fermer();
    if (it.dataset.action === 'accueil') { flushSave(); location.href = 'index.html'; return; }
    changerRole(it.dataset.role);
  });
  menu.addEventListener('keydown', (e) => {
    const l = items();
    const i = l.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      ouvrir();
      focusItem(i < 0 ? Math.max(0, l.findIndex((x) => x.dataset.role === ROLE)) : i + 1);
    } else if (e.key === 'ArrowUp' && ouvert()) {
      e.preventDefault();
      if (i <= 0) btn.focus(); else focusItem(i - 1);
    } else if ((e.key === 'Home' || e.key === 'End') && i >= 0) {
      e.preventDefault();
      focusItem(e.key === 'Home' ? 0 : l.length - 1);
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && ouvert()) {
      e.stopPropagation(); // menu ouvert : les flèches gauche/droite ne changent pas la page en arrière-plan
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !ouvert()) return;
    const dedans = menu.contains(document.activeElement);
    fermer();
    if (dedans) btn.focus();
  });
  menu.addEventListener('focusout', (e) => {
    if (ouvert() && e.relatedTarget && !menu.contains(e.relatedTarget)) fermer(); // Tab vers un autre élément
  });
  document.addEventListener('pointerdown', (e) => {
    if (ouvert() && !menu.contains(e.target)) fermer(); // clic ou toucher ailleurs
  });
}

/* ---------- Niveaux cycliques ---------- */
function setLv(b, v) {
  b.dataset.v = v || '';
  b.textContent = v || '';
  b.setAttribute('aria-label', 'Niveau : ' + (v || 'non renseigné'));
}

function cycleLv(b) {
  const niveaux = (b.dataset.levels || 'A,ECA,NA,NE').split(',');
  const i = niveaux.indexOf(b.dataset.v || '');
  setLv(b, i === niveaux.length - 1 ? '' : niveaux[i + 1]);
}

/* ---------- Persistance ---------- */
const CHAMPS = '[contenteditable="true"], input[type="radio"], input[type="checkbox"], input[type="date"], input[type="text"], select, .lv';
/* data-kp (facultatif) : préfixe de clé propre à la page, quand une page fait suite à une autre (contrat pédagogique 2/2 : clés « contrat.* » conservées) */
const cle = (page, el, i) => (page.dataset.kp || page.id) + '.' + (el.dataset.k || i);
/* Saisies de blocs archivés (blocs Ensosp, Sdis et Partie apprenant de la fiche, page programmation / commission : voir archives_livret_CDG/) :
   plus affichées, mais conservées telles quelles dans le JSON du stagiaire pour ne rien perdre si ces pages reviennent. */
const CLES_ARCHIVEES = /^(comm\.|cv2\.(ens|sdis|sis|app)-)/;
let reserveArchivee = {};
const prefixesAbsents = new Set(); // préfixes de clés (page.id ou data-kp) des pages que le rôle courant ne voit pas : leurs saisies sont reconduites telles quelles

/* Texte d'un nœud lu dans le DOM, sans dépendre du rendu (<br> et blocs = retours à la ligne).
   Nécessaire car innerText renvoie "" pour un élément en visibility:hidden (pages à ±2 dans le carrousel). */
function domText(n) {
  let s = '';
  n.childNodes.forEach((c) => {
    if (c.nodeType === 3) s += c.nodeValue;
    else if (c.nodeType === 1) {
      if (c.tagName === 'BR') s += '\n';
      else {
        if (/^(DIV|P|LI)$/.test(c.tagName) && s && !s.endsWith('\n')) s += '\n';
        s += domText(c);
      }
    }
  });
  return s;
}

/* Texte d'un champ éditable : innerText si rendu, sinon lecture directe du DOM */
function texteDe(e) {
  let t = e.innerText;
  if (t.trim() === '' && e.textContent.trim() !== '') t = domText(e);
  return t.replace(/\n$/, '');
}

function readEl(e) {
  if (e.matches('input[type="date"], input[type="text"]')) return e.value;
  if (e.matches('.lv')) return e.dataset.v || '';
  if (e.matches('select')) return e.value;
  if (e.type === 'radio' || e.type === 'checkbox') return e.checked;
  const t = texteDe(e);
  return t.trim() === '' ? '' : t;
}

/* Champ date (calendrier) : valeur ISO aaaa-mm-jj ; une ancienne saisie texte « jj/mm/aaaa » (PAA 2/6, avant les calendriers) est convertie, tout autre texte libre n'est plus affichable */
function dateIso(v) {
  const t = String(v == null ? '' : v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
  return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : '';
}

function writeEl(e, v) {
  if (e.matches('input[type="date"]')) e.value = dateIso(v);
  else if (e.matches('input[type="text"]')) e.value = v || '';
  else if (e.matches('.lv')) setLv(e, v);
  else if (e.matches('select')) e.value = Array.from(e.options).some((o) => o.value === v) ? v : '';
  else if (e.type === 'radio' || e.type === 'checkbox') e.checked = !!v;
  else e.textContent = v || '';
}

function collect() {
  const fields = {};
  Array.from(stage.children).forEach((pg) => {
    $$(CHAMPS, pg).forEach((e, i) => {
      const v = readEl(e);
      if (v !== '' && v !== false) fields[cle(pg, e, i)] = v;
    });
  });
  Object.keys(reserveArchivee).forEach((k) => { if (!(k in fields)) fields[k] = reserveArchivee[k]; });
  const etat = { v: 1, agent: AGENT ? AGENT.id : null, saved: new Date().toISOString(), fields, locks: Livret.locks, stamps: Livret.stamps, done: Livret.done };
  if (Livret.photo) etat.photo = Livret.photo;
  if (ROLE === 'rp') Livret.rp = rpPoste(); // le RP recopie sa saisie du poste (profil modifié) dans le livret ouvert ; le RP référent de la configuration n'est jamais copié : il suit la promo
  if (Object.keys(Livret.rp).length) etat.rp = Livret.rp;
  if (Object.keys(Livret.badges).length) etat.badges = Livret.badges;
  if (Livret.mspBilan) etat.mspBilan = Livret.mspBilan;
  return etat;
}

/* Anciennes sauvegardes : l'autodiagnostique tenait sur deux pages (ad1 et ad2), le bilan aussi (bil1 et bil2), ils n'en font plus qu'une (ad1, bil1).
   Les champs de ad2 (observations, validations) sont repris sous ad1 ; l'ancienne date de validation stagiaire
   sert d'horodatage (sans heure) quand la validation existe sans horodatage. */
function migrerEtat(data) {
  const fields = Object.assign({}, (data && data.fields) || {});
  const stamps = Object.assign({}, (data && data.stamps) || {});
  Object.keys(fields).forEach((k) => {
    if (k.indexOf('ad2.') !== 0) return;
    const nouvelle = 'ad1.' + k.slice(4);
    if (!(nouvelle in fields)) fields[nouvelle] = fields[k];
    delete fields[k];
  });
  // Bilan de compétences : même fusion (bil2 repris sous bil1)
  Object.keys(fields).forEach((k) => {
    if (k.indexOf('bil2.') !== 0) return;
    const nouvelle = 'bil1.' + k.slice(5);
    if (!(nouvelle in fields)) fields[nouvelle] = fields[k];
    delete fields[k];
  });
  // Livret PAA : fusion de pages (« Votre synthèse » paa11 dans la page paa10 ; question 4 paa13 dans la page paa12) ; les saisies sont reprises sous l'id de la page conservée
  [['paa11.', 'paa10.'], ['paa13.', 'paa12.']].forEach(([ancien, nouveau]) => {
    Object.keys(fields).forEach((k) => {
      if (k.indexOf(ancien) !== 0) return;
      const nouvelle = nouveau + k.slice(ancien.length);
      if (!(nouvelle in fields)) fields[nouvelle] = fields[k];
      delete fields[k];
    });
  });
  // PAA, dernière page : les champs « Nom » et « Prénom » du responsable pédagogique sont fusionnés en « Prénom - Nom »
  if ('paa14.val-nom' in fields || 'paa14.val-prenom' in fields) {
    const pn = ['paa14.val-prenom', 'paa14.val-nom'].map((k) => String(fields[k] || '').trim()).filter(Boolean).join(' ');
    if (pn && !fields['paa14.val-prenom-nom']) fields['paa14.val-prenom-nom'] = pn;
    delete fields['paa14.val-nom'];
    delete fields['paa14.val-prenom'];
  }
  // Fiche du stagiaire : déplacée du sommaire (id toc, page 3) vers la 2e de couverture (id cv2, page 2) ; les saisies toc.* sont reprises sous cv2.*
  Object.keys(fields).forEach((k) => {
    if (k.indexOf('toc.') !== 0) return;
    const nouvelle = 'cv2.' + k.slice(4);
    if (!(nouvelle in fields)) fields[nouvelle] = fields[k];
    delete fields[k];
  });
  // Fiche refondue : le référent pédagogique et son courriel sont repris sous ens-rp-* (bloc Ensosp archivé : conservés dans le JSON, non affichés)
  [['cv2.ref-nom', 'cv2.ens-rp-nom'], ['cv2.ref-mail', 'cv2.ens-rp-mail']].forEach(([ancienne, nouvelle]) => {
    if (!(ancienne in fields)) return;
    if (!(nouvelle in fields)) fields[nouvelle] = fields[ancienne];
    delete fields[ancienne];
  });
  if (data && data.locks && data.locks['n1-app'] && !stamps['n1-app'] && /^\d{4}-\d{2}-\d{2}$/.test(fields['ad1.val-app-date'] || '')) {
    stamps['n1-app'] = fields['ad1.val-app-date'];
  }
  // Bilan de compétences : l'ancienne validation stagiaire (case, nom, date) devient une validation horodatée ; sa date sert d'horodatage
  if (data && data.locks && data.locks['n3-app'] && !stamps['n3-app'] && /^\d{4}-\d{2}-\d{2}$/.test(fields['bil1.val-app-date'] || '')) {
    stamps['n3-app'] = fields['bil1.val-app-date'];
  }
  return { fields, stamps };
}

/* Dates de la fiche : texte jj/mm/aaaa (.dt-print) imprimé à la place du champ date, dont l'affichage dépend de la langue du navigateur */
function majDatesImpr() {
  $$('.dtw').forEach((w) => {
    const champ = $('input[type="date"]', w);
    const texte = $('.dt-print', w);
    if (champ && texte) texte.textContent = /^\d{4}-\d{2}-\d{2}$/.test(champ.value) ? champ.value.split('-').reverse().join('/') : '';
  });
}

/* Âge (page 2) : calculé d'après la date de naissance, jamais saisi ni enregistré */
function majAge() {
  const sortie = $('[data-age]');
  const champ = $('[data-k="naissance"]');
  if (!sortie || !champ) return;
  const n = /^\d{4}-\d{2}-\d{2}$/.test(champ.value) ? new Date(champ.value + 'T00:00:00') : null;
  const t = new Date();
  let age = '';
  if (n && !isNaN(n)) {
    let a = t.getFullYear() - n.getFullYear();
    if (t.getMonth() < n.getMonth() || (t.getMonth() === n.getMonth() && t.getDate() < n.getDate())) a--;
    if (a >= 0 && a < 100) age = String(a);
  }
  sortie.textContent = age;
}

/* Valeur proposée tant qu'aucune saisie n'est enregistrée (data-defaut) : adresse e-mail du stagiaire, référent pédagogique (config.js) */
function valeurDefaut(e) {
  switch (e.dataset.defaut) {
    case 'mail': return AGENT ? LF.agentMail(AGENT) : '';
    case 'rp-nom': return rpActuel().nom;
    case 'rp-mail': return rpActuel().mail;
    default: return undefined;
  }
}

/* Import d'un livret : verrous (locks) et rubriques réalisées (done) ne sont que des drapeaux (valeur true). On ne garde que les clés de forme
   attendue (lettres, chiffres, point, tiret, souligné), avec la valeur true, 300 au plus : le reste du fichier est ignoré. */
const IMPORT_MAX_OCTETS = 20 * 1024 * 1024;   // même limite que l'import de msp
const IMPORT_MAX_DRAPEAUX = 300;
function drapeauxValides(o) {
  const r = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return r;
  Object.keys(o).slice(0, IMPORT_MAX_DRAPEAUX).forEach((k) => {
    if (o[k] === true && k !== '__proto__' && /^[A-Za-z0-9._-]{1,80}$/.test(k)) r[k] = true;
  });
  return r;
}

/* Ancienne adresse proposée (prénom.nom@ensosp.fr) enregistrée telle quelle avant le passage à @mail.fr : elle n'est plus prise pour une saisie, l'adresse proposée s'affiche à la place.
   Une adresse saisie à la main (autre que l'ancienne proposition) n'est jamais touchée. */
function ancienMailPropose(e, v) {
  return !!AGENT && e.dataset.defaut === 'mail' && typeof v === 'string' && v.trim() === LF.agentMail(AGENT).replace(/@example\.com$/, '@ensosp.fr');
}

function applyState(data) {
  const migre = migrerEtat(data);
  const fields = migre.fields;
  Livret.locks = drapeauxValides(data && data.locks);
  // Validations « responsable pédagogique » retirées du livret : verrous des anciennes sauvegardes ignorés (sinon ils resteraient dans le JSON)
  delete Livret.locks['n1-rp'];
  delete Livret.locks['n3-rp'];
  Object.keys(Livret.locks).forEach((k) => { if (k.indexOf('rp-save-') === 0) delete Livret.locks[k]; }); // état provisoire retiré (déverrouillage de l'enregistrement)
  Livret.stamps = migre.stamps;
  Livret.done = drapeauxValides(data && data.done);
  Livret.photo = data && photoValide(data.photo) ? data.photo : '';
  Livret.rp = rpValide(data && data.rp);
  Livret.mspBilan = mspBilanValide(data && data.mspBilan);
  Livret.badges = {};
  if (data && data.badges && typeof data.badges === 'object') {
    Object.keys(data.badges).forEach((id) => { if (/^[a-z0-9-]+$/.test(id) && badgeValide(data.badges[id])) Livret.badges[id] = data.badges[id]; });
  }
  // Horodatage « Formation achevée » (stamps['badge-<item>']) : seulement tant que le badge existe
  Object.keys(Livret.stamps).forEach((k) => { if (k.indexOf('badge-') === 0 && !Livret.badges[k.slice(6)]) delete Livret.stamps[k]; });
  const presentes = new Set();
  Array.from(stage.children).forEach((pg) => {
    $$(CHAMPS, pg).forEach((e, i) => {
      const k = cle(pg, e, i);
      presentes.add(k);
      writeEl(e, k in fields && !ancienMailPropose(e, fields[k]) ? fields[k] : valeurDefaut(e));
    });
  });
  reserveArchivee = {};
  Object.keys(fields).forEach((k) => { if (!presentes.has(k) && (CLES_ARCHIVEES.test(k) || prefixesAbsents.has(k.split('.')[0]))) reserveArchivee[k] = fields[k]; });
  $$('.ct-nt').forEach((i) => { i.dataset.prec = i.value; });
  majContrat();
  syncIdentity();
  poserPhoto();
  poserRp();
  poserBadges();
  majDatesImpr();
  majAge();
  appliquerVerrous();
  renderSynthese();
  if (window.Msp) Msp.refresh();
  majProgression();
  majLiensExternes();
}

let minuteurSave = null;
function scheduleSave() {
  majProgression();
  clearTimeout(minuteurSave);
  minuteurSave = setTimeout(async () => {
    const etat = $('#saveState');
    let ok = false;
    try { ok = (await sauvegarder(collect())) !== false; } catch (e) { ok = false; }
    etat.textContent = ok ? 'Enregistré sur cet appareil' : 'Échec de l\'enregistrement (stockage plein ou bloqué)';
    etat.classList.toggle('err', !ok);
  }, 400);
}

/* ---------- Contrat pédagogique : calculs de la grille (règles du fichier tableau_evaluation_colloque-v2.xlsx) ----------
   Moyenne domaine = moyenne des notes saisies du domaine (cases vides ignorées) ; moyenne par critère = moyenne des domaines ;
   note globale = moyenne des moyennes de domaine. Les appréciations (par domaine et globale) sont des listes déroulantes (Excellent, Très satisfaisant, Satisfaisant, À améliorer, Insatisfaisant), enregistrées sous contrat.<domaine>-app et contrat.global-app ; moyennes et note globale : cercles colorés selon le palier. Une note est un décimal de 0 à 20, affiché à une décimale (virgule).
   Paliers de l'échelle : 18 et plus Excellent, 15 Très satisfaisant, 12 Satisfaisant, 8 À améliorer, en dessous Non conforme. */
const CT_PALIERS = [[18, 'ex', 'Excellent'], [15, 'ts', 'Très satisfaisant'], [12, 'sa', 'Satisfaisant'], [8, 'aa', 'À améliorer'], [-Infinity, 'nc', 'Non conforme']];
const ctPalier = (v) => CT_PALIERS.find((p) => v >= p[0]);
const ctFmt = (v) => v.toFixed(1).replace('.', ',');
const ctLire = (s) => { const t = String(s == null ? '' : s).trim().replace(',', '.'); return t === '' ? null : /^\d{1,2}(\.\d{0,2})?$/.test(t) ? Number(t) : NaN; };
const ctMoy = (a) => { const b = a.filter((x) => x !== null); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : null; };

function majContrat() {
  const pg = Livret.pages.contrat; // grille sur 2 pages (contrat et contrat2) : toutes les zones de calcul sont cherchées dans les deux
  if (!pg) return;
  const pages = [pg, Livret.pages.contrat2].filter(Boolean);
  const dans = (sel) => pages.flatMap((p) => $$(sel, p));
  const notes = dans('.ct-nt');
  const note = (d, c) => { const i = notes.find((n) => n.dataset.d === String(d) && n.dataset.c === String(c)); const v = i ? ctLire(i.value) : null; return v === null || isNaN(v) ? null : v; };
  const dm = [0, 1, 2, 3, 4].map((d) => ctMoy([0, 1, 2, 3].map((c) => note(d, c))));
  const cm = [0, 1, 2, 3].map((c) => ctMoy([0, 1, 2, 3, 4].map((d) => note(d, c))));
  const g = ctMoy(dm);
  const poser = (el, v) => { // cercle : valeur au centre (.ct-rv), arc proportionnel à la note sur 20, couleur du palier (data-p) ; gris neutre sans note
    const p = v === null ? null : ctPalier(v);
    const rv = $('.ct-rv', el), arc = $('.ct-ra', el);
    if (rv) rv.textContent = p ? ctFmt(v) : '';
    if (arc) arc.style.strokeDasharray = (p ? Math.max(0, Math.min(100, v * 5)) : 0) + ' 100';
    if (p) el.setAttribute('data-p', p[1]); else el.removeAttribute('data-p');
    if (el.dataset.lbl) el.setAttribute('aria-label', el.dataset.lbl + (p ? ' : ' + ctFmt(v) + ' sur 20 (' + p[2] + ')' : ' : pas encore calculée'));
  };
  dans('[data-ct-moy-d]').forEach((e) => poser(e, dm[Number(e.dataset.ctMoyD)]));
  dans('[data-ct-moy-c]').forEach((e) => poser(e, cm[Number(e.dataset.ctMoyC)]));
  dans('[data-ct-global]').forEach((e) => poser(e, g));
  notes.forEach((i) => { const v = ctLire(i.value); if (v !== null && !isNaN(v)) i.setAttribute('data-p', ctPalier(v)[1]); else i.removeAttribute('data-p'); });
}

/* Fin de saisie d'une note : hors de 0 à 20 (ou illisible), refus et retour à la valeur précédente (comme la validation du fichier Excel) */
function ctNoteChange(t) {
  const v = ctLire(t.value);
  if (v !== null && (isNaN(v) || v < 0 || v > 20)) {
    showAlert('Saisie invalide : la note doit être comprise entre 0 et 20.');
    t.value = t.dataset.prec || '';
  } else {
    t.value = v === null ? '' : ctFmt(v);
  }
  t.dataset.prec = t.value;
  majContrat();
}

/* ---------- Validations (autodiagnostic et bilan de compétences) ----------
   Une seule validation par item : celle du stagiaire (« app »), repérée par data-val sur le bloc de saisie.
   Elle verrouille les compétences et observations de la rubrique ainsi que son propre bloc.
   Le bloc « Validation responsable pédagogique » (clés n1-rp et n3-rp) a été retiré : le responsable pédagogique
   garde le déverrouillage des deux évaluations (data-unlock), sans plus de validation définitive qui le bloque. */
const VALIDATIONS = {
  // 'horodate' : un seul clic (sans case, nom ni date), horodatage heure et minute, déverrouillage par le responsable pédagogique (autodiagnostique et bilan)
  'n1-app': { nav: 'autodiag', apres: null,     app: true,  libelle: ['Valider mon évaluation', 'Évaluation validée'], horodate: true },
  'n3-app': { nav: 'bilan',    apres: null,     app: true,  libelle: ['Valider mon évaluation', 'Évaluation validée'], horodate: true },
  // Manière de servir : page réservée au responsable pédagogique, qui valide ET dévalide avec le même bouton
  // ('bascule' : bouton resté actif après validation, un nouveau clic dévalide ; 'qui' : mention imprimée)
  'mds-rp': { nav: 'mds',      apres: null,     app: true,  libelle: ['Valider cette évaluation', 'Évaluation validée (cliquer pour dévalider)'], horodate: true,
              bascule: true, qui: 'le responsable pédagogique', roles: ['rp'], valideurs: ['rp'] },
  // Fiche du stagiaire (page 2, 2e de couverture) : saisie, puis validation horodatée qui verrouille les champs ; déverrouillage par le RP.
  // Pas de page de rubrique (nav 'fiche' sans correspondance : seuls les champs du bloc data-val le sont). 'roles' : rôles pouvant saisir
  // et valider (FORACC : fiche en lecture seule). 'objet' / 'textes' : libellés propres à la fiche (défaut : ceux d'une évaluation).
  'n0-app': { nav: 'fiche',     apres: null,     app: true,  libelle: ['Valider ma fiche', 'Fiche validée'], horodate: true,
              roles: ['stagiaire', 'rp'], objet: 'Fiche',
              textes: { titre: 'Valider ma fiche ?', message: 'Elle sera horodatée et verrouillée : seul le responsable pédagogique pourra la déverrouiller.',
                        deverrouiller: 'Déverrouiller la fiche de l’officier-élève ?\nL\'horodatage sera effacé et l’officier-élève pourra de nouveau modifier puis valider sa fiche.' },
              controle: () => {
                const du = $('[data-k="du"]', Livret.pages.cv2);
                const au = $('[data-k="au"]', Livret.pages.cv2);
                return du && au && du.value && au.value && au.value < du.value ? 'La date de fin de formation précède la date de début.' : '';
              } },
  // Contrat pédagogique (grille d'évaluation du colloque) : saisie par le stagiaire seul ('saisie'), validation par le responsable pédagogique seul ('valideurs'),
  // qui peut dévalider avec le même bouton ; le RP consulte (lecture seule), FORACC sans accès. Toute la grille est sous les clés « contrat.* » (+ verrou et horodatage 'contrat-rp').
  'contrat-rp': { nav: 'contrat', apres: null, app: true, libelle: ['Valider la grille', 'Grille validée (cliquer pour dévalider)', 'Grille validée', 'En attente de la validation du responsable pédagogique'], horodate: true,
                  bascule: true, qui: 'le responsable pédagogique', objet: 'Grille', roles: ['stagiaire', 'rp'], saisie: ['stagiaire'], valideurs: ['rp'],
                  textes: { titre: 'Valider la grille ?', message: 'Elle sera horodatée et verrouillée : vous pourrez la dévalider en cliquant de nouveau sur le bouton.',
                            devaliderTitre: 'Dévalider la grille ?', devaliderMessage: 'L’horodatage sera effacé et la grille pourra de nouveau être modifiée.' } },
  // Livret PAA, dernière page (synthèse du mentor + validation du RP, page 14 du PDF stagiaire) : le bouton « Valider la page » est remplacé par « Enregistrer »
  // (27/12/2026). 'heritage' : l'entrée est gardée pour les anciennes sauvegardes validées (page restée verrouillée, bouton visible seulement dans ce cas, le RP peut dévalider).
  // Ancien fonctionnement : validée par le stagiaire, dévalidée par le RP avec le même bouton (bascule). app:false : seul le bloc data-val de cette page est verrouillé, pas les autres pages PAA.
  // 'valideurs' : rôles pouvant valider (les autres voient « En attente de la validation du stagiaire »). libelle[2] : texte du bouton pour qui ne peut pas dévalider.
  // Synthèse de la formation pour la commission (page 18 du profil officier-élève, 19 du profil RP) : saisie et validation par le RP seul ('saisie', 'valideurs'), les autres profils consultent.
  // Même bouton pour valider et dévalider ('bascule'), horodatage. 'pret' : bouton actif quand les 16 évaluations (12 savoirs-agir et 4 compétences transversales) sont renseignées.
  'synthese-rp': { nav: 'synthese', apres: null, app: true, libelle: ['Valider la synthèse pour la commission', 'Synthèse validée (cliquer pour dévalider)', 'Synthèse validée', 'En attente de la validation du responsable pédagogique'], horodate: true,
                   bascule: true, qui: 'le responsable pédagogique', objet: 'Synthèse', deuxLignes: true, saisie: ['rp'], valideurs: ['rp'],
                   pret: () => syntheseComplete(),
                   controle: () => (syntheseComplete() ? '' : 'Renseignez les 16 évaluations (A, ECA ou NA) avant de valider la synthèse.'),
                   textes: { titre: 'Valider la synthèse ?', message: 'Elle sera horodatée et verrouillée : vous pourrez la dévalider en cliquant de nouveau sur le bouton.',
                             devaliderTitre: 'Dévalider la synthèse ?', devaliderMessage: 'L’horodatage sera effacé et la synthèse pourra de nouveau être modifiée.' } },
  'paa-mentor': { nav: 'paa', apres: null, app: false, heritage: true, libelle: ['Valider la page', 'Page validée (cliquer pour dévalider)', 'Page validée'], horodate: true,
                  bascule: true, objet: 'Page', valideurs: ['stagiaire'],
                  textes: { titre: 'Valider cette page ?', message: 'Elle sera horodatée et verrouillée : seul le responsable pédagogique pourra la dévalider.',
                            devaliderTitre: 'Dévalider la page ?', devaliderMessage: 'L’horodatage sera effacé et la page pourra de nouveau être modifiée.' } }
};

/* Boutons « Enregistrer » du livret PAA (pages 9 à 14 du PDF stagiaire) : mêmes mécanismes que les validations ci-dessus (modale de confirmation, verrou, horodatage,
   bouton « Déverrouiller » du responsable pédagogique). Une zone = le bloc data-val="save-<zone>" qui porte le bouton. Clé de verrou et d'horodatage : save-<zone>.
   Pages 9 à 13 : seul le stagiaire enregistre (le RP voit le bouton inactif et peut déverrouiller) ; page 14 : stagiaire et RP (la page porte la zone du RP). */
['paa7', 'paa8', 'paa9', 'paa10-gpt', 'paa10-service', 'paa10-synthese', 'paa12-entretiens', 'paa12-observation', 'paa14'].forEach((z) => {
  VALIDATIONS['save-' + z] = {
    nav: 'paa', apres: null, app: false, horodate: true, objet: 'Saisie', valideurs: z === 'paa14' ? undefined : ['stagiaire'],
    libelle: ['Enregistrer', 'Enregistré', 'Enregistré', 'Enregistrer'], mention: 'Enregistré le {d}.',
    textes: { titre: 'Enregistrer ?', message: 'La saisie sera horodatée et verrouillée : seul le responsable pédagogique pourra la déverrouiller.', ok: 'Enregistrer',
              deverrouiller: 'Déverrouiller cette zone ?\nElle pourra de nouveau être modifiée puis enregistrée par l’officier-élève. L\'horodatage sera effacé.' }
  };
});

/* Champs non exigés selon le rôle qui enregistre (data-k) : page 14 du PAA, la validation du responsable pédagogique (grade, prénom et nom) n'est pas exigée de l'officier-élève */
VALIDATIONS['save-paa14'].sansObligation = { stagiaire: ['val-prenom-nom', 'val-grade'] };

/* Autodiagnostique, bilan de compétences et PAA : l'obligation de remplir les champs est retirée (31/12/2026). On peut valider ou enregistrer même avec des champs vides ;
   les autres contrôles (rôle, ordre des validations, confirmation, verrou et horodatage) restent. Les autres rubriques gardent le contrôle « Champs à compléter ». */
['n1-app', 'n3-app'].concat(Object.keys(VALIDATIONS).filter((k) => k.indexOf('save-') === 0)).forEach((k) => { VALIDATIONS[k].sansControleChamps = true; });

/* Rôle autorisé à saisir et valider ? (VALIDATIONS[k].roles absent = tous) */
const roleAutorise = (v) => !v.roles || v.roles.includes(ROLE);

/* Verrou de page : bouton et code supprimés le 29/12/2026. Les clés locks['page-<id>'] et stamps['page-<id>'] d'une ancienne sauvegarde restent dans le JSON, sans effet. */
function champVerrouille(el, page) {
  if (LF.lectureSeule(page.dataset.nav, ROLE)) return true; // rubrique consultable seulement (Manière de servir chez l'officier-élève)
  if (page.id === 'paa14' && Livret.locks['paa-mentor']) return true; // anciennes sauvegardes : page 14 validée avant le remplacement par « Enregistrer »
  const bloc = el.closest('[data-val]');
  if (bloc) {
    const v = VALIDATIONS[bloc.dataset.val];
    return !!Livret.locks[bloc.dataset.val] || !!(v && v.apres && !Livret.locks[v.apres]) || !!(v && !roleAutorise(v)) || !!(v && v.saisie && !v.saisie.includes(ROLE)); // 'saisie' : rôles qui remplissent la grille (les autres rôles autorisés la consultent)
  }
  const kApp = Object.keys(VALIDATIONS).find((k) => VALIDATIONS[k].app && VALIDATIONS[k].nav === page.dataset.nav);
  return !!(kApp && Livret.locks[kApp]);
}

['input', 'change'].forEach((t) => stage.addEventListener(t, (ev) => { const m = ev.target.closest && ev.target.closest('.champ-manquant'); if (m) m.classList.remove('champ-manquant'); }));

function appliquerVerrous() {
  majInvitePhoto();
  Array.from(stage.children).forEach((pg) => {
    if (pg.dataset.kind !== 'page' && !pg.querySelector('[data-val]')) return; // la 2e de couverture porte la fiche du stagiaire
    $$(CHAMPS, pg).forEach((e) => {
      const oui = champVerrouille(e, pg);
      if (e.matches('input, select')) e.disabled = oui;
      else { e.classList.toggle('is-locked', oui); if (oui) e.setAttribute('aria-readonly', 'true'); else e.removeAttribute('aria-readonly'); }
    });
    // Import de photo : verrouillé avec le bloc qui le porte
    $$('[data-photo-in]', pg).forEach((e) => {
      const oui = champVerrouille(e, pg);
      e.disabled = oui;
      if (e.hasAttribute('data-photo-in')) e.closest('[data-photo-btn]').classList.toggle('is-locked', oui);
    });
  });
  $$('[data-validate]').forEach((b) => {
    const k = b.dataset.validate;
    const v = VALIDATIONS[k];
    const verrou = !!Livret.locks[k];
    const attente = !verrou && !!(v.apres && !Livret.locks[v.apres]);
    // Validation à bascule : le bouton reste actif pour le responsable pédagogique (un clic dévalide)
    const bascule = !!v.bascule && ROLE === 'rp';
    // 'valideurs' : seuls ces rôles valident ; les autres attendent (le RP dévalide via la bascule une fois la page validée)
    const nonValideur = !verrou && !!v.valideurs && !v.valideurs.includes(ROLE);
    b.disabled = (verrou && !bascule) || attente || nonValideur || (!verrou && !!v.pret && !v.pret()); // 'pret' : conditions de la validation (synthèse : 16 évaluations)
    b.hidden = !roleAutorise(v) || (!!v.heritage && !verrou); // validation réservée à certains rôles (fiche : stagiaire et RP) ; 'heritage' : bouton retiré du livret, visible seulement pour une ancienne validation à dévalider
    // libelle[2] (facultatif) : texte du bouton validé quand le rôle ne peut pas dévalider (sinon libelle[1])
    const lab = $('img', b) ? $('span', b) : b; // bouton avec icône (Enregistrer) : seul le libellé change
    lab.textContent = verrou ? (bascule ? v.libelle[1] : (v.libelle[2] || v.libelle[1])) : (attente || nonValideur) ? (v.libelle[3] || 'En attente de la validation de l’officier-élève') : v.libelle[0];
    if (v.bascule) b.setAttribute('aria-pressed', verrou ? 'true' : 'false');
  });
  poserBadges();
  majHorodatages();
}

/* Date et heure (heure et minute) d'un horodatage ISO ; date seule pour une ancienne validation sans heure */
function formatHorodatage(iso) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso.split('-').reverse().join('/');
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

/* Mention imprimée « Évaluation validée par le stagiaire le ... à ... » et bouton de déverrouillage (rôle responsable pédagogique) */
function majHorodatages() {
  $$('[data-stamp]').forEach((p) => {
    const k = p.dataset.stamp;
    const verrou = !!Livret.locks[k];
    const quand = verrou ? formatHorodatage(Livret.stamps[k]) : '';
    const qui = (VALIDATIONS[k] && VALIDATIONS[k].qui) || 'l’officier-élève';
    const objet = (VALIDATIONS[k] && VALIDATIONS[k].objet) || 'Évaluation';
    const heritage = !!(VALIDATIONS[k] && VALIDATIONS[k].heritage); // plus de validation proposée : aucune mention « non validée » tant qu'il n'y a pas d'ancienne validation
    const mention = VALIDATIONS[k] && VALIDATIONS[k].mention; // zones « Enregistrer » : « Enregistré le ... », rien tant que la zone n'est pas enregistrée
    p.textContent = mention
      ? (verrou ? mention.replace('{d}', quand) : '')
      : verrou
        ? objet + ' validée par ' + qui + (quand ? (VALIDATIONS[k] && VALIDATIONS[k].deuxLignes ? '\nle ' : ' le ') + quand : '') + '.'
        : (heritage ? '' : objet + ' non validée par ' + qui + '.');
    const carte = p.closest('.val-eval') || p.closest('[data-val]');
    if (carte) carte.classList.toggle('is-validated', $$('[data-stamp]', carte).some((x) => !!Livret.locks[x.dataset.stamp]));
  });
  $$('[data-unlock]').forEach((b) => {
    const k = b.dataset.unlock;
    // Visible pour le responsable pédagogique tant que l'évaluation est validée (donc verrouillée)
    b.hidden = !(ROLE === 'rp' && Livret.locks[k]);
  });
}

/* Message modal (remplace window.alert) : <dialog> natif, jamais imprimé */
function showAlert(message) {
  let dlg = $('#alertDialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'alertDialog';
    dlg.className = 'xd chrome xd-alert';
    dlg.innerHTML = '<div class="xd-in"><p class="xd-msg"></p><button type="button" class="xd-go">OK</button></div>';
    $('.xd-go', dlg).addEventListener('click', () => dlg.close());
    document.body.appendChild(dlg);
  }
  $('.xd-msg', dlg).textContent = message;
  dlg.showModal();
}

/* Confirmation modale (remplace window.confirm) : <dialog> natif, jamais imprimé (.chrome).
   showModal() : focus piégé, reste de la page inerte, Échap ferme. Résout true (bouton de validation)
   ou false (Annuler, Échap, clic sur le voile). Le focus initial est sur « Annuler » (action la plus sûre). */
function confirmer(titre, message, libelleOk) {
  return new Promise((resolve) => {
    if ($('#confirmDialog')) { resolve(false); return; } // une seule confirmation à la fois
    const opener = document.activeElement;
    const dlg = document.createElement('dialog');
    dlg.id = 'confirmDialog';
    dlg.className = 'xd chrome xd-alert xd-confirm';
    dlg.setAttribute('aria-labelledby', 'confirmTitle');
    dlg.setAttribute('aria-describedby', 'confirmMsg');
    dlg.innerHTML = '<div class="xd-in"><h2 class="xd-title" id="confirmTitle"></h2><p class="xd-msg" id="confirmMsg"></p>' +
      '<div class="xd-actions"><button type="button" class="xd-cancel">Annuler</button><button type="button" class="xd-go"></button></div></div>';
    $('#confirmTitle', dlg).textContent = titre;
    $('#confirmMsg', dlg).textContent = message;
    const ok = $('.xd-go', dlg);
    ok.textContent = libelleOk;
    const annuler = $('.xd-cancel', dlg);
    let reponse = false;
    ok.addEventListener('click', () => { reponse = true; dlg.close(); });
    annuler.addEventListener('click', () => dlg.close());
    // Clic sur le voile (::backdrop) : annule, sauf glissement de sélection parti de l'intérieur de la modale
    let appuiVoile = false;
    dlg.addEventListener('mousedown', (e) => { appuiVoile = e.target === dlg; });
    dlg.addEventListener('click', (e) => { if (appuiVoile && e.target === dlg) dlg.close(); appuiVoile = false; });
    dlg.addEventListener('close', () => {
      dlg.remove();
      if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus();
      resolve(reponse);
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    annuler.focus();
  });
}

/* ---------- Champs obligatoires (29/12/2026) ----------
   Valider ou enregistrer exige que tous les champs de la zone soient complétés (texte : « Sans objet » accepté ; dates, notes, choix de niveau, listes et photo : jamais remplaçables).
   Périmètre : les blocs data-val de la clé, plus, pour une validation de rubrique (app), tous les champs des pages de la rubrique. Synthèse pour la commission : contrôle propre (16 évaluations).
   L'enregistrement automatique des brouillons n'est pas concerné : seul le clic sur Valider ou Enregistrer contrôle. */
function perimetreChamps(k) {
  const v = VALIDATIONS[k];
  const els = new Set();
  $$('[data-val="' + k + '"]').forEach((b) => $$(CHAMPS, b).forEach((e) => els.add(e)));
  if (v.app) Array.from(stage.children).forEach((pg) => { if (pg.dataset.kind === 'page' && pg.dataset.nav === v.nav) $$(CHAMPS, pg).forEach((e) => els.add(e)); });
  return Array.from(els);
}
const nettoyerLibelle = (t) => {
  const s = String(t || '').replace(/\s+/g, ' ').replace(/\s*:\s*$/, '').trim();
  return s.length > 110 ? s.slice(0, 110).replace(/\s+\S*$/, '') + '…' : s;
};
/* Libellé lisible d'un champ : étiquette de la ligne ou du bloc, à défaut aria-label ou texte indicatif */
function libelleChamp(e) {
  const l = libelleBrut(e);
  if (l !== 'Références') return l;
  const prec = e.closest('.f') && e.closest('.f').previousElementSibling; // PAA 2/6 : « Références » de chaque rubrique (référentiels, notes de service, fiches de poste)
  const ps = prec && $('span', prec);
  return ps ? nettoyerLibelle('Références (' + ps.textContent.trim().toLowerCase() + ')') : l;
}
function libelleBrut(e) {
  const ligne = e.closest('tr');
  const ctx = (sel) => { const n = e.closest(sel); return n ? n : null; };
  if (e.type === 'radio') {
    const c = ligne && $('th, td', ligne);
    const f = ctx('.f');
    const f1 = f && $('span, label, b', f);
    return nettoyerLibelle((c && c.textContent) || (f1 && f1.textContent) || e.getAttribute('aria-label'));
  }
  const al = e.getAttribute('aria-label');
  if (al) return nettoyerLibelle(al);
  if (e.matches('td') && ligne) { const c = $('th, td', ligne); return nettoyerLibelle((c ? c.textContent : '') + ' : actions envisagées'); }
  const f = ctx('.f');
  const f1 = f && $('span', f);
  if (f1 && f1.textContent.trim()) return nettoyerLibelle(f1.textContent);
  const b = ctx('.blk');
  const bt = b && $('.bt', b);
  if (bt) return nettoyerLibelle(bt.firstChild ? bt.firstChild.textContent || bt.textContent : bt.textContent);
  const ph = e.getAttribute('data-ph');
  if (ph) return nettoyerLibelle(ph);
  const lab = $('.t, .tt', e.closest('.page') || document);
  return nettoyerLibelle(e.dataset.k || (lab && lab.textContent) || 'Champ');
}
const photoPresente = () => {
  const img = $('img[data-photo-stagiaire]', Livret.pages.cv2 || document);
  return !!Livret.photo || !!(img && img.dataset.generique && img.getAttribute('src') !== img.dataset.generique && img.complete && img.naturalWidth > 0);
};
/* Champs à compléter pour la clé k, dans l'ordre de la page : [{ e, lib, strict }] ; strict = « Sans objet » impossible */
function champsManquants(k) {
  const v = VALIDATIONS[k];
  if (!v) return [];
  const sans = (v.sansObligation && v.sansObligation[ROLE]) || [];
  const manques = [];
  const groupes = new Map();
  perimetreChamps(k).forEach((e) => {
    if (e.type === 'checkbox' || e.closest('[hidden]') || sans.includes(e.dataset.k)) return;
    if (e.type === 'radio') {
      const g = e.name || e.dataset.k || '';
      if (!groupes.has(g)) groupes.set(g, []);
      groupes.get(g).push(e);
      return;
    }
    if (readEl(e) === '' || readEl(e) === false) manques.push({ e, lib: libelleChamp(e), strict: e.matches('input[type="date"], select, .lv, .ct-nt') });
  });
  groupes.forEach((g) => { if (!g.some((r) => r.checked)) manques.push({ e: g[0], lib: libelleChamp(g[0]), strict: true }); });
  // Photo d'identité : exigée en mode Livret ; masquée (donc non exigée) en mode Web, où l'officier-élève n'a aucun moyen de l'importer
  if (k === 'n0-app' && !modeWeb() && !photoPresente()) manques.push({ e: $('[data-photo-btn]', Livret.pages.cv2) || Livret.pages.cv2, lib: 'Photo d’identité (bouton « Importer »)', strict: true });
  manques.sort((a, b) => (a.e === b.e ? 0 : a.e.compareDocumentPosition(b.e) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  return manques;
}
const cibleMarque = (e) => (e.type === 'radio' ? e.closest('tr, .f, .opts') || e : e);
function effacerMarques() { $$('.champ-manquant').forEach((n) => n.classList.remove('champ-manquant')); }
/* Va sur le premier champ manquant : page, défilement, focus */
function allerSurChamp(e) {
  const pg = e.closest('.page') || e;
  if (pg.id && Livret.courant !== pg.id) allerA(pg.id);
  setTimeout(() => {
    try { e.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (x) { /* sans effet */ }
    if (typeof e.focus === 'function' && !e.matches('label, section, div.fp-ph')) { try { e.focus({ preventScroll: true }); } catch (x) { /* sans effet */ } }
  }, 120);
}
/* Fenêtre « Champs à compléter » (vouvoiement) : liste des manques, rappel de « Sans objet ». Un seul bouton ; à la fermeture, retour sur le premier champ. */
function afficherManques(k, manques) {
  return new Promise((resolve) => {
    if ($('#manquesDialog')) { resolve(); return; }
    effacerMarques();
    manques.forEach((m) => cibleMarque(m.e).classList.add('champ-manquant'));
    const verbe = k.indexOf('save-') === 0 ? 'enregistrer' : 'valider';
    const dlg = document.createElement('dialog');
    dlg.id = 'manquesDialog';
    dlg.className = 'xd chrome xd-alert xd-manques';
    dlg.setAttribute('aria-labelledby', 'manquesTitle');
    dlg.setAttribute('aria-describedby', 'manquesMsg');
    const inn = document.createElement('div'); inn.className = 'xd-in';
    const h = document.createElement('h2'); h.className = 'xd-title'; h.id = 'manquesTitle'; h.textContent = 'Champs à compléter';
    const p = document.createElement('p'); p.className = 'xd-msg'; p.id = 'manquesMsg';
    p.textContent = 'Tous les champs doivent être complétés avant de ' + verbe + '. Il reste ' + manques.length + ' champ' + (manques.length > 1 ? 's' : '') + ' à renseigner :';
    const ul = document.createElement('ul'); ul.className = 'xd-liste';
    manques.slice(0, 10).forEach((m) => { const li = document.createElement('li'); li.textContent = m.lib; ul.appendChild(li); });
    if (manques.length > 10) { const li = document.createElement('li'); li.textContent = '… et ' + (manques.length - 10) + ' autre' + (manques.length - 10 > 1 ? 's' : '') + '.'; ul.appendChild(li); }
    const so = document.createElement('p'); so.className = 'xd-msg';
    so.textContent = 'Si un champ ne vous concerne pas, notez « Sans objet ».' + (manques.some((m) => m.strict) ? ' Les dates, les notes, les choix de niveau, les listes et la photo ne peuvent pas être remplacés par « Sans objet » : ils doivent toujours être renseignés.' : '');
    const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'xd-go'; ok.textContent = 'Compléter';
    inn.append(h, p, ul, so, ok); dlg.appendChild(inn);
    ok.addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => { dlg.remove(); allerSurChamp(manques[0].e); resolve(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    ok.focus();
  });
}

async function valider(k) {
  const v = VALIDATIONS[k];
  if (!v) return;
  if (Livret.locks[k]) { if (v.bascule) await devalider(k); return; }
  if (v.valideurs && !v.valideurs.includes(ROLE)) return;
  if (v.apres && !Livret.locks[v.apres]) { showAlert('La validation de l’officier-élève doit être effectuée avant la validation du responsable pédagogique.'); return; }
  const bloc = $('[data-val="' + k + '"]');
  if (!bloc) return;
  if (v.horodate) {
    // Fiche Identité en mode Web : la photo n'y est pas visible ; la validation est refusée tant qu'elle manque (à ajouter en mode Livret)
    if (k === 'n0-app' && modeWeb() && !photoPresente()) { showAlert('Ajoutez d’abord votre photo en mode Livret.'); return; }
    if (k !== 'synthese-rp' && !v.sansControleChamps) { // synthèse pour la commission : contrôle propre (16 évaluations) ; autodiagnostique, bilan et PAA : champs non obligatoires
      const manques = champsManquants(k);
      if (manques.length) { await afficherManques(k, manques); return; }
    }
    const erreur = v.controle ? v.controle() : '';
    if (erreur) { showAlert(erreur); return; }
    if (v.textes) {
      if (!(await confirmer(v.textes.titre, v.textes.message, v.textes.ok || 'Valider')) || Livret.locks[k]) return;
      Livret.locks[k] = true;
      Livret.stamps[k] = new Date().toISOString();
      appliquerVerrous();
      scheduleSave();
      return;
    }
    const oui = await confirmer(k === 'mds-rp' ? 'Valider cette évaluation ?' : 'Valider mon évaluation ?', v.bascule
      ? 'Elle sera horodatée et verrouillée : vous pourrez la dévalider en cliquant de nouveau sur le bouton.'
      : 'Elle sera horodatée et verrouillée : seul le responsable pédagogique pourra la déverrouiller.', 'Valider');
    if (!oui || Livret.locks[k]) return;
    Livret.locks[k] = true;
    Livret.stamps[k] = new Date().toISOString();
    appliquerVerrous();
    scheduleSave();
    return;
  }
  const ck = $('input[type="checkbox"]', bloc);
  const nom = $('[data-k$="-nom"]', bloc);
  const date = $('input[type="date"]', bloc);
  if (!ck || !ck.checked) { showAlert('Cochez la case d\'attestation avant de valider.'); return; }
  if (!nom || texteDe(nom).trim() === '') { showAlert('Renseignez le nom et le prénom avant de valider.'); return; }
  if (!date || !date.value) { showAlert('Renseignez la date avant de valider.'); return; }
  Livret.locks[k] = true;
  appliquerVerrous();
  scheduleSave();
}

/* Dévalidation d'une validation à bascule (manière de servir) : même bouton que la validation, réservé au rôle
   responsable pédagogique, confirmation en modale ; l'horodatage est effacé et la saisie redevient possible. */
async function devalider(k) {
  const v = VALIDATIONS[k];
  if (ROLE !== 'rp' || !v || !v.bascule || !Livret.locks[k]) return;
  const t = v.textes || {};
  const oui = await confirmer(t.devaliderTitre || 'Dévalider l’évaluation ?', t.devaliderMessage || 'L’horodatage sera effacé et la saisie pourra de nouveau être modifiée.', 'Dévalider');
  if (!oui || !Livret.locks[k]) return;
  delete Livret.locks[k];
  delete Livret.stamps[k];
  appliquerVerrous();
  scheduleSave();
}

/* Déverrouillage d'une validation stagiaire horodatée : réservé au rôle responsable pédagogique,
   possible tant que l'évaluation est validée. Contrôle d'ergonomie côté navigateur (comme le choix du rôle), pas une sécurité. */
async function deverrouiller(k) {
  const v = VALIDATIONS[k];
  if (ROLE !== 'rp' || !v || !v.horodate || !Livret.locks[k]) return;
  // Modale du livret (confirmer) : textes.deverrouiller = « titre\nmessage » (1re ligne = titre)
  const texte = (v.textes && v.textes.deverrouiller) || 'Déverrouiller l\'évaluation de l’officier-élève ?\nL\'horodatage sera effacé et l’officier-élève pourra de nouveau modifier puis valider son évaluation.';
  const i = texte.indexOf('\n');
  const oui = await confirmer(i < 0 ? texte : texte.slice(0, i), i < 0 ? 'L’horodatage sera effacé.' : texte.slice(i + 1), 'Déverrouiller');
  if (!oui || !Livret.locks[k]) return;
  delete Livret.locks[k];
  delete Livret.stamps[k];
  appliquerVerrous();
  scheduleSave();
}

/* ---------- Avancement des items (barre latérale) ---------- */
const pagesDe = (nav) => Livret.all.filter((id) => navKey(id) === nav).map((id) => Livret.pages[id]);
const radiosCoches = (nav) => {
  const noms = new Set();
  pagesDe(nav).forEach((pg) => $$('input[type="radio"]:checked', pg).forEach((r) => noms.add(r.name)));
  return noms.size;
};

/* Critère de réalisation, toujours automatique : validation réelle (verrou), pièce MSP déposée, réponse saisie,
   ou lien externe (FOAD ENASIS) cliqué (clé done, posée par sortieLivret). Les autres items n'ont pas de critère :
   ils restent « À faire ». Une ancienne clé done d'un tel item (cochée à la main avant) est ignorée. */
function itemFait(it) {
  switch (it.id) {
    case 'identite': return !!Livret.locks['n0-app']; // fiche de l'officier validée
    case 'autodiag': return !!Livret.locks['n1-app'];
    case 'bilan': return !!Livret.locks['n3-app'];
    case 'msp': return LF.read(LF.key('msp_pj_nom')) !== null;
    case 'entretien': return radiosCoches('entretien') > 0;
    case 'mds': return !!Livret.locks['mds-rp'];
    case 'paa': return !!Livret.locks['save-paa14'] || !!Livret.locks['paa-mentor']; // « Enregistrer » de la dernière page (verrou save-paa14) ; anciennes sauvegardes : validation « paa-mentor » toujours prise en compte
    case 'contrat': return !!Livret.locks['contrat-rp'];
    default:
      // formations FOAD ENASIS : réalisée seulement une fois le badge déposé (menu, pastille, « Votre parcours » et Synthèse) ; le clic sur le lien n'enregistre que « Formation consultée » (clé done)
      if (/^foad-/.test(it.id)) return !!Livret.badges[it.id];
      return !!(it.url && Livret.done[it.id]);
  }
}

function majProgression() {
  let total = 0;
  let faits = 0;
  LF.ITEMS.forEach((it) => {
    if (it.id === 'synthese') return; // la Synthèse n'a pas de critère de réalisation : hors du pourcentage
    const bloc = $('.mg[data-group="' + it.id + '"]');
    if (!bloc || !bloc.dataset.accessible || LF.lectureSeule(it.id, ROLE)) return; // lecture seule : rien à réaliser, le cadenas reste
    const fait = itemFait(it);
    total++;
    if (fait) faits++;
    bloc.classList.toggle('done', fait);
  });
  const pct = total ? Math.round(faits / total * 100) : 0;
  $('#progPct').textContent = pct + '\u00a0%';
  $('#progFill').style.width = pct + '%';
  $('#progBar').setAttribute('aria-valuenow', String(pct));
  $('#progFait').textContent = faits;
  $('#progAFaire').textContent = total - faits;
  // Synthèse : état recalculé à chaque changement (la page n'est pas forcément affichée)
  renderSynthese();
}

/* Bouton « Quitter le livret » (FOAD ENASIS) : une fois cliqué, l'item est marqué réalisé (pastille du menu verte,
   clé done du JSON du stagiaire) et le bouton passe au vert. */
function majLiensExternes() {
  $$('a[data-ext-link]').forEach((a) => {
    const id = a.dataset.extLink;
    if (!$('.badge-row[data-badge-zone="' + id + '"]')) { a.classList.toggle('is-visited', !!Livret.done[id]); return; }
    // Page FOAD avec zone de badge : bouton vert « Formation achevée le jj/mm/aaaa à hh:mm » (date du dépôt) seulement quand le badge est déposé
    a.classList.remove('is-visited');
    const fini = !!Livret.badges[id];
    a.classList.toggle('is-finished', fini);
    const lib = $('span', a);
    if (!lib) return;
    if (!lib.dataset.libelle) lib.dataset.libelle = lib.textContent;
    const quand = fini ? formatHorodatage(Livret.stamps['badge-' + id]) : '';
    lib.textContent = fini ? 'Formation achevée' + (quand ? ' le ' + quand : '') : lib.dataset.libelle;
  });
  // Pages FOAD ENASIS : capture grisée une fois le lien ouvert, horodatage (jj/mm/aaaa à hh:mm) sous le bouton ; l'horodatage ISO est dans stamps[id] du JSON
  $$('[data-ext-shot]').forEach((f) => f.classList.toggle('is-visited', !!Livret.done[f.dataset.extShot]));
  $$('[data-ext-fin]').forEach((p) => {
    p.textContent = ''; // plus utilisé : la ligne bleue (data-ext-stamp) porte « Formation achevée le ... » une fois le badge déposé (évite le doublon au PDF)
  });
  $$('[data-ext-stamp]').forEach((p) => {
    const id = p.dataset.extStamp;
    // Badge déposé : « Formation achevée le ... » (horodatage du dépôt) remplace « Formation consultée le ... » ; badge supprimé par le RP : « consultée » revient (horodatage du clic)
    const dep = Livret.badges[id] ? formatHorodatage(Livret.stamps['badge-' + id]) : '';
    const quand = Livret.done[id] && Livret.stamps[id] ? formatHorodatage(Livret.stamps[id]) : '';
    p.textContent = Livret.badges[id] ? 'Formation achevée' + (dep ? ' le ' + dep : '') : (quand ? 'Formation consultée le ' + quand : '');
  });
}

function sortieLivret(a) {
  const id = a.dataset.extLink;
  if (id === 'msp') ecrirePontMsp(); // avant tout contrôle : msp est rouvert à chaque clic
  if (!id || a.hidden || (Livret.done[id] && Livret.stamps[id])) return;
  if (/^foad-/.test(id) && ROLE !== 'stagiaire') return; // pages FOAD : seul le clic du stagiaire écrit l'horodatage « Formation consultée » ; RP et FORACC ouvrent le lien sans rien écrire (décision du 27/12/2026)
  Livret.done[id] = true;
  if (!Livret.stamps[id]) Livret.stamps[id] = new Date().toISOString(); // 1re ouverture (ou ancienne sauvegarde sans horodatage)
  majProgression();
  majLiensExternes();
  scheduleSave();
}

/* ---------- Synthèse du bilan de formation : tableau de bord (page imprimable) ----------
   Items suivis = items accessibles au rôle, hors la Synthèse elle-même (qui n'a pas de critère propre : elle rendrait 100 % inatteignable).
   Même calcul que « Votre parcours » du menu (majProgression) : % = items réalisés (itemFait) / items suivis.
   En tête : cercle de progression SVG (pathLength 100 : dasharray = pourcentage). Dessous : un bloc par activité, 2 par ligne,
   avec le titre (libellé du menu) et une case cochée si l'activité est réalisée. */
const itemsSuivis = () => LF.ITEMS.filter((it) => it.id !== 'synthese' && LF.canAccess(it.id, ROLE) && !LF.lectureSeule(it.id, ROLE));

const ICON_CASE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';

/* Avancement 0 à 100 % d'une rubrique (barre du tableau de bord). Règle, la même que celle de la pastille pour l'état « validé » (itemFait) :
   - rubrique validée (itemFait) : 100 % ;
   - FOAD ENASIS : 50 % lien consulté (clé done), 100 % badge déposé ; MSP : 100 % pièce jointe déposée, sinon 0 % ;
   - PAA : zones « Enregistrer » enregistrées sur 9 ; autodiagnostique et bilan de compétences : compétences cochées sur 7 ;
   - autres rubriques (identité, entretien, contrat, manière de servir) : champs renseignés sur champs de la rubrique (un groupe de boutons radio = 1 champ).
   Mesure la saisie, pas la qualité des réponses. Retourne { fait, total, pct }. */
const PAA_ZONES = ['paa7', 'paa8', 'paa9', 'paa10-gpt', 'paa10-service', 'paa10-synthese', 'paa12-entretiens', 'paa12-observation', 'paa14'];
function champsRenseignes(nav) {
  const groupes = new Map();
  let n = 0;
  pagesDe(nav).forEach((pg) => $$(CHAMPS, pg).forEach((e) => {
    if (e.matches('.lv, [readonly]')) return;
    const cle = e.type === 'radio' ? 'r:' + e.name : 'e:' + (n++);
    const rempli = e.type === 'radio' || e.type === 'checkbox' ? e.checked : String(readEl(e) || '').trim() !== '';
    groupes.set(cle, (groupes.get(cle) || false) || rempli);
  }));
  return { fait: Array.from(groupes.values()).filter(Boolean).length, total: groupes.size };
}
/* Profil sans la page d'une rubrique (Manière de servir hors RP) : même décompte que champsRenseignes, sur le HTML brut de la page et les saisies conservées (reserveArchivee) */
function champsRenseignesHorsPage(itemId) {
  const p = ((Livret.manifest && Livret.manifest.pages) || []).find((x) => x.item === itemId);
  const html = p && Livret.contenu && Livret.contenu[p.file];
  if (typeof html !== 'string') return { fait: 0, total: 0 };
  const t = document.createElement('template');
  t.innerHTML = html;
  const pg = t.content.querySelector('section.page');
  if (!pg) return { fait: 0, total: 0 };
  const groupes = new Map();
  let n = 0;
  $$(CHAMPS, pg).forEach((e, i) => {
    if (e.matches('.lv, [readonly]')) return;
    const cl = e.type === 'radio' ? 'r:' + e.name : 'e:' + (n++);
    const v = reserveArchivee[cle(pg, e, i)];
    groupes.set(cl, (groupes.get(cl) || false) || (v !== undefined && v !== '' && v !== false && String(v).trim() !== ''));
  });
  return { fait: Array.from(groupes.values()).filter(Boolean).length, total: groupes.size };
}
function progressionItem(it) {
  let fait = 0, total = 1;
  if (/^foad-/.test(it.id)) { fait = Livret.badges[it.id] ? 2 : (Livret.done[it.id] ? 1 : 0); total = 2; }
  else if (it.id === 'msp') { fait = itemFait(it) ? 1 : 0; total = 1; }
  else if (it.id === 'paa') { fait = PAA_ZONES.filter((z) => Livret.locks['save-' + z]).length; total = PAA_ZONES.length; }
  else if (it.id === 'autodiag' || it.id === 'bilan') { fait = radiosCoches(it.id); total = 7; }
  else if (!pagesDe(it.id).length) ({ fait, total } = champsRenseignesHorsPage(it.id)); // rubrique sans page dans ce profil
  else ({ fait, total } = champsRenseignes(it.id));
  const pct = itemFait(it) ? 100 : (total ? Math.min(99, Math.round(fait / total * 100)) : 0);
  return { fait: itemFait(it) ? total : fait, total, pct };
}

/* Répartition des niveaux A / ECA / NA cochés (autodiagnostique, bilan de compétences) : graphique en barres verticales du tableau de bord (comme le bilan RCH4) */
function repartitionNiveaux(nav) {
  const n = { A: 0, ECA: 0, NA: 0 };
  const vus = new Set();
  pagesDe(nav).forEach((pg) => $$('input[type="radio"]:checked', pg).forEach((r) => { if (!vus.has(r.name) && n[r.value] !== undefined) { vus.add(r.name); n[r.value]++; } }));
  return n;
}

/* ---------- Tableau de bord : sous-éléments de chaque rubrique (cases à cocher) ----------
   Lecture seule : tout est lu dans les saisies déjà enregistrées (jamais écrit). */

/* Champs d'une rubrique : Map clé (data-k, sans suffixe de niveau -A/-ECA/-NA des radios) -> renseigné ou non.
   Page présente dans le livret du rôle : lue dans le DOM ; page d'un autre rôle (Manière de servir) : HTML brut + saisies conservées (reserveArchivee). */
function champsRubrique(nav) {
  const liste = new Map();
  const noter = (e, rempli) => {
    const k = (e.dataset.k || '').replace(/-(A|ECA|NA)$/, '');
    if (k) liste.set(k, (liste.get(k) || false) || rempli);
  };
  const pages = pagesDe(nav);
  if (pages.length) {
    pages.forEach((pg) => $$(CHAMPS, pg).forEach((e) => {
      if (e.matches('.lv, [readonly]')) return;
      noter(e, e.type === 'radio' || e.type === 'checkbox' ? e.checked : String(readEl(e) || '').trim() !== '');
    }));
    return liste;
  }
  const p = ((Livret.manifest && Livret.manifest.pages) || []).find((x) => x.item === nav);
  const html = p && Livret.contenu && Livret.contenu[p.file];
  if (typeof html !== 'string') return liste;
  const t = document.createElement('template');
  t.innerHTML = html;
  const pg = t.content.querySelector('section.page');
  if (!pg) return liste;
  $$(CHAMPS, pg).forEach((e, i) => {
    if (e.matches('.lv, [readonly]')) return;
    const v = reserveArchivee[cle(pg, e, i)];
    noter(e, v !== undefined && v !== '' && v !== false && String(v).trim() !== '');
  });
  return liste;
}
const etatCase = (fait, total) => (total > 0 && fait === total ? 'ok' : fait > 0 ? 'part' : 'todo');
/* Sous-éléments (libellés demandés pour le tableau de bord) : [libellé, clés data-k de la page qui les composent] */
const SOUS_ELEMENTS = {
  identite: [['Identité', ['naissance', 'anciennete']], ['Situation', ['statut', 'sdis', 'centre']], ['Contact', ['tel', 'mail']], ['Formation', ['session', 'du', 'au']]],
  autodiag: [['Compétences transversales', ['t1', 't2', 't3', 't4']], ['Compétences spécifiques', ['a1', 'a2', 'a3']], ['Observations et plan d’action initial', ['obs']]],
  bilan: [['Compétences transversales', ['t1', 't2', 't3', 't4']], ['Compétences spécifiques', ['a1', 'a2', 'a3']], ['Bilan des compétences et plan d’action', ['obs']]],
  mds: [['Critères de la grille', ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']], ['Observation du RP', ['observation']]]
};
/* Zones « Enregistrer » du PAA par sous-élément (verrous save-<zone>). La zone « paa12-observation » n'a pas de case : elle ne compte que dans l'anneau. */
const PAA_SOUS = [['Bilan', ['paa7']], ['Analyse réglementaire', ['paa8', 'paa9']], ['Entretiens', ['paa10-gpt', 'paa10-service', 'paa10-synthese', 'paa12-entretiens']], ['Synthèse mentor', ['paa14']]];
function sousElements(it) {
  const mk = (lab, fait, total, det) => ({ lab, st: etatCase(fait, total), det: det !== undefined ? det : (total > 1 ? fait + '/' + total : '') });
  if (SOUS_ELEMENTS[it.id]) {
    const ch = champsRubrique(it.id);
    const valide = (it.id === 'autodiag' || it.id === 'bilan') && itemFait(it); // validation possible avec des champs vides : rubrique validée = sous-éléments terminés
    return SOUS_ELEMENTS[it.id].map(([lab, cles]) => {
      if (valide) return mk(lab, 1, 1);
      const presentes = cles.filter((k) => ch.has(k));
      return mk(lab, presentes.filter((k) => ch.get(k)).length, presentes.length);
    });
  }
  if (/^foad-/.test(it.id)) return [mk('Portail Enasis', Livret.done[it.id] ? 1 : 0, 1, Livret.done[it.id] ? 'consulté' : ''), mk('Badge', Livret.badges[it.id] ? 1 : 0, 1, Livret.badges[it.id] ? 'déposé' : '')];
  if (it.id === 'msp') { const f = itemFait(it); return [mk('Compte-rendu', f ? 1 : 0, 1, f ? 'déposé' : '')]; }
  if (it.id === 'entretien') {
    const ch = champsRubrique('entretien');
    const sat = ch.get('note-satisfaisant'), non = ch.get('note-non-satisfaisant');
    return [mk('Note de l’entretien', sat || non ? 1 : 0, 1, sat ? 'satisfaisant' : non ? 'non satisfaisant' : '')];
  }
  if (it.id === 'paa') return PAA_SOUS.map(([lab, zones]) => mk(lab, zones.filter((z) => Livret.locks['save-' + z]).length, zones.length));
  return [];
}
/* Contrat : note globale et moyennes par critère /20, recalculées comme majContrat (notes saisies seulement ; null = pas encore calculée) */
function notesContrat() {
  const notes = ['contrat', 'contrat2'].flatMap((id) => Livret.pages[id] ? $$('.ct-nt', Livret.pages[id]) : []);
  const note = (d, c) => { const i = notes.find((n) => n.dataset.d === String(d) && n.dataset.c === String(c)); const v = i ? ctLire(i.value) : null; return v === null || isNaN(v) ? null : v; };
  const dm = [0, 1, 2, 3, 4].map((d) => ctMoy([0, 1, 2, 3].map((c) => note(d, c))));
  return { global: ctMoy(dm), criteres: [0, 1, 2, 3].map((c) => ctMoy([0, 1, 2, 3, 4].map((d) => note(d, c)))) };
}
const CT_CRITERES = ['Degrés de satisfaction générale', 'Montée en compétences factuelles', 'Utilité cible dans son emploi', 'Utilité cible pour son SDIS'];
const CT_COUL = { ex: ['#0f6b46', '#1e9e6a', '#fff'], ts: ['#3fae78', '#cfeedd', '#14633f'], sa: ['#e3b800', '#fff1b0', '#6b5600'], aa: ['#f0932b', '#ffe7bf', '#8a4b00'], nc: ['#d9334a', '#f7cfd3', '#8e1020'] }; // [couleur du palier, fond de la note, texte]

function elt(tag, cls, txt) { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; }
function ligneCase(s) {
  const li = elt('li', 'db-sr ' + s.st);
  li.appendChild(elt('span', 'db-ck ' + s.st));
  if (s.st === 'ok') li.firstChild.innerHTML = ICON_CASE;
  else if (s.st === 'part') li.firstChild.appendChild(elt('i'));
  li.appendChild(elt('span', 'db-sl', s.lab));
  // Pas de compteur (0/2, 0/4...) à droite de chaque élément : retiré le 31/12/2026 (s.det reste calculé par mk mais n'est plus affiché)
  li.setAttribute('aria-label', s.lab + ' : ' + (s.st === 'ok' ? 'terminé' : s.st === 'part' ? 'en cours' : 'à faire'));
  return li;
}
function colonnesNiveaux(r, total = 7, unite = 'compétences') { // répartition A / ECA / NA (7 compétences par défaut ; MSP : notations évaluées) : 3 colonnes verticales proportionnelles, avec décompte (comme le bilan RCH4, sans « sans objet »)
  const g = elt('div', 'db-chart');
  g.setAttribute('role', 'img');
  g.setAttribute('aria-label', 'Répartition des niveaux : ' + r.A + ' acquis, ' + r.ECA + ' en cours d’acquisition, ' + r.NA + ' non acquis, sur ' + total + ' ' + unite);
  [['A', 'n-a', 'Acquis'], ['ECA', 'n-eca', 'En cours d’acquisition'], ['NA', 'n-na', 'Non acquis']].forEach(([n, c, titre]) => {
    const col = elt('div', 'db-cc ' + c);
    col.title = titre;
    col.appendChild(elt('b', '', String(r[n])));
    const vb = elt('span', 'db-vb'); const i = elt('i'); i.style.height = Math.round(r[n] / (total || 1) * 100) + '%'; vb.appendChild(i);
    col.appendChild(vb);
    col.appendChild(elt('em', '', n));
    g.appendChild(col);
  });
  return g;
}
/* ---------- Bilan MSP (dossier msp) dans le bloc « Mise en situation professionnelle » de la Synthèse ----------
   Source : sauvegardes automatiques du Concepteur MSP, dans le localStorage du MÊME navigateur et du MÊME profil
   (clé concepteur_msp.autosave.<formation>.<code>.<NOM Prénom>, contenu v2 { enregistreLe, saisies[] } ou v1 { donnees }).
   Même règle que la fiche « Bilan » de msp (js/synthese.js) : MSP validées seulement, 8 au plus, quatre lignes par MSP (non évaluée = NE).
   Le RP fige les chiffres dans le livret (Livret.mspBilan, JSON du livret) avec le bouton « Actualiser depuis les MSP » ; tous les profils lisent cette copie.
   Repli : import du JSON « Synthèse » exporté par le Concepteur MSP. Rien n'est jamais écrit dans le stockage de msp. */
const PREFIXE_MSP = 'concepteur_msp.autosave.';
const PREFIXE_BILAN_MSP = 'concepteur_msp.bilan.';
const FORMATION_MSP = 'ODG';
const MSP_MAX = 8;
let mspMsg = null; // message affiché sous le bloc : { t, err, importer }

const idMsp = () => LF.agentMspId(AGENT);
const entierBorne = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);

function mspBilanValide(o) { // copie enregistrée ou importée : données non fiables, uniquement des nombres bornés et une date
  if (!o || typeof o !== 'object') return null;
  const b = { n: entierBorne(o.n, MSP_MAX), A: entierBorne(o.A, 64), ECA: entierBorne(o.ECA, 64), NA: entierBorne(o.NA, 64), NE: entierBorne(o.NE, 64) };
  if (Object.values(b).some((v) => v === null)) return null;
  if (typeof o.le !== 'string' || o.le.length > 40 || isNaN(Date.parse(o.le))) return null;
  b.le = o.le;
  b.source = o.source === 'json' ? 'json' : 'msp';
  b.code = typeof o.code === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(o.code) ? o.code : '';
  b.lignes = lignesMspValides(o.lignes);
  return b;
}

/* Détail MSP par MSP (page « Mise en situation professionnelle », même forme que la fiche « Bilan MSP » de msp) : données non fiables, texte brut seulement,
   huit lignes au plus, quatre niveaux A / ECA / NA / NE par ligne ; affichées en textContent (jamais en HTML). */
const NIVEAUX_MSP = ['A', 'ECA', 'NA', 'NE'];
const COMPLEXITES_MSP = ['simple', 'derivee', 'complexe'];
const texteCourt = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
function lignesMspValides(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, MSP_MAX).filter((l) => l && typeof l === 'object' && Array.isArray(l.niv)).map((l) => ({
    n: texteCourt(String(l.n === undefined ? '' : l.n), 10),
    titre: texteCourt(l.titre, 160),
    cx: COMPLEXITES_MSP.indexOf(l.cx) >= 0 ? l.cx : '',
    niv: [0, 1, 2, 3].map((i) => (NIVEAUX_MSP.indexOf(l.niv[i]) >= 0 ? l.niv[i] : 'NE')),
    obs: texteCourt(l.obs, 600),
    foracc: texteCourt(l.foracc, 100),
    role: l.role === 'FORACC' || l.role === 'RP' ? l.role : ''
  }));
}

/* Comptage d'une liste de MSP : niveaux = tableau de 4 niveaux par MSP validée */
function totauxMsp(listeNiveaux) {
  const c = { n: 0, A: 0, ECA: 0, NA: 0, NE: 0 };
  listeNiveaux.slice(0, MSP_MAX).forEach((niv) => {
    c.n++;
    [0, 1, 2, 3].forEach((i) => { const v = niv[i]; c[v === 'A' || v === 'ECA' || v === 'NA' ? v : 'NE']++; });
  });
  return c;
}

/* Lecture du stockage de msp pour l'officier-élève du livret : retourne { bilan } ou { raison } */
function lireBilanMsp() {
  const id = idMsp().normalize('NFC');
  let meilleure = null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k.indexOf(PREFIXE_MSP) !== 0) continue;
      const reste = k.slice(PREFIXE_MSP.length);
      const p1 = reste.indexOf('.'), p2 = reste.indexOf('.', p1 + 1);
      if (p1 < 0 || p2 < 0 || reste.slice(0, p1) !== FORMATION_MSP || reste.slice(p1 + 1, p2) !== LF.PROMO.code || reste.slice(p2 + 1).normalize('NFC').toLocaleUpperCase('fr-FR') !== id.toLocaleUpperCase('fr-FR')) continue;
      let d;
      try { d = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
      if (!d || typeof d !== 'object') continue;
      const quand = Date.parse(d.enregistreLe) || 0;
      if (!meilleure || quand > meilleure.quand) meilleure = { k, d, quand, code: reste.slice(p1 + 1, p2) };
    }
  } catch (e) { return { raison: 'Le stockage du navigateur est inaccessible : actualisation impossible.' }; }
  /* Instantané publié par msp (msp/js/bilan-livret.js) : mêmes règles que la fiche « Bilan MSP », avec le détail de chaque MSP ; prioritaire sur la sauvegarde automatique */
  try {
    const inst = JSON.parse(localStorage.getItem(PREFIXE_BILAN_MSP + FORMATION_MSP + '.' + LF.PROMO.code + '.' + id) || 'null');
    if (inst && typeof inst === 'object' && Array.isArray(inst.lignes)) {
      const lignes = lignesMspValides(inst.lignes);
      const c = totauxMsp(lignes.map((l) => l.niv));
      const bi = mspBilanValide(Object.assign(c, { le: new Date().toISOString(), source: 'msp', code: LF.PROMO.code, lignes }));
      if (bi) return { bilan: bi };
    }
  } catch (e) { /* instantané illisible : repli sur la sauvegarde automatique */ }
  if (!meilleure) return { raison: 'Aucune évaluation MSP trouvée pour ' + id + ' dans ce navigateur (le Concepteur MSP doit avoir été utilisé dans le même navigateur et le même profil).' };
  const d = meilleure.d;
  let validees = [];
  if (Array.isArray(d.saisies)) validees = d.saisies.filter((s) => s && s.validation && Array.isArray(s.niveaux)).map((s) => s.niveaux);
  else if (d.donnees && Array.isArray(d.donnees.pages)) validees = d.donnees.pages.filter((p) => p && p.validation && p.evaluation && Array.isArray(p.evaluation.lignes)).map((p) => p.evaluation.lignes.map((l) => l && l.niveau));
  else return { raison: 'Sauvegarde MSP illisible pour ' + id + '.' };
  const b = mspBilanValide(Object.assign(totauxMsp(validees), { le: new Date().toISOString(), source: 'msp', code: meilleure.code }));
  return b ? { bilan: b } : { raison: 'Sauvegarde MSP illisible pour ' + id + '.' };
}

function figerBilanMsp(b, texte) {
  Livret.mspBilan = b;
  mspMsg = { t: texte, err: false };
  scheduleSave();
  renderTableauBord();
  renderBilanMspP7();
}

/* ---------- Bilan MSP sur la page « Mise en situation professionnelle » (tous les profils, lecture seule) ----------
   Même forme que la fiche « BILAN MSP » de msp : nombre de MSP validées, quatre anneaux (acquis, en cours d'acquisition, non acquis, non évalué),
   légende des niveaux, tableau MSP / Compétence / Savoir-agir / Attitudes / Connaissances / Axes d'amélioration. Source : la copie figée (Livret.mspBilan) ;
   rien n'est écrit ici et une copie existante n'est jamais remplacée par du vide (voir actualiserBilanMsp). */
const LIB_NIV = { A: 'Acquis', ECA: 'En cours d’acquisition', NA: 'Non acquis', NE: 'Non évalué' };
const LIB_CX = { simple: 'Simple', derivee: 'Dérivée', complexe: 'Complexe' };

const pastilleMsp = (k) => { const s = elt('span', 'bm-p bm-p-' + k, k); s.setAttribute('aria-label', LIB_NIV[k]); return s; };

function renderBilanMspP7() {
  const racine = $('#mspBilanP7');
  if (!racine) return;
  racine.replaceChildren();
  const bm = Livret.mspBilan;
  const lignes = bm && bm.lignes ? bm.lignes : [];
  // Illustration de la fiche (profils formateur) : la trame du bilan (8 MSP au plus) occupe sa place, sous le bouton d'accès aux MSP
  $$('#msp figure.ext-shot').forEach((f) => f.classList.add('bm-off'));
  // Trame grise toujours présente : une ligne par MSP validée, complétée par des lignes vides jusqu'à MSP_MAX. Message seulement si une copie existe sans détail.
  if (bm && !lignes.length) {
    racine.appendChild(elt('p', 'bm-vide', bm.n ? 'Détail des MSP indisponible : un formateur (FORACC ou RP) doit actualiser le bilan depuis les MSP.' : 'Aucune MSP validée pour l’instant.'));
  }
  {
    const tab = elt('div', 'bm-tab');
    tab.setAttribute('role', 'table');
    tab.setAttribute('aria-label', 'MSP validées et niveaux par critère');
    const ent = elt('div', 'bm-row');
    ent.setAttribute('role', 'row');
    ['MSP', 'Compétence', 'Savoir-agir', 'Attitudes', 'Connaissances', 'Axes d’amélioration'].forEach((h) => { const c = elt('div', 'bm-h', h); c.setAttribute('role', 'columnheader'); ent.appendChild(c); });
    tab.appendChild(ent);
    for (let i = 0; i < MSP_MAX; i++) {
      const l = lignes[i];
      const tr = elt('div', 'bm-row');
      tr.setAttribute('role', 'row');
      if (!l) { // emplacement libre de la trame : cases grises vides
        tr.classList.add('bm-row-v');
        tr.setAttribute('aria-hidden', 'true');
        const m0 = elt('div', 'bm-c bm-m');
        m0.appendChild(elt('span', 'bm-num bm-num-v', 'MSP N° ' + (i + 1)));
        tr.appendChild(m0);
        for (let j = 0; j < 5; j++) tr.appendChild(elt('div', 'bm-c'));
        tab.appendChild(tr);
        continue;
      }
      const m = elt('div', 'bm-c bm-m');
      m.setAttribute('role', 'rowheader');
      m.appendChild(elt('span', 'bm-num', 'MSP N° ' + l.n));
      const mt = elt('div', 'bm-mt');
      mt.appendChild(elt('span', 'bm-ti', l.titre));
      const cx = elt('span', 'bm-cx');
      Object.keys(LIB_CX).forEach((k) => {
        const c = elt('span', 'bm-cx-i' + (l.cx === k ? ' on' : ''));
        c.appendChild(elt('span', 'bm-box'));
        c.appendChild(elt('span', 'bm-cx-l', LIB_CX[k]));
        cx.appendChild(c);
      });
      mt.appendChild(cx);
      m.appendChild(mt);
      tr.appendChild(m);
      l.niv.forEach((k) => { const td = elt('div', 'bm-c bm-cc'); td.setAttribute('role', 'cell'); td.appendChild(pastilleMsp(k)); tr.appendChild(td); });
      const o = elt('div', 'bm-c bm-o');
      o.setAttribute('role', 'cell');
      const ob = elt('div', 'bm-obs');
      if (l.foracc) { const f = elt('div', 'bm-for'); f.appendChild(elt('b', '', 'FORACC / Formateur :')); f.appendChild(document.createTextNode(' ' + l.foracc + (l.role ? ' (' + l.role + ')' : ''))); ob.appendChild(f); }
      if (l.obs) ob.appendChild(elt('div', 'bm-obs-t', l.obs));
      o.appendChild(ob);
      tr.appendChild(o);
      tab.appendChild(tr);
    }
    racine.appendChild(tab);
  }
}
/* Actualisation par un formateur (FORACC ou RP). auto = au retour de msp : silencieuse si rien à changer, et jamais de résultats écrasés par du vide
   (sauvegarde introuvable ou aucune MSP validée alors qu'une copie non vide est déjà enregistrée : la copie est conservée). */
function actualiserBilanMsp(auto) {
  if (ROLE === 'stagiaire') return; // l'officier-élève lit la copie figée, il ne la modifie pas
  auto = auto === true;
  const ex = Livret.mspBilan;
  const r = lireBilanMsp();
  if (!r.bilan) { if (auto) return; mspMsg = { t: r.raison + (ex ? ' La copie enregistrée le ' + formatHorodatage(ex.le) + ' est conservée.' : ''), err: true, importer: true }; renderTableauBord(); return; }
  const b = r.bilan;
  if (b.n === 0 && ex && ex.n > 0) { if (auto) return; mspMsg = { t: 'Aucune MSP validée trouvée pour ' + idMsp() + ' : la copie enregistrée le ' + formatHorodatage(ex.le) + ' est conservée.', err: true, importer: true }; renderTableauBord(); return; }
  if (auto && ex && ex.n === b.n && ex.A === b.A && ex.ECA === b.ECA && ex.NA === b.NA && ex.NE === b.NE && JSON.stringify(ex.lignes) === JSON.stringify(b.lignes)) return; // rien de nouveau : la date de la copie ne bouge pas
  if (auto && b.n === 0) return;
  if (!b.lignes.length && ex && ex.lignes && ex.lignes.length && ex.n === b.n) { // sauvegarde sans détail : le détail déjà enregistré est conservé
    if (!auto) { mspMsg = { t: 'Détail des MSP indisponible pour ' + idMsp() + ' (ouvre les MSP dans msp, même navigateur) : la copie enregistrée le ' + formatHorodatage(ex.le) + ' est conservée.', err: true, importer: true }; renderTableauBord(); }
    return;
  }
  figerBilanMsp(b, (auto ? 'Bilan MSP mis à jour au retour de msp pour ' : 'Bilan MSP actualisé pour ') + idMsp() + ' (code ' + b.code + ') : ' + b.n + ' MSP réalisée' + (b.n > 1 ? 's' : '') + '.');
}

/* Repli : JSON « Synthèse » exporté par le Concepteur MSP (bloc synthese : chiffres calculés par msp) */
function importerBilanMsp(fichier) {
  if (ROLE === 'stagiaire' || !fichier) return;
  const echec = (t) => { mspMsg = { t, err: true, importer: true }; renderTableauBord(); };
  if (fichier.size > 5 * 1024 * 1024) { echec('Fichier trop volumineux (5 Mo au maximum).'); return; }
  const lecteur = new FileReader();
  lecteur.onload = () => {
    try {
      const o = JSON.parse(lecteur.result);
      const sy = o && o.format === 'concepteur-msp' && o.synthese;
      const t = sy && sy.totaux;
      if (!t || typeof t !== 'object') { echec('Ce fichier n’est pas un bilan exporté par le Concepteur MSP (« Synthèse », JSON).'); return; }
      const idFichier = o.stagiaire && typeof o.stagiaire.id === 'string' ? o.stagiaire.id : '';
      if (idFichier && idFichier.normalize('NFC').toLocaleUpperCase('fr-FR') !== idMsp().normalize('NFC').toLocaleUpperCase('fr-FR')) { echec('Ce bilan concerne ' + idFichier.slice(0, 60) + ', pas ' + idMsp() + '.'); return; }
      const cxJson = { simple: 'simple', derivee: 'derivee', complexe: 'complexe' };
      const lignes = Array.isArray(sy.lignes) ? sy.lignes.map((l) => ({ n: l && l.numero, titre: l && l.titre, cx: l && cxJson[l.complexite] || '', niv: l && l.niveaux ? [l.niveaux.competence, l.niveaux.savoirAgir, l.niveaux.attitudes, l.niveaux.connaissances] : [], obs: l && l.axesAmelioration, foracc: '', role: '' })) : [];
      const b = mspBilanValide({ n: Number(sy.mspAffichees), A: Number(t.A), ECA: Number(t.ECA), NA: Number(t.NA), NE: Number(t.NE), le: new Date().toISOString(), source: 'json', code: '', lignes });
      if (!b) { echec('Chiffres du bilan illisibles dans ce fichier.'); return; }
      figerBilanMsp(b, 'Bilan MSP importé pour ' + idMsp() + ' : ' + b.n + ' MSP réalisée' + (b.n > 1 ? 's' : '') + '.');
    } catch (e) { echec('Fichier illisible (JSON attendu).'); }
  };
  lecteur.onerror = () => echec('Lecture du fichier impossible.');
  lecteur.readAsText(fichier);
}

/* Ouverture de msp depuis la page « Mise en situation professionnelle » : le livret dépose pour 2 minutes un message à usage unique (localStorage,
   même origine que msp) : officier-élève, promo, formateur et rôle. msp le lit, le range dans la session de son onglet et l'efface ; sans ce message,
   msp ne laisse aucune saisie d'évaluation. Rien ne passe par l'adresse. Contrôle d'ergonomie côté navigateur, pas une authentification. */
const CLE_PONT_MSP = 'lf_msp_pont';
function ecrirePontMsp() {
  const f = LF.findFormateur(LF.getFormateurId());
  if (!AGENT || !f || ROLE === 'stagiaire') return;
  LF.write(CLE_PONT_MSP, JSON.stringify({ v: 1, f: LF.PROMO.formation, c: LF.PROMO.code, s: idMsp(), fo: { nom: LF.agentLabel(f), role: ROLE }, exp: Date.now() + 120000 }));
}

/* Retour sur le livret après msp : la synthèse relit les MSP validées (onglet de nouveau visible, ou sauvegarde MSP modifiée dans un autre onglet) */
function bindRetourMsp() {
  if (ROLE === 'stagiaire') return;
  let t = null;
  const planifier = () => { clearTimeout(t); t = setTimeout(() => actualiserBilanMsp(true), 400); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') planifier(); });
  window.addEventListener('focus', planifier);
  window.addEventListener('storage', (e) => { if (e.key && e.key.indexOf(PREFIXE_MSP) === 0) planifier(); });
}

/* Commandes du formateur (FORACC ou RP) sous le graphe (jamais imprimées : .chrome) */
function actionsBilanMsp() {
  const w = elt('div', 'db-msp-act chrome');
  const b = elt('button', 'db-msp-b', 'Actualiser depuis les MSP');
  b.type = 'button';
  b.addEventListener('click', () => actualiserBilanMsp(false));
  w.appendChild(b);
  if (mspMsg && mspMsg.importer || !Livret.mspBilan) {
    const f = elt('button', 'db-msp-b db-msp-b2', 'Importer un bilan (JSON)');
    f.type = 'button';
    f.addEventListener('click', () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,application/json';
      inp.addEventListener('change', () => { if (inp.files && inp.files[0]) importerBilanMsp(inp.files[0]); });
      inp.click();
    });
    w.appendChild(f);
  }
  if (mspMsg) { const m = elt('p', 'db-msp-m' + (mspMsg.err ? ' err' : ''), mspMsg.t); m.setAttribute('role', 'status'); w.appendChild(m); }
  return w;
}
function corpsContrat(nc) {
  const w = elt('div', 'db-ct');
  const p = nc.global === null ? null : ctPalier(nc.global);
  const ng = elt('div', 'db-ng');
  ng.appendChild(elt('span', '', 'Note globale du colloque'));
  const v = elt('b', '', p ? ctFmt(nc.global) + ' / 20' : '–');
  if (p) { v.style.background = CT_COUL[p[1]][0]; v.style.color = '#fff'; }
  ng.appendChild(v);
  if (p) ng.appendChild(elt('em', '', p[2]));
  w.appendChild(ng);
  const ul = elt('ul', 'db-cl');
  CT_CRITERES.forEach((lab, c) => {
    const x = nc.criteres[c], pc = x === null ? null : ctPalier(x);
    const li = elt('li', 'db-cr');
    li.appendChild(elt('span', 'db-sl', lab));
    const tr = elt('span', 'db-gt'); const bar = elt('i'); if (pc) { bar.style.width = Math.min(100, x * 5) + '%'; bar.style.background = CT_COUL[pc[1]][0]; } tr.appendChild(bar);
    li.appendChild(tr);
    const nv = elt('b', '', pc ? ctFmt(x) : '–'); if (pc) { nv.style.background = CT_COUL[pc[1]][1]; nv.style.color = CT_COUL[pc[1]][2]; }
    li.appendChild(nv);
    ul.appendChild(li);
  });
  w.appendChild(ul);
  return w;
}

/* Tableau de bord « Synthèse de la formation » : page 1/2 de la rubrique « Synthèse et Validation » (#synthese-bilan), lecture seule, remis en service le 28/12/2026 (retiré le matin même au profit de la validation commission, aujourd'hui page 2/2). Appelé par renderSynthese.
   Une formation FOAD ENASIS (ids foad-...) n'y est « validée » qu'une fois son badge déposé, comme dans le menu (itemFait : même règle partout). */
function renderTableauBord() {
  const racine = $('#synthese-bilan');
  if (!racine) return;
  const suivis = itemsSuivis();
  const nFaits = suivis.filter(itemFait).length;
  const pct = suivis.length ? Math.round(nFaits / suivis.length * 100) : 0;
  $('[data-db-arc]', racine).style.strokeDasharray = pct + ' 100';
  $('[data-db-pct]', racine).textContent = pct + '\u00a0%';
  $('[data-db-ring]', racine).setAttribute('aria-label', 'Avancée de la formation : ' + pct + ' %');
  $('[data-db-detail]', racine).textContent = nFaits + ' rubrique' + (nFaits > 1 ? 's validées' : ' validée') + ' sur ' + suivis.length;
  $('[data-db-date]', racine).textContent = 'État au ' + formatHorodatage(new Date().toISOString()) + '.';
  // Blocs affichés : rubriques du profil + rubriques « bordTous » (Manière de servir : lecture seule, hors compteur global et hors numérotation des profils sans cette page)
  const blocs = LF.ITEMS.filter((it) => it.id !== 'synthese' && (LF.canAccess(it.id, ROLE) || it.bordTous));
  const aContrat = blocs.some((it) => it.id === 'contrat');
  const nc = aContrat ? notesContrat() : null;
  const donnees = blocs.map((it) => ({ it, subs: sousElements(it), fait: itemFait(it), av: progressionItem(it) }));
  // Compteurs du bandeau (seuls ceux qui ont un sens pour le profil)
  let nSub = 0, nSubOk = 0;
  donnees.forEach((d) => d.subs.forEach((s) => { nSub++; if (s.st === 'ok') nSubOk++; }));
  const kpis = [[nFaits + ' / ' + suivis.length, 'Rubriques validées'], [nSubOk + ' / ' + nSub, 'Éléments cochés']];
  if (blocs.some((it) => it.id === 'bilan')) kpis.push([repartitionNiveaux('bilan').A + ' / 7', 'Compétences acquises']);
  if (nc) kpis.push([nc.global === null ? '–' : ctFmt(nc.global) + ' / 20', 'Note du contrat']);
  const zk = $('[data-db-kpis]', racine);
  zk.innerHTML = '';
  zk.style.setProperty('--k', String(kpis.length));
  kpis.forEach(([v, l]) => { const d = elt('div'); d.appendChild(elt('b', '', v)); d.appendChild(elt('span', '', l)); zk.appendChild(d); });
  // Deux colonnes, dans l'ordre des rubriques : coupure choisie pour que la plus haute des deux colonnes soit la plus basse possible
  // (hauteur estimée d'un bloc en px d'écran, mesurée : 71,5 + 17,5 par sous-élément, + 4 pour les colonnes des niveaux (à droite de la liste), 20 pour l'étiquette, contrat : 196)
  const hauteur = (d) => (d.it.id === 'contrat' ? 196 : d.it.id === 'msp' ? 71.5 + 17.5 * 3 + 12 + (ROLE !== 'stagiaire' ? 34 : 0) : 71.5 + 17.5 * d.subs.length + (d.it.id === 'autodiag' || d.it.id === 'bilan' ? 4 : 0) + (d.it.bordTous && !LF.canAccess(d.it.id, ROLE) ? 20 : 0)); // + étiquette « Lecture seule » du profil sans accès
  let coupure = 0, mini = Infinity;
  for (let k = 0; k <= donnees.length; k++) {
    const g = donnees.slice(0, k).reduce((s2, d) => s2 + hauteur(d) + 9, 0), dr = donnees.slice(k).reduce((s2, d) => s2 + hauteur(d) + 9, 0);
    if (Math.max(g, dr) < mini) { mini = Math.max(g, dr); coupure = k; }
  }
  const cols = [elt('div', 'db-col'), elt('div', 'db-col')];
  donnees.forEach((d, i) => cols[i < coupure ? 0 : 1].appendChild(carteSynthese(d, nc)));
  const grille = $('[data-db-grid]', racine);
  grille.innerHTML = '';
  cols.forEach((c) => grille.appendChild(c));
}
function carteSynthese({ it, subs, fait, av }, nc) {
  const bloc = elt('div', 'db-card' + (fait ? ' is-done' : ''));
  bloc.setAttribute('role', 'group');
  bloc.setAttribute('aria-label', titreBord(it) + ' : ' + (fait ? 'validé' : 'à faire') + ', avancement ' + av.pct + ' %');
  const tete = elt('div', 'db-hd');
  const num = elt('span', 'db-n', Livret.num[it.id] || 'RP'); // pas de numéro de menu : rubrique du responsable pédagogique
  num.setAttribute('aria-hidden', 'true');
  if (!Livret.num[it.id]) num.classList.add('db-n-rp');
  tete.appendChild(num);
  const texte = elt('div', 'db-txt');
  if (it.sur) texte.appendChild(elt('small', '', it.sur));
  texte.appendChild(elt('b', '', titreBord(it)));
  tete.appendChild(texte);
  tete.appendChild(elt('span', 'db-pill ' + (fait ? 'ok' : 'td'), fait ? 'Validé' : 'À faire'));
  const mr = elt('div', 'db-mr'); // anneau d'avancement : arc proportionnel au %, valeur au centre
  mr.setAttribute('role', 'img');
  mr.setAttribute('aria-label', 'Avancement : ' + titreBord(it) + ', ' + av.pct + ' %');
  mr.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="db-track" cx="60" cy="60" r="52"/><circle class="db-arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="db-mp" aria-hidden="true"></div>';
  $('.db-arc', mr).style.strokeDasharray = av.pct + ' 100';
  $('.db-mp', mr).textContent = av.pct + '\u00a0%';
  tete.appendChild(mr);
  bloc.appendChild(tete);
  if (it.id === 'contrat' && nc) bloc.appendChild(corpsContrat(nc));
  const liste = elt('ul', 'db-sl2');
  subs.forEach((s) => liste.appendChild(ligneCase(s)));
  if (it.id === 'autodiag' || it.id === 'bilan') { // liste à gauche, 3 colonnes verticales A / ECA / NA à droite
    const corps = elt('div', 'db-bd');
    corps.appendChild(liste);
    corps.appendChild(colonnesNiveaux(repartitionNiveaux(it.id)));
    bloc.appendChild(corps);
  } else if (it.id === 'msp') { // compte-rendu + bilan MSP (nombre de MSP réalisées, répartition A / ECA / NA) lu dans le Concepteur MSP, copie figée par le RP
    const corps = elt('div', 'db-bd');
    const col = elt('div', 'db-msp-g');
    col.appendChild(liste);
    const bm = Livret.mspBilan;
    const nm = bm ? bm.n : 0;
    const ligne = elt('p', 'db-msp-n');
    ligne.appendChild(elt('b', '', String(nm)));
    ligne.appendChild(document.createTextNode(' MSP réalisée' + (nm > 1 ? 's' : '')));
    col.appendChild(ligne);
    col.appendChild(elt('p', 'db-msp-d', bm ? 'Bilan MSP du ' + formatHorodatage(bm.le) : 'Bilan MSP non transmis'));
    corps.appendChild(col);
    const rep = bm ? { A: bm.A, ECA: bm.ECA, NA: bm.NA } : { A: 0, ECA: 0, NA: 0 };
    corps.appendChild(colonnesNiveaux(rep, rep.A + rep.ECA + rep.NA, 'notations évaluées'));
    bloc.appendChild(corps);
    if (ROLE !== 'stagiaire') bloc.appendChild(actionsBilanMsp());
  } else if (subs.length) bloc.appendChild(liste);
  // Manière de servir : plus de mention « Lecture seule · RP » sur le bloc (retirée le 31/12/2026)
  return bloc;
}
/* ---------- Synthèse de la formation : validation pour la commission ----------
   Règle (RNE officier de garde, p.12 et 17 à 18) : compétences C.1 et C.2 du bloc « Gérer l'activité de la garde » : tous les savoirs-agir « Acquis » (A) ;
   C.3 et 4 compétences transversales : « En cours d'acquisition » (ECA) au minimum ; un « Non acquis » (NA) empêche la validation.
   Les saisies sont des radios (data-k « c1s1-A », « c1s1-ECA »...), enregistrées avec le reste du livret ; tout le calcul est lu dans le DOM, jamais écrit. */
const syntheseNiveau = (ligne) => { const r = $('input[type="radio"]:checked', ligne); return r ? r.value : ''; };
const syntheseOk = (v, exigence) => (exigence === 'A' ? v === 'A' : v === 'A' || v === 'ECA');
function syntheseComplete() {
  const lignes = $$('#synthese [data-sy-row]');
  return lignes.length > 0 && lignes.every((l) => !!syntheseNiveau(l));
}
function renderSynthese() {
  const racine = $('#synthese');
  if (!racine) { renderTableauBord(); renderBilanMspP7(); return; } // profil sans la page Validation (FORACC) : le tableau de bord et le bilan MSP restent calculés
  let tot = 0, fait = 0, mauvais = 0, exigesTot = 0, exigesOk = 0, blocsOk = 0;
  const cartes = $$('[data-sy-card]', racine);
  cartes.forEach((carte) => {
    const exigence = carte.dataset.req;
    const lignes = $$('[data-sy-row]', carte);
    let f = 0, b = 0;
    lignes.forEach((ligne) => {
      const v = syntheseNiveau(ligne);
      const ko = !!v && !syntheseOk(v, exigence);
      ligne.classList.toggle('bad', ko);
      if (v) f++;
      if (ko) b++;
      if (exigence === 'A') { exigesTot++; if (v === 'A') exigesOk++; }
    });
    tot += lignes.length; fait += f; mauvais += b;
    if (!b && f === lignes.length) blocsOk++; // bloc validé : toutes les lignes évaluées au niveau requis
  });
  const pct = tot ? Math.round(fait / tot * 100) : 0;
  $('[data-sy-arc]', racine).style.strokeDasharray = pct + ' 100';
  $('[data-sy-pct]', racine).textContent = pct + '\u00a0%';
  $('[data-sy-ring]', racine).setAttribute('aria-label', 'Évaluations renseignées : ' + pct + ' %');
  const kp = $('[data-sy-kpis]', racine);
  kp.innerHTML = '';
  [[fait + ' / ' + tot, 'Évaluations renseignées'], [exigesOk + ' / ' + exigesTot, 'Acquis exigés atteints'], [blocsOk + ' / ' + cartes.length, 'Blocs validés']].forEach(([v, l]) => {
    const d = elt('div'); d.appendChild(elt('b', '', v)); d.appendChild(elt('span', '', l)); kp.appendChild(d);
  });
  // Proposition à la commission (indicative : la décision appartient à la commission)
  const vd = $('[data-sy-verdict]', racine);
  let cls, msg;
  if (mauvais) { cls = 'ko'; msg = 'Non validée'; }
  else if (fait === tot) { cls = 'ok'; msg = 'Formation validée'; }
  else { cls = 'wa'; msg = 'En attente'; } // évaluations incomplètes
  vd.className = 'syn-vd ' + cls;
  vd.innerHTML = '';
  vd.appendChild(elt('span', '', 'Proposition'));
  vd.appendChild(elt('b', '', msg));
  // Icône du résultat (25 px) : valider.svg / non_valide.svg ; aucune tant que les évaluations sont incomplètes
  const vi = $('[data-sy-vicon]', racine);
  if (vi) {
    vi.hidden = cls === 'wa';
    if (cls !== 'wa') { // l'attribut n'est réécrit que s'il change (évite de relancer le chargement de l'image à chaque recalcul)
      const src = cls === 'ok' ? 'images/valider.svg' : 'images/non_valide.svg';
      if (vi.getAttribute('src') !== src) { vi.setAttribute('src', src); vi.alt = cls === 'ok' ? 'Formation validée' : 'Non validée'; }
    }
  }
  const verrou = !!Livret.locks['synthese-rp'];
  $('[data-sy-hint]', racine).textContent = verrou ? '' : ROLE !== 'rp' ? '' /* officier-élève et FORACC : consultation seule, sans texte (retiré le 28/12/2026) */
    : fait < tot ? 'Disponible quand les ' + tot + ' évaluations sont renseignées.' : '';
  const bv = $('[data-validate="synthese-rp"]', racine);
  if (bv && !verrou && ROLE === 'rp') bv.disabled = fait < tot;
  renderTableauBord(); // page 1/2 : tableau de bord de tout le livret (mêmes déclencheurs : modifications, ouverture, impression)
  renderBilanMspP7();  // page « Mise en situation professionnelle » : bilan MSP en lecture seule
}
// La date de l'état suit l'impression (la page peut avoir été calculée bien avant)
window.addEventListener('beforeprint', renderSynthese);

/* ---------- Débordement A4 ---------- */
function checkOverflow(page) {
  if (!page || modeWeb()) return false; // mode Web : pas de format A4, rien à mesurer (checkAllOverflow repasse un instant en mode Livret)
  const b = page.dataset.kind === 'page' ? $('.pbody', page) : $('.fp', page); // page 2 : corps .fp
  if (!b) return false;
  // Page masquée : pas de mesure possible hors mode "measuring", on garde l'état connu
  if (!page.classList.contains('on') && !document.body.classList.contains('measuring')) {
    return page.classList.contains('overflow');
  }
  const trop = b.scrollHeight - b.clientHeight > 1;
  page.classList.toggle('overflow', trop);
  $$('[data-nav-item="' + page.dataset.nav + '"]').forEach((m) => {
    const toutes = Livret.all.filter((id) => Livret.pages[id].dataset.nav === page.dataset.nav); // all (et non order) : la page 2 (identité) n'est pas une page de saisie
    m.classList.toggle('warn', toutes.some((id) => Livret.pages[id].classList.contains('overflow')));
  });
  return trop;
}

function checkAllOverflow() {
  const web = modeWeb();
  if (web) document.documentElement.dataset.mode = 'livret'; // mesure sur la mise en page A4 (celle du PDF), même depuis le mode Web
  document.body.classList.add('measuring');
  const fautives = Livret.order.filter((id) => checkOverflow(Livret.pages[id]));
  document.body.classList.remove('measuring');
  if (web) document.documentElement.dataset.mode = 'web';
  return fautives;
}

let minuteurOverflow = null;
function scheduleOverflow(page) {
  clearTimeout(minuteurOverflow);
  minuteurOverflow = setTimeout(() => checkOverflow(page), 150);
}

function printLivret(ids) { // ids : pages à imprimer (ids), absent ou null = tout le livret
  const fautives = checkAllOverflow().filter((id) => !ids || ids.includes(id));
  if (fautives.length) {
    const noms = fautives.map((id) => libelleItem(LF.findItem(Livret.pages[id].dataset.nav)) + ' (page ' + pdfPageOf(id) + ')');
    if (!window.confirm('Contenu coupé au PDF : ' + noms.join(', ') + '.\nImprimer quand même ?')) return;
  }
  if (ids && ids.length) marquerImpression(ids); else retirerMarquesImpression();
  window.print();
}

/* ---------- Export, import, réinitialisation ---------- */
/* Nom de fichier proposé : Prénom_NOM_livret-odg.json (caractères interdits sous Windows retirés) */
function nomFichierExport() {
  const nettoyer = (t) => String(t).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, '_');
  const base = AGENT ? [AGENT.prenom, AGENT.nom].map(nettoyer).concat('livret-odg').join('_') : 'livret-odg';
  return base.replace(/^[.\s]+|[.\s]+$/g, '') + '.json';
}

/* Téléchargement classique (navigateurs sans fenêtre « Enregistrer sous » : Firefox, Safari) */
function telecharger(blob, nom) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function infoEtat(msg, erreur) {
  const etat = $('#saveState');
  etat.textContent = msg;
  etat.classList.toggle('err', !!erreur);
}

async function exportJSON() {
  const blob = new Blob([JSON.stringify(collect(), null, 2)], { type: 'application/json' });
  const nom = nomFichierExport();
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const h = await window.showSaveFilePicker({
        suggestedName: nom,
        types: [{ description: 'Livret de formation ODG (JSON)', accept: { 'application/json': ['.json'] } }]
      });
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      infoEtat('Exporté : ' + h.name);
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return; // fenêtre fermée par l'utilisateur : rien à faire
      console.warn('Enregistrer sous indisponible, téléchargement direct :', e);
    }
  }
  telecharger(blob, nom);
  infoEtat('Exporté : ' + nom);
}

function importJSON(file) {
  if (!file) return;
  if (file.size > IMPORT_MAX_OCTETS) { window.alert('Fichier trop volumineux (20 Mo au plus).'); return; }
  const r = new FileReader();
  r.onload = () => {
    try {
      const data = JSON.parse(r.result);
      if (!data || data.v !== 1 || typeof data.fields !== 'object') throw new Error('format');
      if (data.agent && AGENT && data.agent !== AGENT.id &&
          !window.confirm('Ce fichier provient d\'un autre officier-élève. L\'importer quand même dans le livret de ' + LF.agentLabel(AGENT) + ' ?')) return;
      applyState(data);
      checkAllOverflow();
      scheduleSave();
    } catch (e) {
      window.alert('Fichier invalide : export JSON du livret attendu.');
    }
  };
  r.readAsText(file);
}

async function resetAll() {
  if (!window.confirm('Effacer toutes les saisies, validations, badges déposés et la pièce jointe MSP de ce livret sur cet appareil ?')) return;
  if (window.Msp) await Msp.supprimer(true);
  applyState({ fields: {}, locks: {}, done: {} });
  await Store.clear();
  checkAllOverflow();
  const etat = $('#saveState');
  etat.textContent = 'Données effacées';
  etat.classList.remove('err');
}

/* ---------- Zoom d'affichage (A4 = 794 x 1123 px à 96 dpi) ----------
   zoomUser = null   : automatique, la page tient en largeur ET en hauteur (jamais agrandie au-delà de 100 %)
   zoomUser = 'fit'  : bouton Recentrer, même ajustement mais la page peut dépasser 100 % pour occuper la hauteur disponible
   zoomUser = nombre : zoom choisi avec les boutons + et - de la topbar
   Bornes ZOOM_MIN / ZOOM_MAX. L'impression n'est pas concernée (zoom: 1 !important en section 6 du CSS). */
const A4_W = 794;
const A4_H = 1123;
const ZOOM_MIN = 0.3;
const ZOOM_MAX = 2;
const ZOOM_PAS = 10; // pas des boutons + et - (points de pourcentage)
let zoomUser = null;
let zoomCourant = 1;

function fit() {
  if (modeWeb()) { fitWeb(); return; } // mode Web : largeur fluide, pas de zoom A4
  stage.classList.remove('zoom-scroll'); // mesure hors mode défilement (marges du stage modifiées)
  stage.style.zoom = ''; // mesure hors zoom
  const cote = isMobile() ? 0 : sidebar.offsetWidth;
  const cs = getComputedStyle(stage);
  const marges = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom); // zoomées avec le stage
  const zLargeur = (window.innerWidth - cote - 24) / A4_W;
  const pied = $('#footbar'); // footer de pagination fixe : sa hauteur n'est plus disponible pour la page
  const zHauteur = (window.innerHeight - $('.topbar').offsetHeight - (pied ? pied.offsetHeight : 0) - 1) / (A4_H + marges);
  const zAjuste = Math.min(zLargeur, zHauteur);
  const manuel = isMobile() ? null : zoomUser; // mobile : toujours ajusté à l'écran
  let z;
  if (typeof manuel === 'number') z = manuel;
  else if (manuel === 'fit') z = zAjuste;
  else z = Math.min(1, zAjuste);
  z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  stage.style.zoom = z === 1 ? '' : z;
  stage.classList.toggle('zoom-scroll', manuel !== null && z > zLargeur + 1e-6); // page plus large que la zone de lecture
  zoomCourant = z;
  majZoomUI();
  if (typeof Carousel !== 'undefined') Carousel.place(); // les boutons du carrousel suivent la largeur affichée
}

/* Affichage du taux et état des boutons */
function majZoomUI() {
  $('#zoomPct').textContent = Math.round(zoomCourant * 100) + '\u00a0%';
  $('#btnZoomOut').disabled = zoomCourant <= ZOOM_MIN + 1e-6;
  $('#btnZoomIn').disabled = zoomCourant >= ZOOM_MAX - 1e-6;
}

/* Applique un zoom (nombre, 'fit' ou null) en conservant le point de lecture au centre de l'écran ;
   'fit' recentre la page (haut de page, centrée horizontalement). */
function setZoom(valeur) {
  const doc = document.documentElement;
  const rx = (stage.scrollLeft + stage.clientWidth / 2) / (stage.scrollWidth || 1);
  const ry = (window.scrollY + window.innerHeight / 2) / (doc.scrollHeight || 1);
  zoomUser = valeur;
  fit();
  if (valeur === 'fit') {
    window.scrollTo(0, 0);
    stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
  } else {
    stage.scrollLeft = rx * stage.scrollWidth - stage.clientWidth / 2;
    window.scrollTo(window.scrollX, ry * doc.scrollHeight - window.innerHeight / 2);
  }
}

/* Palier suivant (+) ou précédent (-) : multiple de ZOOM_PAS % */
function stepZoom(sens) {
  const p = zoomCourant * 100;
  const cible = sens > 0
    ? (Math.floor(p / ZOOM_PAS + 1e-6) + 1) * ZOOM_PAS
    : (Math.ceil(p / ZOOM_PAS - 1e-6) - 1) * ZOOM_PAS;
  setZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cible / 100)));
}

/* ---------- Ascenseur personnalisé du menu de gauche (écran seulement) ----------
   La barre native de .sidebar est masquée (classe asc-on, css/style.css section 9) ; #sbAscTrack / #sbAscFill la remplacent, collés au bord
   droit du menu. Piste affichée seulement si le menu défile, arrêtée au-dessus du pied fixe .sb-foot. La jauge s'étire de haut en bas selon le
   défilement (scrollTop / course) ; clic sur la piste ou glisser de la jauge (souris, doigt, stylet) : défilement proportionnel du menu.
   Molette et clavier : défilement natif du menu (non intercepté). Indicateur ignoré des lecteurs d'écran (aria-hidden).
   Effet souple : la hauteur de la jauge suit sa cible par un ressort amorti (pulsation 9 rad/s, amortissement 0,72 : ~0,6 s pour se stabiliser,
   dépassement d'environ 4 % du déplacement), calculé image par image (requestAnimationFrame). Pendant le glisser, la jauge colle au pointeur (aucune latence).
   prefers-reduced-motion : ressort plus raide et sans dépassement (pulsation 28 rad/s, amortissement 1 : ~0,2 s), le visuel reste. */
function initAscenseur() {
  const menu = $('#sidebar');
  const ancre = $('#sbAsc');
  const piste = $('#sbAscTrack');
  const jauge = $('#sbAscFill');
  if (!menu || !ancre || !piste || !jauge) return;
  const MARGE = 4;  // px : retrait haut et bas de la piste visible (css .sb-asc-track::before)
  const BOUT = 6;   // px : hauteur minimale de la jauge (= largeur, bout arrondi)
  let attente = false;
  let utile = 0;    // hauteur de la piste visible
  // Ressort de la jauge (hauteur en px) : cible, position, vitesse
  const REDUIT = window.matchMedia('(prefers-reduced-motion: reduce)');
  const RESSORT = { souple: { w: 9, z: 0.72 }, reduit: { w: 28, z: 1 } };
  let cible = BOUT, pos = BOUT, vit = 0, tPrec = 0, enCours = false, initiale = true;
  const peindre = () => { jauge.style.height = pos.toFixed(2) + 'px'; };
  const pas = (t) => {
    const dt = Math.min(0.05, ((t - tPrec) / 1000) || 1 / 60);
    tPrec = t;
    const r = REDUIT.matches ? RESSORT.reduit : RESSORT.souple;
    let reste = dt;
    while (reste > 0) { // sous-pas de 1/120 s : intégration stable
      const h = Math.min(reste, 1 / 120);
      vit += (r.w * r.w * (cible - pos) - 2 * r.z * r.w * vit) * h;
      pos += vit * h;
      reste -= h;
    }
    const haut = BOUT + utile + MARGE; // le léger dépassement bas reste dans la marge de la piste
    if (pos < BOUT) { pos = BOUT; if (vit < 0) vit = 0; }
    if (pos > haut) { pos = haut; if (vit > 0) vit = 0; }
    if (Math.abs(cible - pos) < 0.05 && Math.abs(vit) < 0.5) { pos = cible; vit = 0; peindre(); enCours = false; return; }
    peindre();
    requestAnimationFrame(pas);
  };
  const viser = (v) => {
    cible = v;
    if (initiale || ancre.classList.contains('is-drag')) { // premier affichage et glisser : sans animation
      initiale = false; pos = v; vit = 0; peindre(); return;
    }
    if (!enCours) { enCours = true; tPrec = performance.now(); requestAnimationFrame(pas); }
  };
  const maj = () => {
    attente = false;
    const pied = $('.sb-foot', menu);
    const course = menu.scrollHeight - menu.clientHeight;
    const visible = course > 1;
    ancre.classList.toggle('is-on', visible);
    menu.classList.toggle('asc-on', true);
    if (!visible) return;
    const idFixe = $('#sbFixe', menu); // logo, photo et nom verrouillés en haut (sticky) : la piste commence sous ce bloc
    const fixe = idFixe ? idFixe.offsetHeight : 0;
    menu.style.scrollPaddingTop = fixe + 'px'; // un élément focalisé ou amené à l'écran ne passe pas sous le bloc fixe
    piste.style.top = fixe + 'px';
    const haut = Math.max(0, menu.clientHeight - (pied ? pied.offsetHeight : 0) - fixe); // la piste ne descend pas sous le bloc Responsable pédagogique
    piste.style.setProperty('--asc-h', haut + 'px');
    utile = Math.max(0, haut - 2 * MARGE - BOUT);
    const frac = Math.min(1, Math.max(0, menu.scrollTop / course));
    viser(BOUT + frac * utile);
  };
  const planifier = () => { if (!attente) { attente = true; requestAnimationFrame(maj); } };
  menu.addEventListener('scroll', planifier, { passive: true });
  window.addEventListener('resize', planifier);
  // Contenu du menu (rubriques construites après coup, pastilles, bloc RP) ou taille de la fenêtre : la course change sans évènement de défilement
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(planifier);
    ro.observe(menu);
    ['.sb-nav', '.sb-foot', '.sb-prog', '.sb-fixe'].forEach((s) => { const e = $(s, menu); if (e) ro.observe(e); });
  }
  // Pointeur : position du doigt ou de la souris -> fraction de la course
  const vers = (e) => {
    const r = piste.getBoundingClientRect();
    const u = Math.max(0, r.height - 2 * MARGE - BOUT); // hauteur réelle (la piste peut encore s'animer)
    const frac = u > 0 ? Math.min(1, Math.max(0, (e.clientY - r.top - MARGE - BOUT / 2) / u)) : 0;
    menu.scrollTop = frac * (menu.scrollHeight - menu.clientHeight);
  };
  piste.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    try { piste.setPointerCapture(e.pointerId); } catch (err) { /* ignoré */ }
    ancre.classList.add('is-drag');
    vers(e);
  });
  piste.addEventListener('pointermove', (e) => { if (ancre.classList.contains('is-drag')) vers(e); });
  const fin = () => ancre.classList.remove('is-drag');
  piste.addEventListener('pointerup', fin);
  piste.addEventListener('pointercancel', fin);
  piste.addEventListener('lostpointercapture', fin);
  maj();
}

/* ---------- Événements ---------- */
function bind() {
  document.addEventListener('click', (e) => {
    const v = e.target.closest('[data-validate]');
    if (v) { valider(v.dataset.validate); return; }
    const u = e.target.closest('[data-unlock]');
    if (u) { deverrouiller(u.dataset.unlock); return; }
    const x = e.target.closest('a[data-ext-link]');
    if (x) { sortieLivret(x); return; } // le lien s'ouvre normalement (nouvel onglet)
    const b = e.target.closest('[data-go]');
    if (b) allerA(b.dataset.go);
  });
  // Clic du milieu sur le bouton de sortie : pas d'évènement click, auxclick à la place
  document.addEventListener('auxclick', (e) => {
    const x = e.button === 1 && e.target.closest('a[data-ext-link]');
    if (x) sortieLivret(x);
  });
  toggleBtn.addEventListener('click', toggleSidebar);
  overlay.addEventListener('click', closeSidebar);
  bindExportDialog();
  bindAideDialog();
  bindRgpdDialog();
  bindSommaireWeb();
  bindBadges();
  bindMode();
  document.addEventListener('mode-change', appliquerMode);
  bindRole();
  bindRetourMsp();
  fonduRoleEntree();
  $('#btnPrev').addEventListener('click', () => step(-1));
  $('#btnNext').addEventListener('click', () => step(1));
  $('#btnZoomOut').addEventListener('click', () => stepZoom(-1));
  $('#btnZoomIn').addEventListener('click', () => stepZoom(1));
  $('#btnZoomFit').addEventListener('click', () => setZoom('fit'));
  $('#fileImport').addEventListener('change', (e) => { importJSON(e.target.files[0]); e.target.value = ''; });
  $('#animNoteOn').addEventListener('click', () => setAnim(true));
  $('#animNoteClose').addEventListener('click', fermerInfoAnim);
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', majAnimUI);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSidebar();
      fermerInfoAnim();
      return;
    }
    if (exportDlg.open || (aideDlg && aideDlg.open)) return; // modale ouverte : pas de navigation par les flèches
    const a = document.activeElement;
    if (a && (a.isContentEditable || a.tagName === 'INPUT' || a.tagName === 'SELECT')) return;
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });

  // Saisie : identité, enregistrement, débordement
  stage.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches && t.matches('input[type="date"]')) majDatesImpr();
    if (t.matches && t.matches('[data-chiffres]')) t.value = t.value.replace(/\D/g, '').slice(0, 2); // ancienneté : deux chiffres
    if (t.matches && t.matches('[data-k="naissance"]')) majAge();
    if (t.matches && t.matches('.ct-nt')) { t.value = t.value.replace(/[^\d.,]/g, ''); majContrat(); } // contrat : notes numériques, moyennes recalculées
    scheduleSave();
    scheduleOverflow(t.closest('.page'));
  });
  stage.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-photo-in]')) { importerPhoto(t.files && t.files[0]); t.value = ''; return; }
    if (t.matches('.ct-nt')) { ctNoteChange(t); scheduleSave(); return; }
    if (t.matches('input[type="radio"], input[type="checkbox"], select')) {
      scheduleSave();
    }
  });

  // Champs éditables verrouillés par une validation : aucune frappe, aucun collage, aucun glisser-déposer
  stage.addEventListener('beforeinput', (e) => {
    if (e.target.closest && e.target.closest('.is-locked')) e.preventDefault();
  });

  // Champs sur une ligne : Entrée interdite ; collage en texte brut
  stage.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.key === 'Enter' && t.matches && t.matches('.v[contenteditable]:not(.area)')) e.preventDefault();
    if (e.key === 'Enter' && t.matches && t.matches('.ct-nt')) { e.preventDefault(); t.blur(); }
  });
  stage.addEventListener('paste', (e) => {
    const t = e.target.closest && e.target.closest('[contenteditable="true"]');
    if (!t || t.classList.contains('is-locked')) return;
    e.preventDefault();
    let txt = (e.clipboardData || window.clipboardData).getData('text/plain');
    if (t.matches('.v:not(.area)')) txt = txt.replace(/\s*\n+\s*/g, ' ');
    document.execCommand('insertText', false, txt);
  });

  // Niveaux cycliques
  stage.addEventListener('click', (e) => {
    const b = e.target.closest('.lv');
    if (b && !b.classList.contains('is-locked')) { cycleLv(b); scheduleSave(); }
  });

  // Radios : un second clic sur le choix coché le décoche
  stage.addEventListener('mousedown', (e) => {
    const r = e.target.closest('input[type="radio"]');
    if (r) r.dataset.was = r.checked ? '1' : '';
  });
  stage.addEventListener('click', (e) => {
    const r = e.target.closest('input[type="radio"]');
    if (r && r.dataset.was === '1') { r.checked = false; r.dataset.was = ''; scheduleSave(); }
  });

  window.addEventListener('resize', () => { fit(); if (!isMobile()) closeSidebar(); });
  window.addEventListener('beforeprint', () => {
    majDatesImpr();
    renderSynthese();
    if (window.Msp) Msp.refresh();
    checkAllOverflow();
  });
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
}

/* Logos manquants : repli texte (images/ à compléter par l'utilisateur) */
function logosManquants() {
  $$('img[data-logo]').forEach((i) => { if (i.complete && i.naturalWidth === 0) i.classList.add('missing'); });
}
document.addEventListener('error', (e) => {
  if (e.target instanceof HTMLImageElement && e.target.hasAttribute('data-logo')) e.target.classList.add('missing');
}, true);
window.addEventListener('load', logosManquants);

/* ---------- Démarrage ---------- */
async function init() {
  if (!LF.getSession()) { location.replace('index.html'); return; }
  /* Barre de chargement (js/chargement.js) : étapes réellement terminées de la construction de la page */
  const chgEtat = () => (window.__chg = window.__chg || { p: {}, fin: false }); // état partagé : lu par chargement.js même s'il arrive après (async)
  const chg = (f) => { const c = chgEtat(); if (f > (c.p.construction || 0)) c.p.construction = f; if (window.Chargement) window.Chargement.sync(); };
  const chgFin = () => { chgEtat().fin = true; if (window.Chargement) window.Chargement.sync(); };
  try {
    assemble(await Loader.load());
  } catch (err) {
    console.error(err);
    stage.innerHTML = '<div class="fatal"><strong>Chargement impossible.</strong><p></p></div>';
    $('p', stage).textContent = err.message;
    chgFin(); // l'écran d'attente ne doit pas cacher le message d'erreur
    return;
  }
  chg(0.3);
  initEntete();
  initAscenseur();
  buildMenu();
  buildSquares();
  if (window.Msp) Msp.init();
  chg(0.55);
  let etat = {};
  try { etat = await Store.load(); } catch (e) { etat = {}; }
  applyState(etat);
  chg(0.7);
  bind();
  majAnimUI();
  fit();
  if (typeof Carousel !== 'undefined') Carousel.init({ stage, step }); // après fit() : le zoom est connu pour placer les boutons
  chg(0.85);
  // Ouverture sur la page 2 du livret (fiche d'identité) ; après un changement de rôle : sur la page qui était affichée, si elle existe dans le nouveau profil (sinon page 2)
  const pageRole = LF.read(CLE_PAGE_ROLE, sessionStorage);
  LF.remove(CLE_PAGE_ROLE, sessionStorage);
  go(pageRole && Livret.all.includes(pageRole) ? pageRole : (Livret.all[1] || Livret.all[0])); // la 1re de couverture et le livret entier restent consultables
  checkAllOverflow();
  logosManquants();
  chgFin(); // livret prêt : l'écran d'attente se retire
}

/* Même livret ouvert dans deux onglets : le dernier qui enregistre l'emporte. Dès qu'un autre onglet écrit, on prévient (une seule fois). */
let autreOngletSignale = false;
window.addEventListener('storage', (e) => {
  if (autreOngletSignale || !e.key || e.key !== Store.cle()) return;
  autreOngletSignale = true;
  window.alert('Ce livret a été modifié dans un autre onglet. Pour ne pas écraser ces modifications, fermez l\'un des deux onglets, puis rechargez celui qui reste.');
});

init();
