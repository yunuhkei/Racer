'use strict';
/* ===== (batch 155) CUTSCENES AS LITTLE MOVIES (cleanup list N) =====
   A story scene (74_story2_logic.js) can now have a CAST: cars that drive on the roads round you (racers on a short route, 69_racers1_drive.js), and its lines
   can move the camera with them and make things happen while they are spoken. The words and the recorded voices are untouched: a line still lasts as long as
   its voice, and only waits (o.hold) for something it shows to happen, at most 10 s.
   A scene:  cast: [{id, car (a RACER_POOL id) or type + col, name, from (m along the road from you, < 0 behind), to, v (top speed m/s), v0 (start speed),
                     lat (m off the road's middle, on the far side from you; 'same' for your side), siren, stop (slow to a stop at the end), keep (scenes it outlives)}]
   A line's options (the third element), as before s (shot) and a, and now:
     on: the cast member the shot is on ('jules' is the old actor);
     b: blend into this shot over b seconds (a camera move) instead of a cut;
     x: [{do, who, by, s, on, ...when}]: things that happen; when is any of at (s into the line), near (m from you, of who), close (m between who and by),
        after (the index of an earlier one) + wait (s), slow (who is under this speed, m/s: it has pulled up), and they fire once each. do: go, ram (by rams who off the road: who flips onto its roof),
        spin (who loses it and slides), boom (who explodes: a fireball, black smoke, sparks, a shake, the sound, then it burns), siren, kill, shot;
     hold: once all of x has fired, the line waits this long more (so the next line does not cut away from the crash).
   Shots: track (beside who, moving with it), chase (behind it), lead (ahead of it, looking back as it comes), back (over your car's shoulder at who), pass (a fixed point down the road it drives by,
   the camera turning to follow), pan (the camera stays where it is and turns to follow who), push (a slow push in on who), orbit, crane (rising over who).
   (batch 158, the rest of cleanup N) who can also be '@NAME': a racer of the event about to start, by its name or crew (the rivals on the grid before a race), or 'heli': a police helicopter
   the scene calls in (do: 'heli'; it flies in over you and stays on as the chase's helicopter when the scene ends). do: 'rev' spins a car's wheels where it stands: tyre smoke and a squeal.
   Shot 'line': the camera slides low across the front of the grid, along the line of cars. */
