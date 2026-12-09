// On-screen keyboard: highlights the next key and flashes what you press.
import { esc } from '../core/util.js';

export const LAYOUTS = {
  qwerty: ['`1234567890-=', 'qwertyuiop[]\\', "asdfghjkl;'", 'zxcvbnm,./'],
  dvorak: ['`1234567890[]', "',.pyfgcrl/=\\", 'aoeuidhtns-', ';qjkxbmwvz'],
  colemak: ['`1234567890-=', 'qwfpgjluy;[]\\', "arstdhneio'", 'zxcvbkm,./'],
};

const SHIFTED = {
  '~': '`', '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  _: '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
};

const INDENT = [0, 0.5, 0.75, 1.25]; // row offsets in key widths

export class Keymap {
  constructor(root) {
    this.root = root;
    this.keys = new Map();
    this.layout = 'qwerty';
    this.nextEls = [];
    this.render();
  }

  setLayout(name) {
    if (!LAYOUTS[name] || name === this.layout) return;
    this.layout = name;
    this.render();
  }

  render() {
    this.keys.clear();
    const rows = LAYOUTS[this.layout];
    let h = '<div class="km">';
    rows.forEach((row, ri) => {
      h += `<div class="km-row" style="margin-left:calc(${INDENT[ri]} * var(--ku))">`;
      if (ri === 3) h += '<div class="key wide" data-k="shift"><span>shift</span></div>';
      for (const ch of row) h += `<div class="key" data-k="${esc(ch)}"><span>${esc(ch)}</span></div>`;
      if (ri === 3) h += '<div class="key wide" data-k="shift"><span>shift</span></div>';
      h += '</div>';
    });
    h += '<div class="km-row" style="justify-content:center"><div class="key space" data-k=" "><span></span></div></div></div>';
    this.root.innerHTML = h;
    this.root.querySelectorAll('.key').forEach((k) => {
      const key = k.dataset.k;
      if (key === 'shift') {
        if (!this.keys.has('shift')) this.keys.set('shift', []);
        this.keys.get('shift').push(k);
      } else this.keys.set(key, [k]);
    });
  }

  /** Elements that need to be pressed to type this character. */
  _elsFor(ch) {
    if (ch == null) return [];
    if (ch === ' ') return this.keys.get(' ') || [];
    let base = ch;
    let shift = false;
    if (ch.length === 1 && ch !== ch.toLowerCase()) {
      base = ch.toLowerCase();
      shift = true;
    } else if (SHIFTED[ch]) {
      base = SHIFTED[ch];
      shift = true;
    }
    const out = [...(this.keys.get(base) || [])];
    if (shift) out.push(...(this.keys.get('shift') || []));
    return out;
  }

  highlight(ch) {
    for (const e of this.nextEls) e.classList.remove('next');
    this.nextEls = this._elsFor(ch);
    for (const e of this.nextEls) e.classList.add('next');
  }

  flash(ch, ok) {
    for (const e of this._elsFor(ch)) {
      const cls = ok ? 'hit' : 'miss';
      e.classList.remove('hit', 'miss');
      void e.offsetWidth; // restart the animation
      e.classList.add(cls);
      setTimeout(() => e.classList.remove(cls), 220);
    }
  }

  /** Colour each key: map of char -> css colour (used by the stats page). */
  setHeat(colors, titles = {}) {
    for (const [ch, els] of this.keys) {
      if (ch === 'shift') continue;
      for (const e of els) {
        e.style.background = colors[ch] || '';
        e.style.color = colors[ch] ? 'var(--bg)' : '';
        e.title = titles[ch] || '';
      }
    }
  }
}
