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
    zt = [(x, max(z, 2 * s['rf'] + 0.13) if abs(x - xf) < 0.05 else max(z, 2 * s['rr'] + 0.15) if abs(x - xr) < 0.05 else z) for x, z in zt]
    if not any(abs(x - xr) < 0.05 for x, z in zt): zt.append((xr, max(lerp(sorted(zt), xr), 2 * s['rr'] + 0.15)))
    zt = clean([(x, z) for x, z in zt if 0 <= x <= L])
    ztf = lambda x: lerp(zt, x)
    # ---------------- belt / shoulder crease
    belt = hood + (H - hood) * o.pop('belt_k', 0.12)
    zbl = [(0, tail * 0.86), (xr, min(belt, deck * 0.97)), (rearS, belt), (cowl, belt), (xf, hood * 0.98 if layout != 'front' else belt * 0.99),
           (L - 0.25, nose * 0.96), (L, nose * 0.80)]
    zbl = [(x, max(z, 2 * s['rf'] + 0.08) if x == xf else max(z, 2 * s['rr'] + 0.09) if x == xr else z) for x, z in zbl]
    zbl = clean([(x, min(z, ztf(x) - 0.035)) for x, z in zbl])
    zblf = lambda x: lerp(zbl, x)
    # ---------------- widths
    hw0, hwF, hwM, hwS, hwT = s.get('hw0', 0.8), s.get('hwF', 0.95), s.get('hwMax', 0.96), X(s.get('hwMaxS', 3.0)), s.get('hwTail', 0.88)
    wsr = max(hwM, hwF) * 1.0
    ws = clean([(0, hwT * 0.92), (xr, wsr), (hwS, hwM), ((xr + xf) / 2, min(hwM, hwF) * 0.985), (xf, hwF), (L - 0.25, (hwF + hw0) / 2), (L, hw0 * 0.9)])
    wsf = lambda x: lerp(ws, x)
    wbl = [(x, w - 0.05 + 0.035 * hard) for x, w in ws]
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
    G = dict(s=s, L=L, W=W, H=H, xf=xf, xr=xr, cowl=cowl, roofF=roofF, roofR=roofR, rearS=rearS, layout=layout,
             zt=ztf, zbl=zblf, ws=wsf, nose=nose, hood=hood, deck=deck, tail=tail, hard=hard)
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
    bz = lambda x: zbl(x) + 0.025
    side = [(xa, bz(xa)), (xt0, top(xt0)), ((xt0 + xt1) / 2, top((xt0 + xt1) / 2)), (xt1, top(xt1)),
            (xc, bz(xc) + (top(xt1) - bz(xc)) * 0.35), (xc + 0.06, bz(xc + 0.06))]
    P += K.decal('side_glass', R(side, [0.02, 0.06, 0.2, 0.08, 0.05, 0.02], 8), 'xz', body, M['glass'], offset=0.004)
    if G.get('bpillar', True):
        xb = (xa + xc) / 2 - 0.15
        P += K.decal('bpil', K.line_strip([(xb, bz(xb)), (xb - 0.05, top(xb - 0.05))], 0.016), 'xz', body, M['black'], offset=0.006, sub=3)
    # ---- windscreen, rear glass
    wa, wb = ws(cowl), ws(roofF)
    P += K.decal('screen', R([(cowl - 0.02, wa * 0.70), (cowl - 0.02, -wa * 0.70), (roofF + 0.04, -wb * 0.56), (roofF + 0.04, wb * 0.56)], 0.05, 8),
                 'xy', body, M['glass'], offset=0.004)
    if s.get('glassRoof'):
        P += K.decal('roofglass', R([(roofF - 0.04, wb * 0.42), (roofF - 0.04, -wb * 0.42), (roofR + 0.06, -wb * 0.42), (roofR + 0.06, wb * 0.42)], 0.06, 6),
                     'xy', body, M['glass'], offset=0.004)
    if lay != 'mid':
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
    for shp in _lamp_shape(kind, W2 * 0.40, W2 * 0.82, zc, h):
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
        for yc in (0.12, -0.12):
            P += K.decal('kidney', R([(yc - 0.10, zg - 0.14), (yc + 0.10, zg - 0.14), (yc + 0.09, zg + 0.08), (yc - 0.09, zg + 0.08)], 0.04, 6),
                         'front', body, M['gloss'], offset=0.005, sub=4)
            P += K.decal('kidrim', K.line_strip([(yc - 0.10, zg - 0.14), (yc - 0.09, zg + 0.08), (yc + 0.09, zg + 0.08), (yc + 0.10, zg - 0.14), (yc - 0.10, zg - 0.14)], 0.01),
                         'front', body, M['chrome'], offset=0.008, sub=3)
    elif gk == 'horseshoe':
        P += K.decal('hshoe', R([(-0.16, zg - 0.18), (0.16, zg - 0.18), (0.13, zg + 0.10), (0.0, zg + 0.14), (-0.13, zg + 0.10)], [0.04, 0.04, 0.05, 0.06, 0.05], 6),
                     'front', body, M['gloss'], offset=0.005, sub=4)
    P += K.decal('splitter', R([(-W2 * 0.82, 0.155), (W2 * 0.82, 0.155), (W2 * 0.80, 0.19), (-W2 * 0.80, 0.19)], 0.01, 3), 'front', body,
                 M['carbon'] if s.get('splitter') else M['black'], offset=0.005, sub=3)
    # ---- tail lamps, plate, diffuser
    Wt = ws(0.25)
    tz = min(zbl(0.30) - 0.06, G['tail'] - 0.07)
    tk = s.get('tail_', 'slim')
    shapes, center = _tail_shapes(tk, Wt, tz, 0.09)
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
    else:
        half = max(1, ne // 2)
        ys = []
        for sg in (1, -1):
            for i in range(half): ys.append(sg * (Wt * 0.55 + i * 0.11))
        ze = 0.29
    for y in ys:
        e = K.cylinder('exhaust', 0.045, 0.16, (0.04, y, ze), seg=28, axis='y')
        e.rotation_euler = (0, math.pi / 2, 0); K.set_mat(e, M['chrome']); P.append(e)
    P += extras(D, body, M, dict(L=L, xf=xf, xr=xr, cowl=cowl, roofF=roofF, roofR=roofR, rearS=rearS, layout=lay, zt=zt, zbl=zbl, ws=ws,
                                 chrome=bool(s.get('chromeTrim')), side=side, lamp=(W2 * 0.40, W2 * 0.82, zc, h), tailz=tz, Wt=Wt, ze=ze, ys=ys,
                                 grille=gk, zg=zg, kind=s.get('head', 'oval'), rails=bool(s.get('roofRails'))))
    return P

def cuts(D, body, M):
    G = D['_G']; s = G['s']; R = K.rounded
    L, xf, xr, ws, zbl = G['L'], G['xf'], G['xr'], G['ws'], G['zbl']
    W2 = ws(xf)
    zg = min(zbl(L - 0.2) - 0.12, 0.52)
    gk = s.get('grille', 'none')
    # front: centre opening and two corner intakes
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
        P += K.decal('wframe', R(big, 0.04, 6), 'xz', body, trim, offset=0.003)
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
