import test from 'node:test';
import assert from 'node:assert/strict';
import { records, pbKey } from '../js/core/records.js';
import { levelFromXp, xpForLevel, xpForResult, BADGES } from '../js/core/progression.js';
import { mix, isValidHex, dayKey, addDays, fmtDuration } from '../js/core/util.js';

const desc = (o = {}) => ({ mode: 'time', m2: 30, language: 'english', punctuation: false, numbers: false, difficulty: 'normal', ...o });
const result = (o = {}) => ({
  wpm: 60, raw: 64, acc: 96, consistency: 80, time: 30,
  chars: { correct: 150, incorrect: 4, extra: 0, missed: 0 }, keyStats: {}, ...o,
});

test('personal bests only move up, and are kept per setup', () => {
  records.clearHistory();
  const a = records.addResult(desc(), result({ wpm: 50 }));
  assert.equal(a.isPb, true);
  assert.equal(a.prevPb, null);
  const b = records.addResult(desc(), result({ wpm: 45 }));
  assert.equal(b.isPb, false);
  const c = records.addResult(desc(), result({ wpm: 70 }));
  assert.equal(c.isPb, true);
  assert.equal(c.prevPb.wpm, 50);
  // a different setup has its own record
  assert.equal(records.addResult(desc({ m2: 60 }), result({ wpm: 10 })).isPb, true);
  assert.equal(records.addResult(desc({ punctuation: true }), result({ wpm: 10 })).isPb, true);
  assert.notEqual(pbKey(desc()), pbKey(desc({ punctuation: true })));
  // zen / custom / daily results never set a PB
  assert.equal(records.addResult(desc({ mode: 'zen', m2: 'free' }), result({ wpm: 999 })).isPb, false);
  assert.equal(records.addResult(desc({ mode: 'daily', m2: '2026-01-01' }), result({ wpm: 999 })).isPb, false);
});

test('xp, levels and badges', () => {
  assert.equal(levelFromXp(0), 1);
  assert.equal(levelFromXp(xpForLevel(5)), 5);
  assert.equal(levelFromXp(xpForLevel(5) - 1), 4);
  assert.ok(xpForResult(result({ time: 60, acc: 100 }), true) > xpForResult(result({ time: 60, acc: 100 }), false));
  assert.ok(xpForResult(result({ time: 0, acc: 0 }), false) >= 1);

  records.clearHistory();
  records.prof.badges = {};
  const r = records.addResult(desc(), result({ wpm: 105, acc: 100, consistency: 90, time: 60 }));
  const ids = r.badges.map((b) => b.id);
  for (const id of ['first_steps', 'wpm_30', 'wpm_50', 'wpm_70', 'wpm_100', 'flawless', 'steady']) assert.ok(ids.includes(id), `missing badge ${id}`);
  assert.ok(!ids.includes('wpm_130'));
  // badges are only awarded once
  assert.equal(records.addResult(desc(), result({ wpm: 105, acc: 100, consistency: 90, time: 60 })).badges.length, 0);
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
});

test('streak counts consecutive days', () => {
  records.clearHistory();
  records.addResult(desc(), result());
  assert.equal(records.currentStreak(), 1);
  records.addResult(desc(), result()); // same day: unchanged
  assert.equal(records.currentStreak(), 1);
  records.prof.streak.last = addDays(dayKey(), -1); // pretend yesterday was the last day
  records.prof.streak.count = 4;
  records.addResult(desc(), result());
  assert.equal(records.prof.streak.count, 5);
  records.prof.streak.last = addDays(dayKey(), -5); // a gap resets it
  assert.equal(records.currentStreak(), 0);
});

test('weak keys: only keys that are really inaccurate or slow', () => {
  records.clearHistory();
  const k = records.keystats;
  // plenty of healthy keys with a typical speed of ~100 ms
  for (const c of 'etaoinsrh') k[c] = { h: 200, m: 2, ms: 100 * 150, n: 150 };
  assert.deepEqual(records.weakKeys(), [], 'a healthy keyboard has no weak keys');
  k.q = { h: 10, m: 30, ms: 0, n: 0 }; // very inaccurate
  k.z = { h: 40, m: 20, ms: 0, n: 0 };
  k.j = { h: 60, m: 0, ms: 300 * 50, n: 50 }; // accurate but 3x slower than usual
  k.b = { h: 5, m: 5, ms: 0, n: 0 }; // too little data (10 presses)
  const weak = records.weakKeys();
  assert.equal(weak[0], 'q', 'the least accurate key comes first');
  assert.ok(weak.includes('z'));
  assert.ok(weak.includes('j'), 'slow-but-accurate keys count too');
  assert.ok(!weak.includes('b'));
  assert.ok(!weak.includes('e'));
  assert.equal(records.weakKeys(1).length, 1);
});

test('clearHistory keeps badges but resets numbers', () => {
  records.addResult(desc(), result({ wpm: 80 }));
  const had = Object.keys(records.profile.badges).length;
  assert.ok(had > 0);
  records.clearHistory();
  assert.equal(records.history.length, 0);
  assert.equal(records.profile.xp, 0);
  assert.equal(Object.keys(records.pbs).length, 0);
  assert.equal(Object.keys(records.profile.badges).length, had);
});

test('util helpers', () => {
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mix('#ff0000', '#00ff00', 0), '#ff0000');
  assert.ok(isValidHex('#abc') && isValidHex('#A1B2C3'));
  assert.ok(!isValidHex('red') && !isValidHex('#12') && !isValidHex('#12345g'));
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(fmtDuration(45), '45s');
  assert.equal(fmtDuration(125), '2m 5s');
  assert.equal(fmtDuration(3700), '1h 1m');
});
