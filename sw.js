/* أذان — service worker: التطبيق يشتغل من غير نت بعد أول فتحة */
const VERSION = 'athan-v3';
const SHELL = [
  './', './index.html', './css/app.css',
  './js/store.js', './js/prayer.js', './js/app.js', './js/quran.js', './js/adhkar.js', './js/places.js',
  './data/surahs.json', './data/reciters.json', './data/adhkar.json', './data/surah-silence.json', './data/rare.json',
  './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION && k !== 'athan-quran' && k !== 'athan-adhkar-v1').map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;   // سور القرآن بتتم على طول من الشبكة

  const isAudio = url.pathname.includes('/audio/');

  if (isAudio) {
    // ملفات الأذان والتسجيلات: من الكاش الأول (عشان تسمعها بدون نت)
    e.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok) { const c = await caches.open(VERSION); c.put(req, res.clone()).catch(() => {}); }
      return res;
    })());
    return;
  }

  // ملفات التطبيق: الشبكة الأول (عشان أي تحديث يوصل لوحده)، والكاش لو مفيش نت
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.ok) { const c = await caches.open(VERSION); c.put(req, res.clone()).catch(() => {}); }
      return res;
    } catch (err) {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      throw err;
    }
  })());
});
