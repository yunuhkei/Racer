'use strict';
/* ===== the player's car: build a body from a spec, upload it, give it its handling ===== */
const CD = {
  fo: 1.38,
  ro: 1.33,
  hw: 0.68
}; /* where the four wheels touch the ground (m from the middle, sideways), used by the physics to read the road under the car */
function _mkMesh(gl, B, colFor, keepAb) {
  const nv = B.nv,
    ab = new ArrayBuffer(nv * 16),
    i16 = new Int16Array(ab),
    i8 = new Int8Array(ab),
    b8 = new Uint8Array(ab);
  for (let v = 0; v < nv; v++) {
    i16[v * 8] = Math.round(_cl(B.P[v * 3], -3.99, 3.99) * 8192);
    i16[v * 8 + 1] = Math.round(_cl(B.P[v * 3 + 1], -3.99, 3.99) * 8192);
    i16[v * 8 + 2] = Math.round(_cl(B.P[v * 3 + 2], -3.99, 3.99) * 8192);
    i16[v * 8 + 3] = 0;
    i8[v * 16 + 8] = Math.round(B.N[v * 3] * 127);
    i8[v * 16 + 9] = Math.round(B.N[v * 3 + 1] * 127);
    i8[v * 16 + 10] = Math.round(B.N[v * 3 + 2] * 127);
    i8[v * 16 + 11] = B.M[v];
    const c = colFor(B.M[v]),
      sh = B.S ? B.S[v] : 1;
    b8[v * 16 + 12] = c[0] * sh;
    b8[v * 16 + 13] = c[1] * sh;
    b8[v * 16 + 14] = c[2] * sh;
    b8[v * 16 + 15] = 255;
  }
  const idx = new Uint16Array(B.I.length);
  for (let i = 0; i < idx.length; i++) idx[i] = B.I[i];
  return {
    vb: mkBuf(gl.ARRAY_BUFFER, ab, gl.DYNAMIC_DRAW),
    ib: mkBuf(gl.ELEMENT_ARRAY_BUFFER, idx),
    n: idx.length,
    gf: B.glassFrom != null ? B.glassFrom : idx.length,
    pr: B.pr,
    gpr: B.gpr,
    ab
  };
}
/* build the mesh of a car definition and make it THE car: body, wheels, materials, paint, light positions, dimensions, wheel contact points */
const CAR_FIN = [
    [0, 0, 0, 0.05],
    [1, 0, 0, 1],
    [0.3, 1, 0, 0.45],
    [0, 0, 1, 0]
  ],
  CAR_FIN_NAME = ['SOLID', 'METALLIC', 'PEARL', 'MATTE'];
/* the paint uniforms of the car program (the player's car; the helicopter passes its own) */
function carPaintU(P, paint, paint2, fin, seam) {
  const gl = G.gl;
  gl.uniform3fv(P.u.uPaint, paint);
  gl.uniform3fv(P.u.uPaint2, paint2 || paint);
  gl.uniform4fv(P.u.uPt, fin || CAR_FIN0);
  const s = seam || CAR_SEAM0;
  gl.uniform4f(P.u.uSm, s[0], s[1], s[2], s[3]);
  gl.uniform4f(P.u.uSm2, s[4], s[5], s[6], s[7]);
  gl.uniform4f(P.u.uSm3, s[8], s[9], R.pxm || 0.002, 0);
}
const CAR_FIN0 = new Float32Array(4),
  CAR_SEAM0 = new Float32Array(12);
/* (batch 172) NEW CARS: the models made in Blender (models/, exported by carkit.py into assets/cars/<id>.bin; BCARS lists them, id: version).
   Switch: pause, GRAPHICS page, NEW CARS (?bc=1 / ?bc=0 in the address too). Only the look changes: the handling, the wheel contact points and the
   collision size stay those of the car's spec. Off, the car is built from its spec as before. */
const BCARS = {
  /*BCARS*/
};
const BC = {on: false};
try {
  BC.on = localStorage.getItem('racer.bc') != '0';
  const q = new URLSearchParams(location.search).get('bc');
  if (q) BC.on = q == '1';
} catch (e) {}
function bcSet(v) {
  BC.on = !!v;
  try {
    localStorage.setItem('racer.bc', v ? '1' : '0');
  } catch (e) {}
  if (typeof CARM != 'undefined' && CARM.def && typeof carInstall == 'function') carInstall(CARM.def, CARM.paintSel);
}
/* (batch 174) each model is a file beside the page, assets/cars/<id>.bin, fetched the first time the car is used; until it arrives (or if it cannot be
   fetched, as when the page is opened as a file) the car keeps its generated body, then it is put on the car */
