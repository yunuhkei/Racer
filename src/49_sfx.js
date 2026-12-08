'use strict';
/* (batch 54/55) RECORDED SOUNDS, embedded by build.py as base64 in SFXB64 (sources and licences: racer/assets/sfx/CREDITS.md; all CC0).
   They are decoded when the audio starts; until then (or if decoding fails) the old synthesised sounds play.
   ENGINE: four loops cross-faded by rpm and pitched to it: a real V8 (an AC Cobra, BigSoundBank) at idle and under load for the low and middle revs,
   then two racing-engine takes (OpenGameArt) for the top. Louder than before, and everything goes through a compressor so the engine sits up front without clipping.
   TYRES (real screeching tyres), WIND (strong wind), RAIL SCRAPE and SIREN: loops, their level (and a little pitch) following the car.
   HITS: layered crashes (a low boom + falling sheet steel + glass or debris) with a sub thump under the big ones, so a crash has weight instead of a knock.
   (batch 107) From Freesound, all CC0: a tyre bursting, a splash, a building coming down, a helicopter, horns, cars going past, gravel, a landing, a garage door, an engine start, a till, a click.
   MUSIC: 14 CC0 tracks (racer/assets/music/CREDITS.md) in three playlists (race, chase, free), streamed from files beside the page, ducked under big crashes, on/off in the pause menu. */
const SFXB64 = {
  /*SFXB64*/
};
const SFX = {buf: {}, ready: false, L: {}, prevBoost: 0};
function sfxLoad(x) {
  const keys = Object.keys(SFXB64);
  if (!keys.length) return;
  let left = keys.length;
  const done = () => {
    if (--left == 0) sfxInit(x);
  };
  for (const k of keys) {
    try {
      const bin = atob(SFXB64[k]),
        u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const p = x.decodeAudioData(
        u.buffer,
        b => {
          SFX.buf[k] = b;
          done();
        },
        () => done()
      );
      if (p && p.catch) p.catch(() => {});
    } catch (e) {
      done();
    }
  }
}
/* a looping source with its own gain, silent until audioUpdate turns it up */
function sfxLoop(x, name) {
  const b = SFX.buf[name];
  if (!b) return null;
  const s = x.createBufferSource();
  s.buffer = b;
  s.loop = true;
  const g = x.createGain();
  g.gain.value = 0;
  s.connect(g);
  g.connect(AU.master);
  s.start();
  return {s, g};
}
const SFX_ENG = ['v8idle', 'v8load', 'eng1', 'eng2'],
  SFX_F0 = [65.2, 70.9, 64.9, 76.3],
  SFX_EG = [2.4, 1, 0.85, 0.85],
  SFX_EC = [0.22, 0.5, 0.78, 1.02];
