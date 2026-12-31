/* ==========================================================================
   Concepteur MSP : menu « Officier-élève à évaluer » de l'accueil, en tableau déroulant (nom, prénom)
   Amélioration du <select id="acStagiaire"> géré par accueil.js : le select reste la source de vérité (masqué), son contenu et son
   état (disabled) sont lus et suivis par un MutationObserver, et le choix est transmis par un événement « change » (surStagiaire).
   accueil.js n'est donc pas modifié. Si ce fichier est absent ou en erreur, le select natif reste affiché.
   Le champ est la zone de recherche (sans accents) ; le tableau trié se déroule dans son prolongement, vers le bas par défaut.
   Le panneau est ajouté à body : .ac-carte a overflow:hidden et backdrop-filter, il serait coupé à l'intérieur.
   Dépend de : accueil.js (select), data-portail.js (MSP.portail.scinder, facultatif), accueil.css (classes cs-*).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var HAUTEUR = 380;          // hauteur maximale du panneau (px)
  var sel, champ, inp, tg, panel, defil, corps, pied, thNom, thPre;
  var donnees = [];           // stagiaires lus dans le select : { id, nom, prenom, actif, n, cle }
  var lignes = [];            // lignes <tr> affichées
  var choisi = '';            // identifiant du stagiaire choisi (valeur du select)
  var sale = false;           // vrai dès que l'utilisateur a tapé : alors seulement la liste est filtrée
  var ouvert = false;
  var tri = { col: 'nom', sens: 1 };

  /* ----- Outils de texte ----- */
  function norm(s) { return String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); }
  function pluriel(n, un, plusieurs) { return n + ' ' + (n > 1 ? plusieurs : un); }

  /* Texte avec les mots recherchés surlignés (nœuds DOM : aucun HTML injecté) */
  function surligner(texte, mots) {
    var frag = document.createDocumentFragment();
    var n = Array.from(texte).map(function (c) { return norm(c); }).join('');
    if (!mots.length || n.length !== texte.length) { frag.appendChild(document.createTextNode(texte)); return frag; }
    var m = new Array(texte.length).fill(false);
    mots.forEach(function (w) { var k = n.indexOf(w); if (k >= 0) for (var j = k; j < k + w.length; j++) m[j] = true; });
    var i = 0;
    while (i < texte.length) {
      var j2 = i;
      while (j2 < texte.length && m[j2] === m[i]) j2++;
      var morceau = texte.slice(i, j2), noeud;
      if (m[i]) { noeud = document.createElement('mark'); noeud.textContent = morceau; } else { noeud = document.createTextNode(morceau); }
      frag.appendChild(noeud);
      i = j2;
    }
    return frag;
  }

  /* ----- Données : lues dans le select ----- */
  function lireSource() {
    donnees = [];
    Array.prototype.forEach.call(sel.options, function (o) {
      if (o.value === '') return;   // option d'invite
      var s = MSP.portail && MSP.portail.scinder ? MSP.portail.scinder(o.value) : { nom: '', prenom: o.value };
      var nom = s.nom, prenom = s.prenom;
      if (!nom) { nom = o.value; prenom = ''; }   // identifiant sans NOM en majuscules : affiché tel quel
      donnees.push({ id: o.value, nom: nom, prenom: prenom, actif: !o.disabled, n: donnees.length, cle: norm(nom + ' ' + prenom + ' ' + prenom + ' ' + nom) });
    });
  }

  function trouve(id) { return donnees.filter(function (x) { return x.id === id; })[0] || null; }
  function texteChoisi() { var x = choisi ? trouve(choisi) : null; return x ? (x.nom + (x.prenom ? ' ' + x.prenom : '')) : ''; }

  /* Aligne le champ sur le select (contenu, valeur, invite, état désactivé) : appelé à chaque modification du select par accueil.js */
  function synchroniser() {
    lireSource();
    choisi = sel.value;
    var invite = Array.prototype.filter.call(sel.options, function (o) { return o.value === ''; })[0];
    inp.placeholder = invite ? invite.textContent : 'Sélectionner un officier-élève';
    inp.disabled = sel.disabled;
    tg.disabled = sel.disabled;
    if (sel.disabled) { fermer(); }
    if (ouvert) rendre(); else inp.value = texteChoisi();
  }

  /* ----- Tableau ----- */
  function comparer(a, b) {
    var ka = tri.col === 'nom' ? a.nom + ' ' + a.prenom : a.prenom + ' ' + a.nom;
    var kb = tri.col === 'nom' ? b.nom + ' ' + b.prenom : b.prenom + ' ' + b.nom;
    return tri.sens * ka.localeCompare(kb, 'fr');
  }

  function rendre() {
    var mots = sale ? norm(inp.value.trim()).split(/\s+/).filter(Boolean) : [];
    var res = donnees.filter(function (x) { return mots.every(function (m) { return x.cle.indexOf(m) >= 0; }); }).sort(comparer);
    corps.replaceChildren();
    lignes = [];
    res.forEach(function (x) {
      var tr = document.createElement('tr');
      tr.id = 'cs-l' + x.n; tr.setAttribute('role', 'row'); tr._x = x;
      tr.setAttribute('aria-selected', String(choisi === x.id));
      var cl = [];
      if (!x.actif) { cl.push('off'); tr.setAttribute('aria-disabled', 'true'); tr.title = 'Phase d\'essai : officier-élève non actif'; }
      if (choisi === x.id) cl.push('sel');
      tr.className = cl.join(' ');
      var c1 = document.createElement('td'); c1.className = 'cs-nom'; c1.setAttribute('role', 'gridcell'); c1.appendChild(surligner(x.nom, mots));
      var c2 = document.createElement('td'); c2.setAttribute('role', 'gridcell'); c2.appendChild(surligner(x.prenom, mots));
      tr.appendChild(c1); tr.appendChild(c2);
      corps.appendChild(tr);
      lignes.push(tr);
    });
    if (!res.length) {
      var tr0 = document.createElement('tr'), td = document.createElement('td');
      tr0.setAttribute('role', 'row'); td.setAttribute('role', 'gridcell');
      td.colSpan = 2; td.className = 'cs-vide'; td.textContent = 'Aucun officier-élève ne correspond à « ' + inp.value.trim() + ' ».';
      tr0.appendChild(td); corps.appendChild(tr0);
    }
    var nbActifs = res.filter(function (x) { return x.actif; }).length;
    pied.textContent = (mots.length ? pluriel(res.length, 'résultat', 'résultats') + ' sur ' + donnees.length : pluriel(donnees.length, 'officier-élève', 'officiers-élèves')) +
      ' · ' + pluriel(nbActifs, 'actif', 'actifs') + (nbActifs < res.length ? ' (phase d\'essai)' : '');
    thNom.setAttribute('aria-sort', tri.col === 'nom' ? (tri.sens > 0 ? 'ascending' : 'descending') : 'none');
    thPre.setAttribute('aria-sort', tri.col === 'prenom' ? (tri.sens > 0 ? 'ascending' : 'descending') : 'none');
    var depart = lignes.filter(function (l) { return l.classList.contains('sel'); })[0] || enabled()[0] || null;
    activer(depart, false);
  }

  function enabled() { return lignes.filter(function (l) { return !l.classList.contains('off'); }); }

  /* Ligne active au clavier (aria-activedescendant : le focus reste dans le champ) */
  function activer(tr, defiler) {
    lignes.forEach(function (l) { l.classList.remove('is-actif'); });
    if (!tr) { inp.removeAttribute('aria-activedescendant'); return; }
    tr.classList.add('is-actif');
    inp.setAttribute('aria-activedescendant', tr.id);
    if (defiler) tr.scrollIntoView({ block: 'nearest' });
  }

  function deplacer(d) {
    var a = enabled();
    if (!a.length) return;
    var i = a.indexOf(corps.querySelector('.is-actif'));
    i = i < 0 ? (d > 0 ? 0 : a.length - 1) : Math.min(a.length - 1, Math.max(0, i + d));
    activer(a[i], true);
  }

  /* ----- Ouverture, position, fermeture ----- */
  function placer() {
    var r = champ.getBoundingClientRect(), vh = window.innerHeight;
    var bas = vh - r.bottom - 12, haut = r.top - 12;
    /* Vers le bas par défaut (hauteur réduite si besoin, 200 px au minimum) ; vers le haut seulement si la place manque en bas et abonde en haut */
    var versBas = bas >= 200 || bas >= haut;
    /* Valeurs entières et recouvrement de 2 px sur le champ : aucun filet à la jonction (bords sur un demi-pixel) */
    panel.style.left = Math.round(r.left) + 'px';
    panel.style.width = Math.round(r.width) + 'px';
    if (versBas) {
      panel.style.top = (Math.round(r.bottom) - 2) + 'px'; panel.style.bottom = 'auto';
      panel.style.maxHeight = Math.max(80, Math.min(HAUTEUR, bas)) + 2 + 'px';
    } else {
      panel.style.top = 'auto'; panel.style.bottom = (vh - Math.round(r.top) - 2) + 'px';
      panel.style.maxHeight = Math.max(80, Math.min(HAUTEUR, haut)) + 2 + 'px';
    }
    panel.setAttribute('data-sens', versBas ? 'bas' : 'haut');
    champ.setAttribute('data-ouvert', versBas ? 'bas' : 'haut');
  }

  function ouvrir() {
    if (ouvert || inp.disabled) return;
    /* Peu de place sous le champ : le fait remonter dans la zone défilante s'il y en a une (sans effet sinon) */
    if (window.innerHeight - champ.getBoundingClientRect().bottom < HAUTEUR + 18) champ.scrollIntoView({ block: 'center' });
    ouvert = true;
    panel.hidden = false;
    inp.setAttribute('aria-expanded', 'true');
    placer();
    rendre();
    if (!sale) inp.select();    // le nom choisi est sélectionné : taper le remplace
    var a = corps.querySelector('.is-actif');
    if (a) a.scrollIntoView({ block: 'nearest' });
  }

  function fermer() {
    if (!ouvert) return;
    ouvert = false;
    panel.hidden = true;
    champ.removeAttribute('data-ouvert');
    inp.setAttribute('aria-expanded', 'false');
    inp.removeAttribute('aria-activedescendant');
    sale = false;
    inp.value = texteChoisi();  // texte tapé mais non validé : retour au stagiaire choisi
  }

  /* Choix d'une ligne active : le select reçoit la valeur puis l'événement « change » (accueil.js ouvre l'évaluation) */
  function choisir(tr) {
    var x = tr && tr._x;
    if (!x || !x.actif) return;
    choisi = x.id;
    fermer();
    inp.focus({ preventScroll: true });
    sel.value = x.id;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* ----- Construction ----- */
  function init() {
    sel = document.getElementById('acStagiaire');
    if (!sel || !sel.parentNode || document.getElementById('csChamp')) return;

    champ = document.createElement('div');
    champ.className = 'cs-champ';
    champ.id = 'csChamp';
    champ.innerHTML =
      '<input type="text" class="cs-in" id="csIn" role="combobox" aria-expanded="false" aria-controls="csGrille" aria-haspopup="grid" ' +
      'aria-autocomplete="list" autocomplete="off" spellcheck="false">' +
      '<button type="button" class="cs-tg" id="csTg" tabindex="-1" aria-label="Afficher la liste des officiers-élèves">' +
      '<svg class="cs-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6"/></svg></button>';
    sel.parentNode.insertBefore(champ, sel);
    inp = document.getElementById('csIn');
    tg = document.getElementById('csTg');

    panel = document.createElement('div');
    panel.className = 'cs-panel';
    panel.id = 'csPanel';
    panel.hidden = true;
    panel.innerHTML =
      '<div class="cs-defil" id="csDefil"><table class="cs-tb" id="csGrille" role="grid" aria-label="Stagiaires">' +
      '<thead><tr role="row">' +
      '<th scope="col" id="csThNom" aria-sort="ascending"><button type="button" class="cs-tri" data-col="nom" tabindex="-1">Nom<span class="cs-fl" aria-hidden="true"></span></button></th>' +
      '<th scope="col" id="csThPre" aria-sort="none"><button type="button" class="cs-tri" data-col="prenom" tabindex="-1">Prénom<span class="cs-fl" aria-hidden="true"></span></button></th>' +
      '</tr></thead><tbody id="csCorps"></tbody></table></div>' +
      '<p class="cs-pied" id="csPied" aria-live="polite"></p>';
    document.body.appendChild(panel);
    defil = document.getElementById('csDefil');
    corps = document.getElementById('csCorps');
    pied = document.getElementById('csPied');
    thNom = document.getElementById('csThNom');
    thPre = document.getElementById('csThPre');

    /* Le label du select désigne désormais le champ ; le select natif est masqué (source de vérité, hors tabulation et lecteurs d'écran) */
    var lbl = document.querySelector('label[for="acStagiaire"]');
    if (lbl) lbl.htmlFor = 'csIn';
    sel.hidden = true;

    inp.addEventListener('click', ouvrir);
    inp.addEventListener('input', function () {
      sale = true;
      if (!ouvert) ouvrir(); else rendre();
      defil.scrollTop = 0;
    });
    inp.addEventListener('keydown', function (e) {
      switch (e.key) {
        case 'ArrowDown': e.preventDefault(); if (!ouvert) ouvrir(); else deplacer(1); break;
        case 'ArrowUp': e.preventDefault(); if (!ouvert) ouvrir(); else deplacer(-1); break;
        case 'PageDown': if (ouvert) { e.preventDefault(); deplacer(6); } break;
        case 'PageUp': if (ouvert) { e.preventDefault(); deplacer(-6); } break;
        case 'Enter': if (ouvert) { e.preventDefault(); choisir(corps.querySelector('.is-actif')); } break;
        case 'Escape': if (ouvert) { e.preventDefault(); fermer(); } break;
      }
    });
    inp.addEventListener('blur', fermer);
    /* Un clic sur le panneau ou sur le chevron ne retire pas le focus du champ */
    tg.addEventListener('mousedown', function (e) { e.preventDefault(); });
    panel.addEventListener('mousedown', function (e) { e.preventDefault(); });
    tg.addEventListener('click', function () {
      if (ouvert) fermer(); else { inp.focus({ preventScroll: true }); ouvrir(); }
    });
    corps.addEventListener('click', function (e) {
      var tr = e.target.closest('tr');
      if (tr) choisir(tr);
    });
    panel.querySelector('thead').addEventListener('click', function (e) {
      var b = e.target.closest('.cs-tri');
      if (!b) return;
      var col = b.getAttribute('data-col');
      tri = { col: col, sens: tri.col === col ? -tri.sens : 1 };
      rendre();
    });
    window.addEventListener('resize', function () { if (ouvert) placer(); });
    window.addEventListener('scroll', function (e) { if (ouvert && !panel.contains(e.target)) placer(); }, true);
    /* Clic hors du champ et du panneau (le blur ne couvre pas un champ déjà sans focus) */
    document.addEventListener('pointerdown', function (e) {
      if (ouvert && !panel.contains(e.target) && !champ.contains(e.target)) fermer();
    });

    /* Suivi du select : contenu (repeuplement, remise à zéro) et état désactivé, modifiés par accueil.js */
    new MutationObserver(synchroniser).observe(sel, { childList: true, attributes: true, attributeFilter: ['disabled'] });
    sel.addEventListener('change', function () { choisi = sel.value; if (!ouvert) inp.value = texteChoisi(); });
    synchroniser();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.MSP = window.MSP || {});
