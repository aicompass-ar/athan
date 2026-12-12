/* الأذكار: قراءة + عدّاد + سماع */
import { loadJSON, toast, soloPlay, $ } from './store.js';

const ICONS = {
  morning: '<circle cx="12" cy="13" r="4" fill="currentColor"/><path d="M12 3.5v2M12 20.5v0M4.5 13h-2M21.5 13h-2M6 7l-1.4-1.4M18 7l1.4-1.4M3 18h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  evening: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="currentColor"/>',
  sleep: '<path d="M15.5 3.5a7.5 7.5 0 1 0 5 12.6 6.2 6.2 0 0 1-5-12.6Z" fill="currentColor"/><path d="M4 8h4l-4 4h4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  waking: '<path d="M4 16.5h16M7 16.5a5 5 0 0 1 10 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M12 4v3M5.5 8.5 7 10M18.5 8.5 17 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  afterprayer: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
};

const CKEY = 'athan.adhkar.v1';
const ACACHE = 'athan-adhkar-v1';   // كل تسجيلات الأذكار محفوظة على الجهاز
let cacheState = { done: 0, total: 0, running: false, ready: false };
let data = [];
let open = null;
let counts = {};
try { counts = JSON.parse(localStorage.getItem(CKEY) || '{}'); } catch { counts = {}; }
function saveCounts() { try { localStorage.setItem(CKEY, JSON.stringify(counts)); } catch {} }
let audio = null;
let queue = [];
let qIndex = -1;
let repeatLeft = 0;   // فاضل كام مرة من الذكر الحالي

export async function initAdhkar() {
  data = await loadJSON('./data/adhkar.json');
  renderGrid();
  $('#adhkar-back').addEventListener('click', back);
  $('#adhkar-listen').addEventListener('click', toggleListen);
  $('#adhkar-reset').addEventListener('click', resetCounts);
  // مفيش تنزيل في الخلفية عند الفتح: ٣٤ ميجا صوت كانوا بيزاحموا تحميل الصفحة على نت الموبايل.
  // التنزيل بقى بس على واي فاي وبعد ما الأذكار تتفتح، أو بزرار صريح من المستخدم.
  const dl = $('#adhkar-download');
  if (dl) dl.addEventListener('click', () => { dl.hidden = true; prefetchAll(true); });
  cacheState.ready = true;
  try {
    const cache = await caches.open(ACACHE);
    const keys = await cache.keys();
    cacheState.total = audioPaths().length;
    cacheState.done = keys.length;
  } catch {}
  paintCache();
}

function onWifi() {
  const c = navigator.connection || {};
  if (c.saveData) return false;
  if (c.type) return c.type === 'wifi' || c.type === 'ethernet';
  return true;   // النوع مش معروف (ديسكتوب/الـAPK) — بنسمح بالتنزيل بعد فتح الأذكار
}

function renderGrid() {
  const grid = $('#adhkar-grid');
  grid.innerHTML = '';
  data.forEach(cat => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'adhkar-card';
    b.innerHTML = `
      <span class="ac-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[cat.id] || ICONS.afterprayer}</svg></span>
      <span class="ac-text">
        <span class="ac-title">${cat.title}</span>
        <span class="ac-meta"><span>${cat.sub}</span><span class="ac-count">${cat.items.length} ذكر</span></span>
      </span>
      <svg class="ac-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    `;
    b.addEventListener('click', () => openCategory(cat.id));
    grid.appendChild(b);
  });
}

