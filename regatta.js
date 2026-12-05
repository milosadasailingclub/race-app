/* The Race App — Regatta import: sirovi podaci sa sistema za praćenje regata (CSV po trci, svi brodovi + bove)
   + opciono spisak takmičara (ime, jedro, uređaj) -> start, cilj, vetar, poređenje svih brodova, zapisi u Race Log. */
(function () {
  'use strict';
  var M0 = typeof window === "undefined" && typeof require !== "undefined" ? require("./maneuvers.js") : null;
  var M = { analyze: function (P, o) { return ((typeof window !== "undefined" && window.Maneuvers) || M0).analyze(P, o); } };
  var M_PER_DEG = 6371000 * Math.PI / 180;   // same Earth radius as Core.geo (this file also runs in Node)
  function rad(d) { return d * Math.PI / 180; }
  function nrm(d) { return ((d % 360) + 540) % 360 - 180; }
  function cmean(a) { var s = 0, c = 0; a.forEach(function (h) { s += Math.sin(rad(h)); c += Math.cos(rad(h)); }); return (Math.atan2(s, c) * 180 / Math.PI + 360) % 360; }
  function avg(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : null; }
  function med(a) { if (!a.length) return null; var b = a.slice().sort(function (x, y) { return x - y; }); return b[b.length >> 1]; }

  /* ---- čitanje ---- */
  function parseTime(t) {
    var s = String(t).trim().replace(/"/g, '');
    if (/^\d+(\.\d+)?$/.test(s)) return +s < 1e12 ? +s * 1000 : +s;
    if (/^\d{4}-\d\d-\d\d[ T]\d/.test(s)) { s = s.replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1'); if (!/(Z|[+-]\d\d:?\d\d)$/.test(s)) s += 'Z'; }
    return Date.parse(s);
  }
  // CSV sa kolonom uređaja -> { dev: [[t,lat,lon,sog,cog], ...] }
  function parseFleetCsv(txt) {
    var L = txt.trim().split(/\r?\n/), h = L[0].toLowerCase().split(',').map(function (s) { return s.trim().replace(/"/g, ''); });
    function col(n) { for (var k = 0; k < n.length; k++) { var i = h.indexOf(n[k]); if (i >= 0) return i; } return -1; }
    var cD = col(['deviceid', 'device', 'boatid', 'tracker', 'boat']), cT = col(['timestamp', 'time', 'datetime', 'utc']), cLa = col(['latitude', 'lat']), cLo = col(['longitude', 'lon', 'lng']),
      cS = col(['speed', 'sog', 'sog_kn', 'speed_kn']), cC = col(['course', 'cog', 'heading']);
    if (cD < 0 || cT < 0 || cLa < 0 || cLo < 0) return null;
    var D = {};
    for (var i = 1; i < L.length; i++) {
      var c = L[i].split(','); if (c.length < 4) continue;
      var t = parseTime(c[cT]), la = +c[cLa], lo = +c[cLo]; if (isNaN(t) || isNaN(la) || isNaN(lo)) continue;
      (D[c[cD]] = D[c[cD]] || []).push([t, la, lo, cS >= 0 && c[cS] !== '' ? +c[cS] : null, cC >= 0 && c[cC] !== '' ? +c[cC] : null]);
    }
    Object.keys(D).forEach(function (k) { D[k].sort(function (a, b) { return a[0] - b[0]; }); });
    return D;
  }
  // spisak takmičara / bova / eventa iz teksta (JSON odgovori, jedan po redu, ili HAR)
  function parseInfo(txt) {
    var out = { competitors: {}, marks: {}, event: null };
    function walk(o) {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (o.deviceId && (o.lastName || o.firstName || o.sailNumber)) out.competitors[String(o.deviceId)] = { name: [String(o.firstName || '').trim(), String(o.lastName || '').trim()].filter(Boolean).join(' '), sail: String(o.sailNumber || '').trim(), club: String(o.club || '').trim() };
      else if (o.deviceId && o.markName) out.marks[String(o.deviceId)] = String(o.markName);
      if (o.eventId && o.name && o.location !== undefined) out.event = { name: o.name, location: o.location, lat: o.lat, lon: o.lon };
      Object.keys(o).forEach(function (k) { var v = o[k]; if (typeof v === 'string' && /^\s*[\[{]/.test(v) && v.length < 2e6) { try { walk(JSON.parse(v)); } catch (e) {} } else walk(v); });
    }
    try { walk(JSON.parse(txt)); } catch (e) { txt.split(/\r?\n/).forEach(function (l) { l = l.trim(); if (!l) return; try { walk(JSON.parse(l)); } catch (e2) {} }); }
    return out;
  }

  /* ---- geometrija ---- */
  function mkXY(o) { var kx = M_PER_DEG * Math.cos(rad(o[0])), ky = M_PER_DEG; return function (la, lo) { return [(lo - o[1]) * kx, (la - o[0]) * ky]; }; }
  function side(a, b, p) { return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); }
  function segCross(p1, p2, a, b) { return (side(a, b, p1) > 0) !== (side(a, b, p2) > 0) && (side(p1, p2, a) > 0) !== (side(p1, p2, b) > 0); }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  /* ---- analiza jedne trke ---- */
  function analyzeRace(D, info) {
    info = info || { competitors: {}, marks: {} };
    var ids = Object.keys(D), boats = [], marks = [];
    ids.forEach(function (id) {
      var P = D[id]; if (P.length < 30) return;
      var sp = avg(P.map(function (q) { return q[3] || 0; }));
      if (info.marks[id] || (!info.competitors[id] && sp < 1)) marks.push(id); else if (sp >= 1 || info.competitors[id]) boats.push(id);
    });
    if (marks.length < 2 || boats.length < 2) return { error: 'Need at least two marks (fixed trackers) and two boats in the file' };
    var t0 = Infinity, t1 = -Infinity; ids.forEach(function (id) { t0 = Math.min(t0, D[id][0][0]); t1 = Math.max(t1, D[id][D[id].length - 1][0]); });
    var mp = {}; marks.forEach(function (id) { mp[id] = [med(D[id].map(function (q) { return q[1]; })), med(D[id].map(function (q) { return q[2]; }))]; });
    var xy = mkXY(mp[marks[0]]), MX = {}; marks.forEach(function (id) { MX[id] = xy(mp[id][0], mp[id][1]); });
    var PX = {}; boats.forEach(function (id) { PX[id] = D[id].map(function (q) { return [q[0], xy(q[1], q[2])]; }); });
    var lines = [];
    for (var i = 0; i < marks.length; i++) for (var j = i + 1; j < marks.length; j++) { var L = dist(MX[marks[i]], MX[marks[j]]); if (L > 10 && L < 300) lines.push([marks[i], marks[j]]); }
    function crossings(ln, wm, toward) {
      var a = MX[ln[0]], b = MX[ln[1]], ws = side(a, b, MX[wm]) > 0, out = {};
      boats.forEach(function (id) {
        var P = PX[id], r = [];
        for (var k = 1; k < P.length; k++) if (segCross(P[k - 1][1], P[k][1], a, b) && ((side(a, b, P[k][1]) > 0) === ws) === toward) r.push(P[k][0]);
        out[id] = r;
      });
      return out;
    }
    function farMark(ln) { var c = [(MX[ln[0]][0] + MX[ln[1]][0]) / 2, (MX[ln[0]][1] + MX[ln[1]][1]) / 2], best = null, bd = 0; marks.forEach(function (m) { var d = dist(c, MX[m]); if (d > bd) { bd = d; best = m; } }); return best; }
    // START: linija i trenutak kad najviše brodova pređe ka gornjoj bovi u 90 s
    var named = lines.filter(function (ln) { var n = ln.map(function (m) { return info.marks[m] || ''; }).sort().join(); return n === 's1,s2'; });
    var best = null;
    (named.length ? named : lines).forEach(function (ln) {
      var wm = farMark(ln), c = crossings(ln, wm, true), all = [];
      Object.keys(c).forEach(function (id) { c[id].forEach(function (t) { all.push([t, id]); }); }); all.sort(function (x, y) { return x[0] - y[0]; });
      all.forEach(function (e) {
        if (e[0] > t0 + 0.7 * (t1 - t0)) return;
        var w = {}; all.forEach(function (f) { if (f[0] >= e[0] && f[0] <= e[0] + 90000 && !w[f[1]]) w[f[1]] = f[0]; });
        var n = Object.keys(w).length;
        if (!best || n > best.n) best = { n: n, ln: ln, wm: wm, first: w, c: c };
      });
    });
    if (!best || best.n < 2) return { error: 'Start not found' };
    var vals = Object.keys(best.first).map(function (k) { return best.first[k]; });
    var gun = Math.floor(med(vals) / 60000) * 60000, startLn = best.ln, wm = best.wm;
    var sc = [(MX[startLn[0]][0] + MX[startLn[1]][0]) / 2, (MX[startLn[0]][1] + MX[startLn[1]][1]) / 2];
    var G = (Math.atan2(MX[wm][0] - sc[0], MX[wm][1] - sc[1]) * 180 / Math.PI + 360) % 360;
    // sledeći start u istom fajlu (ne računamo posle njega)
    var tLimit = t1, sAll = [];
    Object.keys(best.c).forEach(function (id) { best.c[id].forEach(function (t) { if (t > gun + 600000) sAll.push([t, id]); }); }); sAll.sort(function (x, y) { return x[0] - y[0]; });
    sAll.some(function (e) { var w = {}; sAll.forEach(function (f) { if (f[0] >= e[0] && f[0] <= e[0] + 90000) w[f[1]] = 1; }); if (Object.keys(w).length >= Math.max(3, 0.6 * boats.length)) { tLimit = e[0] - 120000; return true; } return false; });
    // KRUGOVI: posete gornjoj bovi (i bovama blizu nje)
    var topMarks = marks.filter(function (m) { return dist(MX[m], MX[wm]) < 120; });
    function visits(id) {
      // obilazak = trenutak najbližeg prilaza gornjoj bovi u toj poseti
      var P = PX[id], v = [], near = false, bd = 1e9;
      P.forEach(function (q) {
        if (q[0] < gun || q[0] > tLimit) return;
        var d = Math.min.apply(null, topMarks.map(function (m) { return dist(q[1], MX[m]); }));
        if (!near && d < 90) { near = true; bd = d; v.push(q[0]); } else if (near && d < bd) { bd = d; v[v.length - 1] = q[0]; } else if (near && d > 250) near = false;
      });
      return v;
    }
    var V = {}; boats.forEach(function (id) { V[id] = visits(id); });
    var cnt = {}; boats.forEach(function (id) { var n = V[id].length; if (n) cnt[n] = (cnt[n] || 0) + 1; });
    var laps = +Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || b - a; })[0] || 1;
    // CILJ: prvi prelaz (niz vetar) neke kratke linije posle poslednje posete gornjoj bovi
    var fin = null, cands = [];
    lines.forEach(function (ln) {
      var c = crossings(ln, wm, false), f = {}, n = 0, sum = 0;
      boats.forEach(function (id) {
        if (V[id].length < laps) return;
        var after = V[id][laps - 1], t = c[id].filter(function (x) { return x > after && x <= tLimit + 120000; })[0];
        if (t && t - after < 25 * 60000) { f[id] = t; n++; sum += t - after; }
      });
      if (n) cands.push({ n: n, avg: sum / n, ln: ln, f: f });
    });
    if (typeof process !== 'undefined' && process.env && process.env.RDBG) cands.forEach(function (c) { console.log('  cand', c.ln.join('-'), c.n, Math.round(c.avg / 1000), Object.keys(c.f).sort(function (a, b) { return c.f[a] - c.f[b]; }).map(function (k) { return (info.competitors[k] || {}).sail || k; }).join(' ')); });
    // najviše brodova; kod jednakog broja prednost ima startna linija (često je i cilj), pa najkraće vreme
    function isStart(c) { return c.ln.slice().sort().join() === startLn.slice().sort().join(); }
    cands.forEach(function (c) { if (!fin || c.n > fin.n || (c.n === fin.n && (isStart(c) && !isStart(fin) || (isStart(c) === isStart(fin) && c.avg < fin.avg)))) fin = c; });
    var finishT = fin ? fin.f : {};
    // VETAR: iz geometrije (start -> gornja bova), doteran halsovima svih brodova
    var axes = [];
    boats.forEach(function (id) {
      var end = finishT[id] || tLimit, P = D[id].filter(function (q) { return q[0] >= gun && q[0] <= end; }).map(function (q) { return [q[0], q[1], q[2], q[3], q[4], null, null]; });
      if (P.length < 60) return;
      var r = M.analyze(P, { upAt: gun }); if (r.axis === null) return;
      var a = Math.abs(nrm(r.axis - G)) > 90 ? (r.axis + 180) % 360 : r.axis;
      if (Math.abs(nrm(a - G)) < 35) axes.push(a);
    });
    var AX = axes.length ? cmean(axes) : G;
    // BROJKE po brodu, samo od starta do cilja
    var allTk = [];
    var rows = boats.map(function (id) {
      var fT = finishT[id] || null, end = fT || tLimit;
      var P = D[id].filter(function (q) { return q[0] >= gun && q[0] <= end; }).map(function (q) { return [q[0], q[1], q[2], q[3], q[4], null, null]; });
      var st = (best.c[id] || []).filter(function (t) { return t >= gun - 5000; })[0];
      var r = P.length >= 60 ? M.analyze(P, { axis: AX }) : { list: [] };
      var up = [], vu = [], dn = [], vd = [], mx = 0;
      P.forEach(function (q) { if (q[3] > mx) mx = q[3]; if (q[3] === null || q[4] === null || q[3] < 1.5) return; var rel = Math.abs(nrm(q[4] - AX)); if (rel < 70) { up.push(q[3]); vu.push(q[3] * Math.cos(rad(rel))); } else if (rel > 110) { dn.push(q[3]); vd.push(q[3] * Math.cos(rad(180 - rel))); } });
      var tk = r.list.filter(function (m) { return m.kind === 'tack'; }), gy = r.list.filter(function (m) { return m.kind === 'gybe'; });
      tk.forEach(function (m) { allTk.push({ t: m.t, mid: cmean([m.pre, m.post]) }); });
      var c = info.competitors[id] || {};
      return { id: id, name: c.name || ('Boat ' + id), sail: c.sail || '', finished: !!fT, elapsed: (end - gun) / 1000, start: st ? (st - gun) / 1000 : null,
        up: avg(up), vmgUp: avg(vu), down: avg(dn), vmgDown: avg(vd), ta: med(tk.map(function (m) { return m.turn; })), tacks: tk.length,
        tackLoss: med(tk.filter(function (m) { return m.loss !== null; }).map(function (m) { return m.loss; })), gybes: gy.length,
        gybeLoss: med(gy.filter(function (m) { return m.loss !== null; }).map(function (m) { return m.loss; })), max: mx };
    });
    rows.sort(function (a, b) { return (a.finished ? a.elapsed : 1e9 + a.elapsed) - (b.finished ? b.elapsed : 1e9 + b.elapsed); });
    rows.forEach(function (r, i) { r.place = r.finished ? i + 1 : null; });
    // LEGOVI: obilasci gornje bove i prolazi kroz donju zonu; najbrži brod po legu = "idealna traka"
    function legs() {
      var bottom = marks.filter(function (m) { return topMarks.indexOf(m) < 0; }), bc = [avg(bottom.map(function (m) { return MX[m][0]; })), avg(bottom.map(function (m) { return MX[m][1]; }))];
      var ev = {};
      boats.forEach(function (id) {
        var v = V[id], P = PX[id], e = [Math.max(gun, (best.c[id] || []).filter(function (t) { return t >= gun - 5000; })[0] || gun)];
        v.forEach(function (tv, k) {
          e.push(tv);
          var nxt = k + 1 < v.length ? v[k + 1] : (finishT[id] || null);
          if (k + 1 < v.length) { var bt = null, bd = 1e9; P.forEach(function (q) { if (q[0] > tv && q[0] < nxt) { var d = dist(q[1], bc); if (d < bd) { bd = d; bt = q[0]; } } }); if (bt) e.push(bt); }
        });
        if (finishT[id]) e.push(finishT[id]);
        ev[id] = e;
      });
      var nLegs = 2 * laps, out = [], uv = [Math.sin(rad(AX)), Math.cos(rad(AX))];
      function sample(id, a, b, step) { var r = [], lt = -1e12; D[id].forEach(function (q) { if (q[0] >= a && q[0] <= b && q[0] - lt >= step) { r.push(q); lt = q[0]; } }); return r; }
      for (var L = 0; L < nLegs; L++) {
        var durs = [];
        boats.forEach(function (id) { var e = ev[id]; if (e.length > L + 1) durs.push([e[L + 1] - e[L], id]); });
        if (!durs.length) break;
        durs.sort(function (a, b) { return a[0] - b[0]; });
        var bId = durs[0][1], lane = sample(bId, ev[bId][L], ev[bId][L + 1], 4000), laneXY = lane.map(function (q) { return xy(q[1], q[2]); });
        var t0 = Math.min.apply(null, boats.filter(function (id) { return ev[id].length > L; }).map(function (id) { return ev[id][L]; }));
        var t1 = Math.max.apply(null, durs.map(function (d) { return ev[d[1]][L + 1]; }));
        var tm = allTk.filter(function (x) { return x.t >= t0 && x.t <= t1 && Math.abs(nrm(x.mid - AX)) < 35; }).map(function (x) { return x.mid; });
        var w = tm.length >= 2 ? cmean(tm) : null, up = L % 2 === 0;
        // rhumb line od donje do gornje zone -> na kojoj strani je bio najbrži
        var tc = [avg(topMarks.map(function (m) { return MX[m][0]; })), avg(topMarks.map(function (m) { return MX[m][1]; }))];
        function sideOff(pt) { var d = [pt[0] - bc[0], pt[1] - bc[1]], r = [tc[0] - bc[0], tc[1] - bc[1]], len = Math.hypot(r[0], r[1]) || 1; return (r[0] * d[1] - r[1] * d[0]) / len * -1; } // + = desno gledano uz vetar
        var bOff = med(laneXY.map(sideOff)), fav = bOff > 40 ? 'right' : bOff < -40 ? 'left' : 'middle';
        var bo = {};
        durs.forEach(function (d) {
          var id = d[1], pts = sample(id, ev[id][L], ev[id][L + 1], 3000).map(function (q) { return xy(q[1], q[2]); });
          var offs = pts.map(function (p) {
            var bi = 0, bd = 1e12; for (var k = 0; k < laneXY.length; k++) { var dd = (laneXY[k][0] - p[0]) * (laneXY[k][0] - p[0]) + (laneXY[k][1] - p[1]) * (laneXY[k][1] - p[1]); if (dd < bd) { bd = dd; bi = k; } }
            var dv = [p[0] - laneXY[bi][0], p[1] - laneXY[bi][1]], cr = uv[0] * dv[1] - uv[1] * dv[0];
            return Math.sqrt(bd) * (cr < 0 ? 1 : -1);
          });
          bo[id] = { dur: d[0] / 1000, lost: (d[0] - durs[0][0]) / 1000, off: med(offs), side: med(pts.map(sideOff)), t0: ev[id][L], t1: ev[id][L + 1] };
        });
        out.push({ n: L + 1, up: up, t0: t0, t1: t1, best: bId, bestDur: durs[0][0] / 1000, lane: lane.map(function (q) { return [+q[1].toFixed(6), +q[2].toFixed(6)]; }), wind: w === null ? null : Math.round(w), shift: w === null ? null : Math.round(nrm(w - AX)), fav: up ? fav : null, boats: bo });
      }
      var fleet = {};
      boats.forEach(function (id) { fleet[id] = sample(id, gun - 60000, finishT[id] ? finishT[id] + 60000 : tLimit, 2000).map(function (q) { return [q[0], +q[1].toFixed(6), +q[2].toFixed(6), q[3] === null ? null : +(+q[3]).toFixed(1)]; }); });
      var top = topMarks.map(function (m) { return mp[m]; }), bot = bottom.map(function (m) { return mp[m]; });
      var tgt = { top: [avg(top.map(function (q) { return q[0]; })), avg(top.map(function (q) { return q[1]; }))], bottom: [avg(bot.map(function (q) { return q[0]; })), avg(bot.map(function (q) { return q[1]; }))] };
      return { legs: out, fleet: fleet, targets: tgt };
    }
    var lg = legs();
    var SA = steadyAngles(lg.fleet, lg.legs, AX); rows.forEach(function (x) { var q = SA[x.id] || {}; x.upAng = q.upAng === undefined ? null : q.upAng; x.dnAng = q.dnAng === undefined ? null : q.dnAng; x.upSog = q.upSog === undefined ? null : q.upSog; x.dnSog = q.dnSog === undefined ? null : q.dnSog; });
    var boatInfo = {}; rows.forEach(function (x) { boatInfo[x.id] = { ta: x.ta, tackLoss: x.tackLoss, up: x.up, down: x.down }; });
    return { legs: lg.legs, targets: lg.targets, boatInfo: boatInfo, marks: marks.map(function (m) { return { lat: mp[m][0], lon: mp[m][1], top: topMarks.indexOf(m) >= 0, start: (startLn || []).indexOf(m) >= 0, fin: !!(fin && fin.ln && fin.ln.indexOf(m) >= 0), name: info.marks[m] || '' }; }), fleet: lg.fleet, gun: gun, end: tLimit, wind: Math.round(AX), course: Math.round(G), laps: laps, startLine: startLn, finishLine: fin ? fin.ln : null, rows: rows, boats: boats.length };
  }

  /* ---- analiza jednog broda (trek snimljen aplikacijom, bez bova i flote) ----
     Osa vetra iz okreta; legovi = između prevojnih tačaka duž ose vetra (gore / dole, sa histerezom);
     bove = prosečni položaji tih prevoja. Izlaz je isti oblik kao analyzeRace, pa radi isti replay, tabela legova i AI linija. */
  function analyzeSolo(points, opt) {
    opt = opt || {};
    var P = (points || []).filter(function (q) { return q && q[1] !== null && q[2] !== null && q[1] !== undefined; }).map(function (q) { return [q[0], q[1], q[2], q[3] === undefined ? null : q[3], q[4] === undefined ? null : q[4]]; });
    if (P.length < 120) return { error: 'Track too short' };
    var gun = opt.gun || P[0][0], end = P[P.length - 1][0];
    var P7 = P.map(function (q) { return [q[0], q[1], q[2], q[3], q[4], null, null]; });
    var r0 = M.analyze(P7, { upAt: gun }), AX = r0.axis !== null && r0.axis !== undefined ? r0.axis : (opt.windDir !== null && opt.windDir !== undefined ? opt.windDir : null);
    if (AX === null) return { error: 'Wind direction not found (no tacks)' };
    var o = [P[0][1], P[0][2]], xy = mkXY(o), uv = [Math.sin(rad(AX)), Math.cos(rad(AX))];
    var X = P.map(function (q) { var p = xy(q[1], q[2]); return { t: q[0], p: p, s: p[0] * uv[0] + p[1] * uv[1] }; });
    // glatko (±15 s), pa prevoji sa histerezom
    var sm = X.map(function (x, i) { var a = 0, n = 0; for (var j = i; j >= 0 && X[j].t >= x.t - 15000; j--) { a += X[j].s; n++; } for (j = i + 1; j < X.length && X[j].t <= x.t + 15000; j++) { a += X[j].s; n++; } return a / n; });
    var rng = Math.max.apply(null, sm) - Math.min.apply(null, sm), H = Math.max(80, rng * 0.15), ext = [], dir = 0;
    var g0 = 0; while (g0 < X.length - 1 && X[g0].t < gun) g0++;
    var maxI = g0, minI = g0;
    for (var i = g0 + 1; i < X.length; i++) {
      if (dir >= 0) { if (sm[i] > sm[maxI]) maxI = i; if (sm[maxI] - sm[i] > H) { ext.push({ i: maxI, top: true }); dir = -1; minI = i; continue; } }
      if (dir <= 0) { if (sm[i] < sm[minI]) minI = i; if (sm[i] - sm[minI] > H) { if (dir < 0) ext.push({ i: minI, top: false }); dir = 1; maxI = i; } }
    }
    // granice legova: start, prevoji, kraj
    var gi = 0; while (gi < X.length - 1 && X[gi].t < gun) gi++;
    var cut = [gi].concat(ext.map(function (e) { return e.i; })).concat([X.length - 1]);
    var legs = [], boats = { me: true };
    function sample(a, b, step) { var r = [], lt = -1e12; P.forEach(function (q) { if (q[0] >= a && q[0] <= b && q[0] - lt >= step) { r.push(q); lt = q[0]; } }); return r; }
    var rm = M.analyze(P7.filter(function (q) { return q[0] >= gun; }), { axis: AX }), tks = rm.list.filter(function (m) { return m.kind === 'tack'; });
    for (var k = 0; k < cut.length - 1; k++) {
      var a = X[cut[k]], b = X[cut[k + 1]]; if (b.t - a.t < 60000) continue;
      var up = sm[cut[k + 1]] > sm[cut[k]], tm = tks.filter(function (m) { return m.t >= a.t && m.t <= b.t; }).map(function (m) { return cmean([m.pre, m.post]); });
      var w = tm.length >= 2 ? cmean(tm) : null, lane = sample(a.t, b.t, 4000);
      legs.push({ n: legs.length + 1, up: up, t0: a.t, t1: b.t, best: 'me', bestDur: (b.t - a.t) / 1000, lane: lane.map(function (q) { return [+q[1].toFixed(6), +q[2].toFixed(6)]; }), wind: w === null ? null : Math.round(w), shift: w === null ? null : Math.round(nrm(w - AX)), fav: null,
        boats: { me: { dur: (b.t - a.t) / 1000, lost: 0, off: 0, side: 0, t0: a.t, t1: b.t } } });
    }
    if (!legs.length) return { error: 'No legs found' };
    var ll = function (i) { return [P[i][1], P[i][2]]; }, av = function (A) { return [avg(A.map(function (q) { return q[0]; })), avg(A.map(function (q) { return q[1]; }))]; };
    var tops = ext.filter(function (e) { return e.top; }).map(function (e) { return ll(e.i); }), bots = ext.filter(function (e) { return !e.top; }).map(function (e) { return ll(e.i); });
    var st = ll(gi), tp = tops.length ? av(tops) : ll(cut[1]), bt = bots.length ? av(bots) : st;
    var marks = [{ lat: tp[0], lon: tp[1], top: true, start: false, fin: false, name: 'top' }, { lat: bt[0], lon: bt[1], top: false, start: !bots.length, fin: false, name: 'bottom' }];
    var upS = [], vu = [], dnS = [], vd = [], mx = 0;
    P.forEach(function (q) { if (q[0] < gun) return; if (q[3] > mx) mx = q[3]; if (q[3] === null || q[4] === null || q[3] < 1.5) return; var rel = Math.abs(nrm(q[4] - AX)); if (rel < 70) { upS.push(q[3]); vu.push(q[3] * Math.cos(rad(rel))); } else if (rel > 110) { dnS.push(q[3]); vd.push(-q[3] * Math.cos(rad(rel))); } });
    var gy = rm.list.filter(function (m) { return m.kind === 'gybe'; });
    var row = { id: 'me', name: opt.name || 'Me', sail: opt.sail || '', finished: true, elapsed: (end - gun) / 1000, start: null, up: avg(upS), vmgUp: avg(vu), down: avg(dnS), vmgDown: avg(vd),
      ta: med(tks.map(function (m) { return m.turn; })), tacks: tks.length, tackLoss: med(tks.filter(function (m) { return m.loss !== null; }).map(function (m) { return m.loss; })), gybes: gy.length,
      gybeLoss: med(gy.filter(function (m) { return m.loss !== null; }).map(function (m) { return m.loss; })), max: mx, place: 1 };
    var fleet = { me: sample(gun - 60000, end, 2000).map(function (q) { return [q[0], +q[1].toFixed(6), +q[2].toFixed(6), q[3] === null ? null : +(+q[3]).toFixed(1)]; }) };
    var SA = steadyAngles(fleet, legs, AX), q2 = SA.me || {}; row.upAng = q2.upAng === undefined ? null : q2.upAng; row.dnAng = q2.dnAng === undefined ? null : q2.dnAng; row.upSog = q2.upSog === undefined ? null : q2.upSog; row.dnSog = q2.dnSog === undefined ? null : q2.dnSog;
    return { legs: legs, targets: { top: tp, bottom: bt }, boatInfo: { me: { ta: row.ta, tackLoss: row.tackLoss, up: row.up, down: row.down } }, marks: marks, fleet: fleet, gun: gun, end: end, wind: Math.round(AX), laps: legs.filter(function (L) { return L.up; }).length || 1, rows: [row], boats: 1, solo: true };
  }

  /* ---- prepoznavanje sopstvenog broda iz traga snimljenog aplikacijom ---- */
  function matchOwn(D, own) {
    if (!own || !own.length) return null;
    var byT = {}; own.forEach(function (q) { byT[Math.round(q[0] / 1000)] = q; });
    var best = null;
    Object.keys(D).forEach(function (id) {
      var ds = []; D[id].forEach(function (q) { var o = byT[Math.round(q[0] / 1000)]; if (o) ds.push(Math.hypot((q[2] - o[2]) * M_PER_DEG * Math.cos(rad(q[1])), (q[1] - o[1]) * M_PER_DEG)); });
      if (ds.length >= 60) { var m = med(ds); if (m < 30 && (!best || m < best.d)) best = { id: id, d: m }; }
    });
    return best ? best.id : null;
  }

  /* ---- zbir prvenstva za jednog brod ---- */
  /* ugao prema vetru dok brod jedri ravno (bez letanja, bova i starta), preko dna, po legu u odnosu na vetar tog lega.
     upAng = ugao na orci (npr. 40°), dnAng = ugao na krmi (npr. 152°); upSog / dnSog = brzina na tim delovima */
  function steadyAngles(fleet, legs, wind) {
    var out = {}, ids = Object.keys(fleet || {}); if (!ids.length || !legs) return out;
    var o = fleet[ids[0]][0], kx = M_PER_DEG * Math.cos(o[1] * Math.PI / 180), ky = M_PER_DEG;
    function nr(d) { return ((d % 360) + 540) % 360 - 180; }
    ids.forEach(function (id) {
      var P = fleet[id], U = { a: [], s: [] }, Dn = { a: [], s: [] };
      legs.forEach(function (L) {
        var b = L.boats[id]; if (!b || !b.t0) return; var ax = L.wind !== null && L.wind !== undefined ? L.wind : wind, S = L.up ? U : Dn;
        var seg = P.filter(function (q) { return q[0] >= b.t0 + 20000 && q[0] <= b.t1 - 20000; });
        for (var i = 5; i < seg.length - 5; i++) {
          var p0 = seg[i - 5], p1 = seg[i + 5], m = seg[i], dx = (p1[2] - p0[2]) * kx, dy = (p1[1] - p0[1]) * ky, d = Math.hypot(dx, dy); if (d < 15) continue;
          var c1 = Math.atan2((m[2] - p0[2]) * kx, (m[1] - p0[1]) * ky) * 180 / Math.PI, c2 = Math.atan2((p1[2] - m[2]) * kx, (p1[1] - m[1]) * ky) * 180 / Math.PI; if (Math.abs(nr(c1 - c2)) > 10) continue;
          var cog = Math.atan2(dx, dy) * 180 / Math.PI, r = Math.abs(nr(cog - (L.up ? ax : ax + 180))); if (r <= 15 || r >= 75) continue;
          S.a.push(r); S.s.push(d / ((p1[0] - p0[0]) / 1000) / 0.514444);
        }
      });
      out[id] = { upAng: U.a.length > 8 ? +med(U.a).toFixed(1) : null, upSog: U.s.length > 8 ? +med(U.s).toFixed(2) : null, dnAng: Dn.a.length > 8 ? +(180 - med(Dn.a)).toFixed(1) : null, dnSog: Dn.s.length > 8 ? +med(Dn.s).toFixed(2) : null };
    });
    return out;
  }
  function summary(races, me) {
    var keys = ['up', 'vmgUp', 'vmgDown', 'ta', 'tackLoss', 'start'], per = {};
    races.forEach(function (r) {
      r.rows.forEach(function (x) { var p = per[x.id] || (per[x.id] = { id: x.id, name: x.name, n: 0, rk: {} }); p.n++; keys.forEach(function (k) { if (x[k] !== null && x[k] !== undefined) (p[k] = p[k] || []).push(x[k]); }); });
      ['up', 'vmgUp', 'vmgDown'].forEach(function (k) {
        r.rows.filter(function (x) { return x[k] !== null; }).sort(function (a, b) { return b[k] - a[k]; }).forEach(function (x, i) { (per[x.id].rk[k] = per[x.id].rk[k] || []).push(i + 1); });
      });
    });
    var list = Object.keys(per).map(function (id) {
      var p = per[id], o = { id: id, name: p.name, races: p.n };
      ['up', 'vmgUp', 'vmgDown', 'ta'].forEach(function (k) { o[k] = p[k] ? avg(p[k]) : null; });
      o.tackLoss = p.tackLoss ? med(p.tackLoss) : null; o.start = p.start ? med(p.start) : null;
      o.rkUp = p.rk.up ? avg(p.rk.up) : null; o.rkVmgUp = p.rk.vmgUp ? avg(p.rk.vmgUp) : null; o.rkVmgDown = p.rk.vmgDown ? avg(p.rk.vmgDown) : null; o.rk = p.rk;
      return o;
    }).sort(function (a, b) { return (b.vmgUp || 0) - (a.vmgUp || 0); });
    var tips = [], m = list.filter(function (x) { return x.id === me; })[0], N = list.length;
    // "prosečno 1.4. mesto od 7 (najbrži u 6 od 9 trka)"
    function rk(k) { var a = m.rk[k] || [], v = avg(a), b = a.filter(function (x) { return x === 1; }).length; return 'average place ' + v.toFixed(1) + ' of ' + N + (b ? ', best in ' + b + ' of ' + a.length + ' races' : ''); }
    if (m && list.length > 2) {
      var others = list.filter(function (x) { return x !== m; }), bestUp = others.slice().sort(function (a, b) { return b.vmgUp - a.vmgUp; })[0];
      var taRef = avg(others.slice().sort(function (a, b) { return b.vmgUp - a.vmgUp; }).slice(0, 2).map(function (x) { return x.ta; }).filter(function (v) { return v !== null; }));
      if (m.rkUp !== null && m.rkVmgUp !== null && m.rkUp + 1 <= m.rkVmgUp) tips.push('Upwind boat speed: ' + rk('up') + '. But upwind VMG (how fast you really get to the mark): ' + rk('vmgUp') + '.' + (m.ta !== null && taRef && m.ta - taRef >= 4 ? ' Your tacking angle is ' + Math.round(m.ta) + '° against ' + Math.round(taRef) + '° for the best VMG boats: you sail about ' + Math.round((m.ta - taRef) / 2) + '° lower on each tack. Try to point higher and watch VMG, not only speed.' : ''));
      else if (m.rkVmgUp !== null && m.rkVmgUp <= 2) tips.push('Upwind VMG is one of your strengths: ' + rk('vmgUp') + '.');
      if (m.rkVmgDown !== null) tips.push(m.rkVmgDown <= 2 ? 'Downwind VMG is a strength: ' + rk('vmgDown') + '.' : 'Downwind VMG: ' + rk('vmgDown') + ' (best: ' + others.slice().sort(function (a, b) { return b.vmgDown - a.vmgDown; })[0].name + ').');
      var tl = list.filter(function (x) { return x.tackLoss !== null; }).sort(function (a, b) { return a.tackLoss - b.tackLoss; });
      var ti = tl.indexOf(m); if (ti >= 0) tips.push(ti === 0 ? 'Your tacks lose the least in the fleet (' + m.tackLoss.toFixed(1) + ' m per tack).' : 'Tacks: ' + m.tackLoss.toFixed(1) + ' m per tack (best ' + tl[0].tackLoss.toFixed(1) + ' m, ' + tl[0].name + ').');
      var sl = list.filter(function (x) { return x.start !== null; }).sort(function (a, b) { return a.start - b.start; }), si = sl.indexOf(m);
      if (si >= 0) tips.push(si === 0 ? 'Your starts are the quickest: over the line ' + Math.round(m.start) + ' s after the gun (median).' : 'Starts: over the line ' + Math.round(m.start) + ' s after the gun (best ' + Math.round(sl[0].start) + ' s).');
    }
    return { list: list, tips: tips };
  }

  /* ---- zvanični rezultati (kopirano sa sajta / Sailwave HTML / CSV) ---- */
  function parseResults(txt) {
    var rows = [];
    if (/<table/i.test(txt) && typeof DOMParser !== 'undefined') {
      var doc = new DOMParser().parseFromString(txt, 'text/html');
      Array.prototype.forEach.call(doc.querySelectorAll('tr'), function (tr) { rows.push(Array.prototype.map.call(tr.querySelectorAll('th,td'), function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); })); });
    } else {
      var hdr = (txt.split(/\r?\n/).filter(function (l) { return /\bR1\b/i.test(l); })[0] || ''), sep = hdr.indexOf('\t') >= 0 ? '\t' : hdr.indexOf(';') >= 0 ? ';' : hdr.indexOf(',') >= 0 ? ',' : null;
      txt.split(/\r?\n/).forEach(function (l) {
        if (!l.trim()) return;
        var c = sep && l.indexOf(sep) >= 0 ? l.split(sep) : l.split(/\s{2,}/);
        rows.push(c.map(function (x) { return x.replace(/"/g, '').trim(); }));
      });
    }
    var hi = -1, H = null;
    rows.some(function (r, i) { var low = r.map(function (x) { return x.toLowerCase(); }); if (low.some(function (x) { return /^r\d+$/.test(x); }) && low.some(function (x) { return /sail|helm|boat|skipper|crew/.test(x); })) { hi = i; H = low; return true; } return false; });
    if (hi < 0) return parseResultsLoose(txt);
    function col(re) { for (var k = 0; k < H.length; k++) if (re.test(H[k])) return k; return -1; }
    var cSail = col(/sail\s*no|^sail|^no\.?$|^nr/), cHelm = col(/helm|skipper|name/), cCrew = col(/crew/), cBoat = col(/^boat|yacht/), cNat = col(/^nat|country|nation|^ctry/), RC = [];
    H.forEach(function (h, k) { var m = /^r(\d+)$/.exec(h); if (m) RC.push([+m[1], k]); });
    var boats = [];
    rows.slice(hi + 1).forEach(function (r) {
      if (r.length < RC.length + 2) return;
      var places = {};
      RC.forEach(function (rc) {
        var v = (r[rc[1]] || '').replace(/[()]/g, ' ').trim(), num = parseFloat(v);
        places[rc[0]] = !isNaN(num) && !/DNF|DNS|DNC|RET|DSQ|OCS|BFD|UFD|DNE|RAF|NSC/i.test(v) ? num : null;
      });
      var sail = cSail >= 0 ? r[cSail] : '', helm = cHelm >= 0 ? r[cHelm] : '';
      if (!sail && !helm) return;
      boats.push({ sail: sail, helm: helm, crew: cCrew >= 0 ? r[cCrew] : '', boat: cBoat >= 0 ? r[cBoat] : '', nat: cNat >= 0 ? r[cNat] : '', places: places });
    });
    return boats.length ? { boats: boats, races: RC.map(function (x) { return x[0]; }) } : null;
  }
  // rezerva: tekst kopiran sa telefona (svaka ćelija u svom redu, prazne ćelije nestanu)
  function parseResultsLoose(txt) {
    if (/<table/i.test(txt) && typeof DOMParser !== 'undefined') txt = new DOMParser().parseFromString(txt, 'text/html').body.innerText || '';
    var T = [];
    txt.split(/\r?\n/).forEach(function (l) { l.split('\t').forEach(function (x) { x = x.trim(); if (x) T.push(x); }); });
    // spoji "(8.0" + "DNF)" i "8.0" + "RET"
    var U = [];
    T.forEach(function (x) {
      var last = U[U.length - 1];
      if (last && /^\(\d/.test(last) && !/\)$/.test(last)) { U[U.length - 1] = last + ' ' + x; return; }
      if (last && /^\(?\d+(\.\d+)?$/.test(last) && /^(DNF|DNS|DNC|RET|DSQ|OCS|BFD|UFD|DNE|RAF|NSC)\)?$/i.test(x)) { U[U.length - 1] = last + ' ' + x; return; }
      U.push(x);
    });
    var rIdx = []; U.forEach(function (x, i) { if (/^R\d+$/i.test(x)) rIdx.push(i); });
    if (!rIdx.length) return null;
    var N = rIdx.length, start = rIdx[rIdx.length - 1] + 1;
    while (start < U.length && !/^\d+$/.test(U[start])) start++; // preskoči Total / Nett
    var hasCrew = U.slice(0, rIdx[0]).some(function (x) { return /crew/i.test(x); });
    var isScore = function (x) { return /^\(?\d+(\.\d+)?( ?[A-Z]{3})?\)?$/i.test(x); };
    var boats = [], i = start, rank = 1;
    while (i < U.length) {
      if (U[i] !== String(rank)) { i++; continue; }
      // skupljaj do niza od N+2 rezultata (trke + Total + Nett) ili N
      var j = i + 1, pre = [];
      while (j < U.length && !(isScore(U[j]) && U.slice(j, j + N).every(isScore))) { pre.push(U[j]); j++; }
      if (j >= U.length) break;
      var sc = U.slice(j, j + N), places = {};
      sc.forEach(function (v, k) { var num = parseFloat(v.replace(/[()]/g, '')); places[k + 1] = !isNaN(num) && !/DNF|DNS|DNC|RET|DSQ|OCS|BFD|UFD|DNE|RAF|NSC/i.test(v) ? num : null; });
      var ni = -1; pre.forEach(function (x, k) { if (ni < 0 && /^[A-Z]{3}$/.test(x) && k + 1 < pre.length && /\d/.test(pre[k + 1])) ni = k; });
      var sail = ni >= 0 ? pre[ni] + ' ' + pre[ni + 1] : (pre.filter(function (x) { return /^\d{2,6}$/.test(x); })[0] || '');
      var helm = hasCrew ? pre[pre.length - 2] : pre[pre.length - 1], crew = hasCrew ? pre[pre.length - 1] : '';
      if (sail || helm) boats.push({ sail: sail, helm: helm || '', crew: crew || '', boat: '', places: places });
      rank++; i = j + N;
    }
    return boats.length >= 2 ? { boats: boats, races: Object.keys(boats[0].places).map(Number) } : null;
  }
  // uređaj -> brod iz rezultata: redosled na cilju u svakoj trci glasa, pobeđuje najčešće povezivanje
  function mapByResults(races, res) {
    var votes = {};
    races.forEach(function (r, i) {
      var n = i + 1, fin = r.rows.filter(function (x) { return x.finished; }).sort(function (a, b) { return a.elapsed - b.elapsed; });
      var off = res.boats.filter(function (b) { return b.places[n] !== null && b.places[n] !== undefined; }).sort(function (a, b) { return a.places[n] - b.places[n]; });
      fin.forEach(function (x, k) { var b = off[k]; if (!b) return; var v = votes[x.id] || (votes[x.id] = {}); v[b.sail] = (v[b.sail] || 0) + 1; });
    });
    var pairs = []; Object.keys(votes).forEach(function (d) { Object.keys(votes[d]).forEach(function (s) { pairs.push([votes[d][s], d, s]); }); });
    pairs.sort(function (a, b) { return b[0] - a[0]; });
    var map = {}, used = {};
    pairs.forEach(function (p) { if (map[p[1]] || used[p[2]]) return; var tot = 0; Object.keys(votes[p[1]]).forEach(function (s) { tot += votes[p[1]][s]; }); map[p[1]] = { sail: p[2], conf: p[0] / tot }; used[p[2]] = 1; });
    var out = {};
    Object.keys(map).forEach(function (d) { var b = res.boats.filter(function (x) { return x.sail === map[d].sail; })[0]; out[d] = { name: b.helm + (b.crew ? ' / ' + b.crew : ''), helm: b.helm, sail: b.sail, nat: b.nat || '', boat: b.boat, conf: map[d].conf, places: b.places }; });
    return out;
  }

  var api = { steadyAngles: steadyAngles, parseFleetCsv: parseFleetCsv, parseInfo: parseInfo, parseResults: parseResults, mapByResults: mapByResults, analyzeRace: analyzeRace, analyzeSolo: analyzeSolo, matchOwn: matchOwn, summary: summary };
  if (typeof window !== 'undefined') window.Regatta = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
