/* ==========================================================================
   Concepteur MSP : instantané du « Bilan MSP » publié pour le livret (même navigateur, même origine).
   MSP.bilanLivret.publier(doc, stagiaire) calcule le bilan avec MSP.synthese.calculer (mêmes règles que la fiche « Bilan » : MSP validées
   seulement, 8 au plus triées par numéro, ligne non renseignée = NE) et l'écrit dans le localStorage sous la clé
     concepteur_msp.bilan.<formation>.<code>.<NOM Prénom>
   Contenu : { v: 1, enregistreLe, validees, lignes: [{ n, titre, cx, niv[4], obs, foracc, role }] }, en texte brut (aucun HTML).
   Le livret (js/app.js, lireBilanMsp) le lit pour la page « Mise en situation professionnelle » et le bloc 5 de la synthèse.
   Appelé après chaque sauvegarde automatique et à l'ouverture d'une évaluation (web et mobile). N'écrit que si le contenu change.
   Dépend de : synthese.js (calculer), sanitize.js (texteBrut).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var PREFIXE = 'concepteur_msp.bilan.';

  function ligne(v, max) {
    return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
  }
  function cle(st) { return PREFIXE + st.formation + '.' + st.code + '.' + st.id; }

  function publier(doc, st) {
    try {
      if (!doc || !st || !st.formation || !st.code || !st.id || !MSP.synthese || !MSP.synthese.calculer) return false;
      var t = MSP.synthese.calculer(doc);
      var lignes = t.rows.map(function (r) {
        return { n: ligne(String(r.n), 10), titre: ligne(r.titre, 160), cx: r.cx, niv: r.niv.slice(0, 4), obs: ligne(MSP.texteBrut(r.obs || ''), 600), foracc: ligne(r.foracc, 100), role: r.role || '' };
      });
      var k = cle(st), avant = null;
      try { avant = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { avant = null; }
      if (avant && JSON.stringify(avant.lignes) === JSON.stringify(lignes) && avant.validees === t.nbValidees) return true;   // rien de nouveau : pas d'écriture
      localStorage.setItem(k, JSON.stringify({ v: 1, enregistreLe: new Date().toISOString(), validees: t.nbValidees, lignes: lignes }));
      return true;
    } catch (e) { return false; }   // stockage indisponible ou plein : le livret retombera sur la sauvegarde automatique
  }

  /* Suppression des instantanés d'une liste (formation, code) : avec les sauvegardes automatiques (app.js, supprimerSauvegardes) */
  function supprimerListe(formation, code) {
    var pre = PREFIXE + formation + '.' + code + '.';
    try {
      var cles = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0) cles.push(k); }
      cles.forEach(function (c) { localStorage.removeItem(c); });
    } catch (e) { /* stockage indisponible */ }
  }

  MSP.bilanLivret = { PREFIXE: PREFIXE, publier: publier, supprimerListe: supprimerListe };
})(window.MSP = window.MSP || {});
