// Command palette (Esc, or Ctrl/Cmd + K): search and run any setting or action.
import { config } from '../core/config.js';
import { bus } from '../core/bus.js';
import { icon } from '../core/icons.js';
import { esc } from '../core/util.js';
import { LANGUAGES } from '../data/words.js';
import { THEMES, FONTS, applyTheme, restoreTheme, randomizeTheme } from './themes.js';
import { promptNumber } from './overlay.js';
import { previewSound, unlock } from './sound.js';
import { exportData, exportCsv, importData, resetSettings, deleteHistory } from './data-tools.js';

let st = null; // open palette state
export const isPaletteOpen = () => !!st;

const go = (route) => { location.hash = route ? `#/${route}` : '#/'; };
const cur = (k) => config.get(k);

function choice({ id, title, key, options, labels = {}, after, keywords = '' }) {
  const label = (v) => String(labels[v] ?? v);
  return {
    id, title, keywords,
    hint: label(cur(key)),
    children: () => options.map((v) => ({
      title: label(v),
      active: cur(key) === v,
      run: () => { config.set(key, v); if (after) after(v); },
    })),
  };
}
const toggle = (title, key, keywords = '') => ({ title, keywords, hint: cur(key) ? 'on' : 'off', run: () => config.set(key, !cur(key)) });
const toTest = () => go('');

