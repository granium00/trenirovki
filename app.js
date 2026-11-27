'use strict';

/* ==================== данные ==================== */

const STORAGE_KEY = 'trening-progress-v1';

const PALETTE = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308',
  '#84cc16', '#22c55e', '#10b981', '#14b8a6',
  '#06b6d4', '#0ea5e9', '#3b82f6', '#8b5cf6',
  '#a855f7', '#d946ef', '#ec4899', '#f43f5e'
];

const $ = (sel) => document.querySelector(sel);

const els = {
  listView: $('#view-list'),
  workoutView: $('#view-workout'),
  statsCard: $('#stats-card'),
  statTotal: $('#stat-total'),
  statMissed: $('#stat-missed'),
  statDays: $('#stat-days'),
  workoutList: $('#workout-list'),
  listHint: $('#list-hint'),
  workoutTitle: $('#workout-title'),
  historyList: $('#history-list'),
  statsRow: $('#stats-row'),
  fabAdd: $('#fab-add'),
  detailActions: $('#detail-actions'),
  btnBack: $('#btn-back'),
  btnDeleteWorkout: $('#btn-delete-workout'),
  btnAddSession: $('#btn-add-session'),
  modalWorkout: $('#modal-workout'),
  inputName: $('#input-name'),
  palette: $('#palette'),
  btnCancelWorkout: $('#btn-cancel-workout'),
  btnSaveWorkout: $('#btn-save-workout'),
  modalSession: $('#modal-session'),
  sessionDate: $('#session-date'),
  sessionSubtitle: $('#session-subtitle'),
  setInputs: Array.from(document.querySelectorAll('.set-input')),
  btnCancelSession: $('#btn-cancel-session'),
  btnSaveSession: $('#btn-save-session'),
  toast: $('#toast')
};

let state = { workouts: [] };
let selectedColor = PALETTE[0];
let currentWorkoutId = null;
let toastTimer = null;

/* ==================== хранение ==================== */

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.workouts)) return data;
    }
  } catch (e) { /* данные повреждены — начинаем заново */ }
  return { workouts: [] };
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) { /* приватный режим и т.п. */ }
}

/* ==================== утилиты ==================== */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function pad(n) { return String(n).padStart(2, '0'); }

function dateKey(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function dateLabel(d) {
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

function dateLabelFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dateLabel(new Date(y, m - 1, d));
}

function totalSets(entry) {
  return entry.sets.reduce((a, b) => a + b, 0);
}

function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return n + ' ' + one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' ' + few;
  return n + ' ' + many;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255);
}

