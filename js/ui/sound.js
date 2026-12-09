// Key sounds, synthesised with the Web Audio API (no audio files needed).
import { config } from '../core/config.js';

let ctx = null;
let noise = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Browsers only allow audio after a user gesture - call this from a key press / click. */
export function unlock() {
  if (!config.get('soundVolume')) return;
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

const jitter = (n) => n * (0.93 + Math.random() * 0.14);

function burst({ freq, q = 1, dur = 0.03, gain = 0.5, type = 'bandpass', delay = 0 }) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = jitter(freq);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t, Math.random() * 0.1);
  src.stop(t + dur + 0.02);
}

function tone({ freq, to = null, dur = 0.06, type = 'sine', gain = 0.3, delay = 0 }) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(jitter(freq), t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const volume = () => config.get('soundVolume') / 100;

export function playKey(ok = true) {
  const v = volume();
  if (!v) return;
  const c = ensure();
  if (!c) return;
  if (!ok) {
    if (config.get('errorSound')) tone({ freq: 130, to: 80, dur: 0.12, type: 'sawtooth', gain: 0.16 * v });
    return;
  }
  switch (config.get('soundStyle')) {
    case 'beep':
      tone({ freq: 880, dur: 0.05, gain: 0.22 * v });
      break;
    case 'pop':
      tone({ freq: 720, to: 260, dur: 0.07, gain: 0.32 * v });
      break;
    case 'typewriter':
      burst({ freq: 1800, type: 'highpass', dur: 0.06, gain: 0.45 * v });
      tone({ freq: 150, type: 'square', dur: 0.03, gain: 0.08 * v });
      break;
    case 'nk':
      burst({ freq: 1400, q: 1, dur: 0.05, gain: 0.5 * v });
      burst({ freq: 3500, q: 2, dur: 0.02, gain: 0.3 * v, delay: 0.02 });
      break;
    default: // click
      burst({ freq: 2800, q: 2, dur: 0.035, gain: 0.55 * v });
      burst({ freq: 420, type: 'lowpass', dur: 0.02, gain: 0.35 * v });
  }
}

export function playFinish() {
  const v = volume();
  if (!v || !ensure()) return;
  tone({ freq: 659, dur: 0.14, gain: 0.2 * v });
  tone({ freq: 880, dur: 0.22, gain: 0.2 * v, delay: 0.13 });
}

export function playFail() {
  const v = volume();
  if (!v || !ensure()) return;
  tone({ freq: 220, to: 110, dur: 0.3, type: 'triangle', gain: 0.25 * v });
}

/** Used by the settings page so you can hear a style straight away. */
export function previewSound() {
  unlock();
  playKey(true);
}
