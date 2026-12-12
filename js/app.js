/* أذان — التطبيق: المواقيت، الأذان، الإشعارات، التنقل */
import { computeTimes, applyOffsets, METHODS, PRAYERS, todayParts, nextPrayer, previousPrayer, formatTime, formatCountdown, hijriString, gregorianString, tzInfo } from './prayer.js';
import { settings, set, VOICES, OFFSET_KEYS, OFFSET_LIMIT, toast, $, $$, soloPlay } from './store.js';
import { initQuran, openSheet, closeSheet } from './quran.js';
import { initAdhkar } from './adhkar.js';

/* ---------------- المواقيت ---------------- */
let cache = { key: '', times: null, tomorrow: null };

function offsetsKey() {
  return OFFSET_KEYS.map(k => Number((settings.offsets || {})[k] || 0)).join(',');
}

function timesKey() {
  const d = new Date();
  // فرق التوقيت داخل المفتاح: أول ما التوقيت الصيفي يتغيّر، المواقيت تتحسب من جديد
  return [d.getFullYear(), d.getMonth(), d.getDate(), settings.lat.toFixed(3), settings.lng.toFixed(3),
          settings.method, settings.madhab, offsetsKey(), d.getTimezoneOffset()].join('|');
}

function getTimes() {
  const k = timesKey();
  if (cache.key !== k) {
    const now = new Date();
    const p = todayParts(now);
    const t = new Date(now.getTime() + 86400000);
    const p2 = todayParts(t);
    cache = {
      key: k,
      times: applyOffsets(computeTimes(p, settings.lat, settings.lng, settings), settings.offsets),
      tomorrow: applyOffsets(computeTimes(p2, settings.lat, settings.lng, settings), settings.offsets),
    };
  }
  return cache;
}

const ICON = {
  dawn: '<path d="M4 17h16M7.5 17a4.5 4.5 0 0 1 9 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M12 5v2.5M6 8.5 7.5 10M18 8.5 16.5 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  sun: '<circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 3.5v2M12 18.5v2M4.5 12h-2M21.5 12h-2M6.2 6.2 7.6 7.6M16.4 16.4l1.4 1.4M17.8 6.2 16.4 7.6M7.6 16.4 6.2 17.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  noon: '<circle cx="12" cy="12" r="4.4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
  asr: '<circle cx="12" cy="10" r="3.6" fill="currentColor"/><path d="M4 18h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  dusk: '<path d="M4 16.5h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M8 16.5a4 4 0 0 1 8 0" fill="currentColor"/><path d="M12 5v3M6.5 9 8 10.5M17.5 9 16 10.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  night: '<path d="M15.5 3.5a7.5 7.5 0 1 0 5 12.6 6.2 6.2 0 0 1-5-12.6Z" fill="currentColor"/>',
};

/* ---------- القبلة ---------- */
const KAABA = { lat: 21.4225, lng: 39.8262 };
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

function qiblaBearing(lat, lng) {
  const p1 = lat * D2R, p2 = KAABA.lat * D2R, dl = (KAABA.lng - lng) * D2R;
  const y = Math.sin(dl);
  const x = Math.cos(p1) * Math.tan(p2) - Math.sin(p1) * Math.cos(dl);
  return (Math.atan2(y, x) * R2D + 360) % 360;
}

let qiblaDeg = qiblaBearing(settings.lat, settings.lng);
let heading = null;

function updateQibla() {
  qiblaDeg = qiblaBearing(settings.lat, settings.lng);
  const arrow = $('#qibla-arrow');
  if (arrow) arrow.style.transform = `translate(-50%,-100%) rotate(${qiblaDeg}deg)`;
  const deg = $('#qibla-deg');
  if (deg) deg.textContent = Math.round(qiblaDeg) + '°';
  paintQiblaStatus();
}

function paintQiblaStatus() {
  const el = $('#qibla-status');
  if (!el) return;
  if (heading == null) {
    el.textContent = `القبلة على ${Math.round(qiblaDeg)}° من الشمال — البوصلة بتشتغل على التليفون`;
    el.classList.remove('is-aligned');
    return;
  }
  const diff = Math.abs(((qiblaDeg - heading + 540) % 360) - 180);
  const aligned = diff < 6;
  el.textContent = aligned ? 'أنت في اتجاه القبلة ✓'
    : diff < 25 ? `قرّب… فاضل ${Math.round(diff)}°`
    : `لف التليفون ناحية السهم (${Math.round(diff)}°)`;
  el.classList.toggle('is-aligned', aligned);
}

