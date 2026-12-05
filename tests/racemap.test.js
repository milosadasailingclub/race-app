const test = require('node:test'), assert = require('node:assert/strict');
const { load } = require('./browser');
const RM = load(['core.js', 'racemap.js']).RaceMap;
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' != ' + b);

test('parseOne: decimal, degrees-minutes, hemisphere', () => {
  near(RM.parseOne('44.5'), 44.5);
  near(RM.parseOne('44 30.000 N'), 44.5);
  near(RM.parseOne('44°30\'00" S'), -44.5);
  near(RM.parseOne('13 36,200 E', true), 13 + 36.2 / 60);
  near(RM.parseOne('15 W', true), -15);
  assert.equal(RM.parseOne(''), null);
  assert.equal(RM.parseOne('95'), null);            // latitude out of range
  assert.equal(RM.parseOne('190', true), null);     // longitude out of range
});

test('parsePair: common formats', () => {
  const p = RM.parsePair('45°07.407′N 13°36.200′E');
  near(p.lat, 45 + 7.407 / 60); near(p.lon, 13 + 36.2 / 60);
  const q = RM.parsePair('44.010643, 15.175301');
  near(q.lat, 44.010643); near(q.lon, 15.175301);
  const r = RM.parsePair('N 44 00.636 E 15 10.518');
  near(r.lat, 44 + 0.636 / 60, 1e-5); near(r.lon, 15 + 10.518 / 60, 1e-5);
  assert.equal(RM.parsePair('hello'), null);
  assert.equal(RM.parsePair(''), null);
});

test('parseCourse: start, marks with sides and coordinates, finish', () => {
  const c = RM.parseCourse('Start\nZ isolated danger NW of Iž (STBD)\nOtočič Mrtovnjak (PORT) 44.010643, 15.175301\n\nFinish');
  assert.equal(c.length, 4);
  assert.deepEqual([...c.map(p => p.type)], ['start', 'mark', 'mark', 'finish']);
  assert.equal(c[1].side, 'S'); assert.equal(c[1].lat, null);
  assert.equal(c[2].side, 'P'); near(c[2].lat, 44.010643); near(c[2].lon, 15.175301);
  assert.equal(c[2].name, 'Otočič Mrtovnjak');
  assert.equal(c[0].side, ''); assert.equal(c[3].side, '');
});

test('pickSection: takes the list under the header of my class', () => {
  const txt = 'Race course First 18\nStart\nA (PORT)\nFinish\nRace course First 24\nStart\nB (STBD)\nFinish';
  const s18 = RM.pickSection(txt, 'seascape18'), s24 = RM.pickSection(txt, 'seascape24');
  assert.match(s18, /A \(PORT\)/); assert.doesNotMatch(s18, /B \(STBD\)/);
  assert.match(s24, /B \(STBD\)/); assert.doesNotMatch(s24, /A \(PORT\)/);
  assert.equal(RM.pickSection(txt, 'unknown'), txt);
});
