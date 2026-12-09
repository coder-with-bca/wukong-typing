// Wukong Typing UI. Original code, zero dependencies.
import { MODES, TypingSession, generateWords } from './engine.js';
import { WORDS } from './words.js';

const $ = (id) => document.getElementById(id);

const els = {
  test: $('test'),
  wordsWrap: $('words-wrap'),
  words: $('words'),
  caret: $('caret'),
  hudTimer: $('hud-timer'),
  hudWpm: $('hud-wpm'),
  hudAcc: $('hud-acc'),
  results: $('results'),
  resultWpm: $('result-wpm'),
  resultAcc: $('result-acc'),
  resultRaw: $('result-raw'),
  resultConsistency: $('result-consistency'),
  resultChars: $('result-chars'),
  resultTime: $('result-time'),
  pbBadge: $('pb-badge'),
  chart: $('chart'),
  nextButton: $('next-button'),
  restartButton: $('restart-button'),
  palette: $('palette'),
  paletteInput: $('palette-input'),
  paletteList: $('palette-list'),
  paletteButton: $('palette-button'),
  valueButtons: $('value-buttons'),
  pbLine: $('pb-line'),
};

const STORAGE = {
  config: 'wukong.config',
  pb: 'wukong.pb',
  history: 'wukong.history',
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode etc. */
  }
}

let config = loadJSON(STORAGE.config, { mode: 'time', value: 30, theme: 'wukong' });
if (!MODES[config.mode] || !MODES[config.mode].includes(config.value)) {
  config = { mode: 'time', value: 30, theme: config.theme || 'wukong' };
}

let session = null;
let timerId = null;
let lastSampleSecond = -1;
let wordSpans = []; // per word: array of letter spans
let lineShift = 0;

/* ---------- rendering ---------- */

function buildWordSpans() {
  els.words.innerHTML = '';
  wordSpans = [];
  const frag = document.createDocumentFragment();
  session.words.forEach((word, i) => {
    const wordEl = document.createElement('div');
    wordEl.className = 'word';
    const letters = [];
    for (const ch of word) {
      const s = document.createElement('span');
      s.className = 'letter';
      s.textContent = ch;
      wordEl.appendChild(s);
      letters.push(s);
    }
    frag.appendChild(wordEl);
    wordSpans.push({ el: wordEl, letters, extraSpans: [] });
  });
  els.words.appendChild(frag);
  els.words.style.transform = 'translateY(0)';
  lineShift = 0;
}

function appendWordSpans(fromIndex) {
  const frag = document.createDocumentFragment();
  for (let i = fromIndex; i < session.words.length; i++) {
    const wordEl = document.createElement('div');
    wordEl.className = 'word';
    const letters = [];
    for (const ch of session.words[i]) {
      const s = document.createElement('span');
      s.className = 'letter';
      s.textContent = ch;
      wordEl.appendChild(s);
      letters.push(s);
    }
    frag.appendChild(wordEl);
    wordSpans.push({ el: wordEl, letters, extraSpans: [] });
  }
  els.words.appendChild(frag);
}

function renderWord(i) {
  const target = session.words[i];
  const typed = session.typed[i] || '';
  const span = wordSpans[i];
  if (!span) return;

  // remove extra letter spans from a previous render
  for (const s of span.extraSpans) s.remove();
  span.extraSpans = [];

  for (let j = 0; j < span.letters.length; j++) {
    const el = span.letters[j];
    el.classList.remove('correct', 'incorrect');
    if (j < typed.length) {
      el.classList.add(typed[j] === target[j] ? 'correct' : 'incorrect');
    }
  }
  for (let j = target.length; j < typed.length; j++) {
    const s = document.createElement('span');
    s.className = 'letter extra';
    s.textContent = typed[j];
    span.el.appendChild(s);
    span.extraSpans.push(s);
  }
  span.el.classList.toggle('error', i < session.wordIndex && typed !== target);
}

function renderActive() {
  wordSpans.forEach((span, i) => {
    span.el.classList.toggle('active', i === session.wordIndex);
  });
}

function positionCaret() {
  const wrapRect = els.wordsWrap.getBoundingClientRect();
  const span = wordSpans[session.wordIndex];
  if (!span) return;
  const typedLen = (session.typed[session.wordIndex] || '').length;
  let anchor;
  let after = false;
  if (typedLen === 0) {
    anchor = span.letters[0];
  } else if (typedLen < span.letters.length) {
    anchor = span.letters[typedLen];
  } else {
    const extras = span.extraSpans;
    anchor = extras.length > 0 ? extras[extras.length - 1] : span.letters[span.letters.length - 1];
    after = true;
  }
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  els.caret.style.left = `${(after ? r.right : r.left) - wrapRect.left}px`;
  els.caret.style.top = `${r.top - wrapRect.top + lineShift * 0}px`;
}

function lineHeight() {
  const first = wordSpans[0];
  return first ? first.el.getBoundingClientRect().height : 60;
}

