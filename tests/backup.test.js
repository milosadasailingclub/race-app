const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./browser');
const B = load(['core.js', 'backup.js']).Backup;

const GOOD = {
  format: 'race-app-backup', v: 1, at: '2026-12-05T10:00:00Z',
  ls: { 'ra.myName': '"Ana"', 'ra._bad.raceLog': 'x', 'other.key': '1', 'ra.raceLog': 7 },
  db: { raTracks: [{ id: 't1', points: [] }, { id: null }, 'junk'], raNor: [{ id: 3, name: 'SI.pdf' }], raVideo: [{ id: 'v' }], evil: [{ id: 'x' }] }
};

test('check keeps only ra.* string settings and known databases with real ids', () => {
  const P = B._check(GOOD);
  assert.deepEqual(Object.keys(P.ls), ['ra.myName']);   // no ra._bad.*, no foreign keys, no non-strings
  assert.equal(P.tracks, 1);
  assert.equal(P.docs, 1);
  assert.equal(P.records, 2);
  assert.equal(P.db.raVideo, undefined);                // videos are not restored
  assert.equal(P.db.evil, undefined);
});

test('check refuses files that are not a Race App backup', () => {
  assert.throws(() => B._check({}), /not a Race App backup/);
  assert.throws(() => B._check({ format: 'race-app-backup', v: 2 }), /not a Race App backup/);
  assert.throws(() => B._check(null), /not a Race App backup/);
});

test('unpack leaves plain data as it is', () => {
  const r = B._unpack({ id: 'a', pts: [[1, 44.1, 15.2]], meta: { name: 'x' } });
  assert.equal(r.id, 'a'); assert.equal(r.pts[0][1], 44.1); assert.equal(r.meta.name, 'x');
});
