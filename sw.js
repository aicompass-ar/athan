/* أذان — service worker: التطبيق يشتغل من غير نت بعد أول فتحة */
const VERSION = 'athan-v4';
const SHELL = [
  './', './index.html', './css/app.css',
  './js/store.js', './js/prayer.js', './js/app.js', './js/quran.js', './js/adhkar.js', './js/places.js',
  './data/surahs.json', './data/reciters.json', './data/adhkar.json', './data/surah-silence.json', './data/rare.json',
  './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './css/fonts.css', './fonts/Cairo-400-arabic.woff2', './fonts/Cairo-400-latin.woff2',
  './fonts/NotoNaskhArabic-400-arabic.woff2', './fonts/NotoNaskhArabic-400-latin.woff2'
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

  // ملفات التطبيق: بنقدّم الموجود على الجهاز فورًا وبنحدّثه في الخلفية
  // (stale-while-revalidate) — الأول كان «الشبكة الأول»، وده كان بيخلي كل فتحة تستنى النت
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req, { cache: 'no-cache' })
      .then(res => { if (res && res.ok) cache.put(req, res.clone()).catch(() => {}); return res; })
      .catch(() => null);
    if (cached) { e.waitUntil(network); return cached; }
    const res = await network;
    if (res) return res;
    throw new Error('offline');
  })());
});