const CINE = {revs: [], cast: [], fix: null, sh: '', onk: '', lst: 0, from: null, bt0: 0, bd: 0, shake: 0, booms: [], nb: 0, siren: 0, li: -1, fired: [], ft: [], on: null, lt: 0};
function cineWho(id) {
  if (!id) return null;
  if (id == 'jules' && STORY.actor && STORY.actor.c && STORY.actor.c.alive) return STORY.actor.c;
  if (id[0] == '@') {
    /* a racer of the event about to start */
    const n = id.slice(1),
      rs = (typeof EV != 'undefined' && EV.run && EV.run.racers) || [];
    return rs.find(c => c.alive && c.race && c.race.name == n) || rs.find(c => c.alive && c.race && c.race.who == n) || null;
  }
  if (id == 'heli') return (typeof HELI != 'undefined' && HELI.list.find(h => h.cine)) || null;
  const m = CINE.cast.find(q => q.id == id);
  return m && m.c && m.c.alive ? m.c : null;
}
/* the cast of a scene: each a racer on a short route along the road you are on (or kept from the scene before) */
function cineStart(cast, A) {
  for (const sp of cast) {
    const old = CINE.cast.find(q => q.id == sp.id && q.c && q.c.alive);
    if (old) {
      old.keep = sp.keep || 0;
      continue;
    }
    const c = cineSpawn(sp, A);
    if (c) CINE.cast.push({id: sp.id, c, sp, keep: sp.keep || 0, pv: c.v});
  }
}
function cineSpawn(sp, A) {
  const rp = storyRoadPt(A.x, A.z);
  if (!rp) return null;
  const t = _tan(rp.r, rp.i),
    dir = t[0] * Math.sin(A.yaw) - t[1] * Math.cos(A.yaw) >= 0 ? 1 : -1,
    f0 = sp.from || 0,
    s = storyAlong(rp, Math.abs(f0), f0 < 0 ? -dir : dir),
    g = storyAlong(rp, Math.abs(sp.to || 0), (sp.to || 0) < 0 ? -dir : dir);
  if (f0 < 0) s.yaw += Math.PI; /* behind you, driving the way you face */
  const Rt = evRoute(s, g.x, g.z, true);
  if (!Rt) return null;
  /* the far side of the road from you (or your side), measured across the way it drives */
  const yw = Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw)),
    pl = (C.x - rp.r.X[rp.i]) * Math.cos(yw) + (C.z - rp.r.Z[rp.i]) * Math.sin(yw),
    side = pl >= 0 ? 1 : -1,
    lat = sp.lat == 'same' ? side * 2.2 : -side * (sp.lat || 2.6);
  const pc = sp.car ? RACER_POOL.find(p => p.id == sp.car) : null,
    v = sp.v || 30,
    sk = {grip: 14, vmax: v, vtop: v, acc: sp.acc || 9, brk: 12, type: sp.type != null ? sp.type : pc ? pc.type : 0, col: sp.col != null ? sp.col : pc ? pc.col : 0, car: pc ? pc.id : null, nitro: 0};
  const c = racerSpawn(Rt, 0, lat, 0, sk, 0);
  if (!c) return null;
  c.race.name = sp.name || '';
  c.race.who = sp.who || sp.name || '';
  c.race.go = sp.go !== false;
  c.race.launch = 0;
  c.v = sp.v0 || 0;
  c.vx = Math.sin(c.yaw) * c.v;
  c.vz = -Math.cos(c.yaw) * c.v;
  c.siren = sp.siren ? 1 : 0;
  c.cine = 1;
  return c;
}
/* the end of a scene: the cast goes, except what is kept for the next one (a wreck: a scene skipped before its crash keeps nothing) */
function cineEnd() {
  CINE.cast = CINE.cast.filter(q => {
    if (q.keep > 0 && q.c && q.c.alive && q.c.state == 1) {
      q.keep--;
      return true;
    }
    cineKill(q.c);
    return false;
  });
  CINE.revs = [];
  if (typeof HELI != 'undefined')
    for (const h of HELI.list)
      if (h.cine) {
        h.cine = 0;
        h.lock = 1;
        h.grace = 8;
      } /* the helicopter of the scene stays on as the chase's (or, with no chase, it flies off: 67_police.js) */
  CINE.li = -1;
  CINE.on = null;
  CINE.fix = null;
  CINE.from = null;
  CINE.sh = '';
  CINE.bd = 0;
  CINE.siren = 0;
}
function cineKill(c) {
  if (c && c.alive) {
    c.race = null;
    trKill(c, 0);
  }
}
/* ---- what happens ---- */
function cineAct(x) {
  const c = cineWho(x.who),
    b = cineWho(x.by);
  switch (x.do) {
    case 'go':
      if (c && c.race) c.race.go = true;
      break;
    case 'siren':
      if (c) c.siren = 1;
      break;
    case 'kill':
      if (c) cineKill(c);
      break;
    case 'shot':
      STORY.shot = x.s;
      STORY.shotT = 0;
      CINE.on = x.on || null;
      if (x.b) CINE.bd = x.b;
      break;
    case 'ram':
      if (!c) break;
      {
        /* the rammer hits it from behind at the corner: it is thrown off the road (to its side of the road) and over onto its roof; the rammer is knocked sideways */
        const sd = c.race && c.race.off ? Math.sign(c.race.off) : 1;
        if (b) {
          sparkAt((b.x + c.x) / 2, c.y + 0.5, (b.z + c.z) / 2, Math.sin(c.yaw), -Math.cos(c.yaw), Math.round(24 * GFX.cur.fxq), 9);
          cineSpin(b, sd, 0.35); /* (on down its own lane, faster than the Kestrel, which is off to the side by the time it passes: neither comes down on the other, and it stays on the far side from you) */
        }
        cineFlip(c, sd);
        if (typeof sfxTakedown == 'function') sfxTakedown(c);
      }
      break;
    case 'spin':
      if (c) cineSpin(c, x.dir || 1, 1);
      break;
    case 'rev':
      /* wheels spun where it stands: smoke off the rear tyres for a second and a half, a squeal */
      if (c) {
        CINE.revs.push({c, t: 0, st: 0});
        if (typeof sfxAt == 'function' && SFX.buf.squeal) sfxAt('squeal', 0.55, 0.85 + 0.2 * ((c.seed | 0) % 3) / 2, c.x, c.z, c.y + 0.4);
      }
      break;
    case 'heli':
      if (!cineWho('heli') && typeof heliSpawn == 'function' && STORY.dlg) {
        const A = STORY.dlg.anchor;
        heliSpawn(HELI.list.length);
        const h = HELI.list[HELI.list.length - 1],
          fx = Math.sin(A.yaw),
          fz = -Math.cos(A.yaw);
        /* it comes in from behind you, high, and settles over the road ahead */
        h.x = A.x - fx * 170 + Math.cos(A.yaw) * 30;
        h.z = A.z - fz * 170 + Math.sin(A.yaw) * 30;
        h.y = A.y + 55;
        h.vx = fx * 36;
        h.vz = fz * 36;
        h.yaw = A.yaw;
        h.px = h.x;
        h.py = h.y;
        h.pz = h.z;
        h.pyaw = h.yaw;
        h.cine = 1;
      }
      break;
    case 'boom':
      if (!c) break;
      cineBoom(c.x, c.y + 0.8, c.z, 1);
      if (c.state != 1) cineSpin(c, 1, 0.3);
      c.vy = Math.max(c.vy || 0, 3.2);
      c.air = 1;
      c.prr = (c.prr || 0) + 0.9;
      c.rr = (c.rr || 0) + 0.7;
      c.dmg = 1;
      trDent(c, c.x, c.z, 4e5);
      break;
  }
}
/* thrown off the road and over: it leaves the road at the speed it had, to the side sd, and turns once in the air so it lands on its roof */
function cineFlip(c, sd) {
  const v = Math.max(c.v || 0, 14),
    fx = Math.sin(c.yaw),
    fz = -Math.cos(c.yaw),
    rx = Math.cos(c.yaw),
    rz = Math.sin(c.yaw),
    vy = 6.8,
    ta = (2 * vy) / GRAV_T;
  c.race = null;
  c.state = 1;
  c.wt = 0;
  c.vx = fx * v * 0.62 + rx * sd * 7;
  c.vz = fz * v * 0.62 + rz * sd * 7;
  c.vy = vy;
  c.air = 1;
  c.rec = 0;
  c.rr = (sd * Math.PI) / ta;
  c.prr = 0.25;
  c.om = sd * 1.1;
  c.dmg = Math.max(c.dmg || 0, 0.74);
  trDent(c, c.x - fx * c.hl, c.z - fz * c.hl, 2.4e5);
}
/* loses it: slides on, turning (k: how hard) */
function cineSpin(c, sd, k) {
  const v = Math.max(c.v || 0, 8);
  c.race = null;
  c.state = 1;
  c.wt = 0;
  c.rec = 0;
  c.vx = Math.sin(c.yaw) * v * 0.95 + Math.cos(c.yaw) * sd * 3 * k;
  c.vz = -Math.cos(c.yaw) * v * 0.95 + Math.sin(c.yaw) * sd * 3 * k;
  c.om = sd * 3.2 * k;
  c.dmg = Math.max(c.dmg || 0, 0.5);
}
/* an explosion: a fireball (fire smoke thrown out and up), a column of black smoke after it, sparks, a flash, the camera shakes, the sound */
function cineBoom(x, y, z, k) {
  const q = Math.max(0.6, GFX.cur.fxq);
  let h = (x * 13.1 + z * 7.7) | 0;
  const rn = () => ((h = (h * 1103515245 + 12345) | 0), ((h >>> 8) & 0xffff) / 65536); /* (the look only; nothing in the world depends on it) */
  for (let i = 0; i < Math.round(30 * q); i++) {
    const s = smokeNew(),
      a = rn() * 6.283,
      sp = 3 + rn() * 7;
    s.x = x + Math.cos(a) * 0.8;
    s.z = z + Math.sin(a) * 0.8;
    s.y = y + rn() * 1.2;
    s.vx = Math.cos(a) * sp;
    s.vz = Math.sin(a) * sp;
    s.vy = 2 + rn() * 6;
    s.age = -rn() * 0.12;
    s.life = 0.55 + rn() * 0.6;
    s.sz = 1.3 + rn() * 1.2;
    s.a = 0.95;
    s.fire = 1;
    s.dark = 0;
    s.k = 0;
  }
  for (let i = 0; i < Math.round(16 * q); i++) {
    const s = smokeNew(),
      a = rn() * 6.283,
      sp = 1 + rn() * 2.5;
    s.x = x + Math.cos(a) * 1.2;
    s.z = z + Math.sin(a) * 1.2;
    s.y = y + 1 + rn() * 2;
    s.vx = Math.cos(a) * sp;
    s.vz = Math.sin(a) * sp;
    s.vy = 2.5 + rn() * 3;
    s.age = -0.15 - rn() * 0.5;
    s.life = 2.6 + rn() * 1.6;
    s.sz = 1.6 + rn() * 1.4;
    s.a = 0.55;
    s.fire = 0;
    s.dark = 1;
    s.k = 0;
  }
  sparkAt(x, y + 0.4, z, 0, 0, Math.round(40 * q), 13);
  CINE.booms.push({x, y, z, t: 0});
  CINE.nb++;
  CINE.shake = Math.max(CINE.shake, 0.55 * k);
  if (typeof sfxAt == 'function' && SFX.buf.crashD) {
    sfxAt(sfxPick(['crashD', 'crashE', 'crashF']), 2, 0.55, x, z, y);
    sfxAt(sfxPick(['glassA', 'glassB']), 0.7, 0.8, x, z, y, 0.04);
  }
  if (typeof sfxCollapse == 'function') sfxCollapse(0.8 * k, x, z);
}
/* the flash of an explosion and the fire left after it (41_fx.js, additive glows) */
function cineFx(sprite) {
  for (const b of CINE.booms) {
    if (b.t > 0.7) continue;
    const u = b.t / 0.7;
    sprite(b.x, b.y + 1.2, b.z, 9 + 9 * u, 1, 0.6, 0.24, 0.9 * (1 - u) * (1 - u));
    sprite(b.x, b.y + 0.9, b.z, 4 + 3 * u, 1, 0.9, 0.62, 0.8 * (1 - u));
  }
}
/* ---- every step ---- */
function cineStep(dt) {
  for (const b of CINE.booms) b.t += dt;
  CINE.booms = CINE.booms.filter(b => b.t < 1);
  CINE.shake = Math.max(0, CINE.shake - dt * 0.9);
  const D = STORY.dlg;
  let sir = 0;
  CINE.cast = CINE.cast.filter(q => {
    const c = q.c;
    if (!c || !c.alive) return false;
    /* kept from an earlier scene: gone once you are far away or it has been a while */
    if (!D && (q.age = (q.age || 0) + dt) > 90) {
      cineKill(c);
      return false;
    }
    if (!D && Math.hypot(c.x - C.x, c.z - C.z) > 350) {
      cineKill(c);
      return false;
    }
    if (c.siren && Math.hypot(c.x - C.x, c.z - C.z) < 220) sir = Math.max(sir, 1 - Math.hypot(c.x - C.x, c.z - C.z) / 220);
    /* to a stop at the end of its route */
    if (c.race && q.sp.stop && c.race.Rt && c.race.Rt.len - c.race.s < 30) {
      c.race.done = EV.t;
      c.v *= Math.exp(-dt * 2.6);
    }
    cineTyres(c, q, dt);
    return true;
  });
  if (STORY.actor && STORY.actor.c && STORY.actor.c.alive) {
    const A = STORY.actor;
    cineTyres(A.c, A, dt);
  }
  CINE.siren = sir;
  CINE.revs = CINE.revs.filter(r => {
    r.t += dt;
    if (!r.c.alive || r.t > 1.5) return false;
    if ((r.st -= dt) > 0) return true;
    r.st = 0.03 / Math.max(0.5, GFX.cur.fxq);
    const c = r.c,
      fx = Math.sin(c.yaw),
      fz = -Math.cos(c.yaw),
      rx = Math.cos(c.yaw),
      rz = Math.sin(c.yaw),
      k = 1 - r.t / 1.5;
    for (const sd of [-1, 1]) {
      const s = smokeNew();
      s.x = c.x - fx * c.hl * 0.8 + rx * sd * c.hw * 0.9;
      s.z = c.z - fz * c.hl * 0.8 + rz * sd * c.hw * 0.9;
      s.y = c.y + 0.25;
      s.vx = -fx * 3 + rx * sd * 1.2;
      s.vz = -fz * 3 + rz * sd * 1.2;
      s.vy = 1 + k;
      s.age = 0;
      s.life = 1.6;
      s.sz = 0.9 + 0.5 * k;
      s.a = 0.42;
      s.fire = 0;
      s.dark = 0;
      s.k = 0;
    }
    return true;
  });
  if (typeof HELI != 'undefined') for (const h of HELI.list) if (h.cine) cineHeli(h, dt);
  if (!D) return;
  /* the things a line makes happen */
  if (D.i != CINE.li) {
    CINE.li = D.i;
    CINE.fired = [];
    CINE.ft = [];
    CINE.lt = 0;
    const o0 = (D.lines[D.i] && D.lines[D.i][2]) || {};
    CINE.on = o0.on || null;
    if (o0.b) CINE.bd = o0.b;
  }
  CINE.lt += dt;
  const l = D.lines[D.i],
    o = (l && l[2]) || {};
  if (!o.x) return;
  for (let k = 0; k < o.x.length; k++) {
    if (CINE.fired[k]) continue;
    const x = o.x[k],
      c = cineWho(x.who),
      b = cineWho(x.by);
    let go = false;
    if (x.after != null) go = CINE.fired[x.after] && CINE.lt - CINE.ft[x.after] >= (x.wait || 0);
    else {
      if (x.at != null && CINE.lt >= x.at) go = true;
      if (x.near != null && c && Math.hypot(c.x - D.anchor.x, c.z - D.anchor.z) < x.near) go = true;
      if (x.close != null && c && b && Math.hypot(c.x - b.x, c.z - b.z) < x.close) go = true;
      if (x.slow != null && c && CINE.lt > 1 && (c.v || 0) < x.slow) go = true; /* (batch 158) once it has (nearly) stopped */
      if (x.who && !c && x.do != 'shot') go = true; /* not there (no road to put it on): skipped */
      if (CINE.lt > 9.5) go = true;
    }
    if (go) {
      CINE.fired[k] = 1;
      CINE.ft[k] = CINE.lt;
      cineAct(x);
    }
  }
}
/* the helicopter of a scene: in from behind you, it slows and hangs over the road ahead of you to one side, nose and light on you */
function cineHeli(h, dt) {
  const A = (STORY.dlg && STORY.dlg.anchor) || {x: C.x, z: C.z, yaw: C.yaw, side: 1},
    fx = Math.sin(A.yaw),
    fz = -Math.cos(A.yaw),
    sd = A.side || 1,
    tx = C.x + fx * 32 + Math.cos(A.yaw) * sd * 14,
    tz = C.z + fz * 32 + Math.sin(A.yaw) * sd * 14,
    ty = Math.max(terrainH(tx, tz), C.y) + 17;
  h.px = h.x;
  h.py = h.y;
  h.pz = h.z;
  h.pyaw = h.yaw;
  const dx = tx - h.x,
    dz = tz - h.z,
    d = Math.hypot(dx, dz),
    vw = Math.min(40, d * 0.6),
    ax = ((dx / (d || 1)) * vw - h.vx) * 1.1,
    az = ((dz / (d || 1)) * vw - h.vz) * 1.1,
    al = Math.hypot(ax, az),
    lim = 12;
  h.vx += (al > lim ? (ax / al) * lim : ax) * dt;
  h.vz += (al > lim ? (az / al) * lim : az) * dt;
  h.vy += ((ty - h.y) * 0.6 - h.vy) * Math.min(1, dt * 1.5);
  h.x += h.vx * dt;
  h.z += h.vz * dt;
  h.y = Math.max(h.y + h.vy * dt, terrainH(h.x, h.z) + 11);
  const face = d > 60 ? Math.atan2(h.vx, -h.vz) : Math.atan2(C.x - h.x, -(C.z - h.z));
  h.yaw += angd(face, h.yaw) * Math.min(1, dt * 1.2);
  h.rot += dt * 38;
  h.pitch = clamp((h.vx * Math.sin(h.yaw) - h.vz * Math.cos(h.yaw)) * -0.006, -0.25, 0.25);
  h.roll = clamp((h.vx * Math.cos(h.yaw) + h.vz * Math.sin(h.yaw)) * 0.006, -0.3, 0.3);
}
function cineSet(x, y, z, tx, ty, tz, fov) {
  CAM.x = x;
  CAM.y = Math.max(y, terrainH(x, z) + 0.6);
  CAM.z = z;
  CAM.tx = tx;
  CAM.ty = ty;
  CAM.tz = tz;
  CAM.fov = fov || 0.8;
}
/* the grid, from the front: low, sliding across the line of cars (yours and the racers about to start), looking back at them */
function cineLine(set, D) {
  const rs = ((typeof EV != 'undefined' && EV.run && EV.run.racers) || []).filter(c => c.alive);
  if (!rs.length) return false;
  const A = D ? D.anchor : {x: C.x, z: C.z, yaw: C.yaw, side: 1},
    fx = Math.sin(A.yaw),
    fz = -Math.cos(A.yaw),
    rx = Math.cos(A.yaw),
    rz = Math.sin(A.yaw),
    all = rs.concat([C]);
  let mx = 0,
    my = 0,
    mz = 0,
    lo = 1e9,
    hi = -1e9,
    fr = -1e9;
  for (const c of all) {
    mx += c.x / all.length;
    my += c.y / all.length;
    mz += c.z / all.length;
  }
  for (const c of all) {
    const l = (c.x - mx) * rx + (c.z - mz) * rz,
      f = (c.x - mx) * fx + (c.z - mz) * fz;
    lo = Math.min(lo, l);
    hi = Math.max(hi, l);
    fr = Math.max(fr, f);
  }
  const u = sstep(0, 7, STORY.shotT),
    l = lo - 3 + (hi - lo + 6) * u,
    d = fr + 9,
    x = mx + fx * d + rx * l,
    z = mz + fz * d + rz * l;
  set(x, my + 1.15, z, mx + rx * l * 0.4, my + 0.7, mz + rz * l * 0.4, 0.86);
  return true;
}
/* tyre smoke when a cast car brakes hard or spins its wheels pulling away */
function cineTyres(c, q, dt) {
  const v = c.v || 0,
    a = (v - (q.pv == null ? v : q.pv)) / Math.max(dt, 1e-3);
  q.pv = v;
  if (c.state == 1 || !((a < -7 && v > 2) || (a > 4.5 && v < 15))) return;
  if ((q.st = (q.st || 0) - dt) > 0) return;
  q.st = 0.035 / Math.max(0.5, GFX.cur.fxq);
  const fx = Math.sin(c.yaw),
    fz = -Math.cos(c.yaw),
    rx = Math.cos(c.yaw),
    rz = Math.sin(c.yaw);
  for (const sd of [-1, 1]) {
    const s = smokeNew();
    s.x = c.x - fx * c.hl * 0.75 + rx * sd * c.hw * 0.9;
    s.z = c.z - fz * c.hl * 0.75 + rz * sd * c.hw * 0.9;
    s.y = c.y + 0.2;
    s.vx = -fx * 1.5 + rx * sd * 0.6;
    s.vz = -fz * 1.5 + rz * sd * 0.6;
    s.vy = 0.8;
    s.age = 0;
    s.life = 1.1;
    s.sz = 0.7;
    s.a = 0.34;
    s.fire = 0;
    s.dark = 0;
    s.k = 0;
  }
}
/* does the line wait (for what it shows to happen)? */
function cineHold(D, l, o) {
  if (!o.x) return false;
  for (let k = 0; k < o.x.length; k++) if (!CINE.fired[k]) return CINE.lt < 10;
  const last = Math.max(...CINE.ft);
  return CINE.lt - last < (o.hold || 0) && CINE.lt < 12;
}
/* ---- the camera ---- */
function storyCam() {
  const P0 = {x: CAM.x, y: CAM.y, z: CAM.z, tx: CAM.tx, ty: CAM.ty, tz: CAM.tz, fov: CAM.fov},
    on = CINE.on || '';
  if (STORY.shot != CINE.sh || on != CINE.onk || STORY.shotT < CINE.lst) {
    /* a new shot: a cut, or (b) a move from where the camera was */
    CINE.from = CINE.bd > 0 && CINE.sh ? P0 : null;
    CINE.bt0 = R.time;
    CINE.fix = null;
    CINE.sh = STORY.shot;
    CINE.onk = on;
  }
  CINE.lst = STORY.shotT;
  if (!cineCam()) storyCam0();
  if (CINE.from) {
    const u = sstep(0, CINE.bd, R.time - CINE.bt0),
      F = CINE.from;
    if (u >= 1) {
      CINE.from = null;
      CINE.bd = 0;
    } else
      for (const k of ['x', 'y', 'z', 'tx', 'ty', 'tz', 'fov']) CAM[k] = F[k] + (CAM[k] - F[k]) * u;
  }
  if (CINE.shake > 0) {
    const s = CINE.shake * 0.35,
      t = R.time * 31;
    CAM.x += Math.sin(t) * s;
    CAM.y += Math.sin(t * 1.37 + 1) * s * 0.7;
    CAM.z += Math.cos(t * 0.83) * s;
  }
}
function cineCam() {
  const D = STORY.dlg,
    l = D && D.lines[D.i],
    o = (l && l[2]) || {},
    sh = STORY.shot,
    t = STORY.shotT,
    c = cineWho(CINE.on || o.on);
  if (sh == 'line') return cineLine(cineSet, D);
  if (!c || !['track', 'chase', 'lead', 'pass', 'pan', 'push', 'orbit', 'crane', 'back'].includes(sh)) return false;
  const a = R.alpha,
    Q = {x: lerp(c.px, c.x, a), y: lerp(c.py, c.y, a), z: lerp(c.pz, c.z, a)},
    yw = c.pyaw + angd(c.yaw, c.pyaw) * a,
    mv = c.state != 1 ? yw : Math.atan2(c.vx || Math.sin(yw), -(c.vz || -Math.cos(yw))),
    fx = Math.sin(mv),
    fz = -Math.cos(mv),
    rx = Math.cos(mv),
    rz = Math.sin(mv),
    set = (x, y, z, tx, ty, tz, fov) => {
      CAM.x = x;
      CAM.y = Math.max(y, terrainH(x, z) + 0.6);
      CAM.z = z;
      CAM.tx = tx;
      CAM.ty = ty;
      CAM.tz = tz;
      CAM.fov = fov || 0.8;
    },
    sd = o.side || (D && D.anchor.side) || 1;
  if (sh == 'track') {
    set(Q.x + rx * sd * 5.2 + fx * 2.2, Q.y + 1.3, Q.z + rz * sd * 5.2 + fz * 2.2, Q.x + fx * 2.5, Q.y + 0.6, Q.z + fz * 2.5, 0.82);
    return true;
  }
  if (sh == 'chase') {
    set(Q.x - fx * 9 + rx * 1.2, Q.y + 2.5, Q.z - fz * 9 + rz * 1.2, Q.x + fx * 8, Q.y + 0.8, Q.z + fz * 8, 0.86);
    return true;
  }
  if (sh == 'back') {
    /* over your car's shoulder at who: your car near, who beyond it */
    const P = {x: lerp(C.px, C.x, a), y: lerp(C.py, C.y, a), z: lerp(C.pz, C.z, a)},
      dx = Q.x - P.x,
      dz = Q.z - P.z,
      l = Math.hypot(dx, dz) || 1;
    set(P.x - (dx / l) * 6.5 - (dz / l) * sd * 2.2, P.y + 2.4, P.z - (dz / l) * 6.5 + (dx / l) * sd * 2.2, Q.x, Q.y + 0.6, Q.z, 0.62);
    return true;
  }
  if (sh == 'lead') {
    set(Q.x + fx * 10 + rx * sd * 1.6, Q.y + 1.1, Q.z + fz * 10 + rz * sd * 1.6, Q.x, Q.y + 0.7, Q.z, 0.78);
    return true;
  }
  /* the shots from a fixed place, chosen when the shot starts */
  if (!CINE.fix) {
    if (sh == 'pass') {
      const d = o.d || 45,
        x = Q.x + fx * d - rx * sd * 6.5,
        z = Q.z + fz * d - rz * sd * 6.5;
      CINE.fix = {x, z, y: groundAt(x, z, Q.y + 2) + 1.1};
    } else if (sh == 'pan') CINE.fix = {x: CAM.x, z: CAM.z, y: CAM.y};
    else {
      const ad = D ? Math.atan2(D.anchor.x - Q.x, D.anchor.z - Q.z) : mv;
      CINE.fix = {a: ad + 0.5 * sd};
    }
  }
  const F = CINE.fix;
  if (sh == 'pass' || sh == 'pan') {
    set(F.x, F.y, F.z, Q.x, Q.y + 0.7, Q.z, sh == 'pass' ? 0.72 : 0.8);
    return true;
  }
  if (sh == 'push') {
    const u = sstep(0, 7, t),
      d = 15 - 7 * u;
    set(Q.x + Math.sin(F.a) * d, Q.y + 1.9 - 0.6 * u, Q.z + Math.cos(F.a) * d, Q.x, Q.y + 0.5, Q.z, 0.78 - 0.06 * u);
    return true;
  }
  if (sh == 'orbit') {
    const an = F.a + t * 0.32;
    set(Q.x + Math.sin(an) * 11, Q.y + 3, Q.z + Math.cos(an) * 11, Q.x, Q.y + 0.6, Q.z, 0.84);
    return true;
  }
  if (sh == 'crane') {
    const u = sstep(0, 6, t);
    set(Q.x + Math.sin(F.a) * (7 + 6 * u), Q.y + 1 + 14 * u, Q.z + Math.cos(F.a) * (7 + 6 * u), Q.x, Q.y + 0.6, Q.z, 0.86);
    return true;
  }
  return false;
}
