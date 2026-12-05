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
  window.Core = { esc: esc, store: store };
})();
