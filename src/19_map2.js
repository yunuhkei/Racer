'use strict';
/* ===== (map rebuild) THE NEW COUNTY, behind a switch: ?map=2 or localStorage racer.map2 = '1' (pause > CONTROLS > NEW MAP).
   The plan (mapplan/county5.py) exports assets/map2: a 256x256 grid (heights, distance to the shore, ground type), the roads it routed over the land,
   the towns, the jumps and the map picture. With the switch off nothing here runs and the old county loads as before. */
const MAP2 = (() => {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('map')) return q.get('map') == '2';
    return localStorage.getItem('racer.map2') == '1';
  } catch (e) {
    return false;
  }
})();
const MAP2D = {
  /*MAP2D*/
};
const M2 = {G: 0, H: null, SD: null, CL: null, J: null, img: null, roadsBy: {}};
function m2Init() {
  if (M2.H || !MAP2D.grid) return !!M2.H;
  const b = atob(MAP2D.grid),
    G = (M2.G = MAP2D.json.gs),
    n = G * G;
  M2.H = new Float32Array(n);
  M2.SD = new Float32Array(n);
  M2.CL = new Uint8Array(n);
  for (let k = 0; k < n; k++) M2.H[k] = (((b.charCodeAt(2 * k) << 8) | b.charCodeAt(2 * k + 1)) / 65535) * 720 - 60;
  for (let k = 0; k < n; k++) {
    const v = b.charCodeAt(2 * n + k);
    M2.SD[k] = (v > 127 ? v - 256 : v) * 10;
  }
  for (let k = 0; k < n; k++) M2.CL[k] = b.charCodeAt(3 * n + k);
  M2.J = MAP2D.json;
  m2Water();
  return true;
}
/* INLAND WATER. The sea is the one water plane at 0 m; the rivers and Crystal Lake lie higher, so each has its own level: the lake sits 1 m under the lowest
   point of its shore, a river runs downhill from its source (never climbing, 1.5 m under its valley floor) and meets the lake or the sea at their level.
   baseH cuts the channel and the lake bed under those levels; the renderer lays a water surface on them (R.rivB). The desert wash is a dry sandy channel. */
function m2BicRaw(x, z) {
  return m2Bic(M2.H, x, z);
}
function m2Water() {
  const J = M2.J;
  M2.riv = [];
  M2.rcell = new Map();
  M2.lake = null;
  if (J.lake) {
    const P = J.lake;
    let lv = 1e9,
      x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9,
      cx = 0,
      cz = 0;
    for (const q of P) {
      lv = Math.min(lv, m2BicRaw(q[0], q[1]));
      x0 = Math.min(x0, q[0]);
      x1 = Math.max(x1, q[0]);
      z0 = Math.min(z0, q[1]);
      z1 = Math.max(z1, q[1]);
      cx += q[0] / P.length;
      cz += q[1] / P.length;
    }
    M2.lake = {P, lv: lv - 1, x0, x1, z0, z1, cx, cz};
  }
  for (const rv of J.rivers || []) {
    const P = rv.p,
      n = P.length,
      S = new Float32Array(n),
      HW = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const g = m2BicRaw(P[i][0], P[i][1]) - (rv.dry ? 0.6 : 1.5);
      S[i] = i ? Math.min(S[i - 1], g) : g;
      HW[i] = lerp(rv.w0, rv.w1, i / (n - 1)) * 0.5;
    }
    const L = M2.lake;
    if (L && !rv.dry) {
      /* a river that starts or ends at the lake holds the lake's level there */
      const inL = q => Math.hypot(q[0] - L.cx, q[1] - L.cz) < Math.max(L.x1 - L.x0, L.z1 - L.z0) * 0.6;
      if (inL(P[0])) {
        S[0] = L.lv;
        for (let i = 1; i < n; i++) S[i] = Math.min(S[i - 1], Math.max(S[i], -1e9));
      }
      if (inL(P[n - 1])) for (let i = 0; i < n; i++) S[i] = Math.max(S[i], L.lv);
    }
    for (let i = 0; i < n; i++) S[i] = Math.max(S[i], 0);
    const r = {P, S, HW, dry: rv.dry, k: M2.riv.length};
    M2.riv.push(r);
    for (let i = 0; i < n - 1; i++) {
      const m = Math.max(HW[i], HW[i + 1]) + 45,
        a0 = Math.floor((Math.min(P[i][0], P[i + 1][0]) - m) / 100),
        a1 = Math.floor((Math.max(P[i][0], P[i + 1][0]) + m) / 100),
        b0 = Math.floor((Math.min(P[i][1], P[i + 1][1]) - m) / 100),
        b1 = Math.floor((Math.max(P[i][1], P[i + 1][1]) + m) / 100);
      for (let a = a0; a <= a1; a++)
        for (let b = b0; b <= b1; b++) {
          const key = a * 1000 + b;
          (M2.rcell.get(key) || M2.rcell.set(key, []).get(key)).push(r.k, i);
        }
    }
  }
}
/* the river nearest (x,z): {d: from its centre line, hw: half its width, s: its water level, dry} or null */
function m2River(x, z) {
  const L = M2.rcell && M2.rcell.get(Math.floor(x / 100) * 1000 + Math.floor(z / 100));
  if (!L) return null;
  let best = null;
  for (let q = 0; q < L.length; q += 2) {
    const r = M2.riv[L[q]],
      i = L[q + 1],
      a = r.P[i],
      b = r.P[i + 1],
      ex = b[0] - a[0],
      ez = b[1] - a[1],
      l2 = ex * ex + ez * ez || 1;
    let t = ((x - a[0]) * ex + (z - a[1]) * ez) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t),
      hw = r.HW[i] + (r.HW[i + 1] - r.HW[i]) * t;
    if (!best || d - hw < best.d - best.hw) best = {d, hw, s: r.S[i] + (r.S[i + 1] - r.S[i]) * t, dry: r.dry};
  }
  return best;
}
/* Crystal Lake: how far inside its shore (x,z) is (negative outside), or null when nowhere near */
function m2LakeIn(x, z) {
  const L = M2.lake;
  if (!L || x < L.x0 - 60 || x > L.x1 + 60 || z < L.z0 - 60 || z > L.z1 + 60) return null;
  const P = L.P,
    n = P.length;
  let ins = false,
    dm = 1e9;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = P[j],
      b = P[i];
    if (a[1] > z != b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) ins = !ins;
    const ex = b[0] - a[0],
      ez = b[1] - a[1],
      l2 = ex * ex + ez * ez || 1;
    let t = ((x - a[0]) * ex + (z - a[1]) * ez) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    dm = Math.min(dm, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t));
  }
  return ins ? dm : -dm;
}
/* is there water (sea, lake or a running river) at (x,z)? for the bridges */
function m2Wet(x, z) {
  if (baseH(x, z) < 1.2) return true;
  const r = m2River(x, z);
  if (r && !r.dry && r.d < r.hw + 4) return true;
  const e = m2LakeIn(x, z);
  return e != null && e > -4;
}
/* after the roads are carved: their banks (up to 90 m of blend) may have filled a river beside them; the channel is cut again wherever no asphalt is over it */
function m2Recut() {
  const cell = 60,
    RH = new Map();
  for (const r of ROADS)
    for (let i = 0; i < r.n; i += 2) {
      const k = Math.floor(r.X[i] / cell) * 4096 + Math.floor(r.Z[i] / cell);
      (RH.get(k) || RH.set(k, []).get(k)).push(r.X[i], r.Z[i], r.hw * (r.wk ? r.wk[i] : 1) + 6);
    }
  const clear = (x, z) => {
    let m = 1e9;
    const a0 = Math.floor(x / cell),
      b0 = Math.floor(z / cell);
    for (let a = a0 - 1; a <= a0 + 1; a++)
      for (let b = b0 - 1; b <= b0 + 1; b++) {
        const L = RH.get(a * 4096 + b);
        if (L) for (let q = 0; q < L.length; q += 3) m = Math.min(m, Math.hypot(x - L[q], z - L[q + 1]) - L[q + 2]);
      }
    return m;
  };
  const N = W.N,
    T = W.T,
    half = W.half,
    hm = W.hm;
  for (const rv of M2.riv) {
    if (rv.dry) continue;
    let x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (const p of rv.P) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      z0 = Math.min(z0, p[1]);
      z1 = Math.max(z1, p[1]);
    }
    const m = 80,
      i0 = Math.max(1, Math.floor((x0 - m + half) / T)),
      i1 = Math.min(N - 2, Math.ceil((x1 + m + half) / T)),
      j0 = Math.max(1, Math.floor((z0 - m + half) / T)),
      j1 = Math.min(N - 2, Math.ceil((z1 + m + half) / T));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = -half + i * T,
          z = -half + j * T,
          r = m2River(x, z);
        if (!r || r.dry || r.d > r.hw + 30) continue;
        const c = clear(x, z);
        if (c < 0) continue;
        const want = r.d < r.hw ? r.s - 2.6 * (1 - (r.d / r.hw) ** 2) - 0.3 : r.s + 0.5,
          k = j * N + i,
          e = r.d < r.hw ? 1 : (1 - sstep(r.hw, r.hw + 30, r.d)) * sstep(0, 12, c);
        if (hm[k] > want) hm[k] = lerp(hm[k], want, e);
      }
  }
}
/* the water surfaces for the renderer: a strip along each river at its level and the lake as a fan from its middle (x,y,z triangles) */
function m2WaterMesh() {
  const v = [];
  for (const r of M2.riv || []) {
    if (r.dry) continue;
    const P = r.P,
      n = P.length;
    let pl = null;
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0],
        tz = b[1] - a[1];
      const l = Math.hypot(tx, tz) || 1,
        w = r.HW[i] + 3,
        y = r.S[i] + 0.05;
      tx /= l;
      tz /= l;
      const L = [P[i][0] - tz * w, y, P[i][1] + tx * w],
        R_ = [P[i][0] + tz * w, y, P[i][1] - tx * w];
      if (pl) v.push(...pl[0], ...pl[1], ...R_, ...pl[0], ...R_, ...L);
      pl = [L, R_];
    }
  }
  const K = M2.lake;
  if (K) {
    const P = K.P,
      n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[i],
        b = P[(i + 1) % n],
        ax = K.cx + (a[0] - K.cx) * 1.06,
        az = K.cz + (a[1] - K.cz) * 1.06,
        bx = K.cx + (b[0] - K.cx) * 1.06,
        bz = K.cz + (b[1] - K.cz) * 1.06;
      v.push(K.cx, K.lv, K.cz, ax, K.lv, az, bx, K.lv, bz);
    }
  }
  return new Float32Array(v);
}
/* the NEW MAP switch (pause, CONTROLS): saves, remembers the choice and loads the game again on the other county. On the new county the story waits (its
   places are on the old one): it is a test drive in free roam until the garages, events and story are moved over; nothing saved there holds a position */
