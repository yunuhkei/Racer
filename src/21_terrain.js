'use strict';
/* ===== heightmap generation, road carving, ground colours, height queries ===== */
const CUT_SLOPE = 0.36;
const RAILS = true; /* metal guard rails: along the divided highways (open at every junction and garage), wherever the ground falls away beside a road, and on bridges */
const RAIL_IN = RSH - 0.47; /* the rail's inner face, metres beyond the edge of the asphalt (the shoulder stays drivable) */
function hmIdx(x, z) {
  return [(x + W.half) / W.T, (z + W.half) / W.T];
}
/* bilinear terrain height at a world position */
function terrainH(x, z) {
  const N = W.N;
  let gx = (x + W.half) / W.T,
    gz = (z + W.half) / W.T;
  gx = clamp(gx, 0, N - 1.001);
  gz = clamp(gz, 0, N - 1.001);
  const i = gx | 0,
    j = gz | 0,
    fx = gx - i,
    fz = gz - j,
    h = W.hm,
    o = j * N + i;
  return (h[o] * (1 - fx) + h[o + 1] * fx) * (1 - fz) + (h[o + N] * (1 - fx) + h[o + N + 1] * fx) * fz;
}
function terrainSlope(x, z) {
  const e = 3;
  return Math.hypot(terrainH(x + e, z) - terrainH(x - e, z), terrainH(x, z + e) - terrainH(x, z - e)) / (2 * e);
}
async function genHeight(prog) {
  const N = W.N,
    T = W.T,
    half = W.half,
    NC = N / 2 + 1,
    C = new Float32Array(NC * NC);
  for (let j = 0; j < NC; j++) {
    const z = -half + j * T * 2;
    for (let i = 0; i < NC; i++) C[j * NC + i] = baseH(-half + i * T * 2, z);
    if ((j & 31) == 31) {
      prog && prog(j / NC);
      {
        const y = yieldSoon();
        if (y) await y;
      }
    }
  }
  const hm = (W.hm = new Float32Array(N * N));
  for (let j = 0; j < N; j++) {
    const gj = j / 2,
      j0 = Math.min(gj | 0, NC - 2),
      fj = gj - j0;
    for (let i = 0; i < N; i++) {
      const gi = i / 2,
        i0 = Math.min(gi | 0, NC - 2),
        fi = gi - i0,
        o = j0 * NC + i0;
      hm[j * N + i] = (C[o] * (1 - fi) + C[o + 1] * fi) * (1 - fj) + (C[o + NC] * (1 - fi) + C[o + NC + 1] * fi) * fj;
    }
  }
}
/* flatten terrain around every road (not under bridges), with cut/fill banks; returns the distance-beyond-road field */
async function carveRoads(prog) {
  const N = W.N,
    T = W.T,
    half = W.half,
    hm = W.hm,
    D = new Float32Array(N * N).fill(1e9),
    Yr = new Float32Array(N * N),
    PV = new Float32Array(N * N).fill(1e9);
  for (let ri = 0; ri < ROADS.length; ri++) {
    const r = ROADS[ri],
      n = r.n,
      cnt = r.closed ? n : n - 1;
    for (let i = 0; i < cnt; i++) {
      const b = (i + 1) % n;
      if (r.br[i] && r.br[b]) continue;
      const ax = r.X[i],
        az = r.Z[i],
        ay = r.Y[i],
        bx = r.X[b],
        bz = r.Z[b],
        by = r.Y[b],
        dx = bx - ax,
        dz = bz - az,
        l2 = dx * dx + dz * dz || 1,
        wk = Math.min(r.wk[i], r.wk[b]),
        flat = r.hw * wk + RSH + 4.1,
        R = flat + 90;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R + half) / T)),
        i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + R + half) / T)),
        j0 = Math.max(0, Math.floor((Math.min(az, bz) - R + half) / T)),
        j1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + R + half) / T));
      for (let j = j0; j <= j1; j++) {
        const wz = -half + j * T,
          row = j * N;
        for (let ii = i0; ii <= i1; ii++) {
          const wx = -half + ii * T;
          let t = ((wx - ax) * dx + (wz - az) * dz) / l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const px = ax + dx * t - wx,
            pz = az + dz * t - wz,
            q2 = px * px + pz * pz;
          /* (batch 125, speed) a cell that this piece of road cannot change (further than the nearest road already found, and off this road's asphalt) is skipped
             before the square root and the height; the margin keeps every result exactly as before */
          {
            const lim = D[row + ii] + flat,
              pav = r.hw * wk + (r.sw ? 0.9 : RSH + 1.4);
            if (!(lim > 0 && q2 < lim * lim * 1.000001 + 1e-6) && !(q2 < pav * pav * 1.000001 + 1e-6)) continue;
          }
          const dist = Math.sqrt(q2),
            d = dist - flat,
            cfq = r.cf[i] + (r.cf[b] - r.cf[i]) * t,
            yh = ay + (by - ay) * t + (cfq ? clamp(((wx - ax) * -dz + (wz - az) * dx) / Math.sqrt(l2), -flat, flat) * cfq : 0);
          if (d < D[row + ii]) {
            D[row + ii] = d;
            Yr[row + ii] = yh + (r.sw ? 0.55 : 0);
          } /* city: the ground beyond the curb is at sidewalk level (c = Yr - .5 below) */
          /* inside ANY road's paved footprint the ground must stay below that road's surface (the lowest of overlapping roads wins) */
          if (dist < r.hw * wk + (r.sw ? 0.9 : RSH + 1.4)) {
            const p = yh - 0.55;
            if (p < PV[row + ii]) PV[row + ii] = p;
          }
        }
      }
    }
    prog && prog(ri / ROADS.length);
    {
      const y = yieldSoon();
      if (y) await y;
    }
  }
  /* the squares at town crossings (20_map3_plazas.js): carved like a road, the ground at sidewalk level round them and below their asphalt inside */
  for (const P of PLAZAS) {
    const R = P.r + 60,
      i0 = Math.max(0, Math.floor((P.x - R + half) / T)),
      i1 = Math.min(N - 1, Math.ceil((P.x + R + half) / T)),
      j0 = Math.max(0, Math.floor((P.z - R + half) / T)),
      j1 = Math.min(N - 1, Math.ceil((P.z + R + half) / T));
    for (let j = j0; j <= j1; j++)
      for (let ii = i0; ii <= i1; ii++) {
        const wx = -half + ii * T,
          wz = -half + j * T,
          dist = Math.hypot(wx - P.x, wz - P.z),
          d = dist - P.r,
          k = j * N + ii,
          f = Math.min(1, (P.r - 0.5) / (dist || 1)),
          yh = plazaY(P, P.x + (wx - P.x) * f, P.z + (wz - P.z) * f);
        if (d < D[k]) {
          D[k] = d;
          Yr[k] = yh + 0.55;
        }
        if (dist < P.r + 1.5) {
          const p = plazaY(P, wx, wz) - 0.55;
          if (p < PV[k]) PV[k] = p;
        }
      }
  }
  for (let k = 0; k < N * N; k++) {
    const d = D[k];
    if (d < 1e8) {
      const dd = d < 0 ? 0 : d,
        c = Yr[k] - 0.5,
        lo = c - CUT_SLOPE * dd,
        hi = c + CUT_SLOPE * dd,
        h = hm[k];
      hm[k] = h < lo ? lo : h > hi ? hi : h;
    }
    if (PV[k] < 1e8 && hm[k] > PV[k]) hm[k] = PV[k];
  }
  /* soften creases in the banks only (never under the asphalt) */
  const tmp = new Float32Array(hm);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 1; j < N - 1; j++)
      for (let i = 1; i < N - 1; i++) {
        const k = j * N + i,
          d = D[k];
        if (d > 0 && d < 50) {
          tmp[k] =
            (hm[k] * 4 +
              hm[k - 1] +
              hm[k + 1] +
              hm[k - N] +
              hm[k + N] +
              (hm[k - N - 1] + hm[k - N + 1] + hm[k + N - 1] + hm[k + N + 1]) * 0.5) /
            10;
        } else tmp[k] = hm[k];
      }
    hm.set(tmp);
    for (let k = 0; k < N * N; k++) if (PV[k] < 1e8 && hm[k] > PV[k]) hm[k] = PV[k];
  }
  cityGround(D, PV);
  const D8 = (W.D8 = new Uint8Array(N * N));
  for (let k = 0; k < N * N; k++) D8[k] = D[k] > 250 ? 250 : D[k] < 0 ? 0 : (D[k] + 0.5) | 0;
  return D;
}
/* (batch 156) SAN FRANCISCO'S BLOCKS MEET THEIR STREETS: the streets climb the hills more gently than the ground does, so the ground beside them stood up in dirt banks
   (a street in a trench) or fell away below the pavement. Inside the city (not the park) the ground off the streets is laid again as the smoothest surface that meets
   every street at pavement height (Laplace's equation, solved by over-relaxation); the streets, and the ground outside the city, do not move */
