const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), os = require('os');
const { ROOT } = require('./browser');
const R = require('../tools/release.js');
const FILES = ['version.json', 'app.js', 'index.html', 'sw.js'];

function copy() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-rel-'));
  FILES.forEach(f => fs.copyFileSync(path.join(ROOT, f), path.join(d, f)));
  return d;
}

test('release bump writes one version into all four files', () => {
  const d = copy(), v = R.current(d), to = R.nextPatch(R.nextPatch(v));
  try {
    assert.deepEqual(R.bump(d, to), FILES);
    assert.equal(R.current(d), to);
    const app = fs.readFileSync(path.join(d, 'app.js'), 'utf8'), html = fs.readFileSync(path.join(d, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(d, 'sw.js'), 'utf8');
    assert.ok(app.split(/\r?\n/)[0].includes('v' + to));
    assert.match(app, new RegExp("APP_VERSION = '" + to.replace(/\./g, '\\.') + "'"));
    assert.match(sw, new RegExp("VERSION = '" + to.replace(/\./g, '\\.') + "'"));
    assert.deepEqual([...new Set([...html.matchAll(/\?v=([\d.]+)/g)].map(m => m[1]))], [to]);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test('release bump refuses a lower or malformed version and writes nothing', () => {
  const d = copy(), v = R.current(d);
  try {
    assert.throws(() => R.bump(d, v), /must be higher/);
    assert.throws(() => R.bump(d, '1.0'), /must look like/);
    assert.equal(R.current(d), v);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
