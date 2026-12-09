// Builds a shareable PNG card of a result (drawn on a canvas, nothing leaves the browser).
import { themeVars } from './themes.js';

const FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function loadMark() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = 'assets/logo-mark.svg';
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function buildCard({ r, label, lang }) {
  const t = themeVars();
  const W = 1200;
  const H = 630;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  try { await document.fonts?.ready; } catch { /* ignore */ }

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = t.subAlt;
  roundRect(ctx, 36, 36, W - 72, H - 72, 36);
  ctx.fill();

  const mark = await loadMark();
  if (mark) ctx.drawImage(mark, 80, 72, 92, 92);
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 46px ${FONT}`;
  ctx.fillStyle = t.main;
  ctx.fillText('wukong', 192, 128);
  const wW = ctx.measureText('wukong ').width;
  ctx.fillStyle = t.sub;
  ctx.fillText('typing', 192 + wW, 128);

  const stat = (x, name, value, size, color) => {
    ctx.fillStyle = t.sub;
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText(name, x, 250);
    ctx.fillStyle = color;
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.fillText(value, x, 250 + size * 0.92);
  };
  stat(80, 'wpm', String(Math.round(r.wpm)), 168, t.main);
  stat(560, 'acc', `${Math.round(r.acc)}%`, 168, t.text);

  const small = [['raw', String(Math.round(r.raw))], ['consistency', `${Math.round(r.consistency)}%`], ['time', `${Math.round(r.time)}s`], ['characters', `${r.chars.correct}/${r.chars.incorrect}/${r.chars.extra}/${r.chars.missed}`]];
  small.forEach(([n, v], i) => {
    const x = 80 + i * 270;
    ctx.fillStyle = t.sub;
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(n, x, 500);
    ctx.fillStyle = t.text;
    ctx.font = `700 40px ${FONT}`;
    ctx.fillText(v, x, 548);
  });

  ctx.fillStyle = t.sub;
  ctx.font = `500 22px ${FONT}`;
  ctx.fillText(`${label} · ${lang}`, 80, H - 78 + 8);
  ctx.textAlign = 'right';
  ctx.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), W - 80, H - 78 + 8);
  ctx.textAlign = 'left';
  return cv;
}

const toBlob = (cv) => new Promise((res) => cv.toBlob(res, 'image/png'));

/** Share through the native share sheet when available, otherwise download the PNG. */
export async function shareResult(opts) {
  const cv = await buildCard(opts);
  const blob = await toBlob(cv);
  if (!blob) throw new Error('could not create the image');
  const name = `wukong-typing-${Math.round(opts.r.wpm)}wpm.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My Wukong Typing result' });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}
