/* Chargement des pages de content/.
   - Sur serveur (http/https) : fetch() de content/manifest.json puis de chaque page (fichiers toujours à jour).
   - En double-clic (file://) : fetch/XHR/iframe sont bloqués par le navigateur, on utilise
     js/content-bundle.js généré par `python tools/build.py`. */
const Loader = (function () {
  'use strict';

  /* Avancement signalé à la barre de chargement (js/chargement.js) : pages de content/ lues sur le nombre de pages */
  function signaler(fraction) {
    const c = (window.__chg = window.__chg || { p: {}, fin: false }); // état partagé : lu par chargement.js même s'il arrive après (async)
    if (fraction > (c.p.contenu || 0)) c.p.contenu = fraction;
    if (window.Chargement) window.Chargement.sync();
  }

  async function depuisServeur() {
    const rep = await fetch('content/manifest.json', { cache: 'no-cache' });
    if (!rep.ok) throw new Error('manifest.json : HTTP ' + rep.status);
    const manifest = await rep.json();
    const files = {};
    let lues = 0;
    await Promise.all(manifest.pages.map(async (p) => {
      const r = await fetch('content/' + p.file, { cache: 'no-cache' });
      if (!r.ok) throw new Error(p.file + ' : HTTP ' + r.status);
      files[p.file] = await r.text();
      signaler(++lues / manifest.pages.length);
    }));
    return { manifest, files };
  }

  function depuisBundle() {
    if (!window.LIVRET_CONTENT) {
      throw new Error('js/content-bundle.js absent ou vide. Exécuter : python tools/build.py');
    }
    return window.LIVRET_CONTENT;
  }

  async function load() {
    if (location.protocol !== 'file:') {
      try {
        const depuis = await depuisServeur();
        signaler(1);
        return depuis;
      } catch (e) {
        console.warn('Chargement serveur impossible, repli sur le bundle :', e);
      }
    }
    const bundle = depuisBundle();
    signaler(1);
    return bundle;
  }

  return { load };
})();
