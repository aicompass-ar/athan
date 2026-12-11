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
    dhuhr: at(noon + 1 / 60),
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

const fmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
export function formatTime(d) {
  return d ? fmt.format(d) : '—';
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
