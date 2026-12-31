/* ==========================================================================
   Concepteur MSP : fenêtre « +/- Liste officiers-élèves » (bouton du header, accueil uniquement)
   Onglet « + Nouvelle liste » : 1 sigle, libellé, code ; 2 fichier CSV (GRADE;PRÉNOM;NOM, voir listes.js), par clic ou glisser-déposer ;
   3 aperçu des stagiaires lus puis « Importer la liste ».
   Onglet « Listes existantes » : tableau (sigle, formation, code, effectif, origine), recherche et filtre Toutes / Visibles / Masquées.
   Chaque ligne porte ses actions : bascule Visible / Masquée (toutes les listes, réversible) ; poubelle (liste importée : suppression
   définitive après confirmation, sauvegardes d'évaluation liées effacées) ; cadenas (liste intégrée : non supprimable).
   Les listes sont ensuite proposées dans la carte « Évaluer un officier-élève » (MSP.accueil.rafraichir), avec toutes les MSP publiées
   (règle dans bibliotheque.js, recoitToutes).
   Dépend de : listes.js, data-portail.js, app.js pour MSP.confirmer et MSP.app.supprimerSauvegardes (appelés à l'action de l'utilisateur).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var P = MSP.portail;
  var L = MSP.listes;
  var TAILLE_MAX = 1024 * 1024;   // 1 Mo : très au-delà d'une liste d’officiers-élèves
  var el = {};
  var inventaire = [];            // entrées du tableau « Listes existantes »
  var filtre = 'toutes';          // filtre de visibilité du tableau : 'toutes', 'visibles' ou 'masquees'

  /* Icônes de la colonne d'action du tableau (chaînes constantes, aucune donnée saisie) */
  var ICO = {
    poubelle: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>',
    oeilFerme: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10 10 0 0 1 12 20C5 20 1 12 1 12a18 18 0 0 1 5-5.9M9.9 4.2A9 9 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.2 3.2M1 1l22 22"/></svg>',
    oeilOuvert: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    cadenas: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
  };
  var lu = null;                  // fichier lu et analysé : { nom, res: { stagiaires, inconnus } }
  var neuf = '';                  // origine|formation|code de la liste à surligner au prochain rendu (ajoutée, masquée ou réaffichée)

  /* Message d'état sous l'action de l'onglet concerné (zone : 'ajout' par défaut, ou 'retrait').
     Un seul message à la fois ; il reste affiché jusqu'à la prochaine action. Surlignage bref à l'apparition (.dl-flash, désactivé
     par prefers-reduced-motion en CSS) ; le message est ramené à l'écran si la fenêtre défile (petit écran). */
  function statut(texte, zone) {
    [el.statutAjout, el.statutRetrait].forEach(function (z) {
      z.textContent = '';
      z.classList.remove('dl-flash');
    });
    if (!texte) return;
    var s = zone === 'retrait' ? el.statutRetrait : el.statutAjout;
    s.textContent = texte;
    void s.offsetWidth;   // relance l'animation
    s.classList.add('dl-flash');
    try { s.scrollIntoView({ block: 'nearest' }); } catch { /* navigateur sans options de défilement */ }
  }

  function titreListe(e) { return e.formation + ', ' + e.code; }
  function nbTexte(n) { return n + (n > 1 ? ' officiers-élèves' : ' officier-élève'); }
  function cle(e) { return e.formation + '|' + e.code; }

  /* Texte inséré par textContent (jamais interprété comme du HTML) */
  function cellule(tr, texte, classe) {
    var td = document.createElement('td');
    if (classe) td.className = classe;
    td.textContent = texte;
    tr.appendChild(td);
    return td;
  }

  /* ----- Onglets ----- */
  function onglet(i) {
    var lst = i === 1;
    el.seg.dataset.i = lst ? '1' : '0';
    el.ongletAjout.setAttribute('aria-selected', String(!lst));
    el.ongletListes.setAttribute('aria-selected', String(lst));
    el.ongletAjout.tabIndex = lst ? -1 : 0;
    el.ongletListes.tabIndex = lst ? 0 : -1;
    el.paneAjout.hidden = lst;
    el.paneListes.hidden = !lst;
  }

  /* Flèches gauche et droite entre les deux onglets (motif ARIA « tabs ») */
  function clavierOnglets(ev) {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    ev.preventDefault();
    var i = el.seg.dataset.i === '1' ? 0 : 1;
    onglet(i);
    (i ? el.ongletListes : el.ongletAjout).focus();
  }

  /* ----- Tableau « Listes existantes » : chaque ligne porte ses deux actions -----
     Bascule Visible / Masquée (toutes les listes, réversible, sans confirmation) : l'icône et le texte montrent l'ÉTAT, l'infobulle
     décrit l'ACTION. Poubelle (listes importées) : suppression définitive après confirmation. Cadenas (listes intégrées, écrites dans
     data-portail.js) : non supprimables, masquage uniquement. */
  function bouton(classe, act, titre, html) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = classe;
    b.dataset.act = act;
    b.title = titre;
    b.setAttribute('aria-label', titre);
    b.innerHTML = html;   // icônes constantes (ICO) et libellé fixe : aucune donnée saisie
    return b;
  }

  function rendreListes() {
    inventaire = P.inventaire();
    // listes importées d'abord, ordre d'origine conservé dans chaque groupe
    inventaire.sort(function (a, b) { return (a.origine === 'importee' ? 0 : 1) - (b.origine === 'importee' ? 0 : 1); });
    el.nb.textContent = String(inventaire.length);
    var q = el.recherche.value.trim().toLowerCase();
    var frag = document.createDocumentFragment();
    var n = 0;
    inventaire.forEach(function (e) {
      if (q && (e.formation + ' ' + e.libelle + ' ' + e.code).toLowerCase().indexOf(q) < 0) return;
      if (filtre === 'visibles' && e.masquee) return;
      if (filtre === 'masquees' && !e.masquee) return;
      n++;
      var imp = e.origine === 'importee';
      var tr = document.createElement('tr');
      tr.dataset.cle = cle(e);
      tr.dataset.origine = e.origine;   // une liste intégrée et une liste importée peuvent partager formation et code
      if (e.masquee) tr.classList.add('dl-masq');
      if (neuf && neuf === e.origine + '|' + cle(e)) tr.classList.add('dl-neuf');
      var sg = document.createElement('span');
      sg.className = 'dl-sg';
      sg.textContent = e.formation;
      cellule(tr, '').appendChild(sg);
      cellule(tr, e.libelle, 'dl-fo');
      cellule(tr, e.code, 'dl-cd');
      cellule(tr, String(e.nb));
      var or = document.createElement('span');
      or.className = 'dl-or' + (imp ? ' imp' : '');
      or.textContent = imp ? 'Importée' : 'Intégrée';
      cellule(tr, '').appendChild(or);
      var v = bouton('dl-vis', 'vis', (e.masquee ? 'Afficher la liste ' : 'Masquer la liste ') + titreListe(e),
        (e.masquee ? ICO.oeilFerme : ICO.oeilOuvert) + '<span class="dl-vis-txt">' + (e.masquee ? 'Masquée' : 'Visible') + '</span>');
      v.setAttribute('aria-pressed', String(!e.masquee));
      cellule(tr, '', 'dl-ac').appendChild(v);
      var c = cellule(tr, '', 'dl-ac');
      if (imp) c.appendChild(bouton('dl-ib dl-del', 'del', 'Supprimer définitivement la liste ' + titreListe(e), ICO.poubelle));
      else {
        var lk = document.createElement('span');
        lk.className = 'dl-lock';
        lk.title = 'Liste intégrée à l’application : elle peut être masquée, pas supprimée';
        lk.setAttribute('role', 'img');
        lk.setAttribute('aria-label', lk.title);
        lk.innerHTML = ICO.cadenas;
        c.appendChild(lk);
      }
      frag.appendChild(tr);
    });
    if (!n) {
      var vide = document.createElement('tr');
      vide.className = 'dl-vide';
      var td = cellule(vide, inventaire.length ? 'Aucune liste ne correspond.' : 'Aucune liste.');
      td.colSpan = 7;
      frag.appendChild(vide);
    }
    el.listes.replaceChildren(frag);
    neuf = '';
    var nbVis = inventaire.filter(function (e) { return !e.masquee; }).length;
    var nbMasq = inventaire.length - nbVis;
    el.compte.textContent = inventaire.length
      ? nbVis + (nbVis > 1 ? ' visibles, ' : ' visible, ') + nbMasq + (nbMasq > 1 ? ' masquées' : ' masquée')
      : '';
  }

  /* Accueil et tableau remis à jour après une modification */
  function actualiser() {
    rendreListes();
    if (MSP.accueil) MSP.accueil.rafraichir();
  }

  /* Focus rendu à la même action de la même ligne après le rendu (le tableau est reconstruit) */
  function refocus(origine, k, act) {
    var trs = el.listes.querySelectorAll('tr[data-cle]');
    for (var i = 0; i < trs.length; i++) {
      if (trs[i].dataset.cle === k && trs[i].dataset.origine === origine) {
        var b = trs[i].querySelector('[data-act="' + act + '"]');
        if (b) { b.focus(); return; }
      }
    }
    el.recherche.focus();   // ligne sortie du filtre courant
  }

  function clicTableau(ev) {
    var b = ev.target.closest('button[data-act]');
    var tr = b && b.closest('tr[data-cle]');
    if (!tr) return;
    var e = null;
    for (var i = 0; i < inventaire.length; i++) {
      if (cle(inventaire[i]) === tr.dataset.cle && inventaire[i].origine === tr.dataset.origine) { e = inventaire[i]; break; }
    }
    if (!e) return;
    if (b.dataset.act === 'vis') basculer(e);
    else if (b.dataset.act === 'del' && e.origine === 'importee') supprimerListe(e);
  }

  /* ----- Visibilité (réversible) ----- */
  function basculer(e) {
    statut('');
    var masquer = !e.masquee;
    var ok = e.origine === 'importee'
      ? L.masquerImportee(e.formation, e.code, masquer)
      : (masquer ? L.masquer(e.formation, e.code) : L.reafficher(e.formation, e.code));
    if (!ok) { statut('Enregistrement impossible : stockage du navigateur plein ou indisponible.', 'retrait'); return; }
    neuf = e.origine + '|' + cle(e);
    actualiser();
    refocus(e.origine, cle(e), 'vis');
    statut('Liste ' + titreListe(e) + (masquer
      ? ' masquée : elle n’est plus proposée dans « Évaluer un officier-élève ».'
      : ' affichée dans « Évaluer un officier-élève ».'), 'retrait');
  }

  /* ----- Suppression définitive (listes importées uniquement) ----- */
  function supprimerListe(e) {
    statut('');
    if (typeof MSP.confirmer !== 'function') { statut('Confirmation indisponible : action annulée.', 'retrait'); return; }
    MSP.confirmer('Supprimer la liste ' + titreListe(e) + ' (' + nbTexte(e.nb) + ') ? Les sauvegardes d\'évaluation liées à ces officiers-élèves seront aussi effacées. Cette action est définitive.',
      'Supprimer', true).then(function (ok) {
      if (!ok) return;
      if (!L.supprimer(e.formation, e.code)) { statut('Suppression impossible : stockage du navigateur plein ou indisponible.', 'retrait'); return; }
      var n = (MSP.app && MSP.app.supprimerSauvegardes) ? MSP.app.supprimerSauvegardes(e.formation, e.code) : 0;
      actualiser();
      statut('Liste ' + titreListe(e) + ' supprimée, ' + n + (n > 1 ? ' sauvegardes d\'évaluation effacées.' : ' sauvegarde d\'évaluation effacée.'), 'retrait');
    });
  }

  /* Filtre Toutes / Visibles / Masquées */
  function clicFiltre(ev) {
    var b = ev.target.closest('button[data-f]');
    if (!b) return;
    filtre = b.dataset.f;
    Array.prototype.forEach.call(el.filtre.querySelectorAll('button[data-f]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    statut('');
    rendreListes();
  }

  /* ----- Champs de saisie ----- */
  /* Sigle déjà connu (formation intégrée ou créée par une liste importée) : libellé repris et verrouillé */
  function surSigle() {
    var sigle = el.sigle.value.trim().toUpperCase();
    var lib = sigle ? P.libelleFormation(sigle) : '';
    if (lib) {
      el.libelle.value = lib;
      el.libelle.readOnly = true;
    } else if (el.libelle.readOnly) {
      el.libelle.value = '';
      el.libelle.readOnly = false;
    }
  }

  /* Étape 1 complète, sans message (pastilles et bouton d'import) */
  function champsComplets() {
    var sigle = L.sigleValide(el.sigle.value);
    return !!(sigle && (P.libelleFormation(sigle) || el.libelle.value.trim()) && L.codeValide(el.code.value));
  }

  /* Pastilles des étapes (jaune : en cours, vert : complète) et bouton d'import */
  function majEtapes() {
    var e1 = champsComplets();
    var e2 = !!lu;
    el.etape1.classList.toggle('dl-ok', e1);
    el.etape1.classList.toggle('dl-cur', !e1);
    el.etape2.classList.toggle('dl-ok', e2);
    el.etape2.classList.toggle('dl-cur', e1 && !e2);
    el.etape3.classList.toggle('dl-cur', e1 && e2);
    el.importer.disabled = !(e1 && e2);
  }

  function viderFichier() {
    lu = null;
    el.fichier.value = '';
    el.depotNom.textContent = 'Glisser le fichier ici ou cliquer';
    el.apercu.hidden = true;
    el.apercuCorps.replaceChildren();
    el.chips.replaceChildren();
  }

  function viderChamps() {
    el.sigle.value = '';
    el.libelle.value = '';
    el.libelle.readOnly = false;
    el.code.value = '';
    viderFichier();
    majEtapes();
  }

  /* Contrôle des champs au moment de l'import ; renvoie { formation, libelle, code } ou null (message affiché) */
  function lireChamps() {
    var sigle = L.sigleValide(el.sigle.value);
    if (!sigle) {
      statut('Sigle : 1 à 20 caractères (lettres sans accent, chiffres, tiret ou tiret bas).');
      el.sigle.focus();
      return null;
    }
    var lib = P.libelleFormation(sigle) || el.libelle.value.replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!lib) {
      statut('Libellé de la formation : à renseigner (ex. Chef de Groupe).');
      el.libelle.focus();
      return null;
    }
    var code = L.codeValide(el.code.value);
    if (!code) {
      statut('Code session : 1 à 40 caractères (lettres sans accent, chiffres, tiret ou tiret bas).');
      el.code.focus();
      return null;
    }
    if (P.codeIntegreVisible(sigle, code)) {
      statut('Le code ' + code + ' correspond à une liste intégrée de la formation ' + sigle + ' : la masquer d\'abord (onglet « Listes existantes »).');
      el.code.focus();
      return null;
    }
    return { formation: sigle, libelle: lib, code: code };
  }

  /* ----- Fichier : lecture et aperçu ----- */
  function puce(texte, classe) {
    var s = document.createElement('span');
    s.className = 'dl-chip ' + classe;
    s.textContent = texte;
    return s;
  }

  function afficherApercu() {
    var res = lu.res;
    el.depotNom.textContent = lu.nom;
    el.chips.replaceChildren(puce(nbTexte(res.stagiaires.length) + ' lu' + (res.stagiaires.length > 1 ? 's' : ''), 'ok'));
    if (res.inconnus.length) el.chips.appendChild(puce('Grade non reconnu, conservé tel quel : ' + res.inconnus.join(', '), 'att'));
    var frag = document.createDocumentFragment();
    res.stagiaires.forEach(function (s) {
      var tr = document.createElement('tr');
      cellule(tr, s.grade, 'dl-g');
      cellule(tr, s.prenom);
      cellule(tr, s.nom, 'dl-n');
      frag.appendChild(tr);
    });
    el.apercuCorps.replaceChildren(frag);
    el.apercu.hidden = false;
  }

  function lireFichier(f) {
    statut('');
    if (!f) return;
    if (f.size > TAILLE_MAX) { viderFichier(); majEtapes(); statut('Fichier trop volumineux (1 Mo maximum).'); return; }
    var r = new FileReader();
    r.onerror = function () { viderFichier(); majEtapes(); statut('Lecture du fichier impossible.'); };
    r.onload = function () {
      var res;
      try { res = L.analyserCsv(r.result); }
      catch (e) { viderFichier(); majEtapes(); statut('Import impossible : ' + e.message + '.'); return; }
      lu = { nom: f.name, res: res };
      afficherApercu();
      majEtapes();
    };
    r.readAsArrayBuffer(f);
  }

  function surFichier() { lireFichier(el.fichier.files[0]); }

  function choisirFichier() {
    el.fichier.value = '';
    el.fichier.click();
  }

  /* Glisser-déposer sur la zone de dépôt (le reste de la fenêtre ignore les fichiers déposés) */
  function surGlisser(ev) {
    if (!ev.dataTransfer || Array.prototype.indexOf.call(ev.dataTransfer.types || [], 'Files') < 0) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = 'copy';
    el.depot.classList.add('dl-over');
  }
  function surQuitter(ev) {
    if (!ev.relatedTarget || !el.depot.contains(ev.relatedTarget)) el.depot.classList.remove('dl-over');
  }
  function surDepot(ev) {
    ev.preventDefault();
    el.depot.classList.remove('dl-over');
    var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (f) lireFichier(f);
  }

  /* ----- Import ----- */
  function enregistrer(champs, res, nomFichier) {
    var ok = L.ajouter({ formation: champs.formation, libelle: champs.libelle, code: champs.code, stagiaires: res.stagiaires });
    if (!ok) {
      statut('Enregistrement impossible : stockage du navigateur plein ou indisponible.');
      return;
    }
    var msg = 'Liste ' + champs.formation + ', ' + champs.code + ' importée depuis « ' + nomFichier + ' » : ' + nbTexte(res.stagiaires.length) + '.';
    if (res.inconnus.length) msg += ' Grade non reconnu, conservé tel quel : ' + res.inconnus.join(', ') + '.';
    if (MSP.biblio && MSP.biblio.nbEvaluation(champs.formation) === 0) {
      msg += ' Attention : aucune MSP publiée n\'est disponible, l\'évaluation sera impossible tant qu\'une fiche n\'est pas publiée.';
    }
    viderChamps();
    neuf = 'importee|' + cle(champs);
    el.recherche.value = '';
    actualiser();
    onglet(1);
    statut(msg, 'retrait');
  }

  function clicImporter() {
    statut('');
    var champs = lireChamps();
    if (!champs || !lu) return;
    var res = lu.res, nom = lu.nom;
    var existante = L.trouver(champs.formation, champs.code);
    if (!existante) { enregistrer(champs, res, nom); return; }
    if (typeof MSP.confirmer !== 'function') { statut('Confirmation indisponible : import annulé.'); return; }
    MSP.confirmer('La liste ' + titreListe(champs) + ' existe déjà (' + nbTexte(existante.stagiaires.length) + '). La remplacer par les ' +
      nbTexte(res.stagiaires.length) + ' de « ' + nom + ' » ?', 'Remplacer', true).then(function (ok) {
      if (ok) enregistrer(champs, res, nom);
      else statut('Import annulé.');
    });
  }

  /* ----- Ouverture et fermeture ----- */
  function ouvrir() {
    if (!el.dlg || el.dlg.open) return;
    L.charger();            // état relu : une autre fenêtre du navigateur a pu modifier les listes
    viderChamps();
    el.recherche.value = '';
    filtre = 'toutes';
    Array.prototype.forEach.call(el.filtre.querySelectorAll('button[data-f]'), function (x) { x.setAttribute('aria-pressed', String(x.dataset.f === 'toutes')); });
    statut('');
    onglet(0);
    actualiser();
    el.dlg.showModal();
  }

  function fermer() { if (el.dlg && el.dlg.open) el.dlg.close(); }

  function init() {
    if (!P || !L) return;   // listes.js ou data-portail.js absent : bouton sans effet
    var ids = {
      dlg: 'dlgListes', fermer: 'dlgListesX', seg: null,
      ongletAjout: 'dlOngletAjout', ongletListes: 'dlOngletListes', paneAjout: 'dlPaneAjout', paneListes: 'dlPaneListes', nb: 'dlNb',
      etape1: 'dlEtape1', etape2: 'dlEtape2', etape3: 'dlEtape3',
      sigle: 'dlSigle', libelle: 'dlLibelle', code: 'dlCode',
      depot: 'dlDepot', depotNom: 'dlDepotNom', fichier: 'dlFichier',
      apercu: 'dlApercu', chips: 'dlChips', apercuCorps: 'dlApercuCorps',
      importer: 'dlImporter', statutAjout: 'dlStatutAjout',
      recherche: 'dlRecherche', filtre: 'dlFiltre', listes: 'dlListes', compte: 'dlCompte', statutRetrait: 'dlStatutRetrait'
    };
    var manque = false;
    Object.keys(ids).forEach(function (k) {
      if (!ids[k]) return;
      el[k] = document.getElementById(ids[k]);
      if (!el[k] && k !== 'fermer') manque = true;
    });
    el.seg = el.dlg && el.dlg.querySelector('.dl-seg');
    if (manque || !el.seg) return;

    el.ongletAjout.addEventListener('click', function () { onglet(0); });
    el.ongletListes.addEventListener('click', function () { onglet(1); });
    el.seg.addEventListener('keydown', clavierOnglets);

    el.sigle.addEventListener('input', function () { surSigle(); majEtapes(); });
    el.sigle.addEventListener('change', function () { surSigle(); majEtapes(); });
    el.libelle.addEventListener('input', majEtapes);
    el.code.addEventListener('input', majEtapes);

    el.depot.addEventListener('click', choisirFichier);
    el.depot.addEventListener('dragenter', surGlisser);
    el.depot.addEventListener('dragover', surGlisser);
    el.depot.addEventListener('dragleave', surQuitter);
    el.depot.addEventListener('drop', surDepot);
    el.fichier.addEventListener('change', surFichier);
    el.importer.addEventListener('click', clicImporter);
    /* Fichier lâché à côté de la zone de dépôt : ignoré (sinon le navigateur l'ouvrirait à la place de l'application) */
    el.dlg.addEventListener('dragover', function (ev) { if (!el.depot.contains(ev.target)) ev.preventDefault(); });
    el.dlg.addEventListener('drop', function (ev) { if (!el.depot.contains(ev.target)) ev.preventDefault(); });

    el.recherche.addEventListener('input', function () { statut(''); rendreListes(); });
    el.listes.addEventListener('click', clicTableau);
    el.filtre.addEventListener('click', clicFiltre);

    if (el.fermer) el.fermer.addEventListener('click', fermer);
    /* Le focus revient sur le bouton du header à la fermeture (croix, Échap) */
    el.dlg.addEventListener('close', function () {
      var b = document.getElementById('btnListeStagiaires');
      if (b && !b.disabled) b.focus();
    });
  }

  MSP.modaleListes = { ouvrir: ouvrir };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.MSP = window.MSP || {});