function m2Switch(on) {
  try {
    if (typeof slotSaveNow == 'function') slotSaveNow();
    localStorage.setItem('racer.map2', on ? '1' : '0');
  } catch (e) {}
  const q = new URLSearchParams(location.search);
  q.delete('map');
  const s = q.toString();
  location.href = location.pathname + (s ? '?' + s : '');
}
/* bicubic (Catmull-Rom) sample of a G x G grid laid over the county (cell centres) */
function m2Bic(A, x, z) {
  const G = M2.G,
    c = W.size / G,
    gx = (x + W.half) / c - 0.5,
    gz = (z + W.half) / c - 0.5,
    i0 = Math.floor(gx),
    j0 = Math.floor(gz),
    fx = gx - i0,
    fz = gz - j0;
  const cr = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  const at = (i, j) => A[(j < 0 ? 0 : j >= G ? G - 1 : j) * G + (i < 0 ? 0 : i >= G ? G - 1 : i)];
  const row = j => cr(at(i0 - 1, j), at(i0, j), at(i0 + 1, j), at(i0 + 2, j), fx);
  return cr(row(j0 - 1), row(j0), row(j0 + 1), row(j0 + 2), fz);
}
function m2Lin(A, x, z) {
  const G = M2.G,
    c = W.size / G,
    gx = clamp((x + W.half) / c - 0.5, 0, G - 1.001),
    gz = clamp((z + W.half) / c - 0.5, 0, G - 1.001),
    i = gx | 0,
    j = gz | 0,
    fx = gx - i,
    fz = gz - j,
    k = j * G + i;
  return (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fz) + (A[k + G] * (1 - fx) + A[k + G + 1] * fx) * fz;
}
function m2Coast(x, z) {
  return m2Lin(M2.SD, x, z) + (fbm(x * 0.0035, z * 0.0035, 29, 3) - 0.5) * 60;
}
/* ground type at a point: 0 sea/lake, 1 grass, 2 forest, 3 farm, 4 desert, 5 rock, 6 snow, 7 beach, 8 salt flat, 9 town (edges wobble with noise) */
function m2Cls(x, z) {
  const G = M2.G,
    c = W.size / G,
    jx = (fbm(x * 0.006, z * 0.006, 71, 2) - 0.5) * 70,
    jz = (fbm(x * 0.006 + 9, z * 0.006, 72, 2) - 0.5) * 70,
    gx = clamp((x + jx + W.half) / c - 0.5, 0, G - 1.001),
    gz = clamp((z + jz + W.half) / c - 0.5, 0, G - 1.001),
    i = gx | 0,
    j = gz | 0,
    fx = gx - i,
    fz = gz - j,
    k = j * G + i;
  /* each of the four cells round the point weighs in (bilinear), the heaviest type wins: the borders run smooth and curved, not along the grid */
  const a = M2.CL[k],
    b = M2.CL[k + 1],
    e = M2.CL[k + G],
    f = M2.CL[k + G + 1];
  if (a == b && a == e && a == f) return a;
  const w = [(1 - fx) * (1 - fz), fx * (1 - fz), (1 - fx) * fz, fx * fz],
    t = [a, b, e, f],
    nz = (fbm(x * 0.025, z * 0.025, 74, 2) - 0.5) * 0.5;
  let best = a,
    bw = -1;
  for (let q = 0; q < 4; q++) {
    let s = 0;
    for (let u = 0; u < 4; u++) if (t[u] == t[q]) s += w[u];
    s += t[q] == a ? nz : 0;
    if (s > bw) {
      bw = s;
      best = t[q];
    }
  }
  return best;
}
function m2BaseH(x, z) {
  let h = m2Bic(M2.H, x, z);
  if (h > 2) h += (fbm(x * 0.004, z * 0.004, 7, 3) - 0.5) * 7 * sstep(2, 30, h);
  /* river channels and their banks */
  const r = m2River(x, z);
  if (r && r.d < r.hw + 40) {
    if (r.d < r.hw) h = Math.min(h, r.s - (r.dry ? 1.2 : 2.6) * (1 - (r.d / r.hw) ** 2) - (r.dry ? 0 : 0.3));
    else h = Math.min(h, lerp(r.s + (r.dry ? 0.2 : 0.5), h, sstep(r.hw, r.hw + 40, r.d)));
  }
  /* the lake bed and its beach */
  const e = m2LakeIn(x, z);
  if (e != null) {
    const lv = M2.lake.lv;
    if (e > 0) h = Math.min(h, lv - Math.min(9, 0.6 + e * 0.07));
    else h = Math.min(h, lerp(lv + 0.4, h, sstep(0, 60, -e)));
  }
  /* the shore: a sandy slope where it is gentle, a short steep drop where the noise says cliffs, then the sea bed */
  const dc = m2Coast(x, z);
  if (dc < 340 && dc > -700) {
    const cl = sstep(0.52, 0.66, fbm(x * 0.0016 + 11, z * 0.0016, 23, 3)),
      bw = lerp(190, 60, cl),
      lo = Math.min(h, 1.6);
    if (dc >= 0) h = lerp(lo, h, sstep(0, bw, dc));
    else h = Math.min(h, lerp(-30, lo, sstep(-600, 0, dc) ** 2));
  }
  return h;
}
/* the roads: highways, main roads, country roads, passes and dirt shortcuts, as the plan routed them over the land */
const M2CL = {
  H: {hw: 13, style: 1, grade: 0.06, smooth: 170, minY: 3.2},
  A: {hw: 8.5, style: 0, grade: 0.085, smooth: 110, minY: 3.2},
  B: {hw: 6.4, style: 0, grade: 0.1, smooth: 90, minY: 3.2},
  P: {hw: 6, style: 0, grade: 0.13, smooth: 60, minY: 3.2},
  D: {hw: 5.2, style: 0, grade: 0.14, smooth: 60, minY: 3.2}
};
function m2Bridges(pts, closed) {
  /* stretches over water become bridges: sample the land every ~10 m along the straight pieces */
  const out = [],
    S = [],
    wet = [];
  const P = closed ? pts.concat([pts[0]]) : pts;
  let s = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i],
      b = P[i + 1],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      k = Math.max(1, Math.ceil(L / 10));
    for (let q = 0; q < k; q++) {
      const t = q / k,
        x = a[0] + (b[0] - a[0]) * t,
        z = a[1] + (b[1] - a[1]) * t;
      S.push([x, z, s + L * t]);
      wet.push(m2Wet(x, z));
    }
    s += L;
  }
  for (let i = 0; i < S.length; ) {
    if (!wet[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < S.length && wet[j]) j++;
    const a = S[i],
      b = S[j - 1],
      m = S[(i + j - 1) >> 1],
      len = b[2] - a[2];
    i = j;
    if (len > 500 && !closed) continue; /* a road running along the water stays on its bank (only the Bay Bridge is that long) */
    const endGap = closed ? 1e9 : Math.min(a[2], S[S.length - 1][2] - b[2]);
    if (endGap < 150) {
      /* water close to the road's end (a road joining at a river): a low flat bridge with short ramps, so the end itself stays on the ground */
      /* (the ramp ends before the road's end, so the end itself stays on the ground; the closer the end, the lower the deck: right at a junction it is a flat
         deck a metre or so over the bank, the water running under it) */
      const ramp = clamp(endGap - 12, 8, 40);
      if (endGap > 18) out.push({x: m[0], z: m[1], len: len + 16, h: Math.min(3.2, 0.9 + ramp * 0.06), ramp});
      continue;
    }
    out.push({x: m[0], z: m[1], len: len + 60, h: len > 400 ? 16 : 9, ramp: len > 400 ? 220 : 120});
  }
  return out;
}
/* tidy a plan line for driving: resample to 12 m, cut out spikes (the line doubling back on itself where it was snapped onto another road) and open up any bend
   tighter than the class allows (a hairpin on a pass keeps about 22 m, a main road 120 m), keeping the two ends where they are */
