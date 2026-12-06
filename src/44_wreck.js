'use strict';
/* ===== DESTRUCTIBLE BUILDINGS: crash into a building hard enough and it breaks apart =====
   Every town and city building with a collider from the city builder (22_build5_city.js: reg with its ground height) can be broken. The car has to hit it hard: a small house
   goes at about 40 mph, a 30 m block about 60 mph, an 80 m tower about 100 mph (nitro). (Batch 102: it used to fold flat in one piece while you drove on through it at three
   quarters of your speed; the owner asked for a crash, and for the house to break apart instead of blowing up and vanishing.) Now:
   - it is a CRASH: your car hits the wall as it hits any wall (it bounces off, takes the damage, and over ~56 mph it tumbles into the crash movie); the rubble stays solid;
   - the building is swapped, in the same frame, for blocks of the same walls (same colours, same windows, the gable roofs as roof slabs): about 90 for the one you hit,
     50 for each neighbour that goes with it. The original mesh is pushed under the ground by the building shader (DCOL in 10_gl.js) and its shadow goes the same way;
   - the blocks let go from where you hit outwards (the hit wall first, the far end about a second later), the ground floor is crushed into the ground, the ones you hit are
     knocked in by the car, the rest drop and lean outwards, tumbling; each lands on the ground or the heap (at most a fifth of the building high) and stays: broken walls;
   - dust puffs where the pieces land, small chunks fly from the hit, a heavy crash plays, and it pays a little cash (+$150 a building, more for tall ones);
   - buildings touching it (a terrace, shops wall to wall) break after it, up to 4.
   Up to 12 broken buildings at once; after that the one furthest from the car stands up again (it is out of sight by then). Nothing is saved. */
