// About / help page.
import { icon } from '../core/icons.js';
import { VERSION, REPO_URL } from '../core/meta.js';
import { MOD_KEY } from '../core/util.js';

export function mountAbout(root) {
  root.innerHTML = `
    <div class="page about">
      <section class="card hero">
        <img src="assets/logo-mark.svg" alt="" width="96" height="96" />
        <div>
          <h1>wukong <span>typing</span></h1>
          <p class="muted">A free, minimalist, customizable typing test. No account, no ads, no tracking - everything runs and stays in your browser.</p>
          <p class="muted small">version ${VERSION} · MIT license · <a href="${REPO_URL}" target="_blank" rel="noopener">source on GitHub</a></p>
        </div>
      </section>

      <section class="card">
        <h2>what you get</h2>
        <ul class="feature-list">
          <li><b>Five modes</b> - time, words, quote, zen (free typing) and custom text.</li>
          <li><b>Punctuation and numbers</b> for realistic practice, plus <b>expert / master</b> difficulty, stop-on-error, confidence and freedom modes.</li>
          <li><b>Languages</b> - English, advanced English, Hinglish, and code (Python, JavaScript, C/C++, HTML/CSS).</li>
          <li><b>Results</b> with wpm, raw, accuracy, consistency, character breakdown and a per-second chart, plus <b>replay</b> and a <b>share image</b>.</li>
          <li><b>Stats</b> - history, personal bests, speed charts, activity calendar, per-key heatmap, XP, levels, streaks and badges.</li>
          <li><b>Daily challenge</b> - everybody gets the same text each day. <b>Weak-key practice</b> builds tests from the keys you miss.</li>
          <li><b>Customization</b> - 22 themes + custom colours, fonts, caret styles, pace caret, sounds, on-screen keyboard, funbox.</li>
          <li><b>Command palette</b> - press <kbd>esc</kbd> or <kbd>${MOD_KEY}</kbd>+<kbd>k</kbd> and search for anything.</li>
          <li><b>Works offline</b> once loaded (installable as an app), and you can back up your data as a file.</li>
        </ul>
      </section>

      <section class="card">
        <h2>keyboard shortcuts</h2>
        <div class="table-wrap"><table><tbody>
          <tr><td><kbd>tab</kbd></td><td>restart the test (configurable in settings)</td></tr>
          <tr><td><kbd>esc</kbd> or <kbd>${MOD_KEY}</kbd>+<kbd>k</kbd></td><td>open the command palette</td></tr>
          <tr><td><kbd>enter</kbd></td><td>next test, from the results screen</td></tr>
          <tr><td><kbd>shift</kbd>+<kbd>enter</kbd></td><td>finish a zen test</td></tr>
          <tr><td><kbd>ctrl</kbd>+<kbd>backspace</kbd></td><td>delete the whole word you are typing</td></tr>
        </tbody></table></div>
      </section>

      <section class="card">
        <h2>how scoring works</h2>
        <ul class="feature-list">
          <li><b>wpm</b> counts only correctly typed words (and the spaces after them), 5 characters = 1 word.</li>
          <li><b>raw</b> counts every character you typed, right or wrong.</li>
          <li><b>accuracy</b> is correct key presses divided by all key presses - fixing a mistake with backspace does not erase it.</li>
          <li><b>consistency</b> shows how steady your per-second speed was (100% is a metronome).</li>
          <li>Characters are shown as <b>correct / incorrect / extra / missed</b>.</li>
        </ul>
      </section>

      <section class="card">
        <h2>about this project</h2>
        <p>Wukong Typing is an independent open-source project, written from scratch in plain HTML, CSS and JavaScript (no build step, no dependencies). It is inspired by the minimalist typing tests the community loves, but it is not affiliated with any of them and contains none of their code, branding or artwork. The name and the logo are a small nod to the Monkey King of <i>Journey to the West</i>.</p>
        <p class="muted small">${icon('heart', 14)} Made for learners - especially BCA and beginner coding students - who want a clean, free place to practise.</p>
      </section>
    </div>`;
  return { destroy() { root.innerHTML = ''; } };
}
