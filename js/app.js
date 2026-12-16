/* أذان — التطبيق: المواقيت، الأذان، الإشعارات، التنقل */
import { computeTimes, applyOffsets, METHODS, PRAYERS, todayParts, nextPrayer, previousPrayer, formatTime, formatCountdown, setHour12, hijriParts, hijriString, gregorianString, tzInfo, setZoneShift, zoneShift, zoneShiftFor, shiftedNow, targetOffsetMin, deviceOffsetMin, stdOffsetMin } from './prayer.js';
import { settings, set, VOICES, OFFSET_KEYS, OFFSET_LIMIT, toast, $, $$, soloPlay, applyVolume, volumeLevel } from './store.js';
import { initQuran, openSheet, closeSheet } from './quran.js';
import { initAdhkar } from './adhkar.js';
import { COUNTRIES, findCountry, cityZone } from './places.js';

/* ---------------- المواقيت ---------------- */
// نضبط ساعة العرض قبل أول رسم: تلقائي / شتوي / فرق يدوي
setZoneShift(zoneShiftFor(settings));

let cache = { key: '', times: null, tomorrow: null };

function offsetsKey() {
  return OFFSET_KEYS.map(k => Number((settings.offsets || {})[k] || 0)).join(',');
}

function timesKey() {
  const d = shiftedNow();
  // فرق التوقيت واختيار المستخدم داخل المفتاح: أول ما يتغيّروا، المواقيت تتحسب من جديد
  return [d.getFullYear(), d.getMonth(), d.getDate(), settings.lat.toFixed(3), settings.lng.toFixed(3),
          settings.method, settings.madhab, offsetsKey(), d.getTimezoneOffset(), zoneShift()].join('|');
}

