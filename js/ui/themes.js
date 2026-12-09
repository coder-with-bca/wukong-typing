// Colour themes. Every theme sets the same eight CSS variables.
import { config } from '../core/config.js';
import { mix } from '../core/util.js';

// label, bg, main, sub, subAlt, text, error, errorExtra, [caret]
const T = (label, bg, main, sub, subAlt, text, error, errorExtra, caret = main) => ({ label, bg, main, caret, sub, subAlt, text, error, errorExtra });

export const THEMES = {
  wukong: T('wukong', '#1a1210', '#f5b83d', '#6e5a4a', '#251a16', '#f2e6d3', '#e8513d', '#9c2f22'),
  somersault: T('somersault', '#e9f4fb', '#2f7fc1', '#9bb8cc', '#d9e9f4', '#23445c', '#d9534f', '#a33b38'),
  peach: T('peach', '#fff0e5', '#ef6c4d', '#d9ab99', '#fbe1d0', '#5a3b30', '#c0392b', '#8e2b20'),
  jade: T('jade', '#0e1f1b', '#3ddc97', '#4b6b60', '#142a25', '#d5efe4', '#ff6b6b', '#b04444'),
  bamboo: T('bamboo', '#f2f5e6', '#5c8a2e', '#b4c29a', '#e5ebd2', '#2f3d1c', '#c44536', '#8f2f24'),
  ink: T('ink', '#0d0d0f', '#e4e4e7', '#55555c', '#17171a', '#c9c9cf', '#ff5c5c', '#a33a3a'),
  paper: T('paper', '#f6f1e7', '#b5651d', '#c4b8a3', '#ebe3d2', '#3a2e22', '#c0392b', '#8a2a20'),
  midnight: T('midnight', '#0b1020', '#7aa2ff', '#43507a', '#121a33', '#cfd8ff', '#ff6b8a', '#b04a63'),
  sunset: T('sunset', '#1f1020', '#ff7a59', '#7b5568', '#2b1830', '#ffd9c7', '#ff4d6d', '#a83250'),
  ocean: T('ocean', '#08222b', '#35c4e0', '#3f6874', '#0e2f3a', '#d2f2f9', '#ff7b7b', '#b04c4c'),
  lava: T('lava', '#1c0b09', '#ff5a1f', '#75403a', '#29110e', '#ffd7c9', '#ffd23f', '#b8932a'),
  matcha: T('matcha', '#1b2418', '#a3c96a', '#5d6f4b', '#232e1f', '#e4efd2', '#e67e5a', '#a05b40'),
  lilac: T('lilac', '#f5f0fb', '#8b5cf6', '#bfb0dc', '#e9e0f6', '#3b2a5c', '#e0475b', '#a0303f'),
  neon: T('neon', '#0a0a14', '#00f5d4', '#3d3d5c', '#12121f', '#e0e0ff', '#fee440', '#b3a02e', '#f15bb5'),
  cocoa: T('cocoa', '#2a1d17', '#d9a066', '#7a5c4a', '#342319', '#f0dcc6', '#e56b5d', '#a0463c'),
  sakura: T('sakura', '#fff5f7', '#ec4899', '#e6b3c8', '#fde4ec', '#5c2a40', '#d62839', '#96202b'),
  terminal: T('terminal', '#050805', '#33ff66', '#1d6633', '#0a120a', '#b9ffcc', '#ff4d4d', '#a33333'),
  dusk: T('dusk', '#2b2d42', '#ef8354', '#6c6f8a', '#353852', '#edf2f4', '#ff5964', '#b03a44'),
  glacier: T('glacier', '#1b2733', '#8ecae6', '#55697a', '#223140', '#e1eef5', '#ffb703', '#b88502'),
  'golden hour': T('golden hour', '#fff8e1', '#e09f00', '#d9c58a', '#f6ebc3', '#4a3a10', '#c0392b', '#8a2a20'),
  rosewood: T('rosewood', '#2b1418', '#f2a6b3', '#7d4c55', '#371c21', '#fbe3e7', '#ffcc66', '#b8903f'),
  'mono light': T('mono light', '#ffffff', '#111111', '#b5b5b5', '#efefef', '#333333', '#d11a1a', '#9a1212'),
};

// Fonts are loaded from Google Fonts in index.html; each falls back to the system monospace font.
export const FONTS = ['JetBrains Mono', 'Fira Code', 'Roboto Mono', 'Source Code Pro', 'Space Mono', 'IBM Plex Mono', 'Ubuntu Mono', 'Courier Prime'];

/** Resolve a theme id (or 'custom') to the full set of variables. */
export function resolveTheme(id = config.get('theme')) {
  if (id === 'custom') {
    const c = config.get('customTheme');
    return {
      label: 'custom',
      bg: c.bg,
      main: c.main,
      caret: c.main,
      sub: c.sub,
      subAlt: mix(c.bg, c.text, 0.07),
      text: c.text,
      error: c.error,
      errorExtra: mix(c.error, c.bg, 0.45),
    };
  }
  return THEMES[id] || THEMES.wukong;
}

let override = null; // temporary theme (palette preview, random theme)

export function applyTheme(id = config.get('theme'), { temporary = false } = {}) {
  const t = resolveTheme(id);
  override = temporary ? id : null;
  const s = document.documentElement.style;
  s.setProperty('--bg', t.bg);
  s.setProperty('--main', t.main);
  s.setProperty('--caret', t.caret);
  s.setProperty('--sub', t.sub);
  s.setProperty('--sub-alt', t.subAlt);
  s.setProperty('--text', t.text);
  s.setProperty('--error', t.error);
  s.setProperty('--error-extra', t.errorExtra);
  document.documentElement.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.bg);
}

/** Put the saved theme back (after a preview). */
export function restoreTheme() {
  applyTheme(config.get('theme'));
}

export function randomizeTheme() {
  const ids = Object.keys(THEMES).filter((k) => k !== (override || config.get('theme')));
  applyTheme(ids[Math.floor(Math.random() * ids.length)], { temporary: true });
}

export function themeVars() {
  return resolveTheme(override || config.get('theme'));
}
