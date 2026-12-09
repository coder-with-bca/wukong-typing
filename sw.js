// Service worker: makes Wukong Typing work offline after the first visit.
// Bump VERSION whenever you change any file listed below so visitors get the update.
const VERSION = '1.0.0';
const CACHE = `wukong-typing-${VERSION}`;

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'assets/apple-touch-icon.png',
  'assets/favicon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/logo-mark.svg',
  'assets/logo.svg',
  'js/main.js',
  'js/core/bus.js',
  'js/core/config.js',
  'js/core/icons.js',
  'js/core/meta.js',
  'js/core/progression.js',
  'js/core/records.js',
  'js/core/storage.js',
  'js/core/util.js',
  'js/data/quotes.js',
  'js/data/words.js',
  'js/engine/engine.js',
  'js/engine/generator.js',
  'js/ui/about.js',
  'js/ui/charts.js',
  'js/ui/commands.js',
  'js/ui/confetti.js',
  'js/ui/data-tools.js',
  'js/ui/keymap.js',
  'js/ui/overlay.js',
  'js/ui/results.js',
  'js/ui/settings.js',
  'js/ui/share.js',
  'js/ui/sound.js',
  'js/ui/stats.js',
  'js/ui/test.js',
  'js/ui/themes.js',
  'js/ui/wordsview.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('wukong-typing-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;

  // Stale-while-revalidate: answer from cache instantly, refresh it in the background.
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) return cached;
      const res = await network;
      if (res) return res;
      if (req.mode === 'navigate') return cache.match('index.html');
      return new Response('', { status: 504, statusText: 'offline' });
    })
  );
});
