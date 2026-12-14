/* حساب مواقيت الصلاة على الجهاز — بدون أي API وبدون نت.
   معادلات فلكية قياسية (زاوية الشمس وارتفاعها) مكتوبة من الصفر. */

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const sin = d => Math.sin(d * D2R), cos = d => Math.cos(d * D2R), tan = d => Math.tan(d * D2R);
const asin = x => R2D * Math.asin(x), acos = x => R2D * Math.acos(x);
const atan2 = (y, x) => R2D * Math.atan2(y, x);
const acot = x => R2D * Math.atan(1 / x);
const fixAngle = a => ((a % 360) + 360) % 360;
const fixHour = a => { let h = a % 24; if (h < 0) h += 24; return h; };

export const METHODS = {
  egypt:     { name: 'الهيئة المصرية العامة للمسح', short: 'الهيئة المصرية', fajr: 19.5, isha: 17.5 },
  mwl:       { name: 'رابطة العالم الإسلامي',        short: 'رابطة العالم الإسلامي', fajr: 18,   isha: 17 },
  umm:       { name: 'أم القرى — مكة المكرمة',        short: 'أم القرى', fajr: 18.5, ishaMinutes: 90 },
  isna:      { name: 'أمريكا الشمالية (ISNA)',        short: 'ISNA', fajr: 15,   isha: 15 },
  karachi:   { name: 'جامعة العلوم الإسلامية — كراتشي', short: 'كراتشي', fajr: 18, isha: 18 },
  dubai:     { name: 'الإمارات — دبي',                short: 'دبي', fajr: 18.2, isha: 18.2 },
  kuwait:    { name: 'الكويت',                        short: 'الكويت', fajr: 18,   isha: 17.5 },
  qatar:     { name: 'قطر',                           short: 'قطر', fajr: 18,   ishaMinutes: 90 },
  singapore: { name: 'سنغافورة',                      short: 'سنغافورة', fajr: 20,   isha: 18 },
  turkey:    { name: 'تركيا (ديانت)',                 short: 'تركيا', fajr: 18,   isha: 17 },
  france:    { name: 'أوروبا — 12 درجة',              short: 'أوروبا ١٢°', fajr: 12,   isha: 12 },
};

export const PRAYERS = [
  { key: 'fajr',    name: 'الفجر',   icon: 'dawn' },
  { key: 'sunrise', name: 'الشروق',  icon: 'sun',  notPrayer: true },
  { key: 'dhuhr',   name: 'الظهر',   icon: 'noon' },
  { key: 'asr',     name: 'العصر',   icon: 'asr'  },
  { key: 'maghrib', name: 'المغرب',  icon: 'dusk' },
  { key: 'isha',    name: 'العشاء',  icon: 'night' },
];

function julianDay(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = fixHour(atan2(cos(e) * sin(L), cos(L)) / 15);
  const decl = asin(sin(e) * sin(L));
  let eqt = q / 15 - RA;
  if (eqt > 12) eqt -= 24;
  if (eqt < -12) eqt += 24;
  return { decl, eqt };
}

