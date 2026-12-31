/* Chargement des pages de content/.
   - Sur serveur (http/https) : fetch() de content/manifest.json puis de chaque page (fichiers toujours à jour).
   - En double-clic (file://) : fetch/XHR/iframe sont bloqués par le navigateur, on utilise
     js/content-bundle.js généré par `python tools/build.py`. */
const Loader = (function () {
  'use strict';

  async function depuisServeur() {
    const rep = await fetch('content/manifest.json', { cache: 'no-cache' });
    if (!rep.ok) throw new Error('manifest.json : HTTP ' + rep.status);
    const manifest = await rep.json();
    const files = {};
    await Promise.all(manifest.pages.map(async (p) => {
      const r = await fetch('content/' + p.file, { cache: 'no-cache' });
      if (!r.ok) throw new Error(p.file + ' : HTTP ' + r.status);
      files[p.file] = await r.text();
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
        return await depuisServeur();
      } catch (e) {
        console.warn('Chargement serveur impossible, repli sur le bundle :', e);
      }
    }
    return depuisBundle();
  }

  return { load };
})();
