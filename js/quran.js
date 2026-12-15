/* القرآن: ١١٤ سورة × ٧ قرّاء — بث من mp3quran مع تحميل للسورة للاستماع بدون نت */
import { settings, set, loadJSON, pad3, toast, soloPlay, $ } from './store.js';

const CACHE = 'athan-quran';
const SKEY2 = 'athan.saved.v2';
const SMALL = 12 * 1024 * 1024;   // السور الأصغر من كده بنحمّلها الأول وبعدين تشتغل، الأكبر بتشتغل من النت وتتحفظ بالتوازي
const RKEY = 'athan.resume.v1';

let surahs = [];
let reciters = [];
let audio = null;          // العنصر الشغّال دلوقتي
let idleAudio = null;      // العنصر التاني: بيحمّل السورة الجاية
let currentSurah = null;
let repeatOne = false;
let savedIdx = {};          // رابط الملف المحفوظ -> حجمه بالبايت
let saving = null;          // التحميل الشغّال دلوقتي: { url, n, rid, ctrl, total, got, done }
let liveBlobs = new Set();
let restoreLine = '';
let resume = null;          // { surah, time }
let lastSave = 0;
let switching = false;      // بنبدّل سورة: ممنوع نبلّغ النظام إن ده "وقف"
let prefetch = { n: 0, src: null, reciter: '' };
let handoffArmed = false;   // بدأنا تسليم السورة قبل ما تخلص
let rare = [];              // التلاوات النادرة
let rareIndex = -1;         // -1 يعني مش بنشغّل تلاوة نادرة
let silence = {};           // مدة السكوت في آخر كل سورة، بالثانية (data/surah-silence.json)
const MAX_LEAD = 1.2;       // أقصى تقديم للتسليم
const MIN_SILENCE = 0.35;   // لو السكوت أقل من كده، منقدّمش خالص

const ICON_PLAY = '<path d="M8 5.5v13l11-6.5L8 5.5Z" fill="currentColor"/>';
const ICON_PAUSE = '<rect x="7" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/>';

function reciter() {
  return reciters.find(r => r.id === settings.reciter) || reciters[0];
}
function surahByN(n) { return surahs.find(s => s.n === n); }
function surahUrl(n) { return reciter().server + pad3(n) + '.mp3'; }

function loadSaved() {
  try { savedIdx = JSON.parse(localStorage.getItem(SKEY2) || '{}') || {}; } catch { savedIdx = {}; }
}
function persistSaved() {
  try { localStorage.setItem(SKEY2, JSON.stringify(savedIdx)); } catch {}
}
function isSaved(n) { return (reciters.length ? surahUrl(n) : '') in savedIdx; }
function mb(bytes) { return (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0).replace('.0', ''); }

/* نطابق المتسجّل مع اللي في الكاش فعلًا (الكاش هو المرجع، ممكن الجهاز يمسح منه) */
async function reconcileSaved() {
  try {
    const cache = await caches.open(CACHE);
    const live = new Set((await cache.keys()).map(r => r.url));
    for (const u of Object.keys(savedIdx)) if (!live.has(u)) delete savedIdx[u];
    for (const u of live) {
      if (u in savedIdx) continue;
      const res = await cache.match(u);
      savedIdx[u] = res ? (await res.blob()).size : 0;
    }
    persistSaved();
  } catch {}
  renderSurahs($('#surah-search') ? $('#surah-search').value : '');
  renderSavedList();
}

