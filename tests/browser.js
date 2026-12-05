// Loads a browser IIFE module (window.*) into a sandbox with a minimal fake window, document and localStorage.
// The DOM is not emulated: modules wait for DOMContentLoaded, which never fires, so only pure functions run.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');

function load(files, store) {
  const mem = new Map(Object.entries(store || {}));
  const noop = () => {};
  const el = () => null;
  const win = {
    console, Math, Date, JSON, Promise, URL, TextEncoder, TextDecoder,
    setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
    localStorage: { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] || null, get length() { return mem.size; } },
    document: { readyState: 'loading', addEventListener: noop, getElementById: el, querySelector: el, querySelectorAll: () => [], createElement: () => ({ style: {}, setAttribute: noop, appendChild: noop }), body: { classList: { add: noop, remove: noop, toggle: noop }, setAttribute: noop, getAttribute: el } },
    navigator: {}, addEventListener: noop, location: { pathname: '/', search: '' }
  };
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  [].concat(files).forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
  return win;
}
module.exports = { load, ROOT };