function hourAngle(altitude, lat, decl) {
  // altitude موجب فوق الأفق، سالب تحته (زوايا الفجر والعشاء سالبة)
  const c = (sin(altitude) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
  if (c > 1 || c < -1) return NaN;   // الشمس ما توصلش للزاوية دي في اليوم ده
  return acos(c) / 15;
}

/** تقديم/تأخير مواقيت كل صلاة لوحدها بالدقايق (موجب = تأخير، سالب = تقديم) */
/* ---------- المنطقة الزمنية اللي بنعرض بيها ----------
   المواقيت بتتحسب كـ instants حقيقية (UTC)، والعرض بس هو اللي بيتغيّر:
   - تلقائي: توقيت الموبايل زي ما هو.
   - التوقيت الصيفي مقفول: بنستخدم التوقيت الشتوي بتاع البلد.
   - فرق يدوي: المستخدم بيحدد UTC+N بنفسه (لو مسافر أو الموبايل غلط). */
let ZSHIFT = 0;                       // دقايق: (توقيت العرض − توقيت الموبايل)
export function setZoneShift(min) { ZSHIFT = Math.round(Number(min) || 0); }
export function zoneShift() { return ZSHIFT; }

export function deviceOffsetMin(now = new Date()) { return -now.getTimezoneOffset(); }

export function stdOffsetMin(now = new Date()) {
  const y = now.getFullYear();
  const jan = -new Date(y, 0, 1).getTimezoneOffset();
  const jul = -new Date(y, 6, 1).getTimezoneOffset();
  return Math.min(jan, jul);
}

/** فرق أي منطقة IANA عن جرينتش في لحظة معيّنة، بالدقايق */
export function zoneOffsetMin(zone, date = new Date()) {
  if (!zone) return deviceOffsetMin(date);
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const p = {};
    for (const x of dtf.formatToParts(date)) p[x.type] = x.value;
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
    return Math.round((asUTC - date.getTime()) / 60000);
  } catch { return deviceOffsetMin(date); }
}

export function targetOffsetMin(s = {}) {
  if (s.tzMode === 'manual') return Math.round(Number(s.tzOffset || 0));
  const zone = s.tzZone || '';
  if (s.dstMode === 'off') {
    if (!zone) return stdOffsetMin();
    const y = new Date().getFullYear();
    return Math.min(zoneOffsetMin(zone, new Date(y, 0, 15)), zoneOffsetMin(zone, new Date(y, 6, 15)));
  }
  return zoneOffsetMin(zone);
}

export function zoneShiftFor(s = {}) { return targetOffsetMin(s) - deviceOffsetMin(); }

/** الوقت الحالي بساعة العرض (نفس ساعة المواقيت المعروضة) */
export function shiftedNow() { return new Date(Date.now() + ZSHIFT * 60000); }

export function applyOffsets(times, offsets) {
  if (!times) return times;
  const out = {};
  for (const k of Object.keys(times)) {
    const m = Number((offsets && offsets[k]) || 0);
    const t = times[k];
    if (!t) { out[k] = t; continue; }
    const delta = (m + ZSHIFT) * 60000;
    out[k] = delta ? new Date(t.getTime() + delta) : t;
  }
  return out;
}

const HIJRI_MONTHS = ['محرم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];

const hijriFmt = (() => {
  try {
    const fmt = new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
    return fmt.resolvedOptions().calendar === 'islamic-umalqura' ? fmt : null;
  }
  catch { return null; }
})();

/* لو المتصفح ماعندوش تقويم أم القرى، تحويل حسابي بسيط */
function hijriArithmetic(date) {
  const jd = Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000) + 2440588;
  const l0 = jd - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  let l = l0 - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const m = Math.floor((24 * l) / 709);
  const d = l - Math.floor((709 * m) / 24);
  const y = 30 * n + j - 30;
  return { day: d, month: HIJRI_MONTHS[m - 1] || '', year: y };
}

/** التقويم نفسه لشاشة الصلاة وجدول الشهر */
export function hijriParts(date) {
  try {
    if (hijriFmt) {
      const parts = Object.fromEntries(hijriFmt.formatToParts(date).map(p => [p.type, p.value]));
      if (+parts.day && parts.month && +parts.year) {
        return { day: +parts.day, month: parts.month, year: +parts.year };
      }
    }
  } catch {}
  return hijriArithmetic(date);
}

export function hijriString(date) {
  const { day, month, year } = hijriParts(date);
  return `${day} ${month} ${year} هـ`;
}

/** التاريخ الميلادي كامل */
const gregFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
export function gregorianString(date) { return gregFmt.format(date); }

