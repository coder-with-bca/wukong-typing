// XP, levels and badges. Everything is computed locally.

export const levelFromXp = (xp) => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 40));
export const xpForLevel = (level) => 40 * (level - 1) ** 2;

export function levelProgress(xp) {
  const lvl = levelFromXp(xp);
  const from = xpForLevel(lvl);
  const to = xpForLevel(lvl + 1);
  return { level: lvl, into: xp - from, need: to - from, pct: (xp - from) / (to - from) };
}

export function xpForResult(r, isPb) {
  const base = r.time * (0.5 + r.acc / 200);
  return Math.max(1, Math.round(base + (isPb ? 10 : 0)));
}

// ctx = { p: profile, entry: result just saved, hist: history array }
const longEnough = (ctx) => ctx.entry.time >= 15 && ctx.entry.mode !== 'zen';
const speed = (n) => (ctx) => longEnough(ctx) && ctx.entry.wpm >= n;

export const BADGES = [
  { id: 'first_steps', icon: '🌱', name: 'First steps', desc: 'Finish your first test.', test: (c) => c.p.completed >= 1 },
  { id: 'ten_tests', icon: '🍑', name: 'Peach picker', desc: 'Finish 10 tests.', test: (c) => c.p.completed >= 10 },
  { id: 'hundred_tests', icon: '🏯', name: 'Temple regular', desc: 'Finish 100 tests.', test: (c) => c.p.completed >= 100 },
  { id: 'thousand_tests', icon: '🐉', name: 'Dragon palace', desc: 'Finish 1000 tests.', test: (c) => c.p.completed >= 1000 },
  { id: 'wpm_30', icon: '🪶', name: 'Feather touch', desc: 'Reach 30 wpm (15s+ test).', test: speed(30) },
  { id: 'wpm_50', icon: '☁️', name: 'Cloud rider', desc: 'Reach 50 wpm (15s+ test).', test: speed(50) },
  { id: 'wpm_70', icon: '🌪️', name: 'Whirlwind', desc: 'Reach 70 wpm (15s+ test).', test: speed(70) },
  { id: 'wpm_100', icon: '⚡', name: 'Lightning staff', desc: 'Reach 100 wpm (15s+ test).', test: speed(100) },
  { id: 'wpm_130', icon: '🔥', name: 'Flaming eyes', desc: 'Reach 130 wpm (15s+ test).', test: speed(130) },
  { id: 'wpm_160', icon: '👑', name: 'Monkey king', desc: 'Reach 160 wpm (15s+ test).', test: speed(160) },
  { id: 'flawless', icon: '🎯', name: 'Flawless', desc: '100% accuracy in a 30s+ test.', test: (c) => c.entry.acc === 100 && c.entry.time >= 30 && c.entry.mode !== 'zen' },
  { id: 'steady', icon: '🧘', name: 'Steady hands', desc: '85%+ consistency in a 30s+ test.', test: (c) => c.entry.cons >= 85 && c.entry.time >= 30 && c.entry.mode !== 'zen' },
  { id: 'marathon', icon: '🏃', name: 'Long march', desc: 'Complete a test of 2 minutes or more.', test: (c) => c.entry.time >= 119 },
  { id: 'hour', icon: '⏳', name: 'One hour', desc: 'Type for 1 hour in total.', test: (c) => c.p.timeTyping >= 3600 },
  { id: 'ten_hours', icon: '🕰️', name: 'Ten hours', desc: 'Type for 10 hours in total.', test: (c) => c.p.timeTyping >= 36000 },
  { id: 'streak_3', icon: '🕯️', name: 'Three days', desc: 'Practice 3 days in a row.', test: (c) => c.p.streak.best >= 3 },
  { id: 'streak_7', icon: '📿', name: 'One week', desc: 'Practice 7 days in a row.', test: (c) => c.p.streak.best >= 7 },
  { id: 'streak_30', icon: '🏔️', name: 'One month', desc: 'Practice 30 days in a row.', test: (c) => c.p.streak.best >= 30 },
  { id: 'night_owl', icon: '🦉', name: 'Night owl', desc: 'Finish a test between midnight and 4 AM.', test: (c) => new Date(c.entry.ts).getHours() < 4 },
  { id: 'early_bird', icon: '🐦', name: 'Early bird', desc: 'Finish a test between 4 and 7 AM.', test: (c) => { const h = new Date(c.entry.ts).getHours(); return h >= 4 && h < 7; } },
  { id: 'shape_shifter', icon: '🐒', name: 'Shape-shifter', desc: 'Try 12 different test setups.', test: (c) => c.p.configs.length >= 12 },
  { id: 'polyglot', icon: '🌏', name: 'Polyglot', desc: 'Finish tests in 3 different languages.', test: (c) => new Set(c.hist.map((h) => h.lang)).size >= 3 },
  { id: 'daily', icon: '📅', name: 'Daily challenger', desc: 'Complete a daily challenge.', test: (c) => c.entry.mode === 'daily' },
];

export function evaluateBadges(ctx) {
  const earned = [];
  for (const b of BADGES) {
    if (!ctx.p.badges[b.id] && b.test(ctx)) {
      ctx.p.badges[b.id] = ctx.entry.ts;
      earned.push(b);
    }
  }
  return earned;
}
