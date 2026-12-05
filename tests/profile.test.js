const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./browser');
const P = load(['core.js', 'profile.js']).Profile;

const POLAR = 'twa/tws 6 10 14\n45 4.0 5.0 5.5\n90 5.0 6.5 7.0\n135 4.5 6.0 7.5\n';

test('parsePolar reads a tws x twa table', () => {
  const p = P.parsePolar(POLAR);
  assert.deepEqual([...p.tws], [6, 10, 14]);
  assert.deepEqual([...p.twa], [45, 90, 135]);
  assert.deepEqual([...p.v[1]], [5.0, 6.5, 7.0]);
  assert.equal(P.parsePolar('x\n1 2'), null);
});

test('speed interpolates between the table points', () => {
  const p = P.parsePolar(POLAR);
  assert.equal(P.speed(p, 10, 90), 6.5);
  assert.equal(P.speed(p, 10, -90), 6.5);               // port and starboard are the same
  assert.ok(Math.abs(P.speed(p, 8, 90) - 5.75) < 1e-9);  // between 6 and 10 kn
  assert.equal(P.speed(p, 30, 135), 7.5);               // above the table: last column
  assert.equal(P.speed(null, 10, 90), null);
});
