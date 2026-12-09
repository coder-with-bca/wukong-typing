// Safe localStorage wrapper. Falls back to memory when storage is blocked (private mode, etc.).
const PREFIX = 'wukong-typing:v1:';
const mem = new Map();

function ls() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const store = {
  get(key, fallback = null) {
    try {
      const s = ls();
      const raw = s ? s.getItem(PREFIX + key) : null;
      const v = raw ?? mem.get(key) ?? null;
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    const raw = JSON.stringify(value);
    try {
      const s = ls();
      if (!s) throw new Error('no storage');
      s.setItem(PREFIX + key, raw);
    } catch {
      mem.set(key, raw);
    }
  },
  remove(key) {
    mem.delete(key);
    try {
      ls()?.removeItem(PREFIX + key);
    } catch {
      /* ignore */
    }
  },
  keys() {
    const out = new Set(mem.keys());
    try {
      const s = ls();
      if (s) for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k && k.startsWith(PREFIX)) out.add(k.slice(PREFIX.length));
      }
    } catch {
      /* ignore */
    }
    return [...out];
  },
  /** Everything as one plain object (for the backup file). */
  exportAll() {
    const data = {};
    for (const k of this.keys()) data[k] = this.get(k);
    return { app: 'wukong-typing', version: 1, exportedAt: new Date().toISOString(), data };
  },
  importAll(obj) {
    if (!obj || obj.app !== 'wukong-typing' || typeof obj.data !== 'object' || !obj.data) {
      throw new Error('This file is not a Wukong Typing backup.');
    }
    for (const [k, v] of Object.entries(obj.data)) this.set(k, v);
  },
  clearAll() {
    for (const k of this.keys()) this.remove(k);
  },
};
