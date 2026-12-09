// Local "account": history, personal bests, per-key statistics, XP, streaks and badges.
import { store } from './storage.js';
import { dayKey, addDays, avg } from './util.js';
import { evaluateBadges, levelFromXp, xpForResult } from './progression.js';

const HISTORY_LIMIT = 3000;

const defaultProfile = () => ({
  xp: 0,
  started: 0,
  completed: 0,
  failed: 0,
  timeTyping: 0,
  streak: { last: '', count: 0, best: 0 },
  badges: {},
  configs: [],
  daily: {},
});

export const pbKey = (d) => `${d.mode}|${d.m2}|${d.language}|${d.punctuation ? 1 : 0}${d.numbers ? 1 : 0}`;
const pbEligible = (d) => ['time', 'words', 'quote'].includes(d.mode);

class Records {
  constructor() {
    this.hist = store.get('history', []);
    this.pbMap = store.get('pbs', {});
    this.prof = { ...defaultProfile(), ...store.get('profile', {}) };
    this.prof.streak = { ...defaultProfile().streak, ...(this.prof.streak || {}) };
    this.keys = store.get('keystats', {});
  }

  reload() {
    Object.assign(this, new Records());
  }

  get history() { return this.hist; }
  get pbs() { return this.pbMap; }
  get profile() { return this.prof; }
  get keystats() { return this.keys; }

  _save() {
    store.set('history', this.hist);
    store.set('pbs', this.pbMap);
    store.set('profile', this.prof);
    store.set('keystats', this.keys);
  }

  recordStart() {
    this.prof.started++;
    store.set('profile', this.prof);
  }

  recordFail() {
    this.prof.failed++;
    store.set('profile', this.prof);
  }

  pbFor(desc) {
    return pbEligible(desc) ? this.pbMap[pbKey(desc)] || null : null;
  }

  /** Save a finished (non-failed) test. Returns what the result screen needs to celebrate. */
  addResult(desc, r) {
    const ts = Date.now();
    const entry = {
      ts,
      mode: desc.mode,
      m2: String(desc.m2),
      lang: desc.language,
      p: desc.punctuation ? 1 : 0,
      n: desc.numbers ? 1 : 0,
      d: (desc.difficulty || 'normal')[0],
      wpm: r.wpm,
      raw: r.raw,
      acc: r.acc,
      cons: r.consistency,
      time: r.time,
      ch: [r.chars.correct, r.chars.incorrect, r.chars.extra, r.chars.missed],
    };
    this.hist.push(entry);
    if (this.hist.length > HISTORY_LIMIT) this.hist.splice(0, this.hist.length - HISTORY_LIMIT);

    // personal best
    let isPb = false;
    let prevPb = null;
    if (pbEligible(desc)) {
      const key = pbKey(desc);
      prevPb = this.pbMap[key] || null;
      if (!prevPb || r.wpm > prevPb.wpm) {
        this.pbMap[key] = { wpm: r.wpm, raw: r.raw, acc: r.acc, cons: r.consistency, ts };
        isPb = true;
      }
    }

    // per-key statistics
    for (const [k, s] of Object.entries(r.keyStats || {})) {
      const t = this.keys[k] || (this.keys[k] = { h: 0, m: 0, ms: 0, n: 0 });
      t.h += s.hits;
      t.m += s.misses;
      t.ms += s.ms;
      t.n += s.n;
    }

    // profile, streak, distinct setups
    const p = this.prof;
    p.completed++;
    p.timeTyping += r.time;
    const today = dayKey();
    if (p.streak.last !== today) {
      p.streak.count = p.streak.last === addDays(today, -1) ? p.streak.count + 1 : 1;
      p.streak.last = today;
      p.streak.best = Math.max(p.streak.best, p.streak.count);
    }
    const cfgKey = `${pbKey(desc)}|${(desc.difficulty || 'normal')[0]}`;
    if (!p.configs.includes(cfgKey) && p.configs.length < 500) p.configs.push(cfgKey);
    if (desc.mode === 'daily') {
      const cur = p.daily[today];
      if (!cur || r.wpm > cur.wpm) p.daily[today] = { wpm: r.wpm, acc: r.acc };
    }

    // xp + badges
    const before = levelFromXp(p.xp);
    const xpGain = xpForResult(r, isPb);
    p.xp += xpGain;
    const level = levelFromXp(p.xp);
    const badges = evaluateBadges({ p, entry, hist: this.hist });

    this._save();
    return { entry, isPb, prevPb, xpGain, level, leveledUp: level > before, badges };
  }

  /** Streak as it stands today (a streak that ended before yesterday is 0). */
  currentStreak() {
    const s = this.prof.streak;
    const today = dayKey();
    return s.last === today || s.last === addDays(today, -1) ? s.count : 0;
  }

  recentAvg(n = 10, filter = null) {
    const rows = (filter ? this.hist.filter(filter) : this.hist).slice(-n);
    return rows.length ? avg(rows.map((r) => r.wpm)) : 0;
  }

  /**
   * Letters that are really weak for you: accuracy under 97%, or clearly slower than your usual
   * (35% above your median key speed). Needs some data first, so a new profile returns [].
   */
  weakKeys(limit = 6) {
    const rows = Object.entries(this.keys)
      .filter(([k, s]) => /^[a-z]$/.test(k) && s.h + s.m >= 20)
      .map(([k, s]) => ({ k, acc: s.h / (s.h + s.m), speed: s.n >= 5 ? s.ms / s.n : 0 }));
    const speeds = rows.filter((r) => r.speed).map((r) => r.speed).sort((a, b) => a - b);
    const median = speeds.length ? speeds[Math.floor(speeds.length / 2)] : 0;
    return rows
      .map((r) => {
        const ratio = median && r.speed ? r.speed / median : 1;
        return { ...r, slow: ratio > 1.35, score: (1 - r.acc) * 100 + Math.max(0, ratio - 1) * 20 };
      })
      .filter((r) => r.acc < 0.97 || r.slow)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((r) => r.k);
  }

  clearHistory() {
    this.hist = [];
    this.pbMap = {};
    this.keys = {};
    this.prof = { ...defaultProfile(), badges: this.prof.badges };
    this._save();
  }
}

export const records = new Records();