function scrollIfNeeded() {
  const span = wordSpans[session.wordIndex];
  if (!span) return;
  const top = span.el.offsetTop;
  const lh = lineHeight();
  const targetShift = Math.max(0, top - lh);
  if (targetShift !== lineShift) {
    lineShift = targetShift;
    els.words.style.transform = `translateY(${-lineShift}px)`;
  }
}

function renderCurrentAndPrevious() {
  renderWord(session.wordIndex);
  if (session.wordIndex > 0) renderWord(session.wordIndex - 1);
  renderActive();
  scrollIfNeeded();
  positionCaret();
}

/* ---------- HUD ---------- */

function updateHud() {
  const now = Date.now();
  if (config.mode === 'time') {
    const remaining = session.remainingMs(now);
    els.hudTimer.textContent = `${Math.ceil(remaining / 1000)}`;
  } else {
    els.hudTimer.textContent = `${Math.min(session.wordIndex + (session.finished ? 0 : 1), session.words.length)}/${session.words.length}`;
  }
  const s = session.stats(now);
  els.hudWpm.textContent = `wpm ${Math.round(s.wpm)}`;
  els.hudAcc.textContent = `acc ${Math.round(s.accuracy)}%`;
}

/* ---------- test lifecycle ---------- */

function newTest() {
  stopTimer();
  const count = config.mode === 'words' ? config.value : 200;
  const words = generateWords(WORDS, count);
  session = new TypingSession({ mode: config.mode, value: config.value, words });
  lastSampleSecond = -1;
  buildWordSpans();
  renderActive();
  updateHud();
  els.results.classList.add('hidden');
  els.test.classList.remove('hidden');
  requestAnimationFrame(positionCaret);
  els.wordsWrap.focus();
}

function startTimer() {
  stopTimer();
  timerId = setInterval(() => {
    if (!session || !session.started) return;
    const now = Date.now();
    if (session.mode === 'time') {
      const second = Math.floor(session.elapsedMs(now) / 1000);
      if (second !== lastSampleSecond) {
        lastSampleSecond = second;
        session.recordSample(now);
      }
      // keep enough words ahead of the typist
      if (session.wordIndex > session.words.length - 60) {
        const before = session.words.length;
        session.addWords(generateWords(WORDS, 100));
        appendWordSpans(before);
      }
      if (session.remainingMs(now) <= 0) {
        session.finish(now);
        showResults();
        return;
      }
    } else {
      session.recordSample(now);
    }
    updateHud();
  }, 200);
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function showResults() {
  stopTimer();
  const r = session.results();

  // history + personal best
  const history = loadJSON(STORAGE.history, []);
  history.push(r);
  saveJSON(STORAGE.history, history.slice(-200));

  const pb = loadJSON(STORAGE.pb, {});
  const key = `${r.mode}:${r.value}`;
  const isPb = !pb[key] || r.wpm > pb[key];
  if (isPb) {
    pb[key] = r.wpm;
    saveJSON(STORAGE.pb, pb);
  }

  els.resultWpm.textContent = `${r.wpm}`;
  els.resultAcc.textContent = `${r.accuracy}%`;
  els.resultRaw.textContent = `${r.raw}`;
  els.resultConsistency.textContent = `${r.consistency}%`;
  const c = r.characters;
  els.resultChars.textContent = `${c.correct}/${c.incorrect}/${c.extra}/${c.missed}`;
  els.resultTime.textContent = `${Math.round(r.durationMs / 1000)}s`;
  els.pbBadge.classList.toggle('hidden', !isPb);

  drawChart(session.samples);

  els.test.classList.add('hidden');
  els.results.classList.remove('hidden');
  updatePbLine();
  els.nextButton.focus();
}

function updatePbLine() {
  const pb = loadJSON(STORAGE.pb, {});
  const parts = [];
  for (const mode of Object.keys(MODES)) {
    for (const value of MODES[mode]) {
      if (pb[`${mode}:${value}`]) parts.push(`${mode} ${value}: ${pb[`${mode}:${value}`]} wpm`);
    }
  }
  els.pbLine.textContent = parts.length ? `personal bests - ${parts.join(' | ')}` : '';
}

/* ---------- chart ---------- */

function drawChart(samples) {
  const canvas = els.chart;
  const ctx = canvas.getContext('2d');
  const css = getComputedStyle(document.body);
  const main = css.getPropertyValue('--main').trim() || '#e2b714';
  const sub = css.getPropertyValue('--sub').trim() || '#888';
  const text = css.getPropertyValue('--text').trim() || '#ddd';

  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const data = samples.length >= 2 ? samples : [0, 0];
  const max = Math.max(10, ...data) * 1.15;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  // grid lines
  ctx.strokeStyle = sub;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  ctx.font = '12px monospace';
  ctx.fillStyle = text;
  ctx.globalAlpha = 0.8;
  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const v = (max / steps) * i;
    const y = padT + plotH - (plotH * i) / steps;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(W - padR, y);
    ctx.stroke();
    ctx.fillText(`${Math.round(v)}`, 6, y + 4);
  }
  ctx.globalAlpha = 1;

  // line
  ctx.strokeStyle = main;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  data.forEach((v, i) => {
    const x = padL + (plotW * i) / (data.length - 1);
    const y = padT + plotH - (plotH * v) / max;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // x labels (seconds)
  ctx.fillStyle = sub;
  const last = data.length - 1;
  ctx.fillText('0s', padL, H - 8);
  ctx.fillText(`${last}s`, W - padR - 30, H - 8);
}

/* ---------- config bar ---------- */

function renderConfigBar() {
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === config.mode);
  });
  document.querySelectorAll('[data-theme-name]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themeName === config.theme);
  });
  els.valueButtons.innerHTML = '';
  for (const v of MODES[config.mode]) {
    const btn = document.createElement('button');
    btn.className = 'config-button';
    btn.textContent = `${v}`;
    btn.dataset.value = `${v}`;
    btn.classList.toggle('active', v === config.value);
    btn.addEventListener('click', () => {
      config.value = v;
      persistConfig();
      renderConfigBar();
      newTest();
    });
    els.valueButtons.appendChild(btn);
  }
  document.body.dataset.theme = config.theme;
}

