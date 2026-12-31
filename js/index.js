/* ==========================================================================
   index.html : choix du rôle, du formateur (FORACC et RP) puis de l'officier-élève.
   Officier-élève : il choisit son nom et ouvre son livret. Formateur : il indique son nom, choisit FORACC ou RP, puis l'officier-élève à évaluer.
   La sélection d'un officier-élève enregistre la session (js/config.js) et ouvre livret.html.
   ========================================================================== */
(function () {
  "use strict";

  const selRole = document.getElementById("lf-role");
  const selForm = document.getElementById("lf-formateur");
  const blocForm = document.getElementById("lf-formateur-bloc");
  const selAgent = document.getElementById("lf-agent");
  const lblAgent = document.getElementById("lf-agent-lbl");
  const aide = document.getElementById("lf-agent-aide");
  if (!selRole || !selForm || !selAgent || !window.LF) return;

  function addOption(select, value, label) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = label;
    select.appendChild(opt);
  }

  LF.ROLES.forEach(function (r) { addOption(selRole, r.id, r.label); });
  LF.AGENTS.forEach(function (a) { addOption(selAgent, a.id, LF.agentLabel(a)); });

  const estFormateur = function () { return !!selRole.value && selRole.value !== "stagiaire"; };

  /* Liste des formateurs proposés pour le rôle choisi (LF.roleOuvert, js/config.js : aujourd'hui les six pour FORACC et RP référent) */
  function peuplerFormateurs() {
    const garde = selForm.value;
    selForm.querySelectorAll("option:not([value=''])").forEach(function (o) { o.remove(); });
    LF.FORMATEURS.forEach(function (f) {
      if (LF.roleOuvert(selRole.value, f.id)) addOption(selForm, f.id, LF.agentLabel(f));
    });
    selForm.value = [].some.call(selForm.options, function (o) { return o.value === garde; }) ? garde : "";
  }

  /* Affichage selon le rôle : le bloc Formateur n'existe que pour FORACC et RP ; l'officier-élève n'est proposé qu'après les choix précédents */
  function majEtat() {
    blocForm.hidden = !estFormateur();
    const pret = !!selRole.value && (!estFormateur() || !!selForm.value);
    selAgent.disabled = !pret;
    lblAgent.textContent = selRole.value === "stagiaire" ? "Sélectionner mon nom" : "Sélectionner l'officier-élève à évaluer";
    if (!aide) return;
    if (!selRole.value) aide.textContent = "Choisir d'abord un rôle.";
    else if (estFormateur() && !selForm.value) aide.textContent = "Choisir d'abord le formateur.";
    else aide.textContent = "La sélection d'un nom ouvre son livret.";
  }

  /* Retour depuis le livret : rôle et formateur déjà choisis sont présélectionnés */
  const s = LF.getSession();
  if (s) {
    selRole.value = s.role;
  }
  peuplerFormateurs();
  if (s && s.formateur) selForm.value = s.formateur;
  majEtat();

  selRole.addEventListener("change", function () {
    if (!estFormateur()) selForm.value = "";
    peuplerFormateurs();
    selAgent.value = "";
    majEtat();
  });
  selForm.addEventListener("change", function () {
    selAgent.value = "";
    majEtat();
  });

  selAgent.addEventListener("change", function () {
    if (!selRole.value || !selAgent.value || (estFormateur() && !selForm.value)) return;
    if (!LF.roleOuvert(selRole.value, selForm.value)) {
      if (aide) aide.textContent = "Ce rôle n'est pas ouvert à ce formateur.";
      selAgent.value = "";
      return;
    }
    if (!LF.setSession(selAgent.value, selRole.value, selForm.value)) {
      if (aide) aide.textContent = "Le navigateur bloque le stockage local : impossible d'ouvrir le livret.";
      return;
    }
    location.href = "livret.html";
  });
})();