/** حالة التوقيت المحلي: صيفي/شتوي وفرق UTC — بيتحسب من الجهاز نفسه */
export function tzInfo(now = new Date()) {
  const off = -now.getTimezoneOffset();
  const y = now.getFullYear();
  const jan = -new Date(y, 0, 1).getTimezoneOffset();
  const jul = -new Date(y, 6, 1).getTimezoneOffset();
  const std = Math.min(jan, jul);
  const hasDst = jan !== jul;
  const dst = hasDst && off > std;
  const sign = off < 0 ? '−' : '+';
  const a = Math.abs(off);
  const hh = Math.floor(a / 60), mm = a % 60;
  const utc = `UTC${sign}${hh}${mm ? ':' + String(mm).padStart(2, '0') : ''}`;
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
  const kind = hasDst ? (dst ? 'توقيت صيفي' : 'توقيت شتوي') : 'توقيت ثابت';
  return { offset: off, dst, hasDst, utc, zone, kind, text: `${kind} · ${utc}` };
}

/** مواقيت يوم معيّن. date = {y, m, d} بالتاريخ المحلي. ترجع كائن Date لكل وقت. */
export function computeTimes(date, lat, lng, { method = 'egypt', madhab = 1 } = {}) {
  const m = METHODS[method] || METHODS.egypt;
  const jd = julianDay(date.y, date.m, date.d) - lng / (15 * 24);
  const { decl, eqt } = sunPosition(jd);
  const noon = 12 - eqt - lng / 15;          // ساعة الزوال بالساعة العالمية UTC

  const T = alt => hourAngle(alt, lat, decl);
  const tFajr = T(-m.fajr);
  const tRise = T(-0.833);
  const tAsr = T(acot(Number(madhab) + tan(Math.abs(lat - decl))));

  let fajr = noon - tFajr;
  let sunrise = noon - tRise;
  let asr = noon + tAsr;
  const maghrib = noon + tRise;
  let isha = m.ishaMinutes ? maghrib + m.ishaMinutes / 60 : noon + T(-m.isha);

  // خطوط العرض العالية: لو الزاوية مش موجودة، اقسم الليل بالتساوي
  const nightLen = 24 - (maghrib - sunrise);
  if (!isFinite(fajr) || isNaN(fajr)) fajr = sunrise - nightLen / 7;
  if (!isFinite(isha) || isNaN(isha)) isha = maghrib + nightLen / 7;
  if (!isFinite(asr) || isNaN(asr)) asr = noon + (maghrib - noon) * 0.72;

  const base = Date.UTC(date.y, date.m - 1, date.d);
  const at = h => new Date(base + Math.round(h * 3600) * 1000);

  return {
    fajr: at(fajr),
    sunrise: at(sunrise),
    dhuhr: at(noon),
    asr: at(asr),
    maghrib: at(maghrib),
    isha: at(isha),
  };
}

export function todayParts(now = new Date()) {
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

/** الصلاة القادمة واللي بعدها — مع الأخذ في الاعتبار فجر بكرة. */
export function nextPrayer(times, tomorrowTimes, now = new Date()) {
  const order = PRAYERS.filter(p => !p.notPrayer);
  for (const p of order) {
    if (times[p.key] && times[p.key] > now) {
      return { prayer: p, at: times[p.key], today: true };
    }
  }
  return { prayer: order[0], at: tomorrowTimes.fajr, today: false };
}

export function previousPrayer(times, now = new Date()) {
  const order = PRAYERS.filter(p => !p.notPrayer);
  let prev = null;
  for (const p of order) if (times[p.key] && times[p.key] <= now) prev = p;
  return prev;
}

let hour12 = true;
/** بيختار بين 12 ساعة (ص/م) و24 ساعة؛ الافتراضي 12. */
export function setHour12(on) { hour12 = !!on; }

export function formatTime(d) {
  if (!d) return '—';
  // بنقرّب لفوق لأقرب دقيقة: الوقت المعروض مايسبقش الوقت الحقيقي أبدًا
  const total = Math.ceil((d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 60);
  const mins = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(mins / 60), m = String(mins % 60).padStart(2, '0');
  if (!hour12) return `${String(h).padStart(2, '0')}:${m}`;
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${m} ${h < 12 ? 'ص' : 'م'}`;
}

export function formatCountdown(ms) {
  if (ms < 0) ms = 0;
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = n => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}
