#!/usr/bin/env node
/* The Race App — release helper (Node, no npm).
   node tools/release.js            show the current version and the next patch version
   node tools/release.js 0.10.26    write the version everywhere, then run the tests
   node tools/release.js patch      same, with the next patch number
   It changes only: version.json, the app.js header and APP_VERSION, every ?v= in index.html, VERSION in sw.js.
   Committing, tagging and pushing stay manual: commit "vX.Y.Z: ...", then git tag vX.Y.Z and push both. */
'use strict';
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');

function current(root) { return JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version; }
function nextPatch(v) { const p = v.split('.').map(Number); p[2]++; return p.join('.'); }

// Returns the list of files changed; throws if a file does not look as expected (nothing is written then).
function bump(root, to) {
  if (!/^\d+\.\d+\.\d+$/.test(to)) throw new Error('Version must look like 0.10.26');
  const from = current(root);
  const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  if (cmp(to, from) <= 0) throw new Error('New version ' + to + ' must be higher than ' + from);
  const edits = {
    'version.json': s => s.replace(/"version"\s*:\s*"[^"]+"/, '"version":"' + to + '"'),
    'app.js': s => s.replace(/^(\/\* The Race App — v)[\d.]+/, '$1' + to).replace(/(var APP_VERSION = ')[^']+'/, '$1' + to + "'"),
    'index.html': s => s.replace(/\?v=[\d.]+/g, '?v=' + to),
    'sw.js': s => s.replace(/(var VERSION = ')[^']+'/, '$1' + to + "'")
  };
  const out = {};
  for (const f of Object.keys(edits)) {
    const p = path.join(root, f), s = fs.readFileSync(p, 'utf8'), t = edits[f](s);
    if (t === s || !t.includes(to)) throw new Error(f + ': version not found, nothing written');
    out[p] = t;
  }
  Object.keys(out).forEach(p => fs.writeFileSync(p, out[p]));
  return Object.keys(edits);
}

module.exports = { bump, current, nextPatch };

if (require.main === module) {
  const root = path.join(__dirname, '..'), arg = process.argv[2], v = current(root);
  if (!arg) { console.log('Current version ' + v + '. Next patch: node tools/release.js ' + nextPatch(v)); process.exit(0); }
  const to = arg === 'patch' ? nextPatch(v) : arg;
  try { console.log('v' + v + ' -> v' + to + ': ' + bump(root, to).join(', ')); }
  catch (e) { console.error(e.message); process.exit(1); }
  const t = spawnSync(process.execPath, ['--test', 'tests/'], { cwd: root, stdio: 'inherit' });
  if (t.status !== 0) { console.error('Tests failed: fix them before committing v' + to + '.'); process.exit(1); }
  console.log('\nReady. Commit with a message starting "v' + to + ': ", then:\n  git tag v' + to + '\n  git push origin main v' + to + '\nUpdate ROADMAP.md. Before release: tests/smoke.md.');
}