function cityGround(D, PV) {
  const N = W.N,
    T = W.T,
    half = W.half,
    hm = W.hm,
    pl = CITY.pl,
    i0 = Math.max(1, Math.floor((CITY.x0 - 40 + half) / T)),
    i1 = Math.min(N - 2, Math.ceil((CITY.x1 + 40 + half) / T)),
    j0 = Math.max(1, Math.floor((CITY.z0 - 40 + half) / T)),
    j1 = Math.min(N - 2, Math.ceil((CITY.z1 + 40 + half) / T)),
    free = [];
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * N + i,
        x = -half + i * T,
        z = -half + j * T;
      if (!(D[k] > 0) || PV[k] < 1e8) continue;
      if (x > PARK.x0 - 6 && x < PARK.x1 + 6 && z > PARK.z0 - 6 && z < PARK.z1 + 6) continue;
      let ok = true;
      for (const q of pl) if (q[0] * x + q[1] * z > q[2] - 2) ok = false;
      if (ok) free.push(k);
    }
  for (let it = 0; it < 160; it++)
    for (const k of free) {
      const a = (hm[k - 1] + hm[k + 1] + hm[k - N] + hm[k + N]) * 0.25;
      hm[k] += (a - hm[k]) * 1.85;
    }
  return free.length;
}
/* the ground under each garage building is levelled to the height in front of its door (blended out over 10 m), so the bay inside is flat even on a hillside */
function flattenGarages() {
  const N = W.N,
    T = W.T,
    half = W.half,
    hm = W.hm;
  for (const s of SAFEHOUSES) {
    const f = -(s.side || -1),
      nx = -s.sn,
      nz = s.cs,
      Wd = (a, b) => [s.x + s.cs * a + nx * b * f, s.z + s.sn * a + nz * b * f],
      dq = Wd(0, 11),
      y0 = terrainH(dq[0], dq[1]),
      R = 12 + 12;
    const i0 = Math.max(0, Math.floor((s.x - R * 1.6 + half) / T)),
      i1 = Math.min(N - 1, Math.ceil((s.x + R * 1.6 + half) / T)),
      j0 = Math.max(0, Math.floor((s.z - R * 1.6 + half) / T)),
      j1 = Math.min(N - 1, Math.ceil((s.z + R * 1.6 + half) / T));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const wx = -half + i * T - s.x,
          wz = -half + j * T - s.z,
          a = wx * s.cs + wz * s.sn,
          b = (wx * nx + wz * nz) * f;
        if (b > 13) continue;
        /* never onto the road */ const da = Math.max(0, Math.abs(a) - 12),
          db = Math.max(0, b < 1 ? -9 - b : b - 12),
          d = Math.hypot(da, db),
          w = 1 - sstep(0, 10, d);
        if (w <= 0) continue;
        const k = j * N + i;
        hm[k] = lerp(hm[k], y0, w);
      }
  }
}
/* guardrails: continuous on the divided highways (except around junctions), wherever the ground falls away steeply beside a road, and always on bridges */
/* DRIVE-THROUGH REPAIR SHOPS: a roofed bay open at both ends, beside a main road out of town, parallel to it: leave the road, drive through, and the car is fixed.
   Picked here (the terrain and the roads are known): every 600 m along the wide roads outside the towns, on whichever side the ground is level with the road for the whole bay and its two
   approaches, away from junctions (120 m), garages (150 m), water, bridges and other asphalt; at least RP_GAP apart. */
