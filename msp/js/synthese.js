/* ==========================================================================
   Concepteur MSP : synthèse des MSP validées (fiche « Bilan », hors des pages MSP du pager)
   MSP.synthese.calculer(doc)            totaux et lignes (MSP validées uniquement, 8 au plus)
   MSP.synthese.construire(doc, opt)     élément .msp-page A4 paysage ; opt.editable : boutons du pied de page (Exporter PDF / Enregistrer le bilan)
   MSP.synthese.verifier(el)             marque les commentaires coupés (.sy-ovf) et renvoie leur nombre
   MSP.synthese.donnees(doc)             chiffres de la synthèse pour l'export JSON (valeurs calculées, jamais relues à l'import)
   Dépend de : sanitize.js (texteBrut), page.js (aucun appel direct), logo-data.js
   ========================================================================== */
(function (MSP) {
  'use strict';

  var MAX_LIGNES = 8;   // lignes du tableau (mise en page)
  var COUL = { A: '#1a7a4a', ECA: '#e8720c', NA: '#c0392b', NE: '#6b6b68' };   // identiques aux variables --a, --eca, --na, --ne
  var LIB = { A: 'Acquis', ECA: "En cours d'acquisition", NA: 'Non acquis', NE: 'Non évalué' };
  var COLONNES = ['Compétence', 'Savoir-agir', 'Attitudes', 'Connaissances'];
  var ADRESSE = 'Ensosp, 1070 Rue du Lieutenant Parayre - BP 20316 - 13290 AIX EN PROVENCE';

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(x) { return x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function arrondi(x) { return Math.round(x * 10) / 10; }

  /* Commentaire du formateur repris tel quel (HTML déjà assaini par le modèle) ; seules les tailles de police
     sont retirées pour que le texte s'adapte au cadre de la synthèse */
  function htmlObservations(h) {
    var d = document.createElement('div');
    d.innerHTML = MSP.sanitize(h || '');   // assaini à nouveau : jamais de HTML brut injecté dans le DOM, même issu du modèle
    d.querySelectorAll('[style]').forEach(function (n) {
      n.style.removeProperty('font-size');
      if (!n.getAttribute('style')) n.removeAttribute('style');
    });
    return d.innerHTML;
  }

  function numeroPage(p, i) {
    var n = p.numero ? MSP.texteBrut(p.numero) : '';
    return n || String(i + 1);
  }

  /**
   * MSP validées uniquement, triées par numéro (puis par position), 8 au plus.
   * Niveau d'une ligne non renseignée d'une MSP validée : NE.
   * A, ECA, NA en % des notations évaluées (A + ECA + NA) ; taux d'acquisition = % de A ; NE en % de toutes les lignes.
   */
  function calculer(doc) {
    var validees = [];
    doc.pages.forEach(function (p, i) {
      if (p.validation) validees.push({ p: p, i: i, n: numeroPage(p, i) });
    });
    validees.sort(function (a, b) {
      var x = parseInt(a.n, 10), y = parseInt(b.n, 10);
      if (isNaN(x)) x = Infinity;
      if (isNaN(y)) y = Infinity;
      return (x - y) || (a.i - b.i);
    });
    var rows = validees.slice(0, MAX_LIGNES).map(function (v) {
      return {
        i: v.i,     // rang de la MSP dans doc.pages (export « MSP évaluées + Bilan » : mêmes pages que le bilan) ; non repris par donnees()
        n: v.n,
        titre: v.p.titre ? MSP.texteBrut(v.p.titre) : '',
        cx: v.p.complexite || '',   // type de MSP : simple, derivee, complexe ou vide (non renseigné)
        niv: v.p.evaluation.lignes.map(function (l) { return l.niveau || 'NE'; }),
        obs: v.p.observations || '',
        foracc: v.p.formateur ? MSP.texteBrut(v.p.formateur.nom) : '',   // champ « FORACC / Formateur » de la fiche MSP
        role: (v.p.formateur && v.p.formateur.role) || ''   // FORACC ou RP, renseigné par la validation depuis le livret (non affiché dans le bilan msp)
      };
    });
    var c = { A: 0, ECA: 0, NA: 0, NE: 0 };
    rows.forEach(function (r) { r.niv.forEach(function (v) { c[v]++; }); });
    var evalues = c.A + c.ECA + c.NA;
    var total = rows.length * 4;
    function p(k) { return evalues ? c[k] * 100 / evalues : 0; }
    return {
      rows: rows, nbPages: doc.pages.length, nbValidees: validees.length, horsLimite: validees.length - rows.length,
      c: c, evalues: evalues, total: total,
      p: { A: p('A'), ECA: p('ECA'), NA: p('NA'), NE: total ? c.NE * 100 / total : 0 }
    };
  }

  function pastille(k) { return '<span class="rb rb-' + k + ' on">' + k + '</span>'; }

  /* Anneau de pourcentage : SVG à attributs explicites (html2canvas sérialise chaque SVG isolément) */
  function donut(pct, coul, mm, pt) {
    return '<span class="sy-donut" style="width:' + mm + 'mm;height:' + mm + 'mm;font-size:' + pt + 'pt">' +
      '<svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true" focusable="false">' +
      '<circle cx="18" cy="18" r="15.9155" fill="none" stroke="#dfe4ec" stroke-width="4.4"/>' +
      '<circle cx="18" cy="18" r="15.9155" fill="none" stroke="' + coul + '" stroke-width="4.4" stroke-dasharray="' + pct.toFixed(2) + ' 100" transform="rotate(-90 18 18)"/></svg>' +
      '<span class="sy-donut-v">' + fmt(pct) + '<small>&nbsp;%</small></span></span>';
  }

  function legende() {
    return '<span class="sy-leg-t">Niveaux :</span>' + ['A', 'ECA', 'NA', 'NE'].map(function (k) {
      return '<span class="sy-leg-i">' + pastille(k) + '<span>' + esc(LIB[k]) + '</span></span>';
    }).join('');
  }

  /* Ligne de formation : libellé du portail (data-portail.js) puis code de session, ex. « ODG : Officier de Garde, F-ODG-2027-02 » */
  function ligneFormation(st) {
    if (!st || !st.formation) return '';
    var lib = st.formation;
    if (MSP.portail && MSP.portail.formations) {
      MSP.portail.formations().forEach(function (f) { if (f.sigle === st.formation) lib = f.libelle; });
    }
    return lib + (st.code ? ', ' + st.code : '');
  }

  /* Bandeau de titre sur une seule rangée (classes de concepteur.css, variante .sy-title dans synthese.css) */
  function entete(identite, st) {
    var form = ligneFormation(st);
    return '<div class="pg-title sy-title">' +
      '<div class="pg-tb pg-tb-num"><span class="pg-num-l">BILAN MSP</span></div>' +
      '<div class="pg-l1 sy-l1">' + (form ? '<div class="sy-form">' + esc(form) + '</div>' : '') +
        '<div class="sy-ofc"><span class="pg-ofc-l">Officier évalué :</span><span class="z-ofc">' + esc(identite || '') + '</span></div></div>' +
      '<div class="pg-tb pg-tb-logo"><img class="pg-logo" src="' + MSP.LOGO_BLEU + '" alt="ENSOSP"></div></div>';
  }

  function construire(doc, opt) {
    opt = opt || {};
    var t = calculer(doc);
    var h = entete(doc.stagiaire ? doc.stagiaire.identite : '', doc.stagiaire);

    h += '<div class="blk sy-n1"><div class="sy-up">MSP validées</div><div class="sy-big">' + t.rows.length + '</div></div>';

    h += '<div class="blk sy-tc"><div class="sy-tc-l">' +
      ['A', 'ECA', 'NA'].map(function (k) {
        return '<div class="sy-it">' + donut(t.p[k], COUL[k], 19, 7.5) + '<div><div class="sy-lb" style="color:' + COUL[k] + '">' + LIB[k] +
          '</div><div class="sy-mut">' + t.c[k] + ' notation' + (t.c[k] > 1 ? 's' : '') + (k === 'A' ? ', taux d\'acquisition' : '') + '</div></div></div>';
      }).join('') +
      '<div class="sy-it">' + donut(t.p.NE, COUL.NE, 19, 7.5) + '<div><div class="sy-lb" style="color:' + COUL.NE + '">Non évalué</div>' +
      '<div class="sy-mut">' + t.c.NE + ' sur ' + t.total + ', hors taux</div></div></div></div></div>';

    h += '<div class="sy-leg">' + legende() + '</div>';
    if (t.horsLimite > 0) {
      h += '<div class="sy-warn">' + t.nbValidees + ' MSP validées : seules les ' + MAX_LIGNES + ' premières (par numéro) sont affichées</div>';
    }

    h += '<div class="sy-tab"><div class="sy-row"><div class="sy-h">MSP</div>' +
      COLONNES.map(function (c) { return '<div class="sy-h">' + c + '</div>'; }).join('') + '<div class="sy-h">Axes d\'amélioration</div></div>';
    if (!t.rows.length) {
      h += '<div class="sy-vide">Aucune MSP validée : valider une MSP pour l\'afficher dans la synthèse.</div>';
    }
    t.rows.forEach(function (r) {
      /* Cellule MSP : numéro, puis deux lignes (titre, type de MSP avec les cases de la fiche) */
      h += '<div class="sy-row"><div class="sy-c sy-m"><span class="sy-n">MSP N° ' + esc(r.n) + '</span>' +
        '<div class="sy-mt"><span class="sy-ti">' + esc(r.titre) + '</span><div class="sy-m2">' + MSP.blocComplexite({ complexite: r.cx }, false) + '</div></div></div>' +
        r.niv.map(function (k) { return '<div class="sy-c">' + pastille(k) + '</div>'; }).join('') +
        '<div class="sy-c sy-o sy-cut"><div class="sy-obs">' +
        (r.foracc ? '<div class="sy-for"><b>FORACC / Formateur :</b> ' + esc(r.foracc) + '</div>' : '') +
        htmlObservations(r.obs) + '</div></div></div>';
    });
    h += '</div>';

    /* Pied de page : adresse de l'ENSOSP ; boutons (éditeur seulement, absents du PDF et de la vignette) */
    h += '<div class="sy-foot"><span class="sy-foot-t">' + esc(ADRESSE) + '</span>';
    if (opt.editable) {
      h += '<div class="sy-actions">' +
        '<button type="button" class="sy-btn" data-sy="pdf" title="Exporter la synthèse en PDF"><img src="images/exporter.svg" alt=""><span>Exporter PDF</span></button>' +
        '<button type="button" class="sy-btn" data-sy="json" title="Enregistrer le bilan (dossier complet en JSON : toutes les MSP et synthèse)"><img src="images/enregistrer.svg" alt=""><span>Enregistrer le bilan</span></button></div>';
    }
    h += '</div>';

    var el = document.createElement('div');
    el.className = 'msp-page msp-synthese' + (opt.editable ? ' sy-editable' : '');
    el.setAttribute('data-synthese', '1');
    el.innerHTML = h;
    return el;
  }

  /* Coupure : si un commentaire dépasse son cadre, le cadre reçoit .sy-ovf (pastille « Texte trop long », éditeur seulement) */
  function verifier(racine) {
    var n = 0;
    Array.prototype.forEach.call(racine.querySelectorAll('.sy-obs'), function (z) {
      var cadre = z.closest('.sy-cut');
      var trop = z.scrollHeight > z.clientHeight + 1;
      if (cadre) cadre.classList.toggle('sy-ovf', trop);
      if (trop) n++;
    });
    return n;
  }

  /* Chiffres pour l'export JSON : valeurs calculées à titre informatif (recalculées à chaque ouverture du dossier) */
  function donnees(doc) {
    var t = calculer(doc);
    return {
      calculeLe: new Date().toISOString(),
      mspValidees: t.nbValidees,
      mspAffichees: t.rows.length,
      lignes: t.rows.map(function (r) {
        var o = { numero: r.n, titre: r.titre, complexite: r.cx, niveaux: {}, axesAmelioration: MSP.texteBrut(r.obs) };
        ['competence', 'savoirAgir', 'attitudes', 'connaissances'].forEach(function (k, i) { o.niveaux[k] = r.niv[i]; });
        return o;
      }),
      totaux: { A: t.c.A, ECA: t.c.ECA, NA: t.c.NA, NE: t.c.NE, notationsEvaluees: t.evalues, lignesTotal: t.total },
      pourcentages: { A: arrondi(t.p.A), ECA: arrondi(t.p.ECA), NA: arrondi(t.p.NA), NE: arrondi(t.p.NE) },
      tauxAcquisition: arrondi(t.p.A)
    };
  }

  MSP.synthese = { MAX_LIGNES: MAX_LIGNES, calculer: calculer, construire: construire, verifier: verifier, donnees: donnees };
})(window.MSP = window.MSP || {});
