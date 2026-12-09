// Settings page, generated from a small schema.
import { config, DEFAULTS } from '../core/config.js';
import { esc, isValidHex } from '../core/util.js';
import { THEMES, FONTS } from './themes.js';
import { previewSound, unlock } from './sound.js';
import { exportData, exportCsv, importData, resetSettings, deleteHistory } from './data-tools.js';

const choice = (key, label, desc, options, labels = {}) => ({ type: 'choice', key, label, desc, options, labels });
const bool = (key, label, desc) => ({ type: 'bool', key, label, desc });
const num = (key, label, desc, min, max) => ({ type: 'num', key, label, desc, min, max });
const range = (key, label, desc, min, max, step, fmt = (v) => v) => ({ type: 'range', key, label, desc, min, max, step, fmt });

const SECTIONS = [
  {
    id: 'behavior', title: 'behavior',
    items: [
      choice('difficulty', 'difficulty', 'normal: mistakes are fine. expert: submitting a wrong word fails the test. master: a single wrong letter fails the test.', ['normal', 'expert', 'master']),
      choice('stopOnError', 'stop on error', 'letter: wrong keys are rejected. word: you cannot move on until the word is correct.', ['off', 'letter', 'word']),
      choice('confidence', 'confidence mode', 'on: you cannot go back to earlier words. max: backspace is disabled completely.', ['off', 'on', 'max']),
      bool('freedom', 'freedom mode', 'Lets you go back to any earlier word, even the ones you typed correctly.'),
      choice('quickRestart', 'quick restart', 'The key that starts a new test instantly.', ['tab', 'esc', 'off']),
      bool('blind', 'blind mode', 'Hides your mistakes while typing. They still count towards accuracy.'),
      num('minWpm', 'minimum speed', 'The test fails if your speed drops below this many wpm. 0 turns it off.', 0, 500),
      num('minAcc', 'minimum accuracy', 'The test fails if your accuracy drops below this percentage. 0 turns it off.', 0, 100),
    ],
  },
  {
    id: 'caret', title: 'caret',
    items: [
      choice('caretStyle', 'caret style', 'The look of the typing cursor.', ['line', 'block', 'outline', 'underline']),
      bool('smoothCaret', 'smooth caret', 'Animates the caret as it moves.'),
      choice('paceCaret', 'pace caret', 'A ghost caret that races you. pb: your personal best for this setup. average: your last 10 results.', ['off', 'pb', 'average', 'custom'], { pb: 'personal best' }),
      num('paceWpm', 'pace caret speed', 'Used when pace caret is set to custom.', 10, 400),
    ],
  },
  {
    id: 'display', title: 'display',
    items: [
      choice('highlight', 'highlight mode', 'Colour each letter, or only the word you are on.', ['letter', 'word']),
      bool('liveSpeed', 'live speed', 'Show your wpm while you type.'),
      bool('liveAcc', 'live accuracy', 'Show your accuracy while you type.'),
      choice('timerStyle', 'timer / progress', 'How time or progress is shown while typing.', ['both', 'text', 'bar', 'off']),
      bool('showKeymap', 'show keyboard', 'Draws an on-screen keyboard that highlights the next key.'),
      choice('keymapLayout', 'keyboard layout', 'Layout used by the on-screen keyboard.', ['qwerty', 'dvorak', 'colemak']),
      bool('focusMode', 'focus mode', 'Fades the interface while you type. Move the mouse to bring it back.'),
      bool('flipColors', 'flip test colours', 'Typed letters become dim and the upcoming ones bright.'),
      { type: 'multi', key: 'funbox', label: 'funbox', desc: 'Silly ways to make typing harder. mirror flips the words left-right, flip turns them upside down, blur hides the words you have not reached.', options: ['mirror', 'flip', 'blur'] },
    ],
  },
  {
    id: 'sound', title: 'sound',
    items: [
      range('soundVolume', 'volume', 'Key sound volume. 0 is off.', 0, 100, 5, (v) => (v ? `${v}%` : 'off')),
      choice('soundStyle', 'sound style', 'All sounds are generated in your browser.', ['click', 'beep', 'pop', 'typewriter', 'nk']),
      bool('errorSound', 'error sound', 'Play a low buzz on a wrong key.'),
    ],
  },
  {
    id: 'appearance', title: 'appearance',
    items: [
      { type: 'themes' },
      { type: 'custom-theme' },
      bool('randomTheme', 'random theme', 'Picks a different theme for every test (without changing your saved theme).'),
      choice('font', 'font family', 'Monospace fonts are loaded from Google Fonts and fall back to your system font when offline.', FONTS),
      range('fontSize', 'font size', 'Size of the words on the test screen.', 1, 3, 0.1, (v) => `${Number(v).toFixed(1)}x`),
      choice('pageWidth', 'page width', 'How wide the test area is.', ['normal', 'wide', 'full']),
    ],
  },
];