const BC_D = {},
  BC_Q = {};
/* (batch 175) every car also has a light copy, assets/cars/<id>_lo.bin (about 9k triangles, what a racer's generated body costs), for the racers (61_trafficgl.js) */
function bcHas(def, lo) {
  if (!BC.on || !BCARS[def.id]) return false;
  if (BC_D[def.id + (lo ? '_lo' : '')]) return true;
  bcFetch(def.id, lo);
  return false;
}
function bcFetch(id, lo, done) {
  const key = id + (lo ? '_lo' : '');
  if (BC_Q[key] || typeof fetch != 'function') return;
  BC_Q[key] = 1;
  fetch('assets/cars/' + key + '.bin?v=' + BCARS[id])
    .then(r => (r.ok ? r.arrayBuffer() : null))
    .then(buf => {
      if (!buf) return;
      const dv = new DataView(buf),
        hl = dv.getUint32(0, true),
        d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
      let o = 4 + hl;
      const al = n => (n + 3) & ~3;
      d.P = new Int16Array(buf, o, d.nv * 3);
      o += al(d.nv * 6);
      d.N = new Int8Array(buf, o, d.nv * 3);
      o += al(d.nv * 3);
      d.M = new Uint8Array(buf, o, d.nv);
      o += al(d.nv);
      d.I = new Uint16Array(buf, o, d.ni);
      BC_D[key] = d;
      if (lo) {
        if (typeof trBcArrived == 'function') trBcArrived(id);
        return;
      }
      /* put it on now only if the car is undamaged (installing a body repairs it); otherwise at the next install (garage, repair, respawn) */
      if (BC.on && typeof CARM != 'undefined' && CARM.def && CARM.def.id == id && !(typeof DMG != 'undefined' && DMG.hp < 0.999)) carInstall(CARM.def, CARM.paintSel);
    })
    .catch(() => {});
}
/* the parts that can come off (bonnet 1, boot lid 2, doors 3 right / 4 left, bumpers 5 front / 6 rear, mirrors 7 right / 8 left), found by where each
   triangle is, as cgParts does for the generated bodies: each part gets vertices of its own and a hinge (66_parts.js swings and drops them) */