const WRECK = {
  D: [] /* per COLO index of a destructible building: its ground height */,
  L: [] /* per COLO index: what it looks like, [cx, cz, hx, hz, y0, y1, r, g, b, wall code, roof height, roof r, g, b] per part (a row of houses has one per house) */,
  I: [] /* those COLO indices */,
  S: [] /* the broken ones by slot: {j, t0, gone: [indices standing in its footprint], x, z, pile} */,
  A: new Float32Array(48),
  B: new Float32Array(48),
  q: [] /* chained ones waiting: [j, time, x, z] */,
  n: 0,
  pend: [] /* parts collected by the city builder for the next reg */,
  P: [] /* the pieces */,
  lt: 0,
  dirty: true,
  gl: null
};
function wreckReg(j, gy, parts) {
  if (WRECK.D[j] === undefined) WRECK.I.push(j);
  WRECK.D[j] = gy;
  if (parts && parts.length) WRECK.L[j] = parts;
}
/* the box of collider j: [cx, cz, hx, hz, cs, sn] */
const _wb = j => {
  const o = j * 7;
  return [QH.CO[o], QH.CO[o + 1], QH.CO[o + 2], QH.CO[o + 3], QH.CO[o + 4], QH.CO[o + 5]];
};
/* do two rotated boxes overlap once the first is grown by g metres (separating axes) */
function wreckOverlap(a, b, g) {
  const ax = [
      [a[4], a[5]],
      [-a[5], a[4]]
    ],
    bx = [
      [b[4], b[5]],
      [-b[5], b[4]]
    ],
    dx = b[0] - a[0],
    dz = b[1] - a[1];
  for (const [ux, uz] of ax.concat(bx)) {
    const ra = (a[2] + g) * Math.abs(ux * ax[0][0] + uz * ax[0][1]) + (a[3] + g) * Math.abs(ux * ax[1][0] + uz * ax[1][1]),
      rb = b[2] * Math.abs(ux * bx[0][0] + uz * bx[0][1]) + b[3] * Math.abs(ux * bx[1][0] + uz * bx[1][1]);
    if (Math.abs(dx * ux + dz * uz) > ra + rb) return false;
  }
  return true;
}
const wreckDown = j => WRECK.S.some(s => s && (s.j === j || s.gone.includes(j))) || WRECK.q.some(q => q[0] === j);
/* the car has hit destructible collider j with speed sp (m/s), vi of it into the wall: true if it breaks. The car's own crash is the ordinary wall hit that follows (40_car.js). */
function wreckHit(j, vi, sp) {
  const gy = WRECK.D[j],
    top = QH.CO[j * 7 + 6];
  if (gy === undefined || top < gy || wreckDown(j)) return false;
  const h = top - gy,
    thr = 16 + Math.min(h, 80) * 0.35;
  if (sp < thr || vi < thr * 0.45) return false;
  wreckFall(j, true, C.x + Math.sin(C.yaw) * 2, C.z - Math.cos(C.yaw) * 2);
  C.shake = 1;
  if (typeof sfxThump == 'function') sfxThump(1);
  return true;
}
const _wr = () => Math.random();
/* the wall code a part's walls had (the same byte the city builder wrote: window tile or one of the photo facades) */
const _wcode = w => (w === 2 ? -127 : w === 3 ? 64 : w === 4 ? 120 : w === 5 ? 113 : w === 6 ? 106 : w ? 127 : 0);
/* one block: centre c, half sizes e, axes M (3 columns), and its 24 corners with colour, code and uv; the wall faces carry the window texture from where they stood */
function _wPiece(cx, cy, cz, ex, ey, ez, M, faces) {
  const lp = new Float32Array(72),
    ln = new Int8Array(18),
    col = new Uint8Array(72),
    code = new Int8Array(6),
    uv = new Float32Array(48);
  let k = 0;
  for (let f = 0; f < 6; f++) {
    const ax = f >> 1,
      sg = f & 1 ? -1 : 1,
      a1 = (ax + 1) % 3,
      a2 = (ax + 2) % 3,
      F = faces[f];
    ln[f * 3 + ax] = sg * 127;
    code[f] = F.code;
    const E = [ex, ey, ez];
    for (const [s1, s2] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ]) {
      const p = [0, 0, 0];
      p[ax] = sg * E[ax];
      p[a1] = s1 * E[a1];
      p[a2] = s2 * E[a2];
      lp[k * 3] = p[0];
      lp[k * 3 + 1] = p[1];
      lp[k * 3 + 2] = p[2];
      const c = F.col(p);
      col[k * 3] = c[0];
      col[k * 3 + 1] = c[1];
      col[k * 3 + 2] = c[2];
      const t = F.uv(p);
      uv[k * 2] = t[0];
      uv[k * 2 + 1] = t[1];
      k++;
    }
  }
  return {c: [cx, cy, cz], e: [ex, ey, ez], M: M.slice(), lp, ln, col, code, uv, v: [0, 0, 0], w: [0, 0, 0], st: 0, t0: 0, b: 0, s: -1, tf: 0};
}
/* the blocks of one building (collider j and what stands inside it) */
function wreckPieces(si, j, gone, main, ix, iz) {
  const b = _wb(j),
    gy = WRECK.D[j],
    cs = b[4],
    sn = b[5];
  let parts = [];
  for (const g of gone) if (WRECK.L[g]) parts = parts.concat(WRECK.L[g]);
  if (!parts.length) parts = [[b[0], b[1], b[2], b[3], gy, QH.CO[j * 7 + 6], 150, 146, 140, 127, 0]];
  let V = 0;
  for (const p of parts) V += 4 * p[2] * p[3] * Math.max(1, p[5] - Math.max(p[4], gy));
  const N = main ? 90 : 50,
    s = Math.max(1.9, Math.cbrt(V / N)),
    ex = [cs, 0, sn],
    ez = [-sn, 0, cs],
    out = [];
  const W = (lx, lz) => [lx * cs - lz * sn, lx * sn + lz * cs];
  for (const p of parts) {
    const [pcx, pcz, hx, hz, py0, y1, r, g, bb, wc] = p,
      y0 = Math.max(py0, gy),
      code = typeof wc == 'number' && wc > 6 ? wc : _wcode(wc),
      nx = Math.max(1, Math.round((2 * hx) / s)),
      nz = Math.max(1, Math.round((2 * hz) / s)),
      ny = Math.max(1, Math.round((y1 - y0) / s)),
      sx = (2 * hx) / nx,
      sz = (2 * hz) / nz,
      sy = (y1 - y0) / ny,
      yb = py0 - 1.5;
    const shade = y => 0.66 + (0.34 * (y - yb)) / Math.max(1, y1 - yb);
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++)
        for (let l = 0; l < ny; l++) {
          const lx = -hx + (i + 0.5) * sx,
            lz = -hz + (k + 0.5) * sz,
            yc = y0 + (l + 0.5) * sy,
            [wx, wz] = W(lx, lz);
          /* a face: on the outside wall it is that wall (its colour going lighter up the wall, its windows where they were); inside it is broken masonry */
          const wall = (side, along) => ({
            code,
            col: q => {
              const sh = shade(yc + q[1]);
              return [r * sh, g * sh, bb * sh];
            },
            uv: q => [along(lx + q[0], lz + q[2]) / 3.2, (y1 - (yc + q[1])) / 3.4]
          });
          const inner = {code: 0, col: () => [r * 0.5, g * 0.48, bb * 0.46], uv: () => [0.03, 0.03]};
          const roof = {code: 0, col: () => [r * 0.82, g * 0.82, bb * 0.82], uv: () => [0.03, 0.03]};
          const faces = [
            i == nx - 1 ? wall(1, (x, z) => hz - z) : inner,
            i == 0 ? wall(-1, (x, z) => z + hz) : inner,
            l == ny - 1 ? roof : inner,
            inner,
            k == nz - 1 ? wall(1, (x, z) => x + hx) : inner,
            k == 0 ? wall(-1, (x, z) => hx - x) : inner
          ];
          const P = _wPiece(pcx + wx, yc, pcz + wz, sx * 0.493, sy * 0.493, sz * 0.493, [ex[0], ex[1], ex[2], 0, 1, 0, ez[0], ez[1], ez[2]], faces);
          P.bot = l == 0 ? 1 : 0; /* the ground floor: crushed into the ground under the weight */
          out.push(P);
        }
    /* a gable roof: its two slopes as slabs (and the attic between them), split along the ridge */
    const rh = p[10] || 0;
    if (rh > 0.3) {
      const rc = [p[11], p[12], p[13]],
        Ls = Math.hypot(hx, rh),
        nzr = Math.max(1, Math.round((2 * hz) / s)),
        szr = (2 * hz) / nzr;
      for (let k = 0; k < nzr; k++) {
        const lz = -hz + (k + 0.5) * szr;
        for (const side of [-1, 1]) {
          /* the slab's own axes: along the slope (down to the eave), the slope's normal, and along the ridge */
          const ax = [(-side * hx) / Ls, rh / Ls],
            ay = [(side * rh) / Ls, hx / Ls],
            Mx = [ax[0] * cs, ax[1], ax[0] * sn],
            My = [ay[0] * cs, ay[1], ay[0] * sn],
            th = 0.2,
            mlx = (side * hx) / 2 - ay[0] * th,
            my = y1 + rh / 2 - ay[1] * th,
            [wx, wz] = W(mlx, lz);
          const sh = side > 0 ? 1 : 0.85,
            top = {code: 0, col: () => [rc[0] * sh, rc[1] * sh, rc[2] * sh], uv: () => [0.03, 0.03]},
            und = {code: 0, col: () => [rc[0] * 0.5, rc[1] * 0.5, rc[2] * 0.5], uv: () => [0.03, 0.03]};
          out.push(_wPiece(pcx + wx, my, pcz + wz, Ls * 0.5, th, szr * 0.493, [Mx[0], Mx[1], Mx[2], My[0], My[1], My[2], ez[0], ez[1], ez[2]], [und, und, top, und, und, und]));
        }
        const [wx, wz] = W(0, lz),
          at = {code: 0, col: q => [r * 0.85, g * 0.85, bb * 0.85], uv: () => [0.03, 0.03]};
        out.push(_wPiece(pcx + wx, y1 + rh * 0.25, pcz + wz, hx * 0.5, rh * 0.25, szr * 0.493, [ex[0], ex[1], ex[2], 0, 1, 0, ez[0], ez[1], ez[2]], [at, at, at, at, at, at]));
      }
    }
  }
  /* when each one lets go, and how: from the hit outwards (about 11 m a second), the lower ones first; the ones the car hit are knocked in */
  const cvx = main ? C.vx : 0,
    cvz = main ? C.vz : 0;
  for (const P of out) {
    const dx = P.c[0] - ix,
      dz = P.c[2] - iz,
      d = Math.hypot(dx, dz),
      hgt = P.c[1] - gy;
    P.s = si;
    P.t0 = R.time + 0.03 + d / 11 + _wr() * 0.3 + hgt * 0.012;
    const rx = P.c[0] - b[0],
      rz = P.c[2] - b[1],
      rl = Math.hypot(rx, rz) || 1,
      out1 = 0.4 + hgt * 0.1 + _wr() * 1.2;
    P.v[0] = (rx / rl) * out1 + (_wr() - 0.5) * 0.6;
    P.v[2] = (rz / rl) * out1 + (_wr() - 0.5) * 0.6;
    if (main && d < 6 && hgt < 4) {
      const k = 0.35 * (1 - d / 6);
      P.v[0] += cvx * k;
      P.v[2] += cvz * k;
      P.v[1] = 1.5 + _wr() * 2;
      P.t0 = R.time;
    }
    const a = _wr() * TAU,
      e = _wr() * 2 - 1,
      q = Math.sqrt(1 - e * e),
      om = 0.6 + _wr() * 2.2;
    P.w = [Math.cos(a) * q * om, e * om * 0.5, Math.sin(a) * q * om];
  }
  return out;
}
function wreckFall(j, main, ix, iz) {
  if (WRECK.S.some(s => s && (s.j === j || s.gone.includes(j)))) return;
  const b = _wb(j),
    gy = WRECK.D[j],
    top = QH.CO[j * 7 + 6];
  /* a free slot, or the broken building furthest from the car stands up again */
  let si = -1;
  for (let k = 0; k < 12; k++)
    if (!WRECK.S[k]) {
      si = k;
      break;
    }
  if (si < 0) {
    let bd = -1;
    WRECK.S.forEach((s, k) => {
      const d = Math.hypot(s.x - C.x, s.z - C.z);
      if (d > bd) {
        bd = d;
        si = k;
      }
    });
    WRECK.P = WRECK.P.filter(P => P.s !== si);
    WRECK.dirty = true;
  }
  /* what goes with it: what stands inside its footprint; what touches it breaks next */
  const gone = [j];
  for (const k of WRECK.I) {
    if (k === j || wreckDown(k)) continue;
    const o = k * 7;
    if (Math.abs(QH.CO[o] - b[0]) > 200 || Math.abs(QH.CO[o + 1] - b[1]) > 200) continue;
    const c = _wb(k),
      dx = c[0] - b[0],
      dz = c[1] - b[1],
      lx = dx * b[4] + dz * b[5],
      lz = -dx * b[5] + dz * b[4];
    if (Math.abs(lx) < b[2] && Math.abs(lz) < b[3]) gone.push(k);
    else if (main && WRECK.q.length < 4 && wreckOverlap(b, c, 0.8)) WRECK.q.push([k, R.time + 0.35 + WRECK.q.length * 0.3, b[0], b[1]]);
  }
  /* how far round the footprint the original mesh is put away: the cornice, signs and fire escapes stick out up to ~1.5 m; less if another standing building is that close */
  let m = 1.6;
  for (const k of WRECK.I) {
    if (gone.includes(k) || WRECK.q.some(q => q[0] === k)) continue;
    const o = k * 7;
    if (Math.abs(QH.CO[o] - b[0]) > 150 || Math.abs(QH.CO[o + 1] - b[1]) > 150) continue;
    while (m > 0.1 && wreckOverlap(b, _wb(k), m)) m -= 0.3;
  }
  /* the pile: a height grid (1.2 m) round the footprint that the landing pieces build up */
  const R0 = Math.max(b[2], b[3]) + 12,
    pn = Math.ceil((R0 * 2) / 1.2),
    s = {j, t0: R.time, gone, x: b[0], z: b[1], m: Math.max(0.05, m), gy, pile: new Float32Array(pn * pn).fill(-1e9), pn, px: b[0] - R0, pz: b[1] - R0, dust: 0, cap: gy + Math.min(7, Math.max(2.2, (top - gy) * 0.22))};
  WRECK.S[si] = s;
  const o = si * 4;
  WRECK.A[o] = b[0];
  WRECK.A[o + 1] = b[1];
  WRECK.A[o + 2] = b[4];
  WRECK.A[o + 3] = b[5];
  WRECK.B[o] = b[2] + s.m;
  WRECK.B[o + 1] = b[3] + s.m;
  WRECK.B[o + 2] = gy;
  WRECK.B[o + 3] = R.time;
  WRECK.n = Math.max(WRECK.n, si + 1);
  for (const P of wreckPieces(si, j, gone, main, ix, iz)) WRECK.P.push(P);
  WRECK.dirty = true;
  /* a little dust where it was hit (the rest comes up where the pieces land) and plaster chunks from the hit */
  const h = top - gy;
  for (let k = 0; k < (main ? 6 : 3); k++) {
    const sm = smokeNew(),
      a = Math.random() * TAU,
      v = 1.5 + Math.random() * 3;
    sm.x = ix + (Math.random() - 0.5) * 3;
    sm.z = iz + (Math.random() - 0.5) * 3;
    sm.y = gy + 1 + Math.random() * 3;
    sm.vx = Math.cos(a) * v;
    sm.vz = Math.sin(a) * v;
    sm.vy = 0.5 + Math.random();
    sm.age = -Math.random() * 0.2;
    sm.life = 2.5 + Math.random() * 2;
    sm.k = 0;
    sm.dark = 0;
    sm.fire = 0;
    sm.gv = 0;
    sm.dust = 1;
    sm.sz = 1.8 + Math.random() * 1.6;
    sm.a = 0.25 + Math.random() * 0.15;
  }
  if (main)
    for (let k = 0; k < 14; k++) {
      const sm = smokeNew(),
        a = Math.random() * TAU,
        v = 3 + Math.random() * 6;
      sm.x = ix;
      sm.z = iz;
      sm.y = C.y + 1 + Math.random() * 2;
      sm.vx = Math.cos(a) * v + C.vx * 0.3;
      sm.vz = Math.sin(a) * v + C.vz * 0.3;
      sm.vy = 2 + Math.random() * 5;
      sm.age = 0;
      sm.life = 1.2 + Math.random();
      sm.k = 0;
      sm.dark = 0;
      sm.fire = 0;
      sm.dust = 0;
      sm.gv = 1;
      sm.gy = gy + 1.5;
      sm.sz = 0.15 + Math.random() * 0.3;
      sm.a = 1;
    }
  if (main) {
    const pay = Math.round(150 + Math.min(h, 120) * 6);
    if (typeof ECON != 'undefined') ECON.add(pay);
    if (typeof safeToast == 'function') safeToast('BUILDING DOWN  +$' + pay, 2.2);
    BOOT.wrecked = (BOOT.wrecked || 0) + 1;
  } else if (typeof sfxThump == 'function') sfxThump(0.8);
}
/* the pile height under (x, z) in slot s, and raising it */
function _wPile(s, x, z) {
  const i = Math.floor((x - s.px) / 1.2),
    k = Math.floor((z - s.pz) / 1.2);
  return i < 0 || k < 0 || i >= s.pn || k >= s.pn ? -1e9 : s.pile[k * s.pn + i];
}
function _wPileUp(s, x, z, r, y) {
  const i0 = Math.floor((x - r - s.px) / 1.2),
    i1 = Math.floor((x + r - s.px) / 1.2),
    k0 = Math.floor((z - r - s.pz) / 1.2),
    k1 = Math.floor((z + r - s.pz) / 1.2);
  for (let k = Math.max(0, k0); k <= Math.min(s.pn - 1, k1); k++)
    for (let i = Math.max(0, i0); i <= Math.min(s.pn - 1, i1); i++) if (s.pile[k * s.pn + i] < y) s.pile[k * s.pn + i] = y;
}
/* each frame: the chained ones that are due, and the pieces falling */
function wreckUpdate() {
  for (let k = WRECK.q.length - 1; k >= 0; k--)
    if (R.time >= WRECK.q[k][1]) {
      const [j, , x, z] = WRECK.q[k];
      WRECK.q.splice(k, 1);
      wreckFall(j, false, x, z);
    }
  const dt = Math.min(0.05, Math.max(0, R.time - WRECK.lt));
  WRECK.lt = R.time;
  if (!dt) return;
  const G = typeof GRAV != 'undefined' ? GRAV : 24;
  for (const P of WRECK.P) {
    if (P.st == 2 || R.time < P.t0) continue;
    const s = WRECK.S[P.s];
    if (!s) continue;
    P.st = 1;
    P.tf += dt;
    P.v[1] -= G * dt;
    P.c[0] += P.v[0] * dt;
    P.c[1] += P.v[1] * dt;
    P.c[2] += P.v[2] * dt;
    /* turn its axes by w dt, then square them up again */
    const M = P.M,
      w = P.w;
    for (let c = 0; c < 9; c += 3) {
      const x = M[c],
        y = M[c + 1],
        z = M[c + 2];
      M[c] = x + (w[1] * z - w[2] * y) * dt;
      M[c + 1] = y + (w[2] * x - w[0] * z) * dt;
      M[c + 2] = z + (w[0] * y - w[1] * x) * dt;
    }
    let l = Math.hypot(M[0], M[1], M[2]);
    M[0] /= l;
    M[1] /= l;
    M[2] /= l;
    let d = M[0] * M[3] + M[1] * M[4] + M[2] * M[5];
    M[3] -= d * M[0];
    M[4] -= d * M[1];
    M[5] -= d * M[2];
    l = Math.hypot(M[3], M[4], M[5]);
    M[3] /= l;
    M[4] /= l;
    M[5] /= l;
    M[6] = M[1] * M[5] - M[2] * M[4];
    M[7] = M[2] * M[3] - M[0] * M[5];
    M[8] = M[0] * M[4] - M[1] * M[3];
    /* landing: its lowest corner on the ground or on the pile */
    const ext = Math.abs(M[1]) * P.e[0] + Math.abs(M[4]) * P.e[1] + Math.abs(M[7]) * P.e[2],
      gr = Math.max(s.gy + 0.3, terrainH(P.c[0], P.c[2])),
      /* the ground floor sinks into the ground (crushed); the rest lands on the ground or on the heap, which is no higher than about a fifth of the building, and settles into it */
      sup = P.bot ? gr - P.e[1] * 1.1 : Math.max(gr, Math.min(s.cap, _wPile(s, P.c[0], P.c[2]))) - ext * 0.3;
    if (P.c[1] - ext <= sup && P.v[1] <= 0) {
      P.c[1] = sup + ext;
      if (P.v[1] < -5 && !P.b && !P.bot) {
        P.b = 1;
        P.v[1] *= -0.22;
        P.v[0] *= 0.45;
        P.v[2] *= 0.45;
        P.w = [P.w[0] * 0.5, P.w[1] * 0.5, P.w[2] * 0.5];
      } else {
        P.st = 2;
        WRECK.dirty = true;
        const r = Math.min(P.e[0], P.e[2]) * 0.8 + 0.3;
        _wPileUp(s, P.c[0], P.c[2], r, Math.min(s.cap, P.c[1] + ext * 0.5));
        if (s.dust < 12 && Math.random() < 0.3) {
          s.dust++;
          const sm = smokeNew();
          sm.x = P.c[0];
          sm.z = P.c[2];
          sm.y = P.c[1];
          const a = Math.random() * TAU;
          sm.vx = Math.cos(a) * 1.5;
          sm.vz = Math.sin(a) * 1.5;
          sm.vy = 0.6;
          sm.age = 0;
          sm.life = 2.2 + Math.random() * 1.5;
          sm.k = 0;
          sm.dark = 0;
          sm.fire = 0;
          sm.gv = 0;
          sm.dust = 1;
          sm.sz = 1.8 + Math.random() * 1.4;
          sm.a = 0.18 + Math.random() * 0.12;
        }
      }
    } else if (P.tf > 6) {
      P.st = 2;
      WRECK.dirty = true;
    }
  }
}
/* the uniforms of program P (the building shader or its shadow pass) */
function wreckU(P) {
  const gl = G.gl;
  if (!P.u.uDN) return;
  gl.uniform1f(P.u.uDN, WRECK.n);
  if (!WRECK.n) return;
  gl.uniform1f(P.u.uDT, R.time);
  gl.uniform4fv(P.u.uDA, WRECK.A);
  gl.uniform4fv(P.u.uDB, WRECK.B);
}
/* the pieces as two vertex buffers in the building layout (28 bytes: position, normal + wall code, colour, uv): the settled ones (rebuilt when one settles) and the moving ones (every frame) */
function _wFill(L) {
  const n = L.length,
    ab = new ArrayBuffer(n * 24 * 28),
    f = new Float32Array(ab),
    sb = new Int8Array(ab),
    ub = new Uint8Array(ab);
  let k = 0;
  for (const P of L) {
    const M = P.M,
      c = P.c;
    for (let v = 0; v < 24; v++, k++) {
      const x = P.lp[v * 3],
        y = P.lp[v * 3 + 1],
        z = P.lp[v * 3 + 2],
        fc = v >> 2,
        o = k * 7,
        B = k * 28;
      f[o] = c[0] + M[0] * x + M[3] * y + M[6] * z;
      f[o + 1] = c[1] + M[1] * x + M[4] * y + M[7] * z;
      f[o + 2] = c[2] + M[2] * x + M[5] * y + M[8] * z;
      const nx = P.ln[fc * 3] / 127,
        ny = P.ln[fc * 3 + 1] / 127,
        nz = P.ln[fc * 3 + 2] / 127;
      const wy = M[1] * nx + M[4] * ny + M[7] * nz;
      sb[B + 12] = Math.round((M[0] * nx + M[3] * ny + M[6] * nz) * 127);
      sb[B + 13] = Math.round(wy * 127);
      sb[B + 14] = Math.round((M[2] * nx + M[5] * ny + M[8] * nz) * 127);
      sb[B + 15] = Math.abs(wy) > 0.4 ? 0 : P.code[fc]; /* a wall lying face up is plain wall: its window glass would mirror the sky white */
      ub[B + 16] = P.col[v * 3];
      ub[B + 17] = P.col[v * 3 + 1];
      ub[B + 18] = P.col[v * 3 + 2];
      ub[B + 19] = 255;
      f[o + 5] = P.uv[v * 2];
      f[o + 6] = P.uv[v * 2 + 1];
    }
  }
  return ab;
}
function _wBufs() {
  const gl = G.gl;
  let Z = WRECK.gl;
  if (!Z) {
    const ix = new Uint16Array(2730 * 36);
    for (let p = 0; p < 2730; p++)
      for (let f = 0; f < 6; f++) {
        const b = p * 24 + f * 4,
          o = p * 36 + f * 6;
        ix[o] = b;
        ix[o + 1] = b + 1;
        ix[o + 2] = b + 2;
        ix[o + 3] = b;
        ix[o + 4] = b + 2;
        ix[o + 5] = b + 3;
      }
    Z = WRECK.gl = {ib: gl.createBuffer(), sv: gl.createBuffer(), dv: gl.createBuffer(), ns: 0, nd: 0};
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, Z.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  }
  return Z;
}
/* upload what changed (once a frame, from the main props pass) */
function wreckPrep() {
  if (!WRECK.P.length) return null;
  const gl = G.gl,
    Z = _wBufs();
  if (WRECK.dirty) {
    const S = WRECK.P.filter(P => P.st == 2).slice(0, 2700);
    gl.bindBuffer(gl.ARRAY_BUFFER, Z.sv);
    gl.bufferData(gl.ARRAY_BUFFER, _wFill(S), gl.STATIC_DRAW);
    Z.ns = S.length;
    WRECK.dirty = false;
  }
  const D = WRECK.P.filter(P => P.st != 2).slice(0, 2700);
  if (D.length) {
    gl.bindBuffer(gl.ARRAY_BUFFER, Z.dv);
    gl.bufferData(gl.ARRAY_BUFFER, _wFill(D), gl.DYNAMIC_DRAW);
  }
  Z.nd = D.length;
  return Z;
}
/* draw the pieces with the bound building program (main pass: four attributes; shadow pass: position, normal, uv) */
function wreckDraw(P, shadow) {
  const Z = shadow ? WRECK.gl : wreckPrep();
  if (!Z || !(Z.ns + Z.nd)) return;
  const gl = G.gl;
  if (P.u.uDN) gl.uniform1f(P.u.uDN, 0); /* the pieces are not put away by DCOL */
  if (!shadow && P.u.uFd) gl.uniform2f(P.u.uFd, 1e5, 1e5);
  const cull = gl.isEnabled(gl.CULL_FACE);
  gl.disable(gl.CULL_FACE);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, Z.ib);
  for (const [vb, n] of [
    [Z.sv, Z.ns],
    [Z.dv, Z.nd]
  ]) {
    if (!n) continue;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(1, 4, gl.BYTE, true, 28, 12);
    if (shadow) gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 28, 20);
    else {
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 28, 16);
      gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 28, 20);
    }
    gl.drawElements(gl.TRIANGLES, n * 36, gl.UNSIGNED_SHORT, 0);
    R.draws++;
    R.tris += n * 12;
  }
  if (cull) gl.enable(gl.CULL_FACE);
}