function getTimes() {
  const k = timesKey();
  if (cache.key !== k) {
    const now = shiftedNow();
    const p = todayParts(now);
    const t = new Date(now.getTime() + 86400000);
    const p2 = todayParts(t);
    cache = {
      key: k,
      times: toRingInstants(applyOffsets(computeTimes(p, settings.lat, settings.lng, settings), settings.offsets)),
      tomorrow: toRingInstants(applyOffsets(computeTimes(p2, settings.lat, settings.lng, settings), settings.offsets)),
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

/* مواعيد اليوم كلها: الاسم والميعاد، والصلاة الجاية مظللة */
/* العدّاد: بيتحدّث كل ثانية، وبيتصحّح لوحده بعد أي قفل للتطبيق لأنه محسوب من الوقت الحالي */
function paintCountdown(nx, now) {
  const t = $('#cn-time');
  if (!t || !nx || !nx.at) return;
  t.textContent = formatCountdown(nx.at.getTime() - now.getTime());
  const n = $('#next-name');
  if (n && n.textContent !== nx.prayer.name) n.textContent = nx.prayer.name;
}

function paintTimesList(times, nx) {
  const ul = $('#times-list');
  if (!ul) return;
  const nxKey = nx && nx.today ? nx.prayer.key : null;
  ul.innerHTML = PRAYERS.map(p => {
    const t = times[p.key];
    if (!t) return '';
    const cls = 't-row' + (p.notPrayer ? ' is-sunrise' : '') + (p.key === nxKey ? ' is-next' : '');
    const off = (settings.offsets || {})[p.key] || 0;
    const badge = off ? '<i class="t-off">' + (off > 0 ? '+' : '−') + Math.abs(off) + '</i>' : '';
    const current = p.key === nxKey ? ' aria-current="true"' : '';
    return `<li class="${cls}"${current}><span class="t-name">${p.name}</span>`
      + `<span class="t-time">${formatTime(t)}${badge}</span></li>`;
  }).join('');
}

/* ---------- سحب: الرئيسية ← الأسبوع ← الشهر ---------- */
function goPane(idx, behavior = 'smooth') {
  const p = $('#panes');
  if (!p) return;
  if (!p.querySelector('[data-pane="' + idx + '"]')) return;
  const target = -idx * p.clientWidth;      // الصفحات RTL، فالسالب هو اللي بيقدّم
  if (behavior === 'auto') p.scrollLeft = target;
  else p.scrollTo({ left: target, behavior });
}
function initPanes() {
  const panes = $('#panes');
  if (!panes) return;
  const dots = $$('#pane-dots span');
  const sync = () => {
    const idx = Math.round(Math.abs(panes.scrollLeft) / Math.max(1, panes.clientWidth));
    dots.forEach((d, i) => d.classList.toggle('is-on', i === idx));
  };
  panes.scrollLeft = 0;
  panes.addEventListener('scroll', sync, { passive: true });
  sync();
  const cal = $('#open-month');
  if (cal) cal.addEventListener('click', () => goPane(2, 'smooth'));
}

// نفس تنسيق الوقت المستخدم في كل شاشة، بيتبع اختيار 12/24 ساعة
function hm(d) { return formatTime(d); }

const TCOLS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const THEAD = ['اليوم', 'الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];

/* جدول مواقيت لأي مجموعة أيام — نفس الجدول بيستخدم للأسبوع والشهر */
const monthGregorianFmt = new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn', { month: 'long', year: 'numeric' });

function hijriDisplayDate(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + settings.hijriOffset, 12);
}

function tableHTML(days, calendar) {
  const hijriFirst = calendar === 'hijri';
  const now = shiftedNow();
  const wd = new Intl.DateTimeFormat('ar-EG', { weekday: 'short' });
  let html = '<thead><tr>' + THEAD.map((h, i) => `<th scope="col">${!i && calendar ? (hijriFirst ? 'اليوم الهجري' : 'اليوم الميلادي') : h}</th>`).join('') + '</tr></thead><tbody>';
  days.forEach(day => {
    const t = applyOffsets(computeTimes({ y: day.getFullYear(), m: day.getMonth() + 1, d: day.getDate() },
      settings.lat, settings.lng, settings), settings.offsets);
    const isToday = day.toDateString() === now.toDateString();
    const hij = hijriParts(hijriDisplayDate(day)).day;
    const label = hijriFirst
      ? `${wd.format(day)} ${hij}<small><bdi>${day.getDate()}/${day.getMonth() + 1}</bdi></small>`
      : `${wd.format(day)} ${day.getDate()}<small>${hij}</small>`;
    html += `<tr class="${isToday ? 'is-today' : ''}"><td class="day">${label}</td>` +
      TCOLS.map(k => `<td>${hm(t[k])}</td>`).join('') + '</tr>';
  });
  return html + '</tbody>';
}

function renderWeek() {
  const t = $('#week-table');
  if (!t) return;
  const days = [];
  const base = shiftedNow();
  for (let i = 0; i < 7; i++) days.push(new Date(base.getFullYear(), base.getMonth(), base.getDate() + i));
  t.innerHTML = tableHTML(days);
}

function renderMonth() {
  const t = $('#month-table');
  if (!t) return;
  const now = shiftedNow();
  const title = $('#month-title');
  if (settings.monthCalendar === 'gregorian') {
    const y = now.getFullYear(), m = now.getMonth();
    const total = new Date(y, m + 1, 0).getDate();
    const days = Array.from({ length: total }, (_, i) => new Date(y, m, i + 1, 12));
    if (title) title.textContent = 'مواقيت ' + monthGregorianFmt.format(now);
    t.innerHTML = tableHTML(days, 'gregorian');
    return;
  }
  const { day, month, year } = hijriParts(hijriDisplayDate(now));
  const dayAt = delta => new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta, 12);
  if (title) title.textContent = `مواقيت ${month} ${year} هـ`;
  const days = [];
  for (let i = 1 - day; i < 31; i++) {
    const date = dayAt(i), h = hijriParts(hijriDisplayDate(date));
    if (h.month !== month || h.year !== year) break;
    days.push(date);
  }
  t.innerHTML = tableHTML(days, 'hijri');
}

let tableDay;
function renderTables() {
  if (!settings.placeChosen) return;
  renderWeek(); renderMonth();
  tableDay = shiftedNow().toDateString();
}

/* ---------- شاشة الصلاة ---------- */
function renderPrayer() {
  if (!settings.placeChosen) return;
  const { times, tomorrow } = getTimes();
  const now = shiftedNow();

  // التاريخ: الهجري كبير في المحراب، والميلادي والتوقيت تحته
  const dayName = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(now);
  const dateEl = $('#date-line');
  if (dateEl) dateEl.textContent = `${dayName} · ${hijriString(hijriDisplayDate(now))}`;
  const tzEl = $('#tz-line');
  if (tzEl) tzEl.textContent = gregorianString(now);

  // مواعيد اليوم كلها في الشاشة الرئيسية، والصلاة الجاية مظللة
  paintTimesList(times, nextPrayer(times, tomorrow, now));

  $('#place-label').textContent = settings.place;
  $('#method-select').value = settings.method;
  $('#voice-select').value = settings.voice;
  $$('#madhab-seg button').forEach(b => b.classList.toggle('is-on', Number(b.dataset.madhab) === Number(settings.madhab)));
  $$('#hour-seg button').forEach(b => b.classList.toggle('is-on', (b.dataset.hour12 === '1') === !!settings.hour12));
  paintScheduledAdhan();
  $('#toggle-notify').setAttribute('aria-checked', String(!!settings.notify));
  paintZone();
  const csEl = $('#country-select');
  if (csEl) csEl.value = findCountry(settings.country) ? settings.country : (inNativeApp() ? '' : 'auto');
  const cityEl = $('#city-select');
  if (cityEl) {
    const cSel = findCountry(settings.country);
    if (cSel) cityEl.value = String(Math.min(Number(settings.city || 0), cSel.cities.length - 1));
  }
  paintAdhanHint();
  tick();
}


let shownNext = '';

function tick() {
  if (!settings.placeChosen) return;
  const { times, tomorrow } = getTimes();
  const now = shiftedNow();
  if (timesKey() !== cache.key) { renderPrayer(); return; }

  if (tableDay && tableDay !== now.toDateString()) renderTables();
  const nx = nextPrayer(times, tomorrow, now);
  paintCountdown(nx, now);
  const key = nx.prayer.key + '@' + nx.at.toISOString() + ':' + nx.today;
  if (shownNext && shownNext !== key) { shownNext = key; renderPrayer(); return; }
  shownNext = key;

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

/* الأذان بيرنّ مرة واحدة في وقته بس، من منبه أندرويد.
   لو الصلاة عدّت قبل ما التطبيق يتفتح، مايرنّش تاني — بنعلّمها كإنها رنّت.
   النافذة الصغيرة دي بس عشان التيك اللي ممكن يتأخر ثانية أو اتنين والتطبيق مفتوح. */
const CATCHUP_MS = 90 * 1000;
let bootAt = 0;   // ساعة العرض وقت فتح التطبيق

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
    : 'بيرن لوحده في ميعاد كل صلاة — والتطبيق مفتوح. لو الصلاة عدّت والتطبيق كان مقفول، الأذان مايرنّش تاني: بيرن مرة واحدة في وقته.';
  document.querySelectorAll('.adhan-hint').forEach(el => { el.textContent = txt; });
}

/* بنبعت المكان وطريقة الحساب للتطبيق، عشان يحسب المواقيت لوحده بدون نت وبدون ما الصفحة تفتح */
function pushNativeConfig() {
  if (!settings.placeChosen) return;
  try {
    if (!window.AthanNative || typeof window.AthanNative.setConfig !== 'function') return;
    window.AthanNative.setConfig(JSON.stringify({
      lat: Number(settings.lat), lng: Number(settings.lng),
      method: settings.method, madhab: Number(settings.madhab) || 1,
      offsets: settings.offsets,
    }));
  } catch {}
}

/* وقت المنبه: بنقرّب لفوق لأقرب دقيقة، عشان الأذان مايسبقش الوقت أبدًا */
/* الدقيقة اللي بتتعرض هي أقرب دقيقة (زي جدول الهيئة المصرية)،
   والمنبه بيتظبط على الأذان بعد الوقت المحسوب، مش قبله أبدًا. */
function toRingInstants(times) {
  const z = zoneShift() * 60000;
  const out = {};
  for (const k of Object.keys(times)) {
    const t = times[k];
    if (!t) { out[k] = t; continue; }
    const real = t.getTime() - z;
    out[k] = new Date(Math.max(real, Math.round(real / 60000) * 60000) + z);
  }
  return out;
}

function alarmMs(d) {
  const real = d.getTime() - zoneShift() * 60000;
  // الوقت نفسه لو كان بعد بداية الدقيقة المعروضة، وإلا بداية الدقيقة المعروضة
  return Math.max(real, Math.round(real / 60000) * 60000);
}

function syncNative(times, tomorrow) {
  if (!settings.placeChosen) return;
  try {
    if (!window.AthanNative || typeof window.AthanNative.schedule !== 'function') return;
    const tzNow = new Date().getTimezoneOffset() + '|' + zoneShift();
    if (tzNow === lastNativeTz && Date.now() - lastNativeSync < 30 * 60000) return;
    const out = [];
    for (const p of PRAYERS) {
      if (p.notPrayer) continue;
      // المنبه بيتظبط على اللحظة الحقيقية، مش على ساعة العرض
      if (times && times[p.key]) out.push({ name: p.name, at: alarmMs(times[p.key]) });
      if (tomorrow && tomorrow[p.key]) out.push({ name: p.name, at: alarmMs(tomorrow[p.key]) });
    }
    if (out.length) {
      pushNativeConfig();
      try { if (window.AthanNative.setVoice) window.AthanNative.setVoice(settings.voice); } catch {}
      window.AthanNative.schedule(JSON.stringify(out));
      lastNativeSync = Date.now();
      lastNativeTz = tzNow;
    }
  } catch {}
}

function checkAdhan(times, now) {
  if (!settings.adhanOn) return;
  // في المتصفح لوحده مفيش أذان بيرنّ من الصفحة. جوه التطبيق المنبه بتاع أندرويد هو اللي بيرنّ.
  if (!window.AthanNative) return;
  for (const p of PRAYERS) {
    if (p.notPrayer) continue;
    const at = times[p.key];
    if (!at) continue;
    const diff = now.getTime() - at.getTime();
    const id = p.key + '@' + at.toISOString().slice(0, 10);
    // الصلاة اللي وقتها عدّى قبل ما التطبيق يتفتح: تتعلّم كإنها رنّت، وماتشغّلش صوت
    if (bootAt && at.getTime() < bootAt) { if (!fired.has(id)) markFired(id); continue; }
    if (diff >= 0 && diff < CATCHUP_MS && !fired.has(id)) {
      markFired(id);
      // Don't play a second copy in the WebView when Android owns this alarm.
      const realAt = alarmMs(at);
      if (window.AthanNative?.handlesScheduledAdhan?.(realAt)) continue;
      if (typeof window.AthanNative?.playScheduledFallback === 'function') {
        window.AthanNative.playScheduledFallback(p.name, realAt);
      }
    }
  }
}

let adhanPreview = null;
let customAdhanName = '';

/* سطر تحت الاسم يقول المكان، عشان الاختيار يبقى ممكن من غير ما يسمع العشرة */
function paintVoicePlace() {
  const el = $('#voice-place');
  if (!el) return;
  if (settings.voice === 'custom') { el.textContent = customAdhanName || 'ملف من موبايلك'; return; }
  const v = VOICES.find(x => x.id === settings.voice);
  el.textContent = v && v.place ? v.place : '';
}

function paintAutoPlace() {
  // التحديد التلقائي اتشال من الشاشة: الموقع يدوي دايمًا، ومفيش أي طلب لموقعك.
  if (settings.autoPlace) set('autoPlace', false);
  const ul = $('#use-location');
  if (ul) ul.hidden = true;
}

function paintCustomAdhan() {
  const field = $('#custom-adhan-field');
  if (field) field.hidden = !inNativeApp();
  const nameEl = $('#custom-adhan-name');
  if (nameEl) nameEl.textContent = customAdhanName || 'مفيش ملف مختار.';
  const clear = $('#custom-clear');
  if (clear) clear.hidden = !customAdhanName;
  const pick = $('#custom-pick');
  if (pick) pick.textContent = customAdhanName ? 'غيّر الملف' : 'اختار ملف أذان';
}

/* التطبيق بيقول لنا الملف المختار، ولو اتشال بنرجع لعبد الباسط لوحدنا */
window.__athanCustomState = name => {
  customAdhanName = name || '';
  if (!customAdhanName && settings.voice === 'custom') {
    set('voice', 'abdulbasit');
    try { window.AthanNative?.setVoice?.('abdulbasit'); } catch {}
  }
  const sel = $('#voice-select');
  if (sel && sel.querySelector('option[value=custom]')) sel.value = settings.voice;
  paintCustomAdhan();
};
window.__athanToast = msg => { try { toast(String(msg || '')); } catch {} };

function paintAdhanPreview(active) {
  const test = $('#test-adhan');
  if (test) test.textContent = active ? 'وقّف تجربة الأذان' : 'جرّب الأذان';
}

function stopAdhanPreview() {
  const preview = adhanPreview;
  adhanPreview = null;
  if (preview) {
    preview.pause();
    preview.removeAttribute('src');
    preview.load();
  }
  paintAdhanPreview(false);
}

function suspendWebPreview() {
  stopAdhanPreview();
}
function toggleAdhanPreview() {
  if (document.hidden || !document.hasFocus()) return;
  if (typeof window.AthanNative?.togglePreview === 'function' && typeof window.AthanNative?.setScheduledAdhanEnabled === 'function') {
    window.AthanNative.togglePreview(voice().id, Math.round(volumeLevel() * 100));
    return;
  }
  if (adhanPreview) { stopAdhanPreview(); return; }
  startWebPreview();
}
function paintScheduledAdhan() {
  const value = String(!!settings.adhanOn);
  $('#speak-next')?.setAttribute('aria-checked', value);
  $('#toggle-adhan')?.setAttribute('aria-checked', value);
}
function syncScheduledAdhanSwitch() {
  paintScheduledAdhan();
  window.AthanNative?.setScheduledAdhanEnabled?.(!!settings.adhanOn);
}
function toggleScheduledAdhan() {
  set('adhanOn', !settings.adhanOn);
  syncScheduledAdhanSwitch();
  if (settings.adhanOn && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  paintArmedLine();
  toast(settings.adhanOn ? 'الأذان في وقته: شغّال' : 'الأذان في وقته: صامت');
}

function startWebPreview() {
  const preview = applyVolume(new Audio(voice().file));
  adhanPreview = preview;
  paintAdhanPreview(true);
  const finish = () => {
    if (adhanPreview !== preview) return;
    stopAdhanPreview();
  };
  preview.addEventListener('ended', finish, { once: true });
  preview.addEventListener('pause', finish, { once: true });
  preview.addEventListener('error', finish, { once: true });
  soloPlay(preview);
  preview.play().catch(err => {
    if (adhanPreview !== preview) return;
    stopAdhanPreview();
  });
}

function playAdhan(prayer) {
  if (!adhanAudio) {
    adhanAudio = new Audio();
    applyVolume(adhanAudio);
    adhanAudio.preload = 'auto';
  }
  applyVolume(adhanAudio);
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
    applyVolume(adhanAudio);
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
    applyVolume(adhanAudio);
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
  if (inNativeApp()) {
    const o = document.createElement('option');
    o.value = 'custom'; o.textContent = 'أذان من موبايلك (ملف)';
    vSel.appendChild(o);
  }
  paintVoicePlace();
  const monthCal = $('#month-calendar');
  if (monthCal) monthCal.value = settings.monthCalendar;
  const hijriOffset = $('#hijri-offset');
  if (hijriOffset) hijriOffset.value = String(settings.hijriOffset);
  fillOffsets();
  paintVolume();
}

/* ---------- مستوى صوت الأذان ---------- */
function pushVolumeToNative() {
  try {
    if (window.AthanNative && typeof window.AthanNative.setVolume === 'function') {
      window.AthanNative.setVolume(Math.round(volumeLevel() * 100));
    }
  } catch {}
}

function paintVolume() {
  const r = $('#volume-range'), v = $('#vol-val');
  if (r) r.value = String(Math.round(volumeLevel() * 100));
  if (v) v.textContent = Math.round(volumeLevel() * 100) + '%';
}

function wireVolume() {
  const r = $('#volume-range');
  if (!r) return;
  r.addEventListener('input', () => {
    set('adhanVolume', Math.max(0, Math.min(100, Number(r.value))) / 100);
    paintVolume();
  });
  const bump = d => {
    const next = Math.max(0, Math.min(100, Math.round(volumeLevel() * 100) + d));
    set('adhanVolume', next / 100);
    paintVolume();
  };
  const down = $('#vol-down'), up = $('#vol-up');
  if (down) down.addEventListener('click', () => bump(-10));
  if (up) up.addEventListener('click', () => bump(10));
}

/* ---------- الدولة والمدينة ---------- */
function fillCountrySelect() {
  const cs = $('#country-select');
  if (!cs) return;
  // على أندرويد مفيش اختيار تلقائي من الجهاز: لازم المستخدم يختار بنفسه
  const first = inNativeApp() ? '<option value="" disabled>اختار الدولة</option>' : '<option value="auto">تلقائي — موقع الجهاز</option>';
  cs.innerHTML = first + COUNTRIES.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  cs.value = findCountry(settings.country) ? settings.country : (inNativeApp() ? '' : 'auto');
  fillCitySelect(cs.value);
}

function fillCitySelect(countryId) {
  const citySel = $('#city-select');
  if (!citySel) return;
  const c = findCountry(countryId);
  if (!c) {
    citySel.innerHTML = inNativeApp() ? '<option>اختار الدولة الأول</option>' : '<option>موقعك الحالي</option>';
    citySel.disabled = true;
    return;
  }
  citySel.disabled = false;
  citySel.innerHTML = c.cities.map((city, i) => `<option value="${i}">${city[0]}</option>`).join('');
  const idx = Math.min(Math.max(0, Number(settings.city || 0)), c.cities.length - 1);
  citySel.value = String(idx);
}

function applyCity(countryId, cityIdx) {
  const c = findCountry(countryId);
  if (!c) {
    set('country', 'auto');
    set('tzZone', '');
    applyZone();
    return;
  }
  const i = Math.min(Math.max(0, Number(cityIdx) || 0), c.cities.length - 1);
  const city = c.cities[i];
  const first = !settings.placeChosen;
  set('lat', Number(city[1]));
  set('lng', Number(city[2]));
  set('place', city[0] + ' — ' + c.name);
  set('method', c.method);
  set('tzZone', cityZone(c, city));
  set('country', c.id);
  set('city', String(i));
  applyZone();
  set('placeChosen', true);
  if (first) { renderPrayer(); try { renderTables(); } catch {} forceNativeSync(); }
  toast('المواقيت اتحسبت على ' + city[0] + ' — ' + c.name);
}

/* ---------- المنطقة الزمنية: التوقيت الصيفي وفرق جرينتش ---------- */
function fmtOffset(min) {
  const sign = min < 0 ? '−' : '+';
  const a = Math.abs(Math.round(min));
  const h = Math.floor(a / 60), m = a % 60;
  return `UTC${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`;
}

function paintZone() {
  $$('#dst-seg button').forEach(b => b.classList.toggle('is-on', b.dataset.dst === (settings.dstMode || 'auto')));
  $$('#tz-seg button').forEach(b => b.classList.toggle('is-on', b.dataset.tzmode === (settings.tzMode || 'auto')));
  const list = $('#tz-list');
  if (list) list.hidden = settings.tzMode !== 'manual';
  const val = $('#tz-val');
  if (val) val.textContent = fmtOffset(settings.tzMode === 'manual' ? Number(settings.tzOffset || 0) : targetOffsetMin(settings));
  const hint = $('#tz-hint');
  if (hint) {
    const dev = deviceOffsetMin(), tgt = targetOffsetMin(settings);
    if (settings.tzMode === 'manual') {
      hint.textContent = `المواقيت بتتعرض على ${fmtOffset(tgt)} — الموبايل دلوقتى على ${fmtOffset(dev)}.`;
    } else if (settings.dstMode === 'off') {
      hint.textContent = `التوقيت الصيفي مقفول: بنعرض على التوقيت الشتوي ${fmtOffset(tgt)}${tgt !== dev ? ' (الموبايل على ' + fmtOffset(dev) + ')' : ''}.`;
    } else if (settings.tzZone) {
      hint.textContent = `المواقيت بتتعرض بتوقيت ${settings.place || settings.tzZone} (${fmtOffset(tgt)}).`;
    } else {
      hint.textContent = `المواقيت بتتعرض بتوقيت الموبايل (${fmtOffset(dev)}).`;
    }
  }
}

function applyZone() {
  setZoneShift(zoneShiftFor(settings));
  setHour12(settings.hour12);
  paintAutoPlace();
  cache.key = '';
  paintZone();
  renderPrayer();
  try { renderTables(); } catch {}
  forceNativeSync();
}

function changeTzOffset(delta) {
  const cur = Math.round(Number(settings.tzOffset || 0) / 30) * 30 + delta * 30;
  const v = Math.max(-720, Math.min(840, cur));
  if (v === Number(settings.tzOffset || 0)) return;
  set('tzOffset', v);
  applyZone();
  toast('فرق التوقيت: ' + fmtOffset(v));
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
  wireVolume();
  $('#hijri-offset')?.addEventListener('change', e => {
    const days = Number(e.target.value);
    if (![-2, -1, 0, 1, 2].includes(days)) return;
    // تغيير تسمية اليوم فقط؛ ساعة الجهاز ومواعيد الصلاة ما بتتغيرش.
    set('hijriOffset', days);
    renderPrayer();
    renderTables();
    const pane = $('#month-table')?.closest('.pane');
    if (pane && settings.monthCalendar === 'hijri') pane.scrollTop = 0;
  });
  $('#month-calendar')?.addEventListener('change', e => {
    set('monthCalendar', e.target.value === 'gregorian' ? 'gregorian' : 'hijri');
    renderMonth();
    const pane = $('#month-table')?.closest('.pane');
    if (pane) pane.scrollTop = 0;
  });
  $('#open-settings').addEventListener('click', () => openSheet('sheet-settings'));
  $$('[data-close]').forEach(b => b.addEventListener('click', () => {
    closeSheet('sheet-settings'); closeSheet('sheet-reciters');
  }));
  const speak = $('#speak-next');
  if (speak) speak.addEventListener('click', toggleScheduledAdhan);
  $('#method-select').addEventListener('change', e => { set('method', e.target.value); renderPrayer(); toast('تم تغيير طريقة الحساب'); });
  $('#voice-select').addEventListener('change', e => {
    if (e.target.value === 'custom' && !customAdhanName) {
      try { window.AthanNative?.pickCustomAdhan?.(); } catch {}
      e.target.value = settings.voice;      // نستنى لما يختار ملف فعلاً
      return;
    }
    set('voice', e.target.value);
    try { if (window.AthanNative && window.AthanNative.setVoice) window.AthanNative.setVoice(e.target.value); } catch {}
    paintVoicePlace();
    toast('صوت الأذان: ' + (e.target.value === 'custom' ? (customAdhanName || 'ملفك') : voice().name));
  });

  $('#custom-pick')?.addEventListener('click', () => {
    try { window.AthanNative?.pickCustomAdhan?.(); } catch {}
  });
  $('#custom-clear')?.addEventListener('click', () => {
    try { window.AthanNative?.clearCustomAdhan?.(); } catch {}
  });
  $$('#madhab-seg button').forEach(b => b.addEventListener('click', () => { set('madhab', Number(b.dataset.madhab)); renderPrayer(); }));
  $$('#hour-seg button').forEach(b => b.addEventListener('click', () => {
    set('hour12', b.dataset.hour12 === '1');
    setHour12(settings.hour12);
    renderPrayer();
    renderTables();
    toast(settings.hour12 ? 'الوقت بنظام ١٢ ساعة' : 'الوقت بنظام ٢٤ ساعة');
  }));
  const offBox = $('#offsets-list');
  if (offBox) offBox.addEventListener('click', e => {
    const b = e.target.closest('button[data-off]');
    if (!b) return;
    changeOffset(b.dataset.off, Number(b.dataset.delta));
  });
  const offReset = $('#offsets-reset');
  if (offReset) offReset.addEventListener('click', resetOffsets);

  const cSel = $('#country-select');
  if (cSel) cSel.addEventListener('change', e => {
    if (e.target.value === 'auto') {
      set('country', 'auto');
      set('tzZone', '');
      fillCitySelect('auto');
      useMyLocation();
      return;
    }
    fillCitySelect(e.target.value);
    applyCity(e.target.value, $('#city-select').value);
  });
  const citySel = $('#city-select');
  if (citySel) citySel.addEventListener('change', e => {
    applyCity(settings.country, e.target.value);
  });

  const dstSeg = $('#dst-seg');
  if (dstSeg) dstSeg.addEventListener('click', e => {
    const b = e.target.closest('button[data-dst]');
    if (!b) return;
    set('dstMode', b.dataset.dst);
    applyZone();
    toast(b.dataset.dst === 'off' ? 'التوقيت الصيفي مقفول' : 'التوقيت الصيفي تلقائي');
  });
  const tzSeg = $('#tz-seg');
  if (tzSeg) tzSeg.addEventListener('click', e => {
    const b = e.target.closest('button[data-tzmode]');
    if (!b) return;
    set('tzMode', b.dataset.tzmode);
    applyZone();
    toast(b.dataset.tzmode === 'manual' ? 'فرق التوقيت يدوي' : 'فرق التوقيت تلقائي');
  });
  const tzList = $('#tz-list');
  if (tzList) tzList.addEventListener('click', e => {
    const b = e.target.closest('button[data-tz]');
    if (!b) return;
    changeTzOffset(Number(b.dataset.tz));
  });
  $('#toggle-adhan').addEventListener('click', toggleScheduledAdhan);
  $('#toggle-notify').addEventListener('click', async () => {
    const next = !settings.notify;
    if (next && 'Notification' in window && Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('الصلاحية مرفوضة من إعدادات المتصفح'); return; }
    }
    set('notify', next);
    $('#toggle-notify').setAttribute('aria-checked', String(!!next));
  });
  $('#test-adhan').addEventListener('click', e => { if (e.isTrusted) toggleAdhanPreview(); });
  $('#adhan-fix')?.addEventListener('click', () => { window.AthanNative?.openExactAlarmSettings?.(); });
  $('#use-location').addEventListener('click', useMyLocation);
  // الأزرار دي اتشالت من الشاشة؛ الكود سايب مكانه لو رجعنا للاختيار يومًا ما.
}

function useMyLocation() {
  if (!navigator.geolocation) { toast('الجهاز مش بيدعم تحديد الموقع'); return; }
  toast('بندوّر على موقعك…');
  navigator.geolocation.getCurrentPosition(
    pos => {
      set('placeChosen', true);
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

let adhanArmed = -1;

function paintArmedLine() {
  const line = $('#adhan-armed'), fix = $('#adhan-fix');
  if (!line || !fix) return;
  if (!inNativeApp() || adhanArmed < 0 || !settings.adhanOn) { line.hidden = true; fix.hidden = true; return; }
  if (adhanArmed === 0) { line.hidden = true; fix.hidden = false; return; }
  fix.hidden = true;
  line.hidden = false;
  line.textContent = adhanArmed === 1
    ? 'الأذان متظبط على التليفون ✓'
    : 'الأذان متظبط، وممكن يتأخر دقيقة';
}

function paintNativeHints() {
  const apkCard = document.getElementById('apk-card');
  if (apkCard) apkCard.hidden = inNativeApp();
  if (inNativeApp()) {
    // على أندرويد تحديد الموقع من الجهاز مش شغال، فنشيله بدل ما نوعد بحاجة مبتحصلش
    const ul = $('#use-location'); if (ul) ul.hidden = true;
    const ah = $('#auto-hint'); if (ah) ah.hidden = true;
  }
  if (typeof window.AthanNative?.playScheduledFallback === 'function') {
    $('#volume-label').textContent = 'مستوى صوت تجربة الأذان';
    $('#adhan-volume-hint').textContent = 'الأذان في ميعاده بيتبع مستوى صوت الرنين. في الصامت أو الاهتزاز مش هيطلع صوت.';
  } else if (inNativeApp()) {
    $('#adhan-volume-hint').textContent = 'بيتحكم في الأذان نفسه وفي «جرّب الأذان». حدّث التطبيق لو عايز الأذان في ميعاده يتبع صوت الرنين.';
  }
  const version = $('#athan-version');
  if (version && typeof window.AthanNative?.getAppVersion === 'function' && !version.dataset.native) {
    version.dataset.native = '1';
    version.textContent = 'أندرويد ' + window.AthanNative.getAppVersion() + ' · ' + version.textContent;
  }
}

/* ---------------- تحديث التطبيق ---------------- */
async function checkAppUpdate() {
  try {
    if (!inNativeApp()) return;
    const res = await fetch('./data/app.json', { cache: 'no-store' });
    if (!res.ok) return;
    const info = await res.json();
    const version = window.AthanNative.getAppVersion ? window.AthanNative.getAppVersion() : '';
    const cur = Number(window.AthanNative.getAppVersionCode?.() || 0) || (parseFloat(version) || 0);
    const next = Number(info.code || 0) || (parseFloat(info.name) || 0);
    if (!(next > cur)) return;
    showUpdateCard(info);
  } catch {}
}

function showUpdateCard(info) {
  if (document.getElementById('update-card')) return;
  const card = document.createElement('div');
  card.id = 'update-card';
  card.className = 'note-card';
  card.style.borderStyle = 'solid';
  card.innerHTML = '<strong>فيه نسخة جديدة من التطبيق</strong><p>نزّلها عشان المواقيت والأذان يفضلوا مظبوطين.</p>';
  let url = info.url || './athan.apk';
  try { url = new URL(url, location.href).href; } catch {}
  // Builds before 2.9 cannot hand a link to the browser, so give them the link itself.
  const canOpen = typeof window.AthanNative?.openExternal === 'function';
  const btn = document.createElement('button');
  btn.className = 'primary-btn';
  btn.style.marginTop = '10px';
  btn.textContent = canOpen ? 'نزّل التحديث' : 'انسخ لينك التحديث';
  card.appendChild(btn);
  if (!canOpen) {
    // The link is always visible here, so a refused clipboard still leaves him a way through.
    const box = document.createElement('p');
    box.dir = 'ltr';
    box.style.cssText = 'user-select:all;word-break:break-all;font-size:12px;margin:8px 0 0';
    box.textContent = url;
    card.appendChild(box);
  }
  btn.addEventListener('click', async () => {
    if (canOpen) { window.AthanNative.openExternal(url); return; }
    try {
      await navigator.clipboard.writeText(url);
      toast('اللينك اتنسخ — الصقه في المتصفح ونزّل التحديث');
    } catch {
      toast('دوس مطوّل على اللينك تحت وانسخه، والصقه في المتصفح');
    }
  });
  const list = document.getElementById('times-list');
  if (list) list.insertAdjacentElement('afterend', card);
}
function showInstallCard() {
  if (inNativeApp()) return;                  // جوّه تطبيق أندرويد مفيش داعي نثبت حاجة
  if (document.getElementById('install-card')) return;
  if (window.matchMedia('(display-mode: standalone)').matches) return;
  const card = document.createElement('div');
  card.id = 'install-card';
  card.className = 'note-card';
  card.style.borderStyle = 'solid';
  card.innerHTML = '<strong>الصفحة على الشاشة</strong><p>تفتح من غير نت. الأذان هنا بيرن والتطبيق مفتوح بس.</p>';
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
  const anchor = document.getElementById('apk-card') || document.querySelector('.note-card');
  if (anchor) anchor.insertAdjacentElement('afterend', card);
}

/* ---------------- تشغيل ---------------- */
/* ---------- أول تشغيل: لازم المستخدم يختار بلده ومدينته قبل أي مواقيت ---------- */
function showPlaceGate() {
  if (settings.placeChosen || document.getElementById('place-gate')) return;
  const g = document.createElement('div');
  g.id = 'place-gate';
  g.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0F2436;color:#f3ecd8;display:flex;flex-direction:column;justify-content:center;padding:28px;gap:14px;overflow:auto';
  g.innerHTML = '<h2 style="margin:0;font:800 22px Cairo,sans-serif">اختار مكانك</h2>' +
    '<p style="margin:0;font:400 15px/1.8 Cairo,sans-serif">المواقيت بتتحسب على مدينتك. اختارها مرة واحدة وهنفتكرها.</p>' +
    '<select id="gate-country" style="min-height:52px;font:600 16px Cairo,sans-serif;border-radius:14px;padding:0 12px"></select>' +
    '<select id="gate-city" style="min-height:52px;font:600 16px Cairo,sans-serif;border-radius:14px;padding:0 12px" disabled><option value="">اختار المدينة</option></select>' +
    '<button id="gate-ok" class="primary-btn" disabled>تأكيد</button>';
  document.body.appendChild(g);
  const cs = g.querySelector('#gate-country'), ci = g.querySelector('#gate-city'), ok = g.querySelector('#gate-ok');
  cs.innerHTML = '<option value="">اختار الدولة</option>' + COUNTRIES.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  const upd = () => { ok.disabled = !(cs.value && ci.value !== ''); };
  cs.addEventListener('change', () => {
    const c = findCountry(cs.value);
    ci.innerHTML = '<option value="">اختار المدينة</option>' + (c ? c.cities.map((x, i) => `<option value="${i}">${x[0]}</option>`).join('') : '');
    ci.disabled = !c; upd();
  });
  ci.addEventListener('change', upd);
  ok.addEventListener('click', () => {
    if (ok.disabled) return;
    applyCity(cs.value, ci.value);
    fillSettings();
    fillCountrySelect();
    g.remove();
  });
}

async function boot() {
  setZoneShift(zoneShiftFor(settings));
  setHour12(settings.hour12);
  bootAt = shiftedNow().getTime();      // أي صلاة وقتها عدّى قبل كده مش هترنّ تاني
  syncScheduledAdhanSwitch();
  pushVolumeToNative();                  // نوصل مستوى صوت التجربة لأندرويد
  fillSettings();
  wireSettings();
  fillCountrySelect();
  wireNav();
  showPlaceGate();
  renderPrayer();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspendWebPreview();
    else { renderPrayer(); tick(); }
  });

  // WebView may retain its document when Android returns to the Activity.
  window.__athanStopPreview = suspendWebPreview;
  // The Android app calls this after it attaches its channel, so the first sync is not missed.
  // The app confirms it received a command; show it so a broken link is visible.
  window.__athanNativeLinked = () => {
    try {
      const v = $('#athan-version');
      if (v && !v.dataset.linked) { v.dataset.linked = '1'; v.textContent += ' ✓'; }
    } catch {}
  };
  window.__athanNativeReady = () => {
    try {
      document.getElementById('install-card')?.remove();
      paintNativeHints();
      pushNativeConfig();
      window.AthanNative.getAdhanState?.();
      checkAppUpdate();
      pushVolumeToNative();
      syncScheduledAdhanSwitch();
      renderPrayer();
    } catch {}
  };
  window.__athanAdhanState = status => { adhanArmed = Number(status); paintArmedLine(); };
  window.__athanNativePreviewState = active => {
    paintAdhanPreview(active === true);
  };
  paintNativeHints();
  checkAppUpdate();
  for (const event of ['blur', 'pagehide']) window.addEventListener(event, suspendWebPreview);
  document.addEventListener('freeze', suspendWebPreview);
  if (!inNativeApp()) {
    const prime = e => {
      if (e.target.closest('#speak-next, #toggle-adhan, #test-adhan, #open-settings, #sheet-settings')) return;
      document.removeEventListener('pointerdown', prime);
      unlockAudio();
    };
    document.addEventListener('pointerdown', prime);
  }

  try { renderTables(); } catch (e) { console.warn('tables', e); }
  initPanes();
  if (location.hash === '#month' || location.hash === '#week') {
    const idx = location.hash === '#week' ? 1 : 2;
    setTimeout(() => goPane(idx, 'auto'), 350);
  } else if (location.hash === '#settings') { openSheet('sheet-settings'); }

  try { await initQuran(); } catch (e) { console.warn('quran', e); }
  try { await initAdhkar(); } catch (e) { console.warn('adhkar', e); }

  if (window.matchMedia('(display-mode: standalone)').matches) return;
  setTimeout(showInstallCard, 1500);
}

document.addEventListener('setting', e => {
  if (e.detail.key === 'adhanVolume') {
    applyVolume(adhanAudio);
    applyVolume(adhanPreview);
    pushVolumeToNative();
    const el = $('#vol-val');
    if (el) el.textContent = Math.round(volumeLevel() * 100) + '%';
    return;
  }
  if (['tzMode', 'tzOffset', 'dstMode'].includes(e.detail.key)) { applyZone(); return; }
  if (['method', 'madhab', 'lat', 'lng', 'offsets'].includes(e.detail.key)) {
    renderPrayer();
    pushNativeConfig();
    forceNativeSync();
    try { renderTables(); } catch {}
  }
});

boot().then(() => { window.__athanBooted = true; }).catch(e => console.warn('boot', e));
