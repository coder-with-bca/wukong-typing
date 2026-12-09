<p align="center">
  <img src="assets/logo.svg" alt="Wukong Typing" width="420" />
</p>

<p align="center">
  A free, minimalist, fully customizable typing test that runs entirely in your browser.<br />
  No account · no ads · no tracking · no build step · no dependencies.
</p>

<p align="center">
  <a href="https://github.com/YOUR-USERNAME/wukong-typing/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/YOUR-USERNAME/wukong-typing/actions/workflows/ci.yml/badge.svg" /></a>
  <img alt="license" src="https://img.shields.io/badge/license-MIT-f6b93b" />
  <img alt="vanilla js" src="https://img.shields.io/badge/vanilla-JS-f6b93b" />
</p>

<p align="center">
  <img src="docs/screenshot-test.png" alt="The typing test" width="860" />
</p>

> **Wukong Typing** is named after the Monkey King (Sun Wukong) of *Journey to the West*.
> It is inspired by the clean, keyboard-first typing tests the community loves, but it is an
> independent project, written from scratch. It is not affiliated with any other typing site and
> contains none of their code, branding or artwork. The logo is original.

---

## Features

Everything below is free and available to everybody. There is nothing locked.

**Test modes**
- `time` (15 / 30 / 60 / 120 s or custom), `words` (10 / 25 / 50 / 100 or custom), `quote` (short / medium / long), `zen` (free typing) and `custom` (paste your own text)
- Punctuation and numbers toggles
- Languages: English, advanced English, **Hinglish**, and code (Python, JavaScript, C / C++, HTML + CSS)
- Difficulty: normal, expert (one wrong word fails the test), master (one wrong key fails it)
- Stop-on-error (letter or word), confidence mode, freedom mode, minimum wpm / accuracy limits

**Results**
- wpm, raw, accuracy, consistency, a correct / incorrect / extra / missed breakdown and a per-second chart
- Personal bests per setup, XP, levels, streaks and 23 badges
- **Replay** any test at 1x / 2x / 4x, **share image** (PNG card) and copy-as-text

<p align="center">
  <img src="docs/screenshot-results.png" alt="Results screen" width="860" />
</p>

**Practice**
- **Daily challenge**: everybody gets the same text each day (seeded, deterministic)
- **Weak-key practice**: builds a test from the letters you really miss or type slowly
- Pace caret (custom speed, your personal best, or your recent average)
- On-screen keyboard with QWERTY, Dvorak or Colemak layouts

**Stats**
- History, speed charts, activity calendar, per-key heatmap, per-setup personal bests

<p align="center">
  <img src="docs/screenshot-stats.png" alt="Stats page" width="860" />
</p>

**Customization**
- 22 themes plus a fully custom colour theme, live preview in the command palette
- Fonts, font size, line width, caret styles, flip-colours, focus mode, funbox (mirror / flip / blur)
- Synthesized key sounds (click, beep, pop, typewriter, nk) with an optional error buzz
- **Command palette**: press `Esc` (or `Ctrl/Cmd + K`) and search for anything

<p align="center">
  <img src="docs/screenshot-themes.png" alt="Theme picker" width="860" />
</p>

**Your data stays yours**
- Everything is stored in your browser (`localStorage`). Export a JSON backup, import it on another device, or export a CSV of your history.
- Installable as an app (PWA) and works offline once loaded.

**Keyboard shortcuts**

| Key | Action |
| --- | --- |
| `Tab` | restart the test (configurable) |
| `Esc` or `Ctrl/Cmd + K` | command palette |
| `Enter` | next test (results screen) |
| `Shift + Enter` | finish a zen test |
| `Ctrl + Backspace` | delete the whole word |

---

## Quick start

ES modules need to be served over http, so opening `index.html` by double-click will not work.
You only need Node 18 or newer (and only for the tiny static server and the tests):

```bash
git clone https://github.com/YOUR-USERNAME/wukong-typing.git
cd wukong-typing
npm start            # http://localhost:5173
```

No `npm install` is needed. There are no dependencies.
Any static server works too, for example `python3 -m http.server 5173`.

