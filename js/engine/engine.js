// Wukong Typing - typing test engine.
// Pure logic: no DOM, no timers. Every method receives a timestamp (ms), which
// makes the engine fully deterministic and easy to unit-test or replay.

export const MAX_EXTRA = 12; // how many extra letters may be typed past the end of a word

const round = (n, d = 2) => {
  const p = 10 ** d;
  return Math.round(n * p) / p;
};

/** 0-100 score: how steady the per-second speed was (100 = metronome). */
export function consistencyFromSamples(values) {
  if (values.length < 2) return 100;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean <= 0) return 0;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  const cv = Math.sqrt(variance) / mean;
  return round(100 * (1 - Math.tanh(cv + cv ** 3 / 3 + cv ** 5 / 5)), 2);
}

export class TypingTest {
  /**
   * @param {string[]} words target words (ignored for zen)
   * @param {object} opts
   *   kind: 'timed' (runs until you stop it), 'finite' (ends with last word), 'zen' (free typing)
   *   cfg:  { difficulty, stopOnError, freedom, confidence, minWpm, minAcc, duration }
   */
  constructor(words, opts = {}) {
    this.kind = opts.kind || 'finite';
    this.cfg = Object.assign(
      { difficulty: 'normal', stopOnError: 'off', freedom: false, confidence: 'off', minWpm: 0, minAcc: 0, duration: 0 },
      opts.cfg || {}
    );
    this.words = this.kind === 'zen' ? [''] : words.slice();
    this.typed = [''];
    this.wordIndex = 0;

    this.started = false;
    this.finished = false;
    this.failed = false;
    this.failReason = '';
    this.startTs = 0;
    this.endTs = 0;
    this._elapsed = 0;

    this.log = []; // [{t, k:'c'|'b', ch?, w?}] - enough to replay the whole test
    this.keys = { correct: 0, incorrect: 0, total: 0 };
    this.keyStats = {}; // per expected key: hits, misses, ms (sum of intervals), n
    this.samples = []; // per-second {t, wpm, raw, err}
    this._secKeys = 0;
    this._secErr = 0;
    this._lastKeyTs = 0;
  }

  // ---------- input ----------

  input(ch, ts) {
    if (this.finished) return { type: 'ignored' };
    return ch === ' ' ? this._space(ts) : this._char(ch, ts);
  }

  _begin(ts) {
    if (!this.started) {
      this.started = true;
      this.startTs = ts;
    }
  }

  _count(ts, expected, ok) {
    this.keys.total++;
    if (ok) this.keys.correct++;
    else this.keys.incorrect++;
    this._secKeys++;
    if (!ok) this._secErr++;
    if (expected != null && this.kind !== 'zen') {
      const s = this.keyStats[expected] || (this.keyStats[expected] = { hits: 0, misses: 0, ms: 0, n: 0 });
      if (ok) {
        s.hits++;
        if (this._lastKeyTs) {
          const dt = ts - this._lastKeyTs;
          if (dt > 0 && dt < 2000) {
            s.ms += dt;
            s.n++;
          }
        }
      } else {
        s.misses++;
      }
    }
    this._lastKeyTs = ts;
  }

  _char(ch, ts) {
    this._begin(ts);
    const i = this.wordIndex;
    const cur = this.typed[i];

    if (this.kind === 'zen') {
      this.typed[i] = cur + ch;
      this.words[i] = this.typed[i];
      this._count(ts, null, true);
      this.log.push({ t: ts - this.startTs, k: 'c', ch });
      return { type: 'char', ok: true };
    }

    if (cur.length >= this.words[i].length + MAX_EXTRA) return { type: 'blocked' };

    const expected = this.words[i][cur.length]; // undefined when typing extra letters
    const ok = expected === ch;
    this._count(ts, expected, ok);
    this.log.push({ t: ts - this.startTs, k: 'c', ch });

    if (!ok && this.cfg.stopOnError === 'letter') return { type: 'rejected', ok: false };

    this.typed[i] = cur + ch;

    if (!ok && this.cfg.difficulty === 'master') return this._fail('letter', ts);

    if (this.kind === 'finite' && i === this.words.length - 1 && this.typed[i] === this.words[i]) {
      return this._finish(ts);
    }
    return { type: 'char', ok };
  }

  _space(ts) {
    const i = this.wordIndex;
    const cur = this.typed[i];
    if (cur.length === 0) return { type: 'blocked' };
    this._begin(ts);

    if (this.kind === 'zen') {
      this._count(ts, null, true);
      this.log.push({ t: ts - this.startTs, k: 'c', ch: ' ' });
      this.wordIndex++;
      this.typed.push('');
      this.words.push('');
      return { type: 'space', ok: true };
    }

    const ok = cur === this.words[i];
    this._count(ts, ' ', ok);
    this.log.push({ t: ts - this.startTs, k: 'c', ch: ' ' });

    if (!ok) {
      if (this.cfg.stopOnError === 'word') return { type: 'rejected', ok: false };
      if (this.cfg.difficulty === 'expert' || this.cfg.difficulty === 'master') return this._fail('word', ts);
    }
    if (this.kind === 'finite' && i === this.words.length - 1) return this._finish(ts);

    this.wordIndex++;
    this.typed.push('');
    return { type: 'space', ok };
  }

