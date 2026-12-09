// Small dependency-free SVG charts. They use CSS variables so they follow the theme.
import { esc } from '../core/util.js';

function niceMax(v) {
  if (v <= 0) return 10;
  const raw = v / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  return Math.ceil(v / step) * step;
}

function smoothPath(pts) {
  if (pts.length < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/**
 * series: [{ name, color, values, dashed }]; xs: x value per index.
 * errorsAt: indexes (into xs) that should get an error marker on the first series.
 */
export function lineChart(host, { series, xs, errorsAt = [], height = 220, yFmt = (v) => Math.round(v), xFmt = (v) => v, xTitle = '', yTitle = '', smooth = true, area = true, dots = false }) {
  const W = 720;
  const H = height;
  const m = { l: 44, r: 14, t: 14, b: 30 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const n = xs.length;
  if (!n) {
    host.innerHTML = '<div class="empty">not enough data yet</div>';
    return;
  }
  const all = series.flatMap((s) => s.values);
  const yMax = niceMax(Math.max(...all, 1));
  const xMin = xs[0];
  const xMax = xs[n - 1] === xMin ? xMin + 1 : xs[n - 1];
  const X = (x) => m.l + ((x - xMin) / (xMax - xMin)) * iw;
  const Y = (y) => m.t + ih - (y / yMax) * ih;

  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (yMax / 4) * i;
    const y = Y(v);
    g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" class="grid"/><text x="${m.l - 8}" y="${y + 4}" class="tick" text-anchor="end">${esc(yFmt(v))}</text>`;
  }
  const labelCount = Math.min(n, 8);
  for (let i = 0; i < labelCount; i++) {
    const idx = Math.round((i * (n - 1)) / Math.max(labelCount - 1, 1));
    g += `<text x="${X(xs[idx])}" y="${H - 8}" class="tick" text-anchor="middle">${esc(xFmt(xs[idx]))}</text>`;
  }
  if (yTitle) g += `<text x="12" y="${m.t + ih / 2}" class="tick" transform="rotate(-90 12 ${m.t + ih / 2})" text-anchor="middle">${esc(yTitle)}</text>`;
  if (xTitle) g += `<text x="${m.l + iw / 2}" y="${H - 0}" class="tick" text-anchor="middle" dy="-0">${esc(xTitle)}</text>`;

  series.forEach((s, si) => {
    const pts = s.values.map((v, i) => [X(xs[i]), Y(v)]);
    const d = smooth ? smoothPath(pts) : pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    if (area && si === 0 && pts.length > 1) {
      g += `<path d="${d}L${pts[pts.length - 1][0].toFixed(1)},${m.t + ih}L${pts[0][0].toFixed(1)},${m.t + ih}Z" fill="${s.color}" opacity="0.10"/>`;
    }
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${si === 0 ? 2.4 : 2}" stroke-linecap="round" stroke-linejoin="round"${s.dashed ? ' stroke-dasharray="5 5"' : ''}/>`;
    if (dots || pts.length === 1) for (const p of pts) g += `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${s.color}"/>`;
  });
  for (const i of errorsAt) {
    const x = X(xs[i]);
    const y = Y(series[0].values[i]);
    g += `<path d="M${x - 3.5},${y - 3.5}l7,7M${x + 3.5},${y - 3.5}l-7,7" stroke="var(--error)" stroke-width="2" stroke-linecap="round"/>`;
  }
  g += `<line id="hv" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" class="hover-line" visibility="hidden"/>`;

  host.classList.add('chart');
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img">${g}</svg><div class="chart-tip" hidden></div>`;
  const svg = host.querySelector('svg');
  const tip = host.querySelector('.chart-tip');
  const hv = svg.querySelector('#hv');
  const move = (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    let best = 0;
    let bd = Infinity;
    xs.forEach((x, i) => {
      const d = Math.abs(X(x) - px);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    hv.setAttribute('x1', X(xs[best]));
    hv.setAttribute('x2', X(xs[best]));
    hv.setAttribute('visibility', 'visible');
    const rows = series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)}: <b>${esc(yFmt(s.values[best]))}</b></div>`).join('');
    tip.innerHTML = `<div class="tip-h">${esc(xTitle ? `${xTitle} ${xFmt(xs[best])}` : xFmt(xs[best]))}</div>${rows}${errorsAt.includes(best) ? '<div class="tip-err">error(s)</div>' : ''}`;
    tip.hidden = false;
    const hostRect = host.getBoundingClientRect();
    const left = (X(xs[best]) / W) * r.width + (r.left - hostRect.left);
    tip.style.left = `${Math.min(Math.max(left + 12, 4), hostRect.width - 150)}px`;
    tip.style.top = '8px';
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerleave', () => {
    hv.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  });
}

export function barChart(host, { labels, values, height = 170, highlight = -1, valueFmt = (v) => v }) {
  const W = 720;
  const H = height;
  const m = { l: 10, r: 10, t: 22, b: 26 };
  const n = labels.length;
  const max = Math.max(...values, 1);
  const bw = (W - m.l - m.r) / n;
  let g = '';
  values.forEach((v, i) => {
    const h = (v / max) * (H - m.t - m.b);
    const x = m.l + i * bw + bw * 0.12;
    const y = H - m.b - h;
    g += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * 0.76).toFixed(1)}" height="${Math.max(h, v ? 2 : 0).toFixed(1)}" rx="3" fill="${i === highlight ? 'var(--main)' : 'var(--sub)'}" opacity="${i === highlight ? 1 : 0.75}"><title>${esc(labels[i])}: ${esc(valueFmt(v))}</title></rect>`;
    if (v) g += `<text x="${(x + bw * 0.38).toFixed(1)}" y="${(y - 5).toFixed(1)}" class="tick" text-anchor="middle">${esc(valueFmt(v))}</text>`;
    if (n <= 14 || i % Math.ceil(n / 14) === 0) g += `<text x="${(x + bw * 0.38).toFixed(1)}" y="${H - 8}" class="tick" text-anchor="middle">${esc(labels[i])}</text>`;
  });
  host.classList.add('chart');
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img">${g}</svg>`;
}

/** GitHub-style activity grid. counts: { 'YYYY-MM-DD': number } */
export function heatmap(host, { counts, weeks = 26, label = (c, d) => `${c} test${c === 1 ? '' : 's'} on ${d}` }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - today.getDay() - (weeks - 1) * 7);
  const max = Math.max(1, ...Object.values(counts));
  const p2 = (n) => String(n).padStart(2, '0');
  let cells = '';
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + w * 7 + d);
      if (day > today) {
        cells += '<i class="hm-cell none"></i>';
        continue;
      }
      const key = `${day.getFullYear()}-${p2(day.getMonth() + 1)}-${p2(day.getDate())}`;
      const c = counts[key] || 0;
      const lvl = c === 0 ? 0 : Math.min(4, 1 + Math.floor((c / max) * 3.999));
      cells += `<i class="hm-cell l${lvl}" title="${esc(label(c, key))}"></i>`;
    }
  }
  host.innerHTML = `<div class="hm" style="--weeks:${weeks}">${cells}</div>`;
}
