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
  window.Core = { esc: esc, store: store, geo: geo };
})();
