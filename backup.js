/* The Race App — backup to a file and restore from it (Settings → Backup).
   Needed before the app moves to its own domain: a new address starts with empty phone storage.
   The file holds the ra.* settings and the tracks and NoR / SI documents. Camera videos are left out (too large).
   Restore adds what is in the file: same keys and ids are replaced, everything else on the phone stays. */
(function () {
  'use strict';
  var FORMAT = 'race-app-backup', DBS = ['raTracks', 'raNor'];
  function $(id) { return document.getElementById(id); }

  function blobToB64(b) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1] || ''); }; r.onerror = function () { rej(r.error); }; r.readAsDataURL(b); }); }
  function b64ToBlob(s, type) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: type || '' }); }

  // Blobs inside records become { __blob: type, data: base64 } and back.
  function pack(v) {
    if (typeof Blob !== 'undefined' && v instanceof Blob) return blobToB64(v).then(function (d) { return { __blob: v.type || '', data: d }; });
    if (Array.isArray(v)) return Promise.all(v.map(pack));
    if (v && typeof v === 'object') { var k = Object.keys(v); return Promise.all(k.map(function (x) { return pack(v[x]); })).then(function (a) { var o = {}; k.forEach(function (x, i) { o[x] = a[i]; }); return o; }); }
    return Promise.resolve(v);
  }
  function unpack(v) {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.__blob === 'string' && typeof v.data === 'string') return b64ToBlob(v.data, v.__blob);
    if (Array.isArray(v)) return v.map(unpack);
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = unpack(v[k]); }); return o; }
    return v;
  }

  function okKey(k) { return typeof k === 'string' && k.indexOf('ra.') === 0 && k.indexOf('ra._bad.') !== 0; }

  function build() {
    var ls = {};
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (okKey(k)) ls[k] = localStorage.getItem(k); } } catch (e) {}
    return Promise.all(DBS.map(function (n) { return Core.db(n).all().then(pack).catch(function () { return []; }); })).then(function (rows) {
      var db = {}; DBS.forEach(function (n, i) { db[n] = rows[i]; });
      return { format: FORMAT, v: 1, app: (window.RA && window.RA.version) || '', at: new Date().toISOString(), ls: ls, db: db };
    });
  }

  // Checks the file and returns what would be restored; throws with a message the sailor can read.
  function check(B) {
    if (!B || B.format !== FORMAT || B.v !== 1) throw new Error('This is not a Race App backup file');
    var ls = {}, db = {}, n = 0;
    Object.keys(B.ls || {}).forEach(function (k) { if (okKey(k) && typeof B.ls[k] === 'string') ls[k] = B.ls[k]; });
    DBS.forEach(function (name) {
      db[name] = (Array.isArray(B.db && B.db[name]) ? B.db[name] : []).filter(function (r) { return r && typeof r === 'object' && (typeof r.id === 'string' || typeof r.id === 'number'); });
      n += db[name].length;
    });
    return { ls: ls, db: db, keys: Object.keys(ls).length, records: n, tracks: db.raTracks.length, docs: db.raNor.length, at: B.at || '' };
  }

  function restore(P) {
    Object.keys(P.ls).forEach(function (k) { localStorage.setItem(k, P.ls[k]); });
    return DBS.reduce(function (p, name) {
      return p.then(function () { return P.db[name].reduce(function (q, r) { return q.then(function () { return Core.db(name).put(unpack(r)); }); }, Promise.resolve()); });
    }, Promise.resolve());
  }

  function download(B) {
    var name = 'race-app-backup-' + B.at.slice(0, 10) + '.json', url = URL.createObjectURL(new Blob([JSON.stringify(B)], { type: 'application/json' }));
    var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    return name;
  }

  function info(t) { var el = $('bkInfo'); if (el) el.textContent = t; }
  function bind() {
    var ex = $('bkExport'), im = $('bkImport');
    if (ex) ex.addEventListener('click', function () {
      ex.disabled = true; info('Preparing the backup…');
      build().then(function (B) { var name = download(B), c = check(B); info('Saved ' + name + ': ' + c.tracks + ' tracks, ' + c.docs + ' documents, ' + c.keys + ' settings. Keep it somewhere safe (Files, Drive, e-mail to yourself).'); })
        .catch(function (e) { info('Backup failed: ' + e.message); })
        .then(function () { ex.disabled = false; });
    });
    if (im) im.addEventListener('change', function () {
      var f = im.files && im.files[0]; im.value = ''; if (!f) return;
      f.text().then(function (t) { var P = check(JSON.parse(t));
        if (!confirm('Restore the backup from ' + (P.at ? P.at.slice(0, 10) : 'the file') + '?\n' + P.tracks + ' tracks, ' + P.docs + ' documents and ' + P.keys + ' settings.\nThe same items on this phone are replaced, everything else stays.')) return;
        info('Restoring…');
        return restore(P).then(function () { info('Restored. Reloading…'); setTimeout(function () { location.reload(); }, 800); });
      }).catch(function (e) { info('Could not restore: ' + (e instanceof SyntaxError ? 'the file is damaged' : e.message)); });
    });
  }
  window.Backup = { _build: build, _check: check, _restore: restore, _pack: pack, _unpack: unpack };
  if (document.readyState !== 'loading') bind(); else document.addEventListener('DOMContentLoaded', bind);
})();
