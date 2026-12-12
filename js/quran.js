/* القرآن: ١١٤ سورة × ٧ قرّاء — بث من mp3quran مع تحميل للسورة للاستماع بدون نت */
import { settings, set, loadJSON, pad3, toast, soloPlay, $ } from './store.js';

const CACHE = 'athan-quran';
const DKEY = 'athan.downloaded.v1';
const RKEY = 'athan.resume.v1';

let surahs = [];
let reciters = [];
let audio = null;
let currentSurah = null;
let repeatOne = false;
let downloaded = new Set();
let loading = false;
let resume = null;          // { surah, time }
let lastSave = 0;
let switching = false;      // بنبدّل سورة: ممنوع نبلّغ النظام إن ده "وقف"
let prefetch = { n: 0, src: null, reciter: '' };
let handoffArmed = false;   // بدأنا تسليم السورة قبل ما تخلص
const HANDOFF_LEAD = 1.2;   // ثانية ونص قبل النهاية

const ICON_PLAY = '<path d="M8 5.5v13l11-6.5L8 5.5Z" fill="currentColor"/>';
const ICON_PAUSE = '<rect x="7" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/>';

function reciter() {
  return reciters.find(r => r.id === settings.reciter) || reciters[0];
}
function surahByN(n) { return surahs.find(s => s.n === n); }
function surahUrl(n) { return reciter().server + pad3(n) + '.mp3'; }

function loadDownloaded() {
  try { downloaded = new Set(JSON.parse(localStorage.getItem(DKEY) || '[]')); }
  catch { downloaded = new Set(); }
}
function saveDownloaded() {
  try { localStorage.setItem(DKEY, JSON.stringify([...downloaded])); } catch {}
}

export async function initQuran() {
  [surahs, reciters] = await Promise.all([loadJSON('./data/surahs.json'), loadJSON('./data/reciters.json')]);
  loadDownloaded();
  try { resume = JSON.parse(localStorage.getItem(RKEY) || 'null'); } catch { resume = null; }
  setupMediaSession();
  renderReciters();
  renderSurahs('');
  $('#reciter-name').textContent = reciter().short;
  $('#surah-search').addEventListener('input', e => renderSurahs(e.target.value));
  $('#open-reciters').addEventListener('click', () => openSheet('sheet-reciters'));
  $('#player-toggle').addEventListener('click', togglePlay);
  $('#player-next').addEventListener('click', () => step(1));
  $('#player-prev').addEventListener('click', () => step(-1));
  $('#player-repeat').addEventListener('click', toggleRepeat);
  $('#player-download').addEventListener('click', downloadCurrent);
  $('#player-close').addEventListener('click', closePlayer);
  $('#player-track').addEventListener('click', seek);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePlayer(); });
  restoreLast();
}

function saveResume() {
  if (!audio || !currentSurah) return;
  if (!audio.duration || audio.currentTime < 3) return;
  const now = Date.now();
  if (now - lastSave < 4000) return;
  lastSave = now;
  resume = { surah: currentSurah.n, time: Math.floor(audio.currentTime) };
  try { localStorage.setItem(RKEY, JSON.stringify(resume)); } catch {}
}

/* يفتح المشغل على آخر سورة كان بيسمعها، واقف عند نفس المكان */
async function restoreLast() {
  if (!resume || !resume.surah) return;
  const s = surahByN(resume.surah);
  if (!s) return;
  ensureAudio();
  currentSurah = s;
  pendingSeek = resume.time;
  $('#player').hidden = false;
  document.body.classList.add('has-player');
  $('#player-surah').textContent = `${s.n}. سورة ${s.name}`;
  $('#player-reciter').textContent = reciter().name;
  audio.src = surahUrl(s.n);
  paintPlaying(false);
  paintDownloadState();
  const mm = Math.floor(resume.time / 60), ss = String(resume.time % 60).padStart(2, '0');
  $('#player-reciter').textContent = reciter().name + ' · وقفت عند ' + mm + ':' + ss;
}

let pendingSeek = 0;

function renderReciters() {
  const box = $('#reciter-list');
  box.innerHTML = '';
  reciters.forEach(r => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = r.id === settings.reciter ? 'is-on' : '';
    b.innerHTML = `<span>${r.name}</span><span class="tick">${r.id === settings.reciter ? '✓' : ''}</span>`;
    b.addEventListener('click', () => {
      set('reciter', r.id);
      $('#reciter-name').textContent = r.short;
      renderReciters();
      if (currentSurah) playSurah(currentSurah.n, true);
      else toast('تم اختيار ' + r.short);
      closeSheet('sheet-reciters');
    });
    box.appendChild(b);
  });
}

