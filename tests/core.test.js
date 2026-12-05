const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./browser');

test('esc covers all five HTML characters and empty values', () => {
  const { Core } = load('core.js');
  assert.equal(Core.esc(`<a href="x" title='y'>&</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  assert.equal(Core.esc(null), '');
  assert.equal(Core.esc(undefined), '');
  assert.equal(Core.esc(0), '0');
});

test('store reads and writes JSON under ra.*', () => {
  const w = load('core.js');
  assert.equal(w.Core.store.get('x', 7), 7);
  assert.equal(w.Core.store.set('x', { a: [1, 2] }), true);
  assert.equal(w.localStorage.getItem('ra.x'), '{"a":[1,2]}');
  assert.deepEqual(JSON.parse(JSON.stringify(w.Core.store.get('x'))), { a: [1, 2] });
});

test('a damaged record is copied aside before it can be overwritten', () => {
  const w = load('core.js', { 'ra.raceLog': '[{"broken"' });
  w.console = { warn() {} };
  assert.deepEqual([...w.Core.store.get('raceLog', [])], []);
  assert.equal(w.localStorage.getItem('ra._bad.raceLog'), '[{"broken"');
  w.Core.store.set('raceLog', []);
  assert.equal(w.localStorage.getItem('ra._bad.raceLog'), '[{"broken"');   // the copy survives the next write
});

test('a failed write is reported, a quiet one is not', () => {
  const w = load('core.js');
  const toasts = [];
  w.RA = { toast: m => toasts.push(m) };
  w.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(w.Core.store.set('wxCache', { big: 1 }, true), false);
  assert.equal(toasts.length, 0);
  assert.equal(w.Core.store.set('raceLog', [1]), false);
  assert.equal(toasts.length, 1);
  assert.match(toasts[0], /storage is full/);
});

test('geo: distances and bearings match the formulas the modules used before', () => {
  const g = load('core.js').Core.geo;
  // old racemap.js distNm (R = 3440.065 nm) and app.js dist (R = 6371000 m): differ from Core by < 3 ppm
  const oldNm = (la1, lo1, la2, lo2) => { const r = d => d * Math.PI / 180, a = r(la1), b = r(la2), h = Math.sin((b - a) / 2) ** 2 + Math.cos(a) * Math.cos(b) * Math.sin(r(lo2 - lo1) / 2) ** 2; return 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(h))); };
  const nm = g.distM(44.0106, 15.1753, 44.1, 15.2) / g.NM;
  assert.ok(Math.abs(nm / oldNm(44.0106, 15.1753, 44.1, 15.2) - 1) < 3e-6);
  assert.ok(Math.abs(g.distM(45, 13, 45 + 1 / 60, 13) - 1853.25) < 0.05);   // one minute of latitude
  assert.equal(g.distM(44, 20, 44, 20), 0);
  assert.ok(Math.abs(g.bearing(44, 20, 45, 20) - 0) < 1e-9);
  assert.ok(Math.abs(g.bearing(44, 20, 44, 21) - 89.65) < 0.01);            // east, slightly north of 90 on a sphere
  assert.ok(Math.abs(g.M_PER_DEG - 111194.93) < 0.01);
});

test('geo: angle helpers', () => {
  const g = load('core.js').Core.geo;
  assert.equal(g.nrm(190), -170); assert.equal(g.nrm(-190), 170); assert.equal(g.nrm(180), -180);
  assert.ok(Math.abs(g.cmean([350, 10]) % 360) < 1e-9 || Math.abs(g.cmean([350, 10]) - 360) < 1e-9);
  assert.ok(Math.abs(g.cmean([80, 100]) - 90) < 1e-9);
});

test('one Earth radius in the whole app: no other metres-per-degree constants', () => {
  const fs = require('fs'), path = require('path'), { ROOT } = require('./browser');
  fs.readdirSync(ROOT).filter(f => /\.js$/.test(f) && f !== 'core.js').forEach(f => {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.doesNotMatch(s, /\b(111320|110540|111195|111120|3440\.065)\b/, f);
  });
});

test('fetchJson: parses JSON, turns a hang into a clear error', async () => {
  const w = load('core.js');
  w.setTimeout = setTimeout; w.clearTimeout = clearTimeout; w.AbortController = AbortController;
  w.fetch = async () => ({ status: 200, json: async () => ({ ok: 1 }) });
  assert.equal((await w.Core.fetchJson('x')).ok, 1);
  w.fetch = async () => ({ status: 502, json: async () => { throw new SyntaxError('bad'); } });
  await assert.rejects(w.Core.fetchJson('x'), /Server error 502/);
  w.fetch = (u, o) => new Promise((res, rej) => o.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); }));
  await assert.rejects(w.Core.fetchJson('x', null, 20), /No answer from the server/);
});

test('db: the list of databases covers every database the app opens', () => {
  const fs = require('fs'), path = require('path'), { ROOT } = require('./browser');
  const names = [...load('core.js').Core.db.names].sort();
  assert.deepEqual(names, ['raNor', 'raTracks', 'raVideo']);
  fs.readdirSync(ROOT).filter(f => /\.js$/.test(f) && f !== 'core.js').forEach(f => {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.doesNotMatch(s, /indexedDB\.open\('/, f + ' opens IndexedDB itself; use Core.db');
  });
});
