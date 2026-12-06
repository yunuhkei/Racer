'use strict';
/* ===== DESTRUCTIBLE BUILDINGS (batch 101): drive into a building fast enough and it comes down =====
   Every town and city building that has a collider from the city builder (22_build5_city.js: reg with its ground height) can be knocked down. The car has to hit it hard: a
   small house goes at about 40 mph, a 30 m block at about 60 mph, an 80 m tower takes about 100 mph (nitro). Then:
   - its collider goes (and the colliders of anything standing on its footprint, like the tower on a podium), so the car ploughs on through, losing a quarter of its speed;
   - it collapses: up to 12 fallen buildings at once are sent to the building shader (uDA / uDB, DCOL in 10_gl.js), which squashes every vertex inside the footprint down into a
     rough rubble pile over 2.4 s with a shake, darkening it with dust; the shadow pass does the same, so its shadow goes too;
   - a cloud of dust rolls out, chunks fly, a heavy crash plays, the camera shakes, and it pays a little cash (+$150 a building, more for tall ones);
   - buildings touching it (a terrace, shops wall to wall) come down a moment later too, up to 4 of them.
   When all 12 slots are used, the fallen building furthest from the car stands up again (it is out of sight by then). Nothing is saved. */
const WRECK = {
  D: [] /* per COLO index of a destructible building: its ground height */,
  I: [] /* those COLO indices */,
  S: [] /* the fallen ones: {j, t0, top, gone: [indices whose collider was taken], x, z} */,
  A: new Float32Array(48),
  B: new Float32Array(48),
  q: [] /* chained collapses waiting: [j, time] */,
  n: 0,
  cool: 0
};
function wreckReg(j, gy) {
  if (WRECK.D[j] === undefined) WRECK.I.push(j);
  WRECK.D[j] = gy;
}
/* the box of collider j, grown by g: [cx, cz, hx, hz, cs, sn] */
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
const wreckDown = j => WRECK.S.some(s => s.j === j || s.gone.includes(j));
/* the car has hit destructible collider j with speed sp (m/s) of which vi into the wall: true if it came down (the car goes on through) */
function wreckHit(j, vi, sp) {
  const gy = WRECK.D[j],
    top = QH.CO[j * 7 + 6];
  if (gy === undefined || top < gy) return false;
  const h = top - gy,
    thr = 16 + Math.min(h, 80) * 0.35;
  if (sp < thr || vi < thr * 0.45) return false;
  wreckFall(j, true);
  /* the car keeps going, a bit slower and shaken */
  C.vx *= 0.76;
  C.vz *= 0.76;
  C.shake = 1;
  if (typeof sfxHit == 'function') sfxHit(1);
  if (typeof sfxThump == 'function') sfxThump(1);
  return true;
}
function wreckFall(j, main) {
  if (wreckDown(j)) return;
  const b = _wb(j),
    gy = WRECK.D[j],
    top = QH.CO[j * 7 + 6];
  /* a free slot, or the fallen building furthest from the car stands up again */
  let si = -1;
  if (WRECK.S.length < 12) si = WRECK.S.length;
  else {
    let bd = -1;
    WRECK.S.forEach((s, k) => {
      const d = Math.hypot(s.x - C.x, s.z - C.z);
      if (d > bd) {
        bd = d;
        si = k;
      }
    });
    for (const g of WRECK.S[si].gone) QH.CO[g * 7 + 6] = WRECK.S[si].tops[WRECK.S[si].gone.indexOf(g)];
  }
  /* what goes with it: its own collider and those standing inside its footprint; what touches it falls next */
  const gone = [j],
    tops = [top];
  for (const k of WRECK.I) {
    if (k === j || wreckDown(k)) continue;
    const o = k * 7;
    if (Math.abs(QH.CO[o] - b[0]) > 200 || Math.abs(QH.CO[o + 1] - b[1]) > 200) continue;
    const c = _wb(k),
      dx = c[0] - b[0],
      dz = c[1] - b[1],
      lx = dx * b[4] + dz * b[5],
      lz = -dx * b[5] + dz * b[4];
    if (Math.abs(lx) < b[2] && Math.abs(lz) < b[3]) {
      gone.push(k);
      tops.push(QH.CO[o + 6]);
    } else if (main && WRECK.q.length < 4 && wreckOverlap(b, c, 0.8)) WRECK.q.push([k, R.time + 0.35 + WRECK.q.length * 0.3]);
  }
  for (const g of gone) QH.CO[g * 7 + 6] = gy - 60;
  /* how far round the footprint the collapse reaches: the cornice, signs and fire escapes stick out up to ~1.5 m; less if another standing building is that close */
  let m = 1.6;
  for (const k of WRECK.I) {
    if (gone.includes(k) || WRECK.q.some(q => q[0] === k)) continue;
    const o = k * 7;
    if (Math.abs(QH.CO[o] - b[0]) > 150 || Math.abs(QH.CO[o + 1] - b[1]) > 150) continue;
    while (m > 0.1 && wreckOverlap(b, _wb(k), m)) m -= 0.3;
  }
  const s = {j, t0: R.time, top, gone, tops, x: b[0], z: b[1], m: Math.max(0.05, m)};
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
  WRECK.n = WRECK.S.length;
  /* dust rolling out from the base and up the falling walls, and chunks thrown */
  const h = top - gy,
    rr = Math.hypot(b[2], b[3]),
    nd = Math.min(80, 34 + rr * 1.4 + h * 0.3);
  for (let k = 0; k < nd; k++) {
    const sm = smokeNew(),
      a = Math.random() * TAU,
      e = Math.random(),
      up = Math.random() < 0.4;
    sm.x = b[0] + Math.cos(a) * rr * (0.4 + 0.7 * e);
    sm.z = b[1] + Math.sin(a) * rr * (0.4 + 0.7 * e);
    sm.y = gy + (up ? Math.random() * Math.min(h, 30) : 1 + Math.random() * 3);
    const v = 4 + Math.random() * 7;
    sm.vx = Math.cos(a) * v;
    sm.vz = Math.sin(a) * v;
    sm.vy = up ? -2 - Math.random() * 3 : 0.6 + Math.random() * 1.5;
    sm.age = -Math.random() * (up ? 1.2 : 0.4);
    sm.life = 3.5 + Math.random() * 3;
    sm.k = 0;
    sm.dark = 0;
    sm.fire = 0;
    sm.gv = 0;
    sm.dust = 1;
    sm.sz = 2.6 + Math.random() * 2.8 + Math.min(4, h * 0.05);
    sm.a = 0.75 + Math.random() * 0.25;
  }
  const nc = main ? 22 : 10;
  for (let k = 0; k < nc; k++) {
    const sm = smokeNew(),
      a = Math.random() * TAU,
      v = 5 + Math.random() * 9;
    sm.x = main ? C.x + Math.sin(C.yaw) * 2 : b[0];
    sm.z = main ? C.z - Math.cos(C.yaw) * 2 : b[1];
    sm.y = (main ? C.y : gy) + 1 + Math.random() * 3;
    sm.vx = Math.cos(a) * v + (main ? C.vx * 0.5 : 0);
    sm.vz = Math.sin(a) * v + (main ? C.vz * 0.5 : 0);
    sm.vy = 3 + Math.random() * 7;
    sm.age = 0;
    sm.life = 1.4 + Math.random() * 1.2;
    sm.k = 0;
    sm.dark = 0;
    sm.fire = 0;
    sm.dust = 0;
    sm.gv = 1;
    sm.gy = gy + 1.5;
    sm.sz = 0.18 + Math.random() * 0.35;
    sm.a = 1;
  }
  if (main) {
    const pay = Math.round(150 + Math.min(h, 120) * 6);
    if (typeof ECON != 'undefined') ECON.add(pay);
    if (typeof safeToast == 'function') safeToast('BUILDING DOWN  +$' + pay, 2.2);
    BOOT.wrecked = (BOOT.wrecked || 0) + 1;
  } else if (typeof sfxThump == 'function') sfxThump(0.8);
}
/* each frame: the chained collapses that are due */
function wreckUpdate() {
  for (let k = WRECK.q.length - 1; k >= 0; k--)
    if (R.time >= WRECK.q[k][1]) {
      const j = WRECK.q[k][0];
      WRECK.q.splice(k, 1);
      wreckFall(j, false);
    }
}
/* the uniforms of the program p (the building shader or its shadow pass) */
function wreckU(P) {
  const gl = G.gl;
  if (!P.u.uDN) return;
  gl.uniform1f(P.u.uDN, WRECK.n);
  if (!WRECK.n) return;
  gl.uniform1f(P.u.uDT, R.time);
  gl.uniform4fv(P.u.uDA, WRECK.A);
  gl.uniform4fv(P.u.uDB, WRECK.B);
}
