/* The Race App — service worker (audit L1): the app opens without internet.
   - install: caches the whole app shell under a cache named by VERSION (bypassing the HTTP cache)
   - same-origin GET: cache first, network for what is not cached (samples/ etc. are added on first use)
   - version.json: always network (the app's update check); other sites (Open-Meteo, map tiles, AI worker): untouched
   - a new version waits until the user taps the update banner (app.js sends SKIP_WAITING), never mid-race
   Every release changes VERSION here, together with version.json and app.js. */
var VERSION = '0.10.26';
var CACHE = 'race-app-' + VERSION;
var SHELL = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icon.svg',
  'core.js', 'regatta.js', 'router.js', 'camera.js', 'racereplay.js', 'coaching.js', 'brief.js', 'calypso.js', 'racebox.js',
  'wxroute.js', 'racemap.js', 'account.js', 'profile.js', 'wxmap.js', 'public-lists.js', 'checklist.js',
  'samples/portcup-2026.js', 'samples/portcup-2026-courses.png', 'courses.js', 'nor.js', 'maneuvers.js', 'track.js', 'backup.js', 'app.js',
  'fonts/saira-latin-500-normal.woff2', 'fonts/saira-latin-700-normal.woff2',
  'fonts/saira-condensed-latin-700-normal.woff2', 'fonts/saira-condensed-latin-800-normal.woff2',
  'lib/maplibre-gl.js', 'lib/maplibre-gl.css', 'lib/pdf.min.js', 'lib/pdf.worker.min.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('race-app-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/\/version\.json$/.test(url.pathname)) return;
  var key = req.mode === 'navigate' ? './' : req;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(key, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res.ok && res.type === 'basic') c.put(req, res.clone());
        return res;
      });
    });
  }));
});