function rootItems() {
  const items = [
    { title: 'restart test', keywords: 'new again', run: () => { toTest(); bus.emit('test:restart'); } },
    { title: 'daily challenge', keywords: 'same text everyone', run: () => { toTest(); setTimeout(() => bus.emit('test:daily'), 0); } },
    { title: 'practise weak keys', keywords: 'practice drill mistakes', run: () => { toTest(); setTimeout(() => bus.emit('test:practice'), 0); } },
    choice({ title: 'change mode', key: 'mode', options: ['time', 'words', 'quote', 'zen', 'custom'], after: toTest, keywords: 'time words quote zen custom' }),
    {
      title: 'change time', hint: `${cur('time')}s`, keywords: 'seconds duration 15 30 60 120',
      children: () => [15, 30, 60, 120].map((t) => ({ title: String(t), active: cur('mode') === 'time' && cur('time') === t, run: () => { config.patch({ mode: 'time', time: t }); toTest(); } }))
        .concat([{ title: 'custom...', run: () => promptNumber({ title: 'custom time', label: 'seconds', value: cur('time'), min: 5, max: 3600, onSubmit: (n) => { config.patch({ mode: 'time', time: n }); toTest(); } }) }]),
    },
    {
      title: 'change word count', hint: String(cur('words')), keywords: 'words 10 25 50 100',
      children: () => [10, 25, 50, 100].map((t) => ({ title: String(t), active: cur('mode') === 'words' && cur('words') === t, run: () => { config.patch({ mode: 'words', words: t }); toTest(); } }))
        .concat([{ title: 'custom...', run: () => promptNumber({ title: 'custom word count', label: 'words', value: cur('words'), min: 1, max: 1000, onSubmit: (n) => { config.patch({ mode: 'words', words: n }); toTest(); } }) }]),
    },
    choice({ title: 'change quote length', key: 'quote', options: ['short', 'medium', 'long', 'all'], after: () => { config.set('mode', 'quote'); toTest(); } }),
    { title: 'custom text...', keywords: 'paste own text', run: () => { toTest(); setTimeout(() => bus.emit('test:customText'), 0); } },
    { ...toggle('toggle punctuation', 'punctuation'), run: () => { config.patch({ punctuation: !cur('punctuation'), mode: cur('mode') === 'words' ? 'words' : 'time' }); toTest(); } },
    { ...toggle('toggle numbers', 'numbers'), run: () => { config.patch({ numbers: !cur('numbers'), mode: cur('mode') === 'words' ? 'words' : 'time' }); toTest(); } },
    {
      id: 'language', title: 'change language', hint: LANGUAGES[cur('language')]?.label, keywords: 'english hindi hinglish code python javascript c++ html',
      children: () => Object.entries(LANGUAGES).map(([id, l]) => ({ title: l.label, hint: l.group, active: cur('language') === id, run: () => { config.set('language', id); toTest(); } })),
    },
    {
      id: 'theme', title: 'change theme', hint: cur('theme'), keywords: 'colour color dark light',
      children: () => {
        const list = Object.entries(THEMES).map(([id, t]) => ({ title: t.label, swatch: [t.bg, t.main, t.text], active: cur('theme') === id, preview: () => applyTheme(id, { temporary: true }), run: () => config.set('theme', id) }));
        const c = cur('customTheme');
        list.push({ title: 'custom', swatch: [c.bg, c.main, c.text], active: cur('theme') === 'custom', preview: () => applyTheme('custom', { temporary: true }), run: () => config.set('theme', 'custom') });
        return list;
      },
    },
    { title: 'random theme', keywords: 'surprise', run: () => randomizeTheme() },
    toggle('toggle random theme every test', 'randomTheme'),
    choice({ title: 'change difficulty', key: 'difficulty', options: ['normal', 'expert', 'master'], keywords: 'hard fail' }),
    choice({ title: 'stop on error', key: 'stopOnError', options: ['off', 'letter', 'word'] }),
    choice({ title: 'confidence mode', key: 'confidence', options: ['off', 'on', 'max'], keywords: 'backspace' }),
    toggle('freedom mode', 'freedom', 'backspace previous words'),
    toggle('blind mode', 'blind', 'hide errors'),
    choice({ title: 'quick restart key', key: 'quickRestart', options: ['tab', 'esc', 'off'] }),
    choice({ title: 'caret style', key: 'caretStyle', options: ['line', 'block', 'outline', 'underline'], keywords: 'cursor' }),
    toggle('smooth caret', 'smoothCaret', 'cursor animation'),
    {
      title: 'pace caret', hint: cur('paceCaret'), keywords: 'ghost cursor target',
      children: () => [
        ...['off', 'pb', 'average'].map((v) => ({ title: v === 'pb' ? 'personal best' : v === 'average' ? 'average of last 10' : v, active: cur('paceCaret') === v, run: () => config.set('paceCaret', v) })),
        { title: 'custom speed...', active: cur('paceCaret') === 'custom', run: () => promptNumber({ title: 'pace caret speed', label: 'wpm', value: cur('paceWpm'), min: 10, max: 400, onSubmit: (n) => config.patch({ paceCaret: 'custom', paceWpm: n }) }) },
      ],
    },
    choice({ title: 'highlight mode', key: 'highlight', options: ['letter', 'word'] }),
    choice({ title: 'timer style', key: 'timerStyle', options: ['both', 'text', 'bar', 'off'], keywords: 'progress' }),
    toggle('live speed', 'liveSpeed', 'wpm while typing'),
    toggle('live accuracy', 'liveAcc'),
    toggle('show keyboard', 'showKeymap', 'keymap'),
    choice({ title: 'keyboard layout', key: 'keymapLayout', options: ['qwerty', 'dvorak', 'colemak'] }),
    toggle('focus mode', 'focusMode', 'hide interface while typing'),
    toggle('flip test colours', 'flipColors'),
    choice({ title: 'font family', key: 'font', options: FONTS }),
    choice({ title: 'font size', key: 'fontSize', options: [1.2, 1.4, 1.6, 1.8, 2, 2.4], labels: { 1.2: 'small', 1.4: 'medium', 1.6: 'default', 1.8: 'large', 2: 'x-large', 2.4: 'huge' } }),
    choice({ title: 'page width', key: 'pageWidth', options: ['normal', 'wide', 'full'] }),
    choice({ title: 'sound volume', key: 'soundVolume', options: [0, 25, 50, 75, 100], labels: { 0: 'off' }, after: () => { unlock(); previewSound(); }, keywords: 'audio click' }),
    choice({ title: 'sound style', key: 'soundStyle', options: ['click', 'beep', 'pop', 'typewriter', 'nk'], after: () => { unlock(); previewSound(); } }),
    toggle('error sound', 'errorSound'),
    {
      title: 'funbox', hint: cur('funbox').join(', ') || 'none', keywords: 'mirror flip blur fun',
      children: () => ['mirror', 'flip', 'blur'].map((f) => ({
        title: f, active: cur('funbox').includes(f),
        run: () => config.set('funbox', cur('funbox').includes(f) ? cur('funbox').filter((x) => x !== f) : [...cur('funbox'), f]),
      })),
    },
    { title: 'go to test', run: () => go('') },
    { title: 'go to stats', keywords: 'history profile badges', run: () => go('stats') },
    { title: 'go to settings', run: () => go('settings') },
    { title: 'go to about', keywords: 'help shortcuts', run: () => go('about') },
    { title: 'export backup', keywords: 'download data json', run: exportData },
    { title: 'export history as csv', keywords: 'spreadsheet excel', run: exportCsv },
    { title: 'import backup', keywords: 'restore upload', run: importData },
    { title: 'reset settings', keywords: 'defaults', run: () => { resetSettings(); } },
    { title: 'delete history', keywords: 'clear stats', run: () => { deleteHistory(); } },
  ];
  return items;
}

function score(item, tokens) {
  const text = `${item.title} ${item.keywords || ''} ${item.hint || ''}`.toLowerCase();
  const title = item.title.toLowerCase();
  let s = 0;
  for (const t of tokens) {
    const i = text.indexOf(t);
    if (i < 0) return -1;
    s += title.startsWith(t) ? 0 : title.includes(t) ? 1 : 3;
  }
  return s;
}