  backspace(ts, wholeWord = false) {
    if (this.finished || !this.started) return { type: 'ignored' };
    const i = this.wordIndex;
    const cur = this.typed[i];

    if (cur.length === 0) {
      if (i === 0) return { type: 'ignored' };
      if (this.cfg.confidence !== 'off') return { type: 'blocked' };
      const prevOk = this.kind === 'zen' || this.typed[i - 1] !== this.words[i - 1];
      if (!prevOk && !this.cfg.freedom) return { type: 'blocked' }; // correct words are locked in
      this.typed.pop();
      if (this.kind === 'zen') this.words.pop();
      this.wordIndex--;
      this.log.push({ t: ts - this.startTs, k: 'b', w: wholeWord });
      return { type: 'word-back' };
    }
    if (this.cfg.confidence === 'max') return { type: 'blocked' };

    this.typed[i] = wholeWord ? '' : cur.slice(0, -1);
    if (this.kind === 'zen') this.words[i] = this.typed[i];
    this.log.push({ t: ts - this.startTs, k: 'b', w: wholeWord });
    return { type: 'back' };
  }

  /** Time-mode helper: add more words to the end of the list. */
  appendWords(more) {
    if (this.kind === 'zen') return;
    for (const w of more) this.words.push(w);
  }

  // ---------- scoring ----------

  _evaluate() {
    let correctWordChars = 0, spaces = 0, correct = 0, incorrect = 0, extra = 0, missed = 0, typedAll = 0;
    const last = this.wordIndex;
    for (let i = 0; i <= last && i < this.typed.length; i++) {
      const t = this.typed[i];
      const w = this.words[i] ?? '';
      const closed = i < last;
      const n = Math.min(t.length, w.length);
      for (let j = 0; j < n; j++) (t[j] === w[j] ? correct++ : incorrect++);
      extra += Math.max(0, t.length - w.length);
      if (closed) missed += Math.max(0, w.length - t.length);
      typedAll += t.length + (closed ? 1 : 0);
      if (t === w && t.length > 0) {
        correctWordChars += w.length;
        if (closed) spaces++;
      } else if (!closed && this.kind === 'timed' && t.length > 0 && w.startsWith(t)) {
        correctWordChars += t.length; // a correct, unfinished word still counts
      }
    }
    return { net: correctWordChars + spaces, typedAll, correct, incorrect, extra, missed };
  }

  accuracy() {
    return this.keys.total ? (this.keys.correct / this.keys.total) * 100 : 100;
  }

  /** Cheap numbers for the live display. */
  live(ts) {
    if (!this.started) return { wpm: 0, raw: 0, acc: 100 };
    const ms = Math.max((this.finished ? this._elapsed : ts - this.startTs), 1000);
    const ev = this._evaluate();
    return {
      wpm: ev.net / 5 / (ms / 60000),
      raw: ev.typedAll / 5 / (ms / 60000),
      acc: this.accuracy(),
    };
  }

  /** Call once per second while running. May fail the test (min wpm / min accuracy). */
  sample(ts) {
    if (!this.started || this.finished) return { type: 'ignored' };
    const ms = ts - this.startTs;
    const ev = this._evaluate();
    const wpm = ev.net / 5 / (Math.max(ms, 1) / 60000);
    this.samples.push({ t: round(ms / 1000, 2), wpm: round(wpm), raw: round(this._secKeys * 12), err: this._secErr });
    this._secKeys = 0;
    this._secErr = 0;
    const { minWpm, minAcc } = this.cfg;
    if (minWpm > 0 && ms >= 4000 && wpm < minWpm) return this._fail('speed', ts);
    if (minAcc > 0 && this.keys.total >= 10 && this.accuracy() < minAcc) return this._fail('accuracy', ts);
    return { type: 'sampled' };
  }

  finish(ts, elapsedMs) {
    return this._finish(ts, elapsedMs);
  }

  _fail(reason, ts) {
    this.failed = true;
    this.failReason = reason;
    return this._finish(ts);
  }

  _finish(ts, elapsedMs) {
    if (this.finished) return { type: 'finish' };
    this.finished = true;
    this.endTs = ts;
    this._elapsed = Math.max(elapsedMs ?? ts - this.startTs, 0);
    const lastT = this.samples.length ? this.samples[this.samples.length - 1].t : 0;
    const secs = this._elapsed / 1000;
    if (this.started && secs - lastT >= 0.5) {
      const ev = this._evaluate();
      const rawNow = (this._secKeys / Math.max(secs - lastT, 0.25)) * 12;
      this.samples.push({
        t: round(secs, 2),
        wpm: round(ev.net / 5 / (Math.max(this._elapsed, 1) / 60000)),
        raw: round(rawNow),
        err: this._secErr,
      });
    }
    return { type: this.failed ? 'fail' : 'finish', failed: this.failed };
  }

  results() {
    const ms = this.finished ? this._elapsed : 0;
    const ev = this._evaluate();
    const min = Math.max(ms, 1) / 60000;
    const raws = this.samples.filter((s, i) => i < this.samples.length - 1 || s.t % 1 === 0).map((s) => s.raw);
    return {
      kind: this.kind,
      wpm: round(ev.net / 5 / min),
      raw: round(ev.typedAll / 5 / min),
      acc: round(this.accuracy()),
      consistency: consistencyFromSamples(raws),
      chars: { correct: ev.correct, incorrect: ev.incorrect, extra: ev.extra, missed: ev.missed },
      keys: { ...this.keys },
      time: round(ms / 1000, 2),
      samples: this.samples.slice(),
      keyStats: this.keyStats,
      failed: this.failed,
      failReason: this.failReason,
      words: this.wordIndex + (this.typed[this.wordIndex]?.length ? 1 : 0),
    };
  }
}

/** Re-run a recorded log on a fresh engine up to (and including) event index `upTo`. */
export function replay(engine, log, upTo = log.length - 1) {
  for (let i = 0; i <= upTo && i < log.length; i++) applyLogEvent(engine, log[i]);
  return engine;
}

export function applyLogEvent(engine, ev) {
  return ev.k === 'c' ? engine.input(ev.ch, ev.t) : engine.backspace(ev.t, !!ev.w);
}
