/* ==========================================================================
   Concepteur MSP : contexte d'évaluation transmis par le livret (officier-élève, promo, formateur, rôle).
   Le livret (js/app.js, ecrirePontMsp) dépose un message à usage unique dans le localStorage (clé lf_msp_pont, valable 2 minutes) quand le
   formateur ouvre msp depuis la page « Mise en situation professionnelle ». Ce module le lit, le range dans la session de l'onglet
   (sessionStorage, clé lf_msp_ctx, valable 12 h : un rechargement garde le contexte) puis efface le message. Sans contexte valide,
   msp reste ouvert mais aucune évaluation ne peut commencer (accueil.js et app.js). Rien n'est lu dans l'adresse.
   Le contenu est contrôlé : promo et officier-élève doivent exister dans MSP.portail (listes intégrées ou importées), le rôle est foracc ou rp.
   Contrôle d'ergonomie côté navigateur, pas une authentification (aucun serveur d'identité).
   Dépend de : data-portail.js (MSP.portail.resoudre).
   ========================================================================== */
(function (MSP) {
  'use strict';

  var CLE_PONT = 'lf_msp_pont';
  var CLE_CTX = 'lf_msp_ctx';
  var DUREE_CTX = 12 * 3600 * 1000;
  var ROLES = { foracc: 'FORACC', rp: 'RP' };
  var ctx = null;

  function ligne(v, max) {
    return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
  }

  /* Contexte contrôlé ou null */
  function valider(o) {
    if (!o || typeof o !== 'object' || !MSP.portail) return null;
    var c = { f: ligne(o.f, 20), c: ligne(o.c, 40), s: ligne(o.s, 120), fo: { nom: ligne(o.fo && o.fo.nom, 100), role: o.fo && ROLES[o.fo.role] ? o.fo.role : '' } };
    if (!c.f || !c.c || !c.s || !c.fo.nom || !c.fo.role) return null;
    return MSP.portail.resoudre(c.f, c.c, c.s) ? c : null;
  }

  function lire() {
    ctx = null;
    try {
      var o = JSON.parse(sessionStorage.getItem(CLE_CTX) || 'null');
      if (o && typeof o.ts === 'number' && Date.now() - o.ts < DUREE_CTX) ctx = valider(o);
      if (!ctx) sessionStorage.removeItem(CLE_CTX);
    } catch (e) { ctx = null; }
    if (ctx) return;
    try {
      var b = JSON.parse(localStorage.getItem(CLE_PONT) || 'null');
      localStorage.removeItem(CLE_PONT);   // à usage unique, valide ou non
      if (b && typeof b.exp === 'number' && b.exp > Date.now()) {
        ctx = valider(b);
        if (ctx) sessionStorage.setItem(CLE_CTX, JSON.stringify({ f: ctx.f, c: ctx.c, s: ctx.s, fo: ctx.fo, ts: Date.now() }));
      }
    } catch (e) { /* stockage indisponible ou message illisible : pas de contexte */ }
  }

  /* Sélection de l'officier-élève (même forme que MSP.portail.resoudre) ou null */
  function selection() { return ctx ? MSP.portail.resoudre(ctx.f, ctx.c, ctx.s) : null; }
  function formateur() { return ctx ? { nom: ctx.fo.nom, role: ctx.fo.role, libelle: ROLES[ctx.fo.role] } : null; }
  function autorise(sel) { return !!(ctx && sel && sel.formation === ctx.f && sel.code === ctx.c && sel.id === ctx.s); }

  lire();
  MSP.contexte = { selection: selection, formateur: formateur, autorise: autorise };
})(window.MSP = window.MSP || {});