function persistConfig() {
  saveJSON(STORAGE.config, config);
}

document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    config.mode = btn.dataset.mode;
    if (!MODES[config.mode].includes(config.value)) {
      config.value = MODES[config.mode][1];
    }
    persistConfig();
    renderConfigBar();
    newTest();
  });
});

document.querySelectorAll('[data-theme-name]').forEach((btn) => {
  btn.addEventListener('click', () => {
    config.theme = btn.dataset.themeName;
    persistConfig();
    renderConfigBar();
  });
});

/* ---------- command palette ---------- */

const COMMANDS = [];
for (const v of MODES.time) COMMANDS.push({ name: `time ${v}`, run: () => setMode('time', v) });
for (const v of MODES.words) COMMANDS.push({ name: `words ${v}`, run: () => setMode('words', v) });
for (const t of ['wukong', 'jade', 'dawn', 'rose']) {
  COMMANDS.push({
    name: `theme ${t}`,
    run: () => {
      config.theme = t;
      persistConfig();
      renderConfigBar();
    },
  });
}
COMMANDS.push({ name: 'restart test', run: () => newTest() });
COMMANDS.push({
  name: 'clear history and personal bests',
  run: () => {
    localStorage.removeItem(STORAGE.history);
    localStorage.removeItem(STORAGE.pb);
    updatePbLine();
  },
});

function setMode(mode, value) {
  config.mode = mode;
  config.value = value;
  persistConfig();
  renderConfigBar();
  newTest();
}

let paletteIndex = 0;
let paletteMatches = [];

function openPalette() {
  els.palette.classList.remove('hidden');
  els.paletteInput.value = '';
  filterPalette('');
  els.paletteInput.focus();
}

function closePalette() {
  els.palette.classList.add('hidden');
  els.wordsWrap.focus();
}

function filterPalette(query) {
  const q = query.trim().toLowerCase();
  paletteMatches = COMMANDS.filter((c) => c.name.includes(q));
  paletteIndex = 0;
  els.paletteList.innerHTML = '';
  paletteMatches.forEach((cmd, i) => {
    const li = document.createElement('li');
    li.textContent = cmd.name;
    li.classList.toggle('selected', i === paletteIndex);
    li.addEventListener('click', () => {
      cmd.run();
      closePalette();
    });
    els.paletteList.appendChild(li);
  });
}

els.paletteInput.addEventListener('input', () => filterPalette(els.paletteInput.value));
els.paletteInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    paletteIndex = (paletteIndex + delta + paletteMatches.length) % Math.max(1, paletteMatches.length);
    els.paletteList.querySelectorAll('li').forEach((li, i) => {
      li.classList.toggle('selected', i === paletteIndex);
    });
  } else if (e.key === 'Enter') {
    const cmd = paletteMatches[paletteIndex];
    if (cmd) cmd.run();
    closePalette();
  } else if (e.key === 'Escape') {
    closePalette();
  }
});
els.palette.addEventListener('click', (e) => {
  if (e.target === els.palette) closePalette();
});
els.paletteButton.addEventListener('click', openPalette);

/* ---------- input ---------- */

function paletteOpen() {
  return !els.palette.classList.contains('hidden');
}

window.addEventListener('keydown', (e) => {
  if (paletteOpen()) return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
    return;
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    newTest();
    return;
  }
  if (e.key === 'Escape') {
    openPalette();
    return;
  }
  if (!session || session.finished) return;
  if (els.results.classList.contains('hidden') === false) return;

  if (e.key === 'Backspace') {
    e.preventDefault();
    session.backspace();
    renderCurrentAndPrevious();
    updateHud();
    return;
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    const wasStarted = session.started;
    session.typeChar(e.key);
    if (!wasStarted && session.started) startTimer();
    renderCurrentAndPrevious();
    updateHud();
    if (session.finished) showResults();
  }
});

els.wordsWrap.addEventListener('click', () => els.wordsWrap.focus());
els.restartButton.addEventListener('click', () => newTest());
els.nextButton.addEventListener('click', () => newTest());
window.addEventListener('resize', () => positionCaret());

/* ---------- boot ---------- */

renderConfigBar();
updatePbLine();
newTest();
