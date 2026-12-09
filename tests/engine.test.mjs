import test from 'node:test';
import assert from 'node:assert/strict';
import { TypingTest, consistencyFromSamples, replay } from '../js/engine/engine.js';
import { generateWords, mulberry32, hashSeed, applyPunctuation, pickQuote, wordsFromText } from '../js/engine/generator.js';
import { LANGUAGES } from '../js/data/words.js';
import { QUOTES } from '../js/data/quotes.js';

/** Type a string into the engine, 100 ms per key. Returns the last timestamp used. */
function typeText(eng, text, start = 0, step = 100) {
  let t = start;
  for (const ch of text) {
    eng.input(ch, t);
    t += step;
  }
  return t;
}

test('perfect run on a finite test', () => {
  const eng = new TypingTest(['ab', 'cd', 'ef', 'gh', 'ij'], { kind: 'finite' });
  typeText(eng, 'ab cd ef gh ij', 0, 100);
  assert.ok(eng.finished);
  const r = eng.results();
  assert.equal(r.acc, 100);
  assert.equal(r.chars.correct, 10);
  assert.equal(r.chars.incorrect, 0);
  // 10 letters + 4 spaces = 14 chars; finished at t=1300ms -> 14/5/(1.3/60)
  assert.equal(r.wpm, Math.round((14 / 5 / (1300 / 60000)) * 100) / 100);
});

test('space on an empty word is ignored', () => {
  const eng = new TypingTest(['abc', 'def'], { kind: 'finite' });
  assert.equal(eng.input(' ', 0).type, 'blocked');
  assert.equal(eng.started, false);
  eng.input('a', 10);
  assert.equal(eng.wordIndex, 0);
});

test('wrong letters hurt accuracy and make the word not count', () => {
  const eng = new TypingTest(['cat', 'dog'], { kind: 'finite' });
  typeText(eng, 'cxt dog', 0, 100);
  const r = eng.results();
  assert.equal(r.chars.incorrect, 1);
  assert.equal(r.chars.correct, 5);
  // keystrokes: c x t (space) d o g -> 7 keystrokes, 2 wrong (x and the space after a bad word)
  assert.equal(r.keys.total, 7);
  assert.equal(r.keys.incorrect, 2);
  // only "dog" counted toward wpm
  assert.equal(r.wpm, Math.round((3 / 5 / (600 / 60000)) * 100) / 100);
});

test('backspace fixes a word but the wrong keystroke stays in accuracy', () => {
  const eng = new TypingTest(['ab'], { kind: 'finite' });
  eng.input('x', 0);
  eng.backspace(100);
  eng.input('a', 200);
  eng.input('b', 300);
  assert.ok(eng.finished);
  const r = eng.results();
  assert.equal(r.keys.total, 3);
  assert.equal(r.acc, 66.67);
  assert.equal(r.chars.incorrect, 0);
});

test('can go back to a wrong word, but a correct word is locked', () => {
  const eng = new TypingTest(['aa', 'bb', 'cc'], { kind: 'finite' });
  typeText(eng, 'ax ', 0);
  assert.equal(eng.wordIndex, 1);
  assert.equal(eng.backspace(1000).type, 'word-back');
  assert.equal(eng.wordIndex, 0);
  assert.equal(eng.typed[0], 'ax');
  eng.backspace(1100);
  eng.input('a', 1200);
  eng.input(' ', 1300);
  assert.equal(eng.wordIndex, 1);
  assert.equal(eng.backspace(1400).type, 'blocked');
  assert.equal(eng.wordIndex, 1);
});

test('freedom mode allows going back to correct words', () => {
  const eng = new TypingTest(['aa', 'bb'], { kind: 'finite', cfg: { freedom: true } });
  typeText(eng, 'aa ', 0);
  assert.equal(eng.backspace(900).type, 'word-back');
});

test('confidence modes limit backspace', () => {
  const on = new TypingTest(['aa', 'bb'], { kind: 'finite', cfg: { confidence: 'on' } });
  typeText(on, 'ax ', 0);
  assert.equal(on.backspace(500).type, 'blocked'); // cannot go back to previous word
  on.input('b', 600);
  assert.equal(on.backspace(700).type, 'back'); // but can delete letters

  const max = new TypingTest(['aa', 'bb'], { kind: 'finite', cfg: { confidence: 'max' } });
  max.input('a', 0);
  assert.equal(max.backspace(100).type, 'blocked');
});

