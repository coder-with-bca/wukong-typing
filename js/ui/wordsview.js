// Renders the words, the caret and the line scrolling for a TypingTest.
// Used by the live test and by the replay on the results page.
import { esc } from '../core/util.js';

export class WordsView {
  constructor(root) {
    this.root = root;
    root.innerHTML = '<div class="words-inner"><div class="caret"></div><div class="caret pace" hidden></div></div>';
    this.inner = root.firstElementChild;
    this.caret = this.inner.children[0];
    this.pace = this.inner.children[1];
    this.nodes = [];
    this.engine = null;
    this.scroll = 0;
    this.last = 0;
    this.blind = false;
  }

  mount(engine, { blind = false } = {}) {
    this.engine = engine;
    this.blind = blind;
    this.scroll = 0;
    this.last = 0;
    for (const n of this.nodes) n.remove();
    this.nodes = [];
    this.inner.style.transform = 'translateY(0)';
    this.pace.hidden = true;
    this.sync();
    this._render(0);
    this.place();
  }

  /** Re-render every word (after toggling blind mode, for example). */
  refreshAll(blind = this.blind) {
    this.blind = blind;
    for (let i = 0; i < this.nodes.length; i++) this._render(i);
    this.place();
  }

  /** Make the DOM match engine.words (time mode adds words, zen mode adds/removes). */
  sync() {
    const words = this.engine.words;
    while (this.nodes.length > words.length) this.nodes.pop().remove();
    if (this.nodes.length === words.length) return;
    const frag = document.createDocumentFragment();
    for (let i = this.nodes.length; i < words.length; i++) {
      const d = document.createElement('div');
      d.className = 'word';
      d.innerHTML = this._letters(i);
      frag.appendChild(d);
      this.nodes.push(d);
    }
    this.inner.appendChild(frag);
  }

  _letters(i) {
    const e = this.engine;
    const w = e.words[i] ?? '';
    const t = e.typed[i] ?? '';
    const closed = i < e.wordIndex;
    let h = '';
    for (let j = 0; j < w.length; j++) {
      const ch = esc(w[j]);
      if (j < t.length) h += `<span class="l ${t[j] === w[j] || this.blind ? 'c' : 'x'}">${ch}</span>`;
      else h += `<span class="l${closed && !this.blind ? ' m' : ''}">${ch}</span>`;
    }
    if (!this.blind) for (let j = w.length; j < t.length; j++) h += `<span class="l e">${esc(t[j])}</span>`;
    return h;
  }

  _render(i) {
    const node = this.nodes[i];
    if (!node) return;
    const e = this.engine;
    const t = e.typed[i] ?? '';
    const closed = i < e.wordIndex;
    node.innerHTML = this._letters(i);
    let cls = 'word';
    if (i === e.wordIndex) cls += ' active';
    if (closed) {
      cls += ' typed';
      if (!this.blind && e.kind !== 'zen' && t !== e.words[i]) cls += ' err';
    }
    node.className = cls;
  }

  /** Call after every engine event. */
  update() {
    this.sync();
    const i = this.engine.wordIndex;
    for (const k of new Set([this.last, i - 1, i, i + 1])) if (k >= 0 && k < this.nodes.length) this._render(k);
    this.last = i;
    this.place();
  }

  place() {
    const e = this.engine;
    const node = this.nodes[e.wordIndex];
    if (!node) return;
    const t = e.typed[e.wordIndex] ?? '';
    const kids = node.children;
    let x;
    let w;
    const next = kids[t.length];
    if (next) {
      x = next.offsetLeft;
      w = next.offsetWidth;
    } else if (kids.length) {
      const p = kids[kids.length - 1];
      x = p.offsetLeft + p.offsetWidth;
      w = p.offsetWidth;
    } else {
      x = node.offsetLeft;
      w = 10;
    }
    const lh = node.offsetHeight || 1;
    const top = node.offsetTop;
    if (top >= this.scroll + lh * 2 - 2) this.scroll = top - lh;
    else if (top < this.scroll) this.scroll = top;
    this.inner.style.transform = `translateY(${-this.scroll}px)`;
    this._move(this.caret, x, top, w, lh);
  }

  _move(caret, x, top, w, lh) {
    caret.style.setProperty('--cw', `${Math.max(w, 2)}px`);
    const y = top + (lh - caret.offsetHeight) / 2;
    caret.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** Ghost caret that types at a fixed speed. pos = characters typed so far (including spaces). */
  placePace(pos) {
    if (pos == null || !this.engine) {
      this.pace.hidden = true;
      return;
    }
    const words = this.engine.words;
    let p = Math.floor(pos);
    for (let i = 0; i < words.length; i++) {
      const len = words[i].length + 1;
      if (p < len) {
        const node = this.nodes[i];
        if (!node) break;
        const tl = words[i].length;
        const kid = node.children[Math.min(p, Math.max(tl - 1, 0))];
        if (!kid) break;
        const x = p < tl ? kid.offsetLeft : kid.offsetLeft + kid.offsetWidth;
        this.pace.hidden = false;
        this._move(this.pace, x, node.offsetTop, kid.offsetWidth, node.offsetHeight);
        return;
      }
      p -= len;
    }
    this.pace.hidden = true;
  }
}