const RP_TAPER = 280; /* (batch 112) the length of each bend of a repair shop's slip road (m): long and gentle so you can take it at 300 mph (it was 44 m, fine to about 60 mph) */
const RP_BLEND = 40; /* past each opening the slip road turns from the bay's straight line to a line beside the road, which may curve */
/* (batch 152) HEALTH STATIONS EVERYWHERE: about 30 on the map, spread evenly over it. Every spot along the wide roads that passes the checks below is a candidate;
   then the stations are picked one at a time, each time the candidate farthest from every station so far, until none is left RP_GAP away (so no two are ever close
   and no part of the map is left without one). The ground may be up to RP_FLAT above or below the road: carveRepairs levels it to the road. */
const RP_GAP = 600,
  RP_FLAT = 12;
function pickRepairs() {
  REPAIRS.length = 0;
  if (!QH.st) buildRoadHash(); /* (batch 112) otherAsphalt and roadAt need it: before, they answered "no road here" at this stage, so a shop was never kept off other roads */
  const L = 17,
    W2 = 8.6; /* 8.6 m wide: coming off a bend you can enter a little crooked without scraping the wall */
  /* (batch 152) and 90 m from where any race or story event starts: a start beside a shop slides along the road (evBuild0), which changed a story race's route */
  const evS = [],
    addS = d => {
      const r = d && d.from && !d.at && ROADS.find(q => q.id == d.from[0]);
      if (r)
        for (const f of [d.from[1], d.s0 || d.from[1]]) {
          const i = Math.max(2, Math.min(r.n - 3, Math.round(f * (r.closed ? r.n : r.n - 1))));
          evS.push([r.X[i], r.Z[i]]);
        }
    };
  for (const d of EV_DEF) addS(d);
  for (const ch in STORY_CH) {
    const c = STORY_CH[ch],
      steps = c.steps || c;
    if (Array.isArray(steps)) for (const st of steps) addS(st.def);
  }
  const clear = (x, z, r) =>
    evS.every(q => Math.hypot(q[0] - x, q[1] - z) > 90) &&
    SAFEHOUSES.every(s => Math.hypot(s.x - x, s.z - z) > 150) &&
    JUNC.every(J => Math.hypot(J.x - x, J.z - z) > (J.par === r || J.r === r ? 40 : 120)); /* (batch 152) a junction on the shop's own road only has to stay out of the bay: a side road joining on the shop's side is caught by the slip-road check, one on the far side is no trouble (it was 120 m either way) */
  const built = (x, z) =>
    inBox(x, z, CITY, 80) ||
    inBox(x, z, VALLEY, 80) ||
    inBox(x, z, BEACH, 80) ||
    inBox(x, z, RESORT, 80) ||
    ZONES.some(zn => inZone(x, z, zn, 80)) ||
    FIELDS.some(f => inBox(x, z, f.b, 20));
  const span = Math.ceil((L / 2 + 2 + RP_TAPER) / 4) * 4;
  /* the slip road: level enough with the road beside it (carveRepairs evens it out), off other roads, clear of junctions, towns and farms; no crest or dip sharper than
     900 m radius along it (at 300 mph a hump throws the car; a dip only presses it down); on a fairly straight stretch (no bend under 200 m radius: you come in at 200-300 mph) */
  const pathOk = (p, r) => {
    repairPath(p);
    for (let k = 0; k < p.pn; k += 3) {
      if (p.sep[k] < 0.5) continue;
      const px = p.path[k * 2],
        pz = p.path[k * 2 + 1],
        ry = p.py[k];
      if (Math.abs(terrainH(px, pz) - ry) > RP_FLAT || built(px, pz) || JUNC.some(J => J.par !== r && J.r !== r && Math.hypot(J.x - px, J.z - pz) < J.rad + 12)) return false;
      if (p.sep[k] > 6 && otherAsphalt(px, pz, r, ry, 4)) return false; /* (batch 152) where it is still within 6 m of the lane it is the road's own shoulder: a side road may cross it there */
    }
    for (let k = 5; k < p.pn - 5; k += 2) {
      const cv = (p.py[k + 5] - 2 * p.py[k] + p.py[k - 5]) / 100;
      if (cv < -1 / 900 || cv > 1 / 270) return false; /* a dip only presses the car down: 270 m will do */
    }
    for (let k = 6; k < p.pn - 6; k += 3) {
      const t0 = _tan(r, p.pj[k - 6]),
        t2 = _tan(r, p.pj[k + 6]);
      if (Math.abs(Math.atan2(t0[0] * t2[1] - t0[1] * t2[0], t0[0] * t2[0] + t0[1] * t2[1])) > 24 / 200) return false;
    }
    return true;
  };
  const C = [];
  for (const r of ROADS) {
    if (r.city || r.hw < 7 || r.n * r.ds < 2 * span + 160) continue;
    const st = Math.round(50 / r.ds) /* (batch 152) a spot every 50 m (it was 100): more chances to miss a hump or a side road */,
      m = Math.round((span + 40) / r.ds),
      sm = Math.round(span / r.ds);
    for (let i = r.closed ? 0 : m; i < (r.closed ? r.n : r.n - m); i += st) {
      let bad = false;
      for (let k = -sm - 8; k <= sm + 8 && !bad; k += 2) if (r.br[r.closed ? (((i + k) % r.n) + r.n) % r.n : clamp(i + k, 0, r.n - 1)]) bad = true;
      if (bad) continue;
      const t = _tan(r, i),
        nx = -t[1],
        nz = t[0],
        y = r.Y[i];
      for (const sd of [1, -1]) {
        const off = r.hw + RSH + 6.5,
          cx = r.X[i] + nx * sd * off,
          cz = r.Z[i] + nz * sd * off;
        if (built(cx, cz) || !clear(cx, cz, r)) continue;
        let okk = true;
        for (let a = -1.6; a <= 1.6 && okk; a += 0.4)
          for (const b of [-1, -0.3, 0.3, 1]) {
            const h = terrainH(cx + t[0] * a * L + nx * sd * b * W2 * 0.5, cz + t[1] * a * L + nz * sd * b * W2 * 0.5);
            if (h < 2 || Math.abs(h - y) > RP_FLAT) {
              okk = false;
              break;
            }
          }
        for (let a = -1; a <= 1 && okk; a += 0.25) if (otherAsphalt(cx + t[0] * a * L, cz + t[1] * a * L, r, y, 4)) okk = false;
        if (!okk) continue;
        C.push({x: cx, z: cz, cs: t[0], sn: t[1], side: sd, road: r.id, ri: i, y, L, W: W2, r, d: 1e9}); /* (batch 152) both sides: a side road joining on one side often blocks the slip road there */
      }
    }
  }
  /* the first is the candidate nearest the middle of the map; the slip road is checked only for the ones picked (checking all of them made the map slower to build) */
  let pick = C.reduce((b, c) => (!b || Math.hypot(c.x, c.z) < Math.hypot(b.x, b.z) ? c : b), null);
  while (pick) {
    const r = pick.r;
    delete pick.r;
    pick.id = 'rp' + REPAIRS.length;
    if (pathOk(pick, r)) {
      delete pick.d;
      REPAIRS.push(pick);
      for (const c of C) if (c.d) c.d = Math.min(c.d, Math.hypot(c.x - pick.x, c.z - pick.z));
    } else {
      pick.path = null;
      pick.d = 0;
    }
    pick = null;
    for (const c of C) if (c.d > RP_GAP && (!pick || c.d > pick.d)) pick = c;
  }
}
/* (batch 111) THE SLIP ROAD through a repair shop: it leaves the road's lane nearest the shop, bends out to the bay, runs straight through it and bends back into the same lane.
   path: x, z pairs every 2 m along the road; lane: that lane's middle beside each; sep: how far apart the two are (0 where the slip road is still the lane); pj: the road sample beside each.
   (batch 112) The bends are 280 m long (a half cosine: at 300 mph the sideways pull is about 1.3 g) and follow the road's own curve. The assist follows it (40_car.js), the builder paves it. */
