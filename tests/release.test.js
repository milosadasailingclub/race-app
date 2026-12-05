// Release rules from CLAUDE.md: one version everywhere, every startup file in the service worker shell.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { ROOT } = require('./browser');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const html = read('index.html'), sw = read('sw.js'), app = read('app.js');
const V = JSON.parse(read('version.json')).version;

test('the version is the same in version.json, app.js, sw.js and index.html', () => {
  assert.match(V, /^\d+\.\d+\.\d+$/);
  assert.equal((app.match(/APP_VERSION = '([^']+)'/) || [])[1], V);
  assert.ok(app.split(/\r?\n/)[0].includes('v' + V), 'app.js header');
  assert.equal((sw.match(/VERSION = '([^']+)'/) || [])[1], V);
  const vs = [...html.matchAll(/\?v=([\d.]+)/g)].map(m => m[1]);
  assert.ok(vs.length > 0);
  assert.deepEqual([...new Set(vs)], [V]);
});

test('every script, style and font loaded at startup is in the SW shell', () => {
  const start = sw.indexOf('var SHELL');
  const shell = [...sw.slice(start, sw.indexOf('];', start)).matchAll(/'([^']+)'/g)].map(m => m[1]);
  const used = [...html.matchAll(/(?:src|href)="([^"?#]+)/g)].map(m => m[1]).filter(u => !/^(https?:|data:|#|mailto:)/.test(u));
  used.forEach(u => assert.ok(shell.includes(u), u + ' missing from SHELL in sw.js'));
  fs.readdirSync(path.join(ROOT, 'lib')).filter(f => /\.(js|css)$/.test(f)).forEach(f => assert.ok(shell.includes('lib/' + f), 'lib/' + f + ' missing from SHELL'));
  shell.filter(u => u !== './').forEach(u => assert.ok(fs.existsSync(path.join(ROOT, u)), u + ' in SHELL does not exist'));
});

test('the AI server address is one fixed value and the CSP allows it', () => {
  const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  assert.ok(csp, 'CSP meta tag');
  const urls = new Set(['nor.js', 'racemap.js'].map(f => (read(f).match(/https:\/\/race-app-ai\.[\w.-]+/) || [])[0]));
  assert.equal(urls.size, 1);
  const u = [...urls][0];
  assert.ok(u, 'AI address found in code');
  assert.ok(csp.split(';').find(d => d.trim().startsWith('connect-src')).includes(u), 'connect-src allows ' + u);
  assert.match(csp, /script-src 'self';/);
});
