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
