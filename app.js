(() => {
  'use strict';

  const STORAGE_KEY = 'pulso_app_state_v1';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 98;
  const MINI_RING_CIRCUMFERENCE = 2 * Math.PI * 18;

  const DEFAULT_MODES = {
    focus: 25,
    short: 5,
    long: 15,
  };

  const defaultState = {
    tasks: [
      { id: 't1', text: 'Definir las 3 prioridades clave de hoy', priority: 'alta', done: false },
      { id: 't2', text: 'Completar una sesión de enfoque de 25 minutos', priority: 'media', done: false },
      { id: 't3', text: 'Revisar el icono y probar la aplicación Tesi', priority: 'baja', done: true },
    ],
    notes: [
      {
        id: 'n1',
        title: 'Bienvenido a Tesi',
        body: 'Usa la pestaña Enfoque para vincular cualquier tarea al temporizador Pomodoro. Todo se guarda en tu navegador.',
        color: 'teal',
        pinned: true,
        updatedAt: Date.now(),
      },
    ],
    sessions: 0,
    focusedMinutes: 0,
    theme: null,
    activeTaskId: 't1',
  };

  let state = loadState();
  let taskFilter = 'all';
  let noteColor = 'teal';
  let noteQuery = '';
  let timerMode = 'focus';
  let customMinutes = { ...DEFAULT_MODES };
  let remainingSeconds = customMinutes.focus * 60;
  let totalSeconds = remainingSeconds;
  let timerInterval = null;
  let deferredPrompt = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return { ...structuredClone(defaultState), ...parsed };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }

  function uid(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function playChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.6);
      });
    } catch {
      // audio blocked
    }
  }

  // Splash
  function runSplash(duration = 620) {
    const splash = document.getElementById('splash');
    splash.classList.remove('hidden');
    setTimeout(() => splash.classList.add('hidden'), duration);
  }

  // Theme
  function applyTheme(theme) {
    if (theme === 'dark' || theme === 'light') {
      document.documentElement.setAttribute('data-theme', theme);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    const isDark =
      theme === 'dark' ||
      (!theme && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const icon = document.getElementById('theme-icon');
    icon.innerHTML = isDark
      ? '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>'
      : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
  }

  // Tabs
  function switchTab(panelId) {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const active = btn.dataset.panel === panelId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === panelId);
    });
  }

  // Tasks
  function renderTasks() {
    const list = document.getElementById('task-list');
    const empty = document.getElementById('tasks-empty');
    const doneCount = state.tasks.filter((t) => t.done).length;
    const total = state.tasks.length;
    const pendingCount = total - doneCount;

    document.getElementById('tasks-count').textContent = pendingCount;
    document.getElementById('tasks-summary-sub').textContent = `${doneCount} de ${total} completadas`;
    document.getElementById('clear-completed-btn').disabled = doneCount === 0;

    const pct = total === 0 ? 0 : doneCount / total;
    document.getElementById('tasks-ring').style.strokeDashoffset = String(MINI_RING_CIRCUMFERENCE * (1 - pct));

    const filtered = state.tasks.filter((t) => {
      if (taskFilter === 'pending') return !t.done;
      if (taskFilter === 'done') return t.done;
      return true;
    });

    if (filtered.length === 0) {
      list.innerHTML = '';
      empty.style.display = 'block';
    } else {
      empty.style.display = 'none';
      list.innerHTML = filtered
        .map(
          (t) => `
          <li class="task-item ${t.done ? 'done' : ''}" data-id="${t.id}">
            <button type="button" class="check-btn" data-action="toggle" aria-label="${t.done ? 'Marcar pendiente' : 'Marcar completada'}">
              ${t.done ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
            </button>
            <div class="task-content">
              <span class="priority-dot priority-${t.priority}" title="Prioridad ${t.priority}"></span>
              <span class="task-text">${escapeHtml(t.text)}</span>
            </div>
            <div class="task-actions">
              ${!t.done ? `<button type="button" class="row-btn" data-action="focus" title="Enfocar con temporizador">Enfocar</button>` : ''}
              <button type="button" class="row-btn danger" data-action="delete" aria-label="Eliminar tarea">×</button>
            </div>
          </li>
        `
        )
        .join('');
    }

    renderFocusTaskSelect();
  }

  function renderFocusTaskSelect() {
    const select = document.getElementById('focus-task-select');
    const pending = state.tasks.filter((t) => !t.done);
    if (pending.length === 0) {
      select.innerHTML = '<option value="">Sin tareas pendientes</option>';
      return;
    }
    if (!pending.some((t) => t.id === state.activeTaskId)) {
      state.activeTaskId = pending[0].id;
    }
    select.innerHTML = pending
      .map(
        (t) => `<option value="${t.id}" ${t.id === state.activeTaskId ? 'selected' : ''}>${escapeHtml(t.text)}</option>`
      )
      .join('');
  }

  // Timer
  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function updateTimerUI() {
    document.getElementById('timer-display').textContent = formatTime(remainingSeconds);
    const progress = totalSeconds > 0 ? 1 - remainingSeconds / totalSeconds : 0;
    document.getElementById('timer-progress').style.strokeDashoffset = String(RING_CIRCUMFERENCE * progress);
    const running = Boolean(timerInterval);
    document.getElementById('timer-toggle-btn').textContent = running ? 'Pausar' : 'Iniciar';
    document.getElementById('timer-dot').classList.toggle('active', running);
    document.getElementById('timer-status-text').textContent = running
      ? timerMode === 'focus'
        ? 'Enfocando'
        : 'Descansando'
      : remainingSeconds === 0
        ? 'Completado'
        : 'Listo';
    document.getElementById('sessions-stat').textContent = `${state.sessions} ${state.sessions === 1 ? 'sesión completada' : 'sesiones completadas'}`;
    document.getElementById('minutes-stat').textContent = `${state.focusedMinutes} min enfocados`;
    document.getElementById('timer-minus-btn').disabled = running;
    document.getElementById('timer-plus-btn').disabled = running;
  }

  function setTimerMode(mode) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerMode = mode;
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    totalSeconds = customMinutes[mode] * 60;
    remainingSeconds = totalSeconds;
    updateTimerUI();
  }

  function toggleTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
      updateTimerUI();
      return;
    }
    if (remainingSeconds <= 0) {
      remainingSeconds = totalSeconds;
    }
    timerInterval = setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        clearInterval(timerInterval);
        timerInterval = null;
        playChime();
        if (timerMode === 'focus') {
          state.sessions += 1;
          state.focusedMinutes += customMinutes.focus;
          saveState();
          showToast('¡Sesión de enfoque completada!');
        } else {
          showToast('Descanso terminado');
        }
      }
      updateTimerUI();
    }, 1000);
    updateTimerUI();
  }

  // Notes
  function dotColorVar(color) {
    if (color === 'coral') return 'var(--coral)';
    if (color === 'amber') return 'var(--amber)';
    return 'var(--primary)';
  }

  function renderNotes() {
    const grid = document.getElementById('notes-grid');
    const empty = document.getElementById('notes-empty');
    document.getElementById('notes-count').textContent = state.notes.length;

    const q = noteQuery.trim().toLowerCase();
    const filtered = state.notes
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

    if (filtered.length === 0) {
      grid.innerHTML = '';
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';
    grid.innerHTML = filtered
      .map(
        (n) => `
        <article class="note-item" data-id="${n.id}">
          <div class="note-head">
            <h3 class="note-title">
              <span class="priority-dot" style="background:${dotColorVar(n.color)}"></span>
              ${escapeHtml(n.title || 'Sin título')}
            </h3>
            <button type="button" class="row-btn" data-action="pin" title="${n.pinned ? 'Desfijar' : 'Fijar'}" style="color:${n.pinned ? 'var(--primary)' : 'var(--text-muted)'}">
              ${n.pinned ? 'Fijada' : 'Fijar'}
            </button>
          </div>
          <p class="note-body">${escapeHtml(n.body)}</p>
          <div class="note-foot">
            <span>${new Date(n.updatedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>
            <button type="button" class="row-btn danger" data-action="delete-note" aria-label="Eliminar nota">Eliminar</button>
          </div>
        </article>
      `
      )
      .join('');
  }

  // Event wiring
  document.addEventListener('DOMContentLoaded', () => {
    const today = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
    document.getElementById('today-label').textContent = today;

    applyTheme(state.theme);
    renderTasks();
    renderNotes();
    updateTimerUI();
    runSplash(600);

    // Register SW
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    // Install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      document.getElementById('install-btn').style.display = 'inline-flex';
    });

    document.getElementById('install-btn').addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      document.getElementById('install-btn').style.display = 'none';
    });

    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.panel));
    });

    // Theme toggle
    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      const currentlyDark =
        state.theme === 'dark' ||
        (!state.theme && window.matchMedia('(prefers-color-scheme: dark)').matches);
      state.theme = currentlyDark ? 'light' : 'dark';
      saveState();
      applyTheme(state.theme);
    });

    // Modal
    const modal = document.getElementById('info-modal');
    document.getElementById('brand-info-btn').addEventListener('click', () => modal.classList.add('open'));
    document.getElementById('modal-close-btn').addEventListener('click', () => modal.classList.remove('open'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });
    document.getElementById('replay-splash-btn').addEventListener('click', () => {
      modal.classList.remove('open');
      runSplash(750);
    });

    // Task form
    document.getElementById('task-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('task-input');
      const priority = document.getElementById('task-priority').value;
      const text = input.value.trim();
      if (!text) return;
      state.tasks.unshift({ id: uid('t'), text, priority, done: false });
      input.value = '';
      saveState();
      renderTasks();
      showToast('Tarea añadida');
    });

    document.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        taskFilter = pill.dataset.filter;
        document.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p === pill));
        renderTasks();
      });
    });

    document.getElementById('clear-completed-btn').addEventListener('click', () => {
      state.tasks = state.tasks.filter((t) => !t.done);
      saveState();
      renderTasks();
      showToast('Completadas eliminadas');
    });

    document.getElementById('task-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const item = btn.closest('.task-item');
      const id = item?.dataset.id;
      if (!id) return;
      const action = btn.dataset.action;
      if (action === 'toggle') {
        const task = state.tasks.find((t) => t.id === id);
        if (task) task.done = !task.done;
      } else if (action === 'delete') {
        state.tasks = state.tasks.filter((t) => t.id !== id);
      } else if (action === 'focus') {
        state.activeTaskId = id;
        saveState();
        renderFocusTaskSelect();
        switchTab('panel-focus');
        setTimerMode('focus');
        showToast('Tarea vinculada al temporizador');
        return;
      }
      saveState();
      renderTasks();
    });

    // Timer events
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTimerMode(btn.dataset.mode));
    });
    document.getElementById('timer-toggle-btn').addEventListener('click', toggleTimer);
    document.getElementById('timer-reset-btn').addEventListener('click', () => setTimerMode(timerMode));
    document.getElementById('timer-minus-btn').addEventListener('click', () => {
      if (timerInterval) return;
      customMinutes[timerMode] = Math.max(5, customMinutes[timerMode] - 5);
      setTimerMode(timerMode);
    });
    document.getElementById('timer-plus-btn').addEventListener('click', () => {
      if (timerInterval) return;
      customMinutes[timerMode] = Math.min(90, customMinutes[timerMode] + 5);
      setTimerMode(timerMode);
    });
    document.getElementById('focus-task-select').addEventListener('change', (e) => {
      state.activeTaskId = e.target.value;
      saveState();
    });

    // Notes events
    document.querySelectorAll('.color-dot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        noteColor = btn.dataset.color;
        document.querySelectorAll('.color-dot-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('note-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const titleEl = document.getElementById('note-title');
      const bodyEl = document.getElementById('note-body');
      const title = titleEl.value.trim();
      const body = bodyEl.value.trim();
      if (!title && !body) return;
      state.notes.unshift({
        id: uid('n'),
        title: title || 'Nota rápida',
        body,
        color: noteColor,
        pinned: false,
        updatedAt: Date.now(),
      });
      titleEl.value = '';
      bodyEl.value = '';
      saveState();
      renderNotes();
      showToast('Nota guardada');
    });

    document.getElementById('notes-search').addEventListener('input', (e) => {
      noteQuery = e.target.value;
      renderNotes();
    });

    document.getElementById('notes-grid').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const card = btn.closest('.note-item');
      const id = card?.dataset.id;
      if (!id) return;
      if (btn.dataset.action === 'pin') {
        const note = state.notes.find((n) => n.id === id);
        if (note) note.pinned = !note.pinned;
      } else if (btn.dataset.action === 'delete-note') {
        state.notes = state.notes.filter((n) => n.id !== id);
        showToast('Nota eliminada');
      }
      saveState();
      renderNotes();
    });
  });
})();