function sfxInit(x) {
  if (!AU.master) return;
  const L = SFX.L;
  /* the batch 107 effects (embedded on their own; the recorded engine and the rest are parked in build.py since batch 56) */
  for (const n of ['heli', 'gravel', 'squeal', 'boost']) L[n] = sfxLoop(x, n); /* (batch 112) a tyre-squeal loop for drifts and a rocket-burn loop under the nitro */
  SFX.ic = IMP.n;
  SFX.fx = true;
  sfxStart();
  if (!SFX.buf.v8idle) return;
  L.eng = SFX_ENG.map(n => sfxLoop(x, n)).filter(Boolean);
  for (const n of ['skid', 'wind', 'scrape', 'siren']) L[n] = sfxLoop(x, n);
  SFX.ready = L.eng.length == SFX_ENG.length;
}
/* (batch 107) how far the engine has faded back in after being started (0 .. 1), for the recorded and the synthesised engine alike */
function sfxEngK(t) {
  return SFX.startT != null ? Math.min(1, Math.max(0, (t - SFX.startT - 0.5) / 1.4)) : 1;
}
/* a one-shot: name, volume, pitch */
function sfxPlay(name, vol, rate, pan, dl) {
  if (!AU.ready || !SFX.buf[name] || !(vol > 0.005)) return;
  const x = AU.ctx,
    s = x.createBufferSource();
  s.buffer = SFX.buf[name];
  s.playbackRate.value = rate || 1;
  const g = x.createGain();
  g.gain.value = vol;
  s.connect(g);
  if (pan && x.createStereoPanner) {
    const p = x.createStereoPanner();
    p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
    g.connect(p);
    p.connect(AU.master);
  } else g.connect(AU.master);
  s.start(dl ? x.currentTime + dl : 0);
}
/* (batch 107) a sound from a place in the world: quieter with distance (half at about 15 m), panned to the side it is on */
function sfxAt(name, vol, rate, x, z) {
  const dx = x - C.x,
    dz = z - C.z,
    d = Math.hypot(dx, dz);
  if (d > 160) return;
  const side = (dx * Math.cos(C.yaw) + dz * Math.sin(C.yaw)) / Math.max(4, d);
  sfxPlay(name, vol / (1 + d / 15), rate, side * 0.8);
}
/* the engine being started (the first time the sound comes on, and driving out of a garage): the engine loops fade in under it */
function sfxStart() {
  if (!SFX.buf.start) return;
  sfxPlay('start', 0.45, 1);
  SFX.startT = AU.ctx.currentTime;
}
/* a menu or console button */
function sfxClick() {
  sfxPlay('click', 0.35, 0.95 + Math.random() * 0.1);
}
/* money in or out: the till */
function sfxCash() {
  sfxPlay('cash', 0.45, 1);
}
/* a landing after a jump: the suspension bottoming out on the road, harder for a harder landing */
function sfxLand(imp) {
  if (imp > 3) sfxPlay('land', Math.min(1.3, 0.25 + imp / 12), 0.9 + Math.random() * 0.15);
}
/* a horn from a traffic car (after you hit it or cut it up close) */
function sfxHorn(c) {
  if (!c || !c.alive) return;
  const k = (c.seed | 0) % 3;
  sfxAt(['hornA', 'hornB', 'hornC'][k], [0.55, 0.42, 0.38][k] /* levelled: the three takes differ in loudness */, [1, 0.92, 1.06][(c.seed >> 2) % 3 | 0] || 1, c.x, c.z);
}
/* the spikes: a tyre bursting and the air going out of it */
function sfxTyrePop() {
  if (!SFX.buf.tyrepop) return false;
  sfxPlay('tyrepop', 1.4, 1);
  sfxThump(0.45);
  return true;
}
/* a building coming down: concrete and steel falling, over a rumble */
function sfxCollapse(k) {
  if (!SFX.buf.collapse) return false;
  sfxPlay('collapse', 0.6 + 0.6 * k, 0.85 + Math.random() * 0.15);
  if (SFX.buf.rubble) sfxPlay('rubble', 0.35 + 0.4 * k, 0.8 + Math.random() * 0.1, 0, 0.35); /* (batch 112) and the rubble after it */
  sfxThump(k);
  musDuck(0.4);
  return true;
}
/* cars going past you: a whoosh timed to the moment of passing (it is started 0.8 s before, as the sound peaks 1.1 s in), louder and higher the faster they go past; and the horns waiting to sound */
function sfxCars(t, mute) {
  if (typeof TR == 'undefined' || !TR.cars) return;
  const dt = Math.min(0.1, Math.max(0, t - (SFX.ct || t)));
  SFX.ct = t;
  for (const c of TR.cars) {
    if (!c.alive) continue;
    if (c.hornT > 0) {
      c.hornT -= dt;
      if (c.hornT <= 0 && !mute) sfxHorn(c);
    }
    const rx = c.x - C.x,
      rz = c.z - C.z,
      d2 = rx * rx + rz * rz;
    if (d2 > 3600 || (c.pbT && t - c.pbT < 2.5)) continue;
    const vx = (c.vx || 0) - C.vx,
      vz = (c.vz || 0) - C.vz,
      v2 = vx * vx + vz * vz;
    if (v2 < 14 * 14) continue;
    const tca = -(rx * vx + rz * vz) / v2;
    if (tca < 0.6 || tca > 0.85) continue;
    const mx = rx + vx * tca,
      mz = rz + vz * tca,
      miss = Math.hypot(mx, mz);
    if (miss > 5.5) continue;
    c.pbT = t;
    if (mute) continue;
    const v = Math.sqrt(v2),
      side = (mx * Math.cos(C.yaw) + mz * Math.sin(C.yaw)) / Math.max(1, miss);
    sfxPlay('passby', Math.min(0.8, (v / 50) * (1.4 - miss / 6)), Math.max(0.8, Math.min(1.35, 0.75 + v / 70)), side * 0.7);
    /* a driver you scream past within a couple of metres leans on the horn now and then */
    if (c.kind == 0 && miss < 2.6 && v > 22 && Math.random() < 0.35) c.hornT = 0.5 + Math.random() * 0.3;
  }
}
const sfxPick = a => a[Math.floor(Math.random() * a.length)];
/* a low sub thump (felt more than heard): the weight of a big hit */
function sfxThump(k) {
  try {
    const x = AU.ctx,
      t = x.currentTime,
      o = x.createOscillator(),
      g = x.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.35);
    g.gain.setValueAtTime(1.1 * k, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g);
    g.connect(AU.master);
    o.start(t);
    o.stop(t + 0.5);
  } catch (e) {}
}
/* a hit of strength k (0..1): small = a dull metal thud, middle = a sheet-metal crunch, big = a full crash with glass.
   (batch 112) six big crashes, five crunches, two thuds, layered at random (the same hit twice never sounds the same) */
