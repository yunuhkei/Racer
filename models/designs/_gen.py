# Shared generator: a car design (carkit D) from the car's game spec (models/specs.json, dumped from the game's cgSpec).
# The spec gives the proportions (length, width, height, wheelbase, overhang, where the windscreen, roof and rear screen sit,
# nose / bonnet / deck / tail heights, half widths, section squareness and crease hardness) and the features (lamp shapes,
# grille, wing, intakes, louvres, exhausts). Every car is an original design built from those numbers.
# Usage in a design file:  import _gen as G;  D = G.make('c1', **overrides)
import sys, os, math, json
K = sys.modules['__main__']
HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = json.load(open(os.path.join(HERE, '..', 'specs.json')))

def lerp(pts, x):
    """piecewise-linear through (x, y) points sorted by x"""
    if x <= pts[0][0]: return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1:
            t = (x - x0) / max(1e-9, x1 - x0); return y0 + (y1 - y0) * t
    return pts[-1][1]

def clean(pts, gap=0.06):
    pts = sorted(pts)
    out = [pts[0]]
    for p in pts[1:]:
        if p[0] - out[-1][0] >= gap: out.append(p)
        else: out[-1] = ((out[-1][0] + p[0]) / 2, (out[-1][1] + p[1]) / 2)
    return out

WHEEL = {'spoke': 'split', 'mesh': 'mesh', 'disc': 'dish', 'blade': 'blade', 'twin': 'twist', 'turbine': 'twist'}

def make(cid, **o):
    s = dict(SPECS[cid]); s.update(o.pop('spec', {}))
    L, W, H = s['L'], s['W'], s['H']
    fo = s['fo']
    xf = L / 2 - s['fz']; xr = L / 2 - s['rz']
    X = lambda f: L - f                       # front distance -> carkit x (rear = 0)
    cowl, roofF, roofR, rearS = X(s['cowl']), X(s['roofF']), X(s['roofR']), X(s['rearS'])
    nose, hood, deck, tail = s['nose'], s['hood'], s['deck'], s['tail']
    hard = s.get('hard', 0.6); sq = s.get('sq', 5); tum = s.get('tum', 0.08)
    mid = s.get('intake') == 'wide' and rearS < L * 0.42 or o.get('mid')
    layout = o.pop('layout', 'mid' if roofR > L * 0.36 and rearS < L * 0.33 else 'front' if cowl < L * 0.62 else 'rear')
    # ---------------- top centre line
    zt = [(0, tail), (min(0.30, rearS * 0.4), tail + (deck - tail) * 0.6), (rearS, deck),
          (roofR, H - 0.025), ((roofF + roofR) / 2, H), (roofF, H - 0.02),
          (cowl, hood), (xf, nose + (hood - nose) * 0.55), (L - 0.10, nose * 0.99), (L, nose * 0.86)]
    if layout == 'rear':   # fastback over the engine
        zt = [(0, tail), (rearS, deck), (rearS + (roofR - rearS) * 0.45, deck + (H - deck) * 0.62), (roofR, H - 0.02),
              ((roofF + roofR) / 2, H), (roofF, H - 0.02), (cowl, hood), (xf, nose + (hood - nose) * 0.55), (L - 0.10, nose * 0.99), (L, nose * 0.86)]
    body = o.pop('body', 'coupe')
    if body in ('hatch', 'suv'):   # roof carried to the back, upright tailgate
        zt = [(0, deck), (0.10, deck + (H - deck) * 0.45), (roofR, H - 0.02), ((roofF + roofR) / 2, H), (roofF, H - 0.02),
              (cowl, hood), (xf, nose + (hood - nose) * 0.6), (L - 0.12, nose * 0.99), (L, nose * 0.9)]
    elif body in ('notch', 'saloon'):   # a separate boot: flat lid, steep rear screen
        zt = [(0, tail), (0.12, deck - 0.01), (rearS, deck), (rearS + (roofR - rearS) * 0.35, deck + (H - deck) * 0.55), (roofR, H - 0.02),
              ((roofF + roofR) / 2, H), (roofF, H - 0.02), (cowl, hood), (xf, nose + (hood - nose) * 0.55), (L - 0.10, nose * 0.99), (L, nose * 0.86)]
    elif body == 'open':   # no roof: the body top steps down to the door tops round the cockpit, a deck behind it
        dt = hood + 0.06
        zt = [(0, tail), (0.15, deck - 0.01), (rearS, deck + 0.02), (roofR - 0.05, dt + 0.04), (roofF, dt), (cowl, hood + 0.02),
              (xf, nose + (hood - nose) * 0.55), (L - 0.10, nose * 0.99), (L, nose * 0.86)]
    if 'zt_f' in o: zt = [(X(f), z) for f, z in o.pop('zt_f')]
    zt = [(x, max(z, 2 * s['rf'] + 0.13) if abs(x - xf) < 0.05 else max(z, 2 * s['rr'] + 0.15) if abs(x - xr) < 0.05 else z) for x, z in zt]
    if not any(abs(x - xr) < 0.05 for x, z in zt): zt.append((xr, max(lerp(sorted(zt), xr), 2 * s['rr'] + 0.15)))
    zt = clean([(x, z) for x, z in zt if 0 <= x <= L])
    ztf = lambda x: lerp(zt, x)
    # ---------------- belt / shoulder crease
    belt = hood + (H - hood) * o.pop('belt_k', 0.12)
    zbl = [(0, tail * 0.86), (xr, min(belt, deck * 0.97)), (rearS, belt), (cowl, belt), (xf, hood * 0.98 if layout != 'front' else belt * 0.99),
           (L - 0.25, nose * 0.96), (L, nose * 0.80)]
    zbl = [(x, max(z, 2 * s['rf'] + 0.08) if x == xf else max(z, 2 * s['rr'] + 0.09) if x == xr else z) for x, z in zbl]
    if 'zbl_f' in o: zbl = [(X(f), z) for f, z in o.pop('zbl_f')]
    zbl = clean([(x, min(z, ztf(x) - 0.035)) for x, z in zbl])
    zblf = lambda x: lerp(zbl, x)
    # ---------------- widths
    hw0, hwF, hwM, hwS, hwT = s.get('hw0', 0.8), s.get('hwF', 0.95), s.get('hwMax', 0.96), X(s.get('hwMaxS', 3.0)), s.get('hwTail', 0.88)
    wsr = max(hwM, hwF) * 1.0
    ws = clean([(0, hwT * 0.92), (xr, wsr), (hwS, hwM), ((xr + xf) / 2, min(hwM, hwF) * 0.985), (xf, hwF), (L - 0.25, (hwF + hw0) / 2), (L, hw0 * 0.9)])
    wsf = lambda x: lerp(ws, x)
    wbl = [(x, w - 0.05 + 0.035 * hard) for x, w in ws]
    gk_ = o.pop('cab_k', 0.80 if body == 'suv' else 0.70 if body == 'hatch' else 0.62 if body == 'saloon' else None)
    if gk_:   # a wider, more upright glasshouse
        cab = [(0, 0.66), (max(0.05, roofR - 0.05), gk_), (roofR, gk_), (roofF, gk_ - 0.01), (cowl, 0.70), (xf, 0.66), (L, 0.62)]
    else:
        cab = [(0, 0.66), (rearS, 0.64), (roofR, 0.58 - tum * 0.4), (roofF, 0.57 - tum * 0.4), (cowl, 0.66), (xf, 0.66), (L, 0.62)]
    wt0 = [(x, k * wsf(x)) for x, k in clean(cab)]
    rr = clean([(0, 0.04), (rearS, 0.05), (roofR, 0.10), (roofF, 0.11), (cowl, 0.06), (L, 0.04)])
    zs = clean([(0, min(0.46, tail * 0.6)), (xr, 0.52), ((xr + xf) / 2, 0.47 + 0.02 * (1 - hard)), (xf, 0.52), (L, min(0.42, nose * 0.62))])
    zs = [(x, min(z, zblf(x) - 0.14)) for x, z in zs]
    zb = clean([(0, 0.30), (min(0.35, xr * 0.4), 0.20), (xr, 0.14), (xf, 0.14), (L - 0.3, 0.18), (L, 0.24)])
    p = 0.48 - 0.36 * hard
    q = 2.6 + 0.12 * sq
    crown = [(0, 0.02), (rearS, 0.02), (roofR, 0.03), (cowl, 0.03), (L, 0.02)]
    if layout == 'rear': crown = [(0, -0.02), (rearS, -0.04), (roofR, 0.03), (cowl, 0.03), (L, 0.02)]
    # ---------------- wheels
    ws_ = WHEEL.get(s.get('wheelStyle', 'spoke'), 'split'); n = int(s.get('spoke', 5))
    if ws_ == 'split' and n >= 7: ws_ = 'twist'
    if ws_ == 'mesh': n = min(n, 10)
    wheels = dict(
        f=dict(r=s['rf'], rim_r=s['rimF'], w=s['wf'], track=2 * s['tf'], design=ws_, n=n),
        r=dict(r=s['rr'], rim_r=s['rimR'], w=s['wr'], track=2 * s['tr'], design=ws_, n=n))
    D = dict(
        name=s['name'], L=L, axle=(xr, xf), paint=tuple(s['paint']), metal=0.3,
        rim=tuple(s.get('rim') or (190, 194, 200)), caliper=tuple(s.get('caliper') or (205, 28, 28)), steer=8, wheels=wheels,
        round_front=0.20 + 0.22 * (1 - hard), round_front_p=2.2 + 0.8 * hard, round_rear=0.12 + 0.18 * (1 - hard), round_rear_p=3.0 + 2.0 * hard,
        flare=dict(r=(0.012 + 0.01 * (hwM < hwF + 0.02), 0.55, 0.02), f=(0.008, 0.45, 0.02)),
        sec=dict(zb=zb, zs=zs, ws=ws, zbl=zbl, wbl=wbl, zt=zt, wt0=wt0, rr=rr, p=[(0, p), (L, p)], wb0=[(0, 0.55), (0.6, 0.66), (L - 0.5, 0.66), (L, 0.52)],
                 q=[(0, q), (L, q)], crown=crown))
    if body == 'open':
        D['cockpit'] = dict(x0=roofR - 0.30, x1=cowl - 0.12, hw=min(wsf(cowl), wsf(roofR)) * 0.70, belt=hood + 0.06)
    if body in ('saloon', 'suv', 'hatch') and 'seats' not in D: D['seats'] = 4
    if body == 'suv':
        D['round_front'], D['round_rear'] = 0.10, 0.07
        D['nose_profile'] = [(0.0, 0.06), (0.35, 0.0), (2.5, 0.0)]
        D['sec']['rr'] = [(0, 0.05), (L, 0.05)]
        D['sec']['q'] = [(0, 4.2), (L, 4.2)]; D['sec']['p'] = [(0, 0.10), (L, 0.10)]
    G = dict(s=s, L=L, W=W, H=H, xf=xf, xr=xr, cowl=cowl, roofF=roofF, roofR=roofR, rearS=rearS, layout=layout, body=body,
             zt=ztf, zbl=zblf, ws=wsf, nose=nose, hood=hood, deck=deck, tail=tail, hard=hard)
    if 'doors' in o: G['doors'] = o.pop('doors')
    G.update(o.pop('G', {}))
    D['_G'] = G
    D['details'] = details
    D['cuts'] = cuts
    for k, v in o.items():
        if k == 'sec':
            D['sec'].update(v)
        else:
            D[k] = v
    return D

