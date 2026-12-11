/* الأذكار: قراءة + عدّاد + سماع */
import { loadJSON, toast, soloPlay, $ } from './store.js';

const ICONS = {
  morning: '<circle cx="12" cy="13" r="4" fill="currentColor"/><path d="M12 3.5v2M12 20.5v0M4.5 13h-2M21.5 13h-2M6 7l-1.4-1.4M18 7l1.4-1.4M3 18h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  evening: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="currentColor"/>',
  sleep: '<path d="M15.5 3.5a7.5 7.5 0 1 0 5 12.6 6.2 6.2 0 0 1-5-12.6Z" fill="currentColor"/><path d="M4 8h4l-4 4h4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  waking: '<path d="M4 16.5h16M7 16.5a5 5 0 0 1 10 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M12 4v3M5.5 8.5 7 10M18.5 8.5 17 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  afterprayer: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
};

let data = [];
let open = null;
let audio = null;
let queue = [];
let qIndex = -1;

export async function initAdhkar() {
  data = await loadJSON('./data/adhkar.json');
  renderGrid();
  $('#adhkar-back').addEventListener('click', back);
  $('#adhkar-listen').addEventListener('click', toggleListen);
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
  $('#adhkar-title').textContent = cat.title;
  $('#adhkar-sub').textContent = cat.sub + ' · ' + cat.items.length + ' ذكر';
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
        <button class="count-btn" type="button" aria-label="عدّاد">${it.c > 1 ? '٠ / ' + arNum(it.c) : 'مرة'}</button>
        <span class="dhikr-spacer"></span>
        ${it.a ? '<button class="dhikr-audio" type="button" aria-label="سماع الذكر"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l4 4V6L7 10H4Z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>' : ''}
      </div>`;
    const btn = card.querySelector('.count-btn');
    let left = it.c;
    const paint = () => {
      if (it.c <= 1) { btn.textContent = 'مرة'; btn.classList.add('done'); card.classList.add('is-done'); return; }
      btn.textContent = arNum(Math.max(0, left)) + ' / ' + arNum(it.c);
      if (left <= 0) { btn.classList.add('done'); card.classList.add('is-done'); }
    };
    btn.addEventListener('click', () => {
      if (left > 0) left--;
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
    audio.addEventListener('ended', nextInQueue);
    audio.addEventListener('error', () => { toast('مقدرناش نشغّل التسجيل'); nextInQueue(); });
  }
  return audio;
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

function nextInQueue() {
  qIndex++;
  if (qIndex >= queue.length) { stopAudio(); toast('خلصنا الأذكار'); return; }
  const i = queue[qIndex];
  const it = open.items[i];
  document.querySelectorAll('.dhikr').forEach(c => c.classList.remove('is-playing'));
  const card = document.querySelector(`.dhikr[data-i="${i}"]`);
  if (card) { card.classList.add('is-playing'); card.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  audio.src = it.a;
  audio.play().catch(() => toast('محتاج نت عشان تسمع'));
}

function stopAudio() {
  if (audio) { audio.pause(); audio.removeAttribute('src'); }
  document.querySelectorAll('.dhikr').forEach(c => c.classList.remove('is-playing'));
}

function arNum(n) { return String(n); }
function escapeHTML(s) { return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