function openCategory(id) {
  const cat = data.find(c => c.id === id);
  if (!cat) return;
  open = cat;
  stopAudio();
  try { localStorage.setItem('athan.adhkar.seen', '1'); } catch {}
  if (onWifi()) setTimeout(() => prefetchAll(false), 800);
  $('#adhkar-title').textContent = cat.title;
  $('#adhkar-sub').textContent = cat.sub + ' · ' + cat.items.length + ' ذكر';
  $('#adhkar-reset').hidden = false;
  const box = $('#adhkar-items');
  box.innerHTML = '';
  cat.items.forEach((it, i) => {
    const card = document.createElement('article');
    card.className = 'dhikr';
    card.dataset.i = i;
    const done = it.c <= 1;
    card.innerHTML = `
      <p class="dhikr-text">${escapeHTML(it.t)}</p>
      <div class="dhikr-foot">
        <button class="count-btn" type="button" aria-label="عدّاد">${it.c > 1 ? '0 من ' + arNum(it.c) : 'مرة'}</button>
        <span class="dhikr-spacer"></span>
        ${it.a ? '<span class="rep-badge" hidden></span><button class="dhikr-audio" type="button" aria-label="سماع الذكر"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l4 4V6L7 10H4Z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>' : ''}
      </div>`;
    const btn = card.querySelector('.count-btn');
    const ckey = cat.id + ':' + i;
    let left = (ckey in counts) ? Math.max(0, Math.min(it.c, counts[ckey])) : it.c;
    const paint = () => {
      if (it.c <= 1) {
        btn.textContent = left > 0 ? 'مرة' : 'تم';
        btn.classList.toggle('done', left <= 0);
        card.classList.toggle('is-done', left <= 0);
        return;
      }
      const n = Math.max(0, left);
      btn.textContent = n > 1 ? arNum(n) + ' مرات' : (n === 1 ? 'مرة' : 'تم');
      btn.classList.toggle('done', left <= 0);
      card.classList.toggle('is-done', left <= 0);
    };
    btn.addEventListener('click', () => {
      if (left > 0) { left--; counts[ckey] = left; saveCounts(); }
      paint();
      if (left === 0 && navigator.vibrate) navigator.vibrate(12);
    });
    const aBtn = card.querySelector('.dhikr-audio');
    if (aBtn) aBtn.addEventListener('click', () => playSingle(i));
    paint();
    box.appendChild(card);
  });
  showScreen('adhkar-detail');
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

function resetCounts() {
  if (!open) return;
  open.items.forEach((it, i) => { delete counts[open.id + ':' + i]; });
  saveCounts();
  openCategory(open.id);
  toast('العدادات اتصفّرت');
}

/* ---------- تنزيل كل تسجيلات الأذكار للاستماع بدون نت ---------- */
function audioPaths() {
  const set = new Set();
  data.forEach(c => c.items.forEach(it => { if (it.a) set.add(it.a); }));
  return [...set];
}

function paintCache() {
  const el = $('#adhkar-cache');
  if (!el) return;
  const dl = $('#adhkar-download');
  const total = cacheState.total, done = cacheState.done;
  if (!total) { el.hidden = true; if (dl && cacheState.ready) dl.hidden = false; return; }
  if (done >= total) {
    if (dl) dl.hidden = true;
    el.hidden = false;
    el.textContent = 'كل الأصوات متاحة بدون نت ✓';
    setTimeout(() => { el.hidden = true; }, 4000);
    return;
  }
  if (!cacheState.running) {          // مش بننزّل دلوقتي: بنعرض زرار التنزيل بدل شريط تقدم وهمي
    el.hidden = true;
    if (dl) dl.hidden = false;
    return;
  }
  el.hidden = false;
  el.textContent = `بننزّل الأصوات للاستماع بدون نت · ${done}/${total}`;
  el.style.setProperty('--p', Math.round((done / total) * 100) + '%');
  if (dl) dl.hidden = true;
}

async function prefetchAll(force) {
  if (cacheState.running) return;
  if (!force && !onWifi()) return;
  if (!('caches' in window)) return;
  if (navigator.connection && navigator.connection.saveData) return;
  cacheState.running = true;
  const paths = audioPaths();
  cacheState.total = paths.length;
  paintCache();
  let cache;
  try { cache = await caches.open(ACACHE); } catch { cacheState.running = false; return; }

  // نمسح أي ملف قديم مش موجود في القائمة الحالية (لو الأصوات اتغيّرت)
  try {
    const keys = await cache.keys();
    const keep = new Set(paths.map(p => new URL(p, location.href).href));
    await Promise.all(keys.filter(k => !keep.has(k.url)).map(k => cache.delete(k)));
  } catch {}

  let i = 0;
  const worker = async () => {
    while (i < paths.length) {
      const p = paths[i++];
      const url = new URL(p, location.href).href;
      try {
        const hit = await cache.match(url);
        if (!hit) {
          const res = await fetch(url, { cache: 'force-cache' });
          if (res.ok) await cache.put(url, res.clone());
        }
      } catch {}
      cacheState.done++;
      if (cacheState.done % 3 === 0) paintCache();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  cacheState.running = false;
  paintCache();
}

/* بنشغّل من الكاش الأول، والشبكة احتياطي */
async function srcFor(path) {
  try {
    const cache = await caches.open(ACACHE);
    const hit = await cache.match(new URL(path, location.href).href);
    if (hit) {
      const blob = await hit.blob();
      if (lastBlob) URL.revokeObjectURL(lastBlob);
      lastBlob = URL.createObjectURL(blob);
      return lastBlob;
    }
  } catch {}
  return path;
}

let lastBlob = null;

function back() {
  stopAudio();
  showScreen('adhkar');
}

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('is-active', s.dataset.screen === name));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('is-active', t.dataset.go === (name === 'adhkar-detail' ? 'adhkar' : name)));
}

