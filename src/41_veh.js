'use strict';
/* ===== (batch 161) REAL PHYSICS: the REAL PHYS switch (pause, CONTROLS page; ?np=1 / ?np=0 in the address too) =====
   With it off the car drives exactly as before. With it on the car is a sprung body on four wheels:
   - each wheel has its own spring and damper; the body heaves, pitches and rolls on them (nothing is faked: braking dips the nose, the gas squats the tail,
     a corner leans the body out, a bump or a kerb kicks one corner, a crest unloads the springs and the car flies when they have nothing left to push on);
   - each tyre grips by the weight on it (load-sensitive: a tyre with twice the weight gives a little less than twice the grip), so weight moved forward by
     the brakes gives the front more grip and the rear less, and an unloaded wheel (over a crest, a wheel in the air) has no grip at all;
   - the tyres slip at an angle and the grip peaks then falls away (a slide holds less than the peak), with a friction circle: a tyre that is braking
     or spinning under power has less left for turning;
   - drive goes to the car's own driven wheels (rear, front or all four) and is limited by their grip; the brakes share by the weight on each axle (no lock-up);
   - the stick asks for a turn rate (as before, assists included) and the front wheels steer to get it, as far as the tyres allow: past that the car runs wide
     or the tail steps out, and the steering can only counter so far.
   The drift pedal and a spin-out still use the arcade slide (blended in by how much the car is drifting), so drifting and its score feel as they did.
   Everything is per unit mass (forces are accelerations), in the game's own units (GRAV 24). vehSusp and vehTyres take any car's state and spec, so the
   other cars can use them too. */
const VEH = {on: false, P: null};
try {
  VEH.on = localStorage.getItem('racer.np') == '1';
  const q = new URLSearchParams(location.search).get('np');
  if (q) VEH.on = q == '1';
} catch (e) {}
function vehSet(v) {
  VEH.on = !!v;
  try {
    localStorage.setItem('racer.np', v ? '1' : '0');
  } catch (e) {}
  if (typeof C != 'undefined') C.pv = C.rv = 0;
}
/* EVERY MODEL ITS OWN (batch 161): the real-world figures of each traffic, police and racer vehicle (hp, kg, drive, top km/h, 0-100 s, best lateral g,
   braking from 100 km/h in m, wheelbase m, height m). The racers drive the roster's cars, so they use the roster's figures; the Close Call civilians their class's. */
