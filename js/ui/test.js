// The test screen: config bar, live numbers, words, keymap, and the hand-off to the results screen.
import { config } from '../core/config.js';
import { records } from '../core/records.js';
import { bus } from '../core/bus.js';
import { icon } from '../core/icons.js';
import { esc, dayKey, debounce } from '../core/util.js';
import { TypingTest } from '../engine/engine.js';
import { generateWords, pickQuote, wordsFromText, mulberry32, hashSeed } from '../engine/generator.js';
import { LANGUAGES } from '../data/words.js';
import { WordsView } from './wordsview.js';
import { Keymap } from './keymap.js';
import { renderResults } from './results.js';
import { playKey, playFinish, playFail, unlock } from './sound.js';
import { toast, openModal, promptNumber, isModalOpen } from './overlay.js';
import { randomizeTheme } from './themes.js';
import { openPalette } from './commands.js';
import { confetti } from './confetti.js';

const SETUP_KEYS = new Set(['mode', 'time', 'words', 'quote', 'punctuation', 'numbers', 'language', 'customText']);
const RESTART_KEYS = new Set([...SETUP_KEYS, 'difficulty', 'stopOnError', 'freedom', 'confidence', 'minWpm', 'minAcc']);
const TIME_PRESETS = [15, 30, 60, 120];
const WORD_PRESETS = [10, 25, 50, 100];
const MODE_ICONS = { time: 'clock', words: 'text', quote: 'quote', zen: 'sparkle', custom: 'edit' };
const FAIL_TEXT = {
  letter: 'you mistyped a letter (master difficulty)',
  word: 'you submitted a wrong word (expert difficulty)',
  speed: 'your speed fell below the minimum you set',
  accuracy: 'your accuracy fell below the minimum you set',
};