function bcParts(B, d) {
  const P = B.P,
    N = B.N,
    M = B.M,
    I = B.I,
    L = d.L,
    nv = M.length,
    nb = Math.ceil(L / 0.05) + 2,
    top = new Float32Array(nb),
    hw = new Float32Array(nb),
    bin = sd => _cl(Math.round(sd / 0.05), 0, nb - 1);
  for (let v = 0; v < nv; v++) {
    if (M[v] != CGM.paint) continue;
    const x = Math.abs(P[v * 3]),
      y = P[v * 3 + 1],
      b = bin(P[v * 3 + 2] + L / 2);
    if (x < 0.3) top[b] = Math.max(top[b], y);
    if (y > 0.3 && y < 0.8) hw[b] = Math.max(hw[b], x);
  }
  for (let b = 1; b < nb; b++) {
    if (!top[b]) top[b] = top[b - 1];
    if (!hw[b]) hw[b] = hw[b - 1];
  }
  for (let b = nb - 2; b >= 0; b--) {
    if (!top[b]) top[b] = top[b + 1];
    if (!hw[b]) hw[b] = hw[b + 1];
  }
  const fo = L / 2 + d.fz,
    wb = d.rz - d.fz,
    sill = 0.25,
    rb = _cl(fo - d.rf - 0.1, 0.2, 0.46),
    rs = Math.min(L - 0.2, Math.max(L - 0.52, fo + wb + d.rr + 0.14)),
    hs1 = d.cowl - 0.04,
    ts0 = Math.min(d.roofR + 0.3, rs - 0.35),
    dS0 = fo + d.rf + 0.12,
    dS1 = fo + wb - d.rr - 0.14;
  const classify = (cx, cy, cz, nx, ny, m) => {
    const sd = cz + L / 2,
      ax = Math.abs(cx),
      b = bin(sd);
    if (m == CGM.paint && cy > 0.6 && ax > hw[b] + 0.05 && sd > d.cowl - 0.5 && sd < d.cowl + 0.4) return cx > 0 ? 7 : 8;
    if (cy < sill + 0.03) return 0;
    if (sd < rb) return 5;
    if (sd > rs) return 6;
    if (m == CGM.glass && !(sd >= dS0 && sd <= dS1 && Math.abs(nx) > 0.5)) return 0;
    if (sd >= rb && sd <= hs1 && hs1 - rb > 0.3 && ny > 0.3 && ax <= hw[b] * 0.85 && cy >= top[b] - 0.12) return 1;
    if (sd >= ts0 && sd <= rs && ny > 0.3 && ax <= hw[b] * 0.85 && cy >= top[b] - 0.12) return 2;
    if (dS1 - dS0 > 0.6 && sd >= dS0 && sd <= dS1 && Math.abs(nx) > 0.5 && ax > 0.45 * hw[b] && cy > sill + 0.12 && m != CGM.head && m != CGM.tail) return cx > 0 ? 3 : 4;
    return 0;
  };
  const map = new Map(),
    dup = (v, p) => {
      const k = v * 16 + p;
      let r = map.get(k);
      if (r === undefined) {
        r = B.v(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1], N[v * 3 + 2], M[v], 1);
        B.Pt[r] = p;
        map.set(k, r);
      }
      return r;
    };
  const nt = I.length;
  for (let t = 0; t < nt; t += 3) {
    const a = I[t],
      b = I[t + 1],
      c = I[t + 2];
    const p = classify(
      (P[a * 3] + P[b * 3] + P[c * 3]) / 3,
      (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3,
      (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3,
      (N[a * 3] + N[b * 3] + N[c * 3]) / 3,
      (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) / 3,
      M[a]
    );
    if (!p) continue;
    I[t] = dup(a, p);
    I[t + 1] = dup(b, p);
    I[t + 2] = dup(c, p);
  }
  /* the box, centre and hinge of every part (as cgParts) */
  const bb = {};
  for (let v = 0; v < B.M.length; v++) {
    const p = B.Pt[v];
    if (!p) continue;
    const q = bb[p] || (bb[p] = {n: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9, sx: 0, sy: 0, sz: 0});
    const x = P[v * 3],
      y = P[v * 3 + 1],
      z = P[v * 3 + 2];
    q.n++;
    q.x0 = Math.min(q.x0, x);
    q.x1 = Math.max(q.x1, x);
    q.y0 = Math.min(q.y0, y);
    q.y1 = Math.max(q.y1, y);
    q.z0 = Math.min(q.z0, z);
    q.z1 = Math.max(q.z1, z);
    q.sx += x;
    q.sy += y;
    q.sz += z;
  }
  const def = {};
  for (const k in bb) {
    const q = bb[k],
      p = +k;
    if (q.n < 4) continue;
    const c = [q.sx / q.n, q.sy / q.n, q.sz / q.n];
    let h;
    if (p == 1) h = {p: [0, q.y0 + (q.y1 - q.y0) * 0.08, q.z1], a: [1, 0, 0]};
    else if (p == 2) h = {p: [0, q.y0 + (q.y1 - q.y0) * 0.1, q.z0], a: [1, 0, 0]};
    else if (p == 3 || p == 4) h = {p: [p == 3 ? q.x1 : q.x0, (q.y0 + q.y1) / 2, q.z0], a: [0, 1, 0]};
    else if (p == 5) h = {p: [0, (q.y0 + q.y1) / 2, q.z1], a: [0, 1, 0]};
    else if (p == 6) h = {p: [0, (q.y0 + q.y1) / 2, q.z0], a: [0, 1, 0]};
    else h = {p: [p == 7 ? q.x0 : q.x1, (q.y0 + q.y1) / 2, c[2]], a: [0, 1, 0]};
    def[p] = Object.assign(h, {c, n: q.n, box: [q.x0, q.y0, q.z0, q.x1, q.y1, q.z1]});
  }
  return def;
}
function bcBuild(def, lo) {
  const d = BC_D[def.id + (lo ? '_lo' : '')];
  if (!d._B) {
    const body = new CGB();
    body.P = Array.from(d.P, v => v / 8192);
    body.N = Array.from(d.N, v => v / 127);
    body.M = Array.from(d.M);
    body.I = Array.from(d.I);
    body.S = new Array(body.M.length).fill(1);
    body.Pt = new Array(body.M.length).fill(0);
    d._parts = bcParts(body, d);
    cgSplitGlass(body);
    d._B = body;
  }
  const L = d.lights,
    S = {
      bc: 1,
      L: d.L,
      W: d.W,
      H: d.H,
      wb: d.rz - d.fz,
      fz: d.fz,
      rz: d.rz,
      rf: d.rf,
      rr: d.rr,
      wf: d.wf,
      wr: d.wr,
      tf: d.tf,
      tr: d.tr,
      cowl: d.cowl,
      roofR: d.roofR,
      zs: s => -d.L / 2 + s,
      _parts: d._parts,
      _lights: {hx: L.hx, hy: L.hy, hz: L.hz, tx: L.tx, ty: L.ty, tz: L.tz}
    };
  const S0 = def.spec ? cgSpec(def.spec) : {},
    wst = S0.wheelStyle || 'spoke',
    wn = S0.spoke || 5,
    wq = lo ? 2 : 0 /* a racer gets the lighter wheels its generated body had */,
    wf = cgWheel(d.rf, d.wf, d.rimF, wn, wst, null, wq, S0.tread || 1),
    wr = cgWheel(d.rr, d.wr, d.rimR, wn, wst, null, wq, S0.tread || 1);
  return {S, body: d._B, wheelF: wf, wheelR: wr};
}
function carInstall(def, paint) {
  CARM.paintSel = paint;
  /* the look bought on the STYLE page (53_upg2_style.js): rim design and sidewall stripe go into the wheel mesh, the colours below */
  const st = typeof styleOf == 'function' ? styleOf(def.id) : {};
  CGW_OVR = st.w || st.t ? {style: st.w, stripe: !!st.t} : null;
  let B;
  try {
    B = def.cc ? ccBuild(def.cc) : bcHas(def) ? bcBuild(def) : cgBuild(def.spec);
  } finally {
    CGW_OVR = null;
  }
  const gl = G.gl,
    S = B.S; /* a Close Call car (73_ccars.js) or a generated supercar */
  CARM.smoke = st.s ? [st.s[0] / 255, st.s[1] / 255, st.s[2] / 255] : null;
  for (const m of [CARM.body, ...(CARM.wheels || [])])
    if (m && m.vb) {
      gl.deleteBuffer(m.vb);
      gl.deleteBuffer(m.ib);
    }
  const rim = st.r || def.rim || [190, 194, 200],
    cal = st.c || def.caliper || [205, 28, 28],
    tsd = st.t || CGCOL[CGM.tside];
  const inter = def.interior || (B.S.bc ? [78, 70, 62] : CGCOL[CGM.inter]) /* (batch 176) the NEW CARS cabins: a lighter leather so it reads through the glass */,
    col = m => (m == CGM.paint ? [255, 255, 255] : m == CGM.rim ? rim : m == CGM.caliper ? cal : m == CGM.inter ? inter : m == CGM.tside ? tsd : CGCOL[m]);
  CARM.body = _mkMesh(gl, B.body, col);
  CARM.wheels = [
    Object.assign(_mkMesh(gl, B.wheelF, col), {x: S.fz, R: S.rf, lat: S.tf}),
    Object.assign(_mkMesh(gl, B.wheelR, col), {x: S.rz, R: S.rr, lat: S.tr})
  ];
  const mat = new Float32Array(160);
  CGMAT.forEach((m, i) => {
    for (let k = 0; k < 4; k++) mat[i * 4 + k] = m[k] / 255;
  });
  CARM.mat = mat;
  const pc = paint || def.paint || [200, 30, 30];
  CARM.paint = new Float32Array([Math.pow(pc[0] / 255, 2.2), Math.pow(pc[1] / 255, 2.2), Math.pow(pc[2] / 255, 2.2)]);
  /* the paint finish (0 solid, 1 metallic, 2 pearl, 3 matte) and its second colour; the shut lines the shader draws */
  const fin = paint ? paint.fin | 0 : def.fin | 0,
    p2 = (paint && paint.p2) || (!paint && def.paint2) || pc.map(v => Math.min(255, v * 0.55 + 70));
  CARM.fin = new Float32Array(CAR_FIN[fin] || CAR_FIN[0]);
  CARM.paint2 = new Float32Array([Math.pow(p2[0] / 255, 2.2), Math.pow(p2[1] / 255, 2.2), Math.pow(p2[2] / 255, 2.2)]);
  CARM.seam = new Float32Array(def.cc || !S._seam ? 12 : S._seam);
  CARM.mf = CARM.mf || new Float32Array(16);
  CARM.def = def;
  CARM.bc = !!S.bc;
  CARM.hw = S.W / 2;
  CARM.hl = S.L / 2;
  CARM.H = S.H || 1.25;
  CARM.R = [S.rf, S.rr];
  const L = S._lights;
  CARL.hx = L.hx;
  CARL.hy = L.hy;
  CARL.hz = L.hz;
  CARL.tx = L.tx;
  CARL.ty = L.ty;
  CARL.tz = L.tz;
  const wk = (def.cc ? S.wb : def.spec.wb) / 2.45;
  CD.fo = 1.38 * wk;
  CD.ro = 1.33 * wk;
  CD.hw = 0.68 * (S.tf / 0.775);
  CARM.parts = S._parts;
  CARM.zc = S.zs((S.cowl + S.roofR) / 2);
  partsInit();
  dmgInit();
  dmgReset();
  return B;
}
