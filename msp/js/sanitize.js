/* ==========================================================================
   Concepteur MSP : assainissement du texte riche
   Tout HTML provenant d'un fichier JSON ouvert ou d'un copier-coller passe ici
   avant d'entrer dans la page : liste blanche de balises et de styles, aucun
   script, aucun attribut d'événement, aucune image. Les liens https ne sont conservés que si l'appelant
   les autorise (3e paramètre : zone « Ressources réglementaires »), forcés en ouverture dans un nouvel onglet.
   ========================================================================== */
(function (MSP) {
  'use strict';

  var MAX_LEN = 100000;

  var BLOC = { P: 1, DIV: 1, UL: 1, OL: 1, LI: 1 };
  var INLINE = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, SPAN: 1, SUB: 1, SUP: 1, BR: 1 };
  /* Balises supprimées avec leur contenu (le texte qu'elles portent n'est pas du texte de la page) */
  var REJET = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, NOSCRIPT: 1, TEMPLATE: 1, SVG: 1, MATH: 1, TITLE: 1, HEAD: 1, TEXTAREA: 1, SELECT: 1 };

  /* Seules ces propriétés CSS sont conservées, et seulement si la valeur est reconnue */
  var STYLES = {
    'color': /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i,
    'font-size': /^\d{1,3}(\.\d{1,2})?(pt|px)$/i,
    'font-family': /^[\w\s,"'.-]{1,80}$/,
    'font-weight': /^(normal|bold|[1-9]00)$/i,
    'font-style': /^(normal|italic)$/i,
    'text-decoration': /^(none|underline|line-through)(\s+[\w#%.-]+|\s+rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*[\d.]+\s*)?\))*$/i,
    'text-decoration-line': /^(none|underline|line-through)$/i,
    'text-align': /^(left|right|center|justify)$/i
  };

  /* Lien autorisé : https uniquement (ni javascript:, ni data:, ni http:, ni file:) ; retourne l'URL normalisée ou '' */
  function lienSur(valeur) {
    if (typeof valeur !== 'string') return '';
    var v = valeur.trim();
    if (v.length > 2000 || !/^https:\/\//i.test(v)) return '';
    try {
      var u = new URL(v);
      return u.protocol === 'https:' ? u.href : '';
    } catch { return ''; }
  }

  /* Taille de texte plafonnée (36 pt, soit 48 px) : le sélecteur de l'éditeur propose 32 pt au plus ; une valeur plus grande est ignorée (taille par défaut) */
  var TAILLE_MAX_PT = 36;
  function tailleOk(nom, val) {
    if (nom !== 'font-size') return true;
    var n = parseFloat(val);
    return /px$/i.test(val) ? n * 0.75 <= TAILLE_MAX_PT : n <= TAILLE_MAX_PT;
  }

  function copierStyle(src, dst) {
    var st = src.style;
    if (!st || !st.length) return;
    for (var i = 0; i < st.length; i++) {
      var nom = st.item(i);
      var re = Object.prototype.hasOwnProperty.call(STYLES, nom) ? STYLES[nom] : null;
      if (!re) continue;
      var val = st.getPropertyValue(nom).trim();
      if (re.test(val) && tailleOk(nom, val)) dst.style.setProperty(nom, val);
    }
  }

  function parcourir(src, dst, mono, liens) {
    for (var n = src.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) {
        dst.appendChild(document.createTextNode(n.nodeValue));
        continue;
      }
      if (n.nodeType !== 1) continue;
      var tag = n.nodeName.toUpperCase();
      if (REJET[tag]) continue;
      if (mono && tag === 'BR') continue;
      /* Lien https : conservé dans les zones multilignes, ouvert dans un nouvel onglet ;
         sinon traité comme une balise inconnue (le texte est conservé, pas le lien) */
      if (tag === 'A' && liens && !mono) {
        var href = lienSur(n.getAttribute('href'));
        if (href) {
          var lien = document.createElement('a');
          lien.setAttribute('href', href);
          lien.setAttribute('target', '_blank');
          lien.setAttribute('rel', 'noopener noreferrer');
          copierStyle(n, lien);
          parcourir(n, lien, mono, liens);
          dst.appendChild(lien);
          continue;
        }
      }
      var permis = INLINE[tag] || (!mono && BLOC[tag]);
      if (!permis) {
        /* balise inconnue ou bloc en mode une ligne : on garde le contenu, pas la balise */
        parcourir(n, dst, mono, liens);
        if (mono && BLOC[tag]) dst.appendChild(document.createTextNode(' '));
        continue;
      }
      var out = document.createElement(tag.toLowerCase());
      copierStyle(n, out);
      parcourir(n, out, mono, liens);
      dst.appendChild(out);
    }
  }

  /**
   * @param {string} html  HTML non fiable
   * @param {boolean} mono true pour un champ sur une ligne (aucun bloc, aucun saut de ligne)
   * @param {boolean} [liens] true pour conserver les liens https (zone « Ressources réglementaires » uniquement)
   * @returns {string} HTML sûr
   */
  MSP.sanitize = function (html, mono, liens) {
    if (typeof html !== 'string' || !html) return '';
    if (html.length > MAX_LEN) html = html.slice(0, MAX_LEN);
    var doc = new DOMParser().parseFromString('<body>' + html, 'text/html');
    var boite = document.createElement('div');
    parcourir(doc.body, boite, !!mono, !!liens);
    return boite.innerHTML;
  };

  /** Adresse de lien acceptée (https uniquement) : retourne l'URL normalisée ou '' (règle partagée avec la fenêtre de lien d'editor.js) */
  MSP.lienSur = lienSur;

  /** Texte brut d'un fragment HTML (titres de vignettes, libellés) */
  MSP.texteBrut = function (html) {
    var doc = new DOMParser().parseFromString('<body>' + (html || ''), 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  };
})(window.MSP = window.MSP || {});
