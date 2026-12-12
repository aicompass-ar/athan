/* أذان — التطبيق: المواقيت، الأذان، الإشعارات، التنقل */
import { computeTimes, METHODS, PRAYERS, todayParts, nextPrayer, previousPrayer, formatTime, formatCountdown } from './prayer.js';
import { settings, set, VOICES, toast, $, $$, soloPlay } from './store.js';
import { initQuran, openSheet, closeSheet } from './quran.js';
import { initAdhkar } from './adhkar.js';

/* ---------------- المواقيت ---------------- */
let cache = { key: '', times: null, tomorrow: null };

function timesKey() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth(), d.getDate(), settings.lat.toFixed(3), settings.lng.toFixed(3), settings.method, settings.madhab].join('|');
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
      times: computeTimes(p, settings.lat, settings.lng, settings),
      tomorrow: computeTimes(p2, settings.lat, settings.lng, settings),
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

function renderPrayer() {
  const { times, tomorrow } = getTimes();
  const now = new Date();

  // التاريخ
  const dayName = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' }).format(now);
  const greg = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }).format(now);
  let hijri = '';
  try {
    hijri = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  } catch {}
  $('#date-line').textContent = `${dayName} · ${greg}` + (hijri ? ` · ${hijri}` : '');

  // الصلاة القادمة
  const nx = nextPrayer(times, tomorrow, now);
  $('#next-name').textContent = nx.prayer.name;
  $('#next-time').textContent = formatTime(nx.at);
  $('#next-in').textContent = nx.today ? 'النهاردة' : 'بكرة';
  $('#hero-live').textContent = settings.adhanOn ? 'الأذان شغال' : 'الأذان مقفول';

  // قائمة المواقيت
  const list = $('#prayer-list');
  list.innerHTML = '';
  PRAYERS.forEach(p => {
    const at = times[p.key];
    const li = document.createElement('li');
    if (at && at < now) li.classList.add('is-past');
    if (nx.prayer.key === p.key) li.classList.add('is-next');
    li.innerHTML = `
      <svg class="p-icon" viewBox="0 0 24 24" aria-hidden="true">${ICON[p.icon] || ICON.sun}</svg>
      <span class="p-name">${p.name}</span>
      <span class="p-time">${formatTime(at)}</span>`;
    list.appendChild(li);
  });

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
  $('#countdown').textContent = formatCountdown(ms);

  const prev = previousPrayer(times, now);
  let from;
  if (prev) from = times[prev.key].getTime();
  else {
    // قبل الفجر: آخر صلاة كانت العشاء امبارح
    const y = new Date(now.getTime() - 86400000);
    const yesterday = computeTimes(todayParts(y), settings.lat, settings.lng, settings);
    from = yesterday.isha.getTime();
  }
  const span = nx.at.getTime() - from;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((now.getTime() - from) / span) * 100)) : 0;
  $('#hero-progress').style.width = pct + '%';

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
function paintAdhanHint() {
  const el = document.getElementById('adhan-hint');
  if (!el) return;
  el.textContent = inNativeApp()
    ? 'يرن لوحده في ميعاد كل صلاة، حتى والتليفون مقفول. اختار صوت الأذان اللي تحبه من تحت.'
    : 'بيرن لوحده في ميعاد كل صلاة — والتطبيق مفتوح. سيب التطبيق مفتوح وقت الصلاة (ولو فتحته خلال ٢٠ دقيقة بعد الأذان هيرن).';
}

function syncNative(times, tomorrow) {
  try {
    if (!window.AthanNative || typeof window.AthanNative.schedule !== 'function') return;
    if (Date.now() - lastNativeSync < 30 * 60000) return;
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
}

function wireSettings() {
  $('#open-settings').addEventListener('click', () => openSheet('sheet-settings'));
  $('#method-line').addEventListener('click', () => openSheet('sheet-settings'));
  $$('[data-close]').forEach(b => b.addEventListener('click', () => {
    closeSheet('sheet-settings'); closeSheet('sheet-reciters');
  }));
  $('#method-select').addEventListener('change', e => { set('method', e.target.value); renderPrayer(); toast('تم تغيير طريقة الحساب'); });
  $('#voice-select').addEventListener('change', e => {
    set('voice', e.target.value);
    try { if (window.AthanNative && window.AthanNative.setVoice) window.AthanNative.setVoice(e.target.value); } catch {}
    toast('صوت الأذان: ' + voice().name);
  });
  $$('#madhab-seg button').forEach(b => b.addEventListener('click', () => { set('madhab', Number(b.dataset.madhab)); renderPrayer(); }));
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

  try { await initQuran(); } catch (e) { console.warn('quran', e); }
  try { await initAdhkar(); } catch (e) { console.warn('adhkar', e); }

  if ('serviceWorker' in navigator) {
    try { await navigator.serviceWorker.register('./sw.js'); } catch {}
  }
  if (window.matchMedia('(display-mode: standalone)').matches) return;
  setTimeout(showInstallCard, 1500);
}

document.addEventListener('setting', e => {
  if (['method', 'madhab', 'lat', 'lng'].includes(e.detail.key)) renderPrayer();
});

boot();
