/* ==========================================================================
   Concepteur MSP : outils de mise en forme du texte
   S'appuie sur document.execCommand (déprécié mais seul moyen natif et universel
   d'éditer du texte riche en contenteditable, sans bibliothèque).
   Le HTML produit est systématiquement assaini avant enregistrement (sanitize.js).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var barre = null;
  var zoneCourante = null;      // dernière zone éditable où se trouvait la sélection
  var plageCourante = null;     // dernière sélection dans cette zone (la sélection se perd quand on clique un <select>)
  var derniereTaille = 9;       // taille (pt) demandée en dernier, pour une saisie qui commence au curseur
  var rafSync = 0;

  var SEL_ZONE = '#sheet .zone[contenteditable="true"]';

  function exec(cmd, val) { try { return document.execCommand(cmd, false, val); } catch { return false; } }
  function zoneVivante() { return zoneCourante && document.contains(zoneCourante); }
  function zoneDe(noeud) {
    var el = noeud && (noeud.nodeType === 1 ? noeud : noeud.parentElement);
    return el && el.closest ? el.closest(SEL_ZONE) : null;
  }

  /* ----- Suivi de la sélection ----- */
  function suivre() {
    var s = window.getSelection();
    if (s && s.rangeCount) {
      var z = zoneDe(s.anchorNode);
      if (z) { zoneCourante = z; plageCourante = s.getRangeAt(0).cloneRange(); }
    }
    planifier();
  }

  function planifier() {
    if (rafSync) return;
    rafSync = requestAnimationFrame(function () { rafSync = 0; synchroniser(); });
  }

  /* ----- Application d'une commande sur la zone courante ----- */
  function appliquer(fn) {
    if (!zoneVivante()) {
      MSP.toast('Cliquer d\'abord dans une zone de texte de la page.');
      return false;
    }
    var s = window.getSelection();
    var restaurer = false;
    if (document.activeElement !== zoneCourante) { zoneCourante.focus({ preventScroll: true }); restaurer = true; }
    if (plageCourante && (restaurer || !s.rangeCount || !zoneCourante.contains(s.anchorNode))) {
      s.removeAllRanges();
      s.addRange(plageCourante);
    }
    fn();
    return true;
  }

  /* execCommand('fontSize') n'accepte que 1 à 7 : on demande la taille 7 puis on remplace la valeur
     par la taille réelle en pt, en modifiant le style en place (la sélection est préservée). */
  function normaliser(zone) {
    zone.querySelectorAll('font').forEach(function (f) {
      var sp = document.createElement('span');
      if (f.face) sp.style.fontFamily = f.face;
      if (f.color) sp.style.color = f.color;
      if (f.size === '7') sp.style.fontSize = 'xxx-large';
      while (f.firstChild) sp.appendChild(f.firstChild);
      f.parentNode.replaceChild(sp, f);
    });
    zone.querySelectorAll('[style]').forEach(function (sp) {
      if (/xxx-large/.test(sp.style.fontSize)) {
        sp.style.fontSize = derniereTaille + 'pt';
        sp.querySelectorAll('[style]').forEach(function (c) {
          c.style.removeProperty('font-size');
          if (!c.getAttribute('style')) c.removeAttribute('style');
        });
      }
    });
  }

  function notifier() {
    if (!zoneVivante()) return;
    normaliser(zoneCourante);
    zoneCourante.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function commande(cmd) {
    appliquer(function () {
      var css = /^justify/.test(cmd);
      exec('styleWithCSS', css);
      exec(cmd);
      notifier();
    });
  }

  function taille(pt) {
    derniereTaille = pt;
    appliquer(function () {
      exec('styleWithCSS', true);
      exec('fontSize', '7');
      notifier();
    });
  }

  function famille(nom) {
    appliquer(function () {
      exec('styleWithCSS', true);
      exec('fontName', nom);
      notifier();
    });
  }

  function couleur(hex) {
    appliquer(function () {
      exec('styleWithCSS', true);
      exec('foreColor', hex);
      notifier();
    });
  }

  /* ----- Synchronisation de l'état des boutons avec la sélection ----- */
  function rgbVersHex(rgb) {
    var m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(rgb || '');
    if (!m) return (rgb || '').toLowerCase();
    return '#' + [m[1], m[2], m[3]].map(function (v) { return ('0' + (+v).toString(16)).slice(-2); }).join('');
  }

  function assurerOption(sel, valeur) {
    for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === valeur) return;
    var o = document.createElement('option');
    o.value = valeur; o.textContent = valeur; o.className = 'tmp';
    sel.appendChild(o);
  }

  function synchroniser() {
    if (!barre) return;
    var actif = zoneVivante();
    barre.classList.toggle('no-zone', !actif);
    var bLien = barre.querySelector('[data-lien]');
    if (bLien) bLien.disabled = !zoneAvecLiens();   // le bouton « Lien » n'est actif que dans « Ressources réglementaires »
    if (!actif) return;
    var s = window.getSelection();
    var ancre = s && s.anchorNode;
    var el = ancre && (ancre.nodeType === 1 ? ancre : ancre.parentElement);
    if (!el || !zoneCourante.contains(el)) return;

    barre.querySelectorAll('[data-state]').forEach(function (b) {
      var on = false;
      try { on = document.queryCommandState(b.getAttribute('data-state')); } catch { /* ignoré */ }
      b.classList.toggle('on', !!on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var cs = window.getComputedStyle(el);
    var selFam = barre.querySelector('#fontFamily');
    var fam = (cs.fontFamily.split(',')[0] || '').replace(/["']/g, '').trim();
    var trouve = '';
    for (var i = 0; i < selFam.options.length; i++) {
      if (selFam.options[i].value.toLowerCase() === fam.toLowerCase()) { trouve = selFam.options[i].value; break; }
    }
    selFam.value = trouve;

    var selTaille = barre.querySelector('#fontSize');
    var pt = String(Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2);
    barre.querySelectorAll('#fontSize option.tmp').forEach(function (o) { if (o.value !== pt) o.remove(); });
    assurerOption(selTaille, pt);
    selTaille.value = pt;

    var hex = '';
    try { hex = rgbVersHex(document.queryCommandValue('foreColor')); } catch { /* ignoré */ }
    barre.querySelectorAll('[data-color]').forEach(function (b) {
      var on = b.getAttribute('data-color').toLowerCase() === hex;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    /* Pastille du menu déroulant : reflète la couleur de la sélection */
    var cur = barre.querySelector('#colorCur');
    if (cur && /^#[0-9a-f]{6}$/.test(hex)) cur.style.setProperty('--c', hex);
  }

  /* ----- Liens : uniquement dans la zone « Ressources réglementaires » (fenêtre #dlgLien : adresse et texte affiché) ----- */
  var ZONE_LIENS = 'ressources';
  var lienUI = null;     // éléments de la fenêtre (null si elle est absente de la page)
  var lienCtx = null;    // { zone, plage, lien } mémorisés à l'ouverture de la fenêtre (la sélection se perd quand on clique dans un champ)

  function zoneAvecLiens() { return zoneVivante() && zoneCourante.getAttribute('data-key') === ZONE_LIENS; }
  function echapper(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function elementDe(n) { return n && (n.nodeType === 1 ? n : n.parentElement); }
  function lienDe(n) {
    var e = elementDe(n);
    var a = e && e.closest ? e.closest('a') : null;
    return a && zoneCourante && zoneCourante.contains(a) ? a : null;
  }
  function blocDe(n) {
    var e = elementDe(n);
    return e && e.closest ? e.closest('p, li, div') : null;
  }
  function messageLien(texte) {
    lienUI.err.textContent = texte || '';
    lienUI.err.hidden = !texte;
  }

  function ouvrirLien() {
    if (!lienUI || !zoneAvecLiens()) return;
    var plage = plageCourante && zoneCourante.contains(plageCourante.commonAncestorContainer) ? plageCourante.cloneRange() : null;
    if (!plage) { MSP.toast('Cliquer d\'abord dans la zone « Ressources réglementaires ».'); return; }
    if (blocDe(plage.startContainer) !== blocDe(plage.endContainer)) {
      MSP.toast('Sélectionner du texte dans un seul paragraphe.');
      return;
    }
    var lien = lienDe(plage.startContainer);
    if (lien && lienDe(plage.endContainer) !== lien) lien = null;
    lienCtx = { zone: zoneCourante, plage: plage, lien: lien };
    lienUI.titre.textContent = lien ? 'Modifier le lien' : 'Insérer un lien';
    lienUI.url.value = lien ? (lien.getAttribute('href') || '') : '';
    lienUI.texte.value = (lien ? lien.textContent : plage.toString()).replace(/\s+/g, ' ').trim();
    lienUI.retirer.hidden = !lien;
    messageLien('');
    lienUI.dlg.showModal();
    lienUI.url.focus();
    lienUI.url.select();
  }

  /* Une adresse saisie sans schéma (www.exemple.fr/page) est complétée en https:// ; les autres schémas sont refusés par MSP.lienSur */
  function completerUrl(v) {
    v = String(v || '').trim();
    if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
    return v;
  }

  function validerLien() {
    if (!lienUI.url.value.trim()) { messageLien('Saisir l\'adresse du lien.'); lienUI.url.focus(); return; }
    var url = MSP.lienSur ? MSP.lienSur(completerUrl(lienUI.url.value)) : '';
    if (!url) { messageLien('Adresse refusée : seule une adresse commençant par https:// est acceptée.'); lienUI.url.focus(); return; }
    var texte = lienUI.texte.value.replace(/\s+/g, ' ').trim();
    if (!texte) { messageLien('Saisir le texte affiché.'); lienUI.texte.focus(); return; }
    lienUI.dlg.close();
    appliquerLien(url, texte);
  }

  /* Remplace la sélection (ou le lien existant) par <a href>texte</a> via execCommand : l'annulation (Ctrl+Z) reste disponible */
  function appliquerLien(url, texte) {
    var c = lienCtx;
    if (!c || !document.contains(c.zone)) return;
    zoneCourante = c.zone;
    c.zone.focus({ preventScroll: true });
    var s = window.getSelection();
    var r = c.plage;
    if (c.lien && document.contains(c.lien)) { r = document.createRange(); r.selectNode(c.lien); }
    s.removeAllRanges();
    s.addRange(r);
    exec('insertHTML', '<a href="' + echapper(url) + '" data-nouveau="1">' + echapper(texte) + '</a>');
    var a = c.zone.querySelector('a[data-nouveau]');
    if (a) {
      a.removeAttribute('data-nouveau');
      a.removeAttribute('style');   // insertHTML recopie sur le lien le fond de survol et la taille de la zone : le lien hérite du texte environnant
      /* curseur placé après le lien : la suite de la frappe ne prolonge pas le lien */
      var apres = document.createRange();
      apres.setStartAfter(a);
      apres.collapse(true);
      s.removeAllRanges();
      s.addRange(apres);
    }
    notifier();
  }

  function retirerLien() {
    var c = lienCtx;
    if (!c || !c.lien || !document.contains(c.lien) || !document.contains(c.zone)) return;
    lienUI.dlg.close();
    zoneCourante = c.zone;
    c.zone.focus({ preventScroll: true });
    var s = window.getSelection();
    var r = document.createRange();
    r.selectNodeContents(c.lien);
    s.removeAllRanges();
    s.addRange(r);
    exec('unlink');
    notifier();
  }

  function brancherLien() {
    var dlg = document.getElementById('dlgLien');
    if (!dlg) return;
    lienUI = {
      dlg: dlg,
      titre: dlg.querySelector('#dlgLienTitre'),
      url: dlg.querySelector('#lienUrl'),
      texte: dlg.querySelector('#lienTexte'),
      err: dlg.querySelector('#lienErr'),
      retirer: dlg.querySelector('#lienRetirer'),
      annuler: dlg.querySelector('#lienAnnuler')
    };
    dlg.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); validerLien(); });
    lienUI.annuler.addEventListener('click', function () { dlg.close(); });
    lienUI.retirer.addEventListener('click', retirerLien);
    lienUI.url.addEventListener('input', function () { messageLien(''); });
    lienUI.texte.addEventListener('input', function () { messageLien(''); });
    dlg.addEventListener('close', function () { lienCtx = null; });
  }

  /* ----- Branchements ----- */
  function brancherBarre(el) {
    barre = el;
    exec('defaultParagraphSeparator', 'p');

    /* Les boutons ne doivent pas voler le focus : la sélection reste dans la page */
    barre.addEventListener('mousedown', function (e) {
      if (e.target.closest('button')) e.preventDefault();
    });

    barre.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || !barre.contains(b)) return;
      if (b.hasAttribute('data-lien')) { ouvrirLien(); return; }
      var cmd = b.getAttribute('data-cmd');
      if (cmd) { commande(cmd); return; }
      var col = b.getAttribute('data-color');
      if (col) couleur(col);
    });

    barre.querySelector('#fontFamily').addEventListener('change', function (e) {
      if (e.target.value) famille(e.target.value);
    });
    barre.querySelector('#fontSize').addEventListener('change', function (e) {
      var pt = parseFloat(e.target.value);
      if (pt > 0) taille(pt);
    });

    document.addEventListener('selectionchange', suivre);
    brancherLien();
    synchroniser();
  }

  function brancherFeuille(feuille) {
    /* Collage en texte brut : pas de HTML ni de styles venus de Word ou du web */
    feuille.addEventListener('paste', function (e) {
      var z = e.target.closest && e.target.closest('.zone[contenteditable="true"]');
      if (!z) return;
      e.preventDefault();
      var cb = e.clipboardData || window.clipboardData;
      var t = (cb && cb.getData('text/plain')) || '';
      if (z.hasAttribute('data-single')) t = t.replace(/\s*[\r\n]+\s*/g, ' ');
      exec('insertText', t);
    });
    /* Pas de dépôt de fichiers ou de HTML dans la page */
    feuille.addEventListener('drop', function (e) { e.preventDefault(); });
    /* Champs sur une ligne : Entrée interdite */
    feuille.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.closest && e.target.closest('[data-single]')) e.preventDefault();
    });
    /* Idem pour les claviers virtuels, dont la touche Entrée n'envoie pas toujours « Enter » à keydown */
    feuille.addEventListener('beforeinput', function (e) {
      if ((e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') && e.target.closest && e.target.closest('[data-single]')) e.preventDefault();
    });
  }

  MSP.editor = {
    brancherBarre: brancherBarre,
    brancherFeuille: brancherFeuille,
    normaliser: normaliser,
    planifier: planifier,
    /* à appeler quand la page centrale est reconstruite */
    reinitialiser: function () { zoneCourante = null; plageCourante = null; planifier(); }
  };
})(window.MSP = window.MSP || {});
