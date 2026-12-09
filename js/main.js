// App shell: router, header chips, appearance, global shortcuts.
import { config } from './core/config.js';
import { records } from './core/records.js';
import { bus } from './core/bus.js';
import { icon } from './core/icons.js';
import { levelProgress } from './core/progression.js';
import { VERSION, REPO_URL } from './core/meta.js';
import { applyTheme } from './ui/themes.js';
import { openPalette, isPaletteOpen, togglePalette } from './ui/commands.js';
import { isModalOpen } from './ui/overlay.js';
import { mountTest } from './ui/test.js';
import { mountStats } from './ui/stats.js';
import { mountSettings } from './ui/settings.js';
import { mountAbout } from './ui/about.js';

const ROUTES = {
  '': { mount: mountTest, title: 'Wukong Typing - a free, minimalist typing test' },
  stats: { mount: mountStats, title: 'Stats - Wukong Typing' },
  settings: { mount: mountSettings, title: 'Settings - Wukong Typing' },
  about: { mount: mountAbout, title: 'About - Wukong Typing' },
};

// ---------- fonts & appearance ----------
const loadedFonts = new Set(['JetBrains Mono']); // JetBrains Mono is linked in index.html
function ensureFont(name) {
  if (loadedFonts.has(name)) return;
  loadedFonts.add(name);
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@400;500;700&display=swap`;
  document.head.appendChild(l);
}

function applyAppearance() {
  const c = config.data;
  const s = document.documentElement.style;
  ensureFont(c.font);
  s.setProperty('--fs', `${c.fontSize}rem`);
  s.setProperty('--font', `"${c.font}", ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`);
  document.documentElement.dataset.width = c.pageWidth;
}

// ---------- header chips ----------
function updateChips() {
  const lp = levelProgress(records.profile.xp);
  const lvl = document.getElementById('levelChip');
  const streak = document.getElementById('streakChip');
  if (lvl) {
    lvl.querySelector('.chip-v').textContent = lp.level;
    lvl.querySelector('.chip-bar i').style.width = `${Math.round(lp.pct * 100)}%`;
    lvl.title = `level ${lp.level} - ${lp.into}/${lp.need} xp to the next level`;
  }
  if (streak) {
    const n = records.currentStreak();
    streak.querySelector('.chip-v').textContent = n;
    streak.classList.toggle('lit', n > 0);
    streak.title = n ? `${n} day practice streak` : 'practise today to start a streak';
  }
}

// ---------- router ----------
let page = null;
function route() {
  const hash = location.hash.replace(/^#\/?/, '').split('?')[0];
  const key = Object.hasOwn(ROUTES, hash) ? hash : '';
  page?.destroy();
  page = null;
  const view = document.getElementById('view');
  view.className = `view view-${key || 'test'}`;
  view.innerHTML = '';
  page = ROUTES[key].mount(view);
  document.title = ROUTES[key].title;
  document.querySelectorAll('.nav a').forEach((a) => {
    if (a.dataset.route === key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

// ---------- boot ----------
function boot() {
  document.querySelectorAll('[data-icon]').forEach((n) => { n.innerHTML = icon(n.dataset.icon, Number(n.dataset.size) || 20); });
  document.querySelectorAll('[data-repo]').forEach((a) => { a.href = REPO_URL; });
  const ver = document.getElementById('ver');
  if (ver) ver.textContent = `v${VERSION}`;

  applyTheme();
  applyAppearance();
  updateChips();

  config.on((changed) => {
    if (changed.includes('theme') || changed.includes('customTheme')) applyTheme();
    applyAppearance();
  });
  bus.on('profile:changed', updateChips);

  document.getElementById('paletteBtn')?.addEventListener('click', () => openPalette());
  document.getElementById('themeBtn')?.addEventListener('click', () => openPalette('theme'));
  document.getElementById('levelChip')?.addEventListener('click', () => { location.hash = '#/stats'; });
  document.getElementById('streakChip')?.addEventListener('click', () => { location.hash = '#/stats'; });

  document.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'k' || (e.shiftKey && k === 'p'))) {
      e.preventDefault();
      togglePalette();
      return;
    }
    if (e.key === 'Escape' && !isPaletteOpen() && !isModalOpen()) {
      const onTest = (location.hash.replace(/^#\/?/, '') || '') === '';
      if (onTest && config.get('quickRestart') === 'esc') bus.emit('test:restart');
      else openPalette();
    }
  });

  window.addEventListener('hashchange', route);
  route();
  window.__wukong = { page: () => page, records, config }; // handy for debugging and automated tests

  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !['localhost', '127.0.0.1'].includes(location.hostname)) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
  }
}

boot();