function renderSurahs(q) {
  const list = $('#surah-list');
  const needle = (q || '').trim();
  list.innerHTML = '';
  surahs
    .filter(s => !needle || s.name.includes(needle) || String(s.n) === needle)
    .forEach(s => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `
        <span class="surah-num">${s.n}</span>
        <span class="surah-name">${s.name}</span>
        <span class="surah-meta">${s.ayahs} آية</span>
        ${downloaded.has(s.n) ? '<svg class="dl" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}
      `;
      b.addEventListener('click', () => playSurah(s.n));
      li.appendChild(b);
      list.appendChild(li);
    });
  if (!list.children.length) list.innerHTML = '<li style="padding:18px;color:#7E93A4;text-align:center">مفيش سورة بالاسم ده</li>';
}

async function srcFor(n) {
  const url = surahUrl(n);
  try {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) {
      const blob = await hit.blob();
      return URL.createObjectURL(blob);
    }
  } catch {}
  return url;
}


/* ---------- عنصر الصوت الوحيد للتلاوة ---------- */
function ensureAudio() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'metadata';
  audio.setAttribute('playsinline', '');
  audio.setAttribute('webkit-playsinline', '');
  document.body.appendChild(audio);   // مربوط في الصفحة عشان يكمّل شغّال في الخلفية
  audio.addEventListener('ended', onEnded);
  audio.addEventListener('timeupdate', paintProgress);
  audio.addEventListener('timeupdate', checkHandoff);
  audio.addEventListener('timeupdate', saveResume);
  audio.addEventListener('timeupdate', syncPositionState);
  audio.addEventListener('loadedmetadata', onMeta);
  audio.addEventListener('play', () => setPlaybackState('playing'));
  audio.addEventListener('pause', () => {
    // لو ده مجرد نهاية سورة أو تغيير مصدر، متقولش للنظام "اتوقف"
    if (switching) return;
    setPlaybackState('paused');
  });
  audio.addEventListener('playing', () => {
    switching = false;
    setPlaybackState('playing');
    updateMetadata();
    syncPositionState();
  });
  audio.addEventListener('error', () => toast('تعذّر تشغيل السورة. جرّب تاني أو غيّر القارئ.'));
  return audio;
}

/* بنسلّم للسورة الجاية قبل ما الحالية تخلص، فالعنصر ما بيوصلش لـ ended وما بيقفش لوحده */
function checkHandoff() {
  if (switching || handoffArmed || repeatOne) return;
  if (!audio || !currentSurah) return;
  const d = audio.duration;
  if (!isFinite(d) || d <= 0) return;
  if (audio.currentTime < d - HANDOFF_LEAD) return;
  handoffArmed = true;
  autoAdvance();
}

function onMeta() {
  handoffArmed = false;
  if (pendingSeek && audio.duration > pendingSeek + 10) audio.currentTime = pendingSeek;
  pendingSeek = 0;
  paintProgress();
  syncPositionState();
}

function setPlaybackState(state) {
  try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = state; } catch {}
}

function syncPositionState() {
  if (!('mediaSession' in navigator) || !audio || !isFinite(audio.duration) || !audio.duration) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(audio.currentTime, audio.duration),
    });
  } catch {}
}

/* أزرار شاشة القفل والإشعارات — تتسجّل مرة واحدة */
function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const set = (name, fn) => { try { ms.setActionHandler(name, fn); } catch {} };
  set('play', () => { if (audio) { soloPlay(audio); audio.play().catch(() => {}); } });
  set('pause', () => { if (audio) audio.pause(); });
  set('nexttrack', () => step(1));
  set('previoustrack', () => step(-1));
  set('seekbackward', () => { if (audio) audio.currentTime = Math.max(0, audio.currentTime - 10); });
  set('seekforward', () => { if (audio) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 30); });
  set('seekto', e => { if (audio && e.seekTime != null) audio.currentTime = e.seekTime; });
  set('stop', () => { if (audio) { audio.pause(); } });
}

