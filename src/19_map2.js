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
  let k = 0;
  for (const cl of order)
    for (const rd of J.roads) {
      if (rd.c != cl) continue;
      const c = M2CL[cl],
        id = rd.n == 'Coast Highway' ? 'ring' : 'm2' + cl.toLowerCase() + k++;
      const pts = m2Clean(m2OffRiver(rd.p.map(q => [q[0], q[1]]), M2CL[cl].hw), !!rd.cl, M2RMIN[cl]);
      const d = Object.assign({id, pts, closed: !!rd.cl, name: rd.n, m2c: cl, bridge: m2Bridges(pts, rd.cl)}, c);
      if (!rd.cl) {
        d.from = m2Near(pts[0][0], pts[0][1]) || undefined;
        d.to = m2Near(pts[pts.length - 1][0], pts[pts.length - 1][1]) || undefined;
      }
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
          if (bi >= 0) d.humps.push({f: clamp((L[bi] - 34) / s, 0.02, 0.95), n: 1, len: 68, amp: 6});
        }
        if (!d.humps.length) delete d.humps;
      }
      M2.roadsBy[id] = rd;
      buildRoad(d);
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
function m2TownCol(x, z, n1) {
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
  if (k < 110) c = [0.1 + 0.03 * n1, 0.17 + 0.04 * n1, 0.06];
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