export async function initQuran() {
  [surahs, reciters] = await Promise.all([loadJSON('./data/surahs.json'), loadJSON('./data/reciters.json')]);
  try { silence = await loadJSON('./data/surah-silence.json'); } catch { silence = {}; }
  try { rare = await loadJSON('./data/rare.json'); } catch { rare = []; }
  loadSaved();
  try { resume = JSON.parse(localStorage.getItem(RKEY) || 'null'); } catch { resume = null; }
  setupMediaSession();
  renderReciters();
  renderRare();
  renderSurahs('');
  reconcileSaved();
  initSavedUI();
  $('#reciter-name').textContent = reciter().short;
  $('#surah-search').addEventListener('input', e => renderSurahs(e.target.value));
  $('#open-reciters').addEventListener('click', () => openSheet('sheet-reciters'));
  $('#player-toggle').addEventListener('click', togglePlay);
  $('#player-next').addEventListener('click', () => step(1));
  $('#player-prev').addEventListener('click', () => step(-1));
  $('#player-repeat').addEventListener('click', toggleRepeat);
  $('#player-download').addEventListener('click', downloadCurrent);
  $('#player-close').addEventListener('click', closePlayer);
  $('#player-track').addEventListener('pointerdown', startSeek);
  $('#player-back').addEventListener('click', () => skipBy(-15));
  $('#player-fwd').addEventListener('click', () => skipBy(15));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePlayer(); });
  // مفيش استرجاع تلقائي للمشغّل عند الفتح: الشريط مايظهرش غير لما المستخدم يشغّل حاجة بنفسه.
  // موضع التوقف محفوظ في resume وبيتطبق لما يرجع يفتح نفس السورة.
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

