// User settings: defaults, persistence and change notifications.
import { store } from './storage.js';

export const DEFAULTS = {
  // --- test setup ---
  mode: 'time', // time | words | quote | zen | custom
  time: 30,
  words: 50,
  quote: 'medium', // short | medium | long | all
  punctuation: false,
  numbers: false,
  language: 'english',
  customText: 'The quick brown fox jumps over the lazy dog.',

  // --- behaviour ---
  difficulty: 'normal', // normal | expert | master
  stopOnError: 'off', // off | letter | word
  freedom: false,
  confidence: 'off', // off | on | max
  minWpm: 0,
  minAcc: 0,
  quickRestart: 'tab', // tab | esc | off
  blind: false,

  // --- caret ---
  caretStyle: 'line', // line | block | outline | underline
  smoothCaret: true,
  paceCaret: 'off', // off | pb | average | custom
  paceWpm: 60,

  // --- display ---
  highlight: 'letter', // letter | word
  liveSpeed: true,
  liveAcc: true,
  timerStyle: 'both', // off | text | bar | both
  showKeymap: false,
  keymapLayout: 'qwerty',
  focusMode: true,
  flipColors: false,
  font: 'JetBrains Mono',
  fontSize: 1.6,
  pageWidth: 'normal', // normal | wide | full
  funbox: [], // mirror | flip | blur

  // --- theme ---
  theme: 'wukong',
  customTheme: { bg: '#1a1210', main: '#f5b83d', sub: '#6e5a4a', text: '#f2e6d3', error: '#e8513d' },
  randomTheme: false,

  // --- sound ---
  soundVolume: 0, // 0 = off, 1..100
  soundStyle: 'click', // click | beep | pop | typewriter | nk
  errorSound: true,
};

class Config {
  constructor() {
    this.data = { ...DEFAULTS, ...this._load() };
    this.subs = new Set();
  }

  _load() {
    const saved = store.get('config', {});
    const out = {};
    for (const [k, v] of Object.entries(saved || {})) {
      if (!(k in DEFAULTS)) continue;
      const d = DEFAULTS[k];
      if (Array.isArray(d) ? Array.isArray(v) : typeof v === typeof d) out[k] = v;
    }
    return out;
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.patch({ [key]: value });
  }

  patch(obj) {
    const changed = [];
    for (const [k, v] of Object.entries(obj)) {
      if (!(k in DEFAULTS)) continue;
      if (JSON.stringify(this.data[k]) === JSON.stringify(v)) continue;
      this.data[k] = v;
      changed.push(k);
    }
    if (!changed.length) return;
    store.set('config', this.data);
    for (const fn of [...this.subs]) fn(changed, this.data);
  }

  reset() {
    this.patch({ ...DEFAULTS });
  }

  /** Subscribe to changes. Returns an unsubscribe function. */
  on(fn) {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }
}

export const config = new Config();