function parse(key, v) {
  const d = DEFAULTS[key];
  if (typeof d === 'boolean') return v === 'true';
  if (typeof d === 'number') return Number(v);
  return v;
}

export function mountSettings(root) {
  const row = (it, ctl) => `<div class="s-row"><div class="s-info"><h3>${esc(it.label)}</h3><p>${esc(it.desc || '')}</p></div><div class="s-ctl">${ctl}</div></div>`;

  function renderItem(it) {
    switch (it.type) {
      case 'choice':
        return row(it, it.options.map((o) => `<button class="seg" data-set="${it.key}" data-val="${esc(o)}"${it.key === 'font' ? ` style="font-family:'${esc(o)}',monospace"` : ''}>${esc(it.labels[o] ?? o)}</button>`).join(''));
      case 'bool':
        return row(it, `<button class="seg" data-set="${it.key}" data-val="false">off</button><button class="seg" data-set="${it.key}" data-val="true">on</button>`);
      case 'num':
        return row(it, `<input type="number" class="num" data-num="${it.key}" min="${it.min}" max="${it.max}" aria-label="${esc(it.label)}"/>`);
      case 'range':
        return row(it, `<input type="range" data-range="${it.key}" min="${it.min}" max="${it.max}" step="${it.step}" aria-label="${esc(it.label)}"/><span class="range-val" data-rv="${it.key}"></span>`);
      case 'multi':
        return row(it, it.options.map((o) => `<button class="seg" data-multi="${it.key}" data-val="${o}">${o}</button>`).join(''));
      case 'themes':
        return `<div class="s-row block"><div class="s-info"><h3>theme</h3><p>Pick a colour theme. You can also press <kbd>esc</kbd> and search "theme" to preview them live.</p></div>
          <div class="theme-grid">${Object.entries(THEMES).map(([id, t]) => `<button class="theme-card" data-theme="${esc(id)}" style="background:${t.bg};color:${t.text};--tm:${t.main};--ts:${t.sub}"><span>${esc(t.label)}</span><i><b style="background:${t.main}"></b><b style="background:${t.sub}"></b><b style="background:${t.text}"></b></i></button>`).join('')}
          <button class="theme-card" data-theme="custom" style="background:var(--sub-alt)"><span>custom</span><i><b style="background:var(--main)"></b><b style="background:var(--sub)"></b><b style="background:var(--text)"></b></i></button></div></div>`;
      case 'custom-theme': {
        const c = config.get('customTheme');
        return `<div class="s-row block"><div class="s-info"><h3>custom theme</h3><p>Pick your own colours. Other shades are derived automatically.</p></div>
          <div class="custom-theme">${['bg', 'main', 'sub', 'text', 'error'].map((k) => `<label class="ct"><input type="color" data-ct="${k}" value="${esc(c[k])}"/><span>${k}</span></label>`).join('')}
          <button class="btn small" data-a="use-custom">use custom theme</button></div></div>`;
      }
      default:
        return '';
    }
  }

  root.innerHTML = `
    <div class="page settings">
      <nav class="s-nav">${[...SECTIONS, { id: 'data', title: 'your data' }].map((s) => `<a href="#/settings" data-jump="${s.id}">${s.title}</a>`).join('')}</nav>
      ${SECTIONS.map((s) => `<section class="card" id="sec-${s.id}"><h2>${s.title}</h2>${s.items.map(renderItem).join('')}</section>`).join('')}
      <section class="card" id="sec-data">
        <h2>your data</h2>
        <p class="muted">Everything - settings, results, badges - is stored only in this browser. Nothing is sent to a server. Export a backup to move to another device.</p>
        <div class="s-actions">
          <button class="btn" data-a="export">export backup</button>
          <button class="btn" data-a="csv">export history (csv)</button>
          <button class="btn" data-a="import">import backup</button>
          <button class="btn danger" data-a="reset">reset settings</button>
          <button class="btn danger" data-a="wipe">delete history</button>
        </div>
      </section>
    </div>`;

  function sync() {
    const c = config.data;
    root.querySelectorAll('[data-set]').forEach((b) => {
      const v = c[b.dataset.set];
      b.classList.toggle('on', String(v) === b.dataset.val);
    });
    root.querySelectorAll('[data-multi]').forEach((b) => b.classList.toggle('on', c[b.dataset.multi].includes(b.dataset.val)));
    root.querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('on', c.theme === b.dataset.theme));
    root.querySelectorAll('[data-num]').forEach((i) => { if (document.activeElement !== i) i.value = c[i.dataset.num]; });
    root.querySelectorAll('[data-range]').forEach((i) => {
      if (document.activeElement !== i) i.value = c[i.dataset.range];
      const it = SECTIONS.flatMap((s) => s.items).find((x) => x.key === i.dataset.range);
      root.querySelector(`[data-rv="${i.dataset.range}"]`).textContent = it.fmt(c[i.dataset.range]);
    });
    root.querySelectorAll('[data-ct]').forEach((i) => { i.value = c.customTheme[i.dataset.ct]; });
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button, a');
    if (!b) return;
    const d = b.dataset;
    if (d.jump) {
      e.preventDefault();
      root.querySelector(`#sec-${d.jump}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (d.set) {
      config.set(d.set, parse(d.set, d.val));
      if (d.set === 'soundStyle') { unlock(); previewSound(); }
    } else if (d.multi) {
      const cur = config.get(d.multi);
      config.set(d.multi, cur.includes(d.val) ? cur.filter((x) => x !== d.val) : [...cur, d.val]);
    } else if (d.theme) config.set('theme', d.theme);
    else if (d.a === 'use-custom') config.set('theme', 'custom');
    else if (d.a === 'export') exportData();
    else if (d.a === 'csv') exportCsv();
    else if (d.a === 'import') importData();
    else if (d.a === 'reset') resetSettings();
    else if (d.a === 'wipe') deleteHistory();
    sync();
  });

  root.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.range) {
      config.set(t.dataset.range, Number(t.value));
      sync();
    } else if (t.dataset.ct && isValidHex(t.value)) {
      config.patch({ customTheme: { ...config.get('customTheme'), [t.dataset.ct]: t.value }, theme: 'custom' });
      sync();
    }
  });

  root.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.num) {
      const lo = Number(t.min);
      const hi = Number(t.max);
      const v = Math.min(hi, Math.max(lo, parseInt(t.value, 10) || 0));
      config.set(t.dataset.num, v);
      t.value = v;
      if (t.dataset.num === 'paceWpm') config.set('paceCaret', 'custom');
    } else if (t.dataset.range === 'soundVolume') {
      unlock();
      previewSound();
    }
  });

  const off = config.on(sync);
  sync();
  return { destroy() { off(); root.innerHTML = ''; } };
}
