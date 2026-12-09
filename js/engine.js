// Wukong Typing engine. Pure logic, no DOM, usable in the browser and in Node tests.

export const MODES = {
  time: [15, 30, 60, 120],
  words: [10, 25, 50, 100],
};

export function generateWords(wordList, count, rng = Math.random) {
  if (!Array.isArray(wordList) || wordList.length === 0) {
    throw new Error('generateWords needs a non-empty word list');
  }
  const out = [];
  let last = -1;
  for (let i = 0; i < count; i++) {
    let idx = Math.floor(rng() * wordList.length);
    if (wordList.length > 1 && idx === last) {
      idx = (idx + 1) % wordList.length; // avoid immediate repeats
    }
    out.push(wordList[idx]);
    last = idx;
  }
  return out;
}

export function computeWpm(correctChars, elapsedMs) {
  if (elapsedMs <= 0 || correctChars <= 0) return 0;
  return (correctChars / 5) / (elapsedMs / 60000);
}

export function computeRawWpm(typedChars, elapsedMs) {
  if (elapsedMs <= 0 || typedChars <= 0) return 0;
  return (typedChars / 5) / (elapsedMs / 60000);
}

export function computeAccuracy(correctChars, typedChars) {
  if (typedChars <= 0) return 100;
  return (correctChars / typedChars) * 100;
}

export function computeConsistency(samples) {
  // samples: array of per-second raw wpm numbers
  const vals = samples.filter((v) => Number.isFinite(v));
  if (vals.length < 2) return 100;
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  if (mean === 0) return 100;
  const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
  const cv = Math.sqrt(variance) / mean;
  return Math.max(0, Math.min(100, 100 * (1 - cv)));
}

const MAX_EXTRA_CHARS = 10;

export class TypingSession {
  constructor({ mode = 'time', value = 30, words } = {}) {
    if (!MODES[mode]) throw new Error(`unknown mode: ${mode}`);
    if (!Array.isArray(words) || words.length === 0) {
      throw new Error('TypingSession needs a non-empty words array');
    }
    this.mode = mode;
    this.value = value;
    this.words = words.slice();
    this.wordIndex = 0;
    this.typed = ['']; // typed text per word, parallel to words
    this.startedAt = null;
    this.finishedAt = null;
    this.samples = []; // per-second raw wpm samples
  }

  get started() {
    return this.startedAt !== null;
  }

  get finished() {
    return this.finishedAt !== null;
  }

  get currentWord() {
    return this.words[this.wordIndex];
  }

  get currentTyped() {
    return this.typed[this.wordIndex];
  }

  start(now = Date.now()) {
    if (!this.started) this.startedAt = now;
  }

  typeChar(ch, now = Date.now()) {
    if (this.finished || typeof ch !== 'string' || ch.length !== 1) return;
    if (ch === ' ') {
      this.space(now);
      return;
    }
    this.start(now);
    if (this.currentTyped.length < this.currentWord.length + MAX_EXTRA_CHARS) {
      this.typed[this.wordIndex] += ch;
      this._maybeFinishOnLastChar(now);
    }
  }

  space(now = Date.now()) {
    if (this.finished) return;
    this.start(now);
    if (this.currentTyped.length === 0) return; // ignore leading spaces
    if (this.wordIndex === this.words.length - 1) {
      this.finish(now);
      return;
    }
    this.wordIndex += 1;
    this.typed.push('');
  }

  backspace() {
    if (this.finished) return;
    if (this.currentTyped.length > 0) {
      this.typed[this.wordIndex] = this.currentTyped.slice(0, -1);
    } else if (this.wordIndex > 0) {
      // step back to the previous word so it can be fixed
      this.wordIndex -= 1;
      this.typed.pop();
    }
  }

  _maybeFinishOnLastChar(now) {
    if (this.mode !== 'words') return;
    const last = this.wordIndex === this.words.length - 1;
    if (last && this.currentTyped.length >= this.currentWord.length) {
      this.finish(now);
    }
  }

  elapsedMs(now = Date.now()) {
    if (!this.started) return 0;
    return (this.finished ? this.finishedAt : now) - this.startedAt;
  }

  remainingMs(now = Date.now()) {
    if (this.mode !== 'time') return null;
    if (!this.started) return this.value * 1000;
    return Math.max(0, this.value * 1000 - this.elapsedMs(now));
  }

  charStats() {
    let correct = 0;
    let incorrect = 0;
    let extra = 0;
    let missed = 0;
    let typedChars = 0;
    const lastCompleted =
      this.finished ? this.words.length - 1 : this.wordIndex - 1;

    for (let i = 0; i < this.words.length; i++) {
      const target = this.words[i];
      const typed = this.typed[i] || '';
      const isCompleted = i <= lastCompleted;
      const isCurrent = i === this.wordIndex && !this.finished;
      if (!isCompleted && !isCurrent) continue;

      for (let j = 0; j < typed.length; j++) {
        typedChars++;
        if (j < target.length) {
          if (typed[j] === target[j]) correct++;
          else incorrect++;
        } else {
          extra++;
        }
      }
      if (isCompleted) {
        missed += Math.max(0, target.length - typed.length);
        typedChars++; // the separating space
        correct++; // completed word followed by a space counts the space correct
      } else if (isCurrent) {
        // unfinished current word: missing chars are not counted yet
      }
    }
    return { correct, incorrect, extra, missed, typedChars };
  }

  stats(now = Date.now()) {
    const elapsed = this.elapsedMs(now);
    const { correct, incorrect, extra, missed, typedChars } = this.charStats();
    const errors = incorrect + extra + missed;
    return {
      elapsedMs: elapsed,
      wpm: computeWpm(correct, elapsed),
      raw: computeRawWpm(typedChars, elapsed),
      accuracy: computeAccuracy(correct, correct + errors),
      correct,
      incorrect,
      extra,
      missed,
      typedChars,
    };
  }

  recordSample(now = Date.now()) {
    if (!this.started || this.finished) return;
    this.samples.push(this.stats(now).raw);
  }

  addWords(moreWords) {
    if (this.finished) return;
    this.words.push(...moreWords);
  }

  finish(now = Date.now()) {
    if (this.finished) return;
    if (!this.started) this.startedAt = now;
    this.finishedAt = now;
  }

  results() {
    if (!this.finished) throw new Error('session is not finished');
    const s = this.stats(this.finishedAt);
    return {
      mode: this.mode,
      value: this.value,
      wpm: Math.round(s.wpm),
      raw: Math.round(s.raw),
      accuracy: Math.round(s.accuracy * 10) / 10,
      consistency: Math.round(computeConsistency(this.samples)),
      characters: {
        correct: s.correct,
        incorrect: s.incorrect,
        extra: s.extra,
        missed: s.missed,
      },
      durationMs: s.elapsedMs,
      completedAt: this.finishedAt,
    };
  }
           }