function initCompass() {
  updateQibla();
  const rose = $('#compass-rose');
  const onOrient = e => {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;
    if (h == null) return;
    heading = ((h % 360) + 360) % 360;
    if (rose) rose.style.transform = `rotate(${-heading}deg)`;
    paintQiblaStatus();
  };
  window.addEventListener('deviceorientationabsolute', onOrient, true);
  window.addEventListener('deviceorientation', onOrient, true);
  // لو الجهاز مابيبعتش قراءة بوصلة، منفضلش نقول إنها شغالة
  setTimeout(() => {
    if (heading == null) {
      const el = $('#qibla-status');
      if (el) el.textContent = `مفيش بوصلة على الجهاز — القبلة على ${Math.round(qiblaDeg)}° من الشمال`;
    }
  }, 2500);
}

/* ---------- سحب: الرئيسية ← الأسبوع ← الشهر ---------- */
function goPane(idx, behavior = 'smooth') {
  const p = $('#panes');
  if (!p) return;
  const el = p.querySelector('[data-pane="' + idx + '"]');
  if (!el) return;
  el.scrollIntoView({ inline: 'start', block: 'nearest', behavior });
}
function initPanes() {
  const panes = $('#panes');
  if (!panes) return;
  const dots = $$('#pane-dots span');
  const sync = () => {
    const idx = Math.round(Math.abs(panes.scrollLeft) / Math.max(1, panes.clientWidth));
    dots.forEach((d, i) => d.classList.toggle('is-on', i === idx));
  };
  const first = panes.querySelector('[data-pane="0"]');
  if (first) first.scrollIntoView({ inline: 'start', block: 'nearest' });
  panes.addEventListener('scroll', sync, { passive: true });
  sync();
  const cal = $('#open-month');
  if (cal) cal.addEventListener('click', () => goPane(2, 'smooth'));
}

const HM = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: false });
function hm(d) { return d ? HM.format(d).replace(/\s/g, '') : '—'; }