const VFIG = {
  sedan: {hp: 200, kg: 1300, drive: 'FF', top: 210, t100: 8.0, lat: 0.85, brk: 40, wb: 2.75, H: 1.45},
  hatch: {hp: 120, kg: 1100, drive: 'FF', top: 185, t100: 10.5, lat: 0.82, brk: 41, wb: 2.5, H: 1.45},
  suv: {hp: 280, kg: 1900, drive: 'AWD', top: 200, t100: 7.5, lat: 0.78, brk: 42, wb: 2.85, H: 1.75},
  van: {hp: 180, kg: 2300, drive: 'FR', top: 165, t100: 12, lat: 0.7, brk: 46, wb: 3.3, H: 2.0},
  cop: {hp: 380, kg: 1600, drive: 'FR', top: 250, t100: 5.5, lat: 0.9, brk: 37, wb: 2.95, H: 1.45},
  bus: {hp: 300, kg: 12000, drive: 'FR', top: 100, t100: 30, lat: 0.5, brk: 60, wb: 6.0, H: 3.2},
  garbage: {hp: 330, kg: 14000, drive: 'FR', top: 90, t100: 35, lat: 0.45, brk: 65, wb: 4.5, H: 3.4},
  delivery: {hp: 200, kg: 3500, drive: 'FR', top: 130, t100: 16, lat: 0.6, brk: 52, wb: 3.7, H: 2.6},
  taxi: {hp: 250, kg: 1600, drive: 'FR', top: 200, t100: 8.5, lat: 0.82, brk: 40, wb: 2.9, H: 1.5},
  pickup: {hp: 400, kg: 2200, drive: 'FR', top: 180, t100: 7, lat: 0.75, brk: 44, wb: 3.5, H: 1.9},
  interceptor: {hp: 500, kg: 1700, drive: 'AWD', top: 290, t100: 4.2, lat: 1.0, brk: 35, wb: 2.8, H: 1.4},
  'police SUV': {hp: 450, kg: 2600, drive: 'AWD', top: 230, t100: 5.8, lat: 0.85, brk: 40, wb: 3.0, H: 1.85},
  'SWAT truck': {hp: 360, kg: 9000, drive: 'FR', top: 140, t100: 18, lat: 0.55, brk: 55, wb: 4.2, H: 2.9}
};
/* the figures of a traffic type (TTYPES entry): {real, spec} as the roster's cars have them */
function vehFigOf(t) {
  if (t.vfig) return t.vfig;
  let real = null,
    spec = {wb: 2.7, H: 1.45, L: t.hl * 2, W: t.hw * 2};
  if (t.rc && typeof RACER_POOL != 'undefined') {
    const p = RACER_POOL.find(q => q.id == t.rc);
    if (p) {
      real = p.def.real;
      spec = p.def.spec;
    }
  }
  if (!real && t.cc && typeof CC_DES != 'undefined' && CC_DES[t.cc] && t.civ) {
    const ty = CC_DES[t.cc].ty;
    real = Object.assign({}, CC_REAL[ty] || CC_REAL.sedan, {kg: t.m});
    spec = Object.assign(spec, {H: ty == 'suv' ? 1.75 : 1.4, wb: Math.max(2.4, t.hl * 1.2)});
  }
  if (!real) {
    const f = VFIG[t.n] || VFIG.sedan;
    real = f;
    spec = Object.assign(spec, {wb: f.wb, H: f.H});
  }
  real = Object.assign({}, real, {kg: t.m || real.kg});
  return (t.vfig = {real, spec});
}
/* the handling numbers a car of these figures gets (as carHandling makes them for your own car, without the upgrades) */
function vehHandOf(fig) {
  const r = fig.real,
    S = fig.spec,
    B = HND0,
    wb = S.wb || 2.45;
  const vm = r.top / (CAR_REF.top * 0.9 * (0.997 - 0.000286 * r.top)),
    ac = Math.pow(CAR_REF.t100 / r.t100, 0.8),
    gr = Math.pow(r.lat / CAR_REF.lat, 0.9),
    br = Math.pow(CAR_REF.brk / r.brk, 0.9);
  return {
    vmax: B.vmax * vm,
    vmaxG: B.vmaxG * Math.sqrt(vm),
    accel: B.accel * ac,
    accelLow: B.accelLow * Math.pow(ac, 0.8),
    aBase: B.aBase * gr,
    aAero: B.aAero * clamp(1 + (r.lat - CAR_REF.lat) * 2.2, 0.7, 2),
    brake: B.brake * br,
    rollK: clamp(Math.pow((S.H || 1.3) / 1.3, 1.3) * Math.pow(r.kg / 1500, 0.3), 0.55, 1.9),
    mass: r.kg,
    wb
  };
}
/* a traffic type's physics: handling and springs (cached on the type) */
function vehSpecType(t) {
  if (t.vp) return t.vp;
  const fig = vehFigOf(t),
    H = vehHandOf(fig),
    P = vehSpec(fig, H, {fo: t.hl * 0.6, ro: t.hl * 0.58, hw: t.hw * 0.76}) /* (batch 162) its own wheel positions, from its size */;
  P.H = H;
  return (t.vp = P);
}
/* the car's physical figures from its real ones (mass, wheelbase, drive layout, height) and its handling (grip, aero) */
function vehSpec(def, H, dims) {
  const r = def.real || {},
    S = def.spec || {},
    d = r.drive || 'FR',
    L = S.wb || 2.45;
  const wf = d == 'RR' ? 0.4 : d == 'MR' ? 0.43 : d == 'FF' || d == 'FWD' ? 0.61 : d == 'AWD' ? 0.46 : 0.52; /* weight on the front axle */
  const fs = clamp(1.85 / Math.sqrt(H.rollK || 1), 1.2, 2.1),
    w0 = 2 * Math.PI * fs,
    d0 = GRAV / (w0 * w0); /* spring rate: a supercar ~1.85 Hz, an SUV ~1.35 Hz; d0 = how far the springs sit compressed at rest */
  const h = clamp((S.H || 1.3) * 0.36, 0.36, 0.8),
    zeta = 0.34;
  const fo = dims ? dims.fo : CD.fo,
    ro = dims ? dims.ro : CD.ro,
    hw = dims ? dims.hw : CD.hw;
  const P = {
    fo: dims && fo,
    ro: dims && ro,
    hw: dims && hw /* (none for your car: it reads CD, which follows the car you drive) */,
    m: r.kg || 1500,
    L,
    wf,
    a: (L * fo) / (fo + ro),
    b: (L * ro) / (fo + ro) /* the car turns about its middle (where the game puts it); the weight split is in the springs */,
    e: wf * fo - (1 - wf) * ro /* CG ahead of the middle of the wheels (for the springs) */,
    drive: d == 'AWD' ? 1 : d == 'FF' || d == 'FWD' ? 2 : 0,
    d0,
    kf: (wf * GRAV) / (2 * d0),
    kr: ((1 - wf) * GRAV) / (2 * d0),
    cf: zeta * wf * w0,
    cr: zeta * (1 - wf) * w0,
    zf: (wf * GRAV) / 2,
    zr: ((1 - wf) * GRAV) / 2 /* each wheel's load at rest */,
    aF: 2.4 * ((wf * GRAV) / (2 * d0)),
    aR: 1.2 * (((1 - wf) * GRAV) / (2 * d0)) /* anti-roll bars: stiffer at the front, so the car pushes wide at the limit before the tail goes */,
    bs: d0 * 0.6 /* past this much compression the bump stops */,
    bmax: d0 * 1.25,
    h,
    hP: h * 0.5 /* how hard the gas and brakes pitch the body (anti-dive and anti-squat take the rest) */,
    hR: Math.min(h * 0.32, 0.2) /* and how hard a corner rolls it (the roll centre takes the rest; never enough to tip it over on its own) */,
    kp2: Math.pow((fo + ro) * 0.4, 2),
    kr2: Math.pow(hw * 0.85, 2),
    kz2: L * L * wf * (1 - wf) * 1.05 /* yaw inertia: about a*b */,
    ap: 0.105 /* the slip angle where a tyre grips most (rad) */,
    ls: 0.1 /* load sensitivity */,
    mux: 1.25 /* a tyre grips more along than across */
  };
  /* tyres sized to the weight on them, with the rear 15 % ahead of the front for its lever: a gentle push wide at the limit whatever the layout
     (the layout still shows in the traction, the brakes and the weight thrown about) */
  const X = 1 / (1 + (1.15 * P.a) / P.b);
  P.gF = X / wf;
  P.gR = (1 - X) / (1 - wf);
  return P;
}
const VLX = [-1, 1, -1, 1];
/* the springs. V: y, vy, pi (pitch, + nose up), pv, ro (roll, + right side up), rv, gp[4] (last ground), gd[4], F[4] (spring load), x[4] (clearance);
   g[4] = the ground under the wheels (front left, front right, rear left, rear right); aLon, aLat = the car's acceleration along and across (for the
   weight they throw onto the springs); dfB = the part of the aero load the body carries. */
