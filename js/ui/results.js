// The results screen: big numbers, chart, details, XP, badges, replay and share.
import { icon } from '../core/icons.js';
import { config } from '../core/config.js';
import { records } from '../core/records.js';
import { esc } from '../core/util.js';
import { levelProgress } from '../core/progression.js';
import { TypingTest, applyLogEvent } from '../engine/engine.js';
import { LANGUAGES } from '../data/words.js';
import { lineChart } from './charts.js';
import { WordsView } from './wordsview.js';
import { shareResult } from './share.js';
import { toast } from './overlay.js';

export function typeLabel(desc) {
  const parts = [`${desc.mode} ${desc.m2 === 'free' || desc.m2 === 'text' ? '' : desc.m2}`.trim()];
  if (desc.punctuation) parts.push('punctuation');
  if (desc.numbers) parts.push('numbers');
  if (desc.difficulty && desc.difficulty !== 'normal') parts.push(desc.difficulty);
  return parts.join(' · ');
}

export function renderResults(root, ctx) {
  const { r, desc, saved, engine, quote, failText, handlers } = ctx;
  const langLabel = LANGUAGES[desc.language]?.label || desc.language;
  const pb = records.pbFor(desc);
  const canPractice = records.weakKeys().length >= 2;

  let banner = '';
  if (r.failed) banner = `<div class="banner fail">${icon('x', 18)} test failed - ${esc(failText)}</div>`;
  else if (saved?.isPb) {
    banner = saved.prevPb
      ? `<div class="banner pb">${icon('crown', 18)} new personal best! +${(r.wpm - saved.prevPb.wpm).toFixed(2)} wpm (previous ${Math.round(saved.prevPb.wpm)})</div>`
      : `<div class="banner pb">${icon('crown', 18)} personal best set for this setup</div>`;
  } else if (!saved) banner = `<div class="banner note">${icon('info', 18)} this run was not saved - it was too short or too fast to count as a valid result</div>`;

  let progress = '';
  if (saved) {
    const lp = levelProgress(records.profile.xp);
    progress = `
      <div class="res-xp">
        <span class="xp-gain">+${saved.xpGain} xp</span>
        <div class="bar"><i style="width:${Math.round(lp.pct * 100)}%"></i></div>
        <span class="muted small">level ${lp.level} · ${lp.into}/${lp.need}</span>
      </div>`;
  }
  const badges = saved?.badges?.length
    ? `<div class="res-badges">${saved.badges.map((b) => `<span class="badge-chip" title="${esc(b.desc)}">${b.icon} ${esc(b.name)}</span>`).join('')}</div>`
    : '';

  const source = quote ? `<div class="muted small res-source">${icon('quote', 14)} ${esc(quote.source)}</div>` : '';
  const chars = r.chars;

  root.innerHTML = `
    <div class="res">
      ${banner}
      <div class="res-grid">
        <div class="res-left">
          <div class="big"><div class="lbl">wpm</div><div class="val" title="${r.wpm.toFixed(2)} wpm">${Math.round(r.wpm)}</div></div>
          <div class="big"><div class="lbl">acc</div><div class="val" title="${r.acc.toFixed(2)}%">${Math.round(r.acc)}%</div></div>
        </div>
        <div class="res-chart" id="resChart"></div>
      </div>
      <div class="res-stats">
        <div class="stat"><div class="lbl">test type</div><div class="v sm">${esc(typeLabel(desc))}<br>${esc(langLabel)}</div></div>
        <div class="stat"><div class="lbl">raw</div><div class="v" title="${r.raw.toFixed(2)}">${Math.round(r.raw)}</div></div>
        <div class="stat"><div class="lbl">characters</div><div class="v" title="correct / incorrect / extra / missed">${chars.correct}/${chars.incorrect}/${chars.extra}/${chars.missed}</div></div>
        <div class="stat"><div class="lbl">consistency</div><div class="v" title="${r.consistency.toFixed(2)}%">${Math.round(r.consistency)}%</div></div>
        <div class="stat"><div class="lbl">time</div><div class="v" title="${r.time.toFixed(2)}s">${Math.round(r.time)}s</div></div>
        <div class="stat"><div class="lbl">best</div><div class="v">${pb ? Math.round(pb.wpm) : '-'}</div></div>
      </div>
      ${source}
      ${progress}
      ${badges}
      <div class="res-actions">
        <button class="btn primary" data-a="next">${icon('arrow', 18)} next test</button>
        <button class="btn" data-a="repeat">${icon('restart', 18)} repeat</button>
        ${canPractice ? `<button class="btn" data-a="practice" title="a test built from the keys you miss most">${icon('target', 18)} practise weak keys</button>` : ''}
        ${desc.mode !== 'daily' ? `<button class="btn" data-a="daily">${icon('calendar', 18)} daily challenge</button>` : ''}
        <button class="btn" data-a="replay">${icon('play', 18)} replay</button>
        <button class="btn" data-a="share">${icon('image', 18)} share image</button>
        <button class="btn" data-a="copy">${icon('text', 18)} copy</button>
      </div>
      <div class="replay" id="replay" hidden></div>
    </div>`;

  // chart
  const s = r.samples;
  lineChart(root.querySelector('#resChart'), {
    xs: s.map((x) => x.t),
    series: [
      { name: 'wpm', color: 'var(--main)', values: s.map((x) => x.wpm) },
      { name: 'raw', color: 'var(--sub)', values: s.map((x) => x.raw), dashed: true },
    ],
    errorsAt: s.map((x, i) => (x.err > 0 ? i : -1)).filter((i) => i >= 0),
    xFmt: (v) => (Number.isInteger(v) ? v : v.toFixed(1)),
    xTitle: 'time (s)',
    yTitle: 'words per minute',
    height: 230,
  });

  // replay
  let stopReplay = () => {};
  function startReplay() {
    stopReplay();
    const host = root.querySelector('#replay');
    host.hidden = false;
    const c = config.data;
    host.innerHTML = `
      <div class="stage replay-stage caret-${c.caretStyle} hl-${c.highlight}${c.smoothCaret ? ' smooth' : ''}${c.flipColors ? ' flip' : ''}"><div class="words-viewport"></div></div>
      <div class="replay-bar">
        <button class="btn small" data-r="toggle">${icon('pause', 16)} pause</button>
        <button class="btn small" data-r="restart">${icon('restart', 16)} restart</button>
        <span class="muted small">speed</span>
        <button class="seg on" data-r="speed" data-v="1">1x</button><button class="seg" data-r="speed" data-v="2">2x</button><button class="seg" data-r="speed" data-v="4">4x</button>
      </div>`;
    const wv = new WordsView(host.querySelector('.words-viewport'));
    const log = engine.log;
    let eng;
    let i = 0;
    let speed = 1;
    let handle = 0;
    let playing = true;
    const toggleBtn = host.querySelector('[data-r="toggle"]');
    const label = () => { toggleBtn.innerHTML = playing ? `${icon('pause', 16)} pause` : `${icon('play', 16)} play`; };
    const reset = () => {
      clearTimeout(handle);
      eng = new TypingTest(engine.kind === 'zen' ? [] : engine.words, { kind: engine.kind, cfg: engine.cfg });
      wv.mount(eng, { blind: false });
      i = 0;
    };
    const step = () => {
      if (!playing) return;
      if (i >= log.length) { playing = false; label(); return; }
      applyLogEvent(eng, log[i]);
      wv.update();
      const prev = log[i].t;
      i++;
      if (i >= log.length) { playing = false; label(); return; }
      handle = setTimeout(step, Math.min((log[i].t - prev) / speed, 600));
    };
    host.onclick = (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      if (b.dataset.r === 'toggle') {
        if (!playing && i >= log.length) reset();
        playing = !playing;
        label();
        if (playing) step();
        else clearTimeout(handle);
      } else if (b.dataset.r === 'restart') {
        reset();
        playing = true;
        label();
        step();
      } else if (b.dataset.r === 'speed') {
        speed = Number(b.dataset.v);
        host.querySelectorAll('[data-r="speed"]').forEach((x) => x.classList.toggle('on', x === b));
      }
    };
    stopReplay = () => { playing = false; clearTimeout(handle); };
    reset();
    step();
    host.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  const summary = () => `Wukong Typing: ${Math.round(r.wpm)} wpm, ${Math.round(r.acc)}% accuracy, ${Math.round(r.consistency)}% consistency (${typeLabel(desc)}, ${langLabel}, ${Math.round(r.time)}s)`;

  root.onclick = async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    switch (b.dataset.a) {
      case 'next': handlers.next(); break;
      case 'repeat': handlers.repeat(); break;
      case 'practice': handlers.practice(); break;
      case 'daily': handlers.daily(); break;
      case 'replay': startReplay(); break;
      case 'share':
        try {
          const how = await shareResult({ r, label: typeLabel(desc), lang: langLabel });
          if (how === 'downloaded') toast('image saved', 'good');
        } catch (err) {
          toast(`could not create the image (${err.message})`, 'bad');
        }
        break;
      case 'copy':
        try {
          await navigator.clipboard.writeText(summary());
          toast('result copied', 'good');
        } catch {
          toast('copy is not available in this browser', 'bad');
        }
        break;
      default: break;
    }
  };

  return {
    destroy() {
      stopReplay();
      root.onclick = null;
      root.innerHTML = '';
    },
  };
}