const TCOLS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const THEAD = ['اليوم', 'الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];

/* جدول مواقيت لأي مجموعة أيام — نفس الجدول بيستخدم للأسبوع والشهر */
function tableHTML(days) {
  const now = new Date();
  const wd = new Intl.DateTimeFormat('ar-EG', { weekday: 'short' });
  let html = '<thead><tr>' + THEAD.map(h => `<th>${h}</th>`).join('') + '</tr></thead><tbody>';
  days.forEach(day => {
    const t = applyOffsets(computeTimes({ y: day.getFullYear(), m: day.getMonth() + 1, d: day.getDate() },
      settings.lat, settings.lng, settings), settings.offsets);
    const isToday = day.toDateString() === now.toDateString();
    const hij = hijriString(day).split(' ')[0];
    html += `<tr class="${isToday ? 'is-today' : ''}"><td class="day">${wd.format(day)} ${day.getDate()}<small>${hij}</small></td>` +
      TCOLS.map(k => `<td>${hm(t[k])}</td>`).join('') + '</tr>';
  });
  return html + '</tbody>';
}

function renderWeek() {
  const t = $('#week-table');
  if (!t) return;
  const days = [];
  const base = new Date();
  for (let i = 0; i < 7; i++) days.push(new Date(base.getFullYear(), base.getMonth(), base.getDate() + i));
  t.innerHTML = tableHTML(days);
}

function renderMonth() {
  const t = $('#month-table');
  if (!t) return;
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  const total = new Date(y, m + 1, 0).getDate();
  const title = $('#month-title');
  if (title) {
    const name = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' }).format(now);
    title.textContent = 'مواقيت ' + name;
  }
  const days = [];
  for (let d = 1; d <= total; d++) days.push(new Date(y, m, d));
  t.innerHTML = tableHTML(days);
}

function renderTables() { renderWeek(); renderMonth(); }

/* ---------- شاشة الصلاة ---------- */
function renderPrayer() {
  const { times, tomorrow } = getTimes();
  const now = new Date();

  // التاريخ: الهجري كبير في المحراب، والميلادي والتوقيت تحته
  const dayName = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(now);
  const dateEl = $('#date-line');
  if (dateEl) dateEl.textContent = `${dayName} · ${hijriString(now)}`;
  const tz = tzInfo(now);
  const tzEl = $('#tz-line');
  if (tzEl) tzEl.textContent = `${gregorianString(now)} · ${tz.text}`;

  // الصلاة القادمة
  const nx = nextPrayer(times, tomorrow, now);
  $('#next-name').textContent = nx.prayer.name;
  $('#next-time').textContent = formatTime(nx.at);
  $('#next-in').textContent = nx.today ? 'النهاردة' : 'بكرة';
  $('#hero-live').textContent = settings.adhanOn ? 'الأذان شغال' : 'الأذان مقفول';

  updateQibla();

  $('#place-label').textContent = settings.place;
  const mName = (METHODS[settings.method] || METHODS.egypt).short || (METHODS[settings.method] || METHODS.egypt).name;
  $('#method-line').textContent = 'طريقة الحساب: ' + mName + ' · ' + (Number(settings.madhab) === 2 ? 'الحنفي' : 'الشافعي');
  $('#method-select').value = settings.method;
  $('#voice-select').value = settings.voice;
  $$('#madhab-seg button').forEach(b => b.classList.toggle('is-on', Number(b.dataset.madhab) === Number(settings.madhab)));
  $('#toggle-adhan').setAttribute('aria-checked', String(!!settings.adhanOn));
  $('#toggle-notify').setAttribute('aria-checked', String(!!settings.notify));
  paintAdhanHint();
  tick();
}


let shownNext = '';

function tick() {
  const { times, tomorrow } = getTimes();
  const now = new Date();
  if (timesKey() !== cache.key) { renderPrayer(); return; }

  const nx = nextPrayer(times, tomorrow, now);
  const key = nx.prayer.key + '@' + nx.at.toISOString();
  if (shownNext && shownNext !== key) { shownNext = key; renderPrayer(); return; }
  shownNext = key;
  const ms = nx.at - now;
  const cd = $('#countdown');
  if (cd) cd.textContent = formatCountdown(ms);

  const prev = previousPrayer(times, now);
  let from;
  if (prev) from = times[prev.key].getTime();
  else {
    // قبل الفجر: آخر صلاة كانت العشاء امبارح
    const y = new Date(now.getTime() - 86400000);
    const yesterday = applyOffsets(computeTimes(todayParts(y), settings.lat, settings.lng, settings), settings.offsets);
    from = yesterday.isha.getTime();
  }
  const span = nx.at.getTime() - from;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((now.getTime() - from) / span) * 100)) : 0;
  const bar = $('#hero-progress');
  if (bar) bar.style.width = pct + '%';

  checkAdhan(times, now);
  syncNative(times, tomorrow);
}

/* ---------------- الأذان ---------------- */
let adhanAudio = null;
let fired = new Set(JSON.parse(localStorage.getItem('athan.fired') || '[]'));

function markFired(id) {
  fired.add(id);
  const list = [...fired].slice(-40);          // مش بنكبّر التخزين
  fired = new Set(list);
  try { localStorage.setItem('athan.fired', JSON.stringify(list)); } catch {}
}

/* لو التطبيق رجع يشتغل بعد وقت الصلاة (أندرويد بيوقّف الصفحة وهي مقفولة)،
   بندوّر على الصلاة اللي فاتت في آخر ٢٠ دقيقة ونشغّل الأذان بدل ما يضيع */
const CATCHUP_MS = 20 * 60000;

function voice() { return VOICES.find(v => v.id === settings.voice) || VOICES[0]; }

/* لو التطبيق شغّال جوّه تطبيق أندرويد (APK)، بنبعت له مواقيت اليوم وبكره
   عشان يظبّط منبهات النظام اللي بترن والتليفون مقفول */
let lastNativeSync = 0;
let lastNativeTz = null;

/* أي تعديل في المواقيت لازم يوصل لمنبهات أندرويد على طول، مش بعد نص ساعة */
function forceNativeSync() {
  lastNativeSync = 0;
  lastNativeTz = null;
  const { times, tomorrow } = getTimes();
  syncNative(times, tomorrow);
}
function paintAdhanHint() {
  const txt = inNativeApp()
    ? 'يرن لوحده في ميعاد كل صلاة، حتى والتليفون مقفول. اختار صوت الأذان اللي تحبه من تحت.'
    : 'بيرن لوحده في ميعاد كل صلاة — والتطبيق مفتوح. سيب التطبيق مفتوح وقت الصلاة (ولو فتحته خلال ٢٠ دقيقة بعد الأذان هيرن).';
  document.querySelectorAll('.adhan-hint').forEach(el => { el.textContent = txt; });
}