test('expert fails on a wrong word, master fails on a wrong letter', () => {
  const ex = new TypingTest(['cat', 'dog'], { kind: 'finite', cfg: { difficulty: 'expert' } });
  typeText(ex, 'cxt', 0);
  assert.equal(ex.failed, false);
  const res = ex.input(' ', 400);
  assert.equal(res.type, 'fail');
  assert.ok(ex.finished && ex.failed);
  assert.equal(ex.failReason, 'word');

  const ma = new TypingTest(['cat', 'dog'], { kind: 'finite', cfg: { difficulty: 'master' } });
  ma.input('c', 0);
  assert.equal(ma.input('z', 100).type, 'fail');
  assert.equal(ma.failReason, 'letter');
});

test('stop on error: letter rejects the key, word blocks the space', () => {
  const l = new TypingTest(['cat'], { kind: 'finite', cfg: { stopOnError: 'letter' } });
  l.input('x', 0);
  assert.equal(l.typed[0], '');
  assert.equal(l.keys.incorrect, 1);
  l.input('c', 100);
  assert.equal(l.typed[0], 'c');

  const w = new TypingTest(['cat', 'dog'], { kind: 'finite', cfg: { stopOnError: 'word' } });
  typeText(w, 'cxt', 0);
  assert.equal(w.input(' ', 400).type, 'rejected');
  assert.equal(w.wordIndex, 0);
});

test('extra letters are capped', () => {
  const eng = new TypingTest(['a', 'b'], { kind: 'finite' });
  for (let i = 0; i < 40; i++) eng.input('z', i * 10);
  assert.equal(eng.typed[0].length, 1 + 12);
  assert.equal(eng.input('z', 999).type, 'blocked');
});

test('timed test: unfinished correct word counts, wrong one does not', () => {
  const a = new TypingTest(['hello', 'world', 'again'], { kind: 'timed', cfg: { duration: 10 } });
  typeText(a, 'hello wor', 0, 100);
  a.finish(10000, 10000);
  assert.equal(a.results().wpm, Math.round(((5 + 1 + 3) / 5 / (10 / 60)) * 100) / 100);

  const b = new TypingTest(['hello', 'world', 'again'], { kind: 'timed', cfg: { duration: 10 } });
  typeText(b, 'hello wxr', 0, 100);
  b.finish(10000, 10000);
  assert.equal(b.results().wpm, Math.round(((5 + 1) / 5 / (10 / 60)) * 100) / 100);
});

test('timed test can be extended with more words', () => {
  const eng = new TypingTest(['aa'], { kind: 'timed', cfg: { duration: 5 } });
  eng.appendWords(['bb', 'cc']);
  typeText(eng, 'aa bb ', 0);
  assert.equal(eng.wordIndex, 2);
  assert.equal(eng.words.length, 3);
});

test('zen mode: everything is correct, words accumulate, backspace works', () => {
  const eng = new TypingTest([], { kind: 'zen' });
  typeText(eng, 'hi there', 0, 200);
  assert.equal(eng.wordIndex, 1);
  assert.equal(eng.typed[1], 'there');
  eng.input(' ', 2000);
  assert.equal(eng.wordIndex, 2);
  assert.equal(eng.backspace(2100).type, 'word-back');
  assert.equal(eng.wordIndex, 1);
  eng.finish(3000, 3000);
  const r = eng.results();
  assert.equal(r.acc, 100);
  assert.ok(r.wpm > 0);
});

test('samples are recorded per second and drive consistency', () => {
  const eng = new TypingTest(Array(40).fill('a'), { kind: 'timed', cfg: { duration: 3 } });
  for (let s = 0; s < 3; s++) {
    // 4 words ("a ") = 8 keystrokes in every second
    for (let i = 0; i < 4; i++) {
      eng.input('a', s * 1000 + i * 200);
      eng.input(' ', s * 1000 + i * 200 + 100);
    }
    eng.sample((s + 1) * 1000);
  }
  eng.finish(3000, 3000);
  const r = eng.results();
  assert.equal(r.samples.length, 3);
  assert.ok(r.samples.every((x) => x.raw === 96));
  assert.equal(r.consistency, 100);
});

test('consistency: steady is high, erratic is low', () => {
  assert.ok(consistencyFromSamples([80, 82, 79, 81, 80]) > 90);
  assert.ok(consistencyFromSamples([10, 140, 5, 130, 20]) < 40);
  assert.equal(consistencyFromSamples([]), 100);
  assert.equal(consistencyFromSamples([0, 0, 0]), 0);
});