function getWorkout() {
  return state.workouts.find((w) => w.id === currentWorkoutId) || null;
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

function statTile(label, value) {
  const div = document.createElement('div');
  div.className = 'stat';
  div.innerHTML = '<div class="stat-label"></div><div class="stat-value"></div>';
  div.querySelector('.stat-label').textContent = label;
  div.querySelector('.stat-value').textContent = value;
  return div;
}

/* ==================== статистика ==================== */

function diffDays(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((new Date(by, bm - 1, bd) - new Date(ay, am - 1, ad)) / 86400000);
}

function computeStats() {
  // уникальные дни, когда была хотя бы одна запись (по всем тренировкам)
  const days = new Set();
  state.workouts.forEach((w) => {
    w.history.forEach((h) => days.add(h.date));
  });
  const sorted = Array.from(days).sort();
  if (!sorted.length) return null;

  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  // пропущенные: между записями можно пропустить максимум 2 дня,
  // каждый день сверх этих двух — одна пропущенная тренировка
  let missed = 0;
  for (let i = 1; i < sorted.length; i++) {
    const gap = diffDays(sorted[i - 1], sorted[i]) - 1;
    if (gap > 2) missed += gap - 2;
  }
  // текущий период: от последней записи до сегодня
  const tailGap = diffDays(last, dateKey(new Date())) - 1;
  if (tailGap > 2) missed += tailGap - 2;

  return {
    total: sorted.length,
    missed: missed,
    days: diffDays(first, last) + 1
  };
}

function renderStats() {
  const s = computeStats();
  els.statsCard.classList.toggle('hidden', !s);
  if (!s) return;
  els.statTotal.textContent = s.total;
  els.statMissed.textContent = s.missed;
  els.statMissed.classList.toggle('good', s.missed === 0);
  els.statMissed.classList.toggle('bad', s.missed > 0);
  els.statDays.textContent = plural(s.days, 'день', 'дня', 'дней');
}

/* ==================== экраны ==================== */

function showList() {
  currentWorkoutId = null;
  els.workoutView.classList.remove('active');
  els.listView.classList.add('active');
  els.fabAdd.classList.remove('hidden');
  els.detailActions.classList.add('hidden');
  renderList();
}

function showWorkout(id) {
  currentWorkoutId = id;
  els.listView.classList.remove('active');
  els.workoutView.classList.add('active');
  els.fabAdd.classList.add('hidden');
  els.detailActions.classList.remove('hidden');
  renderHistory();
}

/* ==================== список тренировок ==================== */

function renderList() {
  renderStats();
  els.workoutList.innerHTML = '';
  els.listHint.classList.toggle('hidden', state.workouts.length === 0);

  if (!state.workouts.length) {
    els.workoutList.innerHTML =
      '<div class="empty">Пока нет тренировок.<br>Нажмите «+» внизу, чтобы добавить первую.</div>';
    return;
  }

  const sorted = [...state.workouts].sort((a, b) => a.createdAt - b.createdAt);

  sorted.forEach((w) => {
    const btn = document.createElement('button');
    btn.className = 'workout-btn';
    btn.style.setProperty('--c', w.color);
    btn.style.setProperty('--crgb', hexToRgb(w.color));
    btn.innerHTML = '<span class="workout-name"></span><span class="workout-meta"></span>';
    btn.querySelector('.workout-name').textContent = w.name;
    btn.querySelector('.workout-meta').textContent = w.history.length
      ? plural(w.history.length, 'запись', 'записи', 'записей')
      : 'нет записей';

    btn.addEventListener('click', () => showWorkout(w.id));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    addLongPress(btn, () => deleteWorkout(w.id));

    els.workoutList.appendChild(btn);
  });
}

/* ==================== история тренировки ==================== */

function renderHistory() {
  const w = getWorkout();
  if (!w) return;

  els.workoutTitle.textContent = w.name;
  els.workoutTitle.style.color = w.color;
  els.historyList.style.setProperty('--c', w.color);
  els.historyList.innerHTML = '';
  els.statsRow.innerHTML = '';

  const hist = [...w.history].sort((a, b) => b.date.localeCompare(a.date));

  if (!hist.length) {
    els.historyList.innerHTML =
      '<div class="empty">Пока пусто.<br>Нажмите «+ Добавить» внизу, чтобы записать подходы.</div>';
    return;
  }

  els.statsRow.appendChild(statTile('Записей', plural(hist.length, 'запись', 'записи', 'записей')));

  if (hist.length > 1) {
    const delta = totalSets(hist[0]) - totalSets(hist[1]);
    const value = delta === 0 ? 'Без изменений' : (delta > 0 ? '▲ +' : '▼ ') + delta + ' повт.';
    const tile = statTile('Прогресс', value);
    if (delta !== 0) tile.querySelector('.stat-value').classList.add(delta > 0 ? 'up' : 'down');
    els.statsRow.appendChild(tile);
  } else {
    els.statsRow.appendChild(statTile('Прогресс', 'Первая запись'));
  }

  hist.forEach((h) => {
    const el = document.createElement('div');
    el.className = 'entry';
    el.innerHTML =
      '<div class="entry-main">' +
        '<span class="entry-date"></span><span class="entry-reps"></span>' +
      '</div>' +
      '<div class="entry-total"></div>' +
      '<button class="entry-del" title="Удалить запись">✕</button>';
    el.querySelector('.entry-date').textContent = dateLabelFromKey(h.date) + ':';
    el.querySelector('.entry-reps').textContent = h.sets.join('-');
    el.querySelector('.entry-total').textContent = '∑ ' + totalSets(h);
    el.querySelector('.entry-del').addEventListener('click', () => deleteEntry(w.id, h.id));
    els.historyList.appendChild(el);
  });
}

/* ==================== удаление ==================== */

function deleteWorkout(id) {
  const w = state.workouts.find((x) => x.id === id);
  if (!w) return;
  if (!confirm('Удалить тренировку «' + w.name + '» и всю её историю?')) return;

  state.workouts = state.workouts.filter((x) => x.id !== id);
  save();
  if (currentWorkoutId === id) showList();
  else renderList();
  showToast('Тренировка удалена');
}

function deleteEntry(workoutId, entryId) {
  const w = state.workouts.find((x) => x.id === workoutId);
  if (!w) return;
  if (!confirm('Удалить эту запись?')) return;

  w.history = w.history.filter((h) => h.id !== entryId);
  save();
  renderHistory();
  renderList();
  showToast('Запись удалена');
}

/* ==================== модалки ==================== */

function openModal(m) { m.classList.add('open'); }
function closeModal(m) {
  m.classList.remove('open');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

/* ===== клавиатура на телефоне: поднимаем окно над клавиатурой ===== */

function measureKeyboard() {
  const vv = window.visualViewport;
  if (!vv || !vv.height) return;
  const offset = Math.max(0, Math.round(window.innerHeight - vv.height));
  document.documentElement.style.setProperty('--kb-offset', offset + 'px');
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', measureKeyboard);
  window.visualViewport.addEventListener('scroll', measureKeyboard);
  window.addEventListener('resize', measureKeyboard);
}

document.addEventListener('focusin', (e) => {
  if (e.target.matches('input')) setTimeout(measureKeyboard, 350);
});
document.addEventListener('focusout', () => setTimeout(measureKeyboard, 350));

function openWorkoutModal() {
  els.inputName.value = '';
  openModal(els.modalWorkout);
  setTimeout(() => els.inputName.focus(), 260);
}

function saveWorkout() {
  const name = els.inputName.value.trim();
  if (!name) {
    els.inputName.focus();
    showToast('Введите название тренировки');
    return;
  }
  state.workouts.push({
    id: uid(),
    name: name,
    color: selectedColor,
    history: [],
    createdAt: Date.now()
  });
  save();
  renderList();
  closeModal(els.modalWorkout);
  showToast('Тренировка «' + name + '» добавлена');
}

function openSessionModal() {
  const w = getWorkout();
  if (!w) return;

  const today = new Date();
  els.sessionDate.textContent = dateLabel(today);
  const hasToday = w.history.some((h) => h.date === dateKey(today));
  els.sessionSubtitle.textContent = hasToday
    ? 'Запись за сегодня уже есть — она будет заменена'
    : '4 подхода · пустые строки можно пропустить';

  els.setInputs.forEach((i) => { i.value = ''; });
  openModal(els.modalSession);
  setTimeout(() => els.setInputs[0].focus(), 260);
}

function saveSession() {
  const w = getWorkout();
  if (!w) return;

  const sets = els.setInputs
    .map((i) => i.value.trim())
    .filter((v) => v !== '')
    .map(Number);

  if (!sets.length) {
    showToast('Введите хотя бы одно число');
    return;
  }

  const today = new Date();
  const key = dateKey(today);

  // одна запись на день — заменяем существующую
  w.history = w.history.filter((h) => h.date !== key);
  w.history.push({ id: uid(), date: key, sets });

  save();
  closeModal(els.modalSession);
  renderHistory();
  showToast('Записано: ' + sets.join('-'));
}

/* ==================== палитра ==================== */

function renderPalette() {
  els.palette.innerHTML = '';
  PALETTE.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch' + (c === selectedColor ? ' selected' : '');
    b.style.background = c;
    b.addEventListener('click', () => {
      selectedColor = c;
      renderPalette();
    });
    els.palette.appendChild(b);
  });
}

