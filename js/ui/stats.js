// Stats page: profile, averages, charts, personal bests, activity, key heatmap, badges, history.
import { records } from '../core/records.js';
import { bus } from '../core/bus.js';
import { icon } from '../core/icons.js';
import { esc, avg, clamp, dayKey, fmtDate, fmtDuration, mix } from '../core/util.js';
import { levelProgress, BADGES } from '../core/progression.js';
import { LANGUAGES } from '../data/words.js';
import { lineChart, barChart, heatmap } from './charts.js';
import { Keymap } from './keymap.js';
import { themeVars } from './themes.js';
import { deleteHistory } from './data-tools.js';

const modeLabel = (h) => `${h.mode}${h.m2 && h.m2 !== 'free' && h.m2 !== 'text' ? ` ${h.m2}` : ''}`;
const flags = (h) => [h.p ? 'punct' : '', h.n ? 'nums' : '', h.d === 'e' ? 'expert' : h.d === 'm' ? 'master' : ''].filter(Boolean).join(' ');
const num1 = (n) => (Number.isFinite(n) ? n.toFixed(1) : '-');

export function mountStats(root) {
  let fMode = 'all';
  let fLang = 'all';
  let heatMode = 'accuracy';

  function draw() {
    const all = records.history;
    const p = records.profile;
    const rows = all.filter((h) => (fMode === 'all' || h.mode === fMode) && (fLang === 'all' || h.lang === fLang));
    const lp = levelProgress(p.xp);
    const streak = records.currentStreak();
    const wpms = rows.map((r) => r.wpm);
    const last = (n, key) => rows.slice(-n).map((r) => r[key]);
    const best = wpms.length ? Math.max(...wpms) : 0;
    const modes = [...new Set(all.map((h) => h.mode))];
    const langs = [...new Set(all.map((h) => h.lang))];

    const tile = (label, value, sub = '') => `<div class="tile"><div class="lbl">${label}</div><div class="v">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;

    root.innerHTML = `
      <div class="page stats">
        <div class="card profile">
          <div class="lvl"><span class="lvl-n">${lp.level}</span>
            <div class="lvl-info"><div class="lbl">level</div><div class="bar"><i style="width:${Math.round(lp.pct * 100)}%"></i></div><div class="muted small">${lp.into} / ${lp.need} xp to level ${lp.level + 1}</div></div>
          </div>
          <div class="streak-box">${icon('flame', 22)}<div><b>${streak}</b> day streak<div class="muted small">best ${p.streak.best} days</div></div></div>
          <div class="streak-box">${icon('calendar', 22)}<div>${p.daily[dayKey()] ? `today's daily: <b>${Math.round(p.daily[dayKey()].wpm)}</b> wpm` : 'daily challenge not played today'}<div class="muted small">${Object.keys(p.daily).length} daily challenge(s) done</div></div></div>
        </div>

        <div class="tiles">
          ${tile('tests completed', p.completed)}
          ${tile('tests started', p.started)}
          ${tile('time typing', fmtDuration(p.timeTyping))}
          ${tile('highest wpm', best ? Math.round(best) : '-', best ? `${rows.length} result(s) in filter` : '')}
          ${tile('average wpm', num1(avg(wpms)), 'all results in filter')}
          ${tile('last 10 avg', num1(avg(last(10, 'wpm'))), `acc ${num1(avg(last(10, 'acc')))}%`)}
          ${tile('last 100 avg', num1(avg(last(100, 'wpm'))), `acc ${num1(avg(last(100, 'acc')))}%`)}
          ${tile('consistency', `${num1(avg(last(10, 'cons')))}%`, 'last 10 average')}
        </div>

        <div class="filters">
          <label>mode <select data-f="mode"><option value="all">all</option>${modes.map((m) => `<option value="${esc(m)}"${m === fMode ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
          <label>language <select data-f="lang"><option value="all">all</option>${langs.map((l) => `<option value="${esc(l)}"${l === fLang ? ' selected' : ''}>${esc(LANGUAGES[l]?.label || l)}</option>`).join('')}</select></label>
        </div>

        ${rows.length ? `
        <section class="card"><h2>speed over time</h2><div id="cHist"></div></section>
        <section class="card"><h2>speed distribution</h2><div id="cDist"></div></section>
        ` : `<section class="card empty-card"><p>${icon('keyboard', 28)}</p><p>No results to show yet. Finish a test and your numbers will appear here.</p><a class="btn primary" href="#/">start typing</a></section>`}

        <section class="card"><h2>personal bests</h2>${pbTable()}</section>

        <section class="card"><h2>activity <span class="muted small">last 26 weeks</span></h2><div id="cHeat"></div></section>

        <section class="card">
          <h2>keyboard heatmap
            <span class="seg-group">
              <button class="seg${heatMode === 'accuracy' ? ' on' : ''}" data-h="accuracy">accuracy</button>
              <button class="seg${heatMode === 'speed' ? ' on' : ''}" data-h="speed">speed</button>
            </span>
          </h2>
          <div id="cKeys" class="keymap stats-keymap"></div>
          <p class="muted small" id="keyNote"></p>
        </section>

        <section class="card"><h2>badges <span class="muted small">${Object.keys(p.badges).length} / ${BADGES.length}</span></h2>
          <div class="badges">${BADGES.map((b) => {
            const when = p.badges[b.id];
            return `<div class="badge${when ? ' got' : ''}" title="${esc(b.desc)}"><span class="bi">${when ? b.icon : icon('lock', 20)}</span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small>${when ? `<small class="muted">${esc(fmtDate(when).split(' ').slice(0, 3).join(' '))}</small>` : ''}</div>`;
          }).join('')}</div>
        </section>

        <section class="card"><h2>recent results ${rows.length ? `<button class="btn small danger" data-a="wipe">${icon('trash', 14)} delete history</button>` : ''}</h2>${historyTable(rows)}</section>
      </div>`;

    if (rows.length) {
      const recent = rows.slice(-100);
      const startNo = rows.length - recent.length + 1;
      const xs = recent.map((_, i) => startNo + i);
      const vals = recent.map((r) => r.wpm);
      const mov = vals.map((_, i) => avg(vals.slice(Math.max(0, i - 9), i + 1)));
      lineChart(root.querySelector('#cHist'), {
        xs, xTitle: 'test', yTitle: 'wpm', smooth: false, dots: recent.length <= 40,
        series: [{ name: 'wpm', color: 'var(--main)', values: vals }, { name: 'average of 10', color: 'var(--sub)', values: mov, dashed: true }],
      });
      const buckets = new Map();
      for (const w of wpms) buckets.set(Math.floor(w / 10), (buckets.get(Math.floor(w / 10)) || 0) + 1);
      const lo = Math.min(...buckets.keys());
      const hi = Math.max(...buckets.keys());
      const labels = [];
      const values = [];
      for (let b = lo; b <= hi; b++) { labels.push(`${b * 10}`); values.push(buckets.get(b) || 0); }
      barChart(root.querySelector('#cDist'), { labels, values, highlight: Math.floor(wpms[wpms.length - 1] / 10) - lo });
    }

    const counts = {};
    for (const h of all) { const k = dayKey(new Date(h.ts)); counts[k] = (counts[k] || 0) + 1; }
    heatmap(root.querySelector('#cHeat'), { counts });
    drawKeys();
  }

  function pbTable() {
    const entries = Object.entries(records.pbs).map(([k, v]) => {
      const [mode, m2, lang, fl] = k.split('|');
      return { mode, m2, lang, fl, ...v };
    });
    if (!entries.length) return '<p class="muted">No personal bests yet.</p>';
    const order = { time: 0, words: 1, quote: 2 };
    entries.sort((a, b) => (order[a.mode] - order[b.mode]) || (Number(a.m2) - Number(b.m2)) || a.lang.localeCompare(b.lang));
    return `<div class="table-wrap"><table><thead><tr><th>mode</th><th>setting</th><th>language</th><th>wpm</th><th>acc</th><th>consistency</th><th>date</th></tr></thead><tbody>
      ${entries.map((e) => `<tr><td>${esc(e.mode)}</td><td>${esc(e.m2)}${e.fl === '10' ? ' · punct' : e.fl === '01' ? ' · nums' : e.fl === '11' ? ' · punct · nums' : ''}</td><td>${esc(LANGUAGES[e.lang]?.label || e.lang)}</td><td class="hl">${Math.round(e.wpm)}</td><td>${Math.round(e.acc)}%</td><td>${Math.round(e.cons)}%</td><td>${esc(fmtDate(e.ts).split(' ').slice(0, 3).join(' '))}</td></tr>`).join('')}
      </tbody></table></div>`;
  }

  function historyTable(rows) {
    if (!rows.length) return '<p class="muted">Nothing here yet.</p>';
    const list = rows.slice(-50).reverse();
    return `<div class="table-wrap"><table><thead><tr><th>date</th><th>test</th><th>wpm</th><th>raw</th><th>acc</th><th>cons</th><th>time</th><th>chars</th></tr></thead><tbody>
      ${list.map((h) => `<tr><td>${esc(fmtDate(h.ts))}</td><td>${esc(modeLabel(h))} <span class="muted">${esc(LANGUAGES[h.lang]?.label || h.lang)} ${esc(flags(h))}</span></td><td class="hl">${Math.round(h.wpm)}</td><td>${Math.round(h.raw)}</td><td>${Math.round(h.acc)}%</td><td>${Math.round(h.cons)}%</td><td>${Math.round(h.time)}s</td><td class="muted">${h.ch.join('/')}</td></tr>`).join('')}
      </tbody></table></div>`;
  }

  function drawKeys() {
    const host = root.querySelector('#cKeys');
    if (!host) return;
    const km = new Keymap(host);
    const ks = records.keystats;
    const t = themeVars();
    const colors = {};
    const titles = {};
    const speedVals = Object.entries(ks).filter(([, s]) => s.n >= 5).map(([, s]) => s.ms / s.n);
    const lo = Math.min(...speedVals, Infinity);
    const hi = Math.max(...speedVals, -Infinity);
    let used = 0;
    for (const [k, s] of Object.entries(ks)) {
      const total = s.h + s.m;
      if (total < 8) continue;
      const acc = s.h / total;
      const ms = s.n ? s.ms / s.n : 0;
      titles[k] = `${k}: ${(acc * 100).toFixed(1)}% accuracy, ${ms ? `${Math.round(ms)} ms average` : 'no speed data'}, ${total} presses`;
      if (heatMode === 'accuracy') colors[k] = mix(t.main, t.error, clamp((1 - acc) / 0.15, 0, 1));
      else if (s.n >= 5 && hi > lo) colors[k] = mix(t.main, t.error, clamp((ms - lo) / (hi - lo), 0, 1));
      used++;
    }
    km.setHeat(colors, titles);
    root.querySelector('#keyNote').textContent = used
      ? (heatMode === 'accuracy' ? 'Keys turn red where you make more mistakes. Hover a key for details.' : 'Keys turn red where you are slowest. Hover a key for details.')
      : 'Finish a few tests (words or time mode) and your weak keys will show up here.';
  }

  root.addEventListener('change', (e) => {
    const f = e.target.dataset?.f;
    if (!f) return;
    if (f === 'mode') fMode = e.target.value;
    else fLang = e.target.value;
    draw();
  });
  root.addEventListener('click', (e) => {
    const h = e.target.closest('[data-h]');
    if (h) { heatMode = h.dataset.h; draw(); return; }
    if (e.target.closest('[data-a="wipe"]')) deleteHistory().then((done) => { if (done) draw(); });
  });
  const off = bus.on('profile:changed', draw);
  draw();
  return { destroy() { off(); root.innerHTML = ''; } };
}
