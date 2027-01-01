/* ==========================================================================
   Barre de chargement (livret : écran d'attente ; Concepteur MSP : carte d'accueil).
   Fichier chargé en « async » au début du body (ni bloquant, ni différé) : il s'exécute dès qu'il est reçu, avant les scripts « defer » de la page.
   Rien n'est deviné : le pourcentage est la part d'ÉTAPES RÉELLEMENT TERMINÉES, pondérées (data-chg-poids), pas une estimation de durée :
     - scripts : nombre de scripts de la page déjà téléchargés (API Resource Timing, PerformanceObserver) sur le nombre de scripts de la page ;
     - contenu : pages de content/ lues, signalé par js/loader.js (livret) ;
     - construction : étapes de js/app.js (livret) ou lancement de l'écran (MSP).
   Les poids (55 / 25 / 20 pour le livret) sont des ordres de grandeur d'après une mesure à cache vide du 01/01/2027 (scripts environ 1,6 s, contenu
   environ 0,55 s, construction environ 0,1 s) : à revoir si la page change.
   Attributs lus sur la racine [data-chg] : data-chg-poids="scripts:55,contenu:25,construction:20", data-chg-libelles='{"scripts":"…"}' (JSON).
   Éléments repérés : [data-chg-barre] (role=progressbar), [data-chg-remplissage], [data-chg-pct], [data-chg-etape] (annoncé aux lecteurs d'écran,
   seulement quand l'étape change), [data-chg-detail] (« 12 sur 21 », masqué aux lecteurs d'écran), [data-chg-nom], [data-chg-contenu],
   [data-chg-recharger]. Les éléments [data-chg-retirer="classe"] perdent cette classe à la fin.
   Exposé : window.Chargement { phase(nom, fraction 0..1), fin(), sync() } ; appelants : écrire dans window.__chg (voir sync) puis appeler sync(). Sans racine [data-chg] ou sans JS : aucun effet.
   ========================================================================== */
