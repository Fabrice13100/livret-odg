/* ==========================================================================
   Concepteur MSP : service worker de l'application mobile (portée : /mobile/)
   - Installation : précache des fichiers de l'application et des modules partagés de la version web (../js, ../css).
     html2canvas, jsPDF et logo-data.js (export PDF, version web seulement) ne sont volontairement pas mis en cache.
   - Requêtes : réseau d'abord (contenu à jour dès que la connexion le permet, délai de 5 s), cache en secours (hors connexion).
     Aucun en-tête Cache-Control n'est imposé par l'application : Cloudflare revalide par ETag (voir _headers).
   - Mise à jour : une nouvelle version de ce fichier s'installe en attente ; l'application propose « Mettre à jour »
     (message SKIP_WAITING). Pas de prise de contrôle automatique en cours de saisie.
   Les requêtes /api/* (stockage central, js/synchro.js) ne passent pas par ce service worker.
   Changer VERSION si la liste PRECACHE change (les anciens caches sont supprimés à l'activation).
   ========================================================================== */
'use strict';

var VERSION = 'v12';
var PREFIXE = 'msp-mobile-';
var CACHE = PREFIXE + VERSION;
var DELAI_RESEAU = 5000;
var PRECACHE = [
  './msp_mobile.html',
  './manifest.webmanifest',
  './css/mobile.css',
  './js/mobile.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './images/logo-couleur.png',
  './images/logo-blanc.png',
  '../css/fonts.css',
  '../css/fonts/poppins-latin-400-normal.woff2',
  '../css/fonts/poppins-latin-500-normal.woff2',
  '../css/fonts/poppins-latin-600-normal.woff2',
  '../css/fonts/poppins-latin-700-normal.woff2',
  '../js/data-modele.js',
  '../js/data-fiches.js',
  '../js/listes.js',
  '../js/data-portail.js',
  '../js/contexte.js',
  '../js/sanitize.js',
  '../js/model.js',
  '../js/bibliotheque.js',
  '../js/synthese.js',
  '../js/bilan-livret.js',
  '../js/synchro.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    /* cache: 'reload' : jamais depuis le cache HTTP du navigateur ; un fichier manquant fait échouer l'installation (on le voit) */
    return Promise.all(PRECACHE.map(function (u) {
      return fetch(new Request(u, { cache: 'reload' })).then(function (res) {
        if (!res.ok) throw new Error(u + ' : HTTP ' + res.status);
        return sansRedirection(res).then(function (r) { return cache.put(u, r); });
      });
    }));
  }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k.indexOf(PREFIXE) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/* Une réponse issue d'une redirection (Cloudflare Pages : /x.html redirige vers /x) ne peut pas être servie à une navigation
   (erreur ERR_FAILED, page blanche) : elle est recopiée sans l'indicateur « redirected » */
function sansRedirection(res) {
  if (!res || !res.redirected) return Promise.resolve(res);
  return res.clone().blob().then(function (corps) {
    return new Response(corps, { status: res.status, statusText: res.statusText, headers: res.headers });
  });
}

function avecDelai(promesse, ms) {
  return new Promise(function (ok, ko) {
    var t = setTimeout(function () { ko(new Error('délai dépassé')); }, ms);
    promesse.then(function (r) { clearTimeout(t); ok(r); }, function (e) { clearTimeout(t); ko(e); });
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* API du stockage central : jamais mise en cache ni servie depuis le cache (données de stagiaires, état à jour) ; js/synchro.js gère l'absence de réseau */
  if (url.pathname.indexOf('/api/') === 0) return;
  event.respondWith((function () {
    var reseau = fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copie = res.clone();
        caches.open(CACHE).then(function (c) { return c.put(req, copie); }).catch(function () { /* quota : le cache existant reste utilisable */ });
      }
      return res;
    });
    return avecDelai(reseau, DELAI_RESEAU).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) {
        if (r) return sansRedirection(r);
        if (req.mode === 'navigate') return caches.match('./msp_mobile.html').then(sansRedirection);
        return reseau;     // rien en cache : on attend la réponse réseau (ou son échec)
      });
    });
  })());
});