function repairPath(p) {
  if (p.path) return p;
  const r = ROADS.find(q => q.id == p.road),
    hl = p.L / 2,
    A = hl + 2 + RP_TAPER,
    li = laneInfo(r.hw, r.style),
    lo = li.x0 + li.lw * (li.nl - 0.5),
    off = r.hw + RSH + 6.5,
    nP = Math.floor(A) + 2,
    P = new Float32Array(nP * 2),
    Q = new Float32Array(nP * 2),
    sep = new Float32Array(nP),
    pj = new Int32Array(nP),
    py = new Float32Array(nP);
  let k = 0;
  const wrap = q => (r.closed ? ((q % r.n) + r.n) % r.n : clamp(q, 0, r.n - 1));
  for (let a = -A; a <= A + 0.01; a += 2, k++) {
    /* (batch 112) between the road's samples (4-6 m apart), not snapped to the nearest: the line was jagged and some points fell on top of each other */
    const jf = p.ri + a / r.ds,
      j0 = Math.floor(jf),
      u = jf - j0,
      ja = wrap(j0),
      jb = wrap(j0 + 1),
      j = u < 0.5 ? ja : jb,
      ta = _tan(r, ja),
      tb = _tan(r, jb),
      tx0 = ta[0] + (tb[0] - ta[0]) * u,
      tz0 = ta[1] + (tb[1] - ta[1]) * u,
      tl0 = Math.hypot(tx0, tz0) || 1,
      nx = (-tz0 / tl0) * p.side,
      nz = (tx0 / tl0) * p.side,
      rx = r.X[ja] + (r.X[jb] - r.X[ja]) * u,
      rz = r.Z[ja] + (r.Z[jb] - r.Z[ja]) * u,
      lx = rx + nx * lo,
      lz = rz + nz * lo,
      e = Math.abs(a) - hl - 2,
      g = e <= 0 ? 0 : sstep(0, RP_BLEND, e),
      bx = (p.x + p.cs * a) * (1 - g) + (rx + nx * off) * g,
      bz = (p.z + p.sn * a) * (1 - g) + (rz + nz * off) * g,
      w = e <= 0 ? 1 : e >= RP_TAPER ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * e) / RP_TAPER),
      x = lx + (bx - lx) * w,
      z = lz + (bz - lz) * w;
    P[k * 2] = x;
    P[k * 2 + 1] = z;
    Q[k * 2] = lx;
    Q[k * 2 + 1] = lz;
    sep[k] = Math.hypot(x - lx, z - lz);
    pj[k] = j;
    py[k] = r.Y[ja] + (r.Y[jb] - r.Y[ja]) * u;
    if (QH.st && roadAt(lx, lz, py[k] + 1) && ROADS[RQ.ri] === r) py[k] = RQ.y; /* the lane's own surface (a banked bend is lower on its inside) */
  }
  p.path = P.subarray(0, k * 2);
  p.lane = Q.subarray(0, k * 2);
  p.sep = sep.subarray(0, k);
  p.pj = pj.subarray(0, k);
  p.py = py.subarray(0, k); /* the road's height beside each point: the slip road's surface (slipAt) */
  p.pn = k;
  p.rA = A + 4;
  return p;
}
/* ROADSIDE STOPS: something every 650 m along the long roads outside the towns, where the land beside the road is level: a gas station, a diner, a motel or a few houses,
   set back from the road on a gravel lot, with a sign you can see from far away. Away from towns (450 m), junctions, garages, repair shops, farms and each other. */