(function () {
  "use strict";
  if (window.Chargement) return;

  var racine = null, barre, rempli, pctEl, etapeEl, detailEl;
  var ORDRE = ["scripts", "contenu", "construction"];
  var LIBELLES = { scripts: "Chargement des scripts", contenu: "Lecture des rubriques", construction: "Construction de la page" };
  var poids = {}, prog = { scripts: 0, contenu: 0, construction: 0 };
  var pctAffiche = 0, termine = false, vus = {}, etapeAffichee = "";
  var erreur = false, domPret = false;   // erreur de script : l'écran d'attente ne doit pas rester sur une page cassée
  var finDemandee = false;   // fin() appelée avant que la racine ne soit analysée : exécutée dès qu'elle l'est
  var DELAI_LONG = 25000;   // ms : au-delà, message « plus long que prévu » et bouton Actualiser

  function lire(a) { return racine.getAttribute(a) || ""; }

  function preparer() {
    racine = document.querySelector("[data-chg]");
    if (!racine) return false;
    barre = racine.querySelector("[data-chg-barre]");
    rempli = racine.querySelector("[data-chg-remplissage]");
    pctEl = racine.querySelector("[data-chg-pct]");
    etapeEl = racine.querySelector("[data-chg-etape]");
    detailEl = racine.querySelector("[data-chg-detail]");
    lire("data-chg-poids").split(",").forEach(function (p) {
      var kv = p.split(":"), n = Number(kv[1]);
      if (kv[0] && n > 0) poids[kv[0].trim()] = n;
    });
    if (!Object.keys(poids).length) poids = { scripts: 1 };
    try {
      var lib = JSON.parse(lire("data-chg-libelles") || "{}");
      Object.keys(lib).forEach(function (k) { if (typeof lib[k] === "string") LIBELLES[k] = lib[k]; });
    } catch (e) { /* libellés par défaut */ }
    /* Nom de l'officier-élève transmis par le portail (texte brut, à usage unique) */
    var nomEl = racine.querySelector("[data-chg-nom]");
    if (nomEl) {
      try {
        var nom = sessionStorage.getItem("lfodg_ouverture");
        if (nom) nomEl.textContent = "Ouverture du livret de " + String(nom).slice(0, 120);
      } catch (e) { /* stockage indisponible : texte par défaut */ }
    }
    var rech = racine.querySelector("[data-chg-recharger]");
    if (rech) rech.addEventListener("click", function () { location.reload(); });
    return true;
  }

  function total() {
    var s = 0, t = 0;
    Object.keys(poids).forEach(function (k) { s += poids[k]; t += poids[k] * (prog[k] || 0); });
    return s ? t / s : 0;
  }

  function etapeCourante() {
    for (var i = 0; i < ORDRE.length; i++) { if (poids[ORDRE[i]] && prog[ORDRE[i]] < 1) return ORDRE[i]; }
    return ORDRE[ORDRE.length - 1];
  }

  function afficher() {
    if (!racine || termine) return;
    var n = Math.min(99, Math.floor(total() * 100));   // jamais 100 % avant fin()
    if (n < pctAffiche) n = pctAffiche;                // ne recule jamais
    pctAffiche = n;
    if (rempli) rempli.style.width = n + "%";
    if (pctEl) pctEl.textContent = n + "\u00a0%";
    if (barre) barre.setAttribute("aria-valuenow", String(n));
    var e = etapeCourante();
    if (etapeEl && e !== etapeAffichee) { etapeAffichee = e; etapeEl.textContent = LIBELLES[e]; }
    if (detailEl && e !== "scripts") detailEl.textContent = "";
  }

  function phase(nom, fraction) {
    if (!racine || termine || !(nom in prog)) return;
    var f = Math.max(0, Math.min(1, Number(fraction) || 0));
    if (f > prog[nom]) prog[nom] = f;   // monotone
    afficher();
  }

  /* Scripts : ceux de la page (hors ce fichier), comptés quand leur réponse est reçue */
  function scriptsAttendus() {
    return [].slice.call(document.querySelectorAll("script[src]"))
      .filter(function (s) { return !s.hasAttribute("data-chg-ignore"); })
      .map(function (s) { return s.src; });
  }
  function compterScripts() {
    var liste = scriptsAttendus(), n = 0;
    liste.forEach(function (u) { if (vus[u]) n++; });
    if (detailEl && etapeCourante() === "scripts") detailEl.textContent = "(" + n + " sur " + liste.length + ")";
    phase("scripts", liste.length ? n / liste.length : 1);
  }
  function noter(entrees) {
    entrees.forEach(function (e) { vus[e.name] = true; });
    compterScripts();
  }
  function suivreScripts() {
    var ok = false;
    if (window.PerformanceObserver) {
      try {
        new PerformanceObserver(function (l) { noter(l.getEntries()); }).observe({ type: "resource", buffered: true });
        ok = true;
      } catch (e) { ok = false; }
    }
    if (performance && performance.getEntriesByType) noter(performance.getEntriesByType("resource"));
    if (!ok && barre) barre.removeAttribute("aria-valuenow");   // mesure indisponible : le % avance seulement aux étapes suivantes
    /* Les scripts « defer » sont tous exécutés avant DOMContentLoaded : les scripts sont alors tous reçus, même si une entrée manquait */
    var pret = function () {
      domPret = true;
      phase("scripts", 1);
      if (erreur) setTimeout(fin, 600);
    };
    if (document.readyState === "complete") pret();   // ce fichier (async) est arrivé après la fin du chargement : DOMContentLoaded est déjà passé
    else document.addEventListener("DOMContentLoaded", pret);
  }

  /* Erreur de script (exécution ou promesse rejetée) : on retire l'écran d'attente après un court délai pour laisser voir l'état de la page */
  function surErreur() {
    erreur = true;
    if (domPret && !termine) setTimeout(fin, 600);
  }
  window.addEventListener("error", surErreur);
  window.addEventListener("unhandledrejection", surErreur);

  function fin() {
    if (!racine) { finDemandee = true; return; }
    if (termine) return;
    termine = true;
    if (rempli) rempli.style.width = "100%";
    if (pctEl) pctEl.textContent = "100\u00a0%";
    if (barre) barre.setAttribute("aria-valuenow", "100");
    try { sessionStorage.removeItem("lfodg_ouverture"); } catch (e) { /* sans effet */ }
    [].forEach.call(document.querySelectorAll("[data-chg-retirer]"), function (el) { el.classList.remove(el.getAttribute("data-chg-retirer")); });
    var zone = document.querySelector("[aria-busy='true']");
    if (zone) zone.removeAttribute("aria-busy");
    var contenu = racine.querySelector("[data-chg-contenu]");
    var visible = contenu ? Number(getComputedStyle(contenu).opacity) > 0.05 : true;
    var retirer = function () { if (racine.parentNode) racine.parentNode.removeChild(racine); };
    if (!visible) { retirer(); return; }                       // chargement très rapide (cache chaud) : l'écran n'est jamais apparu
    racine.classList.add("chg-fin");                            // fondu de sortie, puis retrait du DOM
    setTimeout(retirer, 400);
  }

  /* État partagé window.__chg = { p: { contenu: 0..1, construction: 0..1 }, fin: bool } : écrit par loader.js, app.js (livret) et app.js (MSP), lu ici.
     Ce fichier est « async » : il peut arriver avant OU après les scripts « defer » de la page (course observée sur ouverture locale). Les appelants
     écrivent donc d'abord dans l'état partagé, puis appellent sync() si ce fichier est déjà chargé ; il relit l'état dès qu'il démarre. */
  function sync() {
    var c = window.__chg;
    if (!c || !racine) return;
    Object.keys(c.p || {}).forEach(function (k) { phase(k, c.p[k]); });
    if (c.fin) fin();
  }

  function demarrer() {
    if (!preparer()) return;
    if (finDemandee) { fin(); return; }
    afficher();
    suivreScripts();
    sync();
    setTimeout(function () {
      if (termine) return;
      if (etapeEl) { etapeAffichee = "long"; etapeEl.textContent = "Le chargement est plus long que prévu : vérifier la connexion, puis actualiser la page."; }
      if (detailEl) detailEl.textContent = "";
      var rech = racine.querySelector("[data-chg-recharger]");
      if (rech) rech.hidden = false;
    }, DELAI_LONG);
  }

  window.Chargement = { phase: phase, fin: fin, sync: sync };
  if (document.querySelector("[data-chg]")) demarrer();
  else document.addEventListener("DOMContentLoaded", demarrer);
})();