function vehSusp(V, P, g, dt, aLon, aLat, spd, dfB) {
  const fo = P.fo || CD.fo,
    ro = P.ro || CD.ro,
    hw = P.hw || CD.hw,
    vm = 0.25 * spd + 2;
  /* the tyre and the wheel's own weight soften a sharp step (a kerb, a seam): the dampers see the ground's rise through a 15 ms filter */
  const kg = 1 - Math.exp(-dt / 0.015);
  for (let i = 0; i < 4; i++) {
    let d = (g[i] - V.gp[i]) / dt;
    d = d > vm ? vm : d < -vm ? -vm : d;
    V.gd[i] += (d - V.gd[i]) * kg;
    V.gp[i] = g[i];
  }
  let nc = 0;
  const n = 2,
    h = dt / n;
  for (let it = 0; it < n; it++) {
    let Fy = 0,
      Mp = 0,
      Mr = 0;
    nc = 0;
    for (let i = 0; i < 4; i++) {
      const lz = i < 2 ? fo : -ro,
        lx = VLX[i] * hw,
        k = i < 2 ? P.kf : P.kr,
        c = i < 2 ? P.cf : P.cr;
      const x = V.y + lz * V.pi + lx * V.ro - g[i],
        xd = V.vy + lz * V.pv + lx * V.rv - V.gd[i];
      let F = 0;
      if (x < P.d0) {
        F = k * (P.d0 - x) - c * xd;
        if (x < -P.bs) F += k * 7 * (-P.bs - x) - (xd < 0 ? 2.5 * c * xd : 0);
        if (F < 0) F = 0;
        nc++;
      }
      V.F[i] = F;
      V.x[i] = x;
      V.xd[i] = xd;
    }
    /* the anti-roll bars move load from the lighter side to the heavier one, on each axle with both wheels down */
    for (let ax = 0; ax < 4; ax += 2)
      if (V.F[ax] > 0 && V.F[ax + 1] > 0) {
        const t = (ax ? P.aR : P.aF) * (V.x[ax + 1] - V.x[ax]) * 0.5 + (ax ? P.cr : P.cf) * 1.6 * (V.xd[ax + 1] - V.xd[ax]) * 0.5; /* (with damping, so the roll settles) */
        V.F[ax] = Math.max(0, V.F[ax] + t);
        V.F[ax + 1] = Math.max(0, V.F[ax + 1] - t);
      }
    for (let i = 0; i < 4; i++) {
      const F = V.F[i],
        lz = i < 2 ? fo : -ro;
      Fy += F;
      Mp += F * (lz - P.e); /* (about the centre of mass, so gravity turns nothing and a car in the air keeps its spin) */
      Mr += F * VLX[i] * hw;
    }
    V.vy += (Fy - GRAV - dfB) * h;
    V.pv += ((Mp + aLon * P.hP) / P.kp2) * h;
    V.rv += ((Mr + aLat * P.hR) / P.kr2) * h;
    V.y += V.vy * h;
    V.pi += V.pv * h;
    V.ro += V.rv * h;
  }
  /* the body never sinks through the ground past the bump stops */
  let mn = 1e9,
    gv = 0;
  for (let i = 0; i < 4; i++) {
    const x = V.y + (i < 2 ? fo : -ro) * V.pi + VLX[i] * hw * V.ro - g[i];
    if (x < mn) {
      mn = x;
      gv = V.gd[i];
    }
  }
  if (mn < -P.bmax) {
    V.y += -P.bmax - mn;
    if (V.vy < gv) V.vy = gv;
  }
  V.nc = nc;
  V.clr = mn;
  return nc;
}
/* the tyre curve: 1 at the peak slip (x = 1), about 0.92 of it when sliding */
function vehMF(x) {
  return Math.sin(1.25 * Math.atan(3.08 * x));
}
const VT = {fx: 0, fy: 0, mz: 0, spin: 0, sat: 0, cF: 0, cR: 0};
/* the tyres: f, s = the body's velocity along and across (m/s), w = its turn rate, del = the front wheels' steer angle; aD = drive asked for (signed, along the car),
   aB = brakes asked for (>= 0); mu = grip; dfa = aero load per wheel. Out (per unit mass): VT.fx, VT.fy (along and across), VT.mz (turn acceleration). */