function pickStops() {
  RSTOPS.length = 0;
  const hl = 23,
    hw = 15;
  const built = (x, z) => DISTRICT_BOXES.some(B => inBox(x, z, B, 300)) || FIELDS.some(f => inBox(x, z, f.b, 40));
  const far = (x, z) =>
    RSTOPS.every(p => Math.hypot(p.x - x, p.z - z) > 520) &&
    REPAIRS.every(p => Math.hypot(p.x - x, p.z - z) > 260) &&
    !nearRepair(x, z, 30) &&
    SAFEHOUSES.every(s => Math.hypot(s.x - x, s.z - z) > 220) &&
    JUNC.every(J => Math.hypot(J.x - x, J.z - z) > 110) &&
    FARMS.every(f => Math.hypot(f.x - x, f.z - z) > 200);
  for (const r of ROADS) {
    if (r.city || r.style == 5 || r.n * r.ds < 700 || /^(rim|lookout|pier|pierhead)$/.test(r.id)) continue;
    const st = Math.round(260 / r.ds),
      m = Math.round(90 / r.ds);
    for (let i = m; i < r.n - m; i += st) {
      if (r.br[i]) continue;
      const t = _tan(r, i),
        nx = -t[1],
        nz = t[0],
        y = r.Y[i],
        k = (Math.imul(i + 7, 2654435761) ^ Math.imul(r.id.length * 131 + r.n, 40503)) >>> 0;
      for (const sd of k & 1 ? [1, -1] : [-1, 1]) {
        const off = r.hw + RSH + hw + 9,
          cx = r.X[i] + nx * sd * off,
          cz = r.Z[i] + nz * sd * off;
        if (built(cx, cz) || !far(cx, cz)) continue;
        let okk = true;
        let lo = 1e9,
          hi = -1e9;
        for (let a = -1; a <= 1 && okk; a += 0.25)
          for (const b of [-1, -0.4, 0.3, 1]) {
            const px = cx + t[0] * a * hl + nx * sd * b * hw,
              pz = cz + t[1] * a * hl + nz * sd * b * hw,
              h = terrainH(px, pz);
            lo = Math.min(lo, h);
            hi = Math.max(hi, h);
            if (h < 2 || Math.abs(h - y) > 4.5) {
              okk = false;
              break;
            }
          }
        if (hi - lo > 5) okk = false;
        if (!okk) continue;
        for (let a = -1; a <= 1 && okk; a += 0.5)
          for (const b of [-1, 0, 1])
            if (otherAsphalt(cx + t[0] * a * hl + nx * sd * b * hw, cz + t[1] * a * hl + nz * sd * b * hw, r, y, 3)) okk = false;
        if (!okk) continue;
        RSTOPS.push({x: cx, z: cz, cs: t[0], sn: t[1], side: sd, kind: [0, 1, 2, 3, 0, 2, 1, 0][k % 8], seed: k, y, hl, hw, road: r.id, ri: i});
        break;
      }
    }
  }
  /* (batch 149) GAS STATIONS SPREAD OUT: the stops stay where they were; which of them sells gas is chosen again so that no two gas stations are within 600 m
     (three pairs were 150-225 m apart) and every stretch of road without one gets one: 20 in all (there were 18). Margo's on the coast (the story's) stays a gas station. */
  {
    let mg = null;
    /* (batch 152) Margo's is the stop where it has always been (the story finds the gas station nearest its point, 758 m off), and no other stop nearer that point sells gas:
       with the health stations moved, a new stop came up right on the point and became Margo's, which would have moved the story's start */
    for (const p of RSTOPS) if (p.kind == 0 && (!mg || Math.hypot(p.x + 1152, p.z - 2429) < Math.hypot(mg.x + 1152, mg.z - 2429))) mg = p;
    const gas = mg ? [mg] : [],
      md = mg ? Math.hypot(mg.x + 1794, mg.z - 2027) : 0;
    for (const p of RSTOPS) {
      if (p === mg) continue;
      if (gas.every(g => Math.hypot(g.x - p.x, g.z - p.z) > 600) && Math.hypot(p.x + 1794, p.z - 2027) > md) {
        p.kind = 0;
        gas.push(p);
      } else if (p.kind == 0) p.kind = [1, 2, 3][p.seed % 3];
    }
  }
}
/* (batch 149) every roadside stop's lot and the strip of asphalt to it are levelled to the road's height (the lot and its sign followed the bare ground, up to 4.5 m above
   or below the road, so the road ran into a bank); beyond, the ground banks away as beside a road. Never raised into another road. */