function updateMetadata() {
  if (!('mediaSession' in navigator) || !currentSurah) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: 'سورة ' + currentSurah.name,
      artist: reciter().name,
      album: 'القرآن الكريم',
      artwork: [
        { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
  } catch {}
}

export async function playSurah(n, keepPlaying = false) {
  const s = surahByN(n);
  if (!s) return;
  ensureAudio();
  const sameSurah = currentSurah && currentSurah.n === s.n;
  if (!sameSurah) {
    pendingSeek = (resume && resume.surah === s.n && resume.time > 5) ? resume.time : 0;
    currentSurah = s;
  }
  soloPlay(audio);
  $('#player').hidden = false;
  document.body.classList.add('has-player');
  $('#player-surah').textContent = `${s.n}. سورة ${s.name}`;
  $('#player-reciter').textContent = reciter().name;
  $('#player-toggle').disabled = true;
  switching = true;
  handoffArmed = false;
  try {
    audio.src = await srcFor(n);
    audio.loop = repeatOne;
    await audio.play();
    paintPlaying(true);
  } catch (err) {
    switching = false;
    paintPlaying(false);
    toast('محتاج نت عشان تشغّل السورة');
  } finally {
    $('#player-toggle').disabled = false;
  }
  paintDownloadState();
  paintProgress();
  updateMetadata();
  syncPositionState();
  setPlaybackState('playing');
  schedulePrefetch(n >= 114 ? 1 : n + 1);
  const active = document.querySelector(`[data-screen="quran"]`);
  if (active && active.classList.contains('is-active')) markActiveRow();
}

function markActiveRow() {
  document.querySelectorAll('#surah-list button').forEach(b => b.classList.remove('is-on'));
}

function togglePlay() {
  if (!audio || !currentSurah) return;
  if (audio.paused) { soloPlay(audio); audio.play(); paintPlaying(true); }
  else { audio.pause(); paintPlaying(false); }
}

function paintPlaying(playing) {
  $('#player-icon').innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
  $('#player-toggle').setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل');
}

function step(dir) {
  if (!currentSurah) return;
  let n = currentSurah.n + dir;
  if (n > 114) n = 1;
  if (n < 1) n = 114;
  playSurah(n);
}

function schedulePrefetch(n) {
  const s = surahByN(n);
  if (!s) return;
  const r = reciter().id;
  srcFor(n).then(src => { prefetch = { n, src, reciter: r }; }).catch(() => {});
}

/* الانتقال لسورة تانية من غير أي انتظار: المصدر جاهز، والميتاداتا بتتغيّر قبل src */
function autoAdvance() {
  const n = !currentSurah ? 1 : (currentSurah.n >= 114 ? 1 : currentSurah.n + 1);
  const s = surahByN(n);
  if (!s) return;
  const r = reciter().id;
  const ready = (prefetch.n === n && prefetch.reciter === r) ? prefetch.src : null;

  switching = true;
  handoffArmed = false;
  currentSurah = s;
  updateMetadata();                       // قبل ما نغيّر المصدر
  $('#player').hidden = false;
  document.body.classList.add('has-player');
  $('#player-surah').textContent = `${s.n}. سورة ${s.name}`;
  $('#player-reciter').textContent = reciter().name;
  audio.loop = false;
  audio.src = ready || surahUrl(n);       // مفيش await هنا
  const p = audio.play();
  if (p && p.catch) p.catch(() => { switching = false; paintPlaying(false); });
  paintPlaying(true);
  paintDownloadState();
  schedulePrefetch(n >= 114 ? 1 : n + 1);
}

function onEnded() {
  if (repeatOne) { audio.currentTime = 0; audio.play(); return; }
  autoAdvance();
}

function toggleRepeat() {
  repeatOne = !repeatOne;
  if (audio) audio.loop = repeatOne;
  $('#player-repeat').classList.toggle('is-on', repeatOne);
  toast(repeatOne ? 'تكرار السورة: شغال' : 'تكرار السورة: مقفول');
}

function paintProgress() {
  if (!audio || !audio.duration) return;
  const pct = Math.min(100, (audio.currentTime / audio.duration) * 100);
  $('#player-progress').style.width = pct + '%';
}

function seek(e) {
  if (!audio || !audio.duration) return;
  const r = e.currentTarget.getBoundingClientRect();
  const x = Math.min(Math.max(e.clientX - r.left, 0), r.width);
  const ratio = 1 - x / r.width;          // الشريط من اليمين للشمال
  audio.currentTime = audio.duration * ratio;
}

function paintDownloadState() {
  const btn = $('#player-download');
  const has = currentSurah && downloaded.has(currentSurah.n);
  btn.classList.toggle('is-ok', !!has);
  btn.setAttribute('aria-label', has ? 'السورة محمّلة' : 'تحميل السورة للاستماع بدون نت');
}

async function downloadCurrent() {
  if (!currentSurah || loading) return;
  const n = currentSurah.n;
  if (downloaded.has(n)) { toast('السورة دي محمّلة بالفعل'); return; }
  loading = true;
  toast('بنحمّل سورة ' + currentSurah.name + '…');
  try {
    const url = surahUrl(n);
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('bad');
    const cache = await caches.open(CACHE);
    await cache.put(url, res.clone());
    downloaded.add(n);
    saveDownloaded();
    paintDownloadState();
    renderSurahs($('#surah-search').value);
    toast('تم التحميل — تسمعها بدون نت');
  } catch (e) {
    toast('التحميل فشل. اتأكد من النت وجرّب تاني');
  } finally {
    loading = false;
  }
}

function closePlayer() {
  if (audio) { audio.pause(); audio.removeAttribute('src'); }
  $('#player').hidden = true;
  document.body.classList.remove('has-player');
  paintPlaying(false);
}

/* ---- شيتات ---- */
export function openSheet(id) {
  const s = document.getElementById(id);
  if (!s) return;
  s.hidden = false;
}
export function closeSheet(id) {
  const s = document.getElementById(id);
  if (s) s.hidden = true;
}