function sfxHit(k) {
  const r = () => 0.88 + Math.random() * 0.2;
  SFX.impT = AU.ctx.currentTime;
  SFX.impK = k;
  if (k > 0.6) {
    sfxPlay(sfxPick(['crashA', 'crashB', 'crashC', 'crashD', 'crashE', 'crashF']), 0.95 + 0.5 * k, r() * 0.95);
    if (Math.random() < 0.5) sfxPlay(sfxPick(['hitA', 'hitB', 'hitC', 'hitD']), 0.5 * k, r() * 0.9, 0, 0.03);
    sfxThump(k);
    if (k > 0.75 && Math.random() < 0.75) sfxPlay(sfxPick(['glassA', 'glassB']), 0.45 + 0.2 * k, r(), 0, 0.04);
    if (k > 0.9 && Math.random() < 0.5) sfxPlay('scrapfall', 0.35, r(), 0, 0.15) /* bits of the car coming off */;
    musDuck(0.35);
  } else if (k > 0.28) {
    sfxPlay(sfxPick(['hitA', 'hitB', 'hitC', 'hitD', 'hitE']), 0.55 + 1.0 * k, r());
    if (Math.random() < 0.35) sfxPlay(sfxPick(['scr1', 'scr2', 'scr3']), 0.25 + 0.3 * k, r(), 0, 0.05);
    sfxThump(0.5 * k);
    musDuck(0.6);
  } else sfxPlay(sfxPick(['thud1', 'thud2', 'hitE']), 0.35 + 1.1 * k, r() * 0.9);
}
/* (batch 112) a metal pole or a lamp post: a ringing clang, harder the faster */
function sfxClang(sp) {
  if (!SFX.buf.clangA) return false;
  const k = Math.min(1, sp / 40);
  sfxPlay(sfxPick(['clangA', 'clangB', 'clangC']), 0.45 + 0.6 * k, 0.85 + Math.random() * 0.25);
  if (k > 0.4) sfxPlay(sfxPick(['hitD', 'hitE']), 0.4 * k, 0.9 + Math.random() * 0.15);
  sfxThump(0.35 * k);
  SFX.impT = AU.ctx.currentTime;
  SFX.impK = k;
  return true;
}
/* (batch 112) smashing straight through a building: the crash, concrete and glass giving way, the rubble coming down behind you */
function sfxPunch(k) {
  if (!SFX.buf.concrete) return sfxCollapse(1);
  sfxPlay(sfxPick(['crashA', 'crashD', 'crashE', 'crashF']), 1.3, 0.85 + Math.random() * 0.1);
  sfxPlay('concrete', 1.1, 0.8 + Math.random() * 0.1, 0, 0.02);
  sfxPlay(sfxPick(['glassA', 'glassB']), 0.7, 0.9 + Math.random() * 0.15, 0, 0.06);
  sfxPlay('rubble', 0.6 + 0.4 * k, 0.9 + Math.random() * 0.1, 0, 0.22);
  sfxPlay('scrapfall', 0.4, 0.9, 0, 0.45);
  sfxThump(1);
  musDuck(0.25);
  SFX.impT = AU.ctx.currentTime + 0.3;
  SFX.impK = 2;
  return true;
}
/* (batch 112) a racer you wrecked in an event: a crash out there, with the glass */
function sfxTakedown(c) {
  if (!SFX.buf.crashA) return;
  if (c) sfxAt(sfxPick(['crashB', 'crashD', 'crashE']), 1.8, 0.95, c.x, c.z);
  sfxPlay(sfxPick(['glassA', 'glassB']), 0.35, 1.05, 0, 0.05);
}
/* (batch 112) a short release of air when the nitro runs out or you let go (a blow-off valve) */
function sfxPsst(k) {
  try {
    const x = AU.ctx,
      t = x.currentTime,
      n = AU.mkNoise(),
      f = x.createBiquadFilter(),
      g = x.createGain();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(4200, t);
    f.frequency.exponentialRampToValueAtTime(1600, t + 0.35);
    f.Q.value = 0.9;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3 * k, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    n.connect(f);
    f.connect(g);
    g.connect(AU.master);
    n.start(t);
    n.stop(t + 0.45);
  } catch (e) {}
}
/* (batch 112) a short synthesised jingle: the end of an event (up for a win, down for a loss) */
function sfxJingle(win) {
  try {
    const x = AU.ctx,
      t0 = x.currentTime,
      N = win ? [523, 659, 784, 1047] : [440, 370, 311, 247];
    N.forEach((f, i) => {
      const t = t0 + i * (win ? 0.11 : 0.16),
        o = x.createOscillator(),
        o2 = x.createOscillator(),
        g = x.createGain();
      o.type = 'triangle';
      o2.type = 'square';
      o.frequency.value = f;
      o2.frequency.value = f * 2;
      const d = i == N.length - 1 ? 0.6 : 0.16;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      const g2 = x.createGain();
      g2.gain.value = 0.18;
      o.connect(g);
      o2.connect(g2);
      g2.connect(g);
      g.connect(AU.master);
      o.start(t);
      o2.start(t);
      o.stop(t + d + 0.05);
      o2.stop(t + d + 0.05);
    });
  } catch (e) {}
}
/* (batch 112) every new impact the car took (walls, buildings, poles, banks; traffic and landings have their own sounds): a sound for what it was and how hard */
function sfxImpacts(t, mute) {
  if (SFX.ic == null || IMP.n === SFX.ic) return;
  const k0 = Math.min(IMP.n - SFX.ic, IMP.q.length);
  SFX.ic = IMP.n;
  if (mute) return;
  let best = null;
  for (let i = IMP.q.length - k0; i < IMP.q.length; i++) {
    const r = IMP.q[i];
    if ((r.src == 0 || r.src == 1) && (!best || r.vn > best.vn)) best = r;
  }
  if (!best || best.vn < 2) return;
  const k = Math.min(1, best.vn / 30);
  if (t - (SFX.impT || -9) < (k > 0.5 ? 0.15 : 0.4) && k <= (SFX.impK || 0) * 1.25) return; /* one sound per hit, not one per frame of a scrape */
  if (best.kind == 1) sfxClang(best.vn);
  else if (best.src == 1) {
    sfxPlay(sfxPick(['thud1', 'thud2']), 0.3 + 0.8 * k, 0.75 + Math.random() * 0.1);
    sfxThump(0.6 * k);
    SFX.impT = t;
    SFX.impK = k;
  } else {
    sfxHit(Math.max(0.15, k));
    if (best.kind == 2 && SFX.buf.concrete) sfxPlay('concrete', 0.3 + 0.5 * k, 1.1);
  }
}
/* every frame, after the synthesised mix: the recorded loops take over (the synth is silenced) */
/* (batch 107) the effects that play with either engine: the helicopter, gravel, a splash, cars going past and horns */
function sfxFx(t, mute) {
  if (!SFX.fx) return;
  const L = SFX.L,
    set = (o, v, tc) => {
      if (o) o.g.gain.setTargetAtTime(v, t, tc || 0.05);
    },
    rate = (o, v) => {
      if (o) o.s.playbackRate.setTargetAtTime(v, t, 0.05);
    };
  /* the helicopter (recorded rotor, it was synthesised) */
  if (L.heli) {
    if (AU.heliG) AU.heliG.gain.setTargetAtTime(0, t, 0.05);
    set(L.heli, mute || typeof HELI == 'undefined' ? 0 : Math.max(0, 1 - HELI.near / 350) * 0.7, 0.2);
  }
  /* off the asphalt: gravel and dirt under the tyres, with speed */
  {
    const off = !mute && C.grounded && !C.onRoad && !(C.wet > 0) ? Math.min(1, C.speed / 22) : 0;
    set(L.gravel, off * 1.3, 0.08);
    rate(L.gravel, 0.8 + Math.min(0.5, C.speed / 60));
  }
  /* into the water */
  if (C.wet > 0 && !SFX.wet && !mute) sfxPlay('splash', Math.min(1.2, 0.5 + C.speed / 30), 0.9);
  SFX.wet = C.wet > 0 ? 1 : 0;
  sfxCars(t, mute);
  sfxImpacts(t, mute);
  /* (batch 112) DRIFTING: a real tyre squeal under the synthesised hiss (which drops back), a chirp as the tail steps out */
  {
    const dr = !mute && C.grounded ? (C.drift > 0.3 || C.dActive ? Math.max(C.drift, Math.min(1, C.slip * 3)) : C.slip > 0.22 && C.speed > 9 ? Math.min(1, (C.slip - 0.22) * 3) : 0) : 0,
      sp = Math.min(1, C.speed / 14);
    if (L.squeal) {
      set(L.squeal, dr * sp * 0.75, dr > 0 ? 0.04 : 0.09);
      rate(L.squeal, 0.88 + 0.22 * Math.min(1, (C.slip || 0) * 2) + Math.min(0.12, C.speed / 400));
      if (AU.tireG) AU.tireG.gain.setTargetAtTime(dr * 0.04, t, 0.05);
    }
    if (dr > 0.45 && (SFX.dr || 0) < 0.2 && C.speed > 10 && t - (SFX.chT || -9) > 0.9) {
      sfxPlay('chirp', 0.35 + 0.25 * sp, 0.92 + Math.random() * 0.16);
      SFX.chT = t;
    }
    SFX.dr = dr;
  }
  /* (batch 112) NITRO: a kick and a whoosh as it lights, a rocket burn while it lasts (higher with speed), a hiss of air when it stops */
  {
    const b = !mute && C.boosting ? 1 : 0;
    if (b && !SFX.bo) {
      sfxPlay('nitro', 0.55, 1 + Math.random() * 0.06);
      sfxPlay('whoosh', 0.45, 1.05);
      SFX.boT = t;
    } else if (!b && SFX.bo && t - (SFX.boT || 0) > 0.35) sfxPsst(0.8);
    SFX.bo = b;
    set(L.boost, b * 0.32, b ? 0.06 : 0.22);
    rate(L.boost, 0.9 + Math.min(0.45, C.speed / 140));
  }
  /* (batch 112) a jump: the air rushing past once the car has been off the ground a moment at speed */
  if (!C.grounded && (C.air || 0) > 0.3 && C.speed > 22 && !SFX.airW && !mute) {
    sfxPlay('whoosh', Math.min(0.5, 0.15 + C.speed / 160), 0.8 + Math.random() * 0.1);
    SFX.airW = 1;
  } else if (C.grounded) SFX.airW = 0;
  /* (batch 112) onto a guard rail: a metal screech as the scrape starts */
  if (C.railT > 0 && !SFX.rail && !mute) sfxPlay(sfxPick(['scr1', 'scr2', 'scr3']), Math.min(0.8, 0.25 + C.speed / 90), 0.9 + Math.random() * 0.2);
  SFX.rail = C.railT > 0 ? 1 : 0;
}
function sfxUpdate(t, rpm, sp, mute) {
  sfxFx(t, mute);
  if (!SFX.ready) return;
  const L = SFX.L,
    set = (o, v, tc) => {
      if (o) o.g.gain.setTargetAtTime(v, t, tc || 0.05);
    },
    rate = (o, v) => {
      if (o) o.s.playbackRate.setTargetAtTime(v, t, 0.05);
    };
  AU.gain.gain.setTargetAtTime(0, t, 0.05);
  AU.windG.gain.setTargetAtTime(0, t, 0.05);
  AU.tireG.gain.setTargetAtTime(0, t, 0.05);
  if (AU.scrG) AU.scrG.gain.setTargetAtTime(0, t, 0.05);
  if (AU.sirG) AU.sirG.gain.setTargetAtTime(0, t, 0.1);
  /* engine: the four takes cross-faded (equal power) by rpm and pitched to it */
  const f = 55 + rpm * 110,
    thr = IN.thr || IN.auto ? 1 : 0,
    eStart = sfxEngK(t) /* (batch 107) the engine fades in for 1.4 s after it is started */,
    vE = mute ? 0 : eStart * (0.5 + 0.35 * rpm + 0.14 * thr + (C.boosting ? 0.1 : 0));
  let ws = 0;
  const W = SFX_EC.map(c => {
    const w = Math.exp(-Math.pow((rpm - c) / 0.17, 2));
    ws += w;
    return w;
  });
  L.eng.forEach((o, i) => {
    set(o, vE * SFX_EG[i] * Math.sqrt(W[i] / ws), 0.04);
    rate(o, Math.max(0.6, Math.min(2.6, f / SFX_F0[i])));
  });
  /* tyres: drifting, sliding, a hard landing */
  const sk = mute
    ? 0
    : (C.grounded && (C.drift > 0.3 || C.dActive) ? 0.4 * Math.max(C.drift, Math.min(1, C.slip * 3)) : 0) + (C.hit > 3 ? 0.12 : 0);
  set(L.skid, sk * 1.3, 0.05);
  rate(L.skid, 0.85 + 0.3 * Math.min(1, (C.slip || 0) * 2));
  /* wind: with speed, louder in a tow */
  set(L.wind, mute ? 0 : sp * sp * 0.4 * (1 + 1.2 * (C.tow || 0)), 0.1);
  rate(L.wind, 0.75 + 0.6 * sp);
  /* metal on a guard rail */
  {
    const on = C.railT > 0 && !mute;
    set(L.scrape, on ? 0.3 + 0.35 * Math.min(1, C.speed / 45) : 0, on ? 0.015 : 0.06);
    rate(L.scrape, 0.8 + Math.min(0.6, C.speed / 80));
  }
  /* the siren of the nearest chasing cop */
  set(L.siren, mute ? 0 : COP.sirenVol * 0.3, 0.1);
}
/* ---------- music: three playlists picked by what you are doing (batch 112) ----------
   14 CC0 tracks (racer/assets/music/CREDITS.md) ship as files beside the page (assets/music/mN.mp3), not inside it: each is fetched when it is about to play
   (the artifact host only lets media play from blob: URLs, so fetch -> blob; a local file:// page falls back to the plain URL), the last three are kept.
   RACE in an event, CHASE with the police after you (or in an escape), FREE otherwise. A change of mood that holds for 2.5 s fades the track out over
   about a second and starts one of the new mood; a track that ends is followed by the next of the same mood. Shuffled per mood, never the same track twice running. */