function vehTyres(V, P, f, s, w, del, aD, aB, mu, dfa, rK, kX) {
  const F = V.F;
  let cF = 0,
    cR = 0;
  for (let i = 0; i < 4; i++) {
    const z = F[i] + (F[i] > 0 ? dfa : 0),
      zs = i < 2 ? P.zf : P.zr;
    if (z <= 0) continue;
    const c = mu * z * Math.max(0.55, 1 - P.ls * (z / zs - 1));
    if (i < 2) cF += c;
    else cR += c;
  }
  cF *= P.gF;
  cR *= P.gR * (rK == null ? 1 : rK); /* (batch 165) rK: the rear tyres knocked loose by a hit (other drivers' cars) */
  /* (batch 168) LAUNCH GRIP: pulling away (below ~18 mph) the driven tyres hold up to 40 % more drive before they spin, so a dead stop on a steep hill is not a
     wheelspin while the weight is still coming onto them; the braking and the cornering grip are not changed */
  const kL = (1 + 0.4 * (1 - sstep(2, 8, Math.abs(f)))) * (kX || 1) /* (and kX: the drive grip on grass, see vehPlayerPlanar) */,
    lF = P.mux * cF,
    lR = P.mux * cR;
  const dF = P.drive == 2 ? 1 : P.drive == 1 ? 0.42 : 0;
  let xF = aD * dF,
    xR = aD * (1 - dF);
  VT.spin = 0;
  /* TRACTION CONTROL: the drive is held back on an axle that is already busy turning (so the car keeps its grip in a corner and pulls out of it as the turn eases) */
  /* (batch 168) owner: pulling away was far too slow with the wheels turned, and a hill from a dead stop impossible: at low speed the slip angles read huge
     (nothing is really sliding: the car follows its wheels), so the cut now fades in from 9 to 31 mph and never takes more than ~55 % of the drive */
  const tk = sstep(4, 14, Math.abs(f)),
    uF = (V.uF || 0) * tk,
    uR = (V.uR || 0) * tk,
    kF = Math.sqrt(Math.max(0.2, 1 - uF * uF)),
    kR = Math.sqrt(Math.max(0.2, 1 - uR * uR));
  if (Math.abs(xR) > 0.92 * kL * lR * kR && Math.abs(xR) <= 0.92 * kL * lR) xR = Math.sign(xR) * 0.92 * kL * lR * kR;
  if (Math.abs(xF) > 0.92 * kL * lF * kF && Math.abs(xF) <= 0.92 * kL * lF) xF = Math.sign(xF) * 0.92 * kL * lF * kF;
  {
    const t = 0.92 * kL * lR * kR;
    if (Math.abs(xR) > t) {
      VT.spin = (Math.abs(xR) - t) / (t + 1);
      xR = Math.sign(xR) * t;
    }
    const t2 = 0.92 * kL * lF * kF;
    if (Math.abs(xF) > t2) {
      VT.spin = Math.max(VT.spin, (Math.abs(xF) - t2) / (t2 + 1));
      xF = Math.sign(xF) * t2;
    }
  }
  if (aB > 0) {
    const ct = cF + cR + 1e-6,
      sg = f >= 0 ? 1 : -1,
      kb = Math.min(1, Math.abs(f) / 1.5);
    xF -= sg * kb * Math.min((aB * cF) / ct, 0.88 * lF * Math.max(0.5, kF));
    xR -= sg * kb * Math.min((aB * cR) / ct, 0.88 * lR * Math.max(0.5, kR)); /* (and the brakes leave a turning tyre some grip) */
    xF = clamp(xF, -0.95 * lF, 0.95 * lF);
    xR = clamp(xR, -0.95 * lR, 0.95 * lR);
  }
  /* friction circle: what is left for turning */
  const qF = lF > 0 ? xF / (lF * kL) : 0 /* (batch 168: against the same drive grip the launch and grass allow, or a driven axle had no grip left to turn) */,
    qR = lR > 0 ? xR / (lR * kL) : 0;
  const yF = cF * Math.sqrt(Math.max(0, 1 - qF * qF)) * (1 - 0.5 * Math.min(1, VT.spin * 2 * (dF > 0 ? 1 : 0))),
    yR = cR * Math.sqrt(Math.max(0, 1 - qR * qR)) * (1 - 0.6 * Math.min(1, VT.spin * 2 * (dF < 1 ? 1 : 0)));
  const cd = Math.cos(del),
    sd = Math.sin(del),
    vfl = s + w * P.a,
    vrl = s - w * P.b,
    wl = -f * sd + vfl * cd,
    wn = f * cd + vfl * sd;
  const aF = Math.atan2(wl, Math.abs(wn) + 0.5),
    aR = Math.atan2(vrl, Math.abs(f) + 0.5);
  const mF = vehMF(aF / P.ap),
    mR = vehMF(aR / P.ap),
    yWF = -yF * mF,
    yWR = -yR * mR;
  V.uF = Math.min(1, Math.abs(mF) * 1.05);
  V.uR = Math.min(1, Math.abs(mR) * 1.05);
  const fyF = xF * sd + yWF * cd;
  VT.fx = xF * cd - yWF * sd + xR;
  VT.fy = fyF + yWR;
  VT.mz = (P.a * fyF - P.b * yWR) / P.kz2;
  VT.sat = Math.max(Math.abs(aF), Math.abs(aR)) / P.ap;
  VT.aF = aF;
  VT.aR = aR;
  VT.cF = cF;
  VT.cR = cR;
}
/* the wheels are drawn where the springs put them: down on the road under a raised corner, up into the arch under a loaded one (w 0 front / 1 rear, sd -1 left / 1 right) */
function vehWheelDrop(w, sd) {
  if (!VEH.on || !NP.V || PHYS.classic || (typeof TUM != 'undefined' && TUM.on)) return 0;
  const x = NP.V.x[(w ? 2 : 0) + (sd > 0 ? 1 : 0)];
  return x > 0.22 ? -0.22 : x < -0.2 ? 0.2 : -x;
}
/* ---- the player's car ---- */
const NP = {wt: 0, ad: 0, ab: 0, ar: 0, f: 0, s: 0, del: 0, V: null, kx: 1};
function vehV() {
  if (!NP.V) NP.V = {y: 0, vy: 0, pi: 0, pv: 0, ro: 0, rv: 0, gp: [0, 0, 0, 0], gd: [0, 0, 0, 0], F: [0, 0, 0, 0], x: [0, 0, 0, 0], xd: [0, 0, 0, 0], nc: 0, lx: 1e9, lz: 1e9};
  return NP.V;
}
/* the vertical step (in place of the arcade "sticks to the road"): springs, take-off, landing. f, s come back in NP.f, NP.s (a landing on a slope changes them). */
function vehPlayerVert(dt, g, gy, slope, mr, m2, f, s) {
  const V = vehV(),
    P = VEH.P;
  NP.f = f;
  NP.s = s;
  if (!P) return;
  /* (a wheel over the edge of a raised road reads the ground far below: the gradient used for a landing is kept sane) */
  slope = clamp(slope, -0.45, 0.45);
  mr = clamp(mr, -0.35, 0.35);
  m2 = 1 + slope * slope + mr * mr;
  /* teleported (placed, respawned, out of a tumble): start the springs at rest */
  if (Math.abs(C.x - V.lx) + Math.abs(C.z - V.lz) > 8 || Math.abs(C.y - V.y) > 1.5) {
    for (let i = 0; i < 4; i++) {
      V.gp[i] = g[i];
      V.gd[i] = 0;
    }
    C.pv = C.rv = 0;
  }
  V.y = C.y;
  V.vy = C.vy;
  V.pi = C.pitch;
  V.ro = C.roll;
  V.pv = C.pv || 0;
  V.rv = C.rv || 0;
  const wasGr = C.grounded,
    vy0 = C.vy,
    af = Math.abs(f);
  const mu = HND.aBase / GRAV,
    dfa = (HND.aAero / mu) * (f * f + s * s);
  /* TOUCHDOWN: a landing is mostly plastic (tyres, dampers and bump stops eat it): of the speed into the ground only 2.5 m/s is left for the springs to show,
     and the body's spin is mostly stopped as the wheels meet the road (without this a car landing on the face of the next hump would be thrown back into the air) */
  let lnd = false;
  if (!wasGr) {
    let mn = 1e9;
    for (let i = 0; i < 4; i++) mn = Math.min(mn, V.y + (i < 2 ? CD.fo : -CD.ro) * V.pi + VLX[i] * CD.hw * V.ro - g[i]);
    if (mn < P.d0) {
      lnd = true;
      const nrm = Math.sqrt(m2),
        vG = slope * f + mr * s,
        vn = (vy0 - vG) / nrm;
      if (vn < -2.5) V.vy = vG - 2.5 * nrm;
      const tp = Math.atan2((g[0] + g[1] - g[2] - g[3]) * 0.5, CD.fo + CD.ro),
        tr = Math.atan2((g[1] + g[3] - g[0] - g[2]) * 0.5, CD.hw * 2);
      V.pi += (clamp(tp, -0.45, 0.45) - V.pi) * 0.5;
      V.ro += (clamp(tr, -0.35, 0.35) - V.ro) * 0.5;
      V.pv *= 0.25;
      V.rv *= 0.25;
    }
  }
  vehSusp(V, P, g, dt, clamp(C.ax || 0, -40, 30), clamp(C.ay || 0, -60, 60), C.speed, dfa * 0.25);
  NP.dfa = dfa * 0.25 * 0.75; /* aero load per wheel (the body carries a quarter of it on the springs, the rest goes straight to the tyres) */
  const gr = V.nc > 0 || V.clr < P.d0 + 0.05;
  /* on the ground the body turns with the ground, give or take 1.2 rad/s of pitch and 1.5 of roll: a kerb or the face of a hump kicks it, it does not throw it end over end */
  {
    const tp = clamp(Math.atan2((g[0] + g[1] - g[2] - g[3]) * 0.5, CD.fo + CD.ro), -0.45, 0.45),
      tr = clamp(Math.atan2((g[1] + g[3] - g[0] - g[2]) * 0.5, CD.hw * 2), -0.35, 0.35),
      gp = V.tp == null ? 0 : clamp((tp - V.tp) / dt, -3, 3),
      grr = V.tr == null ? 0 : clamp((tr - V.tr) / dt, -3, 3);
    V.tp = tp;
    V.tr = tr;
    if (gr) {
      V.pv = clamp(V.pv, gp - 1.2, gp + 1.2);
      V.rv = clamp(V.rv, grr - 1.5, grr + 1.5);
    }
  }
  if (!gr) {
    /* in the air: the body slowly lines up with its arc and levels its roll (as the arcade car did) */
    const tp = Math.atan2(C.vy, Math.max(8, af)) * 0.8;
    V.pv += ((tp - V.pi) * 5 - V.pv * 1.5) * dt;
    V.rv += (-V.ro * 5 - V.rv * 1.5) * dt;
  }
  V.pi = clamp(V.pi, -1.2, 1.2);
  V.ro = clamp(V.ro, -1.2, 1.2);
  C.y = V.y;
  C.vy = clamp(V.vy, -60, 60);
  C.pitch = V.pi;
  C.roll = V.ro;
  C.pv = V.pv;
  C.rv = V.rv;
  V.lx = C.x;
  V.lz = C.z;
  if (gr && !wasGr) {
    /* LANDING (as the arcade car: the part of the fall along a slope becomes speed; sound, damage and the jump record) */
    const nrm = Math.sqrt(m2),
      vn = (vy0 - (slope * f + mr * s)) / nrm,
      imp = vn < 0 ? -vn : 0;
    if (imp > 0) {
      f += (vn * slope) / nrm;
      s += (vn * mr) / nrm;
      C.hit = Math.max(C.hit, imp * 0.5);
      if (C.air > 0.25 && typeof sfxLand == 'function') sfxLand(imp);
      if (C.rf) trRoofLand(C.rf, imp, null);
      if (imp > 6) impactAdd(2, imp, 0, 0, C.x, C.z, 0, 0);
      if (imp > 5) C.shake = Math.min(1, C.shake + imp * 0.04);
    }
    if (C.air > C.airMax) C.airMax = C.air;
    if (C.air > 0.4) C.jump = {t: C.t, air: C.air, d: Math.hypot(C.x - C.jx, C.z - C.jz)};
    C.air = 0;
  }
  if (gr) C.air = 0;
  else C.air += dt;
  if (wasGr && !gr) {
    C.jx = C.x;
    C.jz = C.z;
  }
  C.grounded = gr ? 1 : 0;
  C.gs = C.gsp = C.gf = gy;
  C.kv = 0;
  C.liftT = 0;
  NP.f = f;
  NP.s = s;
}
/* the planar step on the ground: f, s, w in, NP.f, NP.s, NP.w out. Uses NP.wt (the turn rate the stick and the assists ask for), NP.ad / ab / ar
   (drive, brakes and the rest: drag, hills, grass) from the arcade code, and the grip (mu, already times the surface and flat tyres). */
