/* حالة التطبيق + أدوات مشتركة */
const SKEY = 'athan.settings.v1';

export const DEFAULTS = {
  lat: 30.42,
  lng: 31.20,
  place: 'زاوية النجار — قليوب',
  method: 'egypt',
  madhab: 1,
  adhanOn: true,
  voice: 'fakhry',
  notify: true,
  reciter: 'minshawi',
};

export const VOICES = [
  { id: 'fakhry',    name: 'أذان الشيخ صباح فخري',   file: './audio/adhan/fakhry.mp3' },
  { id: 'aaqib',     name: 'أذان — عاقب عزيز',        file: './audio/adhan/aaqib.mp3' },
  { id: 'beautiful', name: 'أذان هادئ (تسجيل)',       file: './audio/adhan/beautiful.mp3' },
];

function read() {
  try {
    const raw = localStorage.getItem(SKEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch { return { ...DEFAULTS }; }
}

export const settings = read();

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