/* ==================== долгое нажатие ==================== */

function addLongPress(el, fn) {
  let timer = null;
  let fired = false;

  const clear = () => { clearTimeout(timer); timer = null; };

  el.addEventListener('pointerdown', () => {
    fired = false;
    timer = setTimeout(() => { fired = true; fn(); }, 550);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => {
    el.addEventListener(ev, clear);
  });
  el.addEventListener('click', (e) => {
    if (fired) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
}

/* ==================== события ==================== */

els.fabAdd.addEventListener('click', openWorkoutModal);
els.btnBack.addEventListener('click', showList);
els.btnDeleteWorkout.addEventListener('click', () => {
  if (currentWorkoutId) deleteWorkout(currentWorkoutId);
});
els.btnAddSession.addEventListener('click', openSessionModal);

els.btnCancelWorkout.addEventListener('click', () => closeModal(els.modalWorkout));
els.btnSaveWorkout.addEventListener('click', saveWorkout);
els.btnCancelSession.addEventListener('click', () => closeModal(els.modalSession));
els.btnSaveSession.addEventListener('click', saveSession);

els.inputName.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') saveWorkout();
});

els.setInputs.forEach((input, idx) => {
  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D/g, '').slice(0, 3);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (idx < els.setInputs.length - 1) els.setInputs[idx + 1].focus();
      else saveSession();
    }
  });
});

[els.modalWorkout, els.modalSession].forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target === m) closeModal(m);
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal(els.modalWorkout);
    closeModal(els.modalSession);
  }
});

/* ==================== старт ==================== */

state = load();
renderPalette();
renderList();