function vehPlayerPlanar(dt, f, s, w, mu, camber) {
  const V = vehV(),
    P = VEH.P,
    L = P.L;
  const n = 2,
    h = dt / n;
  for (let it = 0; it < n; it++) {
    const v = Math.hypot(f, s),
      vv = Math.max(Math.abs(f), 3) * (f < 0 ? -1 : 1);
    /* steer to get the asked-for turn rate: the geometric angle plus a correction for what the tyres are not giving (this is also the counter-steer) */
    let del = Math.atan((L * NP.wt) / vv) + (0.85 * (NP.wt - w) * L) / Math.max(v, 4) * (f < 0 ? -1 : 1);
    const dm = lerp(0.62, 0.16, sstep(4, 55, v));
    del = del > dm ? dm : del < -dm ? -dm : del;
    /* STABILITY CONTROL: the car turning faster than asked (the tail going) is caught by braking a wheel: a yaw moment against it and a little less drive */
    const e = w - NP.wt,
      tol = 0.04 + 0.08 * Math.abs(NP.wt),
      ex = e * w > 0 || Math.abs(NP.wt) < 0.05 ? Math.max(0, Math.abs(e) - tol) : 0,
      esc = Math.min(1, ex * 2) * sstep(5, 12, v);
    vehTyres(V, P, f, s, w, del, NP.ad * (1 - 0.6 * esc), NP.ab, mu, NP.dfa, null, NP.kx);
    const kd = sstep(3, 9, v);
    let fN = f + (VT.fx + (NP.adN || 0) + NP.ar - 3 * esc * (f > 0 ? 1 : -1)) * h,
      sN = s + (VT.fy - camber) * h,
      wN = w + (VT.mz - Math.sign(e) * ex * 22 * sstep(5, 12, v)) * h;
    NP.esc = esc;
    if (kd < 1) {
      /* slow: the tail follows the nose (a kinematic car), but the tyres can only pull the car round as hard as they grip, so a wall or a rail pushing
         on it can still slide it sideways */
      const wK = (f * Math.tan(del)) / L,
        mx = (VT.cF + VT.cR) * h,
        sK = clamp(wK * P.b, s - mx, s + mx);
      wN = lerp(wK, wN, kd);
      sN = lerp(sK, sN, kd);
    }
    f = fN;
    s = sN;
    w = wN;
    NP.del = del;
  }
  NP.f = f;
  NP.s = s;
  NP.w = w;
}
/* ---- (batch 162) THE OTHER DRIVERS' CARS: racers and police cars drive on the same tyres, springs, traction control and stability control as yours, each with its own
   car's figures (weight, layout, wheelbase, height). The driver (racerStep, copFree) works out the turn rate it wants (wt) and how hard it presses the gas or the
   brakes (aCmd, m/s2, + gas, - brakes), as you do with the stick and the pedals; the tyres decide what the car really does: asked for more than they grip, it runs
   wide, slides or stops later than it meant to. c.nv holds its springs and slide (s: sideways speed, w: turn rate). ---- */