### हिंदी में (quick start)

1. रेपो क्लोन करो और फोल्डर में जाओ।
2. `npm start` चलाओ, फिर ब्राउज़र में `http://localhost:5173` खोलो।
3. टाइप करना शुरू करो, `Esc` दबाकर कमांड पैलेट से थीम, भाषा (Hinglish भी), टाइम वगैरह बदलो।
4. सारा डेटा तुम्हारे ब्राउज़र में ही रहता है, कोई अकाउंट या सर्वर नहीं चाहिए।

---

## Publish your own copy on GitHub Pages

1. Create a new GitHub repository (for example `wukong-typing`) and push these files to the `main` branch.
2. Replace the placeholder `YOUR-USERNAME` with your GitHub username in:
   - `js/core/meta.js` (`REPO_URL`)
   - `index.html` (the `data-repo` link in the footer)
   - this README (badge and clone URLs)
3. In the repository go to **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Push to `main`. The workflow in `.github/workflows/pages.yml` runs the tests and deploys the site.
   Your app will be live at `https://YOUR-USERNAME.github.io/wukong-typing/`.

All asset paths are relative, so the site works from a sub-path like the one above without changes.
If you change or add files that should work offline, add them to the `PRECACHE` list in `sw.js`
(and bump `VERSION` there); `npm run check` tells you if you forgot one.

---

## Project structure

```
index.html              single page shell
manifest.webmanifest    PWA manifest
sw.js                   offline cache (stale-while-revalidate)
css/style.css           all styles, themes are CSS variables
assets/                 logo, favicon, app icons, social preview image
js/
  main.js               router, appearance, header, global shortcuts
  engine/
    engine.js           pure typing engine (no DOM): scoring, replay, per-key stats
    generator.js        word / quote generation, seeded RNG, weak-key drills
  data/
    words.js            word lists and languages
    quotes.js           original quotes (English and Hinglish)
  core/                 config, storage, records (history, PBs, XP, badges), icons, helpers
  ui/                   test view, results, stats, settings, palette, themes, sound, share...
scripts/
  serve.mjs             zero-dependency static server
  check-syntax.mjs      syntax, import and service-worker precache checks
tests/                  node:test unit tests
.github/workflows/      CI (Node 18 / 20 / 22) and GitHub Pages deploy
```

The typing engine is deliberately free of the DOM: timestamps are passed in, every keystroke goes
to a replayable log, and the same input always gives the same result. That is what makes replay,
the unit tests and the daily challenge simple and reliable.

---

## How scoring works

- **wpm** counts only correctly typed words (and the spaces after them). Five characters equal one word.
- **raw** counts every character you typed, right or wrong.
- **accuracy** is correct key presses divided by all key presses. Fixing a mistake with backspace does not erase it.
- **consistency** shows how steady your per-second speed was (100% is a metronome).
- Characters are shown as **correct / incorrect / extra / missed**.

---

## Customizing

- **Add a language**: add an entry to `LANGUAGES` in `js/data/words.js` (`label`, `group`, `words`). It shows up in the language picker automatically.
- **Add quotes**: append to `js/data/quotes.js`.
- **Add a theme**: add one line to `THEMES` in `js/ui/themes.js` using the `T(label, bg, main, sub, subAlt, text, error, errorExtra)` helper.
- **Change defaults**: `DEFAULTS` in `js/core/config.js`.

## Tests

```bash
npm test             # engine, generator and records unit tests (node:test)
npm run check        # syntax, import resolution and service-worker precache list
```

## Privacy

Nothing about your typing leaves your device. There is no server, no analytics and no account.
The only external request is the Google Fonts stylesheet used for the web fonts; if it is blocked
or you are offline, the app simply falls back to your system monospace font.

## Roadmap ideas

Contributions are welcome. A few things the project does not have yet: online accounts and a global
leaderboard (it would need a backend), multiplayer races, and more languages and quote packs.

## License

[MIT](LICENSE). Made for learners, especially BCA and beginner coding students, who want a clean,
free place to practise typing.
