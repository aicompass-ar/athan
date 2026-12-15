/* حالة التطبيق + أدوات مشتركة */
const SKEY = 'athan.settings.v1';

export const DEFAULTS = {
  lat: 30.0444,         // القاهرة — المستخدم يغيّرها من الإعدادات
  lng: 31.2357,
  place: 'القاهرة',      // مكان يدوي افتراضي، مش من الموبايل
  placeChosen: true,    // البلد والمدينة متظبطين من الأول
  autoPlace: false,     // موقع الموبايل مقفول إلا لو المستخدم فتحه
  method: 'egypt',
  monthCalendar: 'hijri',
  hijriOffset: 0,
  madhab: 1,
  hour12: true,        // عرض الوقت 12 ساعة (ص/م) أو 24 ساعة
  adhanOn: true,
  voice: 'abdulbasit',
  adhanVolume: 1,     // مستوى صوت الأذان جوّه التطبيق (0 لـ 1)
  notify: true,
  reciter: 'minshawi',
  // تعديل كل صلاة بالدقايق: موجب = تأخير، سالب = تقديم
  offsets: { fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
  // المنطقة الزمنية: تلقائي من الموبايل، أو يدوي، والتوقيت الصيفي يتقفل
  tzZone: 'Africa/Cairo', // منطقة المدينة المختارة
  country: 'eg',       // الدولة المختارة من القايمة
  city: '0',           // القاهرة
  tzMode: 'auto',      // 'auto' | 'manual'
  tzOffset: 120,       // دقايق شرق جرينتش لما يكون يدوي (120 = UTC+2)
  dstMode: 'auto',     // 'auto' | 'off'
};

export const OFFSET_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const OFFSET_LIMIT = 30;

export const VOICES = [
  { id: 'abdulbasit', name: 'الشيخ عبد الباسط عبد الصمد', place: 'أذان القاهرة',        file: './audio/adhan/abdulbasit.mp3' },
  { id: 'banna',      name: 'الشيخ محمود علي البنا',       place: 'أذان القاهرة',        file: './audio/adhan/banna.mp3' },
  { id: 'mulla',      name: 'الشيخ علي بن أحمد ملا',        place: 'الحرم المكي — مكة',    file: './audio/adhan/mulla.mp3' },
  { id: 'refaat',     name: 'الشيخ محمد رفعت',             place: 'أذان القاهرة',        file: './audio/adhan/refaat.mp3' },
  { id: 'qatami',     name: 'الشيخ ناصر القطامي',           place: '',                   file: './audio/adhan/qatami.mp3' },
  { id: 'numan',      name: 'الشيخ عبدالملك النعمان',        place: 'المسجد النبوي — المدينة المنورة', file: './audio/adhan/numan.mp3' },
  { id: 'khashoggi',  name: 'الشيخ عبدالرحمن خاشقجي',        place: 'المسجد النبوي — المدينة المنورة', file: './audio/adhan/khashoggi.mp3' },
  { id: 'sattar',     name: 'الشيخ حسن عبد الستار',          place: 'المسجد النبوي — المدينة المنورة', file: './audio/adhan/sattar.mp3' },
  { id: 'amulla',     name: 'الشيخ عبدالملك الملا',          place: 'مكة المكرمة',          file: './audio/adhan/amulla.mp3' },
  { id: 'diyuli',     name: 'الشيخ سامي ديولي',             place: 'المسجد النبوي — المدينة المنورة', file: './audio/adhan/diyuli.mp3' },
];

function read() {
  try {
    const raw = localStorage.getItem(SKEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch { return { ...DEFAULTS }; }
}

export const settings = read();

// صوت اتشال من التطبيق: الاختيار القديم يرجع لعبد الباسط لوحده، من غير ما نسأل حد
if (settings.voice !== 'custom' && !VOICES.some(v => v.id === settings.voice)) settings.voice = VOICES[0].id;

// تأكيد إن تعديلات المواقيت موجودة وكلها أرقام في الحدود
settings.offsets = OFFSET_KEYS.reduce((acc, k) => {
  const v = Number((settings.offsets || {})[k] || 0);
  acc[k] = Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, isFinite(v) ? Math.round(v) : 0));
  return acc;
}, {});

// إعدادات متسجلة قبل الإصدار ده: المكان الافتراضي القديم مش اختيار، فنسأل مرة
const OLD_DEFAULT_PLACE = 'زاوية النجار — قليوب';
if (typeof settings.placeChosen !== 'boolean') {
  settings.placeChosen = !!(settings.place && settings.place !== OLD_DEFAULT_PLACE);
  if (!settings.placeChosen) settings.place = '';
}

// فرق التوقيت اليدوي في حدود المنطق (-12:00 … +14:00) وعلى نص ساعة
settings.tzOffset = Math.max(-720, Math.min(840, Math.round(Number(settings.tzOffset || 0) / 30) * 30));
if (typeof settings.hour12 !== 'boolean') settings.hour12 = true;
if (settings.tzMode !== 'manual') settings.tzMode = 'auto';
if (settings.dstMode !== 'off') settings.dstMode = 'auto';
if (settings.monthCalendar !== 'gregorian') settings.monthCalendar = 'hijri';
settings.hijriOffset = [-2, -1, 0, 1, 2].includes(Number(settings.hijriOffset)) ? Number(settings.hijriOffset) : 0;

// لو الصوت المحفوظ اتشال من القايمة، نرجّعه لأول صوت بدل ما يبقى فاضي
if (!VOICES.some(v => v.id === settings.voice)) {
  settings.voice = VOICES[0].id;
  try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {}
}

export function save() {
  try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {}
}

export function set(key, value) {
  settings[key] = value;
  save();
  document.dispatchEvent(new CustomEvent('setting', { detail: { key, value } }));
}

/* ---------- صوت واحد في نفس الوقت ---------- */
let playing = null;
/* مستوى صوت الأذان جوّه التطبيق */
export function volumeLevel() {
  const v = Number(settings.adhanVolume);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
}

export function applyVolume(el) {
  if (el && 'volume' in el) { try { el.volume = volumeLevel(); } catch {} }
  return el;
}

export function soloPlay(audio) {
  if (playing && playing !== audio) { try { playing.pause(); } catch {} }
  playing = audio;
}

/* ---------- توست ---------- */
let toastTimer = null;
export function toast(msg, ms = 2400) {
  let box = document.querySelector('.toast');
  if (!box) {
    box = document.createElement('div');
    box.className = 'toast';
    document.body.appendChild(box);
  }
  box.textContent = msg;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, ms);
}

/* ---------- اختصارات ---------- */
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function pad3(n) { return String(n).padStart(3, '0'); }

export async function loadJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error('failed ' + path);
  return res.json();
}