export function mountTest(root) {
  root.innerHTML = `
    <section id="testPane" class="test-pane">
      <div class="config-bar" id="cfgbar"></div>
      <div class="live" id="live">
        <span class="live-time" id="liveTime"></span>
        <span class="live-wpm" id="liveWpm"></span>
        <span class="live-acc" id="liveAcc"></span>
      </div>
      <div class="progress"><div class="progress-fill" id="progFill"></div></div>
      <div class="stage" id="stage">
        <div class="words-viewport" id="words"></div>
        <div class="focus-hint" id="focusHint">${icon('keyboard', 18)} click here or press any key to focus</div>
      </div>
      <div class="keymap" id="keymap"></div>
      <div class="under">
        <button class="link-btn" id="langBtn" title="change language"></button>
      </div>
      <div class="restart-row">
        <button class="icon-btn" id="restartBtn" title="restart test" aria-label="restart test">${icon('restart', 22)}</button>
      </div>
      <div class="hints" id="hints"></div>
    </section>
    <section id="resPane" class="res-pane" hidden></section>
    <input id="kbd" class="kbd" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="typing input" />`;

  const q = (s) => root.querySelector(s);
  const refs = {
    testPane: q('#testPane'), resPane: q('#resPane'), bar: q('#cfgbar'), liveTime: q('#liveTime'), liveWpm: q('#liveWpm'),
    liveAcc: q('#liveAcc'), prog: q('#progFill'), stage: q('#stage'), words: q('#words'), keymap: q('#keymap'),
    lang: q('#langBtn'), kbd: q('#kbd'), hints: q('#hints'),
  };
  const view = new WordsView(refs.words);
  const keymap = new Keymap(refs.keymap);

  let engine = null;
  let state = 'idle'; // idle | running | results
  let desc = null;
  let current = null; // { kind, words (initial), quote }
  let override = null; // { type: 'daily' } | { type: 'practice', keys }
  let timer = 0;
  let lastSec = 0;
  let paceWpm = 0;
  let lastQuoteId = null;
  let results = null;

  // ---------- setup ----------
  function currentDesc() {
    const c = config.data;
    if (override?.type === 'daily') {
      return { mode: 'daily', m2: dayKey(), language: 'english', punctuation: true, numbers: false, difficulty: c.difficulty };
    }
    if (override?.type === 'practice') {
      return { mode: 'practice', m2: override.keys.join(''), language: c.language, punctuation: false, numbers: false, difficulty: c.difficulty };
    }
    const m2 = { time: c.time, words: c.words, quote: c.quote, zen: 'free', custom: 'text' }[c.mode];
    const canDecorate = c.mode === 'time' || c.mode === 'words';
    return {
      mode: c.mode, m2, language: c.language,
      punctuation: canDecorate && c.punctuation && !LANGUAGES[c.language]?.code,
      numbers: canDecorate && c.numbers,
      difficulty: c.difficulty,
    };
  }

  /** Speed (wpm) of the ghost caret for the current setup, or 0 when it is off. */
  function resolvePace() {
    const c = config.data;
    if (!current || current.kind === 'zen') return 0;
    if (c.paceCaret === 'custom') return c.paceWpm;
    if (c.paceCaret === 'pb') return records.pbFor(desc)?.wpm || 0;
    if (c.paceCaret === 'average') return records.recentAvg(10);
    return 0;
  }

  function gen(count, previous = '', rng = Math.random, weakKeys = null) {
    return generateWords({ language: desc.language, count, punctuation: desc.punctuation, numbers: desc.numbers, rng, weakKeys, previous });
  }

  function newTest({ repeat = false } = {}) {
    clearInterval(timer);
    timer = 0;
    results?.destroy();
    results = null;
    state = 'idle';
    document.body.classList.remove('typing');
    if (!repeat && config.get('randomTheme')) randomizeTheme();

    const c = config.data;
    desc = currentDesc();
    if (!repeat || !current) {
      let kind = 'finite';
      let words = [];
      let quote = null;
      if (desc.mode === 'time') { kind = 'timed'; words = gen(100); }
      else if (desc.mode === 'words') words = gen(c.words);
      else if (desc.mode === 'quote') {
        quote = pickQuote({ bucket: c.quote, language: c.language, avoidId: lastQuoteId });
        lastQuoteId = quote.id;
        words = quote.words;
      } else if (desc.mode === 'zen') kind = 'zen';
      else if (desc.mode === 'custom') {
        words = wordsFromText(c.customText);
        if (!words.length) words = ['type', 'something', 'first'];
      } else if (desc.mode === 'daily') words = gen(40, '', mulberry32(hashSeed(`wukong-daily-${desc.m2}`)));
      else if (desc.mode === 'practice') words = gen(50, '', Math.random, override.keys);
      current = { kind, words: words.slice(), quote };
    }

    engine = new TypingTest(current.words, {
      kind: current.kind,
      cfg: {
        difficulty: c.difficulty, stopOnError: c.stopOnError, freedom: c.freedom, confidence: c.confidence,
        minWpm: c.minWpm, minAcc: c.minAcc, duration: desc.mode === 'time' ? desc.m2 : 0,
      },
    });

    paceWpm = resolvePace();

    view.mount(engine, { blind: c.blind });
    applyView();
    updateLive(0);
    keymap.highlight(nextChar());
    showPane('test');
  }

  const nextChar = () => {
    const w = engine.words[engine.wordIndex];
    if (w == null || engine.kind === 'zen') return null;
    const t = engine.typed[engine.wordIndex] ?? '';
    return t.length < w.length ? w[t.length] : ' ';
  };

  function showPane(which) {
    refs.testPane.hidden = which !== 'test';
    refs.resPane.hidden = which !== 'results';
    root.dataset.pane = which;
    root.classList.toggle('is-idle', state === 'idle');
    if (which === 'test') requestAnimationFrame(() => view.place());
    focusInput();
    refs.stage.classList.toggle('blurred', document.activeElement !== refs.kbd);
  }

  // ---------- config bar ----------
  function renderBar() {
    const c = config.data;
    if (override) {
      const label = override.type === 'daily' ? `daily challenge · ${desc.m2}` : `weak-key practice · ${override.keys.join(' ')}`;
      refs.bar.innerHTML = `<div class="override">${icon(override.type === 'daily' ? 'calendar' : 'target', 18)}<span>${esc(label)}</span><button class="seg" data-act="cancel">exit</button></div>`;
      return;
    }
    const seg = (act, label, on) => `<button class="seg${on ? ' on' : ''}" data-act="${act}">${label}</button>`;
    const groups = [];
    if (c.mode === 'time' || c.mode === 'words') {
      groups.push(seg('punct', '@ punctuation', c.punctuation) + seg('nums', '# numbers', c.numbers));
    }
    groups.push(['time', 'words', 'quote', 'zen', 'custom'].map((m) => seg(`mode:${m}`, `${icon(MODE_ICONS[m], 16)}${m}`, c.mode === m)).join(''));
    if (c.mode === 'time') {
      const custom = !TIME_PRESETS.includes(c.time);
      groups.push(TIME_PRESETS.map((t) => seg(`time:${t}`, t, c.time === t)).join('') + seg('customTime', custom ? String(c.time) : icon('edit', 16), custom));
    } else if (c.mode === 'words') {
      const custom = !WORD_PRESETS.includes(c.words);
      groups.push(WORD_PRESETS.map((t) => seg(`words:${t}`, t, c.words === t)).join('') + seg('customWords', custom ? String(c.words) : icon('edit', 16), custom));
    } else if (c.mode === 'quote') {
      groups.push(['short', 'medium', 'long', 'all'].map((t) => seg(`quote:${t}`, t, c.quote === t)).join(''));
    } else if (c.mode === 'custom') {
      groups.push(seg('editText', `${icon('edit', 16)}change text`, false));
    } else {
      groups.push('<span class="muted small pad">shift + enter to finish</span>');
    }
    refs.bar.innerHTML = groups.map((g) => `<div class="group">${g}</div>`).join('<div class="sep"></div>');
  }

  refs.bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const [act, val] = b.dataset.act.split(':');
    const c = config.data;
    switch (act) {
      case 'punct': config.set('punctuation', !c.punctuation); break;
      case 'nums': config.set('numbers', !c.numbers); break;
      case 'mode':
        config.set('mode', val);
        if (val === 'custom' && !config.get('customText').trim()) openCustomTextModal();
        break;
      case 'time': config.set('time', Number(val)); break;
      case 'words': config.set('words', Number(val)); break;
      case 'quote': config.set('quote', val); break;
      case 'customTime': promptNumber({ title: 'custom time', label: 'seconds', value: c.time, min: 5, max: 3600, onSubmit: (n) => config.set('time', n) }); break;
      case 'customWords': promptNumber({ title: 'custom word count', label: 'words', value: c.words, min: 1, max: 1000, onSubmit: (n) => config.set('words', n) }); break;
      case 'editText': openCustomTextModal(); break;
      case 'cancel': override = null; newTest(); break;
      default: break;
    }
    focusInput();
  });

  function openCustomTextModal() {
    const body = document.createElement('div');
    body.innerHTML = `<label class="field"><span>Paste or type the text you want to practise</span><textarea rows="7" spellcheck="false" autofocus></textarea></label><p class="muted small">Line breaks and extra spaces are ignored.</p>`;
    const ta = body.querySelector('textarea');
    ta.value = config.get('customText');
    openModal({
      title: 'custom text', body, wide: true,
      actions: [
        { label: 'cancel' },
        {
          label: 'use this text', primary: true,
          onClick: () => {
            const t = ta.value.trim();
            if (!t) { ta.classList.add('bad'); return false; }
            config.patch({ customText: t, mode: 'custom' });
            return undefined;
          },
        },
      ],
      onClose: focusInput,
    });
  }

  // ---------- view settings ----------
  const setPrefixClass = (el, prefix, value) => {
    for (const cls of [...el.classList]) if (cls.startsWith(prefix)) el.classList.remove(cls);
    el.classList.add(prefix + value);
  };

  function applyView() {
    const c = config.data;
    const st = refs.stage;
    setPrefixClass(st, 'caret-', c.caretStyle);
    setPrefixClass(st, 'hl-', c.highlight);
    st.classList.toggle('smooth', c.smoothCaret);
    st.classList.toggle('flip', c.flipColors);
    for (const f of ['mirror', 'flip', 'blur']) st.classList.toggle(`fb-${f}`, c.funbox.includes(f));
    root.dataset.liveSpeed = c.liveSpeed ? '1' : '0';
    root.dataset.liveAcc = c.liveAcc ? '1' : '0';
    root.dataset.timer = c.timerStyle;
    refs.keymap.hidden = !c.showKeymap;
    keymap.setLayout(c.keymapLayout);
    const showLang = !override && c.mode !== 'zen' && c.mode !== 'custom';
    refs.lang.hidden = !showLang;
    refs.lang.innerHTML = `${icon('keyboard', 16)} ${esc(LANGUAGES[c.language]?.label || c.language)}`;
    const qr = c.quickRestart;
    refs.hints.innerHTML = [
      qr === 'tab' ? '<kbd>tab</kbd> restart' : qr === 'esc' ? '<kbd>esc</kbd> restart' : '<button class="link-btn" data-h="restart">restart</button>',
      qr === 'esc' ? '<kbd>ctrl</kbd>+<kbd>k</kbd> commands' : '<kbd>esc</kbd> commands',
      c.mode === 'zen' ? '<kbd>shift</kbd>+<kbd>enter</kbd> finish' : '',
    ].filter(Boolean).join(' <span class="dot">·</span> ');
    renderBar();
  }
  refs.hints.addEventListener('click', (e) => {
    if (e.target.closest('[data-h="restart"]')) { newTest(); focusInput(); }
  });

  // ---------- live numbers ----------
  function updateLive(now) {
    const running = state === 'running';
    const live = running ? engine.live(now) : { wpm: 0, acc: 100 };
    const el = running ? (now - engine.startTs) / 1000 : 0;
    let txt;
    let pct = 0;
    if (desc.mode === 'time') {
      const total = desc.m2;
      txt = String(Math.max(0, Math.ceil(total - el - 0.0001)));
      pct = Math.min(1, el / total);
    } else if (engine.kind === 'zen') {
      txt = `${Math.floor(el)}s`;
    } else {
      txt = `${Math.min(engine.wordIndex, engine.words.length)}/${engine.words.length}`;
      pct = engine.wordIndex / engine.words.length;
    }
    refs.liveTime.textContent = txt;
    refs.liveWpm.textContent = Math.round(live.wpm);
    refs.liveAcc.textContent = `${Math.round(live.acc)}%`;
    refs.prog.style.width = `${(pct * 100).toFixed(2)}%`;
  }

  // ---------- running a test ----------
  function begin() {
    state = 'running';
    root.classList.remove('is-idle');
    records.recordStart();
    lastSec = 0;
    if (config.get('focusMode')) document.body.classList.add('typing');
    timer = setInterval(tick, 50);
  }

  function tick() {
    if (state !== 'running') return;
    const now = performance.now();
    const el = now - engine.startTs;
    if (engine.kind === 'timed' && el >= desc.m2 * 1000) {
      engine.finish(engine.startTs + desc.m2 * 1000, desc.m2 * 1000);
      afterFinish();
      return;
    }
    const sec = Math.floor(el / 1000);
    while (lastSec < sec) {
      lastSec++;
      engine.sample(engine.startTs + lastSec * 1000);
      if (engine.finished) { afterFinish(); return; }
    }
    updateLive(now);
    if (paceWpm) view.placePace((paceWpm * 5 * el) / 60000);
  }

  function extendWords() {
    if (engine.kind !== 'timed' || engine.words.length - engine.wordIndex >= 40) return;
    engine.appendWords(gen(60, engine.words[engine.words.length - 1]));
    view.sync();
  }

  function after(res, ch) {
    view.update();
    extendWords();
    keymap.highlight(nextChar());
    if (ch != null) {
      const ok = res.type === 'fail' ? false : res.ok !== false;
      playKey(ok);
      keymap.flash(ch, ok);
    }
    if (engine.finished) { afterFinish(); return; }
    updateLive(performance.now());
  }

  function typeChar(ch) {
    if (state === 'results') return;
    unlock();
    const now = performance.now();
    const wasIdle = state === 'idle';
    const res = engine.input(ch, now);
    if (res.type === 'blocked' || res.type === 'ignored') return;
    if (wasIdle) begin();
    after(res, ch);
  }

  function backspace(whole) {
    if (state !== 'running') return;
    const res = engine.backspace(performance.now(), whole);
    if (res.type === 'blocked' || res.type === 'ignored') return;
    after(res, null);
  }

  function finishZen() {
    if (state !== 'running' || engine.kind !== 'zen') return;
    engine.finish(performance.now());
    afterFinish();
  }

  function afterFinish() {
    clearInterval(timer);
    timer = 0;
    state = 'results';
    document.body.classList.remove('typing');
    const r = engine.results();
    let saved = null;
    if (r.failed) {
      records.recordFail();
      playFail();
    } else {
      if (r.time >= 1 && r.wpm <= 420) saved = records.addResult(desc, r);
      playFinish();
    }
    showPane('results');
    results = renderResults(refs.resPane, {
      r, desc, saved, engine, quote: current.quote,
      failText: r.failed ? FAIL_TEXT[r.failReason] || 'test failed' : '',
      handlers: {
        next: () => { newTest(); },
        repeat: () => { newTest({ repeat: true }); },
        practice: startPractice,
        daily: startDaily,
      },
    });
    if (saved) {
      bus.emit('profile:changed');
      if (saved.isPb && saved.prevPb) confetti();
      if (saved.leveledUp) toast(`level up! you are now level ${saved.level}`, 'good');
      if (saved.badges.length === 1) toast(`${saved.badges[0].icon} new badge: ${saved.badges[0].name}`, 'good', 3600);
      else if (saved.badges.length > 1) toast(`🏅 ${saved.badges.length} new badges unlocked - see below`, 'good', 3600);
    }
  }

  function startDaily() {
    override = { type: 'daily' };
    newTest();
  }

  function startPractice() {
    const keys = records.weakKeys(6);
    if (keys.length < 2) {
      toast('no weak keys found yet - finish a few more tests (or your keys are already in great shape!)', 'info', 4200);
      return;
    }
    override = { type: 'practice', keys };
    newTest();
  }

  // ---------- input ----------
  function focusInput() {
    try {
      refs.kbd.focus({ preventScroll: true });
    } catch { /* ignore */ }
  }

  refs.kbd.addEventListener('keydown', (e) => {
    if (isModalOpen()) return;
    const qr = config.get('quickRestart');
    if (e.isComposing) return;
    if (e.key === 'Tab') {
      if (qr === 'tab') { e.preventDefault(); newTest(); }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (state === 'results') newTest();
      else if (e.shiftKey) finishZen();
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      backspace(e.ctrlKey || e.altKey || e.metaKey);
    }
  });

  // Text goes through beforeinput: it handles dead keys, AltGr and layouts correctly.
  refs.kbd.addEventListener('beforeinput', (e) => {
    const t = e.inputType;
    if (t === 'insertCompositionText') return; // finished in compositionend
    if (t === 'insertText' && e.data) for (const ch of e.data) typeChar(ch);
    else if (t === 'deleteContentBackward') backspace(false);
    else if (t === 'deleteWordBackward') backspace(true);
    e.preventDefault();
  });
  refs.kbd.addEventListener('compositionend', (e) => {
    if (e.data) for (const ch of e.data) typeChar(ch);
    refs.kbd.value = '';
  });
  refs.kbd.addEventListener('focus', () => refs.stage.classList.remove('blurred'));
  refs.kbd.addEventListener('blur', () => refs.stage.classList.add('blurred'));
  refs.stage.addEventListener('pointerdown', () => setTimeout(focusInput, 0));
  // after using a button on the results screen, hand the keyboard back so Enter / Tab start the next test
  refs.resPane.addEventListener('click', () => setTimeout(focusInput, 0));
  q('#restartBtn').addEventListener('click', () => { newTest(); focusInput(); });
  refs.lang.addEventListener('click', () => openPalette('language'));

  const onDocKey = (e) => {
    if (isModalOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    const a = document.activeElement;
    if (a === refs.kbd) return;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    if (e.key === 'Tab' && config.get('quickRestart') === 'tab') { e.preventDefault(); newTest(); focusInput(); return; }
    if (e.key === 'Enter' && state === 'results' && !(a && a.tagName === 'BUTTON')) { e.preventDefault(); newTest(); focusInput(); return; }
    if (e.key.length === 1 || e.key === 'Backspace') focusInput();
  };
  document.addEventListener('keydown', onDocKey);

  let lastMouse = null;
  const onMouse = (e) => {
    if (!document.body.classList.contains('typing')) return;
    if (lastMouse && Math.hypot(e.clientX - lastMouse[0], e.clientY - lastMouse[1]) < 4) return;
    document.body.classList.remove('typing');
    lastMouse = [e.clientX, e.clientY];
  };
  document.addEventListener('mousemove', onMouse);
  // touch screens never fire real mouse movement, so a tap brings the interface back instead
  const onPointer = (e) => { if (e.pointerType && e.pointerType !== 'mouse') document.body.classList.remove('typing'); };
  document.addEventListener('pointerdown', onPointer);

  const onResize = debounce(() => view.place(), 100);
  window.addEventListener('resize', onResize);
  document.fonts?.ready.then(() => view.place());

  const offConfig = config.on((changed) => {
    if (override && changed.some((k) => SETUP_KEYS.has(k))) override = null;
    if (changed.some((k) => RESTART_KEYS.has(k))) {
      newTest();
      return;
    }
    if (changed.includes('blind')) view.refreshAll(config.get('blind'));
    if (changed.includes('paceCaret') || changed.includes('paceWpm')) {
      paceWpm = resolvePace();
      if (!paceWpm) view.placePace(null);
    }
    applyView();
    requestAnimationFrame(() => view.place());
  });
  const offBus = [
    bus.on('test:restart', () => { newTest(); focusInput(); }),
    bus.on('test:repeat', () => { newTest({ repeat: true }); focusInput(); }),
    bus.on('test:daily', startDaily),
    bus.on('test:practice', startPractice),
    bus.on('test:customText', openCustomTextModal),
  ];

  newTest();

  return {
    destroy() {
      clearInterval(timer);
      results?.destroy();
      document.body.classList.remove('typing');
      document.removeEventListener('keydown', onDocKey);
      document.removeEventListener('mousemove', onMouse);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', onResize);
      offConfig();
      offBus.forEach((f) => f());
      root.innerHTML = '';
    },
    /** For automated tests only. */
    _debug: () => ({ engine, state, desc }),
  };
}
