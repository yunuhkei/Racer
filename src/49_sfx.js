'use strict';
/* (batch 54/55) RECORDED SOUNDS, embedded by build.py as base64 in SFXB64 (sources and licences: racer/assets/sfx/CREDITS.md; all CC0).
   They are decoded when the audio starts; until then (or if decoding fails) the old synthesised sounds play.
   ENGINE: four loops cross-faded by rpm and pitched to it: a real V8 (an AC Cobra, BigSoundBank) at idle and under load for the low and middle revs,
   then two racing-engine takes (OpenGameArt) for the top. Louder than before, and everything goes through a compressor so the engine sits up front without clipping.
   TYRES (real screeching tyres), WIND (strong wind), RAIL SCRAPE and SIREN: loops, their level (and a little pitch) following the car.
   HITS: layered crashes (a low boom + falling sheet steel + glass or debris) with a sub thump under the big ones, so a crash has weight instead of a knock.
   (batch 107) From Freesound, all CC0: a tyre bursting, a splash, a building coming down, a helicopter, horns, cars going past, gravel, a landing, a garage door, an engine start, a till, a click.
   MUSIC: four CC0 tracks (racer/assets/music/CREDITS.md) streamed from <audio> elements, a shuffled playlist, ducked under big crashes, on/off in the pause menu. */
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
  for (const n of ['heli', 'gravel']) L[n] = sfxLoop(x, n);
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
function sfxPlay(name, vol, rate, pan) {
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
  s.start();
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
/* a hit of strength k (0..1): small = a dull metal thud, middle = a sheet-metal crunch, big = a full crash with glass */
function sfxHit(k) {
  const r = () => 0.88 + Math.random() * 0.2;
  if (k > 0.6) {
    sfxPlay(sfxPick(['crashA', 'crashB', 'crashC']), 1.1 + 0.5 * k, r() * 0.95);
    sfxThump(k);
    if (k > 0.8 && Math.random() < 0.7) sfxPlay(sfxPick(['glassA', 'glassB']), 0.5, r());
    musDuck(0.35);
  } else if (k > 0.28) {
    sfxPlay(sfxPick(['hitA', 'hitB', 'hitC']), 0.6 + 1.1 * k, r());
    sfxThump(0.5 * k);
    musDuck(0.6);
  } else sfxPlay(sfxPick(['thud1', 'thud2']), 0.4 + 1.2 * k, r() * 0.9);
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
  /* nitro: a whoosh as it kicks in */
  if (C.boosting && !SFX.prevBoost && !mute) sfxPlay('whoosh', 0.8, 1);
  SFX.prevBoost = C.boosting ? 1 : 0;
}
/* ---------- music: a shuffled playlist of streamed tracks ---------- */
const MUSB64 = [
  /*MUSB64*/
];
const MUS = {on: true, el: null, g: null, i: -1, order: [], urls: [], duck: 1, vol: 0.32};
try {
  MUS.on = localStorage.getItem('racer.music') != 'off';
} catch (e) {}
function musStart(x) {
  if (MUS.el || !MUSB64.length || !AU.master) return;
  try {
    MUS.urls = MUSB64.map(b => {
      const bin = atob(b),
        u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([u], {type: 'audio/mpeg'}));
    });
    MUS.order = MUS.urls.map((_, i) => i).sort(() => Math.random() - 0.5);
    const el = (MUS.el = new Audio());
    el.preload = 'auto';
    el.addEventListener('ended', () => musNext());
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
      else if (MUS.on) el.play().catch(() => {});
    });
    musNext();
  } catch (e) {
    MUS.el = null;
  }
}
function musNext() {
  if (!MUS.el) return;
  MUS.i = (MUS.i + 1) % MUS.order.length;
  MUS.el.src = MUS.urls[MUS.order[MUS.i]];
  if (MUS.on) MUS.el.play().catch(() => {});
}
function musSet(v) {
  MUS.on = !!v;
  try {
    localStorage.setItem('racer.music', MUS.on ? 'on' : 'off');
  } catch (e) {}
  if (!MUS.el) return;
  if (MUS.on) MUS.el.play().catch(() => {});
  else MUS.el.pause();
}
function musDuck(d) {
  MUS.duck = Math.min(MUS.duck, d);
}
/* the music sits under the car; quieter in the pause menu, ducked under a crash and recovering over a second or two */
function musUpdate(t, mute) {
  if (!MUS.el) return;
  MUS.duck = Math.min(1, MUS.duck + 0.012);
  const v = MUS.on ? MUS.vol * (mute ? 0.6 : 1) * MUS.duck : 0;
  if (MUS.g) MUS.g.gain.setTargetAtTime(v, t, 0.08);
  else MUS.el.volume = Math.min(1, v);
}