const MUSL = [
  ['m1', 'race'], ['m5', 'race'], ['m6', 'race'], ['m7', 'race'], ['m8', 'race'],
  ['m9', 'chase'], ['m10', 'chase'], ['m11', 'chase'], ['m12', 'chase'],
  ['m2', 'free'], ['m3', 'free'], ['m4', 'free'], ['m13', 'free'], ['m14', 'free']
];
const MUS = {on: true, el: null, g: null, duck: 1, vol: 0.32, fade: 0, mood: null, want: 'free', wantT: 0, cur: -1, ord: {}, oi: {}, cache: {}, keep: [], tok: 0, dir: 'assets/music/', fails: 0, lt: 0};
try {
  MUS.on = localStorage.getItem('racer.music') != 'off';
} catch (e) {}
/* what the music should be doing now */
function musMood() {
  if (typeof EV != 'undefined' && EV.run) return EV.run.ev && /escape|bust|heat/.test(EV.run.ev.type || '') ? 'chase' : 'race';
  if (typeof COP != 'undefined' && COP.heat > 0) return 'chase';
  return 'free';
}
function musStart(x) {
  if (MUS.el || !MUSL.length || !AU.master) return;
  try {
    const el = (MUS.el = new Audio());
    el.preload = 'auto';
    el.addEventListener('ended', () => musPlay(MUS.mood || musMood()));
    el.addEventListener('error', () => {
      if (++MUS.fails < 6) setTimeout(() => musPlay(MUS.mood || musMood()), 1500);
    });
    try {
      const src = x.createMediaElementSource(el);
      MUS.g = x.createGain();
      MUS.g.gain.value = 0;
      src.connect(MUS.g);
      MUS.g.connect(x.destination);
    } catch (e) {
      MUS.g = null;
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) el.pause();
      else if (MUS.on && el.src) el.play().catch(() => {});
    });
    MUS.want = musMood();
    musPlay(MUS.want);
  } catch (e) {
    MUS.el = null;
  }
}
/* the next track of a mood (shuffled, not the one just played) */
function musPick(mood) {
  const ids = [];
  MUSL.forEach((m, i) => {
    if (m[1] == mood) ids.push(i);
  });
  if (!ids.length) return -1;
  let o = MUS.ord[mood];
  if (!o || MUS.oi[mood] >= o.length) {
    o = MUS.ord[mood] = ids.sort(() => Math.random() - 0.5);
    if (o.length > 1 && o[0] == MUS.cur) o.push(o.shift());
    MUS.oi[mood] = 0;
  }
  return o[MUS.oi[mood]++];
}
/* a track's playable URL: fetched into a blob (kept for the last three), or the file's own URL if fetch is not allowed (file://) */
function musUrl(i, cb) {
  if (MUS.cache[i]) return cb(MUS.cache[i]);
  const u = MUS.dir + MUSL[i][0] + '.mp3';
  const plain = () => cb(location.protocol == 'file:' ? u : null);
  if (location.protocol == 'file:') return plain(); /* (a page opened from disk cannot fetch; it plays the file directly) */
  try {
    fetch(u)
      .then(r => (r.ok ? r.blob() : Promise.reject()))
      .then(b => {
        const bu = URL.createObjectURL(b.type ? b : new Blob([b], {type: 'audio/mpeg'}));
        MUS.cache[i] = bu;
        MUS.keep.push(i);
        while (MUS.keep.length > 3) {
          const k = MUS.keep.shift();
          if (k != i && MUS.cache[k]) {
            URL.revokeObjectURL(MUS.cache[k]);
            delete MUS.cache[k];
          }
        }
        cb(bu);
      })
      .catch(plain);
  } catch (e) {
    plain();
  }
}
function musPlay(mood) {
  if (!MUS.el) return;
  const i = musPick(mood),
    tok = ++MUS.tok;
  MUS.mood = mood;
  if (i < 0) return;
  musUrl(i, u => {
    if (tok != MUS.tok || !MUS.el) return;
    if (!u) {
      if (++MUS.fails < 6) setTimeout(() => tok == MUS.tok && musPlay(mood), 3000);
      return;
    }
    MUS.cur = i;
    MUS.el.src = u;
    MUS.fade = 0;
    if (MUS.on) MUS.el.play().catch(() => {});
  });
}
function musNext() {
  musPlay(MUS.mood || musMood());
}
function musSet(v) {
  MUS.on = !!v;
  try {
    localStorage.setItem('racer.music', MUS.on ? 'on' : 'off');
  } catch (e) {}
  if (!MUS.el) return;
  if (MUS.on && MUS.el.src) MUS.el.play().catch(() => {});
  else MUS.el.pause();
}
function musDuck(d) {
  MUS.duck = Math.min(MUS.duck, d);
}
/* the music sits under the car; quieter in the pause menu, ducked under a crash and recovering over a second or two; it follows the mood */
function musUpdate(t, mute) {
  if (!MUS.el) return;
  const dt = Math.min(0.1, Math.max(0, t - (MUS.lt || t)));
  MUS.lt = t;
  const w = musMood();
  if (w != MUS.want) {
    MUS.want = w;
    MUS.wantT = 0;
  } else MUS.wantT += dt;
  const change = MUS.want != MUS.mood && MUS.wantT > (MUS.want == 'free' ? 4 : 1.5); /* into a race or a chase quickly, back to cruising after a few calm seconds */
  if (change) {
    MUS.fade = Math.max(0, MUS.fade - dt * 1.1);
    if (MUS.fade <= 0.02) musPlay(MUS.want);
  } else MUS.fade = Math.min(1, MUS.fade + dt * 0.8);
  MUS.duck = Math.min(1, MUS.duck + 0.012);
  const v = MUS.on ? MUS.vol * (mute ? 0.6 : 1) * MUS.duck * MUS.fade * (MUS.mood == 'free' ? 0.85 : 1) : 0;
  if (MUS.g) MUS.g.gain.setTargetAtTime(v, t, 0.08);
  else MUS.el.volume = Math.min(1, v);
}
