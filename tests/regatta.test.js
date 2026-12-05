const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../regatta.js');

test('parseResults: CSV with discards and penalty codes', () => {
  const txt = 'Rank,Boat,Class,Nat,SailNo,Club,HelmName,CrewName,R1,R2,R3,Total,Nett\n' +
    '1,Alpha,F18,SRB,101,Club A,Helm One,Crew One,1.0,(3.0),1.0,5.0,2.0\n' +
    '2,,F18,SLO,202,Club B,Helm Two,Crew Two,2.0,1.0,(5.0 DNF),8.0,3.0\n';
  const r = R.parseResults(txt);
  assert.deepEqual(r.races, [1, 2, 3]);
  assert.equal(r.boats.length, 2);
  assert.equal(r.boats[0].sail, '101'); assert.equal(r.boats[0].helm, 'Helm One'); assert.equal(r.boats[0].nat, 'SRB');
  assert.deepEqual(r.boats[0].places, { 1: 1, 2: 3, 3: 1 });
  assert.equal(r.boats[1].places[3], null);   // DNF is not a place
});

test('parseResults: nothing usable gives null', () => {
  assert.equal(R.parseResults('just some text\nwith no table'), null);
});

test('parseFleetCsv: groups points by device and sorts by time', () => {
  const D = R.parseFleetCsv('device,time,lat,lon,sog\nB,2026-06-06T10:00:02Z,44.1,15.2,5\nA,2026-06-06T10:00:01Z,44.0,15.1,\nA,2026-06-06T10:00:00Z,44.0,15.0,4\nbad,line\n');
  assert.deepEqual(Object.keys(D).sort(), ['A', 'B']);
  assert.equal(D.A.length, 2);
  assert.ok(D.A[0][0] < D.A[1][0]);
  assert.equal(D.A[0][3], 4); assert.equal(D.A[1][3], null);
  assert.equal(R.parseFleetCsv('foo,bar\n1,2'), null);
});