function carveStops() {
  const N = W.N,
    T = W.T,
    half = W.half,
    hm = W.hm,
    D = new Map();
  for (const p of RSTOPS) {
    const ax = -p.sn * p.side,
      az = p.cs * p.side,
      c = p.y - 0.06,
      rd = ROADS.find(q => q.id == p.road),
      vr = -(rd ? rd.hw + RSH : p.hw + 9),
      R = Math.max(p.hl, p.hw) + 30,
      i0 = Math.max(0, Math.floor((p.x - R + half) / T)),
      i1 = Math.min(N - 1, Math.ceil((p.x + R + half) / T)),
      j0 = Math.max(0, Math.floor((p.z - R + half) / T)),
      j1 = Math.min(N - 1, Math.ceil((p.z + R + half) / T));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = -half + i * T - p.x,
          dz = -half + j * T - p.z,
          u = dx * p.cs + dz * p.sn,
          v = dx * ax + dz * az;
        /* distance outside the lot box, which reaches from the road's edge (v = vr) to the far side of the lot */
        const du = Math.max(0, Math.abs(u) - p.hl - 2),
          dv = Math.max(0, vr - v, v - p.hw - 2),
          d = Math.hypot(du, dv),
          q = j * N + i,
          o = D.get(q);
        if (!o || d < o[0]) D.set(q, [d, c]);
      }
  }
  for (const [q, [d, c]] of D) {
    const lo = c - CUT_SLOPE * d,
      hi = c + CUT_SLOPE * d,
      h = hm[q],
      x = -half + (q % N) * T,
      z = -half + Math.floor(q / N) * T;
    let v = h < lo ? lo : h > hi ? hi : h;
    if (v > h && roadAt(x, z, c + 1)) v = h;
    hm[q] = v;
  }
}
/* (batch 112) the ground along each repair shop's slip road: level just under its surface (the road's height beside it) for 3.4 m each side, banks beyond as a road's,
   never raised under a road's asphalt or shoulder */
/* (batch 152) the ground at a health station is level with the road: the whole strip from the road's lane out to the far side of the slip road, and around the bay 6 m beyond
   each wall (the ground grid is 5 m: every triangle under the paving is level), then banked (CUT_SLOPE) back to the land around (the banks reach far enough for the RP_FLAT allowed: before, ground over 4 m off was left as a step) */
