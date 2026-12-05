/* The Race App — core helpers shared by every module. Loaded first (index.html), cached by sw.js.
   esc():  one HTML escape for all innerHTML, including the apostrophe.
   store:  localStorage under 'ra.*'. A record that cannot be read is copied aside to 'ra._bad.<key>'
           before anything can overwrite it; a failed write (storage full) is reported, not ignored. */
(function () {
  'use strict';
  var MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(t) { return String(t === undefined || t === null ? '' : t).replace(/[&<>"']/g, function (c) { return MAP[c]; }); }

  var lastWarn = 0;
  function warn(msg) {
    var now = Date.now(); if (now - lastWarn < 30000) return; lastWarn = now;
    if (window.RA && window.RA.toast) window.RA.toast(msg, null, null, 6000);
  }
  function keepBad(k, raw) {
    try { if (localStorage.getItem('ra._bad.' + k) === null) localStorage.setItem('ra._bad.' + k, raw); } catch (e) {}
    if (window.console) console.warn('ra.' + k + ' could not be read; copy kept in ra._bad.' + k);
  }
  var store = {
    get: function (k, d) {
      var raw; try { raw = localStorage.getItem('ra.' + k); } catch (e) { return d; }
      if (raw === null) return d;
      try { return JSON.parse(raw); } catch (e) { keepBad(k, raw); return d; }
    },
    // quiet: for caches that may fail without bothering the sailor. Returns true when saved.
    set: function (k, v, quiet) {
      try { localStorage.setItem('ra.' + k, JSON.stringify(v)); return true; }
      catch (e) { if (!quiet) warn('Phone storage is full: the last change was not saved. Delete old tracks or videos.'); return false; }
    }
  };
  // geo: one Earth radius everywhere (metres). Angles in degrees, positions as lat/lon numbers.
  var R = 6371000, M_PER_DEG = R * Math.PI / 180;   // 111195 m per degree of latitude
  function rad(d) { return d * Math.PI / 180; }
  function nrm(d) { return ((d % 360) + 540) % 360 - 180; }
  function cmean(a) { var s = 0, c = 0; a.forEach(function (h) { s += Math.sin(rad(h)); c += Math.cos(rad(h)); }); return (Math.atan2(s, c) * 180 / Math.PI + 360) % 360; }
  function distM(la1, lo1, la2, lo2) {
    var dLa = rad(la2 - la1), dLo = rad(lo2 - lo1);
    var x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  function bearing(la1, lo1, la2, lo2) {
    var y = Math.sin(rad(lo2 - lo1)) * Math.cos(rad(la2)), x = Math.cos(rad(la1)) * Math.sin(rad(la2)) - Math.sin(rad(la1)) * Math.cos(rad(la2)) * Math.cos(rad(lo2 - lo1));
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }
  var geo = { R: R, M_PER_DEG: M_PER_DEG, NM: 1852, rad: rad, nrm: nrm, cmean: cmean, distM: distM, bearing: bearing };
  // IndexedDB: every database of the app, its store and key, in one list (also used by "Delete all my data").
  var DBS = { raTracks: { store: 'tracks' }, raNor: { store: 'docs' }, raVideo: { store: 'parts', index: 't0' } };
  var conn = {};
  function open(name) {
    if (conn[name]) return conn[name];
    var S = DBS[name]; if (!S) return Promise.reject(new Error('Unknown database ' + name));
    conn[name] = new Promise(function (res, rej) {
      var r = indexedDB.open(name, 1);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains(S.store)) { var s = d.createObjectStore(S.store, { keyPath: 'id' }); if (S.index) s.createIndex(S.index, S.index); } };
      r.onsuccess = function () { var d = r.result; d.onversionchange = function () { d.close(); conn[name] = null; }; res(d); };
      r.onerror = function () { conn[name] = null; rej(r.error); };
    });
    return conn[name];
  }
  // tx(name, mode, fn): fn(store) runs inside one transaction; resolves with the result of the request fn returns.
  function tx(name, mode, fn) {
    return open(name).then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(DBS[name].store, mode), out = fn(t.objectStore(DBS[name].store));
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('Storage error')); };
      });
    });
  }
  function dbOf(name) {
    return {
      tx: function (mode, fn) { return tx(name, mode, fn); },
      all: function () { return tx(name, 'readonly', function (s) { return s.getAll(); }).then(function (a) { return a || []; }); },
      get: function (id) { return tx(name, 'readonly', function (s) { return s.get(id); }); },
      put: function (o) { return tx(name, 'readwrite', function (s) { s.put(o); }); },
      del: function (id) { return tx(name, 'readwrite', function (s) { s.delete(id); }); },
      clear: function () { return tx(name, 'readwrite', function (s) { s.clear(); }); }
    };
  }
  dbOf.names = Object.keys(DBS);

  // fetch with a time limit, so a dead connection on the water never hangs a screen.
  // This is also the one place where a sign-in token will be added for the paid plan.
  function timed(url, opts, ms, read) {
    var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, o = {}, k;
    for (k in (opts || {})) o[k] = opts[k];
    if (ac) o.signal = ac.signal;
    var timer = ac ? setTimeout(function () { ac.abort(); }, ms || 20000) : null;
    return fetch(url, o).then(read).then(function (v) { clearTimeout(timer); return v; }, function (e) {
      clearTimeout(timer);
      throw e && e.name === 'AbortError' ? new Error('No answer from the server. Check the connection and try again.') : e;
    });
  }
  // fetchT: the Response (time limit until the headers arrive); fetchJson: parsed JSON (time limit covers the body too).
  function fetchT(url, opts, ms) { return timed(url, opts, ms, function (r) { return r; }); }
  function fetchJson(url, opts, ms) {
    return timed(url, opts, ms, function (r) { return r.json().catch(function (e) { if (e && e.name === 'AbortError') throw e; throw new Error('Server error ' + r.status); }); });
  }

  window.Core = { esc: esc, store: store, geo: geo, db: dbOf, fetchT: fetchT, fetchJson: fetchJson };
})();