test('min wpm and min accuracy fail the test', () => {
  const slow = new TypingTest(['aaaaaaaa'], { kind: 'timed', cfg: { minWpm: 60 } });
  slow.input('a', 0);
  assert.equal(slow.sample(5000).type, 'fail');
  assert.equal(slow.failReason, 'speed');

  const sloppy = new TypingTest(['aaaaaaaaaaaaaaaaaaaa'], { kind: 'timed', cfg: { minAcc: 95 } });
  for (let i = 0; i < 12; i++) sloppy.input(i % 2 ? 'a' : 'x', i * 50);
  assert.equal(sloppy.sample(1000).type, 'fail');
  assert.equal(sloppy.failReason, 'accuracy');
});

test('per-key stats track hits, misses and speed', () => {
  const eng = new TypingTest(['abc'], { kind: 'finite' });
  eng.input('a', 0);
  eng.input('x', 100); // wrong, expected b
  eng.backspace(150);
  eng.input('b', 300);
  eng.input('c', 400);
  const ks = eng.keyStats;
  assert.equal(ks.a.hits, 1);
  assert.equal(ks.b.misses, 1);
  assert.equal(ks.b.hits, 1);
  assert.equal(ks.c.hits, 1);
  assert.equal(ks.c.n, 1);
  assert.equal(ks.c.ms, 100);
});

test('replay of the log reproduces the final state exactly', () => {
  const words = ['quick', 'brown', 'fox', 'jumps'];
  const a = new TypingTest(words, { kind: 'finite' });
  const script = 'quicx';
  let t = 0;
  for (const ch of script) a.input(ch, (t += 90));
  a.backspace((t += 90));
  a.input('k', (t += 90));
  for (const ch of ' brown fox jumps') a.input(ch, (t += 90));
  assert.ok(a.finished);

  const b = replay(new TypingTest(words, { kind: 'finite' }), a.log);
  assert.deepEqual(b.typed, a.typed);
  assert.equal(b.finished, true);
  assert.deepEqual(b.keys, a.keys);
});

// ---------- generator / data ----------

test('seeded generation is deterministic', () => {
  const w1 = generateWords({ count: 30, rng: mulberry32(hashSeed('2026-12-08')) });
  const w2 = generateWords({ count: 30, rng: mulberry32(hashSeed('2026-12-08')) });
  const w3 = generateWords({ count: 30, rng: mulberry32(hashSeed('2026-12-09')) });
  assert.deepEqual(w1, w2);
  assert.notDeepEqual(w1, w3);
  assert.equal(w1.length, 30);
});

test('generator never repeats a word back-to-back and honours numbers', () => {
  const w = generateWords({ count: 400, rng: mulberry32(7), numbers: true });
  for (let i = 1; i < w.length; i++) assert.notEqual(w[i], w[i - 1]);
  assert.ok(w.some((x) => /^\d+$/.test(x)));
});

test('punctuation capitalises sentence starts and ends the text with a mark', () => {
  const w = generateWords({ count: 60, rng: mulberry32(3), punctuation: true });
  assert.match(w[0], /^["(]?[A-Z]/);
  assert.match(w[w.length - 1], /[.?!]["')]?$/);
  assert.ok(w.some((x) => /[,;:]$/.test(x)));
});

test('weak-key drills favour words that contain those keys', () => {
  const w = generateWords({ count: 300, rng: mulberry32(11), weakKeys: ['q', 'z'] });
  const hits = w.filter((x) => /[qz]/.test(x)).length;
  assert.ok(hits / w.length > 0.6, `only ${hits} of ${w.length} words had q or z`);
});

test('word lists are clean', () => {
  for (const [id, lang] of Object.entries(LANGUAGES)) {
    assert.ok(lang.words.length >= 40, `${id} is too short`);
    assert.equal(new Set(lang.words).size, lang.words.length, `${id} has duplicates`);
    for (const w of lang.words) {
      assert.ok(w.length > 0 && !/\s/.test(w), `${id} has a bad token: "${w}"`);
    }
  }
});

test('quotes: buckets exist for both languages and ids are unique', () => {
  assert.equal(new Set(QUOTES.map((x) => x.id)).size, QUOTES.length);
  for (const language of ['english', 'hinglish']) {
    for (const bucket of ['short', 'medium', 'long', 'all']) {
      const qt = pickQuote({ bucket, language, rng: mulberry32(1) });
      assert.ok(qt.words.length > 3, `${language}/${bucket} gave nothing`);
    }
  }
  assert.deepEqual(wordsFromText('  a  b\nc '), ['a', 'b', 'c']);
  assert.ok(applyPunctuation(['x', 'y', 'z', 'w', 'v'], mulberry32(1)).length >= 5);
});