function carveRepairs() {
  const N = W.N,
    T = W.T,
    half = W.half,
    hm = W.hm,
    D = new Map(),
    BANK = RP_FLAT / CUT_SLOPE + 4;
  for (const p of REPAIRS) {
    repairPath(p);
    for (let k = 0; k < p.pn; k++) {
      if (p.sep[k] < 0.3) continue;
      const px = p.path[k * 2],
        pz = p.path[k * 2 + 1],
        lx = p.lane[k * 2],
        lz = p.lane[k * 2 + 1],
        a = -(p.rA - 4) + 2 * k,
        rr = Math.abs(a) <= p.L / 2 + 3 ? p.W / 2 + 6 : 8, /* wide enough that every ground triangle under the paving is level (the ground grid is 5 m) */
        c = p.py[k] - 0.04,
        R = rr + BANK,
        sx = px - lx,
        sz = pz - lz,
        sl = sx * sx + sz * sz || 1,
        i0 = Math.max(0, Math.floor((Math.min(px, lx) - R + half) / T)),
        i1 = Math.min(N - 1, Math.ceil((Math.max(px, lx) + R + half) / T)),
        j0 = Math.max(0, Math.floor((Math.min(pz, lz) - R + half) / T)),
        j1 = Math.min(N - 1, Math.ceil((Math.max(pz, lz) + R + half) / T));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = -half + i * T,
            z = -half + j * T,
            u = clamp(((x - lx) * sx + (z - lz) * sz) / sl, 0, 1),
            e = Math.hypot(x - lx - sx * u, z - lz - sz * u),
            d = e - rr;
          if (d > BANK) continue;
          const q = j * N + i,
            o = D.get(q);
          if (!o || (d <= 0 && o[0] <= 0 ? e < o[2] : d < o[0])) D.set(q, [d, c, e]); /* inside the level strip the nearest slip-road point sets the height (on a hill the strip of a point 8 m on was higher) */
        }
    }
  }
  for (const [q, [d, c]] of D) {
    const dd = Math.max(0, d),
      lo = c - CUT_SLOPE * dd,
      hi = c + CUT_SLOPE * dd,
      h = hm[q],
      x = -half + (q % N) * T,
      z = -half + Math.floor(q / N) * T;
    let v = h < lo ? lo : h > hi ? hi : h;
    if (v > h && roadAt(x, z, c + 1)) v = Math.max(h, Math.min(v, RQ.y - 0.35)); /* never raised into a road ((batch 152) but up to just under it: the strip between the road and the slip road sagged) */
    if (v < h && d > 0 && roadAt(x, z, h + 1)) v = h; /* (batch 152) nor dug out from under another road by the wider banks */
    hm[q] = v;
  }
}
function railPass() {
  pickRepairs();
  carveRepairs();
  pickStops();
  carveStops();
  if (!RAILS) {
    for (const r of ROADS) r.rail.fill(0);
    return;
  }
  /* junctions: where a road starts or ends on another road */
  /* rails open at every junction (JUNC: where a road end sits on another road, both roads) and in front of every garage */
  const jz = [];
  for (const J of JUNC) jz.push(J.x, J.z, J.rad + 62);
  for (const s of SAFEHOUSES) jz.push(s.x, s.z, 46);
  for (const p of REPAIRS) {
    jz.push(p.x, p.z, 66);
    for (let k = 0; k < p.pn; k += 8) if (p.sep[k] > 0.3) jz.push(p.path[k * 2], p.path[k * 2 + 1], 22);
  } /* (batch 112) and all along its slip road */
  for (const p of RSTOPS) jz.push(p.x, p.z, 44);
  const nearJ = (x, z) => {
    for (let q = 0; q < jz.length; q += 3) {
      if ((jz[q] - x) ** 2 + (jz[q + 1] - z) ** 2 < jz[q + 2] * jz[q + 2]) return true;
    }
    return false;
  };
  for (const r of ROADS) {
    const n = r.n,
      raw = new Uint8Array(n);
    if (r.style == 5) {
      r.rail.fill(0);
      continue;
    } /* no rails on a dirt trail */
    for (let i = 0; i < n; i++) {
      const a = i + 1 < n ? i + 1 : i,
        b = i > 0 ? i - 1 : i;
      let tx = r.X[a] - r.X[b],
        tz = r.Z[a] - r.Z[b];
      const l = Math.hypot(tx, tz) || 1;
      tx /= l;
      tz /= l;
      const nx = -tz,
        nz = tx,
        off = r.hw + RSH + 7;
      let m = 0;
      if (r.br[i]) m = 3;
      else if (!r.city && !nearJ(r.X[i], r.Z[i])) {
        if (r.Y[i] - terrainH(r.X[i] - nx * off, r.Z[i] - nz * off) > 5.5) m |= 1;
        if (r.Y[i] - terrainH(r.X[i] + nx * off, r.Z[i] + nz * off) > 5.5) m |= 2;
        if (r.style == 1 && r.wk[i] > 0.99) m = 3;
      }
      raw[i] = m;
    }
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let k = -4; k <= 4; k++) {
        const j = r.closed ? (((i + k) % n) + n) % n : Math.min(n - 1, Math.max(0, i + k));
        m |= raw[j];
      }
      r.rail[i] = m;
    }
  }
}
/* ground colour map (sqrt-linear bytes) */
function genColors() {
  if (MAP2) return m2GenColors();
  const CN = W.CN,
    N = W.N,
    half = W.half,
    cs = W.size / CN,
    col = (W.col = new Uint8Array(CN * CN * 4)),
    hm = W.hm,
    D8 = W.D8;
  const sq = (r, g, b) => [Math.sqrt(r), Math.sqrt(g), Math.sqrt(b)];
  for (let j = 0; j < CN; j++) {
    const z = -half + (j + 0.5) * cs,
      gj = Math.min(N - 2, Math.max(1, Math.round((z + half) / W.T)));
    /* (batch 125, speed) only the zones and fields this row of the map can touch (the tests below all need z inside the box plus at most 70 m) */
    const zr = ZONES.filter(zn => z > zn.b.z0 - 71 && z < zn.b.z1 + 71),
      fr = FIELDS.filter(fl => z > fl.b.z0 - 13 && z < fl.b.z1 + 13);
    for (let i = 0; i < CN; i++) {
      const x = -half + (i + 0.5) * cs,
        gi = Math.min(N - 2, Math.max(1, Math.round((x + half) / W.T)));
      const k = gj * N + gi,
        h = hm[k],
        sx = (hm[k + 1] - hm[k - 1]) / (2 * W.T),
        sz = (hm[k + N] - hm[k - N]) / (2 * W.T),
        sl = Math.hypot(sx, sz),
        dr = D8[k];
      const nz1 = fbm(x * 0.02, z * 0.02, 31, 2),
        nz2 = fbm(x * 0.0035, z * 0.0035, 37, 3);
      let c;
      const dry = Math.min(1, sstep(1300, 2300, z) * 0.8 + sstep(500, 1800, x) * 0.15 + sstep(2600, 3800, x) * 0.9);
      const gr = [0.075 + 0.035 * nz1, 0.16 + 0.05 * nz1, 0.04 + 0.02 * nz1],
        dg = [0.3, 0.23, 0.095];
      c = [
        lerp(gr[0], dg[0], dry * (0.5 + nz2 * 0.6)),
        lerp(gr[1], dg[1], dry * (0.5 + nz2 * 0.6)),
        lerp(gr[2], dg[2], dry * (0.5 + nz2 * 0.6))
      ];
      const forest = forestAt(x, z, h, sl, dr, zr, fr);
      if (forest) c = [0.04 + 0.02 * nz1, 0.09 + 0.03 * nz1, 0.02];
      const inCity = inBox(x, z, CITY, 10) || inBox(x, z, VALLEY, 10) || inBox(x, z, BEACH, 10) || inBox(x, z, RESORT, 10);
      if (inCity)
        c = inBox(x, z, VALLEY, 10)
          ? [0.2, 0.19, 0.17]
          : inBox(x, z, BEACH, 10)
            ? [0.36 + 0.03 * nz1, 0.31 + 0.03 * nz1, 0.22]
            : inBox(x, z, RESORT, 10)
              ? [0.33 + 0.03 * nz1, 0.27 + 0.03 * nz1, 0.18]
              : dr > 1 && sl > 0.16
                ? /* (batch 156) a San Francisco hillside between its streets is planted (ivy, shrubs), not bare: it was the dirt bank beside a street */
                  [0.06 + 0.025 * nz1, 0.12 + 0.035 * nz1, 0.05]
                : [0.17, 0.165, 0.155];
      if (inBox(x, z, PARK, 0)) c = [0.07 + 0.03 * nz1, 0.2 + 0.05 * nz1, 0.05];
      for (const zn of zr) {
        if (zn.shape) {
          /* a natural town: its ground fades into the land round it */ if (!inBox(x, z, zn.b, 60)) continue;
          const w = sstep(-45, 25, zn.shape.sd(x, z)) * (0.3 + 0.25 * nz2);
          if (w > 0) c = [lerp(c[0], zn.c[0] + 0.03 * nz1, w), lerp(c[1], zn.c[1] + 0.03 * nz1, w), lerp(c[2], zn.c[2], w)];
        } else if (inBox(x, z, zn.b, 10)) {
          c = [zn.c[0] + 0.03 * nz1, zn.c[1] + 0.03 * nz1, zn.c[2]];
        }
      }
      for (const fl of fr)
        if (inBox(x, z, fl.b, 0)) {
          const sp = ((x * 0.06 + z * 0.025) | 0) & 1 ? fl.c[0] : fl.c[1];
          c = [sp[0] * (0.9 + 0.2 * nz1), sp[1] * (0.9 + 0.2 * nz1), sp[2]];
        }
      /* sand */ const sd = 1 - sstep(2.2, 5.5, h + nz1 * 2);
      if (sd > 0) c = [lerp(c[0], 0.46, sd), lerp(c[1], 0.37, sd), lerp(c[2], 0.22, sd)];
      if (h < 0.3) {
        const w = sstep(-1.5, 0.3, h);
        c = [lerp(0.2, c[0], w), lerp(0.17, c[1], w), lerp(0.1, c[2], w)];
      }
      /* rock on slopes and up high, snow on the peaks */
      const rk = Math.max(sstep(0.5, 0.85, sl), sstep(230, 330, h + nz2 * 60) * 0.9);
      if (rk > 0) c = [lerp(c[0], 0.2 + 0.05 * nz1, rk), lerp(c[1], 0.18 + 0.05 * nz1, rk), lerp(c[2], 0.16, rk)];
      const sn = sstep(360, 420, h + (nz2 - 0.5) * 80) * (1 - sstep(0.8, 1.2, sl));
      if (sn > 0) c = [lerp(c[0], 0.8, sn), lerp(c[1], 0.83, sn), lerp(c[2], 0.9, sn)];
      /* freshly cut banks beside the roads are bare earth */
      if (dr > 0 && dr < 22 && sl > 0.3 && !inCity) {
        const e = (1 - sstep(8, 22, dr)) * sstep(0.3, 0.5, sl);
        c = [lerp(c[0], 0.2, e), lerp(c[1], 0.14, e), lerp(c[2], 0.08, e)];
      }
      const o = (j * CN + i) * 4,
        s = sq(c[0], c[1], c[2]);
      col[o] = Math.min(255, s[0] * 255);
      col[o + 1] = Math.min(255, s[1] * 255);
      col[o + 2] = Math.min(255, s[2] * 255);
      col[o + 3] = 255;
    }
  }
}
function forestAt(x, z, h, sl, dr, zl, fl0) {
  if (MAP2) return m2Forest(x, z, h, sl, dr);
  if (h < 7 || h > 300 || sl > 0.5 || dr < 26) return false;
  if (inBox(x, z, CITY, 80) || inBox(x, z, VALLEY, 80) || inBox(x, z, PARK, 40) || inBox(x, z, BEACH, 60) || inBox(x, z, RESORT, 60))
    return false;
  for (const zn of zl || ZONES) if (inZone(x, z, zn, 70)) return false;
  for (const fl of fl0 || FIELDS) if (inBox(x, z, fl.b, 12)) return false;
  const f =
    fbm(x * 0.0042, z * 0.0042, 21, 3) * 1.0 +
    0.12 * sstep(-200, 900, x) * sstep(100, -900, z) +
    (fbm(x * 0.02, z * 0.02, 22, 2) - 0.5) * 0.2;
  return f > 0.53 + sstep(2500, 3300, x) * 0.9; /* more of the land is woods */
}
/* RGBA8 texture data for the GPU: 16-bit height in R/G */
function heightTexData() {
  const N = W.N,
    hm = W.hm,
    o = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    let v = Math.round(((hm[k] - W.hmin) / W.hrange) * 65535);
    v = v < 0 ? 0 : v > 65535 ? 65535 : v;
    o[k * 4] = v >> 8;
    o[k * 4 + 1] = v & 255;
    o[k * 4 + 2] = 0;
    o[k * 4 + 3] = 255;
  }
  return o;
}