function syncNative(times, tomorrow) {
  try {
    if (!window.AthanNative || typeof window.AthanNative.schedule !== 'function') return;
    const tzNow = new Date().getTimezoneOffset();
    if (tzNow === lastNativeTz && Date.now() - lastNativeSync < 30 * 60000) return;
    const out = [];
    for (const p of PRAYERS) {
      if (p.notPrayer) continue;
      if (times && times[p.key]) out.push({ name: p.name, at: times[p.key].getTime() });
      if (tomorrow && tomorrow[p.key]) out.push({ name: p.name, at: tomorrow[p.key].getTime() });
    }
    if (out.length) {
      try { if (window.AthanNative.setVoice) window.AthanNative.setVoice(settings.voice); } catch {}
      window.AthanNative.schedule(JSON.stringify(out));
      lastNativeSync = Date.now();
      lastNativeTz = tzNow;
    }
  } catch {}
}

function checkAdhan(times, now) {
  if (!settings.adhanOn) return;
  for (const p of PRAYERS) {
    if (p.notPrayer) continue;
    const at = times[p.key];
    if (!at) continue;
    const diff = now.getTime() - at.getTime();
    const id = p.key + '@' + at.toISOString().slice(0, 10);
    if (diff >= 0 && diff < CATCHUP_MS && !fired.has(id)) {
      markFired(id);
      playAdhan(p);
    }
  }
}

function playAdhan(prayer) {
  if (!adhanAudio) {
    adhanAudio = new Audio();
    adhanAudio.preload = 'auto';
  }
  soloPlay(adhanAudio);
  adhanAudio.src = voice().file;
  adhanAudio.muted = false;
  const started = adhanAudio.play();
  if (started && started.catch) started.catch(() => showAdhanBanner(prayer));
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
  notify('حان وقت ' + prayer.name, formatTime(getTimes().times[prayer.key]) + ' — الله أكبر');
  toast('الله أكبر — حان وقت ' + prayer.name, 4000);
}

async function notify(title, body) {
  if (!settings.notify) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification(title, {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      dir: 'rtl',
      lang: 'ar',
      tag: 'athan-prayer',
      renotify: true,
    });
  } catch {}
}

/* فكّ تشغيل الصوت من أول لمسة — كروم بيمنع التشغيل التلقائي قبل أي تفاعل */
function unlockAudio() {
  try {
    if (!adhanAudio) adhanAudio = new Audio();
    adhanAudio.muted = true;
    adhanAudio.src = voice().file;
    const p = adhanAudio.play();
    if (p && p.then) p.then(() => { adhanAudio.pause(); adhanAudio.currentTime = 0; adhanAudio.muted = false; })
      .catch(() => { adhanAudio.muted = false; });
    else adhanAudio.muted = false;
  } catch { }
}

function showAdhanBanner(prayer) {
  const banner = $('#adhan-banner');
  if (!banner) return;
  $('#adhan-banner-title').textContent = 'حان وقت ' + prayer.name;
  banner.hidden = false;
  const play = $('#adhan-banner-play');
  play.onclick = () => {
    if (!adhanAudio) adhanAudio = new Audio();
    adhanAudio.muted = false;
    adhanAudio.src = voice().file;
    adhanAudio.play().catch(() => toast('محتاج نت عشان تحمّل صوت الأذان'));
    banner.hidden = true;
  };
  $('#adhan-banner-close').onclick = () => { banner.hidden = true; };
}


/* ---------------- الإعدادات ---------------- */
function fillSettings() {
  const mSel = $('#method-select');
  mSel.innerHTML = '';
  Object.entries(METHODS).forEach(([k, m]) => {
    const o = document.createElement('option');
    o.value = k; o.textContent = m.name;
    mSel.appendChild(o);
  });
  const vSel = $('#voice-select');
  vSel.innerHTML = '';
  VOICES.forEach(v => {
    const o = document.createElement('option');
    o.value = v.id; o.textContent = v.name;
    vSel.appendChild(o);
  });
  fillOffsets();
}

/* ---------- تعديل مواقيت كل صلاة ---------- */
const OFF_LABEL = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };

function fillOffsets() {
  const box = $('#offsets-list');
  if (!box) return;
  box.innerHTML = '';
  OFFSET_KEYS.forEach(key => {
    const v = Number((settings.offsets || {})[key] || 0);
    const row = document.createElement('div');
    row.className = 'off-row';
    row.innerHTML = `
      <span class="off-name">${OFF_LABEL[key]}</span>
      <div class="off-ctrl">
        <button class="off-btn" data-off="${key}" data-delta="-1" aria-label="قدّم ${OFF_LABEL[key]} دقيقة">−</button>
        <span class="off-val" id="off-${key}">${v > 0 ? '+' : ''}${v}</span>
        <button class="off-btn" data-off="${key}" data-delta="1" aria-label="أخّر ${OFF_LABEL[key]} دقيقة">+</button>
      </div>`;
    box.appendChild(row);
  });
}

function paintOffset(key) {
  const v = Number((settings.offsets || {})[key] || 0);
  const el = document.getElementById('off-' + key);
  if (el) el.textContent = (v > 0 ? '+' : '') + v;
}

function changeOffset(key, delta) {
  const cur = { ...(settings.offsets || {}) };
  const v = Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, Number(cur[key] || 0) + delta));
  if (v === Number(cur[key] || 0)) return;
  cur[key] = v;
  set('offsets', cur);
  paintOffset(key);
  renderPrayer();
  forceNativeSync();
  const name = OFF_LABEL[key];
  if (v === 0) toast(`مواقيت ${name} رجعت زي الحساب`);
  else toast(`${name}: ${v > 0 ? 'متأخرة' : 'مقدّمة'} ${Math.abs(v)} دقيقة`);
}

function resetOffsets() {
  const cur = {};
  OFFSET_KEYS.forEach(k => { cur[k] = 0; });
  set('offsets', cur);
  OFFSET_KEYS.forEach(paintOffset);
  renderPrayer();
  forceNativeSync();
  toast('كل المواقيت رجعت زي الحساب');
}

function wireSettings() {
  $('#open-settings').addEventListener('click', () => openSheet('sheet-settings'));
  $('#method-line').addEventListener('click', () => openSheet('sheet-settings'));
  $$('[data-close]').forEach(b => b.addEventListener('click', () => {
    closeSheet('sheet-settings'); closeSheet('sheet-reciters');
  }));
  const speak = $('#speak-next');
  if (speak) speak.addEventListener('click', () => { $('#test-adhan').click(); });
  $('#method-select').addEventListener('change', e => { set('method', e.target.value); renderPrayer(); toast('تم تغيير طريقة الحساب'); });
  $('#voice-select').addEventListener('change', e => {
    set('voice', e.target.value);
    try { if (window.AthanNative && window.AthanNative.setVoice) window.AthanNative.setVoice(e.target.value); } catch {}
    toast('صوت الأذان: ' + voice().name);
  });
  $$('#madhab-seg button').forEach(b => b.addEventListener('click', () => { set('madhab', Number(b.dataset.madhab)); renderPrayer(); }));
  const offBox = $('#offsets-list');
  if (offBox) offBox.addEventListener('click', e => {
    const b = e.target.closest('button[data-off]');
    if (!b) return;
    changeOffset(b.dataset.off, Number(b.dataset.delta));
  });
  const offReset = $('#offsets-reset');
  if (offReset) offReset.addEventListener('click', resetOffsets);
  $('#toggle-adhan').addEventListener('click', () => {
    set('adhanOn', !settings.adhanOn);
    $('#toggle-adhan').setAttribute('aria-checked', String(!!settings.adhanOn));
    if (settings.adhanOn && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    toast(settings.adhanOn ? 'الأذان شغال' : 'الأذان مقفول');
  });
  $('#toggle-notify').addEventListener('click', async () => {
    const next = !settings.notify;
    if (next && 'Notification' in window && Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('الصلاحية مرفوضة من إعدادات المتصفح'); return; }
    }
    set('notify', next);
    $('#toggle-notify').setAttribute('aria-checked', String(!!next));
  });
  $('#test-adhan').addEventListener('click', () => {
    if (!adhanAudio) adhanAudio = new Audio();
    soloPlay(adhanAudio);
    adhanAudio.src = voice().file;
    adhanAudio.play().catch(() => toast('محتاج نت أول مرة عشان تحمّل الأذان'));
    notify('تجربة الأذان', 'كده هيشتغل مع كل صلاة إن شاء الله');
  });
  $('#use-location').addEventListener('click', useMyLocation);
}

