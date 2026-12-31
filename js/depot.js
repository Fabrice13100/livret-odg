/* ==========================================================================
   Zones de dépôt de fichier (badge des pages 5 et 6, compte rendu de la page MSP) : progression du chargement.
   Dépend de rien. Exposé : window.Depot { lire(zone, fichier) -> Promise, fin(zone) }.
   La zone est un élément .depot-zone ; pendant le chargement elle reçoit .is-loading (le contenu se masque, un cercle de progression aux couleurs du livret s'affiche).
   Le fichier est réellement lu (FileReader, événement progress) : le pourcentage est celui de la lecture. Les fichiers étant locaux, la lecture est presque instantanée :
   le cercle reste affiché au moins DUREE_MIN ms pour que l'utilisateur le voie, sans autre attente.
   ========================================================================== */
(function () {
  "use strict";
  const DUREE_MIN = 450;   // ms d'affichage minimal du cercle
  const R = 15.9155;       // rayon pour une circonférence de 100 (pathLength = 100)

  function cercle(zone) {
    let p = zone.querySelector(".depot-prog");
    if (p) return p;
    p = document.createElement("span");
    p.className = "depot-prog";
    p.setAttribute("role", "progressbar");
    p.setAttribute("aria-label", "Chargement du fichier");
    p.setAttribute("aria-valuemin", "0");
    p.setAttribute("aria-valuemax", "100");
    p.setAttribute("aria-valuenow", "0");
    p.innerHTML = '<svg viewBox="0 0 36 36" aria-hidden="true" focusable="false"><circle class="dp-pist" cx="18" cy="18" r="' + R + '" pathLength="100"/>' +
      '<circle class="dp-val" cx="18" cy="18" r="' + R + '" pathLength="100" stroke-dasharray="0 100"/></svg><b class="dp-pct">0 %</b>';
    zone.appendChild(p);
    return p;
  }

  function pct(zone, v) {
    const p = cercle(zone);
    const n = Math.max(0, Math.min(100, Math.round(v)));
    p.setAttribute("aria-valuenow", String(n));
    p.querySelector(".dp-val").setAttribute("stroke-dasharray", n + " 100");
    p.querySelector(".dp-pct").textContent = n + " %";
  }

  /* Lit le fichier en affichant la progression ; résolu quand la lecture est finie ET que le cercle est resté DUREE_MIN ms. Rejeté si la lecture échoue (le cercle est alors retiré). */
  function lire(zone, fichier) {
    if (!zone || !fichier) return Promise.resolve();
    const debut = Date.now();
    zone.classList.add("is-loading");
    pct(zone, 0);
    return new Promise(function (resolve, reject) {
      const fr = new FileReader();
      fr.onprogress = function (e) { if (e.lengthComputable && e.total) pct(zone, Math.min(99, (e.loaded / e.total) * 100)); };
      fr.onerror = function () { fin(zone); reject(fr.error || new Error("Lecture impossible")); };
      fr.onload = function () {
        pct(zone, 100);
        setTimeout(resolve, Math.max(0, DUREE_MIN - (Date.now() - debut)));
      };
      fr.readAsArrayBuffer(fichier);
    });
  }

  function fin(zone) {
    if (!zone) return;
    zone.classList.remove("is-loading");
    const p = zone.querySelector(".depot-prog");
    if (p) pct(zone, 0);
  }

  window.Depot = { lire: lire, fin: fin };
})();