function vehAIV(c) {
  return c.nv || (c.nv = {y: 0, vy: 0, pi: 0, pv: 0, ro: 0, rv: 0, gp: [0, 0, 0, 0], gd: [0, 0, 0, 0], F: [0, 0, 0, 0], x: [0, 0, 0, 0], xd: [0, 0, 0, 0], nc: 4, uF: 0, uR: 0, s: 0, w: 0, ax: 0, ay: 0});
}
const _vg0 = [0, 0, 0, 0],
  VA = {f: 0, s: 0, w: 0};
/* mu: the car's grip (g); aero: its extra grip per (m/s)^2. Out: VA.f (speed along the nose), VA.s, VA.w; c.nv.pi, c.nv.ro: the body's pitch and roll on its springs */
function vehAIStep(c, dt, wt, aCmd, mu, aero) {
  const P = vehSpecType(TTYPES[c.type]),
    V = vehAIV(c),
    L = P.L,
    n = 2,
    h = dt / n;
  let f = c.v,
    s = V.s,
    w = V.w;
  if (!V.F[0] && !V.F[2]) {
    V.F[0] = V.F[1] = P.zf;
    V.F[2] = V.F[3] = P.zr;
  }
  const f0 = f,
    dfa = (aero / Math.max(0.2, mu)) * (f * f + s * s),
    aD = aCmd > 0 ? aCmd : 0,
    aB = aCmd < 0 ? -aCmd : 0;
  let esc = 0;
  /* (batch 165) KNOCKED LOOSE by a hit: for a moment the driver cannot catch it (no stability control, the steering goes with the slide, off the gas) and the
     rear tyres hold less, more so after a hit on a back corner (c.pitT): the tyres, not a script, decide whether it spins */
  const lk = c.loose > 0 ? Math.min(1, c.loose / 0.8) : 0,
    rK = 1 - (c.pitT > 0 ? 0.6 : 0.3) * lk,
    gK = 1 - 0.45 * lk; /* (all four skip for a moment after the impact: a side slam carries it across the road) */
  for (let it = 0; it < n; it++) {
    const v = Math.hypot(f, s),
      vv = Math.max(Math.abs(f), 3) * (f < 0 ? -1 : 1);
    const wq = lk ? lerp(wt, w, 0.85 * lk) : wt;
    let del = Math.atan((L * wq) / vv) + ((0.85 * (wq - w) * L) / Math.max(v, 4)) * (f < 0 ? -1 : 1);
    const dm = lerp(0.62, 0.16, sstep(4, 55, v));
    del = del > dm ? dm : del < -dm ? -dm : del;
    const e = w - wq,
      tol = 0.04 + 0.08 * Math.abs(wq),
      ex = e * w > 0 || Math.abs(wq) < 0.05 ? Math.max(0, Math.abs(e) - tol) : 0;
    esc = Math.min(1, ex * 2) * sstep(5, 12, v) * (1 - lk);
    vehTyres(V, P, f, s, w, del, aD * (1 - 0.6 * esc) * (1 - 0.7 * lk), aB * (1 - 0.7 * lk), mu * gK, dfa * 0.1875, rK);
    const kd = Math.max(sstep(3, 9, v), lk * sstep(1, 3, v)); /* (a car knocked loose slides on, even slowly) */
    let fN = f + (VT.fx - 3 * esc * (f > 0 ? 1 : -1)) * h,
      sN = s + VT.fy * h,
      wN = w + (VT.mz - Math.sign(e) * ex * 22 * sstep(5, 12, v) * (1 - lk)) * h;
    if (kd < 1) {
      const wK = (f * Math.tan(del)) / L,
        mx = (VT.cF + VT.cR) * h,
        sK = clamp(wK * P.b, s - mx, s + mx);
      wN = lerp(wK, wN, kd);
      sN = lerp(sK, sN, kd);
    }
    /* (no reversing on the tyres: the drivers' own reverse handles that) */
    if (fN < 0 && f >= 0 && aD <= 0) fN = 0;
    f = fN;
    s = sN;
    w = wN;
  }
  /* the body on its springs, thrown about by what the tyres just did */
  V.ax += ((f - f0) / dt - V.ax) * Math.min(1, dt * 6);
  V.ay += (w * f - V.ay) * Math.min(1, dt * 12);
  vehSusp(V, P, _vg0, dt, clamp(V.ax, -40, 30), clamp(V.ay, -60, 60), Math.abs(f), dfa * 0.25);
  V.y = clamp(V.y, -0.3, 0.3);
  V.pi = clamp(V.pi, -0.12, 0.12);
  V.ro = clamp(V.ro, -0.14, 0.14);
  V.s = s;
  V.w = w;
  V.esc = esc;
  VA.f = f;
  VA.s = s;
  VA.w = w;
}
/* back to the world: its velocity is along its nose plus the slide across it (a car on the limit travels a little outside where it points) */
function vehAIMove(c, dt) {
  const V = c.nv,
    sy = Math.sin(c.yaw),
    cy = Math.cos(c.yaw);
  c.vx = sy * c.v + cy * V.s;
  c.vz = -cy * c.v + sy * V.s;
  c.x += c.vx * dt;
  c.z += c.vz * dt;
}
/* the body's pitch and roll on its springs, drawn on top of the ground's (c.nvP, c.nvR: added where the car is drawn) */
function vehAIBody(c) {
  const V = c.nv,
    on = V && VEH.on && c.state == 3 && !c.air && !(c.spinT > 0);
  c.nvP = on ? V.pi : 0;
  c.nvR = on ? V.ro : 0; /* (+ nose up, + right side up: as yours) */
}
/* a car leaving the tyre model (a spin, a jump, reversing, a reset): nothing carried over */
function vehAIReset(c) {
  const V = c.nv;
  if (!V) return;
  V.s = V.w = V.pv = V.rv = V.vy = V.ax = V.ay = 0;
}
/* (batch 162) a traffic car near you (within 80 m): its body rides its springs too (it dips when it brakes, squats when it pulls away, leans in a bend), from
   the speed and turn its lane gives it; further away it keeps the plain look (cheaper) */