function useMyLocation() {
  if (!navigator.geolocation) { toast('الجهاز مش بيدعم تحديد الموقع'); return; }
  toast('بندوّر على موقعك…');
  navigator.geolocation.getCurrentPosition(
    pos => {
      set('lat', pos.coords.latitude);
      set('lng', pos.coords.longitude);
      set('place', 'موقعك الحالي');
      renderPrayer();
      toast('تم — المواقيت اتحسبت على موقعك');
    },
    () => toast('مقدرناش نحدد موقعك. اتأكد إن الموقع مسموح للمتصفح'),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
  );
}

/* ---------------- التنقل ---------------- */
function go(name) {
  $$('.screen').forEach(s => s.classList.toggle('is-active', s.dataset.screen === name));
  $$('.tab').forEach(t => t.classList.toggle('is-active', t.dataset.go === name));
  window.scrollTo({ top: 0 });
}

function wireNav() {
  $$('.tab').forEach(t => t.addEventListener('click', () => go(t.dataset.go)));
}

/* ---------- زرار الرجوع في أندرويد ---------- */
function activeScreen() {
  const s = document.querySelector('.screen.is-active');
  return s ? s.dataset.screen : 'prayer';
}

/* بترجع true لو التطبيق اتعامل مع الرجوع (قفل شيت أو رجوع لصفحة قبلها)،
   وfalse معناها إحنا على الصفحة الرئيسية فالتطبيق يقفل */
function backStep() {
  const sheets = Array.from(document.querySelectorAll('.sheet')).filter(s => !s.hidden);
  if (sheets.length) { sheets[sheets.length - 1].hidden = true; return true; }
  const cur = activeScreen();
  if (cur === 'adhkar-detail') { go('adhkar'); return true; }
  if (cur !== 'prayer') { go('prayer'); return true; }
  return false;
}
window.__athanBack = backStep;

/* ---------------- تثبيت التطبيق ---------------- */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  showInstallCard();
});

function inNativeApp() {
  return !!(window.AthanNative && typeof window.AthanNative.schedule === 'function');
}

function showInstallCard() {
  if (inNativeApp()) return;                  // جوّه تطبيق أندرويد مفيش داعي نثبت حاجة
  if (document.getElementById('install-card')) return;
  if (window.matchMedia('(display-mode: standalone)').matches) return;
  const card = document.createElement('div');
  card.id = 'install-card';
  card.className = 'note-card';
  card.style.borderStyle = 'solid';
  card.innerHTML = '<strong>ثبّت التطبيق</strong><p>خليه على الشاشة الرئيسية زي أي تطبيق، ويفتح من غير نت.</p>';
  const btn = document.createElement('button');
  btn.className = 'primary-btn';
  btn.style.marginTop = '10px';
  btn.textContent = 'ثبّت على الشاشة';
  btn.addEventListener('click', async () => {
    if (!deferredPrompt) { toast('من قائمة Chrome: ⋮ ثم «إضافة إلى الشاشة الرئيسية»'); return; }
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    card.remove();
  });
  card.appendChild(btn);
  const note = document.querySelector('.note-card');
  if (note) note.parentNode.insertBefore(card, note);
}

/* ---------------- تشغيل ---------------- */
async function boot() {
  fillSettings();
  wireSettings();
  wireNav();
  renderPrayer();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { renderPrayer(); tick(); }
  });

  document.addEventListener('pointerdown', unlockAudio, { once: true });

  try { renderTables(); } catch (e) { console.warn('tables', e); }
  try { initCompass(); } catch (e) { console.warn('compass', e); }
  initPanes();
  if (location.hash === '#month' || location.hash === '#week') {
    const idx = location.hash === '#week' ? 1 : 2;
    setTimeout(() => goPane(idx, 'auto'), 350);
  } else if (location.hash === '#settings') { openSheet('sheet-settings'); }

  try { await initQuran(); } catch (e) { console.warn('quran', e); }
  try { await initAdhkar(); } catch (e) { console.warn('adhkar', e); }

  if ('serviceWorker' in navigator) {
    try { await navigator.serviceWorker.register('./sw.js'); } catch {}
  }
  if (window.matchMedia('(display-mode: standalone)').matches) return;
  setTimeout(showInstallCard, 1500);
}

document.addEventListener('setting', e => {
  if (['method', 'madhab', 'lat', 'lng', 'offsets'].includes(e.detail.key)) {
    renderPrayer();
    forceNativeSync();
    try { renderTables(); } catch {}
  }
});

boot();