def tube(name, p0, p1, r, mat):
    """A round tube from p0 to p1."""
    import bmesh, bpy
    from mathutils import Vector
    a, b = Vector(p0), Vector(p1); d = b - a
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=r, radius2=r, depth=d.length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = d.to_track_quat('Z', 'Y'); ob.location = (a + b) / 2
    K.set_mat(ob, mat)
    return ob

# ============================================================================ signature lamps
# each returns [(outline in the front / rear plane (y, z), material key, offset[, mirror])]; y > 0 is the left side (mirrored)
def _circ(cy, cz, r, n=20, ky=1.0):
    return [(cy + r * ky * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]

def _ring(cy, cz, r, w, n=24):
    pts = _circ(cy, cz, r, n)
    return K.line_strip(pts + [pts[0]], w)

def h_frog(W2, zc, h):      # big round lamps standing up on the wings, a ring and four light points inside
    cy = W2 * 0.64; cz = zc + 0.005; r = 0.075
    out = [(_circ(cy, cz, r, 24, 0.92), 'lampring', 0.004), (_circ(cy, cz, r * 0.78, 24, 0.92), 'lamp', 0.007), (_ring(cy, cz, r * 0.86, 0.008), 'chrome', 0.009)]
    for a in (0.7, 2.3, 3.9, 5.5):
        out.append((_circ(cy + r * 0.48 * math.cos(a), cz + r * 0.48 * math.sin(a), 0.012, 8), 'led', 0.011))
    return out

def h_yhex(W2, zc, h):      # angular lamp with a Y-shaped light line
    y0, y1 = W2 * 0.42, W2 * 0.88
    body_ = [(y0, zc - 0.03), (y1, zc + 0.03), (y1 - 0.02, zc + 0.07), (y0 + 0.06, zc + 0.05)]
    yc = (y0 + y1) / 2
    return [(body_, 'lampring', 0.004),
            (K.line_strip([(y0 + 0.03, zc - 0.01), (yc, zc + 0.02), (y1 - 0.03, zc + 0.04)], 0.010), 'lamp', 0.008),
            (K.line_strip([(yc, zc + 0.02), (yc + 0.04, zc + 0.055)], 0.010), 'lamp', 0.008)]

def h_swept(W2, zc, h):     # long thin lamp sweeping up and back round the corner, a light strip along its top
    y0, y1 = W2 * 0.38, W2 * 0.95
    body_ = K.rounded([(y0, zc - 0.035), (y1, zc + 0.045), (y1, zc + 0.075), (y0 + 0.02, zc - 0.005)], 0.012, 4)
    return [(body_, 'lampring', 0.004), (K.line_strip([(y0 + 0.04, zc - 0.012), (y1 - 0.02, zc + 0.06)], 0.012), 'lamp', 0.008)]

def h_socket(W2, zc, h):    # a dark "eye socket": a teardrop recess with the lamp in its top and an L of light round it
    y0, y1 = W2 * 0.34, W2 * 0.68
    sock = K.rounded([(y0, zc + 0.035), (y1, zc + 0.02), (y1 - 0.01, zc - 0.09), (y1 - 0.09, zc - 0.11)], 0.02, 4)
    return [(sock, 'gloss', 0.004), (K.rounded([(y0 + 0.04, zc + 0.02), (y1 - 0.03, zc + 0.008), (y1 - 0.04, zc - 0.03), (y0 + 0.07, zc - 0.01)], 0.012, 4), 'lamp', 0.008),
            (K.line_strip([(y0 + 0.02, zc + 0.03), (y1 - 0.02, zc + 0.017), (y1 - 0.035, zc - 0.08)], 0.008), 'lamp', 0.010)]

def h_boomer(W2, zc, h):    # wide lamp with a boomerang-shaped light line under it
    y0, y1 = W2 * 0.40, W2 * 0.92
    body_ = K.rounded([(y0, zc - 0.04), (y1, zc - 0.01), (y1 - 0.04, zc + 0.07), (y0 + 0.05, zc + 0.04)], 0.015, 4)
    return [(body_, 'lampring', 0.004), (_circ(y0 + (y1 - y0) * 0.35, zc + 0.012, 0.025, 14), 'lamp', 0.008), (_circ(y0 + (y1 - y0) * 0.65, zc + 0.02, 0.025, 14), 'lamp', 0.008),
            (K.line_strip([(y0 + 0.02, zc - 0.03), (y0 + (y1 - y0) * 0.55, zc - 0.035), (y1 - 0.02, zc + 0.04)], 0.009), 'lamp', 0.010)]

def h_quad(W2, zc, h):      # two round lamps each side
    out = []
    for cy, r in ((W2 * 0.50, 0.05), (W2 * 0.76, 0.06)):
        out += [(_circ(cy, zc, r, 18), 'lampring', 0.004), (_circ(cy, zc, r * 0.75, 18), 'lamp', 0.007), (_ring(cy, zc, r * 0.88, 0.006), 'chrome', 0.009)]
    return out

def h_angel(W2, zc, h):     # twin rings of light under one slim lens
    y0, y1 = W2 * 0.42, W2 * 0.90
    out = [(K.rounded([(y0, zc - 0.05), (y1, zc - 0.03), (y1 - 0.02, zc + 0.05), (y0 + 0.02, zc + 0.035)], 0.02, 4), 'lampring', 0.004)]
    for cy in (y0 + (y1 - y0) * 0.3, y0 + (y1 - y0) * 0.7):
        out.append((_ring(cy, zc, 0.034, 0.008), 'lamp', 0.008))
    return out

def h_square(W2, zc, h):    # slim rectangular lamps behind a clear cover
    y0, y1 = W2 * 0.48, W2 * 0.88
    return [(K.rounded([(y0, zc - 0.03), (y1, zc - 0.03), (y1, zc + 0.04), (y0, zc + 0.04)], 0.008, 3), 'lampring', 0.004),
            (K.rounded([(y0 + 0.015, zc - 0.015), (y0 + (y1 - y0) * 0.48, zc - 0.015), (y0 + (y1 - y0) * 0.48, zc + 0.025), (y0 + 0.015, zc + 0.025)], 0.006, 3), 'lamp', 0.007),
            (K.rounded([(y0 + (y1 - y0) * 0.52, zc - 0.015), (y1 - 0.015, zc - 0.015), (y1 - 0.015, zc + 0.025), (y0 + (y1 - y0) * 0.52, zc + 0.025)], 0.006, 3), 'lamp', 0.007)]

def h_mini(W2, zc, h):      # one big round lamp with a chrome ring
    cy = W2 * 0.62; cz = zc + 0.03; r = 0.09
    return [(_circ(cy, cz, r * 1.1, 24), 'chrome', 0.004), (_circ(cy, cz, r * 0.95, 24), 'lampring', 0.006), (_circ(cy, cz, r * 0.7, 24), 'lamp', 0.008),
            (_ring(cy, cz, r * 0.82, 0.008), 'lamp', 0.010)]

def h_slimgt(W2, zc, h):    # slim lamp, a light blade along its lower edge
    y0, y1 = W2 * 0.44, W2 * 0.92
    return [(K.rounded([(y0, zc - 0.02), (y1, zc + 0.02), (y1 - 0.03, zc + 0.065), (y0 + 0.03, zc + 0.035)], 0.015, 4), 'lampring', 0.004),
            (K.line_strip([(y0 + 0.02, zc - 0.008), (y1 - 0.03, zc + 0.025)], 0.010), 'lamp', 0.008)]

HEADS = dict(frog=h_frog, yhex=h_yhex, swept=h_swept, socket=h_socket, boomer=h_boomer, quad=h_quad, angel=h_angel, square=h_square, mini=h_mini, slimgt=h_slimgt)

def t_quadround(Wt, tz):    # two big round rings each side
    out = []
    for cy in (Wt * 0.50, Wt * 0.76):
        out += [(_circ(cy, tz, 0.055, 20), 'smoke', 0.004, True), (_ring(cy, tz, 0.042, 0.016), 'led', 0.008, True)]
    return out

def t_tribar(Wt, tz):       # three upright bars each side
    out = [(K.rounded([(Wt * 0.48, tz - 0.07), (Wt * 0.88, tz - 0.07), (Wt * 0.88, tz + 0.06), (Wt * 0.48, tz + 0.06)], 0.015, 4), 'smoke', 0.004, True)]
    for k in range(3):
        y = Wt * (0.55 + k * 0.12)
        out.append((K.rounded([(y, tz - 0.055), (y + Wt * 0.07, tz - 0.055), (y + Wt * 0.07, tz + 0.045), (y, tz + 0.045)], 0.008, 3), 'led', 0.008, True))
    return out

def t_hexy(Wt, tz):         # angular lamp with a Y of light
    y0, y1 = Wt * 0.50, Wt * 0.92
    yc = (y0 + y1) / 2
    return [([(y0, tz - 0.03), (y1, tz - 0.05), (y1, tz + 0.03), (y0 + 0.03, tz + 0.04)], 'smoke', 0.004, True),
            (K.line_strip([(y0 + 0.02, tz + 0.02), (yc, tz), (y1 - 0.02, tz + 0.01)], 0.010), 'led', 0.008, True),
            (K.line_strip([(yc, tz), (yc + 0.02, tz - 0.035)], 0.010), 'led', 0.008, True)]

def t_ring(Wt, tz):         # one big hollow ring of light each side
    cy = Wt * 0.70
    return [(_circ(cy, tz, 0.075, 24), 'black', 0.004, True), (_ring(cy, tz, 0.062, 0.020), 'led', 0.008, True)]

def t_twinround(Wt, tz):    # two small round lamps each side
    out = []
    for cy in (Wt * 0.58, Wt * 0.80):
        out += [(_circ(cy, tz, 0.045, 18), 'tail', 0.004, True), (_ring(cy, tz, 0.036, 0.008), 'led', 0.008, True)]
    return out

def t_fullbar(Wt, tz):      # one light bar right across the back
    return [(K.rounded([(-Wt * 0.94, tz - 0.035), (Wt * 0.94, tz - 0.035), (Wt * 0.94, tz + 0.035), (-Wt * 0.94, tz + 0.035)], 0.012, 4), 'smoke', 0.004, False),
            (K.line_strip([(-Wt * 0.92, tz), (Wt * 0.92, tz)], 0.014), 'led', 0.008, False)]

def t_blade(Wt, tz):        # a single thin blade of light across the back
    return [(K.line_strip([(-Wt * 0.90, tz + 0.02), (Wt * 0.90, tz + 0.02)], 0.012), 'led', 0.008, False)]

def t_cquad(Wt, tz):        # two angular lamps each side
    out = []
    for y0 in (Wt * 0.46, Wt * 0.70):
        out += [([(y0, tz - 0.035), (y0 + Wt * 0.20, tz - 0.045), (y0 + Wt * 0.20, tz + 0.03), (y0 + 0.01, tz + 0.04)], 'smoke', 0.004, True),
                (K.line_strip([(y0 + 0.01, tz + 0.01), (y0 + Wt * 0.19, tz)], 0.010), 'led', 0.008, True)]
    return out

def t_boomer(Wt, tz):       # a boomerang-shaped lamp each side
    return [(K.line_strip([(Wt * 0.50, tz + 0.04), (Wt * 0.80, tz + 0.02), (Wt * 0.88, tz - 0.06)], 0.035), 'smoke', 0.004, True),
            (K.line_strip([(Wt * 0.52, tz + 0.04), (Wt * 0.80, tz + 0.02), (Wt * 0.87, tz - 0.05)], 0.014), 'led', 0.008, True)]

def t_tri(Wt, tz):          # triangular lamps
    return [([(Wt * 0.52, tz + 0.04), (Wt * 0.92, tz + 0.04), (Wt * 0.88, tz - 0.07)], 'smoke', 0.004, True),
            (K.line_strip([(Wt * 0.56, tz + 0.03), (Wt * 0.89, tz + 0.03), (Wt * 0.87, tz - 0.05)], 0.010), 'led', 0.008, True)]

TAILS = dict(quadround=t_quadround, tribar=t_tribar, hexy=t_hexy, ring=t_ring, twinround=t_twinround, fullbar=t_fullbar, blade=t_blade, cquad=t_cquad,
             boomer=t_boomer, tri=t_tri)

# ============================================================================ details
def _lamp_shape(kind, y0, y1, zc, h):
    R = K.rounded
    w = y1 - y0
    if kind in ('round',):
        c = ((y0 + y1) / 2, zc); r = min(w, h * 1.6) / 2
        return [R([(c[0] - r * 1.15, zc - r * 0.75), (c[0] + r * 1.15, zc - r * 0.75), (c[0] + r * 1.15, zc + r * 0.75), (c[0] - r * 1.15, zc + r * 0.75)], r * 0.7, 8)]
    if kind == 'twin':
        a = w * 0.44; r = min(a, h) / 2
        return [R([(y0, zc - r), (y0 + a, zc - r), (y0 + a, zc + r), (y0, zc + r)], r * 0.9, 6),
                R([(y1 - a, zc - r), (y1, zc - r), (y1, zc + r), (y1 - a, zc + r)], r * 0.9, 6)]
    if kind in ('slit', 'led'):
        return [R([(y0, zc - h * 0.18), (y1, zc + h * 0.05), (y1, zc + h * 0.30), (y0, zc + h * 0.05)], 0.012, 4)]
    if kind == 'blade':
        return [R([(y0, zc - h * 0.25), (y1, zc + h * 0.10), (y1 - w * 0.08, zc + h * 0.38), (y0, zc + h * 0.06)], 0.015, 5)]
    if kind == 'tri':
        return [R([(y0, zc - h * 0.10), (y1, zc + h * 0.35), (y1 - w * 0.1, zc + h * 0.45), (y0 + w * 0.05, zc + h * 0.28)], 0.015, 5)]
    if kind == 'box':
        return [R([(y0, zc - h * 0.4), (y1, zc - h * 0.4), (y1, zc + h * 0.4), (y0, zc + h * 0.4)], 0.02, 4)]
    if kind == 'pop':
        return [R([(y0, zc - h * 0.12), (y1, zc - h * 0.12), (y1, zc + h * 0.12), (y0, zc + h * 0.12)], 0.01, 3)]
    # oval (default)
    return [R([(y0, zc - h * 0.35), (y1, zc), (y1 - w * 0.06, zc + h * 0.45), (y0 + w * 0.05, zc + h * 0.15)], [0.03, 0.04, 0.04, 0.04], 7)]

def _tail_shapes(kind, W2, zc, h):
    R = K.rounded
    if kind in ('wide', 'bar'):
        return [R([(0.0, zc - h * 0.3), (W2 * 0.92, zc - h * 0.2), (W2 * 0.94, zc + h * 0.3), (0.0, zc + h * 0.3)], 0.012, 4)], True
    if kind in ('round', 'ring'):
        r = h * 0.75
        return [R([(W2 * 0.70 - r, zc - r), (W2 * 0.70 + r, zc - r), (W2 * 0.70 + r, zc + r), (W2 * 0.70 - r, zc + r)], r * 0.95, 8)], False
    if kind in ('quad', 'dots'):
        r = h * 0.62
        out = []
        for yc in (W2 * 0.50, W2 * 0.78):
            out.append(R([(yc - r, zc - r), (yc + r, zc - r), (yc + r, zc + r), (yc - r, zc + r)], r * 0.95, 8))
        return out, False
    if kind == 'vert':
        return [R([(W2 * 0.72, zc - h * 1.2), (W2 * 0.84, zc - h * 1.2), (W2 * 0.86, zc + h * 0.6), (W2 * 0.70, zc + h * 0.6)], 0.015, 4)], False
    if kind == 'slash':
        return [R([(W2 * 0.42, zc - h * 0.3), (W2 * 0.90, zc + h * 0.1), (W2 * 0.90, zc + h * 0.45), (W2 * 0.42, zc + h * 0.05)], 0.012, 4)], False
    if kind == 'block':
        return [R([(W2 * 0.48, zc - h * 0.5), (W2 * 0.90, zc - h * 0.5), (W2 * 0.90, zc + h * 0.5), (W2 * 0.48, zc + h * 0.5)], 0.02, 4)], False
    # slim / slit (default)
    return [R([(W2 * 0.30, zc - h * 0.12), (W2 * 0.90, zc - h * 0.05), (W2 * 0.92, zc + h * 0.28), (W2 * 0.32, zc + h * 0.22)], 0.012, 4)], False

def details(D, body, M):
    G = D['_G']; s = G['s']; P = []; R = K.rounded
    L, xf, xr = G['L'], G['xf'], G['xr']
    cowl, roofF, roofR, rearS = G['cowl'], G['roofF'], G['roofR'], G['rearS']
    zt, zbl, ws = G['zt'], G['zbl'], G['ws']
    lay = G['layout']
    # ---- side glass
    top = lambda x: zt(x) - 0.075 - 0.25 * (G['H'] - zbl(x)) * 0.12
    xa = cowl - 0.04; xt0 = roofF + 0.02; xt1 = roofR + (0.02 if lay != 'mid' else 0.10)
    xc = roofR - (0.45 if lay == 'rear' else 0.30 if lay == 'front' else 0.18)
    if G.get('body') in ('hatch', 'suv'): xt1 = roofR + 0.16; xc = roofR + 0.10
    bz = lambda x: zbl(x) + 0.025
    side = [(xa, bz(xa)), (xt0, top(xt0)), ((xt0 + xt1) / 2, top((xt0 + xt1) / 2)), (xt1, top(xt1)),
            (xc, bz(xc) + (top(xt1) - bz(xc)) * 0.35), (xc + 0.06, bz(xc + 0.06))]
    if G.get('body') == 'open':
        return details_open(D, body, M)
    nowin = G.get('body') == 'coupe_nowin'
    if not nowin: P += K.decal('side_glass', R(side, [0.02, 0.06, 0.2, 0.08, 0.05, 0.02], 8), 'xz', body, M['glass'], offset=0.004)
    doors = G.get('doors', 4 if G.get('body') in ('saloon', 'suv') else 2)
    xb = (xa + xc) / 2 - (0.15 if doors == 2 else -0.05)
    if G.get('bpillar', True) and not nowin:
        P += K.decal('bpil', K.line_strip([(xb, bz(xb)), (xb - 0.05, top(xb - 0.05))], 0.05 if doors == 4 else 0.016), 'xz', body, M['gloss'] if doors == 4 else M['black'], offset=0.006, sub=3)
    # ---- windscreen, rear glass
    wa, wb = ws(cowl), ws(roofF)
    if not nowin: P += K.decal('screen', R([(cowl - 0.02, wa * 0.70), (cowl - 0.02, -wa * 0.70), (roofF + 0.04, -wb * 0.56), (roofF + 0.04, wb * 0.56)], 0.05, 8),
                 'xy', body, M['glass'], offset=0.004)
    if s.get('glassRoof') and not nowin:
        P += K.decal('roofglass', R([(roofF - 0.04, wb * 0.42), (roofF - 0.04, -wb * 0.42), (roofR + 0.06, -wb * 0.42), (roofR + 0.06, wb * 0.42)], 0.06, 6),
                     'xy', body, M['glass'], offset=0.004)
    if nowin:
        pass
    elif G.get('body') in ('hatch', 'suv'):
        # upright tailgate glass, seen from behind
        Wg = ws(0.15) * 0.74; zg0 = zbl(0.2) + 0.06; zg1 = zt(0.12) - 0.07
        P += K.decal('backlight', R([(-Wg, zg0), (Wg, zg0), (Wg * 0.9, zg1), (-Wg * 0.9, zg1)], 0.05, 6), 'rear', body, M['glass'], offset=0.004)
    elif lay != 'mid':
        x0 = roofR - 0.02; x1 = max(rearS + 0.06, x0 - (0.75 if lay == 'rear' else 1.2))
        wr0 = ws(x0)
        P += K.decal('backlight', R([(x0, wr0 * 0.54), (x0, -wr0 * 0.54), (x1, -wr0 * 0.62), (x1, wr0 * 0.62)], 0.06, 8), 'xy', body, M['glass'], offset=0.004)
    else:
        # engine cover with louvres
        x0, x1 = roofR - 0.08, max(0.45, rearS - 0.15)
        we = ws(x0) * 0.46
        P += K.decal('engine', R([(x0, we), (x0, -we), (x1, -we * 1.12), (x1, we * 1.12)], 0.04, 6), 'xy', body, M['carbon'] if G['hard'] > 0.7 else M['glass'], offset=0.004)
        nl = int(s.get('louvres', 0)) + 2
        for i in range(nl):
            x = x0 - (i + 0.6) * (x0 - x1) / (nl + 0.2)
            P += K.decal('bar', [(x + 0.025, we * 1.05), (x + 0.025, -we * 1.05), (x, -we * 1.05), (x, we * 1.05)], 'xy', body, M['paint'], offset=0.007, sub=3)
    # ---- doors, sill, handle
    xd0 = cowl - 0.05; xd1 = xc + 0.1 if lay != 'front' else xc + 0.35
    P += K.decal('doorF', K.line_strip([(xd0, 0.30), (xd0 + 0.03, 0.6), (xd0 - 0.02, bz(xd0) - 0.01)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    P += K.decal('doorR', K.line_strip([(xd1, 0.30), (xd1 - 0.02, 0.6), (xd1 - 0.04, bz(xd1) - 0.01)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    if doors == 4:   # the rear door: its front edge at the B-pillar, rear edge over the rear arch
        xd2 = max(xr + G['s']['rr'] + 0.12, xb - 0.95)
        P += K.decal('doorM', K.line_strip([(xb - 0.02, 0.30), (xb - 0.02, bz(xb) - 0.01)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
        P += K.decal('doorRR', K.line_strip([(xd2, 0.36), (xd2 + 0.05, bz(xd2) - 0.01)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
        xd1 = xb - 0.02
        xh2 = xd2 + 0.15; zh2 = bz(xh2) - 0.07
        P += K.decal('handle', R([(xh2, zh2), (xh2 + 0.17, zh2), (xh2 + 0.17, zh2 + 0.028), (xh2, zh2 + 0.028)], 0.012, 4), 'xz', body, M['gloss'], offset=0.005, sub=3)
    xh = xd1 + 0.18; zh = bz(xh) - 0.07
    P += K.decal('handle', R([(xh, zh), (xh + 0.17, zh), (xh + 0.17, zh + 0.028), (xh, zh + 0.028)], 0.012, 4), 'xz', body, M['gloss'], offset=0.005, sub=3)
    P += K.decal('sill', R([(xr + 0.45, 0.16), (xf - 0.45, 0.16), (xf - 0.48, 0.24), (xr + 0.48, 0.24)], 0.02, 3), 'xz', body,
                 M['carbon'] if G['hard'] > 0.6 else M['black'], offset=0.004, sub=3)
    if s.get('gills'):
        for i in range(int(s['gills'])):
            x = xf - 0.42 - i * 0.07
            P += K.decal('gill', K.line_strip([(x, 0.50), (x - 0.06, 0.66)], 0.016), 'xz', body, M['black'], offset=0.005, sub=3)
    # ---- head lamps
    W2 = ws(xf)
    kind = s.get('head', 'oval')
    zc = zbl(L - 0.40) - (0.06 if kind != 'pop' else -0.01)
    h = 0.13 if kind in ('round', 'box', 'twin') else 0.12 if kind in ('oval', 'tri') else 0.10
    if kind in HEADS:
        for shp, mk, off in HEADS[kind](W2, zc, h):
            P += K.decal('lamp_' + mk, shp, 'front', body, M[mk], mirror=True, offset=off, sub=3)
    for shp in ([] if kind in HEADS else _lamp_shape(kind, W2 * 0.40, W2 * 0.82, zc, h)):
        P += K.decal('lamp_body', shp, 'front', body, M['lampring'] if kind != 'pop' else M['black'], mirror=True, offset=0.004)
        if kind != 'pop':
            cy = sum(a for a, b in shp) / len(shp); cz = sum(b for a, b in shp) / len(shp)
            inner = [(cy + (a - cy) * 0.72, cz + (b - cz) * 0.62) for a, b in shp]
            P += K.decal('lamp', inner, 'front', body, M['lamp'], mirror=True, offset=0.007, sub=3)
    if s.get('drl') and kind not in ('led', 'slit'):
        P += K.decal('drl', K.line_strip([(W2 * 0.44, zc - 0.055), (W2 * 0.62, zc - 0.05), (W2 * 0.78, zc - 0.03)], 0.009), 'front', body, M['lamp'], mirror=True, offset=0.010)
    # ---- grille / front openings
    gk = s.get('grille', 'none')
    zg = min(zbl(L - 0.2) - 0.12, 0.52)
    if gk == 'kidney':
        kw, kh0, kh1 = s.get('kid', (0.10, 0.14, 0.08))   # half width, depth below and height above the grille line
        for yc in (kw + 0.02, -kw - 0.02):
            P += K.decal('kidney', R([(yc - kw, zg - kh0), (yc + kw, zg - kh0), (yc + kw * 0.9, zg + kh1), (yc - kw * 0.9, zg + kh1)], 0.04, 6),
                         'front', body, M['gloss'], offset=0.005, sub=4)
            P += K.decal('kidrim', K.line_strip([(yc - kw, zg - kh0), (yc - kw * 0.9, zg + kh1), (yc + kw * 0.9, zg + kh1), (yc + kw, zg - kh0), (yc - kw, zg - kh0)], 0.01),
                         'front', body, M['chrome'], offset=0.008, sub=3)
            for i in range(5):
                y = yc - kw * 0.7 + i * kw * 0.35
                P += K.decal('kidbar', K.line_strip([(y, zg - kh0 + 0.02), (y, zg + kh1 - 0.02)], 0.006), 'front', body, M['chrome'], offset=0.007, sub=3)
    elif gk == 'horseshoe':
        P += K.decal('hshoe', R([(-0.16, zg - 0.18), (0.16, zg - 0.18), (0.13, zg + 0.10), (0.0, zg + 0.14), (-0.13, zg + 0.10)], [0.04, 0.04, 0.05, 0.06, 0.05], 6),
                     'front', body, M['gloss'], offset=0.005, sub=4)
    zg0 = zg
    if gk in ('vbars', 'mesh', 'hex'):
        zg = zg0 - 0.07   # keep the grille on the upright part of the nose
        gw, gh = (0.30, 0.13) if gk == 'vbars' else (0.36, 0.15) if gk == 'mesh' else (0.32, 0.11)
        P += K.decal('gfill', R([(-gw, zg - gh), (gw, zg - gh), (gw * 0.92, zg + gh), (-gw * 0.92, zg + gh)], 0.03, 6), 'front', body, M['black'], offset=0.003, sub=4)
    if gk == 'vbars':
        for i in range(13):
            y = -0.27 + i * 0.045
            P += K.decal('gbar', K.line_strip([(y, zg - 0.12), (y * 0.95, zg + 0.12)], 0.009), 'front', body, M['chrome'], offset=0.004, sub=3)
    elif gk == 'mesh':
        P += K.decal('gframe', K.line_strip([(-0.36, zg - 0.15), (0.36, zg - 0.15), (0.33, zg + 0.15), (-0.33, zg + 0.15), (-0.36, zg - 0.15)], 0.022), 'front', body, M['chrome'], offset=0.006, sub=3)
        for i in range(7):
            z = zg - 0.12 + i * 0.04
            P += K.decal('gbar', K.line_strip([(-0.34, z), (0.34, z)], 0.006), 'front', body, M['chrome'], offset=0.004, sub=3)
        for i in range(11):
            y = -0.30 + i * 0.06
            P += K.decal('gbar', K.line_strip([(y, zg - 0.14), (y * 0.95, zg + 0.14)], 0.006), 'front', body, M['chrome'], offset=0.004, sub=3)
    elif gk == 'hex':
        P += K.decal('gframe', K.line_strip([(-0.32, zg - 0.08), (-0.20, zg - 0.12), (0.20, zg - 0.12), (0.32, zg - 0.08), (0.30, zg + 0.10), (-0.30, zg + 0.10), (-0.32, zg - 0.08)], 0.018), 'front', body, M['chrome'], offset=0.006, sub=3)
    zg = zg0
    if s.get('roof2'):   # a contrast roof
        wr2 = ws((roofF + roofR) / 2) * 0.60
        P += K.decal('roof2', R([(roofF - 0.06, wr2), (roofF - 0.06, -wr2), (roofR + 0.02, -wr2), (roofR + 0.02, wr2)], 0.06, 6), 'xy', body, M[s['roof2']], offset=0.005)
    P += K.decal('splitter', R([(-W2 * 0.82, 0.155), (W2 * 0.82, 0.155), (W2 * 0.80, 0.19), (-W2 * 0.80, 0.19)], 0.01, 3), 'front', body,
                 M['carbon'] if s.get('splitter') else M['black'], offset=0.005, sub=3)
    # ---- tail lamps, plate, diffuser
    Wt = ws(0.25)
    tz = min(zbl(0.30) - 0.06, G['tail'] - 0.07)
    tk = s.get('tail_', 'slim')
    if tk in TAILS:
        for shp, mk, off, mir in TAILS[tk](Wt, tz):
            P += K.decal('tail_' + mk, shp, 'rear', body, M[mk], mirror=mir, offset=off, sub=3)
    shapes, center = ([], False) if tk in TAILS else _tail_shapes(tk, Wt, tz, 0.09)
    for shp in shapes:
        P += K.decal('tail_surround', shp, 'rear', body, M['smoke'], mirror=not center, offset=0.004)
        cy = sum(a for a, b in shp) / len(shp); cz = sum(b for a, b in shp) / len(shp)
        if center:
            P += K.decal('led', K.line_strip([(-Wt * 0.88, tz), (Wt * 0.88, tz + 0.01)], 0.010), 'rear', body, M['led'], offset=0.008)
        else:
            inner = [(cy + (a - cy) * 0.7, cz + (b - cz) * 0.55) for a, b in shp]
            P += K.decal('tail', inner, 'rear', body, M['tail'], mirror=True, offset=0.007, sub=3)
            P += K.decal('led', K.line_strip([(cy - (max(a for a, b in shp) - cy) * 0.8, cz), (cy + (max(a for a, b in shp) - cy) * 0.8, cz + 0.005)], 0.008),
                         'rear', body, M['led'], mirror=True, offset=0.010)
    P += K.decal('plate', R([(-0.26, 0.46), (0.26, 0.46), (0.26, 0.575), (-0.26, 0.575)], 0.01, 3), 'rear', body, M['plate'], offset=0.010, sub=3)
    if s.get('diff'):
        P += K.decal('diffuser', R([(-Wt * 0.78, 0.22), (Wt * 0.78, 0.22), (Wt * 0.66, 0.38), (-Wt * 0.66, 0.38)], 0.04, 6), 'rear', body, M['carbon'], offset=0.004)
        for y in (-0.36, -0.12, 0.12, 0.36):
            P += K.decal('fin', K.line_strip([(y * Wt, 0.22), (y * Wt, 0.36)], 0.012), 'rear', body, M['black'], offset=0.007, sub=3)
    P += wing(M, s.get('wing', 'none'), G['deck'], Wt, zt)
    # ---- scoop on the bonnet
    if s.get('scoop'):
        xs0, xs1 = cowl + 0.25, min(L - 0.55, cowl + 0.85); zs0 = zt(xs1) - 0.01
        sc = K.boxmesh('scoop', [(xs0, -0.22, zt(xs0) - 0.02), (xs1, -0.20, zt(xs1) - 0.02), (xs1, 0.20, zt(xs1) - 0.02), (xs0, 0.22, zt(xs0) - 0.02),
                                 (xs0, -0.20, zt(xs0) + 0.012), (xs1, -0.18, zt(xs1) + 0.055), (xs1, 0.18, zt(xs1) + 0.055), (xs0, 0.20, zt(xs0) + 0.012)])
        K.bevel(sc, 0.015); K.set_mat(sc, M['paint']); P.append(sc)
        mo = K.boxmesh('scoopmouth', [(xs1 + 0.002, -0.16, zt(xs1) + 0.0), (xs1 + 0.012, -0.16, zt(xs1)), (xs1 + 0.012, 0.16, zt(xs1)), (xs1 + 0.002, 0.16, zt(xs1)),
                                      (xs1 + 0.002, -0.15, zt(xs1) + 0.045), (xs1 + 0.012, -0.15, zt(xs1) + 0.045), (xs1 + 0.012, 0.15, zt(xs1) + 0.045), (xs1 + 0.002, 0.15, zt(xs1) + 0.045)])
        K.set_mat(mo, M['black']); P.append(mo)
    if s.get('stripe'):
        sw = 0.10
        for yc in (0.13, -0.13):
            P += K.decal('stripe', [(0.05, yc - sw / 2), (L - 0.05, yc - sw / 2), (L - 0.05, yc + sw / 2), (0.05, yc + sw / 2)], 'xy', body, M['plate'], offset=0.005, sub=5)
    # ---- mirrors
    xm = cowl - 0.10; zm = bz(xm) + 0.035; wm = ws(xm) - 0.01
    for sg in (1, -1):
        m = K.blob('mirror', (xm, sg * (wm + 0.07), zm), (0.12, 0.07, 0.05), M); K.set_mat(m, M['paint']); P.append(m)
        st = K.blob('stalk', (xm + 0.04, sg * (wm + 0.01), zm - 0.03), (0.05, 0.06, 0.017), M); K.set_mat(st, M['black']); P.append(st)
    # ---- exhausts
    ne = int(s.get('exh', 2)); kind = s.get('exhS', 'twin')
    if kind == 'center':
        ys = [0.0] if ne == 1 else [-0.07 * (ne - 1) / 2 + 0.07 * i for i in range(ne)]; ze = 0.30
    elif kind == 'high':
        ys = [0.10, -0.10]; ze = tz - 0.02
    elif kind == 'top':   # pipes coming up out of the engine cover
        for y in (0.16, -0.16):
            xp = roofR - 0.45; zp = zt(xp)
            e = K.cylinder('exhaust', 0.045, 0.12, (xp, y, zp + 0.03), seg=24, axis='y'); e.rotation_euler = (0, 0, 0); K.set_mat(e, M['chrome']); P.append(e)
        ys = []; ze = 0.3
    else:
        half = max(1, ne // 2)
        ys = []
        for sg in (1, -1):
            for i in range(half): ys.append(sg * (Wt * 0.55 + i * 0.11))
        ze = 0.29
    for y in ys:
        e = K.cylinder('exhaust', 0.045, 0.16, (0.04, y, ze), seg=28, axis='y')
        e.rotation_euler = (0, math.pi / 2, 0); K.set_mat(e, M['chrome']); P.append(e)
    if D.get('more'): P += D['more'](D, body, M)
    P += extras(D, body, M, dict(L=L, xf=xf, xr=xr, cowl=cowl, roofF=roofF, roofR=roofR, rearS=rearS, layout=lay, zt=zt, zbl=zbl, ws=ws,
                                 chrome=bool(s.get('chromeTrim')), side=None if nowin else side, lamp=(W2 * 0.40, W2 * 0.82, zc, h), tailz=tz, Wt=Wt, ze=ze, ys=ys,
                                 grille=gk, zg=zg, kind=s.get('head', 'oval'), rails=bool(s.get('roofRails'))))
    return P

def details_open(D, body, M):
    """An open car: a free-standing windscreen in a frame, roll hoops behind the seats, and the usual lamps, grille and trim
    (the common parts are made by running details() on a closed copy of the settings with the glass switched off)."""
    G = D['_G']; s = G['s']; R = K.rounded; P = []
    L, cowl, roofF, roofR, zt, zbl, ws, H = G['L'], G['cowl'], G['roofF'], G['roofR'], G['zt'], G['zbl'], G['ws'], G['H']
    ck = D['cockpit']
    zb_ = zt(cowl) - 0.01; zw = H - 0.02; xw0 = cowl - 0.02; xw1 = xw0 - (zw - zb_) * 0.95
    w0 = ws(cowl) * 0.74; w1 = w0 * 0.86
    gl = K.boxmesh('screen', [(xw0, -w0, zb_), (xw0 + 0.006, -w0, zb_), (xw0 + 0.006, w0, zb_), (xw0, w0, zb_),
                             (xw1, -w1, zw), (xw1 + 0.006, -w1, zw), (xw1 + 0.006, w1, zw), (xw1, w1, zw)])
    K.set_mat(gl, M['glass']); P.append(gl)
    for y0, y1 in ((w0, w1), (-w0, -w1)):   # A-pillars
        a = K.boxmesh('apil', [(xw0 - 0.01, y0 - 0.025, zb_ - 0.01), (xw0 + 0.02, y0 - 0.025, zb_ - 0.01), (xw0 + 0.02, y0 + 0.02, zb_ - 0.01), (xw0 - 0.01, y0 + 0.02, zb_ - 0.01),
                               (xw1 - 0.01, y1 - 0.025, zw + 0.01), (xw1 + 0.02, y1 - 0.025, zw + 0.01), (xw1 + 0.02, y1 + 0.02, zw + 0.01), (xw1 - 0.01, y1 + 0.02, zw + 0.01)])
        K.set_mat(a, M['gloss']); P.append(a)
    top_ = K.boxmesh('header', [(xw1 - 0.03, -w1, zw - 0.005), (xw1 + 0.02, -w1, zw - 0.005), (xw1 + 0.02, w1, zw - 0.005), (xw1 - 0.03, w1, zw - 0.005),
                                (xw1 - 0.03, -w1, zw + 0.025), (xw1 + 0.02, -w1, zw + 0.025), (xw1 + 0.02, w1, zw + 0.025), (xw1 - 0.03, w1, zw + 0.025)])
    K.set_mat(top_, M['gloss']); P.append(top_)
    # roll hoops behind the two seats, faired into the deck
    xh = ck['x0'] + 0.06; zd = zt(xh)
    for yc in (ck['hw'] * 0.5, -ck['hw'] * 0.5):
        hp = K.blob('hoop', (xh - 0.30, yc, zd + 0.0), (0.55, 0.13, 0.085), M); K.set_mat(hp, M['paint']); P.append(hp)
    G2 = dict(G); G2['body'] = 'coupe_nowin'
    D2 = dict(D); D2['_G'] = G2
    P += details(D2, body, M)
    return P

def cuts(D, body, M):
    G = D['_G']; s = G['s']; R = K.rounded
    L, xf, xr, ws, zbl = G['L'], G['xf'], G['xr'], G['ws'], G['zbl']
    W2 = ws(xf)
    zg = min(zbl(L - 0.2) - 0.12, 0.52)
    gk = s.get('grille', 'none')
    # front: centre opening and two corner intakes
    if gk in ('vbars', 'mesh', 'hex'):   # a big upright grille opening
        gw, gh = (0.30, 0.13) if gk == 'vbars' else (0.36, 0.15) if gk == 'mesh' else (0.32, 0.11)
        pass   # drawn as a dark panel in details() (a cut here fails on rounded noses)
    if gk in ('wide', 'slit'):
        hz = 0.16 if gk == 'wide' else 0.06
        K.recess(body, R([(-W2 * 0.42, zg - hz), (W2 * 0.42, zg - hz), (W2 * 0.38, zg + hz * 0.5), (-W2 * 0.38, zg + hz * 0.5)], 0.03, 6), 'front', 0.06, M['black'], mirror=False)
    if s.get('intake') == 'wide' or G['layout'] == 'mid':
        K.recess(body, R([(W2 * 0.45, 0.20), (W2 * 0.80, 0.21), (W2 * 0.78, 0.36), (W2 * 0.50, 0.34)], 0.03, 6), 'front', 0.07, M['black'])
    else:
        K.recess(body, R([(-W2 * 0.34, 0.20), (W2 * 0.34, 0.20), (W2 * 0.30, 0.30), (-W2 * 0.30, 0.30)], 0.03, 6), 'front', 0.06, M['black'], mirror=False)
    # side intake behind the doors (mid-engine)
    si = s.get('sideIntake', 0)
    if si and si >= 0.3 and G['layout'] == 'mid':
        x1 = G['roofR'] - 0.05; x0 = max(xr + 0.42, x1 - 0.55 - si * 0.4)
        zt_ = zbl(x1) - 0.03
        K.recess(body, R([(x1, zt_), (x0, zt_ + 0.02), (x0 - 0.02, 0.50), (x0 + 0.25, 0.40)], [0.04, 0.05, 0.08, 0.06], 8), 'xz', 0.08, M['black'])

def wing(M, wk, deck, Wt, zt):
    """rear wing: 'big', 'gt' (on stands), 'duck' (body-colour lip), 'lip' (carbon lip); zt(x) = deck height at x (rear = 0)"""
    P = []
    if True:
        if wk in ('big', 'gt'):
            zw = deck + (0.30 if wk == 'gt' else 0.20); xw = 0.22 if wk == 'gt' else 0.28; ch = 0.26
            hw = Wt * 0.92
            wg = K.boxmesh('wing', [(xw, -hw, zw), (xw + ch, -hw, zw + 0.015), (xw + ch, hw, zw + 0.015), (xw, hw, zw),
                                    (xw, -hw, zw + 0.045), (xw + ch, -hw, zw + 0.03), (xw + ch, hw, zw + 0.03), (xw, hw, zw + 0.045)])
            K.bevel(wg, 0.008); K.set_mat(wg, M['carbon']); P.append(wg)
            for y in (-hw * 0.55, hw * 0.55):
                zr = zt(xw + ch * 0.5)
                st = K.boxmesh('stand', [(xw + 0.06, y - 0.012, zr - 0.05), (xw + 0.18, y - 0.012, zr - 0.05), (xw + 0.18, y + 0.012, zr - 0.05), (xw + 0.06, y + 0.012, zr - 0.05),
                                         (xw + 0.05, y - 0.012, zw + 0.01), (xw + 0.15, y - 0.012, zw + 0.01), (xw + 0.15, y + 0.012, zw + 0.01), (xw + 0.05, y + 0.012, zw + 0.01)])
                K.set_mat(st, M['black']); P.append(st)
            for y in (-hw, hw):
                ep = K.boxmesh('endplate', [(xw - 0.03, y - 0.006, zw - 0.06), (xw + ch + 0.02, y - 0.006, zw - 0.04), (xw + ch + 0.02, y + 0.006, zw - 0.04), (xw - 0.03, y + 0.006, zw - 0.06),
                                            (xw - 0.03, y - 0.006, zw + 0.07), (xw + ch + 0.02, y - 0.006, zw + 0.08), (xw + ch + 0.02, y + 0.006, zw + 0.08), (xw - 0.03, y + 0.006, zw + 0.07)])
                K.set_mat(ep, M['carbon']); P.append(ep)
        elif wk in ('duck', 'lip'):
            hw = Wt * (0.86 if wk == 'duck' else 0.78); zl = zt(0.06); a = 0.05 if wk == 'duck' else 0.025
            lp = K.boxmesh('lip', [(0.02, -hw, zl - 0.01), (0.20, -hw, zt(0.20) - 0.012), (0.20, hw, zt(0.20) - 0.012), (0.02, hw, zl - 0.01),
                                   (-0.01, -hw, zl + a), (0.20, -hw, zt(0.20) + 0.004), (0.20, hw, zt(0.20) + 0.004), (-0.01, hw, zl + a)])
            K.bevel(lp, 0.008); K.set_mat(lp, M['paint'] if wk == 'duck' else M['carbon']); P.append(lp)
    return P

def base(name):
    import importlib.util, copy
    sp = importlib.util.spec_from_file_location('base_' + name, os.path.join(HERE, name + '.py'))
    m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
    return m

# ============================================================================ extra detail, shared by every design
def extras(D, body, M, g):
    """Small parts that make a body read as a real car: window trim, wipers, panel lines, fuel cap, badges, lamp internals,
    grille bars, reflectors and side markers, third brake light, antenna, mirror glass, dark exhaust throats.
    g: L, xf, xr, cowl, roofF, roofR, rearS (x from the rear), layout, zt(x), zbl(x), ws(x) and optional side (side glass outline),
    lamp (y0, y1, zc, h), tailz, Wt, ze, ys (exhaust height and positions), grille, zg, chrome."""
    P = []; R = K.rounded
    L, xf, xr, cowl, roofF, roofR = g['L'], g['xf'], g['xr'], g['cowl'], g['roofF'], g['roofR']
    rearS = g.get('rearS', roofR - 0.6); zt, zbl, ws = g['zt'], g['zbl'], g['ws']; lay = g.get('layout', 'mid')
    trim = M['chrome'] if g.get('chrome') else M['gloss']
    # window trim: a frame just outside the side glass
    side = g.get('side')
    if side:
        cx = sum(a for a, b in side) / len(side); cz = sum(b for a, b in side) / len(side)
        big = [(cx + (a - cx) * 1.035, cz + (b - cz) * 1.09) for a, b in side]
        rb = R(big, 0.04, 6)
        P += K.decal('wframe', K.line_strip(rb + [rb[0]], 0.022), 'xz', body, trim, offset=0.003, sub=3)
    # wipers at the foot of the windscreen
    wa = ws(cowl)
    for y0, y1 in ((wa * 0.62, 0.02), (-0.02, -wa * 0.55)):
        P += K.decal('wiper', K.line_strip([(cowl + 0.04, y0), (cowl + 0.10, y1)], 0.012), 'xy', body, M['black'], offset=0.007, sub=3)
    # bonnet / front lid shut line, boot or engine lid line
    if g.get('bonnet', True):
        xb0, xb1 = cowl + 0.03, L - 0.30
        hb = lambda x: ws(x) * 0.62
        lid = [(xb0, 0.0), (xb0, hb(xb0)), (xb0 + 0.08, hb(xb0) * 1.02), ((xb0 + xb1) / 2, hb((xb0 + xb1) / 2)), (xb1, hb(xb1) * 0.8), (xb1 + 0.05, 0.0)]
        lid = lid + [(x, -y) for (x, y) in reversed(lid[:-1])]
        P += K.decal('bonnetline', K.line_strip(lid, 0.004), 'xy', body, M['black'], offset=0.005, sub=3)
    if lay == 'front':
        xk0, xk1 = 0.22, max(0.45, rearS - 0.03)
        hk = ws(xk1) * 0.62
        boot = [(xk1, 0.0), (xk1, hk), (xk0 + 0.05, hk * 0.98), (xk0, 0.0)]
        boot = boot + [(x, -y) for (x, y) in reversed(boot[:-1])]
        P += K.decal('bootline', K.line_strip(boot, 0.004), 'xy', body, M['black'], offset=0.005, sub=3)
    # fuel cap on the right rear fender (one side only): a thin shut line
    xc = xr + 0.40; zc = zbl(xc) - 0.13
    cap = R([(xc - 0.055, zc - 0.045), (xc + 0.055, zc - 0.045), (xc + 0.055, zc + 0.045), (xc - 0.055, zc + 0.045)], 0.035, 5)
    for o in K.decal('fuelcap', K.line_strip(cap + [cap[0]], 0.0025), 'xz', body, M['black'], offset=0.005, sub=2):
        one_side(o, -1); P.append(o)
    # badges: a small shield on the nose and the tail
    zbn = min(zbl(L - 0.15) - 0.02, zt(L) - 0.05)
    shield = R([(-0.045, zbn - 0.03), (0.045, zbn - 0.03), (0.05, zbn + 0.035), (0.0, zbn + 0.05), (-0.05, zbn + 0.035)], 0.012, 4)
    P += K.decal('badge', shield, 'front', body, M['chrome'], offset=0.008, sub=3)
    zbt = g.get('tailz', zbl(0.3) - 0.06) - 0.07
    P += K.decal('badge_r', [(x, z - zbn + zbt) for x, z in shield], 'rear', body, M['chrome'], offset=0.012, sub=3)
    # head lamp internals: two projector rings and lenses in each lamp
    lp = g.get('lamp')
    if lp and g.get('kind') in ('round', 'oval', 'box', 'twin', 'tri'):
        y0, y1, zcl, h = lp
        for t in (0.35, 0.68):
            yc = y0 + (y1 - y0) * t; zz = zcl + h * (0.05 + 0.15 * t); r = min(0.032, h * 0.32)
            ring = R([(yc - r, zz - r), (yc + r, zz - r), (yc + r, zz + r), (yc - r, zz + r)], r * 0.95, 6)
            P += K.decal('proj', ring, 'front', body, M['chrome'], mirror=True, offset=0.0085, sub=3)
            lens = [(yc + (a - yc) * 0.6, zz + (b - zz) * 0.6) for a, b in ring]
            P += K.decal('lens', lens, 'front', body, M['lamp'], mirror=True, offset=0.0095, sub=2)
        # amber side marker at the front corner
        xm = L - 0.22; zm = zbl(xm) - 0.10
        P += K.decal('marker', R([(xm - 0.05, zm - 0.012), (xm + 0.05, zm - 0.012), (xm + 0.05, zm + 0.012), (xm - 0.05, zm + 0.012)], 0.008, 3), 'xz', body, M['amber'], offset=0.005, sub=3)
    # grille bars across the centre opening
    gk = g.get('grille'); zg = g.get('zg')
    if zg is not None and gk in ('wide', 'slit'):
        hz = 0.16 if gk == 'wide' else 0.06; W2 = ws(xf)
        n = 5 if gk == 'wide' else 2
        for i in range(n):
            z = zg - hz + (i + 0.5) * (hz * 1.5) / n
            P += K.decal('gbar', K.line_strip([(-W2 * 0.38, z), (W2 * 0.38, z)], 0.008), 'front', body, M['chrome'] if g.get('chrome') else M['carbon'], offset=0.004, sub=3)
    # rear reflectors low on the bumper corners, third brake light
    Wt = g.get('Wt', ws(0.25))
    for_r = R([(Wt * 0.62, 0.30), (Wt * 0.80, 0.30), (Wt * 0.80, 0.33), (Wt * 0.62, 0.33)], 0.008, 3)
    P += K.decal('reflector', for_r, 'rear', body, M['tail'], mirror=True, offset=0.006, sub=3)
    if lay != 'mid':
        xb = roofR - 0.03
        P += K.decal('cbl', K.line_strip([(xb, -0.22), (xb, 0.22)], 0.014), 'xy', body, M['led'], offset=0.007, sub=3)
    # roof rails (off-roaders)
    if g.get('rails'):
        x0, x1 = roofR + 0.08, g['roofF'] - 0.12; xm = (x0 + x1) / 2; yr = ws(xm) * 0.50; zr = zt(xm) + 0.035
        for sd in (1, -1):
            bar = K.boxmesh('rail', [(x0, sd * yr - 0.02, zr - 0.035), (x1, sd * yr - 0.02, zr - 0.035), (x1, sd * yr + 0.02, zr - 0.035), (x0, sd * yr + 0.02, zr - 0.035),
                                     (x0 + 0.05, sd * yr - 0.018, zr + 0.02), (x1 - 0.05, sd * yr - 0.018, zr + 0.02), (x1 - 0.05, sd * yr + 0.018, zr + 0.02), (x0 + 0.05, sd * yr + 0.018, zr + 0.02)])
            K.bevel(bar, 0.008); K.set_mat(bar, M['black']); P.append(bar)
    # shark-fin antenna on the roof
    xa = roofR + 0.12; za = zt(xa)
    fin = K.boxmesh('antenna', [(xa - 0.10, -0.022, za - 0.01), (xa + 0.02, -0.022, za - 0.01), (xa + 0.02, 0.022, za - 0.01), (xa - 0.10, 0.022, za - 0.01),
                                (xa - 0.08, -0.008, za + 0.008), (xa - 0.005, -0.008, za + 0.055), (xa - 0.005, 0.008, za + 0.055), (xa - 0.08, 0.008, za + 0.008)])
    K.bevel(fin, 0.006); K.set_mat(fin, M['gloss']); P.append(fin)
    # dark throats in the exhaust tips
    if g.get('ys') is not None:
        for y in g['ys']:
            t = K.cylinder('exh_in', 0.034, 0.17, (0.035, y, g['ze']), seg=20, axis='y')
            t.rotation_euler = (0, math.pi / 2, 0); K.set_mat(t, M['well']); P.append(t)
    return P

def extras_from_sec(D, body, M, **g):
    """extras() for a hand-made design: the curves come from its section table"""
    sec = D['sec']
    g.setdefault('zt', K.pchip(sec['zt'])); g.setdefault('zbl', K.pchip(sec['zbl'])); g.setdefault('ws', K.pchip(sec['ws']))
    g.setdefault('L', D['L']); g.setdefault('xf', D['axle'][1]); g.setdefault('xr', D['axle'][0])
    return extras(D, body, M, g)

def one_side(o, sign):
    """keep only the half of a mirrored decal on the side sign (+1 left, -1 right)"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    mw = o.matrix_world
    bad = [v for v in bm.verts if (mw @ v.co).y * sign < 0]
    bmesh.ops.delete(bm, geom=bad, context='VERTS'); bm.to_mesh(o.data); bm.free()
