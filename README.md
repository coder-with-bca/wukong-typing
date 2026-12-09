# Wukong Typing

A free, open-source typing test in the spirit of minimal typing trainers like Monkeytype. Original code and artwork, zero dependencies, everything free.

![Wukong Typing logo](assets/logo.svg)

## Features

- **Two test modes**: time (15 / 30 / 60 / 120 seconds) and words (10 / 25 / 50 / 100 words)
- **Live stats** while you type: WPM and accuracy, plus the countdown or word counter
- **Full results screen**: WPM, raw WPM, accuracy, consistency, character breakdown (correct / incorrect / extra / missed), test duration, and a speed-over-time chart
- **Personal bests** per mode, saved in your browser (localStorage), with a "new personal best" badge
- **Command palette** (`Ctrl+K` or `Esc`): switch modes, change themes, restart, clear history
- **Four themes**: wukong (dark gold), jade (dark green), dawn (light), rose (dark pink)
- **Smooth caret**, active-word underline, error underlines, extra-character display, auto-scrolling word list
- **Backspace** fixes the current word, or steps back to the previous word
- **Zero dependencies**: plain HTML, CSS and JavaScript modules. Nothing to install, nothing to pay for

## Run it

Any static file server works. The repo includes a tiny one:

```bash
npm start
# open http://localhost:4173
```

Or with Python:

```bash
python3 -m http.server 4173
# open http://localhost:4173
```

Note: the app uses ES modules, so open it through a server (as above), not by double-clicking `index.html`.

## Run the tests

```bash
npm test
```

Runs the engine's unit tests with Node's built-in test runner (Node 18+). No packages to install.

## Project layout

```
index.html        the page
css/styles.css    styles and the four themes
js/engine.js      typing engine: pure logic, no DOM (unit-tested)
js/words.js       the English word pool
js/app.js         UI: rendering, input, timer, chart, palette, storage
assets/logo.svg   original Wukong logo (also the favicon)
serve.mjs         tiny zero-dependency static server for local use
test/             engine unit tests (node:test)
```

## How WPM is counted

- **WPM**: (correct characters / 5) per minute. A completed word followed by a space counts the space as one correct character.
- **Raw**: (all typed characters / 5) per minute.
- **Accuracy**: correct characters / (correct + incorrect + extra + missed).
- **Consistency**: 100 minus the coefficient of variation of per-second raw WPM, clamped to 0-100.

## License

MIT. See [LICENSE](LICENSE).
