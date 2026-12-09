// Word / quote generation. Deterministic when you hand it a seeded rng (used by the daily test).
import { LANGUAGES } from '../data/words.js';
import { QUOTES } from '../data/quotes.js';

/** Small, fast seeded PRNG (mulberry32). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a string hash -> 32-bit seed. */
export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];

export function listLanguages() {
  return Object.entries(LANGUAGES).map(([id, l]) => ({ id, label: l.label, group: l.group }));
}

function pickWord(pool, rng, prev) {
  let w = pick(pool, rng);
  for (let tries = 0; tries < 6 && w === prev; tries++) w = pick(pool, rng);
  return w;
}

const VOWELS = 'aeiou';
const CONSONANTS = 'bcdfghjklmnprstvwy';

/** A pronounceable made-up word that contains the given key (used to drill rare letters). */
function drillWord(keys, rng) {
  const k = pick(keys, rng);
  const V = () => pick([...VOWELS], rng);
  const C = () => pick([...CONSONANTS], rng);
  if (!/^[a-z]$/.test(k)) return `${C()}${V()}${C()}${V()}${k}`; // punctuation / digits: glue to a short word
  const n = 2 + Math.floor(rng() * 2);
  const at = Math.floor(rng() * n);
  let out = '';
  for (let i = 0; i < n; i++) {
    if (i !== at) out += C() + V();
    else if (k === 'q') out += 'qu' + V();
    else if (VOWELS.includes(k)) out += C() + k;
    else out += rng() < 0.5 ? k + V() : V() + k;
  }
  return out;
}

function randomNumber(rng) {
  const digits = 1 + Math.floor(rng() * 4);
  let s = String(1 + Math.floor(rng() * 9));
  for (let i = 1; i < digits; i++) s += Math.floor(rng() * 10);
  return s;
}

/** Add capitals and punctuation in a natural-ish way. */
export function applyPunctuation(words, rng) {
  const out = [];
  let sentenceLen = 0;
  let startOfSentence = true;
  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    if (startOfSentence) w = w.charAt(0).toUpperCase() + w.slice(1);
    startOfSentence = false;
    sentenceLen++;
    const r = rng();
    const isLast = i === words.length - 1;
    if (isLast || (sentenceLen >= 4 && r < 0.14)) {
      const e = rng();
      w += e < 0.72 ? '.' : e < 0.86 ? '?' : '!';
      startOfSentence = true;
      sentenceLen = 0;
    } else if (r < 0.22) w += ',';
    else if (r < 0.235) w += ';';
    else if (r < 0.25) w += ':';
    else if (r < 0.27) w = `"${w}"`;
    else if (r < 0.285) w = `(${w})`;
    else if (r < 0.295 && !startOfSentence) w = `${w} -`;
    out.push(w);
  }
  return out.join(' ').split(' ');
}

/**
 * @param {object} o
 *   language, count, punctuation, numbers, rng, weakKeys (array of chars to drill), previous (last word)
 */
export function generateWords(o = {}) {
  const { language = 'english', count = 50, punctuation = false, numbers = false, rng = Math.random, weakKeys = null } = o;
  const lang = LANGUAGES[language] || LANGUAGES.english;
  const base = lang.words;
  const pool = base;
  const wk = weakKeys && weakKeys.length ? weakKeys.map((k) => k.toLowerCase()) : null;
  const hit = wk ? base.filter((w) => wk.some((k) => w.includes(k))) : [];
  const words = [];
  let prev = o.previous || '';
  for (let i = 0; i < count; i++) {
    let w;
    if (numbers && rng() < 0.12) w = randomNumber(rng);
    else if (wk && rng() < 0.85) {
      // enough real words -> use them; otherwise mix a few real hits with made-up drill words
      w = hit.length >= 12 || (hit.length && rng() < 0.4) ? pickWord(hit, rng, prev) : drillWord(wk, rng);
    } else w = pickWord(pool, rng, prev);
    words.push(w);
    prev = w;
  }
  return punctuation && !lang.code ? applyPunctuation(words, rng) : words;
}

/** bucket: 'short' | 'medium' | 'long' | 'all'. Returns { words, source, id } */
export function pickQuote({ bucket = 'medium', language = 'english', rng = Math.random, avoidId = null } = {}) {
  const set = QUOTES.filter((q) => q.lang === (language === 'hinglish' ? 'hi' : 'en'));
  const sizeOf = (q) => (q.text.length < 110 ? 'short' : q.text.length < 250 ? 'medium' : 'long');
  let pool = bucket === 'all' ? set : set.filter((q) => sizeOf(q) === bucket);
  if (!pool.length) pool = set;
  let q = pick(pool, rng);
  for (let tries = 0; tries < 5 && q.id === avoidId && pool.length > 1; tries++) q = pick(pool, rng);
  return { words: q.text.split(/\s+/).filter(Boolean), source: q.source, id: q.id };
}

export function wordsFromText(text) {
  return String(text || '').split(/\s+/).filter(Boolean);
}
