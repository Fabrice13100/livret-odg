/* ==========================================================================
   Concepteur MSP : application (état, interface, colonne MSP, zoom, fichiers)
   Dépend de : sanitize.js, model.js, bibliotheque.js, page.js, editor.js, export.js, logo-data.js, data-modele.js, listes.js, data-portail.js, accueil.js, modale-listes.js
   Trois modes (S.mode) : 'accueil' (aucun document, cartes de choix), 'evaluation' (MSP publiées d’un officier-élève, contenu des
   fiches verrouillé), 'conception' (fiche vierge puis fiches de la bibliothèque, tous les outils ; chaque modification est reportée
   dans la bibliothèque, voir bibliotheque.js). Le mode est exposé à la feuille de style par .app[data-mode].
   ========================================================================== */
(function (MSP) {
  'use strict';

  var BASE_W = 297 / 25.4 * 96;   // largeur d'une page A4 paysage en px CSS
  var BASE_H = 210 / 25.4 * 96;
  var PAS_ZOOM = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  var CLE_AUTOSAVE = 'concepteur_msp.autosave';                 // sauvegarde automatique d’un officier-élève (évaluation uniquement)
  var VERSION_AUTOSAVE = 2;                                     // v2 : { v, enregistreLe, saisies } ; v1 (lue) : { v, enregistreLe, donnees } = dossier complet
  var DELAI_AUTOSAVE = 3000;                                    // période de contrôle (ms)
  var TAILLE_MAX_FICHIER = 20 * 1024 * 1024;
  var DUREE_AUTOSAVE_JOURS = 90;                                // durée de conservation d'une sauvegarde automatique (données de stagiaires, RGPD)

  /* ref : instantané du dernier enregistrement JSON, import ou création (sert à l'avertissement de fermeture)
     dernierAuto : instantané de la dernière sauvegarde automatique écrite
     orphelines : saisies d'évaluateur lues dans la sauvegarde ou un fichier mais sans fiche affichée (fiche archivée, version
                  inconnue) : conservées telles quelles à chaque sauvegarde automatique
     stagiaire : { formation, code, id, identite } choisi à l'accueil (null hors mode évaluation)
     mode : 'accueil' (doc et stagiaire à null), 'evaluation' ou 'conception'
     vue : 'msp' (page S.i du pager) ou 'synthese' (fiche Bilan, hors pager, ouverte par sa vignette) */
  var S = { doc: null, i: 0, sale: false, enregistreA: null, zoom: 1, ajuste: true, export: false, ref: '', dernierAuto: '', orphelines: [], stagiaire: null, vue: 'msp', mode: 'accueil' };
  var el = {};
  var t = { toast: 0, vignette: 0 };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function bornes(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function page() { return S.doc.pages[S.i]; }

  /* ----- Messages ----- */
  MSP.toast = function (msg, type, fixe) {
    el.toast.textContent = msg;
    el.toast.className = 'toast show' + (type ? ' ' + type : '');
    clearTimeout(t.toast);
    if (!fixe) t.toast = setTimeout(function () { el.toast.classList.remove('show'); }, type === 'err' ? 7000 : 3200);
  };
  MSP.toastFermer = function () { clearTimeout(t.toast); el.toast.classList.remove('show'); };

  /* Exécute un export en garantissant une promesse : une exception synchrone ne doit jamais laisser S.export à true */
  function proteger(fn) {
    try { return Promise.resolve(fn()); } catch (e) { return Promise.reject(e); }
  }

  function confirmer(message, ok, danger) {
    if (el.dlg.open) return Promise.resolve(false);   // une seule confirmation à la fois (showModal échouerait sur une boîte déjà ouverte)
    return new Promise(function (resolve) {
      el.dlgMsg.textContent = message;
      el.dlgOk.textContent = ok || 'Confirmer';
      el.dlgOk.classList.toggle('danger', !!danger);
      el.dlg.returnValue = '';
      function fin() { el.dlg.removeEventListener('close', fin); resolve(el.dlg.returnValue === 'ok'); }
      el.dlg.addEventListener('close', fin);
      el.dlg.showModal();
    });
  }

  /* Boîte de confirmation partagée avec les autres fenêtres (modale-listes.js) */
  MSP.confirmer = confirmer;

  /* ----- Statut du document ----- */
  /* L'état est porté par la pastille du bouton « Enregistrer » (jaune : non enregistré, verte : enregistré) */
  function majStatut() {
    var info = 'Enregistrer en JSON, Ctrl+S';
    var etat = 'neutre';
    if (S.mode === 'conception') {
      /* Conception : les fiches sont enregistrées au fil de la saisie dans la bibliothèque ; le bouton exporte leur sauvegarde */
      info = 'Exporter les fiches créées en JSON, Ctrl+S (les fiches sont déjà enregistrées automatiquement)';
    } else if (S.sale) { info += ' (modifications non enregistrées)'; etat = 'sale'; }
    else if (S.enregistreA) {
      info += ' (enregistré à ' + ('0' + S.enregistreA.getHours()).slice(-2) + ':' + ('0' + S.enregistreA.getMinutes()).slice(-2) + ')';
      etat = 'ok';
    }
    el.btnSave.title = info;
    el.btnSave.setAttribute('data-etat', etat);
  }

  function toucher() {
    if (S.mode === 'evaluation') {
      /* Première saisie sur une version de fiche : cette version ne sera plus modifiée, une modification créera la suivante */
      var p = page();
      if (p.ref) MSP.biblio.figer(p.ref, p.fv);
      S.sale = true;
      majStatut();
    }
    clearTimeout(t.vignette);
    t.vignette = setTimeout(function () { rafraichirVignette(S.i); }, 300);
  }

  /* ----- Sauvegarde automatique (évaluation uniquement ; la conception est enregistrée par la bibliothèque) -----
     localStorage, une clé par stagiaire : concepteur_msp.autosave.<formation>.<code>.<identifiant>.
     Contenu v2 : { v: 2, enregistreLe, saisies } : seulement ce que l'évaluateur a saisi (MSP.model.saisies), avec la version
     de chaque fiche évaluée ; le contenu des fiches vient toujours de la bibliothèque. Lecture v1 { v: 1, donnees } (dossier
     complet) conservée pour les sauvegardes existantes : seules les saisies en sont reprises.
     Écriture toutes les 3 s, uniquement si l'état a changé depuis la dernière écriture. */
  /* Instantané = saisies de l'évaluateur. Sans document (accueil) : chaîne vide, jamais d'erreur. En conception : toujours « [] » */
  function instantane(doc) {
    doc = doc || S.doc;
    return doc ? JSON.stringify(MSP.model.saisies(doc)) : '';
  }
  function estModifie() { return !!S.doc && S.mode === 'evaluation' && instantane() !== S.ref; }

  /* Une sauvegarde par stagiaire (formation, code, identifiant) */
  function cleAutosave() {
    return S.stagiaire ? CLE_AUTOSAVE + '.' + S.stagiaire.formation + '.' + S.stagiaire.code + '.' + S.stagiaire.id : '';
  }

  function sauvegardeAuto() {
    if (!S.doc || S.mode !== 'evaluation' || !S.stagiaire) return;
    var snap = instantane();
    if (snap === S.dernierAuto) return;
    try {
      localStorage.setItem(cleAutosave(), JSON.stringify({ v: VERSION_AUTOSAVE, enregistreLe: new Date().toISOString(), saisies: JSON.parse(snap).concat(S.orphelines) }));
      S.dernierAuto = snap;
      S.alerteStockage = false;
      if (MSP.bilanLivret) MSP.bilanLivret.publier(S.doc, S.stagiaire);   // instantané du bilan pour le livret (bilan-livret.js)
      if (MSP.synchro) MSP.synchro.planifier();   // envoi au stockage central (cache local = ce localStorage)
    } catch {
      /* stockage plein ou indisponible : nouvel essai au prochain contrôle ; l'utilisateur est prévenu une seule fois (comme le mobile) */
      if (!S.alerteStockage) {
        S.alerteStockage = true;
        MSP.toast('Sauvegarde automatique impossible (stockage plein ou indisponible). Utiliser « Enregistrer en JSON ».', 'err');
      }
    }
  }

  /* Minimisation des données : les sauvegardes automatiques non réécrites depuis DUREE_AUTOSAVE_JOURS jours sont effacées au
     démarrage. Une sauvegarde illisible ou sans date valide est conservée (rien n'est supprimé dans le doute). */
  function purgerAutosaves() {
    try {
      var limite = Date.now() - DUREE_AUTOSAVE_JOURS * 86400000;
      var aSupprimer = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf(CLE_AUTOSAVE + '.') !== 0) continue;
        try {
          var d = Date.parse(JSON.parse(localStorage.getItem(k)).enregistreLe);
          if (!isNaN(d) && d < limite) aSupprimer.push(k);
        } catch { /* illisible : conservée */ }
      }
      aSupprimer.forEach(function (k) { localStorage.removeItem(k); });
    } catch { /* stockage indisponible */ }
  }

  /* Suppression des sauvegardes automatiques de tous les stagiaires d'une liste (formation, code) : appelée à la suppression d'une
     liste importée (modale-listes.js). Le sigle et le code ne contiennent jamais de point : le préfixe ne peut viser qu'une seule liste.
     Renvoie le nombre de sauvegardes effacées. */
  function supprimerSauvegardes(formation, code) {
    var prefixe = CLE_AUTOSAVE + '.' + formation + '.' + code + '.';
    var n = 0;
    try {
      var cles = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(prefixe) === 0) cles.push(k);
      }
      cles.forEach(function (cle) { localStorage.removeItem(cle); });
      n = cles.length;
      if (MSP.bilanLivret) MSP.bilanLivret.supprimerListe(formation, code);
      if (n && MSP.synchro) MSP.synchro.planifier();   // la suppression est propagée au stockage central
    } catch { /* stockage indisponible : rien à effacer */ }
    return n;
  }

  /** Relit la sauvegarde du stagiaire : saisies validées (MSP.model.saisiesValides), jamais de contenu de fiche. */
  function lireAutosave() {
    if (!S.stagiaire) return null;
    try {
      var brut = localStorage.getItem(cleAutosave());
      if (!brut) return null;
      var o = JSON.parse(brut);
      if (!o) return null;
      if (o.v === 2) return { saisies: MSP.model.saisiesValides(o.saisies) };
      if (o.v === 1) return { saisies: MSP.model.saisies(MSP.model.valider(o.donnees)) };
      return null;
    } catch { return null; }
  }
  /* Les versions de fiches portant une saisie ne doivent plus être modifiées (voir MSP.biblio.figer) */
  function figerSaisies(doc) {
    MSP.model.saisies(doc).forEach(function (s) { MSP.biblio.figer(s.ref, s.fv); });
  }

  /* ----- Page centrale ----- */
  function verifierDebordements() {
    var zones = $$('#sheet .z-body, #sheet .ev-txt, #sheet .ev-cmt, #sheet .z-title, #sheet .z-num, #sheet .z-ofc');
    var touches = new Set();
    zones.forEach(function (z) {
      if (z.scrollHeight > z.clientHeight + 1 || z.scrollWidth > z.clientWidth + 1) {
        var b = z.closest('.blk, .pg-title');
        if (b) touches.add(b);
      }
    });
    $$('#sheet .blk, #sheet .pg-title').forEach(function (b) { b.classList.toggle('ovf', touches.has(b)); });
  }

  function afficherPage() {
    var n = S.doc.pages.length;
    S.vue = 'msp';
    /* verrouContenu : en évaluation et pour les fiches du modèle (conception), contenu figé ; en évaluation seuls niveaux,
       observations, formateur et validation restent saisissables. En conception, zones de l'évaluateur et numéro figés (voir page.js) */
    var p = page(), conc = S.mode === 'conception';
    el.sheet.replaceChildren(MSP.construirePage(p, {
      editable: true, pageNo: S.i + 1, total: n, nomVerrouille: !!S.stagiaire, code: S.stagiaire ? S.stagiaire.code : '',
      verrouContenu: S.mode === 'evaluation' || !!p.socle, verrouEvaluation: conc, verrouNumero: conc
    }));
    MSP.editor.reinitialiser();
    majPager();
    majVue();
    verifierDebordements();
    majCompteurObs();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(verifierDebordements);
  }

  /* ----- Synthèse (fiche Bilan) : vue distincte, hors du pager, ouverte uniquement par sa vignette ----- */
  /* Reflète la vue courante : vignette de la synthèse sélectionnée, bouton PDF de la barre réservé aux MSP */
  function majVue() {
    var syn = S.vue === 'synthese';
    el.btnPdf.disabled = S.export || syn || S.mode === 'accueil';
    el.btnPdf.title = syn ? 'Synthèse : utiliser les boutons du pied de la page' : 'Exporter en PDF';
    el.synth.classList.toggle('is-current', syn);
    if (syn) el.btnSynth.setAttribute('aria-current', 'page'); else el.btnSynth.removeAttribute('aria-current');
  }

  /* Vignette fixe : recalculée à chaque changement de document ou de validation */
  function rendreSynthese() {
    el.synth.hidden = !S.stagiaire;
    if (!S.stagiaire) return;
    el.synthScale.replaceChildren(MSP.synthese.construire(S.doc, {}));
    el.synthNum.textContent = S.doc.pages.length + 1;
    var nb = MSP.synthese.calculer(S.doc).nbValidees;
    el.btnSynth.setAttribute('aria-label', 'Synthèse des MSP validées (' + nb + ' sur ' + S.doc.pages.length + ')');
  }

  function afficherSynthese(silencieux) {
    if (!S.stagiaire) return;
    S.vue = 'synthese';
    var pg = MSP.synthese.construire(S.doc, { editable: true });
    el.sheet.replaceChildren(pg);
    MSP.editor.reinitialiser();
    majPager();
    marquerVignette();
    majVue();
    function controle(annonce) {
      var n = MSP.synthese.verifier(pg);
      if (n && annonce) MSP.toast(n + (n > 1 ? ' commentaires dépassent' : ' commentaire dépasse') + ' leur cadre : texte coupé (pastille « Texte trop long »).', 'err');
    }
    controle(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (pg.isConnected) controle(!silencieux); });
    else controle(!silencieux);
    closeSidebar();
  }

  /* ----- Pagination (barre d'outils) ----- */
  function majPager() {
    var n = S.doc ? S.doc.pages.length : 0;   // accueil : pagination inactive
    el.pagerInput.value = n ? S.i + 1 : '';
    el.pagerInput.max = n;
    el.pagerInput.disabled = !n;
    el.pagerTotal.textContent = n;
    el.pagerFirst.disabled = el.pagerPrev.disabled = !n || S.i <= 0;
    el.pagerNext.disabled = el.pagerLast.disabled = !n || S.i >= n - 1;
  }
  /* Saisie d'un numéro de page : valeur bornée, champ resynchronisé même si la saisie est invalide */
  function allerSaisie() {
    var v = parseInt(el.pagerInput.value, 10);
    if (!isNaN(v)) go(v - 1);
    majPager();
  }

  /* ----- Colonne MSP (vignettes) ----- */
  var ICO_DEL = '<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function titreVignette(p) {
    var n = p.numero ? MSP.texteBrut(p.numero) : '';
    var t = p.titre ? MSP.texteBrut(p.titre) : '';
    var s = ((n ? 'MSP N° ' + n + (t ? ' : ' : '') : '') + t) || 'Sans titre';
    /* conception : fiche pas encore dans la liste des évaluations (titre ou situation à compléter) */
    return (S.mode === 'conception' && p.brouillon) ? s + ' (brouillon)' : s;
  }

  /* Cadenas rouge au centre de la vignette tant que la MSP est validée (retiré à la dévalidation) */
  function majVerrou(li, p) {
    var v = !!p.validation;
    $('.thumb-lock', li).hidden = !v;
    /* MSP validée : suppression de la page impossible (réordonner reste permis) */
    var del = $('[data-act="del"]', li);
    /* évaluation : liste des MSP figée ; conception : fiches du modèle non supprimables, fiche vierge inutile à supprimer */
    var conc = S.mode === 'conception';
    del.disabled = v || S.doc.pages.length < 2 || S.mode === 'evaluation' || (conc && (!!p.socle || !MSP.biblio.existe(p.ref)));
    del.title = v ? 'MSP validée : suppression impossible'
      : (conc ? (p.socle ? 'Fiche du modèle : lecture seule' : (MSP.biblio.estPubliee(p.ref) ? 'Retirer de la liste des évaluations (archiver)' : 'Supprimer le brouillon')) : 'Supprimer la page');
    if (v) {
      var b = $('.thumb-btn', li);
      b.setAttribute('aria-label', b.getAttribute('aria-label') + ' (validée)');
    }
  }

  function creerVignette(i) {
    var n = S.doc.pages.length;
    var p = S.doc.pages[i];
    var li = document.createElement('li');
    li.className = 'thumb' + (i === S.i ? ' is-current' : '');
    li.draggable = false;   // l'ordre des MSP est celui de leur numéro : pas de réordonnancement à la souris
    li.setAttribute('data-i', i);
    li.innerHTML =
      '<button type="button" class="thumb-btn" data-act="go"><span class="thumb-frame"><span class="thumb-scale" inert></span><img class="thumb-lock" src="images/lock.svg" alt="" draggable="false" hidden></span></button>' +
      '<div class="thumb-meta"><span class="thumb-num"></span><span class="thumb-title"></span></div>' +
      '<div class="thumb-tools">' +
        '<button type="button" class="ico" data-act="del" title="Supprimer la page" aria-label="Supprimer la page ' + (i + 1) + '"' + (n < 2 ? ' disabled' : '') + '>' + ICO_DEL + '</button>' +
      '</div>';
    $('.thumb-scale', li).appendChild(MSP.construirePage(p, { pageNo: i + 1, total: n, code: S.stagiaire ? S.stagiaire.code : '' }));
    $('.thumb-num', li).textContent = i + 1;
    $('.thumb-title', li).textContent = titreVignette(p);
    $('.thumb-btn', li).setAttribute('aria-label', 'Page ' + (i + 1) + ' : ' + titreVignette(p));
    if (i === S.i) $('.thumb-btn', li).setAttribute('aria-current', 'page');
    majVerrou(li, p);
    return li;
  }

  function rendreVignettes() {
    var n = S.doc.pages.length;
    el.thumbs.replaceChildren.apply(el.thumbs, S.doc.pages.map(function (_, i) { return creerVignette(i); }));
    el.count.textContent = n + (n > 1 ? ' pages' : ' page');
    rendreSynthese();
  }

  function rafraichirVignette(i) {
    var li = el.thumbs.children[i];
    if (!li) return;
    var n = S.doc.pages.length;
    var cible = $('.thumb-scale', li);
    cible.replaceChildren(MSP.construirePage(S.doc.pages[i], { pageNo: i + 1, total: n, code: S.stagiaire ? S.stagiaire.code : '' }));
    $('.thumb-title', li).textContent = titreVignette(S.doc.pages[i]);
    $('.thumb-btn', li).setAttribute('aria-label', 'Page ' + (i + 1) + ' : ' + titreVignette(S.doc.pages[i]));
    majVerrou(li, S.doc.pages[i]);
  }

  function marquerVignette() {
    $$('.thumb', el.thumbs).forEach(function (li, i) {
      var cur = S.vue === 'msp' && i === S.i;
      li.classList.toggle('is-current', cur);
      var b = $('.thumb-btn', li);
      if (cur) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    var c = el.thumbs.children[S.i];
    if (S.vue === 'msp' && c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' });
  }

  /* ----- Navigation (go) et tiroir mobile ----- */
  function go(i) {
    if (!S.doc) return;   // accueil : rien à parcourir
    i = bornes(i, 0, S.doc.pages.length - 1);
    if (i !== S.i || S.vue !== 'msp') {   // depuis la synthèse, toute navigation revient à une MSP
      S.i = i;
      afficherPage();
      marquerVignette();
    }
    closeSidebar();
  }

  function openSidebar() {
    el.sidebar.classList.add('open');
    el.overlay.classList.add('open');
    el.menuToggle.setAttribute('aria-expanded', 'true');
  }
  function closeSidebar() {
    el.sidebar.classList.remove('open');
    el.overlay.classList.remove('open');
    el.menuToggle.setAttribute('aria-expanded', 'false');
  }
  function toggleSidebar() {
    if (el.sidebar.classList.contains('open')) closeSidebar(); else openSidebar();
  }
  window.go = go;
  window.openSidebar = openSidebar;
  window.closeSidebar = closeSidebar;
  window.toggleSidebar = toggleSidebar;

  /* ----- Zoom ----- */
  function appliquerZoom() {
    el.sizer.style.width = (BASE_W * S.zoom) + 'px';
    el.sizer.style.height = (BASE_H * S.zoom) + 'px';
    el.sheet.style.transform = 'scale(' + S.zoom + ')';
    el.zoomLbl.textContent = Math.round(S.zoom * 100) + ' %';
    el.zoomFit.classList.toggle('on', S.ajuste);
    el.zoomFit.setAttribute('aria-pressed', S.ajuste ? 'true' : 'false');
    var off = S.mode === 'accueil';   // accueil : zoom inactif
    el.zoomOut.disabled = off || S.zoom <= PAS_ZOOM[0] + 0.001;
    el.zoomIn.disabled = off || S.zoom >= PAS_ZOOM[PAS_ZOOM.length - 1] - 0.001;
    el.zoomFit.disabled = off;
  }
  function ajuster() {
    var cs = getComputedStyle(el.stage);
    var w = el.stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var h = el.stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    S.zoom = bornes(Math.min(w / BASE_W, h / BASE_H), 0.2, 3);
    S.ajuste = true;
    appliquerZoom();
  }
  function zoomer(sens) {
    var z = S.zoom, cible;
    if (sens > 0) cible = PAS_ZOOM.filter(function (p) { return p > z + 0.005; })[0] || PAS_ZOOM[PAS_ZOOM.length - 1];
    else cible = PAS_ZOOM.filter(function (p) { return p < z - 0.005; }).pop() || PAS_ZOOM[0];
    S.zoom = cible;
    S.ajuste = false;
    appliquerZoom();
  }

  /* ----- Déplacement de la page à la souris : appui prolongé sur le bouton gauche, puis glissement -----
     Appui maintenu DELAI_MAIN ms sans bouger : le glissement déplace la page dans l'espace de travail.
     Un glissement lancé avant ce délai reste une sélection de texte normale. Souris uniquement (le tactile
     défile nativement). Sans effet si la page ne déborde pas (zoom inférieur ou égal à l'ajustement).
     Pendant le déplacement la page est inerte (CSS .panning) : aucune sélection, saisie ni déplacement de caractère. */
  var DELAI_MAIN = 350;   // durée d'appui avant déplacement (ms)
  var SEUIL_MAIN = 4;     // mouvement toléré pendant l'appui (px)
  var main = { timer: 0, id: -1, x: 0, y: 0, sl: 0, st: 0, actif: false };

  function stageDeborde() {
    return el.stage.scrollWidth > el.stage.clientWidth + 1 || el.stage.scrollHeight > el.stage.clientHeight + 1;
  }

  function finMain() {
    clearTimeout(main.timer);
    main.timer = 0;
    if (main.actif) { try { el.stage.releasePointerCapture(main.id); } catch { /* capture déjà relâchée */ } }
    main.actif = false;
    main.id = -1;
    el.stage.classList.remove('panning');
  }

  function demarrerMain() {
    main.timer = 0;
    if (main.id < 0 || !stageDeborde()) return;
    main.actif = true;
    main.sl = el.stage.scrollLeft;
    main.st = el.stage.scrollTop;
    try { el.stage.setPointerCapture(main.id); } catch { /* capture indisponible : le glissement reste suivi dans l'espace de travail */ }
    el.stage.classList.add('panning');
  }

  function brancherMain() {
    el.stage.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || main.id >= 0) return;
      /* clic sur une barre de défilement : comportement natif conservé */
      var r = el.stage.getBoundingClientRect();
      if (e.clientX - r.left >= el.stage.clientWidth || e.clientY - r.top >= el.stage.clientHeight) return;
      /* appui sur une zone de texte alors qu'un texte est sélectionné : la sélection est réduite à un point avant que
         le navigateur ne traite l'appui (un clic le ferait de toute façon), sinon il prépare un glisser-déposer de
         texte qui bloquerait le déplacement. Le contenu n'est jamais modifié. */
      if (!e.shiftKey && stageDeborde() && e.target.closest && e.target.closest('.zone')) {
        var sel = window.getSelection();
        if (sel && sel.rangeCount && !sel.isCollapsed) sel.collapseToStart();
      }
      main.id = e.pointerId;
      main.x = e.clientX;
      main.y = e.clientY;
      main.timer = setTimeout(demarrerMain, DELAI_MAIN);
    });
    el.stage.addEventListener('pointermove', function (e) {
      if (e.pointerId !== main.id) return;
      if (main.actif) {
        el.stage.scrollLeft = main.sl - (e.clientX - main.x);
        el.stage.scrollTop = main.st - (e.clientY - main.y);
      } else if (Math.abs(e.clientX - main.x) > SEUIL_MAIN || Math.abs(e.clientY - main.y) > SEUIL_MAIN) {
        finMain();   // mouvement avant la fin du délai : sélection de texte normale
      }
    });
    /* relâchement : écouté sur le document, y compris avant la fin du délai et hors de l'espace de travail */
    ['pointerup', 'pointercancel'].forEach(function (nom) {
      document.addEventListener(nom, function (e) { if (e.pointerId === main.id) finMain(); });
    });
    el.stage.addEventListener('lostpointercapture', function (e) { if (e.pointerId === main.id) finMain(); });
    window.addEventListener('blur', finMain);
    /* pendant le déplacement : aucune sélection de texte */
    document.addEventListener('selectstart', function (e) { if (main.actif) e.preventDefault(); });
    /* pas de glisser-déposer natif de texte ou d'image depuis la page (le dépôt y est déjà interdit) */
    el.sheet.addEventListener('dragstart', function (e) { e.preventDefault(); });
  }

  /* ----- Document ----- */
  /* Mode stagiaire : le document porte l'identité du stagiaire choisi (officier évalué verrouillé dans toutes les MSP) */
  function adopterStagiaire(doc) {
    if (!S.stagiaire) return;
    doc.stagiaire = JSON.parse(JSON.stringify(S.stagiaire));
    MSP.model.appliquerIdentite(doc);
  }

  function remplacerDocument(doc, sale) {
    adopterStagiaire(doc);
    S.doc = doc;
    S.i = 0;
    S.sale = !!sale;
    S.enregistreA = null;
    afficherPage();
    rendreVignettes();
    if (S.ajuste) ajuster();
    S.ref = sale ? '' : instantane();   // référence de l'avertissement de fermeture : création, import ou réinitialisation
    sauvegardeAuto();
    majStatut();
  }

  /* ----- Modes : accueil, évaluation, conception ----- */
  /* Reflète le mode dans l'interface : attribut .app[data-mode] (css/accueil.css) et boutons sans objet selon le mode */
  function majMode() {
    el.app.setAttribute('data-mode', S.mode);
    el.btnSave.disabled = S.mode === 'accueil';
    el.btnOuvrir.disabled = S.mode === 'accueil';   // ouvrir() sans document ne fait rien
    el.btnOuvrir.title = S.mode === 'conception' ? 'Importer des fiches (JSON), Ctrl+O' : 'Ouvrir un dossier (JSON), Ctrl+O';
    el.btnAjouter.disabled = S.mode !== 'conception';   // évaluation : liste des MSP figée ; accueil : aucun document
    el.btnListeStagiaires.disabled = S.mode !== 'accueil';      // fenêtre « +/- Liste officiers-élèves » : accueil uniquement (aucun document ouvert)
    el.btnCreerMsp.disabled = S.mode === 'evaluation';       // création de fiche : accueil (ouvre la conception) ou conception
    if (S.mode !== 'accueil') el.btnEvaluer.disabled = false;   // accueil : grisé tant que la carte est affichée (accueil.js, majBoutonEvaluer)
  }

  /* Saisies d'un fichier ou d'une sauvegarde qui ne correspondent à aucune fiche affichée (fiche archivée ou supprimée,
     version inconnue) : message d'alerte. Les saisies restent conservées dans la sauvegarde automatique. */
  function noteIgnorees(n) {
    return n ? ' Attention : ' + n + (n > 1 ? ' MSP ne correspondent' : ' MSP ne correspond') + ' à aucune fiche disponible (fiche archivée, supprimée ou version inconnue) : saisies non affichées.' : '';
  }

  /* Ouvre un document dans un mode. Ordre : sauvegarde du travail en cours, état remis à zéro, reprise de la sauvegarde
     automatique propre au stagiaire (évaluation), affichage. base : document de départ (MSP publiées du stagiaire ou
     liste de conception). */
  function ouvrirDocument(mode, stagiaire, base) {
    if (S.doc) sauvegardeAuto();
    clearTimeout(t.vignette);
    reinitialiserOutils();
    S.mode = mode;
    S.stagiaire = stagiaire;   // avant lireAutosave : la clé de sauvegarde en dépend
    S.vue = 'msp';
    S.i = 0;
    S.sale = false;
    S.enregistreA = null;
    S.orphelines = [];
    S.doc = base;
    S.ref = instantane();
    var restaure = false;
    var note = '';
    if (mode === 'evaluation') {
      /* Sauvegarde du stagiaire : seules les saisies de l'évaluateur sont reprises, le contenu des fiches reste celui de la bibliothèque */
      var sauve = lireAutosave();
      if (sauve) {
        var res = MSP.model.appliquerSaisies(S.doc, sauve.saisies);
        S.orphelines = res.orphelines;
        note = noteIgnorees(res.ignorees);
        figerSaisies(S.doc);
        if (instantane() !== S.ref) { S.sale = true; S.ref = ''; restaure = true; }
      }
    }
    S.dernierAuto = restaure ? '' : instantane();   // restauration : réécriture au prochain contrôle
    if (mode === 'evaluation' && MSP.bilanLivret) MSP.bilanLivret.publier(S.doc, stagiaire);   // les évaluations déjà saisies sont publiées pour le livret dès l'ouverture
    majMode();
    afficherPage();
    rendreVignettes();
    ajuster();
    majStatut();
    majHome();
    majSync();
    document.title = stagiaire ? 'Concepteur MSP · ' + stagiaire.identite : 'Concepteur MSP · Conception';
    if (mode === 'conception') ouvrirOutils();   // conception : tous les outils de mise en forme sont ouverts
    if (restaure) MSP.toast('Sauvegarde automatique restaurée.' + note, note ? 'err' : '');
    else if (note) MSP.toast(note.trim(), 'err');
  }

  /* Évaluation d'un stagiaire (sel : résultat de MSP.portail.resoudre) : les MSP publiées, contenu des fiches verrouillé.
     ref (facultatif) : fiche sur laquelle s'ouvre l'éditeur (choix fait sur la carte d'accueil) ; toutes les MSP du stagiaire restent chargées
     (sauvegarde automatique, synthèse et pager inchangés). Sans ref : première MSP. */
  function ouvrirEvaluation(sel, ref) {
    if (S.mode !== 'accueil' || !sel) return;
    /* Évaluation seulement sur l'officier-élève transmis par le livret (MSP.contexte) : msp ouvert directement ne laisse aucune saisie */
    if (!MSP.contexte || !MSP.contexte.autorise(sel)) { MSP.toast('Ouvre les MSP depuis le livret d\u2019un officier-\u00e9l\u00e8ve : la saisie est bloqu\u00e9e.', 'err'); return; }
    var doc;
    try { doc = MSP.model.documentStagiaire(sel); }
    catch (e) { MSP.toast('Ouverture impossible : ' + e.message + '.', 'err'); return; }
    ouvrirDocument('evaluation', sel, doc);
    if (!ref || !S.doc) return;
    var k = -1;
    S.doc.pages.forEach(function (p, i) { if (p.ref === ref) k = i; });
    if (k > 0) go(k);
  }

  /* Conception : une fiche vierge, puis les fiches de la bibliothèque (modèle en lecture seule, fiches créées modifiables) */
  function ouvrirConception() {
    if (S.mode !== 'accueil') return;
    ouvrirDocument('conception', null, { format: MSP.model.FORMAT, version: MSP.model.VERSION, nom: 'Fiches MSP', pages: MSP.biblio.pagesConception(null) });
  }

  /* Conception : liste reconstruite depuis la bibliothèque (import, archivage, suppression), page `refCible` conservée si elle existe.
     La fiche vierge non touchée est conservée. */
  function rechargerConception(refCible) {
    var vierge = S.doc.pages.filter(function (p) { return !p.socle && !MSP.biblio.existe(p.ref); })[0] || null;
    var pages = MSP.biblio.pagesConception(vierge);
    var i = 0;
    pages.forEach(function (p, k) { if (p.ref === refCible) i = k; });
    S.doc.pages = pages;
    S.i = i;
    afficherPage();
    rendreVignettes();
    marquerVignette();
  }

  /* Retour à l'écran d'accueil : plus aucun document ouvert. L'appelant (retourAccueil) a déjà sauvegardé le travail. */
  function afficherAccueil() {
    clearTimeout(t.vignette);
    if (el.toast) MSP.toastFermer();   // un message du document quitté ne doit pas rester affiché sur l'accueil
    reinitialiserOutils();
    S.doc = null; S.stagiaire = null; S.mode = 'accueil'; S.vue = 'msp';
    S.i = 0; S.sale = false; S.enregistreA = null; S.ref = ''; S.dernierAuto = ''; S.orphelines = [];
    el.sheet.replaceChildren();
    el.thumbs.replaceChildren();
    el.count.textContent = '';
    el.synth.hidden = true;
    MSP.editor.reinitialiser();
    majMode();
    majPager();
    majVue();
    majStatut();
    majHome();
    appliquerZoom();
    document.title = 'Concepteur MSP · ENSOSP';
    if (MSP.accueil) MSP.accueil.reinitialiser();
    closeSidebar();
  }

  /* Ctrl+O : évaluation, ouvre un dossier de stagiaire (JSON) ; conception, importe un fichier de fiches (JSON) */
  function ouvrir() {
    if (!S.doc) return;   // accueil : aucun document dans lequel ouvrir un fichier
    el.fichier.value = '';
    el.fichier.click();
  }

  /* Conception : fichier de fiches (MSP.biblio.exporter). Les fiches sont fusionnées par identifiant avec la bibliothèque,
     rien n'est remplacé ni supprimé. Un dossier de stagiaire est refusé (il relève de l'évaluation). */
  function importerFiches(obj, nomFichier) {
    var res;
    try { res = MSP.biblio.importer(obj); }
    catch (e) { MSP.toast('Import impossible : ' + e.message + '.', 'err'); return; }
    rechargerConception(S.doc && page() ? page().ref : '');
    var n = res.ajoutees, m = res.misesAJour;
    MSP.toast('« ' + nomFichier + ' » importé : ' + n + (n > 1 ? ' fiches ajoutées' : ' fiche ajoutée') + ', ' + m + (m > 1 ? ' mises à jour' : ' mise à jour') +
      (res.renumerotees ? ', ' + res.renumerotees + (res.renumerotees > 1 ? ' renumérotées' : ' renumérotée') + ' (numéro déjà utilisé)' : '') + '.', 'ok');
  }

  function lireFichier(f) {
    if (!f) return;
    if (f.size > TAILLE_MAX_FICHIER) { MSP.toast('Fichier trop volumineux (20 Mo maximum).', 'err'); return; }
    var r = new FileReader();
    r.onerror = function () { MSP.toast('Lecture du fichier impossible.', 'err'); };
    r.onload = function () {
      var obj;
      try { obj = JSON.parse(r.result); }
      catch { MSP.toast('Ouverture impossible : fichier JSON illisible.', 'err'); return; }
      if (S.mode === 'conception') {
        if (obj && obj.format === MSP.model.FORMAT) { MSP.toast('Import impossible : ce fichier est un dossier d’officier-élève, à ouvrir depuis l\'évaluation.', 'err'); return; }
        importerFiches(obj, f.name);
        return;
      }
      var doc;
      try { doc = MSP.model.valider(obj); }
      catch (e) { MSP.toast('Ouverture impossible : ' + e.message + '.', 'err'); return; }
      if (S.stagiaire && doc.stagiaire && (doc.stagiaire.id !== S.stagiaire.id || doc.stagiaire.code !== S.stagiaire.code)) {
        MSP.toast('Ouverture impossible : ce fichier concerne ' + doc.stagiaire.id + ' (' + doc.stagiaire.code + ').', 'err');
        return;
      }
      /* Évaluation : seules les saisies de l'évaluateur (niveaux, observations, formateur, validation) sont reprises du fichier,
         le contenu des fiches reste celui de la bibliothèque (un fichier modifié ne peut pas altérer les fiches) */
      var base, res;
      try { base = MSP.model.documentStagiaire(S.stagiaire); }
      catch (e) { MSP.toast('Ouverture impossible : ' + e.message + '.', 'err'); return; }
      res = MSP.model.fusionnerEvaluation(base, doc);
      var note = noteIgnorees(res.ignorees);
      var pret = S.sale ? confirmer('Des modifications ne sont pas enregistrées. Ouvrir « ' + f.name + ' » sans les enregistrer ?', 'Ouvrir', true) : Promise.resolve(true);
      pret.then(function (ok) {
        if (!ok) return;
        S.orphelines = res.orphelines;
        S.dernierAuto = '';   // réécriture immédiate de la sauvegarde automatique (saisies du fichier et saisies non affichées)
        figerSaisies(base);
        remplacerDocument(base, false);
        MSP.toast('« ' + f.name + ' » ouvert (' + base.pages.length + (base.pages.length > 1 ? ' pages' : ' page') + ').' + note, note ? 'err' : '');
      });
    };
    r.readAsText(f, 'utf-8');
  }

  /* Évaluation : dossier du stagiaire en JSON. Conception : fichier des fiches créées (sauvegarde et transfert vers un autre poste) */
  function enregistrer() {
    if (!S.doc) return;   // accueil : rien à enregistrer
    if (S.mode === 'conception') {
      MSP.biblio.vider();
      proteger(function () { return MSP.export.jsonBiblio(MSP.biblio.exporter()); }).then(function (res) {
        if (res === 'annule') return;
        MSP.toast(res === 'ok' ? 'Fiches exportées.' : 'Fiches téléchargées (dossier Téléchargements).');
      }, function (e) { MSP.toast('Export impossible : ' + e.message + '.', 'err'); });
      return;
    }
    var snap = instantane();   // état réellement exporté (le document peut évoluer pendant la fenêtre "Enregistrer sous")
    proteger(function () { return MSP.export.json(S.doc); }).then(function (res) {
      if (res === 'annule') return;
      S.ref = snap;
      S.sale = instantane() !== snap;
      S.enregistreA = new Date();
      majStatut();
      MSP.toast(res === 'ok' ? 'Document enregistré.' : 'Document téléchargé (dossier Téléchargements).');
    }, function (e) { MSP.toast('Enregistrement impossible : ' + e.message + '.', 'err'); });
  }

  /* portee : 'courante' (MSP affichée), 'toutes' (toutes les MSP dans un seul et unique fichier PDF),
     'bilan' (fiche Bilan seule) ou 'validees-bilan' (MSP retenues par le bilan, puis le bilan, dans un seul fichier) */
  function exporterPDF(portee) {
    if (S.export) return;
    var indices = null, avecBilan = false;
    if (portee === 'courante') indices = [S.i];
    else if (portee === 'bilan' || portee === 'validees-bilan') {
      if (!S.stagiaire) return;   // bilan : mode stagiaire uniquement (options masquées sinon)
      var syn = MSP.synthese.calculer(S.doc);
      if (!syn.nbValidees) { MSP.toast('Aucune MSP validée : bilan indisponible.', 'err'); return; }
      if (portee === 'validees-bilan') {
        indices = syn.rows.map(function (r) { return r.i; });   // mêmes MSP que le bilan (ordre par numéro, 8 au plus)
        avecBilan = true;
      }
    }
    S.export = true;
    el.btnPdf.disabled = true;
    el.btnPdf.setAttribute('aria-busy', 'true');
    function fin() { S.export = false; majVue(); el.btnPdf.removeAttribute('aria-busy'); }
    if (portee === 'bilan') MSP.toast('Génération du PDF du bilan…', '', true);
    proteger(function () {
      if (portee === 'bilan') return MSP.export.pdfSynthese(S.doc);
      return MSP.export.pdf(S.doc, function (i, n) { MSP.toast('Génération du PDF : page ' + i + ' / ' + n + '…', '', true); }, indices, avecBilan);
    }).then(function (res) {
      fin();
      if (res === 'annule') { MSP.toastFermer(); return; }
      MSP.toast(res === 'ok' ? 'PDF exporté.' : 'PDF téléchargé (dossier Téléchargements).', 'ok');
    }, function (e) {
      fin();
      MSP.toast('Export PDF impossible : ' + e.message + '.', 'err');
    });
  }

  /* Synthèse : format 'pdf' (une page A4 paysage) ou 'json' (dossier complet : 16 MSP et chiffres de la synthèse) */
  function exporterSynthese(format) {
    if (S.export || S.vue !== 'synthese') return;
    S.export = true;
    majVue();
    var coupes = $$('#sheet .sy-ovf').length;
    function fin() { S.export = false; majVue(); }
    var pdf = format === 'pdf';
    if (pdf) MSP.toast('Génération du PDF de la synthèse…', '', true);
    proteger(function () { return pdf ? MSP.export.pdfSynthese(S.doc) : MSP.export.jsonSynthese(S.doc); }).then(function (res) {
      fin();
      if (res === 'annule') { MSP.toastFermer(); return; }
      var msg = (pdf ? 'PDF de la synthèse' : 'Fiche (dossier et synthèse, JSON)') + (res === 'ok' ? (pdf ? ' exporté.' : ' enregistrée.') : (pdf ? ' téléchargé' : ' téléchargée') + ' (dossier Téléchargements).');
      if (coupes) MSP.toast(msg + ' Attention : ' + coupes + (coupes > 1 ? ' commentaires coupés' : ' commentaire coupé') + ' (texte trop long).', 'err');
      else MSP.toast(msg, 'ok');
    }, function (e) {
      fin();
      MSP.toast('Export impossible : ' + e.message + '.', 'err');
    });
  }

  /* ----- Pages ----- */
  /* Conception : « + MSP » ouvre la fiche vierge (celle déjà en tête si elle n'a pas été touchée, sinon une nouvelle).
     Elle entre dans la bibliothèque à sa première saisie. */
  function ajouterPage() {
    if (!S.doc || S.mode !== 'conception') return;   // évaluation : liste des MSP figée
    var k = -1;
    S.doc.pages.forEach(function (p, j) { if (k < 0 && !p.socle && !MSP.biblio.existe(p.ref)) k = j; });
    if (k < 0) { S.doc.pages.unshift(MSP.biblio.nouveauBrouillon()); k = 0; }
    S.vue = 'msp';
    S.i = k;
    afficherPage();
    rendreVignettes();
    marquerVignette();
    closeSidebar();
    ouvrirOutils();
  }

  /* Conception : brouillon jamais publié = suppression définitive ; fiche publiée = archivage (retirée de la liste des
     évaluations, évaluations déjà saisies conservées). Fiches du modèle : jamais. */
  function supprimerPage(i) {
    var p = S.doc && S.doc.pages[i];
    if (!p || S.mode !== 'conception' || p.socle || !MSP.biblio.existe(p.ref)) return;
    var publiee = MSP.biblio.estPubliee(p.ref);
    var msg = publiee
      ? 'Retirer « ' + titreVignette(p) + ' » de la liste des évaluations ? Les évaluations déjà saisies sont conservées ; les prochaines évaluations ne proposeront plus cette MSP.'
      : 'Supprimer définitivement le brouillon « ' + titreVignette(p) + ' » ?';
    confirmer(msg, publiee ? 'Retirer' : 'Supprimer', true).then(function (ok) {
      if (!ok) return;
      var fait = publiee ? MSP.biblio.archiver(p.ref) : MSP.biblio.supprimerBrouillon(p.ref);
      if (!fait) { MSP.toast('Cette fiche ne peut pas être supprimée : une évaluation l\'utilise.', 'err'); return; }
      rechargerConception(page().ref === p.ref ? '' : page().ref);
      MSP.toast(publiee ? 'Fiche retirée de la liste des évaluations.' : 'Brouillon supprimé.');
    });
  }

  /* ----- Vignettes : navigation et suppression -----
     Ordre des MSP = ordre de leur numéro (modèle et fiches créées) : aucun déplacement à la souris (li.draggable = false). */
  function brancherVignettes() {
    el.thumbs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      var li = e.target.closest('.thumb');
      if (!b || !li) return;
      var i = +li.getAttribute('data-i');
      var act = b.getAttribute('data-act');
      if (act === 'go') go(i);
      else if (act === 'del') supprimerPage(i);
    });
  }

  /* ----- Validation de la MSP : horodatage à la validation, retrait après confirmation ----- */
  function appliquerValidation() {
    afficherPage();
    rafraichirVignette(S.i);
    rendreSynthese();
    toucher();
  }
  /* Conditions pour valider une MSP : complexité choisie, niveau saisi sur les 4 lignes d'évaluation, nom du formateur renseigné.
     Renvoie la liste des conditions { ok, txt } (txt précise les lignes d'évaluation encore sans niveau). */
  var LIBELLES_LIGNES = ['Compétence', 'Savoir-agir', 'Attitudes', 'Connaissances'];
  function conditionsValidation(p) {
    var manquantes = [];
    LIBELLES_LIGNES.forEach(function (lib, i) {
      var l = p.evaluation && p.evaluation.lignes && p.evaluation.lignes[i];
      if (!l || !l.niveau) manquantes.push(lib);
    });
    return [
      { ok: MSP.model.COMPLEXITES.indexOf(p.complexite) >= 0, txt: 'Complexité de la MSP : Simple, Dérivée ou Complexe' },
      { ok: manquantes.length === 0, txt: 'Évaluation : un niveau (A, ECA, NA ou NE) sur chacune des 4 lignes' + (manquantes.length ? ' (manquant : ' + manquantes.join(', ') + ')' : '') },
      { ok: !!MSP.texteBrut(p.formateur && p.formateur.nom) || !!(MSP.contexte && MSP.contexte.formateur()), txt: 'Nom du formateur (FORACC / Formateur)' }
    ];
  }
  /* Fenêtre d'information : toutes les conditions avec leur état. Contenu écrit en textContent (aucun HTML injecté). */
  function afficherConditionsValidation(conds) {
    if (!el.dlgValid || el.dlgValid.open) return;
    el.dlgValidListe.textContent = '';
    conds.forEach(function (c) {
      var li = document.createElement('li');
      li.className = c.ok ? 'ok' : 'ko';
      var ic = document.createElement('span'); ic.className = 'valid-ic'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = c.ok ? '✓' : '✕';
      var tx = document.createElement('span'); tx.className = 'valid-txt'; tx.textContent = c.txt;
      var et = document.createElement('span'); et.className = 'valid-etat'; et.textContent = c.ok ? 'Renseigné' : 'À renseigner';
      li.appendChild(ic); li.appendChild(tx); li.appendChild(et);
      el.dlgValidListe.appendChild(li);
    });
    el.dlgValid.showModal();
  }
  function basculerValidation() {
    var p = page();
    if (!p.validation) {
      var conds = conditionsValidation(p);
      if (conds.some(function (c) { return !c.ok; })) { afficherConditionsValidation(conds); return; }
      /* Formateur connecté depuis le livret : son nom (si le champ est vide) et son rôle (FORACC ou RP) sont enregistrés avec la validation et sa date */
      var fo = MSP.contexte && MSP.contexte.formateur();
      if (fo) {
        if (!MSP.texteBrut(p.formateur.nom)) p.formateur.nom = fo.nom.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        p.formateur.role = fo.libelle;
      }
      p.validation = new Date().toISOString();
      appliquerValidation();
      return;
    }
    confirmer('Retirer la validation de cette MSP ?', 'Retirer', true).then(function (ok) {
      if (!ok) return;
      p.validation = '';
      appliquerValidation();
    });
  }

  /* ----- Saisie dans la page ----- */
  /* Conception : le contenu de la fiche est reporté dans la bibliothèque à chaque saisie (enregistrement local différé,
     écriture dans le dossier de l'application ensuite). Informe l'utilisateur de la publication ou d'une nouvelle version. */
  function reporterConception() {
    var p = page();
    var evt = MSP.biblio.majDepuisPage(p);
    clearTimeout(t.vignette);
    t.vignette = setTimeout(function () { rafraichirVignette(S.i); }, 300);
    if (!evt) return;
    var n = MSP.texteBrut(p.numero);
    if (evt.version) MSP.toast('MSP N° ' + n + ' : nouvelle version (v' + evt.version + '). Les évaluations déjà commencées gardent la version précédente.', 'ok');
    else if (evt.publiee) MSP.toast('MSP N° ' + n + ' ajoutée à la liste des évaluations.', 'ok');
    else if (evt.retiree) MSP.toast('MSP N° ' + n + ' retirée de la liste des évaluations (titre ou situation vide).');
  }

  /* Niveau de complexité (Simple, Dérivée, Complexe) : propriété de la fiche, choisie par le formateur en conception comme en évaluation.
     Enregistré dans la bibliothèque (jamais dans les saisies du stagiaire) ; ne fige pas la version de la fiche (pas de toucher()).
     Un second clic sur la case cochée la décoche. */
  function choisirComplexite(niv) {
    var p = page();
    if (!p || p.validation || MSP.model.COMPLEXITES.indexOf(niv) < 0) return;
    p.complexite = p.complexite === niv ? '' : niv;
    MSP.biblio.definirComplexite(p.ref, p.complexite);
    $$('#sheet .cx-opt').forEach(function (x) {
      var on = x.getAttribute('data-cx') === p.complexite;
      x.classList.toggle('on', on);
      x.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    clearTimeout(t.vignette);
    t.vignette = setTimeout(function () { rafraichirVignette(S.i); }, 300);
  }

  /* Catégorie de situation : propriété de la fiche, choisie en conception uniquement (fiches créées) ; verrouillée en évaluation et sur les
     fiches du modèle. Enregistrée dans la bibliothèque (jamais dans les saisies du stagiaire) ; ne fige pas la version (pas de toucher()).
     Le libellé visible (.cat-txt) est mis à jour sur place, sans reconstruire la page. */
  function choisirCategorie(sel) {
    var p = page();
    if (!p || p.socle || p.validation || S.mode !== 'conception') return;
    p.categorie = MSP.model.categorieValide(sel.value);
    MSP.biblio.definirCategorie(p.ref, p.categorie);
    var cell = sel.closest('.pg-tb-cat');
    if (cell) {
      var txt = cell.querySelector('.cat-txt');
      if (txt) txt.textContent = sel.options[sel.selectedIndex].text;
      cell.classList.toggle('vide', !p.categorie);
    }
    clearTimeout(t.vignette);
    t.vignette = setTimeout(function () { rafraichirVignette(S.i); }, 300);
  }

  /* Plafonne le texte d'une zone (frappe ou collage) et replace le curseur à la fin */
  function limiterZone(z, max) {
    var t = z.textContent;
    if (t.length <= max) return;
    t = t.slice(0, max);
    if (/[\uD800-\uDBFF]$/.test(t)) t = t.slice(0, -1);   // jamais de moitié de caractère composé
    z.textContent = t;
    var r = document.createRange(), s = window.getSelection();
    r.selectNodeContents(z); r.collapse(false);
    s.removeAllRanges(); s.addRange(r);
  }

  /* Axes d'amélioration : plafond MSP.model.MAX_OBSERVATIONS caractères (texte brut). Compteur visible ; le texte déjà saisi plus long
     n'est jamais tronqué (il est signalé en rouge) : seule la nouvelle frappe ou le collage est limité. */
  function majCompteurObs() {
    var c = el.sheet.querySelector('[data-obs-cnt]'), z = el.sheet.querySelector('.z-body[data-key="observations"]');
    if (!c || !z) return;
    var max = MSP.model.MAX_OBSERVATIONS, n = MSP.texteBrut(z.innerHTML).length;
    c.textContent = n > max ? n + ' / ' + max + ' caractères : trop long, à raccourcir (coupé en page 7 du livret)' : n + ' / ' + max + ' caractères';
    c.classList.toggle('trop', n > max);
    c.classList.toggle('proche', n <= max && n >= max * 0.85);
  }
  function limiterSaisieObs(e) {
    var z = e.target.closest && e.target.closest('.zone[data-key="observations"]');
    if (!z || page().validation) return;
    var t = e.inputType || '';
    if (['insertText', 'insertFromPaste', 'insertFromDrop', 'insertReplacementText'].indexOf(t) < 0) return;
    var max = MSP.model.MAX_OBSERVATIONS, cur = MSP.texteBrut(z.innerHTML).length;
    var sel = window.getSelection(), retire = (sel && !sel.isCollapsed && z.contains(sel.anchorNode)) ? MSP.texteBrut(sel.toString()).length : 0;
    var texte = t === 'insertText' ? (e.data || '') : (e.dataTransfer ? e.dataTransfer.getData('text/plain') : (e.data || ''));
    texte = texte.replace(/\s+/g, ' ');
    var place = max - (cur - retire);
    if (texte.length <= place) return;
    e.preventDefault();
    if (place > 0) document.execCommand('insertText', false, texte.slice(0, place));
    MSP.toast('Axes d\u2019am\u00e9lioration limit\u00e9s \u00e0 ' + max + ' caract\u00e8res (3 lignes en page 7 du livret).');
  }

  function brancherFeuille() {
    MSP.editor.brancherFeuille(el.sheet);
    el.sheet.addEventListener('beforeinput', limiterSaisieObs);

    el.sheet.addEventListener('change', function (e) {
      var sc = e.target.closest && e.target.closest('[data-cat]');
      if (sc) choisirCategorie(sc);
    });

    el.sheet.addEventListener('input', function (e) {
      var z = e.target.closest && e.target.closest('.zone');
      if (!z || page().validation) return;   // MSP validée : contenu figé
      var cle = z.getAttribute('data-key');
      if (S.mode === 'evaluation' && !MSP.model.cleEvaluation(cle)) return;   // évaluation : contenu de la fiche verrouillé
      /* conception : fiches du modèle en lecture seule ; seuls les champs de contenu sont reportés (ni numéro, ni saisies d'évaluateur) */
      if (S.mode === 'conception' && (page().socle || !MSP.model.cleConception(cle))) return;
      if (z.hasAttribute('data-single') && !z.textContent && z.innerHTML) z.innerHTML = '';
      /* texte d'une ligne d'évaluation vidé : retire le <br> résiduel pour que :empty réaffiche le texte indicatif */
      else if (z.classList.contains('ev-desc') && !z.textContent && !z.querySelector('img') && z.innerHTML) z.innerHTML = '';
      if (/\.commentaire$/.test(cle)) limiterZone(z, MSP.model.MAX_COMMENTAIRE);   // commentaire d'évaluation : longueur plafonnée
      MSP.editor.normaliser(z);
      /* Le modèle ne reçoit jamais le HTML brut de la zone (extension de navigateur, correcteur, etc.) : même assainissement qu'à l'ouverture d'un fichier */
      if (MSP.model.ecrire(page(), cle, MSP.sanitize(z.innerHTML, z.hasAttribute('data-single'), cle === 'ressources'))) {
        if (S.mode === 'conception') reporterConception(); else toucher();
      }
      MSP.editor.planifier();
      verifierDebordements();
      if (cle === 'observations') majCompteurObs();
    });

    el.sheet.addEventListener('click', function (e) {
      /* Intitulé d'évaluation (figé) : le clic place le curseur à la fin du texte de la ligne, s'il est modifiable */
      var lr = e.target.closest('.ev-lblrow');
      if (lr) {
        var d = lr.parentNode.querySelector('.ev-desc[contenteditable="true"]');
        if (d) {
          d.focus();
          var r = document.createRange(), s = window.getSelection();
          r.selectNodeContents(d); r.collapse(false);
          s.removeAllRanges(); s.addRange(r);
          ouvrirOutils();
        }
        return;
      }
      var sy = e.target.closest('[data-sy]');
      if (sy) { exporterSynthese(sy.getAttribute('data-sy')); return; }
      if (e.target.closest('[data-valider]')) { basculerValidation(); return; }
      var cx = e.target.closest('[data-cx]');
      if (cx) { choisirComplexite(cx.getAttribute('data-cx')); return; }
      var b = e.target.closest('.rb');
      if (!b || page().validation) return;   // MSP validée : niveaux figés (boutons rendus en pastilles statiques)
      var ligne = +b.getAttribute('data-row');
      var niv = b.getAttribute('data-niv');
      var l = page().evaluation.lignes[ligne];
      if (!l) return;
      l.niveau = l.niveau === niv ? '' : niv;
      $$('#sheet .rb[data-row="' + ligne + '"]').forEach(function (x) {
        var on = x.getAttribute('data-niv') === l.niveau;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      toucher();
    });
  }

  /* ----- Menu déroulant des couleurs ----- */
  function placerCouleurs() {
    var r = el.colorBtn.getBoundingClientRect();
    el.colorPop.style.top = (r.bottom + 6) + 'px';
    el.colorPop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - el.colorPop.offsetWidth - 8)) + 'px';
  }
  function ouvrirCouleurs() {
    el.colorPop.hidden = false;
    placerCouleurs();
    el.colorBtn.setAttribute('aria-expanded', 'true');
  }
  function fermerCouleurs() {
    if (el.colorPop.hidden) return;
    el.colorPop.hidden = true;
    el.colorBtn.setAttribute('aria-expanded', 'false');
  }
  function brancherCouleurs() {
    el.colorBtn.addEventListener('click', function () { if (el.colorPop.hidden) ouvrirCouleurs(); else fermerCouleurs(); });
    /* le choix d'une couleur (traité par editor.js) referme le menu */
    el.colorPop.addEventListener('click', function (e) { if (e.target.closest('.sw')) fermerCouleurs(); });
    document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.color-menu')) fermerCouleurs(); });
    $('.toolbar').addEventListener('scroll', fermerCouleurs);
    window.addEventListener('resize', fermerCouleurs);
  }

  /* ----- Fenêtre d'export PDF ----- */
  /* Options (radios rendus en interrupteurs) : aucune allumée à l'ouverture, Valider inactif tant qu'aucune n'est choisie.
     Options du bilan : masquées sans stagiaire (conception), inactives sans MSP validée. Compteurs recalculés à chaque ouverture. */
  function ouvrirExport() {
    if (!S.doc || S.export || el.dlgExport.open) return;
    fermerCouleurs();
    $$('input[name="expPortee"]', el.dlgExport).forEach(function (r) { r.checked = false; });   // état initial à chaque ouverture
    el.expValider.disabled = true;
    var nb = S.doc.pages.length;
    el.expNbToutes.textContent = nb + (nb > 1 ? ' pages' : ' page');
    var rbBilan = $('input[value="bilan"]', el.expOptBilan), rbVal = $('input[value="validees-bilan"]', el.expOptValidees);
    var ok = false, syn = null;
    if (S.stagiaire) { syn = MSP.synthese.calculer(S.doc); ok = syn.nbValidees > 0; }
    el.expOptBilan.hidden = el.expOptValidees.hidden = !S.stagiaire;
    rbBilan.disabled = rbVal.disabled = !ok;
    el.expNbBilan.textContent = (S.stagiaire && !ok) ? 'aucune MSP validée' : '';
    el.expNbValidees.textContent = ok ? syn.rows.length + ' + 1 pages' : (S.stagiaire ? 'aucune MSP validée' : '');
    el.expOptValidees.title = (ok && syn.horsLimite > 0)
      ? syn.horsLimite + ' MSP validée(s) au-delà de ' + MSP.synthese.MAX_LIGNES + ' non reprise(s), comme dans le bilan' : '';
    el.dlgExport.showModal();
  }
  function brancherExport() {
    el.btnPdf.addEventListener('click', ouvrirExport);
    /* Chronologie : 1) choix du contenu (un seul interrupteur allumé), 2) Valider */
    el.dlgExport.addEventListener('change', function (e) {
      if (e.target.name === 'expPortee') el.expValider.disabled = !$('input[name="expPortee"]:checked', el.dlgExport);
    });
    el.expValider.addEventListener('click', function () {
      var choix = $('input[name="expPortee"]:checked', el.dlgExport);
      if (!choix || choix.disabled) return;
      el.dlgExport.close();
      exporterPDF(choix.value);
    });
    el.dlgExportX.addEventListener('click', function () { el.dlgExport.close(); });
    el.dlgExport.addEventListener('click', function (e) {   // clic sur le fond (hors de la fenêtre) : fermeture
      if (e.target !== el.dlgExport) return;   // clic sur le contenu, dont le clic relayé par un libellé (coordonnées parfois nulles)
      var r = el.dlgExport.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) el.dlgExport.close();
    });
  }

  /* ----- Outils de mise en forme : masqués par défaut -----
     Ouverture : bouton « + MSP » (ajoute une page) ou clic dans une zone de texte éditable.
     Glissement depuis / vers la droite : classes entre / sort (concepteur.css). Le bouton « Home » ne les referme pas (il ramène à l'accueil). */
  var outils = { ouvert: false, timer: 0 };

  function outilsAnimes() {
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  /* Fin d'animation (ou repli par délai) : état final cohérent avec outils.ouvert */
  function terminerOutils() {
    clearTimeout(outils.timer);
    el.outilsMsp.classList.remove('entre', 'sort');
    el.outilsMsp.hidden = !outils.ouvert;
    el.app.classList.toggle('outils-on', outils.ouvert);   // évaluation : boutons de la barre en icônes seules (concepteur.css)
  }
  function ouvrirOutils() {
    if (outils.ouvert) return;
    outils.ouvert = true;
    el.app.classList.add('outils-on');
    clearTimeout(outils.timer);
    el.outilsMsp.classList.remove('sort');
    el.outilsMsp.hidden = false;
    if (!outilsAnimes()) { terminerOutils(); return; }
    void el.outilsMsp.offsetWidth;   // relance l'animation
    el.outilsMsp.classList.add('entre');
    outils.timer = setTimeout(terminerOutils, 1000);
  }
  /* Remise à zéro immédiate des outils (changement de document ou retour à l'accueil), sans animation */
  function reinitialiserOutils() {
    outils.ouvert = false;
    fermerCouleurs();
    terminerOutils();
  }

  /* ----- Bouton Home -----
     Fonction unique : un clic ramène à l'accueil (démarrage du site), quel que soit le mode.
     Sur l'accueil lui-même, le bouton est inactif. */
  function majHome() {
    var accueil = S.mode === 'accueil';
    var txt = accueil ? 'Accueil' : 'Retour à l\'accueil';
    el.btnHome.title = txt;
    el.btnHome.setAttribute('aria-label', txt);
    el.btnHome.disabled = accueil;
  }
  /* Retour à l'accueil : le travail est d'abord sauvegardé (évaluation : sauvegarde automatique du stagiaire ; conception :
     bibliothèque) ; avertissement seulement si la sauvegarde d'une évaluation est indisponible */
  function retourAccueil() {
    if (S.mode === 'accueil' || !S.doc || S.export) return;
    if (S.mode === 'conception') {   // fiches déjà reportées dans la bibliothèque : écriture immédiate, aucune perte possible
      MSP.biblio.vider();
      afficherAccueil();
      return;
    }
    /* évaluation : le travail est sauvegardé dans le navigateur ; avertissement seulement si cette sauvegarde est indisponible */
    sauvegardeAuto();
    if (instantane() === S.dernierAuto) { afficherAccueil(); return; }
    confirmer('La sauvegarde automatique est indisponible : les modifications non enregistrées en JSON seraient perdues. Quitter quand même ?', 'Quitter', true).then(function (ok) {
      if (ok) afficherAccueil();
    });
  }
  function clicHome() {
    retourAccueil();
  }

  /* ----- Boutons d'action du header -----
     +/- Liste officiers-élèves : fenêtre d'import (CSV) et de retrait des listes d’officiers-élèves, depuis l'accueil uniquement (modale-listes.js).
     L'import d'un fichier JSON de fiches reste disponible en conception par Ctrl+O (ouvrir()).
     Évaluer un officier-élève : retour à l'accueil (sauvegarde du travail) puis focus sur le choix de la formation.
     + Créer une MSP : depuis l'accueil, ouvre la conception ; en conception, ajoute une page MSP vierge. */
  function clicListeStagiaires() {
    if (S.mode !== 'accueil') return;
    if (MSP.modaleListes) MSP.modaleListes.ouvrir();
  }
  function clicEvaluer() {
    if (S.mode !== 'accueil') retourAccueil();   // peut demander confirmation (sauvegarde automatique indisponible)
    if (S.mode !== 'accueil') return;
    if (MSP.accueil) MSP.accueil.afficher();   // la carte peut avoir été fermée
    var sel = document.getElementById(MSP.contexte && MSP.contexte.selection() ? 'acSituation' : 'acFormation');
    if (sel && !sel.disabled && sel.offsetParent) sel.focus();
  }
  function clicCreerMsp() {
    if (S.mode === 'evaluation') return;
    if (S.mode === 'accueil') { ouvrirConception(); return; }
    ajouterPage();
  }

  /* ----- Écriture des fiches dans le dossier de l'application (colonne MSP, conception uniquement) -----
     Texte et bouton viennent de MSP.biblio.libelleEtat() ; le bouton déclenche l'action adaptée (liaison du dossier,
     renouvellement de l'autorisation, export du fichier) depuis un clic, geste exigé par le navigateur. */
  function majSync() {
    if (!el.sbSync) return;
    var l = MSP.biblio.libelleEtat();
    el.sbSync.setAttribute('data-etat', MSP.biblio.etatDisque());
    el.sbSyncTxt.textContent = l.texte;
    el.sbSyncBtn.textContent = l.bouton;
    el.sbSyncBtn.hidden = !l.bouton;
  }

  /* ----- Raccourcis clavier ----- */
  function brancherClavier() {
    document.addEventListener('keydown', function (e) {
      var mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); enregistrer(); return; }
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'o') { e.preventDefault(); ouvrir(); return; }
      if (e.key === 'Escape') { fermerCouleurs(); closeSidebar(); return; }
      var edition = e.target.closest && e.target.closest('input, select, textarea, [contenteditable="true"], dialog');
      if (edition || mod || e.altKey) return;
      if (e.key === 'PageDown') { e.preventDefault(); go(S.i + 1); }
      else if (e.key === 'PageUp') { e.preventDefault(); go(S.i - 1); }
    });
  }

  /* ----- Stockage central (js/synchro.js) : listes de stagiaires et saisies d'évaluation partagées avec le mobile ----- */
  function majSynchro(e) {
    if (!el.syncEtat) return;
    var statut = e && e.statut ? e.statut : 'inactif';
    var txt = MSP.synchro.libelle(statut);
    if (e && e.conflits) txt += ' · ' + e.conflits + (e.conflits > 1 ? ' conflits conservés à part' : ' conflit conservé à part');
    el.syncEtat.hidden = statut === 'inactif';
    el.syncEtat.dataset.etat = e && e.conflits && statut === 'ok' ? 'conflit' : statut;
    el.syncTxt.textContent = txt;
    el.syncEtat.title = txt;
  }
  function demarrerSynchro() {
    if (!MSP.synchro) return;
    el.syncEtat = document.getElementById('syncEtat');
    el.syncTxt = document.getElementById('syncTxt');
    /* Le stagiaire ouvert à l'écran n'est jamais remplacé en cours de saisie par une version reçue du serveur */
    MSP.synchro.definirOuvert(function () {
      return (S.mode === 'evaluation' && S.stagiaire) ? MSP.synchro.cleSaisie(S.stagiaire.formation, S.stagiaire.code, S.stagiaire.id) : '';
    });
    MSP.synchro.surEtat(majSynchro);
    MSP.synchro.surMaj(function () {
      /* Listes reçues : menus de l'accueil remis à jour (jamais pendant l'évaluation ou la conception d'un document) */
      if (S.mode === 'accueil' && MSP.accueil && MSP.accueil.rafraichir) MSP.accueil.rafraichir();
    });
    MSP.synchro.surConflit(function () { MSP.toast('Conflit de synchronisation : une version a été conservée à part, la plus récente est utilisée.', 'err'); });
    MSP.synchro.demarrer();
  }

  /* ----- Initialisation ----- */
  function init() {
    ['stage', 'sheet', 'sizer', 'sidebar', 'thumbs', 'count', 'toast', 'dlg', 'dlgMsg', 'dlgOk', 'dlgValid', 'dlgValidListe',
      'zoomOut', 'zoomIn', 'zoomFit', 'zoomLbl', 'pagerFirst', 'pagerPrev', 'pagerInput', 'pagerTotal', 'pagerNext', 'pagerLast', 'pied', 'fichier',
      'btnPdf', 'btnSave', 'btnOuvrir', 'btnAjouter', 'btnHome', 'btnListeStagiaires', 'btnEvaluer', 'btnCreerMsp', 'synth', 'btnSynth', 'synthScale', 'synthNum', 'outilsMsp', 'colorBtn', 'colorPop', 'dlgExport', 'dlgExportX', 'expValider', 'expOptBilan', 'expOptValidees', 'expNbBilan', 'expNbToutes', 'expNbValidees',
      'sbSync', 'sbSyncTxt', 'sbSyncBtn'].forEach(function (id) {
      el[id] = document.getElementById(id);
    });
    el.printRoot = document.getElementById('print-root');
    el.app = $('.app');
    el.overlay = $('.sidebar-overlay');
    el.menuToggle = $('.menu-toggle');

    MSP.editor.brancherBarre($('.toolbar'));
    brancherFeuille();
    brancherVignettes();
    brancherClavier();
    brancherCouleurs();
    brancherExport();
    brancherMain();

    el.menuToggle.addEventListener('click', toggleSidebar);
    el.overlay.addEventListener('click', closeSidebar);
    el.btnSave.addEventListener('click', enregistrer);
    el.btnOuvrir.addEventListener('click', ouvrir);
    el.btnAjouter.addEventListener('click', ajouterPage);
    el.btnHome.addEventListener('click', clicHome);
    el.btnListeStagiaires.addEventListener('click', clicListeStagiaires);
    el.btnEvaluer.addEventListener('click', clicEvaluer);
    el.btnCreerMsp.addEventListener('click', clicCreerMsp);
    el.sbSyncBtn.addEventListener('click', function () { MSP.biblio.actionDisque(); });
    MSP.biblio.surEtat(majSync);
    el.btnSynth.addEventListener('click', function () { afficherSynthese(false); });
    el.outilsMsp.addEventListener('animationend', function (e) { if (e.target === el.outilsMsp) terminerOutils(); });
    el.sheet.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.zone[contenteditable="true"]')) ouvrirOutils();
    });
    el.fichier.addEventListener('change', function () { lireFichier(el.fichier.files[0]); });
    el.pied.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });   // comme la barre d'outils : les boutons du pied de page ne volent pas le focus de la zone de texte
    el.zoomOut.addEventListener('click', function () { zoomer(-1); });
    el.zoomIn.addEventListener('click', function () { zoomer(1); });
    el.zoomFit.addEventListener('click', ajuster);
    el.pagerFirst.addEventListener('click', function () { go(0); });
    el.pagerPrev.addEventListener('click', function () { go(S.i - 1); });
    el.pagerNext.addEventListener('click', function () { go(S.i + 1); });
    el.pagerLast.addEventListener('click', function () { go(S.doc.pages.length - 1); });
    el.pagerInput.addEventListener('change', allerSaisie);
    el.pagerInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); allerSaisie(); el.pagerInput.select(); } });

    if (window.ResizeObserver) new ResizeObserver(function () { if (S.ajuste) ajuster(); }).observe(el.stage);
    else window.addEventListener('resize', function () { if (S.ajuste) ajuster(); });

    /* Impression (Ctrl+P) : toutes les pages, une par feuille A4 paysage */
    window.addEventListener('beforeprint', function () {
      if (!S.doc) return;   // accueil : rien à imprimer
      var n = S.doc.pages.length;
      el.printRoot.replaceChildren.apply(el.printRoot, S.doc.pages.map(function (p, i) { return MSP.construirePage(p, { pageNo: i + 1, total: n, code: S.stagiaire ? S.stagiaire.code : '' }); }));
    });
    window.addEventListener('afterprint', function () { el.printRoot.replaceChildren(); });

    /* Fermeture : évaluation, avertissement seulement si l'état diffère du dernier enregistrement JSON ou import ;
       conception, écriture immédiate des fiches (aucun avertissement, rien n'est perdu) */
    window.addEventListener('beforeunload', function (e) {
      if (S.mode === 'conception') { MSP.biblio.vider(); return; }
      if (estModifie()) { e.preventDefault(); e.returnValue = ''; }
    });

    /* Démarrage : bibliothèque de fiches chargée, puis écran d'accueil, aucun document ouvert. Le document s'ouvre depuis
       les cartes (évaluation ou création), voir ouvrirDocument() */
    MSP.biblio.initialiser();
    purgerAutosaves();
    afficherAccueil();
    ajuster();
    setInterval(sauvegardeAuto, DELAI_AUTOSAVE);
    demarrerSynchro();

    /* Arrivée depuis le livret : le contexte (officier-élève, formateur, rôle) vient du message à usage unique lu par contexte.js ;
       l'adresse n'est plus lue (une ancienne adresse ?f=…&c=…&s=… est seulement nettoyée) */
    var sel = MSP.contexte && MSP.contexte.selection();
    if (window.location.search) { try { window.history.replaceState(null, '', window.location.pathname); } catch { /* file:// ou contexte restreint : adresse conservée */ } }
    /* Arrivée depuis le livret : la fenêtre « Évaluer un officier-élève » s'affiche (officier-élève imposé, choix de la Situation) ; plus d'ouverture directe de la MSP 1 */
    if (sel) {
      if (MSP.accueil) MSP.accueil.afficher();
      var champSituation = document.getElementById('acSituation');
      if (champSituation && !champSituation.disabled && champSituation.offsetParent) champSituation.focus();
    }
    (window.__chg = window.__chg || { p: {}, fin: false }).fin = true;   // écran prêt : la barre « Chargement du profil » se retire (lu par chargement.js, même s'il arrive après)
    if (window.Chargement) window.Chargement.sync();
  }

  MSP.app = { init: init, ouvrirEvaluation: ouvrirEvaluation, ouvrirConception: ouvrirConception, supprimerSauvegardes: supprimerSauvegardes };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.MSP = window.MSP || {});