function vehTrafficBody(c, dt, v, om) {
  if (!VEH.on || (c.x - C.x) * (c.x - C.x) + (c.z - C.z) * (c.z - C.z) > 6400) {
    if (c.nv) {
      c.nv = null;
      c.nvP = c.nvR = 0;
    }
    return 0;
  }
  const P = vehSpecType(TTYPES[c.type]),
    nw = !c.nv,
    V = vehAIV(c);
  if (nw) {
    V.F[0] = V.F[1] = P.zf;
    V.F[2] = V.F[3] = P.zr;
    V.lv = v;
  }
  V.ax += ((v - V.lv) / dt - V.ax) * Math.min(1, dt * 6);
  V.lv = v;
  V.ay += (om * v - V.ay) * Math.min(1, dt * 12);
  vehSusp(V, P, _vg0, dt, clamp(V.ax, -40, 30), clamp(V.ay, -60, 60), v, 0);
  V.y = clamp(V.y, -0.3, 0.3);
  c.nvP = V.pi = clamp(V.pi, -0.12, 0.12);
  c.nvR = V.ro = clamp(V.ro, -0.14, 0.14);
  return 1;
}
/* (batch 165) BURNOUT HITS (REAL PHYS): a hit on a racer or a police car leaves it with the speed, slide and spin the impact really gave it (the crash
   solver's rigid bodies: mass, inertia, where it was struck), and its tyres take it from there. f: its speed along its nose after the hit (the caller's floor
   kept); B: the body after the impact. pit: struck on a back corner from the side. */
