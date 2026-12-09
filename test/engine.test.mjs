import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES,
  TypingSession,
  generateWords,
  computeWpm,
  computeRawWpm,
  computeAccuracy,
  computeConsistency,
} from '../js/engine.js';

const LIST = ['alpha', 'bravo', 'charlie', 'delta'];

function session(overrides = {}) {
  return new TypingSession({ mode: 'words', value: 10, words: LIST, ...overrides });
}

function typeString(s, text, t0 = 1000) {
  let t = t0;
  for (const ch of text) {
    s.typeChar(ch, t);
    t += 100;
  }
  return t;
}

test('generateWords returns the requested count', () => {
  assert.equal(generateWords(LIST, 50).length, 50);
});

test('generateWords only picks from the list', () => {
  for (const w of generateWords(LIST, 100)) {
    assert.ok(LIST.includes(w));
  }
});

test('generateWords avoids immediate repeats', () => {
  const out = generateWords(LIST, 60);
  for (let i = 1; i < out.length; i++) {
    assert.notEqual(out[i], out[i - 1]);
  }
});

test('generateWords is deterministic with a seeded rng', () => {
  const a = generateWords(LIST, 20, () => 0.5);
  const b = generateWords(LIST, 20, () => 0.5);
  assert.deepEqual(a, b);
});

test('generateWords rejects an empty list', () => {
  assert.throws(() => generateWords([], 5));
});

test('computeWpm: 60 correct chars in 60s is 12 wpm', () => {
  assert.equal(computeWpm(60, 60000), 12);
});

test('computeWpm: zero elapsed time is 0', () => {
  assert.equal(computeWpm(100, 0), 0);
});

test('computeRawWpm counts all typed chars', () => {
  assert.equal(computeRawWpm(50, 30000), 20);
});

test('computeAccuracy: perfect when nothing typed', () => {
  assert.equal(computeAccuracy(0, 0), 100);
});

test('computeAccuracy: 3 of 4 correct is 75%', () => {
  assert.equal(computeAccuracy(3, 4), 75);
});

test('computeConsistency: steady samples give 100', () => {
  assert.equal(computeConsistency([40, 40, 40, 40]), 100);
});

test('computeConsistency: erratic samples score lower', () => {
  const steady = computeConsistency([50, 50, 50, 50, 50]);
  const erratic = computeConsistency([10, 90, 10, 90, 10]);
  assert.ok(erratic < steady);
});

test('computeConsistency: single sample is 100', () => {
  assert.equal(computeConsistency([42]), 100);
});

test('session rejects unknown mode', () => {
  assert.throws(() => session({ mode: 'zen' }));
});

test('session rejects empty words', () => {
  assert.throws(() => session({ words: [] }));
});

test('first character starts the session', () => {
  const s = session();
  assert.equal(s.started, false);
  s.typeChar('a', 1000);
  assert.equal(s.started, true);
  assert.equal(s.startedAt, 1000);
});

test('typing advances within a word', () => {
  const s = session();
  typeString(s, 'alp');
  assert.equal(s.currentTyped, 'alp');
  assert.equal(s.wordIndex, 0);
});

test('space completes a word and moves on', () => {
  const s = session();
  typeString(s, 'alpha ');
  assert.equal(s.wordIndex, 1);
  assert.equal(s.currentTyped, '');
});

test('leading space is ignored', () => {
  const s = session();
  s.typeChar(' ', 1000);
  assert.equal(s.wordIndex, 0);
  assert.equal(s.currentTyped, '');
});

test('backspace removes within the word', () => {
  const s = session();
  typeString(s, 'alp');
  s.backspace();
  assert.equal(s.currentTyped, 'al');
});

test('backspace at word start returns to the previous word', () => {
  const s = session();
  typeString(s, 'alpha ');
  s.backspace();
  assert.equal(s.wordIndex, 0);
  assert.equal(s.currentTyped, 'alpha');
});

test('extra characters are capped', () => {
  const s = session();
  typeString(s, 'alpha' + 'x'.repeat(20));
  assert.equal(s.currentTyped.length, 'alpha'.length + 10);
});

test('words mode finishes when the last word is fully typed', () => {
  const s = session({ value: 10, words: ['ab', 'cd'] });
  typeString(s, 'ab cd');
  assert.equal(s.finished, true);
});

test('words mode finishes on space after the last word', () => {
  const s = session({ value: 10, words: ['ab', 'cd'] });
  typeString(s, 'ab c ');
  assert.equal(s.finished, true);
});

test('perfect run: correct chars include completed-word spaces', () => {
  const s = session({ value: 10, words: ['ab', 'cd'] });
  typeString(s, 'ab cd', 0); // 5 chars + 1 space typed in 500ms
  const r = s.results();
  // correct = 4 letters + 2 spaces = 6; finished at the last char, t=400ms
  // (6/5)/(0.4/60) = 180
  assert.equal(r.wpm, 180);
  assert.equal(r.accuracy, 100);
});

test('mistakes lower accuracy and count as incorrect', () => {
  const s = session({ value: 10, words: ['ab', 'cd'] });
  typeString(s, 'ax cd');
  const r = s.results();
  assert.equal(r.characters.incorrect, 1);
  assert.ok(r.accuracy < 100);
});

test('extra chars are reported separately', () => {
  const s = session({ value: 10, words: ['ab', 'cd'] });
  typeString(s, 'abzz cd');
  const r = s.results();
  assert.equal(r.characters.extra, 2);
});

test('missing letters count as missed', () => {
  const s = session({ value: 10, words: ['ab', 'cdef'] });
  typeString(s, 'ab cd ');
  const r = s.results();
  assert.equal(r.characters.missed, 2);
});

test('time mode remaining counts down', () => {
  const s = session({ mode: 'time', value: 30 });
  assert.equal(s.remainingMs(0), 30000);
  s.typeChar('a', 1000);
  assert.equal(s.remainingMs(6000), 25000);
});

test('time mode finishes by the clock', () => {
  const s = session({ mode: 'time', value: 30 });
  s.typeChar('a', 1000);
  assert.ok(s.remainingMs(31001) <= 0);
  s.finish(31001);
  const r = s.results();
  assert.equal(r.mode, 'time');
  assert.equal(r.value, 30);
});

test('results before finish throws', () => {
  const s = session();
  assert.throws(() => s.results());
});

test('recordSample collects raw wpm samples', () => {
  const s = session();
  typeString(s, 'alpha', 0);
  s.recordSample(1000);
  s.recordSample(2000);
  assert.equal(s.samples.length, 2);
});

test('addWords extends a time-mode session', () => {
  const s = session({ mode: 'time', value: 60, words: ['ab'] });
  s.addWords(['cd', 'ef']);
  assert.equal(s.words.length, 3);
});

test('MODES exposes the documented options', () => {
  assert.deepEqual(MODES.time, [15, 30, 60, 120]);
  assert.deepEqual(MODES.words, [10, 25, 50, 100]);
});
