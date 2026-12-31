/* Carrousel de lecture du livret.
   Principe : la page courante est au centre, les pages voisines (réelles, jamais clonées : pas d'id dupliqué,
   pas de champ éditable en double) sont affichées floutées et ombrées en arrière-plan, avec deux boutons
   de navigation gauche/droite. Le positionnement est piloté par l'attribut data-car (-2 à +2) posé sur les pages,
   le rendu par la section « 3b. Carrousel de lecture » de css/style.css.
   Dépendances : app.js (Livret, go, step, fit). Chargé avant app.js, appelé par go() et init().
   Sans ce fichier, le livret garde l'affichage d'une page à la fois. */
const Carousel = (function () {
  'use strict';

  const RANGE = 2;        // pages gérées de part et d'autre : ±1 visibles (floues), ±2 en attente (invisibles) pour une transition fluide
  const PAGE_W = 793.7;   // largeur A4 en px CSS (210 mm à 96 dpi)
  const BTN = 40;         // largeur d'un bouton (doit correspondre à .car-nav en CSS)
  const GAP = 40;         // espace entre la page et le bouton
  const MARGE = 8;        // distance minimale au bord de la zone de lecture

  let stage = null;
  let btnPrev = null;
  let btnNext = null;

  const ICONES = {
    prev: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6"/></svg>',
    next: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4l6 6-6 6"/></svg>'
  };

  function makeButton(sens, id, label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'car-nav car-' + sens + ' chrome';
    b.setAttribute('aria-label', label);
    b.hidden = true; // affiché une fois positionné (place)
    b.innerHTML = ICONES[sens];
    b.addEventListener('click', onClick);
    document.body.appendChild(b);
    return b;
  }

  /* Boutons placés de part et d'autre de la page centrale (fixed), à partir de la largeur réellement affichée
     (A4 x zoom posé par fit()) et de la zone de lecture (.app, hors sidebar). */
  function place() {
    if (!stage || !btnPrev) return;
    const app = document.querySelector('.app');
    if (!app) return;
    const r = app.getBoundingClientRect();
    const zoom = parseFloat(stage.style.zoom) || 1;
    const demi = (PAGE_W * zoom) / 2;
    const centre = r.left + r.width / 2;
    btnPrev.style.left = Math.max(r.left + MARGE, centre - demi - GAP - BTN) + 'px';
    btnNext.style.left = Math.min(r.right - MARGE - BTN, centre + demi + GAP) + 'px';
    btnPrev.hidden = false;
    btnNext.hidden = false;
  }

  /* Distribue les positions : data-car = écart avec la page courante (-2 à +2), absent au-delà. */
  function update(all, pages, id) {
    if (!stage) return;
    const i = all.indexOf(id);
    all.forEach((k, n) => {
      const page = pages[k];
      const d = n - i;
      if (Math.abs(d) > RANGE) {
        page.removeAttribute('data-car');
        page.removeAttribute('inert');
        page.removeAttribute('aria-hidden');
        return;
      }
      page.setAttribute('data-car', String(d));
      // Pages voisines : ni focus, ni saisie, ni lecture d'écran (seule la page centrale est active)
      if (d === 0) {
        page.removeAttribute('inert');
        page.removeAttribute('aria-hidden');
      } else {
        page.setAttribute('inert', '');
        page.setAttribute('aria-hidden', 'true');
      }
    });
    btnPrev.disabled = i <= 0;
    btnNext.disabled = i >= all.length - 1;
    place();
    // Transitions activées après le premier affichage (pas d'animation à l'ouverture)
    if (!stage.classList.contains('car-ready')) {
      requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add('car-ready')));
    }
  }

  /* cfg : { stage: élément #stage, step: fonction de navigation relative (delta) } */
  function init(cfg) {
    if (stage) return;
    stage = cfg.stage;
    stage.classList.add('carousel');
    btnPrev = makeButton('prev', 'carPrev', 'Page précédente', () => cfg.step(-1));
    btnNext = makeButton('next', 'carNext', 'Page suivante', () => cfg.step(1));
    // Après le fit() d'app.js (même événement, listener enregistré ensuite)
    window.addEventListener('resize', place);
  }

  return { init, update, place };
})();