function ensureAudio() {
  if (!audio) {
    audio = new Audio();
    audio.addEventListener('ended', onTrackEnded);
    audio.addEventListener('error', () => { toast('مقدرناش نشغّل التسجيل'); nextInQueue(); });
  }
  return audio;
}

/* كل ذكر بيتكرر بعدد مرّاته (حقل c) قبل ما ننتقل لللي بعده */
function onTrackEnded() {
  repeatLeft--;
  if (repeatLeft > 0) {
    try { audio.currentTime = 0; } catch {}
    paintRepeat();
    audio.play().catch(() => {});
    return;
  }
  nextInQueue();
}

function paintRepeat() {
  const card = document.querySelector('.dhikr.is-playing');
  if (!card) return;
  const badge = card.querySelector('.rep-badge');
  if (!badge) return;
  const it = open && queue[qIndex] != null ? open.items[queue[qIndex]] : null;
  if (!it || (it.c || 1) <= 1) { badge.hidden = true; return; }
  const done = Math.max(0, (it.c || 1) - repeatLeft);
  badge.hidden = false;
  badge.textContent = `${done} من ${it.c}`;
}

function playSingle(i) {
  queue = [i];
  qIndex = -1;
  soloPlay(ensureAudio());
  nextInQueue();
}

function toggleListen() {
  if (audio && !audio.paused) { stopAudio(); return; }
  queue = (open ? open.items : []).map((it, i) => (it.a ? i : -1)).filter(i => i >= 0);
  if (!queue.length) { toast('مفيش تسجيل صوتي للأذكار دي'); return; }
  qIndex = -1;
  soloPlay(ensureAudio());
  nextInQueue();
}

async function nextInQueue() {
  qIndex++;
  if (qIndex >= queue.length) { stopAudio(); toast('خلصنا الأذكار'); return; }
  const i = queue[qIndex];
  const it = open.items[i];
  document.querySelectorAll('.dhikr').forEach(c => c.classList.remove('is-playing'));
  const card = document.querySelector(`.dhikr[data-i="${i}"]`);
  if (card) { card.classList.add('is-playing'); card.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  repeatLeft = Math.max(1, Number(it.c) || 1);
  paintRepeat();
  const src = await srcFor(it.a);
  if (qIndex >= queue.length) return;          // المستخدم وقف أثناء الانتظار
  audio.src = src;
  audio.play().catch(() => toast('محتاج نت عشان تسمع'));
}

function stopAudio() {
  repeatLeft = 0;
  queue = []; qIndex = -1;
  if (audio) { audio.pause(); audio.removeAttribute('src'); }
  document.querySelectorAll('.dhikr').forEach(c => {
    c.classList.remove('is-playing');
    const b = c.querySelector('.rep-badge');
    if (b) b.hidden = true;
  });
}

function arNum(n) { return String(n); }
function escapeHTML(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