function m2Clean(pts, closed, rmin) {
  const P = [];
  const src = closed ? pts.concat([pts[0]]) : pts;
  for (let i = 0; i < src.length - 1; i++) {
    const a = src[i],
      b = src[i + 1],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      k = Math.max(1, Math.round(L / 12));
    for (let q = 0; q < k; q++) P.push([a[0] + ((b[0] - a[0]) * q) / k, a[1] + ((b[1] - a[1]) * q) / k]);
  }
  if (!closed) P.push(src[src.length - 1].slice());
  const turn = i => {
    const n = P.length,
      a = P[(i - 1 + n) % n],
      b = P[i],
      c = P[(i + 1) % n];
    const t1 = Math.atan2(b[0] - a[0], b[1] - a[1]),
      t2 = Math.atan2(c[0] - b[0], c[1] - b[1]);
    let d = t2 - t1;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return [Math.abs(d), (Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 2];
  };
  for (let it = 0; it < 400; it++) {
    let ch = 0;
    const i0 = closed ? 0 : 1,
      end = () => (closed ? P.length : P.length - 1);
    for (let i = i0; i < end() && P.length > 4; i++) {
      const [t] = turn(i);
      if (t > 2.2) {
        P.splice(i, 1);
        ch++;
        i--;
        if (!closed && i < 1) i = 1;
      }
    }
    const fix = [];
    for (let i = i0; i < end(); i++) {
      const [t, ds] = turn(i);
      if (t > 1e-3 && ds / t < rmin) fix.push(i);
    }
    if (!fix.length && !ch) break;
    const n = P.length,
      Q = P.map(q => q.slice());
    for (const i of fix)
      for (let d = -1; d <= 1; d++) {
        const j = closed ? (i + d + n) % n : i + d;
        if (!closed && (j < 1 || j > n - 2)) continue;
        const a = P[(j - 1 + n) % n],
          c = P[(j + 1) % n];
        Q[j][0] = 0.5 * P[j][0] + 0.25 * (a[0] + c[0]);
        Q[j][1] = 0.5 * P[j][1] + 0.25 * (a[1] + c[1]);
      }
    for (let i = 0; i < n; i++) P[i] = Q[i];
  }
  /* back to about the plan's spacing (buildRoad smooths between its points: 12 m points would keep every little kink of the plan line) */
  const out = P.filter((q, i) => i % 3 == 0);
  if (!closed && out[out.length - 1] !== P[P.length - 1]) out.push(P[P.length - 1]);
  return out;
}
/* a road's height profile may not climb faster than its class allows: where a branch was pulled onto its parent's height at a junction the
   step is spread back along the branch (the junction end itself stays on the parent) */
function m2Grade(r, g) {
  const n = r.n,
    pin = new Uint8Array(n);
  for (const J of JUNC) {
    if (J.r !== r) continue;
    for (let q = 0; q < n; q++) {
      const i = J.e ? n - 1 - q : q,
        sd = J.e ? r.len - r.S[i] : r.S[i];
      if (sd > J.par.hw + 4) break;
      pin[i] = 1;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n; i++) {
      if (pin[i]) continue;
      const lim = g * (r.S[i] - r.S[i - 1]);
      r.Y[i] = clamp(r.Y[i], r.Y[i - 1] - lim, r.Y[i - 1] + lim);
    }
    for (let i = n - 2; i >= 0; i--) {
      if (pin[i]) continue;
      const lim = g * (r.S[i + 1] - r.S[i]);
      r.Y[i] = clamp(r.Y[i], r.Y[i + 1] - lim, r.Y[i + 1] + lim);
    }
  }
}
const M2RMIN = {H: 320, A: 120, B: 60, P: 22, D: 26};
/* a road running along a river keeps to the bank: points closer than the river's half width + the road's + 14 m are pushed out sideways (crossings, where the
   road meets the river at more than ~50 degrees, are left alone: a bridge takes them over) */
function m2OffRiver(pts, hw) {
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i],
        L = M2.rcell.get(Math.floor(p[0] / 100) * 1000 + Math.floor(p[1] / 100));
      if (!L) continue;
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0],
        tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      for (let q = 0; q < L.length; q += 2) {
        const r = M2.riv[L[q]];
        if (r.dry) continue;
        const k = L[q + 1],
          A = r.P[k],
          B = r.P[k + 1],
          ex = B[0] - A[0],
          ez = B[1] - A[1],
          l2 = ex * ex + ez * ez || 1;
        let t = ((p[0] - A[0]) * ex + (p[1] - A[1]) * ez) / l2;
        if (t < 0 || t > 1) continue;
        const cx = A[0] + ex * t,
          cz = A[1] + ez * t,
          need = r.HW[k] + hw + 24;
        let dx = p[0] - cx,
          dz = p[1] - cz;
        const d = Math.hypot(dx, dz);
        if (d >= need) continue;
        const el = Math.sqrt(l2);
        if (Math.abs((tx * ex + tz * ez) / el) < 0.64) continue;
        if (d < 1e-3) {
          dx = -ez / el;
          dz = ex / el;
        } else {
          dx /= d;
          dz /= d;
        }
        p[0] = cx + dx * need;
        p[1] = cz + dz * need;
      }
    }
  return pts;
}
function m2Near(x, z, self) {
  let best = null,
    bd = 40;
  for (const r of ROADS) {
    if (r === self) continue;
    const i = roadNear(r, x, z),
      d = Math.hypot(r.X[i] - x, r.Z[i] - z);
    if (d < bd) {
      bd = d;
      best = r.id;
    }
  }
  return best;
}
/* the old county's district boxes are emptied (every town, city and park builder, the traffic zones and the region names ask them; an empty box holds nothing) */
function m2Neutralize() {
  const boxes = [CITY, MARKET, PARK, VALLEY, BEACH, RESORT, MESA].concat(DISTRICT_BOXES);
  for (const b of boxes) {
    b.x0 = b.z0 = 1e7;
    b.x1 = b.z1 = -1e7;
  }
  for (const l of LAKES) {
    l[0] = l[1] = 1e7;
    l[2] = 0;
  }
}
/* where you are, for the name on the HUD: the town you are in, else the kind of country */
const M2REG = ['Coast', 'Silver Hills', 'Pine Woods', 'Millbrook Valley', 'Sundown Desert', 'High Country', 'Frost Peaks', 'Coast', 'Salt Flat', 'Silver Hills'];
function m2Region(x, z) {
  if (!M2.J) return '';
  for (const t of M2.J.towns) if (Math.hypot(x - t.c[0], z - t.c[1]) < t.r * 0.8) return t.n.replace(/\b\w+/g, w => w[0] + w.slice(1).toLowerCase());
  return M2REG[m2Cls(x, z)] || '';
}
/* a piece of a polyline between two distances along it (closed: may wrap past the start) */
function m2Cut(P, closed, s0, s1) {
  const Q = closed ? P.concat(P, [P[0]]) : P,
    S = [0];
  for (let i = 1; i < Q.length; i++) S.push(S[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
  const at = s => {
    let i = 1;
    while (i < Q.length - 1 && S[i] < s) i++;
    const t = clamp((s - S[i - 1]) / (S[i] - S[i - 1] || 1), 0, 1);
    return [lerp(Q[i - 1][0], Q[i][0], t), lerp(Q[i - 1][1], Q[i][1], t)];
  };
  const out = [at(s0)];
  for (let i = 0; i < Q.length; i++) if (S[i] > s0 + 1 && S[i] < s1 - 1) out.push(Q[i].slice());
  out.push(at(s1));
  return out;
}
/* the nearest point of a built road's centre line to (x,z), within lim: {r, x, z, k, d} */
function m2OnRoad(x, z, lim, excl) {
  let best = null;
  for (const r of ROADS) {
    if (r === excl) continue;
    const c = r.closed ? r.n : r.n - 1;
    for (let k = 0; k < c; k++) {
      const j = (k + 1) % r.n,
        ax = r.X[k],
        az = r.Z[k],
        ex = r.X[j] - ax,
        ez = r.Z[j] - az;
      if (Math.abs(ax - x) > lim + 20 || Math.abs(az - z) > lim + 20) continue;
      const l2 = ex * ex + ez * ez || 1;
      let t = ((x - ax) * ex + (z - az) * ez) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = ax + ex * t,
        pz = az + ez * t,
        d = Math.hypot(x - px, z - pz);
      if (d < lim && (!best || d < best.d)) best = {r, x: px, z: pz, k: t > 0.5 ? j : k, d};
    }
  }
  return best;
}
/* JOINING. A road end near a road already built is put ON that road's centre line, and (unless it meets it at a shallow angle) its last 30 m run square onto it,
   like the old county's junctions (tJoin): so every end findJunctions looks for is there, flush, and the road reads as joined, not stopping short beside it */
function m2Join(pts, atEnd, lim, excl) {
  const P = atEnd ? pts.slice().reverse() : pts.slice();
  let q = m2OnRoad(P[0][0], P[0][1], lim || 70, excl);
  if (!q) return null;
  const high = (r, k) => (r.br && r.br[k]) || r.Y[k] - baseH(r.X[k], r.Z[k]) > 2;
  if (m2Wet(q.x, q.z) || high(q.r, q.k)) {
    /* not in the middle of a bridge: slide along the road to the nearest dry spot (a junction cannot hang off a bridge deck) */
    const r = q.r;
    let bk = -1,
      bd = 1e9;
    for (let s = -150; s <= 150; s++) {
      let k = q.k + s;
      if (r.closed) k = (k + r.n) % r.n;
      else if (k < 2 || k > r.n - 3) continue;
      if (m2Wet(r.X[k], r.Z[k]) || high(r, k)) continue;
      let ok = true;
      for (const o of [-10, -5, 5, 10]) {
        const kk = r.closed ? (k + o + r.n) % r.n : clamp(k + o, 0, r.n - 1);
        if (m2Wet(r.X[kk], r.Z[kk]) || high(r, kk)) ok = false;
      }
      if (!ok) continue;
      const d = Math.hypot(r.X[k] - P[0][0], r.Z[k] - P[0][1]);
      if (d < bd) {
        bd = d;
        bk = k;
      }
    }
    if (bk < 0) return null;
    q = {r, x: r.X[bk], z: r.Z[bk], k: bk, d: bd};
    /* the branch's own wet end is dropped back to dry land first */
    while (P.length > 2 && m2Wet(P[1][0], P[1][1])) P.splice(1, 1);
  }
  const r = q.r,
    [tx, tz] = _tan(r, q.k),
    hwP = r.hw * (r.wk ? r.wk[q.k] : 1);
  P[0] = [q.x, q.z];
  let k = 1;
  while (k < P.length - 2 && Math.hypot(P[k][0] - q.x, P[k][1] - q.z) < hwP + 30) k++;
  const dx = P[k][0] - q.x,
    dz = P[k][1] - q.z,
    dl = Math.hypot(dx, dz) || 1,
    cosA = Math.abs((dx * tx + dz * tz) / dl);
  if (cosA < 0.77) {
    const side = dx * -tz + dz * tx >= 0 ? 1 : -1,
      L = hwP + 30;
    P.splice(1, k - 1, [q.x - tz * side * L, q.z + tx * side * L]);
  } else P.splice(1, k - 1);
  const out = atEnd ? P.reverse() : P;
  pts.length = 0;
  for (const p of out) pts.push(p);
  return r.id;
}
function m2DefineRoads() {
  m2Init();
  m2Neutralize();
  ROADS.length = 0;
  GRIDS.length = 0;
  cityEnds.length = 0;
  SAFEHOUSES.length = 0;
  FARMS.length = 0;
  FIELDS.length = 0;
  ZONES.length = 0;
  if (typeof MAPLBL != 'undefined') MAPLBL.length = 0;
  const J = M2.J,
    order = ['H', 'A', 'B', 'P', 'D'];
  /* (1) the plan lines, tidied, in the order they are built */
  const lines = [];
  for (const cl of order)
    for (const rd of J.roads)
      if (rd.c == cl) lines.push({rd, cl, closed: !!rd.cl, pts: m2Clean(m2OffRiver(rd.p.map(q => [q[0], q[1]]), M2CL[cl].hw), !!rd.cl, M2RMIN[cl])});
  /* (2) CROSSINGS ARE CROSSROADS: where a road crosses one built before it, it is cut there, and both pieces join the earlier road (two ends on one spot of a
     through road make a crossroads). Before, every crossing became an overpass, a bridge that went over a road it never met */
  const pieces = [];
  lines.forEach((Lr, li) => {
    const P = Lr.pts,
      n = P.length,
      segN = Lr.closed ? n : n - 1,
      S = [0];
    for (let i = 1; i <= segN; i++) S.push(S[i - 1] + Math.hypot(P[i % n][0] - P[i - 1][0], P[i % n][1] - P[i - 1][1]));
    const len = S[segN],
      cuts = [];
    for (let lj = 0; lj < li; lj++) {
      const E = lines[lj].pts,
        en = E.length,
        eSeg = lines[lj].closed ? en : en - 1;
      for (let i = 0; i < segN; i++) {
        const a = P[i],
          b = P[(i + 1) % n];
        for (let k = 0; k < eSeg; k++) {
          const c = E[k],
            d = E[(k + 1) % en];
          if (Math.max(c[0], d[0]) < Math.min(a[0], b[0]) || Math.min(c[0], d[0]) > Math.max(a[0], b[0])) continue;
          const x = segX(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]);
          if (!x) continue;
          const s = S[i] + Math.hypot(x[0] - a[0], x[1] - a[1]);
          if (!Lr.closed && (s < 60 || s > len - 60)) continue; /* near its own end: that end joins there anyway */
          if (m2Wet(x[0], x[1])) continue;
          cuts.push(s);
        }
      }
    }
    cuts.sort((p, q) => p - q);
    const cs = cuts.filter((s, i) => !i || s - cuts[i - 1] > 40);
    if (Lr.closed && cs.length > 1 && cs[0] + len - cs[cs.length - 1] < 40) cs.pop();
    if (!cs.length) {
      pieces.push({Lr, pts: P.map(p => p.slice()), closed: Lr.closed});
      return;
    }
    const spans = [];
    if (Lr.closed) for (let i = 0; i < cs.length; i++) spans.push([cs[i], i + 1 < cs.length ? cs[i + 1] : cs[0] + len]);
    else {
      let s0 = 0;
      for (const c of cs) {
        spans.push([s0, c]);
        s0 = c;
      }
      spans.push([s0, len]);
    }
    for (const [a, b] of spans) if (b - a >= 45) pieces.push({Lr, pts: m2Cut(P, Lr.closed, a, b), closed: false});
  });
  /* (3) build them: ends joined onto the roads already there */
  let k = 0;
  for (const pc of pieces) {
    const {Lr} = pc,
      cl = Lr.cl,
      rd = Lr.rd,
      c = M2CL[cl],
      id = rd.n == 'Coast Highway' && pc.closed ? 'ring' : 'm2' + cl.toLowerCase() + k++;
    let pts = pc.pts;
    let from, to;
    if (!pc.closed) {
      from = m2Join(pts, false) || undefined;
      to = m2Join(pts, true) || undefined;
      if (from || to) pts = m2Clean(pts, false, M2RMIN[cl]); /* the joins' last bend opened to the class's size too (ends stay put) */
    }
    if (pts.length < 2) continue;
    const d = Object.assign({id, pts, closed: pc.closed, name: rd.n, m2c: cl, bridge: m2Bridges(pts, pc.closed)}, c);
    if (from) d.from = from;
    if (to) d.to = to;
    if (cl == 'D') {
      /* the jumps on the dirt shortcuts: a crest where the plan put one */
      const L = [];
      let s = 0;
      for (let i = 0; i < pts.length; i++) {
        if (i) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        L.push(s);
      }
      d.humps = [];
      for (const jp of J.jumps) {
        let bi = -1,
          bd = 90;
        for (let i = 0; i < pts.length; i++) {
          const dd = Math.hypot(pts[i][0] - jp[0], pts[i][1] - jp[1]);
          if (dd < bd) {
            bd = dd;
            bi = i;
          }
        }
        if (bi >= 0 && L[bi] > 120 && s - L[bi] > 120) d.humps.push({f: clamp((L[bi] - 34) / s, 0.02, 0.95), n: 1, len: 68, amp: 6});
      }
      if (!d.humps.length) delete d.humps;
    }
    M2.roadsBy[id] = rd;
    buildRoad(d);
  }
  /* (4) EVERY END JOINS SOMETHING. An end that found no road built before it (the road it meets came later in the order, or the plan left it short) is joined
     now: snapped onto the nearest road within 120 m, or carried on to it by a short straight link (up to 700 m); the road is built again with its new line */
  M2.dead = [];
  for (let pass = 0; pass < 2; pass++)
    for (const r of ROADS.slice()) {
      if (r.closed) continue;
      const d = r.def;
      let pts = d.pts.map(p => p.slice()),
        ch = false;
      for (const e of [0, 1]) {
        const i = e ? pts.length - 1 : 0;
        if (m2OnRoad(pts[i][0], pts[i][1], r.hw + 6, r)) continue;
        if ((e ? d.to : d.from) && pass == 0) continue;
        let id = m2Join(pts, !!e, 120, r);
        if (!id) {
          const q = m2OnRoad(pts[i][0], pts[i][1], 700, r);
          if (q && !m2Wet(q.x, q.z)) {
            const a = pts[i],
              L = Math.hypot(q.x - a[0], q.z - a[1]),
              nn = Math.max(1, Math.round(L / 36)),
              add = [];
            for (let t = 1; t <= nn; t++) add.push([lerp(a[0], q.x, t / nn), lerp(a[1], q.z, t / nn)]);
            pts = e ? pts.concat(add) : add.reverse().concat(pts);
            id = m2Join(pts, !!e, 30, r);
          }
        }
        if (id) {
          if (e) d.to = id;
          else d.from = id;
          ch = true;
        } else if (pass == 1) M2.dead.push({x: pts[i][0], z: pts[i][1], r: r.id, e});
      }
      if (ch) {
        ROADS.splice(ROADS.indexOf(r), 1);
        d.pts = m2Clean(pts, false, M2RMIN[d.m2c]);
        d.bridge = m2Bridges(pts, false);
        buildRoad(d);
      }
    }
  TRAILS = [];
  const fixed = fixCrossings();
  findJunctions();
  matchJunctions();
  for (const r of ROADS) if (r.def.m2c && r.def.m2c != 'D' && !r.closed) m2Grade(r, M2CL[r.def.m2c].grade * 1.25);
  RACING_BENDS = 0;
  BRIDGES_ADDED = fixed;
  findJumps();
  return GRIDS;
}
/* ground colours from the plan's ground types (same lighting rules as the old county: sand low down, rock on steep slopes, snow up high) */
function m2FieldCol(x, z) {
  /* farm fields: long strips in patches, each a crop colour, hedges between */
  const fs = 150,
    th = Math.floor(fbm(x * 0.0005, z * 0.0005, 81, 2) * 5) * 0.62 + 0.3,
    ca = Math.cos(th),
    sa = Math.sin(th);
  const gx = Math.floor((x + W.half) / fs),
    gz = Math.floor((z + W.half) / fs);
  let b1 = 1e18,
    b2 = 1e18,
    id = 0;
  for (let di = -2; di <= 2; di++)
    for (let dj = -2; dj <= 2; dj++) {
      const ci = gx + di,
        cj = gz + dj,
        h = hash2(ci, cj),
        sx = ci * fs - W.half + (h & 1023) / 1023 * fs,
        sz = cj * fs - W.half + ((h >> 10) & 1023) / 1023 * fs,
        dx = x - sx,
        dz = z - sz,
        al = dx * ca + dz * sa,
        ac = -dx * sa + dz * ca,
        dd = 0.28 * al * al + ac * ac;
      if (dd < b1) {
        b2 = b1;
        b1 = dd;
        id = h;
      } else if (dd < b2) b2 = dd;
    }
  if (Math.sqrt(b2) - Math.sqrt(b1) < 4) return [0.05, 0.1, 0.035];
  const P = [
      [0.36, 0.3, 0.12],
      [0.16, 0.24, 0.07],
      [0.11, 0.19, 0.05],
      [0.22, 0.15, 0.08],
      [0.3, 0.27, 0.13],
      [0.14, 0.21, 0.06],
      [0.4, 0.36, 0.16]
    ],
    c = P[(id >>> 7) % P.length],
    a2 = ((id >>> 3) % 628) / 100,
    st = 0.92 + 0.08 * Math.sin((x * Math.cos(a2) + z * Math.sin(a2)) / 3);
  return [c[0] * st, c[1] * st, c[2] * st];
}
/* the towns' ground until their buildings come: lawns and yards with paved lots between, in irregular plots */
function m2TownSt(x, z) {
  let b = null,
    bd = 1e9;
  for (const t of M2.J.towns) {
    const d = Math.hypot(x - t.c[0], z - t.c[1]) / t.r;
    if (d < bd) {
      bd = d;
      b = t;
    }
  }
  return b ? b.st : 'city';
}
function m2TownCol(x, z, n1) {
  const st = m2TownSt(x, z);
  const fs = 46,
    gx = x / fs,
    gz = z / fs,
    ix = Math.floor(gx),
    iz = Math.floor(gz);
  let d1 = 1e9,
    d2 = 1e9,
    hb = 0;
  for (let a = ix - 1; a <= ix + 1; a++)
    for (let b = iz - 1; b <= iz + 1; b++) {
      const h = hash2(a + 7000, b - 3000),
        px = a + (h & 255) / 255,
        pz = b + ((h >>> 8) & 255) / 255,
        d = (gx - px) ** 2 + (gz - pz) ** 2;
      if (d < d1) {
        d2 = d1;
        d1 = d;
        hb = h;
      } else if (d < d2) d2 = d;
    }
  const edge = Math.sqrt(d2) - Math.sqrt(d1),
    k = (hb >>> 16) & 255;
  let c;
  if (st == 'strip') {
    if (k < 90) c = [0.4 + 0.03 * n1, 0.32 + 0.03 * n1, 0.2];
    else if (k < 200) c = [0.22 + 0.02 * n1, 0.21 + 0.02 * n1, 0.2];
    else c = [0.12 + 0.02 * n1, 0.17 + 0.03 * n1, 0.07];
  } else if (st == 'city') {
    if (k < 70) c = [0.1 + 0.03 * n1, 0.17 + 0.04 * n1, 0.06];
    else c = [0.2 + 0.02 * n1, 0.195 + 0.02 * n1, 0.185];
  } else if (k < 110) c = [0.1 + 0.03 * n1, 0.17 + 0.04 * n1, 0.06];
  else if (k < 190) c = [0.23 + 0.02 * n1, 0.22 + 0.02 * n1, 0.2];
  else c = [0.15 + 0.02 * n1, 0.2 + 0.03 * n1, 0.09];
  if (edge < 0.06) c = [0.3, 0.29, 0.26];
  return c;
}
function hash2(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
function m2Forest(x, z, h, sl, dr) {
  if (h < 5 || h > 330 || sl > 0.55 || dr < 22) return false;
  return m2Cls(x, z) == 2 && fbm(x * 0.02, z * 0.02, 22, 2) > 0.3;
}
function m2GenColors() {
  const CN = W.CN,
    N = W.N,
    half = W.half,
    cs = W.size / CN,
    col = (W.col = new Uint8Array(CN * CN * 4)),
    hm = W.hm,
    D8 = W.D8;
  for (let j = 0; j < CN; j++) {
    const z = -half + (j + 0.5) * cs,
      gj = Math.min(N - 2, Math.max(1, Math.round((z + half) / W.T)));
    for (let i = 0; i < CN; i++) {
      const x = -half + (i + 0.5) * cs,
        gi = Math.min(N - 2, Math.max(1, Math.round((x + half) / W.T)));
      const k = gj * N + gi,
        h = hm[k],
        sl = Math.hypot((hm[k + 1] - hm[k - 1]) / (2 * W.T), (hm[k + N] - hm[k - N]) / (2 * W.T)),
        dr = D8[k],
        n1 = fbm(x * 0.02, z * 0.02, 31, 2),
        n2 = fbm(x * 0.0035, z * 0.0035, 37, 3),
        t = m2Cls(x, z);
      let c;
      if (t == 2 && m2Forest(x, z, h, sl, dr)) c = [0.04 + 0.02 * n1, 0.09 + 0.03 * n1, 0.02];
      else if (t == 3) c = m2FieldCol(x, z);
      else if (t == 4) {
        const w = 0.35 + 0.5 * n2;
        c = [lerp(0.44, 0.33, w) + 0.03 * n1, lerp(0.34, 0.22, w) + 0.03 * n1, lerp(0.19, 0.11, w)];
        if (sl > 0.3) c = [lerp(c[0], 0.36, sstep(0.3, 0.6, sl)), lerp(c[1], 0.15, sstep(0.3, 0.6, sl)), lerp(c[2], 0.08, sstep(0.3, 0.6, sl))];
        if (fbm(x * 0.05, z * 0.05, 33, 2) > 0.64) c = [0.2, 0.19, 0.09];
      } else if (t == 8) c = [0.66 + 0.06 * n1, 0.64 + 0.06 * n1, 0.58];
      else if (t == 9) c = m2TownCol(x, z, n1);
      else if (t == 5) c = [0.2 + 0.05 * n1, 0.18 + 0.05 * n1, 0.16];
      else {
        const gr = [0.075 + 0.035 * n1, 0.16 + 0.05 * n1, 0.04 + 0.02 * n1],
          mw = 0.25 * n2;
        c = [lerp(gr[0], 0.16, mw), lerp(gr[1], 0.2, mw), lerp(gr[2], 0.07, mw)];
      }
      if (t == 10) c = [0.36, 0.3, 0.2];
      const rv = m2River(x, z);
      if (rv && rv.d < rv.hw + 8) {
        const e = 1 - sstep(rv.hw, rv.hw + 8, rv.d);
        const b = rv.dry ? [0.5, 0.4, 0.27] : [0.27, 0.24, 0.17];
        c = [lerp(c[0], b[0], e), lerp(c[1], b[1], e), lerp(c[2], b[2], e)];
      }
      const lk = m2LakeIn(x, z);
      if (lk != null && lk > -14) {
        const e = 1 - sstep(0, 14, -lk);
        c = [lerp(c[0], 0.42, e), lerp(c[1], 0.35, e), lerp(c[2], 0.22, e)];
      }
      const sd = 1 - sstep(2.2, 5.5, h + n1 * 2);
      if (sd > 0) c = [lerp(c[0], 0.46, sd), lerp(c[1], 0.37, sd), lerp(c[2], 0.22, sd)];
      if (h < 0.3) {
        const w = sstep(-1.5, 0.3, h);
        c = [lerp(0.2, c[0], w), lerp(0.17, c[1], w), lerp(0.1, c[2], w)];
      }
      const rk = Math.max(sstep(0.5, 0.85, sl), sstep(250, 340, h + n2 * 60) * 0.9);
      if (rk > 0) c = [lerp(c[0], 0.2 + 0.05 * n1, rk), lerp(c[1], 0.18 + 0.05 * n1, rk), lerp(c[2], 0.16, rk)];
      const sn = Math.max(t == 6 ? 0.85 : 0, sstep(370, 430, h + (n2 - 0.5) * 80)) * (1 - sstep(0.8, 1.2, sl));
      if (sn > 0) c = [lerp(c[0], 0.8, sn), lerp(c[1], 0.83, sn), lerp(c[2], 0.9, sn)];
      if (dr > 0 && dr < 22 && sl > 0.3) {
        const e = (1 - sstep(8, 22, dr)) * sstep(0.3, 0.5, sl);
        c = [lerp(c[0], 0.2, e), lerp(c[1], 0.14, e), lerp(c[2], 0.08, e)];
      }
      const o = (j * CN + i) * 4;
      col[o] = Math.min(255, Math.sqrt(c[0]) * 255);
      col[o + 1] = Math.min(255, Math.sqrt(c[1]) * 255);
      col[o + 2] = Math.min(255, Math.sqrt(c[2]) * 255);
      col[o + 3] = 255;
    }
  }
}
/* the pause-menu map: the plan's picture (terrain, towns, road styles, labels), drawn over the baked map once it has decoded */
function m2MapPicture(cv) {
  if (!MAP2D.img) return;
  const im = new Image();
  im.onload = () => {
    const x = cv.getContext('2d');
    x.drawImage(im, 0, 0, cv.width, cv.height);
    M2.img = im;
  };
  im.src = MAP2D.img;
}

/* ===== THE TOWNS AS BACKDROPS (NFS-style): buildings stand along the roads that run through each town, facing them, rows deep, on the plan's town ground;
   no side streets: you race through on the main roads. Each town has its own look:
   Bayport: glass towers round the river mouth, brick and concrete mid-rises round them, houses at the edge; Sundown Strip: big casino blocks with neon on the Strip,
   motels behind; Coral Point: pastel beach houses and low apartments; Millbrook: farmhouses and red barns; Pinecrest: dark wooden chalets with steep roofs.
   Called from buildCity with its builder (bld: walls, roof, colliders, the wreck model, facades) so they work like the old county's buildings. */
function m2Towns(h) {
  if (!M2.J) return 0;
  const {bld, neon} = h,
    N = W.N,
    T = W.T,
    D8 = W.D8,
    rng = mulberry(2468),
    occ = new Map(),
    oc = 12;
  const okFree = (x, z, r) => {
    const a0 = Math.floor((x - r) / oc),
      a1 = Math.floor((x + r) / oc),
      b0 = Math.floor((z - r) / oc),
      b1 = Math.floor((z + r) / oc);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) if (occ.has(a * 8192 + b)) return false;
    return true;
  };
  const take = (x, z, r) => {
    const a0 = Math.floor((x - r) / oc),
      a1 = Math.floor((x + r) / oc),
      b0 = Math.floor((z - r) / oc),
      b1 = Math.floor((z + r) / oc);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) occ.set(a * 8192 + b, 1);
  };
  const dAt = (x, z) => {
    const i = clamp(Math.round((x + W.half) / T), 2, N - 3),
      j = clamp(Math.round((z + W.half) / T), 2, N - 3);
    return D8[j * N + i];
  };
  const GLASS = [
      [120, 150, 170],
      [150, 170, 185],
      [90, 110, 130],
      [175, 180, 185],
      [110, 130, 120]
    ],
    CONC = [
      [190, 186, 176],
      [168, 160, 150],
      [210, 200, 184]
    ],
    WOOD = [
      [104, 70, 46],
      [120, 84, 54],
      [88, 62, 44]
    ],
    CASINO = [
      [230, 200, 120],
      [220, 120, 130],
      [140, 200, 220],
      [235, 225, 210],
      [190, 150, 220]
    ];
  const pick = a => a[(rng() * a.length) | 0];
  let n = 0;
  for (const t of M2.J.towns) {
    const st = t.st,
      sp = st == 'city' ? 19 : st == 'strip' ? 26 : 20,
      maxD = st == 'city' ? 170 : st == 'strip' ? 110 : 70,
      R = t.r * 1.15;
    for (let gx = t.c[0] - R; gx < t.c[0] + R; gx += sp)
      for (let gz = t.c[1] - R; gz < t.c[1] + R; gz += sp) {
        const x = gx + (rng() - 0.5) * sp * 0.6,
          z = gz + (rng() - 0.5) * sp * 0.6,
          u = rng(),
          v = rng(),
          w = rng();
        if (m2Cls(x, z) != 9) continue;
        const dr = dAt(x, z);
        if (dr < 4 || dr > maxD) continue;
        const rc = Math.hypot(x - t.c[0], z - t.c[1]) / t.r;
        /* thinner towards the edge and further back from the road */
        if (u > (st == 'city' ? 1.25 - rc * 0.6 : 1.1 - rc * 0.5) * (1 - sstep(maxD * 0.5, maxD, dr) * 0.75)) continue;
        const y = terrainH(x, z);
        if (y < 1.8 || terrainSlope(x, z) > 0.22 || m2Wet(x, z)) continue;
        /* facing the nearest road: the distance field's slope points away from it */
        const i = clamp(Math.round((x + W.half) / T), 3, N - 4),
          j = clamp(Math.round((z + W.half) / T), 3, N - 4),
          k = j * N + i,
          gxd = D8[k + 2] - D8[k - 2],
          gzd = D8[k + 2 * N] - D8[k - 2 * N],
          gl = Math.hypot(gxd, gzd);
        let cs = 1,
          sn = 0;
        if (gl > 0.5) {
          cs = -gzd / gl;
          sn = gxd / gl;
        }
        /* the building */
        let hx, hz, hh, col, kind;
        if (st == 'city') {
          if (rc < 0.42 && dr < 110) {
            kind = 'tower';
            hx = 9 + v * 7;
            hz = 9 + w * 6;
            hh = lerp(120, 32, rc / 0.42) * (0.55 + 0.55 * v) * (1 - dr / 260);
            col = pick(GLASS);
          } else if (rc < 0.75) {
            kind = 'mid';
            hx = 7 + v * 6;
            hz = 6 + w * 5;
            hh = 10 + 22 * (1 - rc) * w + 5 * v;
            col = v < 0.5 ? pick(BRICK) : pick(CONC);
          } else {
            kind = 'house';
            hx = 4.5 + v * 2.5;
            hz = 4 + w * 2.5;
            hh = 3.6 + v * 2.6;
            col = pick(PASTEL);
          }
        } else if (st == 'strip') {
          if (dr < 60 && rc < 0.8) {
            kind = 'casino';
            hx = 13 + v * 10;
            hz = 10 + w * 8;
            hh = 16 + 55 * (1 - rc) * w + 8 * v;
            col = pick(CASINO);
          } else {
            kind = 'motel';
            hx = 9 + v * 5;
            hz = 4.5 + w * 1.5;
            hh = 4.2 + v * 3;
            col = pick(PASTEL);
          }
        } else if (st == 'beach') {
          kind = rc < 0.4 && dr < 30 && w < 0.5 ? 'mid' : 'house';
          hx = kind == 'mid' ? 8 + v * 4 : 4.5 + v * 2.5;
          hz = kind == 'mid' ? 6 + w * 3 : 4 + w * 2.5;
          hh = kind == 'mid' ? 9 + v * 6 : 3.6 + v * 3;
          col = pick(PASTEL);
        } else if (st == 'farm') {
          kind = w < 0.2 ? 'barn' : 'house';
          hx = kind == 'barn' ? 9 + v * 4 : 4.5 + v * 2;
          hz = kind == 'barn' ? 6 + w * 3 : 4 + w * 2;
          hh = kind == 'barn' ? 6 + v * 2 : 3.6 + v * 2;
          col = kind == 'barn' ? [150, 50, 40] : pick(PASTEL);
        } else {
          kind = 'chalet';
          hx = 5 + v * 3;
          hz = 4.5 + w * 2.5;
          hh = 4 + v * 3;
          col = pick(WOOD);
        }
        const rad = Math.max(hx, hz) + 2;
        if (!okFree(x, z, rad)) continue;
        /* every corner clear of the asphalt */
        let clear = true;
        for (const [a, b] of [
          [-hx, -hz],
          [hx, -hz],
          [hx, hz],
          [-hx, hz]
        ])
          if (nearRoadXZ(x + a * cs - b * sn, z + a * sn + b * cs, 2.5) || dAt(x + a * cs - b * sn, z + a * sn + b * cs) < 2) clear = false;
        if (!clear) continue;
        take(x, z, rad);
        const roofy = kind == 'house' || kind == 'chalet' || kind == 'barn';
        const gy = bld(x, z, hx, hz, cs, sn, hh, col, roofy ? false : true);
        n++;
        if (kind == 'house') proofR(1, x, z, hx, hz, cs, sn, gy + hh, 1.9 + v * 0.8, 150, 92, 76, true);
        else if (kind == 'chalet') proofR(1, x, z, hx + 0.5, hz + 0.5, cs, sn, gy + hh, 3.6 + w * 1.4, 232, 236, 240, true);
        else if (kind == 'barn') proofR(1, x, z, hx, hz, cs, sn, gy + hh, 3.2, 90, 90, 96, true);
        else if ((kind == 'casino' || (kind == 'tower' && w < 0.3)) && neon) neon(x, z, hx, hz, cs, sn, gy, hh);
        if (kind == 'casino' && neon) neon(x, z, hx, hz, cs, sn, gy, hh);
      }
  }
  M2.nTown = n;
  return n;
}
/* the ends that still lead nowhere (the ski road's top): a turning place closed off with striped barriers and cones, so it reads as the end on purpose */
function m2DeadEnds() {
  for (const q of M2.dead || []) {
    const r = ROADS.find(o => o.id == q.r);
    if (!r) continue;
    const i = q.e ? r.n - 1 : 0,
      i2 = q.e ? r.n - 3 : 2,
      tx0 = r.X[i] - r.X[i2],
      tz0 = r.Z[i] - r.Z[i2],
      l = Math.hypot(tx0, tz0) || 1,
      tx = tx0 / l,
      tz = tz0 / l,
      y = r.Y[i];
    /* a row of barriers across the end, striped red and white */
    const bx = r.X[i] - tx * 2,
      bz = r.Z[i] - tz * 2;
    for (let s = -r.hw; s <= r.hw; s += 2.2) {
      const px = bx - tz * s,
        pz = bz + tx * s;
      pboxR(1, px, pz, 0.08, 1.0, -tz, tx, y + 0.2, y + 0.4, 120, 120, 120, false, 1);
      pboxR(1, px, pz, 0.12, 1.0, -tz, tx, y + 0.7, y + 1.05, (Math.round(s / 2.2) & 1) ? 230 : 240, (Math.round(s / 2.2) & 1) ? 40 : 240, (Math.round(s / 2.2) & 1) ? 30 : 240, false, 1);
    }
    COLO.push(bx, bz, 0.4, r.hw + 1, tx, tz, y + 1.2);
    /* cones leading up to it */
    for (let d = 6; d < 40; d += 8)
      for (const sd of [-1, 1]) {
        const px = r.X[i] - tx * d - tz * sd * (r.hw - 1),
          pz = r.Z[i] - tz * d + tx * sd * (r.hw - 1);
        pboxR(1, px, pz, 0.25, 0.25, 1, 0, y, y + 0.7, 255, 120, 20, false, 1);
      }
  }
}
