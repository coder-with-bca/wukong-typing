// Sanity checks used locally and in CI:  npm run check
//  1. every .js / .mjs file parses (node --check)
//  2. every relative import points at a file that exists
//  3. every file the service worker precaches exists, and every js/css/asset file is precached
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(root);
const scripts = files.filter((f) => /\.(m?js)$/.test(f));

for (const f of scripts) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    problems.push(`syntax error in ${path.relative(root, f)}:\n${e.stderr?.toString() || e.message}`);
  }
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    const target = path.resolve(path.dirname(f), m[1]);
    if (!fs.existsSync(target)) problems.push(`${path.relative(root, f)} imports missing file ${m[1]}`);
  }
}

// service worker precache list
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const list = [...sw.slice(sw.indexOf('PRECACHE'), sw.indexOf('];', sw.indexOf('PRECACHE'))).matchAll(/'([^']+)'/g)].map((m) => m[1]);
for (const item of list) {
  if (item === './') continue;
  if (!fs.existsSync(path.join(root, item))) problems.push(`sw.js precaches missing file ${item}`);
}
const shouldCache = files
  .map((f) => path.relative(root, f).split(path.sep).join('/'))
  .filter((f) => /^(js|css|assets)\//.test(f) && !/(icon-maskable\.svg|og-image\.(png|jpg))$/.test(f)); // og-image is only for link previews, no need offline
for (const f of shouldCache) {
  if (!list.includes(f)) problems.push(`sw.js does not precache ${f}`);
}

if (problems.length) {
  console.error(problems.join('\n\n'));
  process.exit(1);
}
console.log(`ok - ${scripts.length} scripts parsed, imports resolve, ${list.length} files precached`);
