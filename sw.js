/* App releases: run ./scripts/bump-release.sh N before publishing. */
const VERSION = 'athan-shell-v76';
const AUDIO = 'athan-audio-v1';
const scope = new URL(self.registration.scope);
const entry = new URL('./', scope).href;
const SHELL = [
  './', './css/app.css', './css/fonts.css',
  './js/store.js', './js/prayer.js', './js/app.js', './js/quran.js', './js/adhkar.js', './js/places.js',
  './data/surahs.json', './data/reciters.json', './data/adhkar.json', './data/surah-silence.json', './data/rare.json',
  './assets/qr-apk.svg', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './fonts/Cairo-400-arabic.woff2', './fonts/Cairo-400-latin.woff2',
  './fonts/NotoNaskhArabic-400-arabic.woff2', './fonts/NotoNaskhArabic-400-latin.woff2'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const shell = await caches.open(VERSION);
    // Don't replace the working version until the new offline shell is complete.
    await shell.addAll(SHELL.map(path => new Request(new URL(path, scope), { cache: 'reload' })));
    const html = await shell.match(entry);
    if (!html || !(await html.text()).includes(`var build = '${VERSION}'`)) throw new Error('Release HTML does not match worker');
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Earlier releases kept audio in the shell cache. Move it before removing old shells.
    const audio = await caches.open(AUDIO);
    const oldShells = (await caches.keys()).filter(key => /^athan-(?:shell-)?v\d+$/.test(key) && key !== VERSION);
    for (const key of oldShells) {
      const old = await caches.open(key);
      for (const req of await old.keys()) {
        if (!req.url.startsWith(scope.href + 'audio/')) continue;
        try {
          const saved = await old.match(req);
          if (saved) await audio.put(req, saved);
        } catch {}
      }
      await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'athan-release') event.ports[0]?.postMessage(VERSION);
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(scope.href)) return;
  const url = new URL(req.url);
  const rel = url.pathname.slice(scope.pathname.length);
  const navigation = req.mode === 'navigate' && (!rel || rel === 'index.html');
  // This recording is cleared for streaming, not app-managed offline storage.
  if (rel === 'audio/rare/abdulbasit-duha-sharh-tin.mp3') return;
  if (rel.startsWith('audio/')) {
    if (req.headers.has('range')) return;
    event.respondWith((async () => {
      const cache = await caches.open(AUDIO);
      const cached = await cache.match(req);
      if (cached) return cached;
      const fresh = await fetch(req);
      if (fresh.ok) try { await cache.put(req, fresh.clone()); } catch {}
      return fresh;
    })());
    return;
  }
  if (!navigation && !SHELL.includes('./' + rel)) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const key = navigation ? entry : new URL(url.pathname, scope).href;
    let fresh;
    try {
      fresh = await fetch(req, { cache: 'no-store' });
      if (fresh.ok) {
        try { await cache.put(key, fresh.clone()); } catch {}
        return fresh;
      }
    } catch {}
    const saved = await cache.match(key);
    return saved || fresh || Response.error();
  })());
});