function fmtDur(sec) {
  const m = Math.floor((sec || 0) / 60), r = Math.round((sec || 0) % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

function renderRare() {
  const box = $('#rare-strip');
  if (!box || !rare.length) return;
  box.innerHTML = '';
  rare.forEach((e, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rare-card' + (i === rareIndex ? ' is-on' : '');
    b.innerHTML = `
      <span class="rc-reciter">${e.reciter}</span>
      <span class="rc-label">${e.label}</span>
      <span class="rc-meta">${fmtDur(e.dur)} · تلاوة</span>`;
    b.addEventListener('click', () => playRare(i));
    box.appendChild(b);
  });
}

async function playRare(i) {
  const e = rare[i];
  if (!e) return;
  ensureAudio();
  rareIndex = i;
  switching = true;
  handoffArmed = true;                 // مفيش تسليم مبكر للتلاوات النادرة
  currentSurah = null;
  $('#player').hidden = false;
  document.body.classList.add('has-player');
  $('#player-surah').textContent = e.label;
  $('#player-reciter').textContent = e.reciter;
  paintDownloadState();
  $('#player-toggle').disabled = true;
  updateMetadataRare(e);
  try {
    audio.src = e.url;
    audio.loop = repeatOne;
    await audio.play();
    paintPlaying(true);
    setPlaybackState('playing');
  } catch {
    toast('محتاج نت عشان تشغّل التلاوة');
  } finally {
    switching = false;
    $('#player-toggle').disabled = false;
  }
  renderRare();
  paintProgress();
}

function updateMetadataRare(e) {
  try {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: e.label,
      artist: e.reciter,
      album: 'تلاوات نادرة',
      artwork: [
        { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
  } catch {}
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
        ${isSaved(s.n) ? '<svg class="dl" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}
      `;
      b.addEventListener('click', () => playSurah(s.n));
      li.appendChild(b);
      list.appendChild(li);
    });
  if (!list.children.length) list.innerHTML = '<li style="padding:18px;color:#7E93A4;text-align:center">مفيش سورة بالاسم ده</li>';
}

function gcBlobs() {
  const keep = new Set([audio && audio.src, idleAudio && idleAudio.src, prefetch.src]);
  for (const u of [...liveBlobs]) if (!keep.has(u)) { try { URL.revokeObjectURL(u); } catch {} liveBlobs.delete(u); }
}

async function srcFor(n) {
  const url = surahUrl(n);
  try {
    gcBlobs();
    const cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) {
      const blob = await hit.blob();
      const u = URL.createObjectURL(blob);
      liveBlobs.add(u);
      return u;
    }
  } catch {}
  return url;
}

/* ---------- حفظ السورة كاملة على الموبايل ---------- */
function paintSaveProgress(job, mode) {
  if (saving !== job) return;
  const pct = job.total ? Math.min(99, Math.floor(job.got / job.total * 100)) : 0;
  const el = $('#player-reciter');
  if (!el) return;
  el.textContent = mode === 'wait'
    ? `بنحمّل السورة قبل ما تشتغل… ${pct}٪ من ${mb(job.total)} ميجا`
    : `بتتحفظ على الموبايل… ${pct}٪ — لحد ما تخلص محتاج نت`;
}

function cancelSave() {
  if (saving) { try { saving.ctrl.abort(); } catch {} saving = null; }
}

async function startSave(n) {
  cancelSave();
  const url = surahUrl(n), rid = reciter().id;
  const ctrl = new AbortController();
  const res = await fetch(url, { mode: 'cors', signal: ctrl.signal });
  if (!res.ok || !res.body) throw new Error('http ' + res.status);
  const total = Number(res.headers.get('content-length')) || 0;
  const job = { url, n, rid, ctrl, total, got: 0, mode: 'bg' };
  saving = job;
  const counted = res.body.pipeThrough(new TransformStream({
    transform(chunk, c) { job.got += chunk.length; paintSaveProgress(job, job.mode); c.enqueue(chunk); },
  }));
  job.done = (async () => {
    const cache = await caches.open(CACHE);
    const headers = { 'content-type': 'audio/mpeg' };
    if (total) headers['content-length'] = String(total);
    await cache.put(url, new Response(counted, { headers }));
    if (total && job.got !== total) { await cache.delete(url); throw new Error('short'); }
    savedIdx[url] = job.got; persistSaved();
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
    return job;
  })();
  job.done.then(() => {
    if (saving === job) saving = null;
    if ($('#player-reciter') && currentSurah) $('#player-reciter').textContent = reciter().name;
    renderSurahs($('#surah-search').value); renderSavedList(); paintDownloadState();
  }, () => { if (saving === job) saving = null; });
  return job;
}

/* لما التحميل يخلص والسورة لسه شغّالة من النت، نبدّلها للنسخة المحفوظة من نفس النقطة */
async function swapToSaved(job, tries = 0) {
  try {
    await job.done;
    if (!audio || !currentSurah || currentSurah.n !== job.n || reciter().id !== job.rid || rareIndex >= 0) return;
    if (!/^https?:/.test(audio.src || '')) return;          // شغّالة من المحفوظ فعلًا
    if (switching || handoffArmed) { if (tries < 20) setTimeout(() => swapToSaved(job, tries + 1), 500); return; }
    const el = audio;
    const t = el.currentTime, wasPlaying = !el.paused;
    if (isFinite(el.duration) && el.duration - t < 4) return; // قربت تخلص
    switching = true;
    el.src = await srcFor(job.n);
    el.addEventListener('loadedmetadata', () => {
      try { el.currentTime = t; } catch {}
      if (wasPlaying) el.play().catch(() => {}); else switching = false;
    }, { once: true });
    toast('السورة اتحفظت — هتكمّل من غير نت');
  } catch {}
}

/* ---------- عنصرين صوت: واحد بيشتغل وواحد بيحمّل اللي بعده ---------- */
function makeEl() {
  const el = new Audio();
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  document.body.appendChild(el);   // مربوط في الصفحة عشان يكمّل شغّال في الخلفية

  el.addEventListener('timeupdate', () => {
    if (el !== audio) return;
    paintProgress(); saveResume(); syncPositionState(); checkHandoff();
  });
  el.addEventListener('loadedmetadata', () => { if (el === audio) onMeta(); });
  el.addEventListener('play', () => { if (el === audio) setPlaybackState('playing'); });
  el.addEventListener('playing', () => {
    if (el !== audio) return;
    switching = false;
    setPlaybackState('playing');
    if (rareIndex >= 0) updateMetadataRare(rare[rareIndex]);
    else updateMetadata();
    syncPositionState();
  });
  el.addEventListener('pause', () => {
    // العنصر القديم بعد التسليم، أو تغيير مصدر مقصود: مش "إيقاف" من ناحية النظام
    if (el !== audio) return;
    if (switching) return;
    setPlaybackState('paused');
  });
  el.addEventListener('ended', () => { if (el === audio) onEnded(); });
  el.addEventListener('error', () => { if (el === audio) toast('تعذّر تشغيل السورة. جرّب تاني أو غيّر القارئ.'); });
  return el;
}

function ensureAudio() {
  if (audio) return audio;
  audio = makeEl();
  idleAudio = makeEl();
  return audio;
}

function nextN(n) { return n >= 114 ? 1 : n + 1; }

/* بنجهّز السورة الجاية على العنصر الفاضي أول ما الحالية تبدأ */
async function prefetchNext(n) {
  if (rareIndex >= 0) return;
  if (!idleAudio || !surahByN(n)) return;
  const r = reciter().id;
  try {
    const src = await srcFor(n);
    prefetch = { n, src, reciter: r };
    if (!handoffArmed && idleAudio && idleAudio.src !== src) idleAudio.src = src;
  } catch {}
}

/* بنبدأ السورة الجاية والعنصر الحالي لسه شغّال، وبعدين نوقف القديم */
function handoff() {
  if (!currentSurah || !audio || !idleAudio) return;
  if (switching) return;                 // تسليم جاري بالفعل — ما نقدّمش سورتين ورا بعض
  const n = nextN(currentSurah.n);
  const s = surahByN(n);
  if (!s) return;

  switching = true;
  const old = audio;
  const next = idleAudio;
  const r = reciter().id;
  const ready = (prefetch.n === n && prefetch.reciter === r) ? prefetch.src : null;

  const oldSurah = currentSurah;
  currentSurah = s;
  updateMetadata();                       // الميتاداتا قبل ما الصوت الجديد يبدأ
  $('#player').hidden = false;
  document.body.classList.add('has-player');
  $('#player-surah').textContent = `${s.n}. سورة ${s.name}`;
  $('#player-reciter').textContent = reciter().name;

  next.loop = false;
  if (!next.src || (ready && next.src !== ready)) next.src = ready || surahUrl(n);
  const prevSurah = oldSurah;
  const p = next.play();
  if (p && p.catch) p.catch(() => {
    switching = false;
    paintPlaying(false);
    currentSurah = prevSurah;            // ما نسيبش اسم السورة الجديدة لو صوتها ما اشتغلش
    updateMetadata();
  });

  // بنبدّل الأدوار أول ما الجديد يبقى شغّال فعلاً، مش بعد وقت ثابت
  const finish = () => {
    if (audio !== old) return;
    audio = next;
    idleAudio = old;
    try { old.pause(); old.removeAttribute('src'); old.load(); } catch {}
    soloPlay(audio);
    paintPlaying(true);
    paintDownloadState();
    handoffArmed = false;
    if (!isSaved(n)) startSave(n).then(j => swapToSaved(j), () => {});
    prefetchNext(nextN(n));
    setTimeout(() => { updateMetadata(); setPlaybackState('playing'); syncPositionState(); }, 300);
  };
  next.addEventListener('playing', finish, { once: true });
  setTimeout(() => { if (audio === old && !next.paused) finish(); }, 1500);
}

/* التسليم بيحصل جوّه السكوت اللي في آخر الملف بس — عشان ما نقصّش آخر كلمة
   ولا صوتين يتداخلوا. لو مفيش سكوت كافي، منقدّمش ومنسلّم عند النهاية بالظبط. */
function leadFor(n) {
  const list = silence[reciter().id];
  const t = list && list[n - 1];
  if (!t || t < MIN_SILENCE) return 0;
  return Math.min(MAX_LEAD, t - 0.1);
}

function checkHandoff() {
  if (rareIndex >= 0) return;
  if (switching || handoffArmed || repeatOne || !currentSurah || !audio) return;
  const lead = leadFor(currentSurah.n);
  if (lead <= 0) return;                 // مفيش سكوت: منسلّمش بدري
  const d = audio.duration;
  if (!isFinite(d) || d <= 0) return;
  if (audio.currentTime < d - lead) return;
  handoffArmed = true;
  handoff();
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

function onEnded() {
  if (repeatOne) { audio.currentTime = 0; audio.play(); return; }
  if (rareIndex >= 0) {
    if (rareIndex + 1 < rare.length) playRare(rareIndex + 1);
    else { paintPlaying(false); setPlaybackState('paused'); }
    return;
  }
  handoffArmed = true;    // منع أي محاولة تانية من timeupdate
  handoff();              // احتياطي لو التسليم قبل النهاية فاته
}

export async function playSurah(n, keepPlaying = false) {
  const s = surahByN(n);
  if (!s) return;
  ensureAudio();

  rareIndex = -1;
  renderRare();
  const sameSurah = currentSurah && currentSurah.n === s.n;
  if (!sameSurah) {
    pendingSeek = (resume && resume.surah === s.n && resume.time > 5) ? resume.time : 0;
    currentSurah = s;
  }
  switching = true;
  handoffArmed = false;

  soloPlay(audio);
  $('#player').hidden = false;
  document.body.classList.add('has-player');
  $('#player-surah').textContent = `${s.n}. سورة ${s.name}`;
  $('#player-reciter').textContent = reciter().name;
  $('#player-toggle').disabled = true;
  updateMetadata();                        // الميتاداتا قبل المصدر
  try {
    cancelSave();
    $('#player-reciter').textContent = reciter().name;
    let src = await srcFor(n);
    if (/^https?:/.test(src)) {
      // مش محفوظة: نبدأ تحميل السورة كاملة، والصغيرة بنستناها عشان تشتغل من المحفوظ
      let job = null;
      try { job = await startSave(n); } catch (e) { job = null; }
      if (job && job.total && job.total <= SMALL) {
        job.mode = 'wait';
        audio.pause();
        paintSaveProgress(job, 'wait');
        await job.done;
        src = await srcFor(n);
      } else if (job) {
        job.mode = 'bg';
        swapToSaved(job);
      }
    }
    if (currentSurah.n !== n) return;     // اتغيّرت السورة وإحنا بنحمّل
    audio.src = src;
    audio.loop = repeatOne;
    await audio.play();
    paintPlaying(true);
  } catch (err) {
    if (!currentSurah || currentSurah.n !== n) return;   // سورة تانية اتشغّلت: دي مش غلطة
    switching = false;
    paintPlaying(false);
    if ($('#player-reciter')) $('#player-reciter').textContent = reciter().name;
    toast('محتاج نت عشان تحمّل السورة دي أول مرة');
  } finally {
    $('#player-toggle').disabled = false;
  }
  paintDownloadState();
  paintProgress();
  updateMetadata();
  syncPositionState();
  setPlaybackState('playing');
  prefetchNext(nextN(n));
  markActiveRow();
}

function markActiveRow() {
  document.querySelectorAll('#surah-list button').forEach(b => b.classList.remove('is-on'));
}

function togglePlay() {
  if (!audio || (!currentSurah && rareIndex < 0)) return;
  if (audio.paused) { soloPlay(audio); audio.play(); paintPlaying(true); }
  else { audio.pause(); paintPlaying(false); }
}

function paintPlaying(playing) {
  $('#player-icon').innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
  $('#player-toggle').setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل');
}

function step(dir) {
  if (rareIndex >= 0) {
    const j = rareIndex + dir;
    if (j >= 0 && j < rare.length) playRare(j);
    return;
  }
  if (!currentSurah) return;
  let n = currentSurah.n + dir;
  if (n > 114) n = 1;
  if (n < 1) n = 114;
  playSurah(n);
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

/* تقديم/تأخير ١٥ ثانية */
function skipBy(sec) {
  if (!audio || !isFinite(audio.duration) || audio.duration <= 0) return;
  const t = Math.max(0, Math.min(audio.duration - 1, audio.currentTime + sec));
  try { audio.currentTime = t; } catch {}
  paintProgress();
  saveResume();
  toast(sec > 0 ? 'قدّم ١٥ ثانية' : 'رجّع ١٥ ثانية', 1100);
}

/* الشريط: دوس أو اسحب للتنقل */
function startSeek(e) {
  if (!e.isPrimary || e.button !== 0 || !audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
  const track = e.currentTarget, target = audio, id = e.pointerId;
  const seekAt = ev => {
    if (ev.pointerId !== id || audio !== target) return;
    const r = track.getBoundingClientRect();
    if (!r.width) return;
    const ratio = Math.max(0, Math.min(1, (r.right - ev.clientX) / r.width));
    try { target.currentTime = target.duration * ratio; } catch { return; }
    paintProgress();
  };
  const finish = ev => {
    if (ev.pointerId !== id) return;
    track.removeEventListener('pointermove', seekAt);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) track.removeEventListener(type, finish);
    if (audio === target) saveResume();
  };
  track.setPointerCapture(id);
  track.addEventListener('pointermove', seekAt);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(type, finish);
  seekAt(e);
}

function paintDownloadState() {
  const btn = $('#player-download');
  btn.classList.toggle('stream-only', Boolean(rare[rareIndex]?.streamOnly));
  const has = currentSurah && rareIndex < 0 && isSaved(currentSurah.n);
  btn.classList.toggle('is-ok', !!has);
  btn.setAttribute('aria-label', has ? 'السورة محفوظة على الموبايل' : 'حفظ السورة على الموبايل');
}

async function downloadCurrent() {
  if (!currentSurah || rareIndex >= 0) return;
  const n = currentSurah.n;
  if (isSaved(n)) { toast('السورة دي محفوظة على الموبايل'); return; }
  if (saving && saving.n === n) { toast('السورة بتتحفظ دلوقتي'); return; }
  try {
    const job = await startSave(n);
    job.mode = 'bg';
    toast('بنحفظ سورة ' + currentSurah.name + '…');
    swapToSaved(job);
  } catch { toast('التحميل فشل. اتأكد من النت وجرّب تاني'); }
}

/* ---------- المحفوظات: إيه اللي على الموبايل وحجمه ومسحه ---------- */
function savedItems() {
  return Object.entries(savedIdx).map(([url, bytes]) => {
    const r = reciters.find(x => url.startsWith(x.server));
    const n = parseInt(url.split('/').pop(), 10);
    const s = surahByN(n);
    return { url, bytes, name: (s ? 'سورة ' + s.name : url) + (r ? ' — ' + r.short : '') };
  }).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

function renderSavedList() {
  const sum = $('#saved-summary'), box = $('#saved-list'), clear = $('#saved-clear');
  if (!sum || !box) return;
  const items = savedItems();
  const total = items.reduce((a, b) => a + b.bytes, 0);
  sum.textContent = items.length ? `${items.length} سورة محفوظة — حوالي ${mb(total)} ميجا` : 'مفيش سور محفوظة على الموبايل.';
  clear.hidden = !items.length;
  box.innerHTML = '';
  items.forEach(it => {
    const row = document.createElement('div');
    row.className = 'off-row';
    row.innerHTML = '<span class="off-name"></span><button class="ghost-btn" type="button">مسح</button>';
    row.firstChild.textContent = `${it.name} · ${mb(it.bytes)} م`;
    row.lastChild.addEventListener('click', () => removeSaved([it.url]));
    box.appendChild(row);
  });
}

async function removeSaved(urls) {
  try {
    const cache = await caches.open(CACHE);
    for (const u of urls) { await cache.delete(u); delete savedIdx[u]; }
    persistSaved();
  } catch {}
  renderSavedList(); renderSurahs($('#surah-search').value); paintDownloadState();
  toast('اتمسح من الموبايل');
}

function initSavedUI() {
  const clear = $('#saved-clear');
  if (!clear) return;
  let armed = 0;
  clear.addEventListener('click', () => {
    if (!armed || Date.now() - armed > 4000) { armed = Date.now(); clear.textContent = 'دوس تاني للتأكيد'; setTimeout(() => { clear.textContent = 'امسح كل السور المحفوظة'; armed = 0; }, 4000); return; }
    armed = 0; clear.textContent = 'امسح كل السور المحفوظة';
    removeSaved(Object.keys(savedIdx));
  });
  renderSavedList();
}

function closePlayer() {
  cancelSave();
  rareIndex = -1;
  renderRare();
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