function vehAIHit(c, B, f, pit, k) {
  const V = vehAIV(c),
    sy = Math.sin(c.yaw),
    cy = Math.cos(c.yaw);
  if (!V.F[0] && !V.F[2]) {
    const P = vehSpecType(TTYPES[c.type]);
    V.F[0] = V.F[1] = P.zf;
    V.F[2] = V.F[3] = P.zr;
  }
  c.v = Math.max(-6, f);
  V.s = clamp(B.vx * cy + B.vz * sy, -25, 25);
  V.w = clamp(B.om, -6, 6);
  if (pit) {
    c.pitT = 1.4;
    V.w += Math.sign(B.om || 1) * Math.min(2.5, 0.8 + k * 0.08); /* a back corner struck from the side: the tail goes */
  }
  c.loose = Math.max(c.loose || 0, Math.min(1.6, 0.25 + k * 0.05 + (pit ? 0.6 : 0)));
  c.kx = c.kz = c.ks = 0;
}
/* knocks given the old way (a nudge sideways, a slew) become the car's own slide and spin under REAL PHYS */
function vehAIAbsorb(c) {
  if (!(c.kx || c.kz || c.ks)) return;
  const V = vehAIV(c),
    sy = Math.sin(c.yaw),
    cy = Math.cos(c.yaw),
    kx = c.kx || 0,
    kz = c.kz || 0;
  c.v += kx * sy - kz * cy;
  V.s += kx * cy + kz * sy;
  V.w += c.ks || 0;
  c.kx = c.kz = c.ks = 0;
}