export function openPalette(path = null) {
  if (st) return;
  const wrap = document.createElement('div');
  wrap.className = 'palette-backdrop';
  wrap.innerHTML = `
    <div class="palette" role="dialog" aria-label="command palette">
      <div class="pal-top">${icon('terminal', 18)}<input class="pal-input" placeholder="type a command..." autocomplete="off" spellcheck="false" aria-label="search commands"/></div>
      <div class="pal-crumb"></div>
      <ul class="pal-list" role="listbox"></ul>
    </div>`;
  document.body.appendChild(wrap);
  const input = wrap.querySelector('.pal-input');
  const list = wrap.querySelector('.pal-list');
  const crumb = wrap.querySelector('.pal-crumb');

  st = { stack: [{ name: 'commands', items: rootItems() }], idx: 0, shown: [], close: () => close() };
  if (path) {
    const it = st.stack[0].items.find((x) => x.id === path);
    if (it?.children) st.stack.push({ name: it.title, items: it.children(), themed: path === 'theme' });
  }

  const level = () => st.stack[st.stack.length - 1];

  function render({ keepIdx = false } = {}) {
    const tokens = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    const all = level().items;
    const ranked = tokens.length
      ? all.map((it, i) => ({ it, i, s: score(it, tokens) })).filter((x) => x.s >= 0).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.it)
      : all;
    st.shown = ranked;
    if (!keepIdx) {
      const a = tokens.length ? -1 : ranked.findIndex((x) => x.active);
      st.idx = a >= 0 ? a : 0;
    }
    st.idx = Math.min(st.idx, Math.max(ranked.length - 1, 0));
    crumb.textContent = st.stack.map((s) => s.name).join('  ›  ');
    list.innerHTML = ranked.length
      ? ranked.map((it, i) => `
        <li class="pal-item${i === st.idx ? ' sel' : ''}${it.active ? ' on' : ''}" role="option" data-i="${i}">
          ${it.swatch ? `<span class="sw">${it.swatch.map((c) => `<b style="background:${c}"></b>`).join('')}</span>` : ''}
          <span class="pt">${esc(it.title)}</span>
          ${it.hint ? `<span class="ph">${esc(it.hint)}</span>` : ''}
          ${it.children ? '<span class="pa">›</span>' : it.active ? `<span class="pc">${icon('check', 16)}</span>` : ''}
        </li>`).join('')
      : '<li class="pal-empty">no matching command</li>';
    scrollSel();
    preview();
  }

  const scrollSel = () => list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  const preview = () => {
    const it = st.shown[st.idx];
    if (it?.preview) it.preview();
    else if (level().themed) restoreTheme();
  };

  function close() {
    if (!st) return;
    document.removeEventListener('keydown', onKey, true);
    wrap.remove();
    st = null;
    restoreTheme();
  }

  function choose(it) {
    if (!it) return;
    if (it.children) {
      st.stack.push({ name: it.title, items: it.children(), themed: it.id === 'theme' });
      input.value = '';
      render();
      return;
    }
    const keep = it.run ? it.run() : undefined;
    if (keep !== 'keep') close();
  }

  function back() {
    if (st.stack.length > 1) {
      st.stack.pop();
      input.value = '';
      restoreTheme();
      render();
      return true;
    }
    return false;
  }

  function onKey(e) {
    if (!st) return;
    const move = (d) => {
      e.preventDefault();
      if (!st.shown.length) return;
      st.idx = (st.idx + d + st.shown.length) % st.shown.length;
      list.querySelectorAll('.pal-item').forEach((n, i) => n.classList.toggle('sel', i === st.idx));
      scrollSel();
      preview();
    };
    if (e.key === 'ArrowDown' || (e.key === 'n' && e.ctrlKey) || (e.key === 'Tab' && !e.shiftKey)) move(1);
    else if (e.key === 'ArrowUp' || (e.key === 'p' && e.ctrlKey) || (e.key === 'Tab' && e.shiftKey)) move(-1);
    else if (e.key === 'Enter') { e.preventDefault(); choose(st.shown[st.idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!back()) close(); }
    else if (e.key === 'Backspace' && !input.value) { e.preventDefault(); back(); }
    else return;
    e.stopPropagation();
  }
  document.addEventListener('keydown', onKey, true);
  input.addEventListener('input', () => render());
  list.addEventListener('pointermove', (e) => {
    const li = e.target.closest('.pal-item');
    if (!li) return;
    const i = Number(li.dataset.i);
    if (i !== st.idx) {
      st.idx = i;
      list.querySelectorAll('.pal-item').forEach((n, k) => n.classList.toggle('sel', k === i));
      preview();
    }
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('.pal-item');
    if (li) choose(st.shown[Number(li.dataset.i)]);
  });
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });

  render();
  input.focus();
}

export function togglePalette() {
  if (st) st.close();
  else openPalette();
}
