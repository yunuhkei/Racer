# New county map plan, v3: a full world map render (terrain, towns with blocks and buildings, landmarks, roads).
# World metres: x east, z south, -5120..5120 (the same 10.24 km square as now). North is up.
# Run: python3 mapplan/county.py  ->  mapplan/county_v3.png + mapplan/county_v3.json
import math, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
M = 5120.0
OUT = 2000            # final map size in px
S = 2                 # supersample for vector drawing
VP = OUT * S          # vector canvas px
RG = 2000             # terrain raster px
FB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FS = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'
FSB = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
K = VP / (2 * M)       # px per metre on the vector canvas
def P(x, z): return ((x + M) * K, (z + M) * K)
def W(m): return max(1, int(round(m * K)))
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def cr(pts, n=16, closed=False):
    p = list(pts)
    p = [p[-1]] + p + [p[0], p[1]] if closed else [p[0]] + p + [p[-1]]
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(n):
            t = k / n; t2 = t * t; t3 = t2 * t
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in (0, 1)))
    out.append(p[1] if closed else p[-2])
    return out
def dens(pts, step):
    """resample a polyline at ~step metres"""
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / step))
        for k in range(1, n + 1): out.append((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n))
    return out
def plen(p): return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(p, p[1:]))
def pip(pt, poly):
    x, z = pt; ins = False; n = len(poly); j = n - 1
    for i in range(n):
        xi, zi = poly[i]; xj, zj = poly[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi: ins = not ins
        j = i
    return ins
def area(p): return 0.5 * sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))
def cent(p):
    A = area(p)
    if abs(A) < 1e-9: return (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))
    cx = cz = 0
    for i in range(len(p)):
        a, b = p[i], p[(i + 1) % len(p)]; f = a[0] * b[1] - b[0] * a[1]; cx += (a[0] + b[0]) * f; cz += (a[1] + b[1]) * f
    return (cx / (6 * A), cz / (6 * A))
def clip(poly, a, b, c):
    """keep a*x + b*z <= c"""
    out = []; n = len(poly)
    for i in range(n):
        p1 = poly[i]; p2 = poly[(i + 1) % n]
        v1 = a * p1[0] + b * p1[1] - c; v2 = a * p2[0] + b * p2[1] - c
        if v1 <= 0: out.append(p1)
        if (v1 <= 0) != (v2 <= 0):
            t = v1 / (v1 - v2); out.append((p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t))
    return out
def inset(poly, d):
    if len(poly) < 3: return []
    c = cent(poly); out = poly
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]; ex, ez = b[0] - a[0], b[1] - a[1]; L = math.hypot(ex, ez)
        if L < 1e-6: continue
        nx, nz = -ez / L, ex / L
        if (c[0] - a[0]) * nx + (c[1] - a[1]) * nz < 0: nx, nz = -nx, -nz
        out = clip(out, -nx, -nz, -(nx * a[0] + nz * a[1]) - d)   # keep n.(p-a) >= d
        if len(out) < 3: return []
    return out
def split(poly, rng):
    best = 0; u = (1, 0)
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L > best: best = L; u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    c = cent(poly); pr = [q[0] * u[0] + q[1] * u[1] for q in poly]; lo, hi = min(pr), max(pr)
    cut = lo + (hi - lo) * (0.4 + 0.2 * rng.random())
    return clip(poly, u[0], u[1], cut), clip(poly, -u[0], -u[1], -cut)
def lots(poly, amax, rng, depth=0):
    if len(poly) < 3: return []
    if abs(area(poly)) <= amax or depth > 9: return [poly]
    a, b = split(poly, rng); return lots(a, amax, rng, depth + 1) + lots(b, amax, rng, depth + 1)
def scale(poly, f, c=None):
    c = c or cent(poly); return [(c[0] + (q[0] - c[0]) * f, c[1] + (q[1] - c[1]) * f) for q in poly]
def dseg(pts, q):
    """min distance from points q (n,2) to polyline pts"""
    a = np.array(pts[:-1]); b = np.array(pts[1:]); q = np.asarray(q, float).reshape(-1, 2)
    ab = b - a; L2 = (ab ** 2).sum(1) + 1e-9
    t = np.clip(((q[:, None, :] - a[None]) * ab[None]).sum(2) / L2[None], 0, 1)
    pr = a[None] + t[..., None] * ab[None]
    return np.sqrt(((q[:, None, :] - pr) ** 2).sum(2)).min(1)
def at(pts, s):
    """point and unit direction at arc length s"""
    acc = 0
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if acc + L >= s and L > 0:
            t = (s - acc) / L; return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        acc += L
    a, b = pts[-2], pts[-1]; L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
    return b, ((b[0] - a[0]) / L, (b[1] - a[1]) / L)

# =====================================================================================================
# LAND, WATER
# =====================================================================================================
COAST = [(-5120, -5120), (5120, -5120), (5120, 5120), (4300, 4700), (3600, 4450), (2900, 4600), (2200, 4350), (1600, 4500), (900, 4250), (300, 4380), (-300, 4150),
         (-700, 3900), (-850, 3300), (-760, 2700), (-980, 2150), (-1500, 1950), (-2050, 2050), (-2350, 2500), (-2300, 3100), (-2500, 3700), (-2900, 4150), (-3500, 4300), (-3900, 3900),
         (-3800, 3200), (-4150, 2500), (-4500, 1600), (-4350, 700), (-4600, -200), (-4450, -1100), (-4700, -2000), (-4500, -2900), (-4750, -3800), (-4600, -4500), (-5120, -4700)]
CRYSTAL = [(-900, -1900), (-300, -2150), (300, -1950), (250, -1600), (-400, -1450), (-1000, -1550)]
SALT = [(3300, -1700), (3700, -1850), (3950, -1600), (3600, -1350), (3250, -1450)]
ISLAND = [(-3300, 4750), (-2800, 4650), (-2650, 4900), (-3150, 5000)]
rngc = np.random.default_rng(11)
PH = rngc.random(8) * 6.28
def rough(poly, amp, closed=True, keep_border=True):
    """densify a smooth outline and push it in and out a little so coasts look natural"""
    p = cr(poly, 14, closed); p = dens(p, 30); n = len(p); out = []; s = 0
    for i in range(n):
        a = p[i - 1]; b = p[(i + 1) % n]; tx, tz = b[0] - a[0], b[1] - a[1]; L = math.hypot(tx, tz) or 1
        if i: s += math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])
        on_b = abs(p[i][0]) > 5090 or abs(p[i][1]) > 5090
        d = 0 if (keep_border and on_b) else amp * (0.55 * math.sin(s / 520 + PH[0]) + 0.3 * math.sin(s / 210 + PH[1]) + 0.18 * math.sin(s / 77 + PH[2]) + 0.08 * math.sin(s / 31 + PH[3]))
        out.append((p[i][0] - tz / L * d, p[i][1] + tx / L * d))
    return out
LAND = rough(COAST, 70)
LAKE = rough(CRYSTAL, 35)
SALTL = rough(SALT, 25)
ISL = rough(ISLAND, 25)
RIVERS = [  # (points, width start, width end)
    ([(-1500, -3650), (-1250, -3200), (-900, -2700), (-600, -2250), (-450, -2050)], 10, 22),              # Glacier Creek into Crystal Lake
    ([(-700, -1480), (-760, -900), (-930, -250), (-1020, 400), (-1220, 1000), (-1420, 1550), (-1560, 2000)], 26, 48),  # Silver River: lake to the bay, through Bayport
    ([(-2600, -2300), (-3200, -1500), (-3700, -1250), (-4300, -1150), (-4560, -1100)], 8, 22),           # Mill Creek to the sea
    ([(2050, -3500), (2400, -2600), (2650, -1800), (2950, -1000), (3250, -650)], 6, 10),                   # Dry wash (desert)
]

# =====================================================================================================
# ROADS (control points; Catmull-Rom between them)
# =====================================================================================================
R = []
def road(cls, name, pts, closed=False, num=None): R.append(dict(cls=cls, name=name, pts=pts, closed=closed, num=num))
road('H', 'Ring Highway', [(-3900, -3900), (-2600, -4250), (-1200, -4050), (200, -4350), (1200, -4300), (2500, -4550), (3700, -4300), (4500, -3500), (4400, -2300), (4700, -1000), (4500, 600), (4700, 1900), (4450, 3100), (4100, 4100), (3000, 4250), (1900, 4050), (900, 3950),
     (200, 3850), (-250, 3500), (-300, 2200), (-500, 1800), (-1100, 1700), (-1900, 1650), (-2700, 1750), (-3500, 1300), (-3900, 400), (-3750, -700), (-4150, -1700), (-4000, -2900)], closed=True, num='1')
road('H', 'Cross-County Freeway', [(-500, 1800), (-300, 1000), (200, 550), (800, 250), (1800, 300), (2800, 700), (3500, 900), (4500, 600)], num='8')
road('H', 'North Freeway', [(200, 3850), (500, 2800), (700, 1500), (800, 250), (700, -900), (450, -1500), (700, -2400), (600, -3100), (900, -3800), (1200, -4300)], num='5')
road('H', 'Bay Bridge', [(-2300, 3600), (-1700, 3600), (-900, 3600), (-250, 3500)], num='1A')
road('A', 'Coast Road', [(-2300, 3600), (-2850, 3850), (-3400, 3900), (-3600, 3350), (-3820, 2500), (-3750, 1800), (-3500, 1300)])
road('A', 'Lakeshore Drive', [(-1100, -1300), (-300, -1250), (500, -1350), (900, -1800), (700, -2400), (-200, -2500), (-1100, -2350), (-1400, -1800)], closed=True)
road('A', 'Valley Road', [(-3500, 1300), (-3300, 700), (-3100, -200), (-2700, -1000), (-2000, -1300), (-1400, -1800)])
road('A', 'Canyon Road', [(-2000, -1300), (-1500, -500), (-800, 0), (-300, 1000)])
road('A', 'Desert Highway 9', [(1800, 300), (2300, 1300), (2700, 2300), (3300, 3000), (4450, 3100)], num='9')
road('A', 'Mesa Road', [(2800, 700), (3150, -400), (3500, -1100), (4100, -1700), (4500, -1600)])
road('A', 'Sunset Coast Drive', [(900, 3950), (1200, 3550), (2100, 3600), (2900, 3700), (3600, 3900), (4100, 4100)])
road('A', 'Orchard Road', [(-2700, -1000), (-3100, -1900), (-3300, -2900), (-2700, -3600), (-1500, -3700), (-500, -3300), (0, -3250)])
road('A', 'Airport Road', [(700, 1500), (1150, 1300), (1800, 1420), (2300, 1300)])
road('B', 'Hill Loop', [(-300, 1000), (-200, 300), (300, -300), (800, 250)])
road('B', 'Ridge Run', [(-800, 0), (-1300, -900), (-1100, -1300)])
road('B', 'Old Mill Road', [(-3100, -200), (-2200, 250), (-1600, 600), (-1300, 700)])
road('B', 'Vineyard Lane', [(-3300, 700), (-2500, 900), (-1950, 1350)])
road('B', 'Dry Creek Road', [(1800, 300), (2200, -400), (2500, -1300), (3100, -1950), (3350, -1950)])
road('B', 'Coyote Road', [(2300, 1300), (3000, 1700), (3650, 2050), (4100, 2300), (4450, 3100)])
road('B', 'Seaview Road', [(1150, 1300), (1300, 2300), (1300, 3000), (1200, 3550)])
road('B', 'Gully Road', [(500, 2800), (-100, 2500), (-300, 2200)])
road('B', 'Lighthouse Loop', [(-3600, 3350), (-3700, 3550), (-3500, 3750), (-3200, 3800), (-2850, 3850)])
road('B', 'North Shore Road', [(-3900, -1100), (-3500, -1300), (-3100, -1900)])
road('B', 'Timber Road', [(700, -2400), (1500, -2700), (2300, -2900), (3100, -2700), (3500, -1900)])
road('B', 'Windmill Lane', [(2200, -400), (2900, -800), (3150, -400)])
road('B', 'Quarry Road', [(3500, 900), (3900, 200), (4100, -600), (4700, -1000)])
road('B', 'Harvest Lane', [(-3300, 700), (-3600, 100), (-3750, -700)])
road('B', 'Creek Road', [(-2200, 250), (-2350, -400), (-2700, -1000)])
road('B', 'Pine Hollow Road', [(-1100, -2350), (-1500, -2800), (-2100, -3150), (-2700, -3600)])
road('B', 'Bluff Road', [(1200, 3550), (600, 3300), (200, 3850)])
road('B', 'Orange Grove Road', [(1300, 2300), (1900, 2550), (2700, 2300)])
road('B', 'Ironwood Road', [(450, -1500), (1300, -1050), (2200, -400)])
road('B', 'Mesa Loop', [(3150, -400), (3650, 250), (3500, 900)])
road('P', 'Summit Pass', [(1500, -2700), (1650, -3050), (1350, -3200), (1700, -3400), (1400, -3600), (1750, -3800), (1500, -4000), (1900, -4150), (2300, -4400), (2500, -4550)])
road('P', 'Glacier Switchbacks', [(-1500, -3700), (-1700, -4000), (-1350, -4100), (-1650, -4250), (-1200, -4050)])
for r in R: r['line'] = dens(cr(r['pts'], 20, r['closed']), 12)

# =====================================================================================================
# TOWNS
# =====================================================================================================
# name, centre, radii, angle, seed, block size centre->edge, style
TOWNS = [
    dict(n='BAYPORT', c=(-1170, 1000), r=(1060, 640), a=0, seed=1, bs=(58, 125), style='city'),
    dict(n='CORAL POINT', c=(1650, 3980), r=(560, 250), a=-8, seed=3, bs=(52, 90), style='beach'),
    dict(n='MILLBROOK', c=(-3000, -650), r=(400, 300), a=12, seed=4, bs=(62, 110), style='farm'),
    dict(n='PINECREST', c=(250, -3250), r=(360, 220), a=0, seed=5, bs=(48, 80), style='alpine'),
    dict(n='SUNDOWN STRIP', c=(3650, 1300), r=(330, 720), a=0, seed=6, bs=(95, 120), style='strip'),
]
def tshape(t, k=1.0):
    a = math.radians(t['a']); ca, sa = math.cos(a), math.sin(a); ph = t['seed'] * 1.7; out = []
    for s in np.linspace(0, 2 * math.pi, 72, endpoint=False):
        w = 1 + 0.07 * math.sin(2 * s + ph) + 0.04 * math.sin(5 * s + 2 * ph)
        u, v = math.cos(s) * t['r'][0] * k * w, math.sin(s) * t['r'][1] * k * w
        out.append((t['c'][0] + u * ca - v * sa, t['c'][1] + u * sa + v * ca))
    return out
def tpt(t, s, k):
    a = math.radians(t['a']); ca, sa = math.cos(a), math.sin(a); ph = t['seed'] * 1.7
    w = 1 + 0.07 * math.sin(2 * s + ph) + 0.04 * math.sin(5 * s + 2 * ph)
    u, v = math.cos(s) * t['r'][0] * k * w, math.sin(s) * t['r'][1] * k * w
    return (t['c'][0] + u * ca - v * sa, t['c'][1] + u * sa + v * ca)
def boulevards(t):
    """main streets of a town: a ring, an inner loop, curved avenues (pinwheel). No grids."""
    rr = np.random.default_rng(t['seed']); out = []
    if t['style'] == 'strip':
        cx, cz = t['c']
        out.append([(cx, cz - 760), (cx + 15, cz - 300), (cx - 10, cz + 300), (cx, cz + 760)])                     # the Strip itself
        out.append([tpt(t, s, 0.78) for s in np.linspace(0, 2 * math.pi, 18, endpoint=False)] + ['closed'])
        return out
    out.append([tpt(t, s, 0.8) for s in np.linspace(0, 2 * math.pi, 18, endpoint=False)] + ['closed'])
    out.append([tpt(t, s, 0.36) for s in np.linspace(0, 2 * math.pi, 12, endpoint=False)] + ['closed'])
    n = 6 if t['style'] == 'city' else 4; t0 = rr.random() * 6.28
    for k in range(n):
        s = t0 + 2 * math.pi * k / n
        out.append([tpt(t, s, 0.36), tpt(t, s + 0.13, 0.52), tpt(t, s + 0.25, 0.66), tpt(t, s + 0.33, 0.8), tpt(t, s + 0.38, 1.0)])
    if t['style'] == 'city':
        out.append([tpt(t, s, 0.58) for s in np.linspace(0, 2 * math.pi, 16, endpoint=False)] + ['closed'])
    return out
for t in TOWNS:
    t['shape'] = tshape(t); t['blv'] = []
    for b in boulevards(t):
        closed = b[-1] == 'closed'; pts = b[:-1] if closed else b
        t['blv'].append(dens(cr(pts, 16, closed), 10))

# land test raster (for placing things)
LR = 2048
def raster(polys_fill, polys_cut=()):
    im = Image.new('L', (LR, LR), 0); d = ImageDraw.Draw(im)
    f = lambda p: [((x + M) / (2 * M) * LR, (z + M) / (2 * M) * LR) for x, z in p]
    for p in polys_fill: d.polygon(f(p), fill=255)
    for p in polys_cut: d.polygon(f(p), fill=0)
    return np.array(im) > 127
LANDR = raster([LAND, ISL], [LAKE])
def on_land(x, z):
    i = int((z + M) / (2 * M) * LR); j = int((x + M) / (2 * M) * LR)
    return 0 <= i < LR and 0 <= j < LR and LANDR[i, j]
RIVL = [(dens(cr(p, 12), 15), w0, w1) for p, w0, w1 in RIVERS]

def town_cells(t):
    rr = np.random.default_rng(100 + t['seed']); cx, cz = t['c']; R0 = max(t['r'])
    bs0, bs1 = t['bs']; sh = t['shape']
    def bsize(p):
        d = math.hypot((p[0] - cx) / t['r'][0], (p[1] - cz) / t['r'][1]); return bs0 + (bs1 - bs0) * min(1, d)
    seeds = []; fixed = []
    # pairs of seeds across every boulevard (and the river) so block edges run along them
    lines = list(t['blv']) + [rl for rl, _, _ in RIVL if dseg(rl, [t['c']])[0] < R0 * 1.2]
    for bl in lines:
        L = plen(bl); s = 0
        while s < L:
            (px, pz), (dx, dz) = at(bl, s); h = bsize((px, pz)) * 0.5
            for sg in (1, -1): seeds.append((px - dz * h * sg, pz + dx * h * sg))
            s += bsize((px, pz))
    seeds = [p for p in seeds if pip(p, scale(sh, 1.08, t['c']))]
    # thin pairs that fell too close to each other (where boulevards meet)
    keep = []
    for p in seeds:
        if all(math.hypot(p[0] - q[0], p[1] - q[1]) > bsize(p) * 0.45 for q in keep): keep.append(p)
    seeds = keep; nfix = len(seeds)
    # fill the rest (variable-radius dart throwing)
    arr = np.array(seeds) if seeds else np.zeros((0, 2))
    bx0, bx1 = min(q[0] for q in sh), max(q[0] for q in sh); bz0, bz1 = min(q[1] for q in sh), max(q[1] for q in sh)
    for _ in range(9000):
        p = (bx0 + rr.random() * (bx1 - bx0), bz0 + rr.random() * (bz1 - bz0))
        if not pip(p, sh): continue
        r = bsize(p)
        if len(arr) and (np.hypot(arr[:, 0] - p[0], arr[:, 1] - p[1]) < r).any(): continue
        arr = np.vstack([arr, p])
    # ghost seeds round the outside keep edge cells small
    ghosts = [tpt(t, s, 1.0 + bs1 / R0 * 0.9) for s in np.linspace(0, 2 * math.pi, int(2 * math.pi * R0 / bs1 * 1.1), endpoint=False)]
    allp = np.vstack([arr, ghosts]); n = len(arr)
    cells = []
    for i in range(n):
        p = allp[i]; d = np.hypot(allp[:, 0] - p[0], allp[:, 1] - p[1]); nb = np.argsort(d)[1:16]
        c = [(p[0] - 400, p[1] - 400), (p[0] + 400, p[1] - 400), (p[0] + 400, p[1] + 400), (p[0] - 400, p[1] + 400)]
        for j in nb:
            q = allp[j]; a, b = q[0] - p[0], q[1] - p[1]; m = ((q[0] + p[0]) / 2, (q[1] + p[1]) / 2)
            c = clip(c, a, b, a * m[0] + b * m[1])
            if len(c) < 3: break
        if len(c) < 3: continue
        cc = cent(c)
        if not pip(cc, sh) or not all(on_land(*q) for q in c): continue
        if any(dseg(rl, [cc])[0] < 0.5 * w1 + 10 for rl, w0, w1 in RIVL): continue
        cells.append(dict(poly=c, c=cc, d=math.hypot((cc[0] - cx) / t['r'][0], (cc[1] - cz) / t['r'][1])))
    return cells

# =====================================================================================================
# TERRAIN RASTER
# =====================================================================================================
print('terrain...')
xs = np.linspace(-M, M, RG, dtype=np.float32); X, Z = np.meshgrid(xs, xs)
def fbm(seed, base=4, oct=6, gain=0.5, size=RG):
    r = np.random.default_rng(seed); acc = np.zeros((size, size), np.float32); amp = 1; tot = 0
    for o in range(oct):
        g = base * 2 ** o; a = r.random((g + 3, g + 3)).astype(np.float32)
        im = Image.fromarray(a, 'F').resize((size + int(size * 3 / g), size + int(size * 3 / g)), Image.BICUBIC)
        acc += amp * np.array(im)[:size, :size]; tot += amp; amp *= gain
    return acc / tot
def _box(a, r, ax):
    r = max(1, int(r)); c = np.cumsum(np.pad(a, [(r + 1, r)] if a.ndim == 1 else ([(r + 1, r), (0, 0)] if ax == 0 else [(0, 0), (r + 1, r)]), mode='edge'), axis=ax)
    return ((np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)).astype(np.float32)
def blur(a, r):
    a = a.astype(np.float32); b = max(1, int(r * 0.58))
    for _ in range(3): a = _box(_box(a, b, 0), b, 1)
    return a
def rast(polys, cut=()):
    im = Image.new('L', (RG, RG), 0); d = ImageDraw.Draw(im)
    f = lambda p: [((x + M) / (2 * M) * RG, (z + M) / (2 * M) * RG) for x, z in p]
    for p in polys: d.polygon(f(p), fill=255)
    for p in cut: d.polygon(f(p), fill=0)
    return np.array(im).astype(np.float32) / 255
Lm = rast([LAND, ISL], [LAKE])
lakeM = rast([LAKE])
saltM = rast([SALTL])
townM = blur(rast([scale(t['shape'], 1.1, t['c']) for t in TOWNS]), 25)
n1 = fbm(1, 3, 7); n2 = fbm(2, 5, 6); n3 = fbm(3, 8, 5); nh = fbm(4, 40, 4, 0.55)
ridged = 1 - np.abs(fbm(5, 4, 7) * 2 - 1); ridged = ridged ** 2
inland = blur(Lm, 70)
mount = ss(-1900, -3900, Z + (n2 - 0.5) * 900)
desert = ss(1500, 2600, X + (n2 - 0.5) * 900) * (1 - mount)
west = ss(-1700, -2600, X + (n3 - 0.5) * 700) * (1 - mount) * (1 - ss(1300, 2200, Z))
H = 6 + 70 * inland
H += mount * (220 + 720 * ridged * (0.6 + 0.4 * n1))
hills = (1 - mount) * (1 - desert)
H += hills * (150 * (n1 - 0.35).clip(0) + 45 * n2) * (1 - 0.6 * west)
v = n2 * 5 + n1 * 2; fr = v - np.floor(v); terr = (np.floor(v) + ss(0.78, 0.98, fr)) / 7
H += desert * 170 * terr
H -= townM * 0.75 * (H - blur(H, 40))
H = H * Lm + (1 - Lm) * (-20)
gz, gx = np.gradient(H, (2 * M) / RG)
ex = 3.2; nx, nz, ny = -gx * ex, -gz * ex, np.ones_like(H); nl = np.sqrt(nx * nx + nz * nz + ny * ny)
Lx, Lz, Ly = -0.55, -0.55, 0.63
shade = (nx * Lx + nz * Lz + ny * Ly) / nl
shade = np.clip(0.52 + 0.75 * (shade - 0.63) / 0.37 * 0.5 + 0.45, 0.45, 1.3)
slope = np.sqrt(gx * gx + gz * gz)
C = lambda *c: np.array(c, np.float32)
col = np.zeros((RG, RG, 3), np.float32)
grass = C(110, 146, 74) * (1 - n3[..., None] * 0.35) + C(150, 168, 92) * n3[..., None] * 0.35
col[:] = grass
forest = ((fbm(7, 6, 6) + 0.25 * mount + 0.15 * (n1 - 0.5)) > 0.62) & (H < 650)
canopy = (0.82 + 0.3 * nh)[..., None]
col = np.where(forest[..., None], C(46, 86, 48) * canopy, col)
# farm fields: jittered-grid Voronoi, 3x3 candidate search
print('fields...')
fs = 150.0; gx0 = np.floor((X + M) / fs).astype(np.int32); gz0 = np.floor((Z + M) / fs).astype(np.int32)
G = int(2 * M / fs) + 3; rj = np.random.default_rng(9); jx = rj.random((G, G)).astype(np.float32); jz = rj.random((G, G)).astype(np.float32)
best = np.full(X.shape, 1e12, np.float32); lab = np.zeros(X.shape, np.int32)
fth = (np.floor(fbm(12, 2, 3) * 5) / 5 * 3.14 * 1.6 + 0.3).astype(np.float32); fcos, fsin = np.cos(fth), np.sin(fth)
for di in (-2, -1, 0, 1, 2):
    for dj in (-2, -1, 0, 1, 2):
        ci = np.clip(gx0 + di, 0, G - 1); cj = np.clip(gz0 + dj, 0, G - 1)
        sx = ci * fs - M + jx[ci, cj] * fs; sz = cj * fs - M + jz[ci, cj] * fs
        ddx, ddz = X - sx, Z - sz; al = ddx * fcos + ddz * fsin; ac = -ddx * fsin + ddz * fcos; dd = 0.28 * al * al + ac * ac; m = dd < best; best = np.where(m, dd, best); lab = np.where(m, ci * G + cj, lab)
pal = np.array([(200, 180, 96), (150, 172, 78), (118, 150, 66), (156, 122, 82), (182, 164, 104), (134, 160, 74), (210, 196, 120)], np.float32)
fc = pal[(lab.astype(np.int64) * 7919) % len(pal)]
ang = ((lab.astype(np.int64) * 2654435761) % 628).astype(np.float32) / 100
stripe = 0.93 + 0.07 * np.sin((X * np.cos(ang) + Z * np.sin(ang)) / 6.0)
edge = np.zeros(X.shape, bool); edge[:, 1:] |= lab[:, 1:] != lab[:, :-1]; edge[1:, :] |= lab[1:, :] != lab[:-1, :]
fcol = fc * stripe[..., None]; fcol[edge] = C(64, 96, 50)
farmM = west * (1 - townM) * (H < 260)
col = col * (1 - farmM[..., None]) + fcol * farmM[..., None]
# desert
dcol = C(216, 186, 138) * (1 - n3[..., None] * 0.25) + C(196, 150, 104) * n3[..., None] * 0.25
cliff = (slope > 0.35) * desert
dcol = dcol * (1 - cliff[..., None]) + C(170, 98, 66) * cliff[..., None]
scrub = (nh > 0.66) & (desert > 0.5); dcol[scrub] = C(150, 140, 94)
col = col * (1 - desert[..., None]) + dcol * desert[..., None]
# mountains: rock and snow
rockM = ss(520, 640, H + (n3 - 0.5) * 180) * mount
col = col * (1 - rockM[..., None]) + C(132, 126, 118) * (0.85 + 0.3 * nh[..., None]) * rockM[..., None]
snowM = ss(760, 860, H + (n3 - 0.5) * 200) * mount
col = col * (1 - snowM[..., None]) + C(242, 244, 248) * snowM[..., None]
steep = ss(0.55, 0.9, slope) * mount * (1 - snowM)
col = col * (1 - steep[..., None]) + C(110, 104, 98) * steep[..., None]
# salt flat
col = col * (1 - saltM[..., None]) + C(236, 232, 220) * (0.95 + 0.08 * nh[..., None]) * saltM[..., None]
# beaches and rocky shore
cb = blur(Lm, 4)
beach = (Lm > 0.5) & (cb < 0.97) & (H < 40)
west_rock = (X < -3700) & (Z < 3000)
col[beach & ~west_rock] = C(232, 216, 168)
col[beach & west_rock] = C(150, 144, 132)
col *= shade[..., None]
# water
wd = blur(Lm, 22); wd2 = blur(Lm, 6)
deep = C(18, 64, 112); shal = C(70, 168, 186)
t = np.clip(wd * 2.6, 0, 1) ** 0.8
wcol = deep * (1 - t[..., None]) + shal * t[..., None]
wcol *= (0.96 + 0.06 * nh)[..., None]
foam = (Lm < 0.5) & (wd2 > 0.18) & (wd2 < 0.5)
wcol[foam] = wcol[foam] * 0.5 + C(230, 240, 240) * 0.5
lk = lakeM > 0.5
lt = np.clip(blur(1 - lakeM, 10) * 2.5, 0, 1)
wcol[lk] = (C(30, 90, 130) * (1 - lt[..., None]) + C(80, 160, 170) * lt[..., None])[lk]
col = np.where((Lm > 0.5)[..., None], col, wcol)
terrain = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).resize((VP, VP), Image.BICUBIC)
def Hat(x, z):
    i = int((z + M) / (2 * M) * RG); j = int((x + M) / (2 * M) * RG); return float(H[min(RG - 1, max(0, i)), min(RG - 1, max(0, j))])

# =====================================================================================================
# VECTOR LAYERS
# =====================================================================================================
print('vectors...')
im = terrain.convert('RGBA'); d = ImageDraw.Draw(im)
def poly(p, fill, outline=None, width=1, dd=None):
    (dd or d).polygon([P(*q) for q in p], fill=fill, outline=outline, width=width if outline else 0)
def line(p, fill, w, dd=None, closed=False):
    pts = [P(*q) for q in p]
    if closed: pts = pts + [pts[0]]
    (dd or d).line(pts, fill=fill, width=w, joint='curve')
def disc(x, z, r, fill, dd=None, outline=None):
    a, b = P(x - r, z - r), P(x + r, z + r); (dd or d).ellipse([a, b], fill=fill, outline=outline)
def overlay():
    o = Image.new('RGBA', im.size, (0, 0, 0, 0)); return o, ImageDraw.Draw(o)
def merge(o):
    global im, d
    im = Image.alpha_composite(im, o); d = ImageDraw.Draw(im)
rr = np.random.default_rng(42)

# --- rivers
for pts, w0, w1 in RIVL:
    n = len(pts)
    for i in range(n - 1):
        w = w0 + (w1 - w0) * i / (n - 1)
        line(pts[i:i + 2], (34, 96, 120), W(w + 8)); disc(*pts[i], (w + 8) / 2, (34, 96, 120))
    for i in range(n - 1):
        w = w0 + (w1 - w0) * i / (n - 1)
        line(pts[i:i + 2], (70, 150, 176), W(w)); disc(*pts[i], w / 2, (70, 150, 176))

# --- golf course (west of Bayport)
o, od = overlay()
GOLF = [(-2850, 300), (-2420, 180), (-2330, 560), (-2500, 900), (-2880, 820)]
poly(rough(GOLF, 20), (126, 170, 82, 255), dd=od)
for k in range(9):
    a = (-2800 + 40 * k * 0 + rr.random() * 60, 290 + 60 * k), (-2480 - rr.random() * 60, 330 + 56 * k)
    line(a, (156, 200, 104, 255), W(34), dd=od); disc(*a[1], 14, (176, 220, 120, 255), dd=od)
    disc(a[0][0] + 50, a[0][1] + 15, 9, (236, 224, 176, 255), dd=od)
disc(-2650, 640, 45, (60, 140, 170, 255), dd=od); disc(-2600, 670, 35, (60, 140, 170, 255), dd=od)
merge(o)

# --- farm buildings and silos round Millbrook
for k in range(70):
    x, z = -3900 + rr.random() * 2200, -2400 + rr.random() * 3600
    if not on_land(x, z) or Hat(x, z) > 240 or x > -1900 or any(math.hypot(x - t['c'][0], z - t['c'][1]) < max(t['r']) * 1.3 for t in TOWNS): continue
    a = rr.random() * 3.14; ca, sa = math.cos(a), math.sin(a)
    for (w, h, dx, dz, c) in [(26, 14, 0, 0, (150, 60, 50)), (16, 10, 30, 18, (120, 120, 116))]:
        p = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        poly([(x + dx * ca + (u * ca - v * sa), z + dx * sa + (u * sa + v * ca)) for u, v in p], c)
    disc(x - 18 * sa, z + 18 * ca, 5, (200, 200, 196)); disc(x - 30 * sa, z + 30 * ca, 5, (200, 200, 196))

# --- country roads and passes, then main roads
STY = {'H': ((44, 36, 28), 40, (252, 186, 56), 30), 'A': ((58, 58, 58), 22, (252, 250, 242), 15),
       'B': ((70, 64, 56), 17, (246, 238, 214), 11), 'P': ((80, 64, 54), 17, (252, 208, 158), 11), 'C': ((120, 116, 110), 22, (255, 255, 255), 15)}
def draw_road(r, sty=None):
    o, ow, c, cw = STY[sty or r['cls']]; pts = r['line']
    # bridge decks where the road crosses water
    wet = [not on_land(*q) for q in pts]
    if any(wet):
        i = 0
        while i < len(pts):
            if wet[i]:
                j = i
                while j < len(pts) and wet[j]: j += 1
                seg = pts[max(0, i - 2):min(len(pts), j + 2)]
                line([(q[0] + 14, q[1] + 14) for q in seg], (10, 30, 50), W(ow + 8))
                line(seg, (90, 90, 96), W(ow + 8)); i = j
            i += 1
    line(pts, o, W(ow)); line(pts, c, W(cw))
for cls in ('B', 'P', 'A'):
    for r in R:
        if r['cls'] == cls: draw_road(r)

# --- towns
print('towns...')
def bldg_layers(blds):
    """blds: list of (poly, height m, roof colour). Shadows first on an overlay, then roofs."""
    o, od = overlay()
    for p, h, c in blds:
        off = h * 0.32 + 1.5
        sh = p + [(q[0] + off, q[1] + off) for q in p]
        # hull of the footprint and its shifted copy approximated by drawing both and the joining quads
        for i in range(len(p)):
            a, b = p[i], p[(i + 1) % len(p)]
            poly([a, b, (b[0] + off, b[1] + off), (a[0] + off, a[1] + off)], (0, 0, 0, 70), dd=od)
        poly([(q[0] + off, q[1] + off) for q in p], (0, 0, 0, 70), dd=od)
    merge(o)
    for p, h, c in blds:
        poly(p, c, outline=tuple(int(v * 0.72) for v in c), width=1)
        if h > 30 and abs(area(p)) > 900:
            poly(scale(p, 0.55), tuple(min(255, int(v * 1.12)) for v in c))
TOWN_OUT = []
for t in TOWNS:
    cells = town_cells(t); rt = np.random.default_rng(200 + t['seed'])
    t['cells'] = cells
    poly(scale(t['shape'], 1.03, t['c']), (226, 224, 218))     # street surface
    # rivers over the streets inside the town
    for pts, w0, w1 in RIVL:
        if dseg(pts, [t['c']])[0] < max(t['r']) * 1.3:
            n = len(pts)
            for i in range(n - 1):
                if not pip(pts[i], scale(t['shape'], 1.15, t['c'])): continue
                w = w0 + (w1 - w0) * i / (n - 1); line(pts[i:i + 2], (60, 140, 168), W(w + 12)); disc(*pts[i], (w + 12) / 2, (60, 140, 168))
    blds = []; trees = []
    style = t['style']
    # pick parks: a few cells, plus a central plaza
    parks = set()
    for i, c in enumerate(cells):
        if rt.random() < (0.07 if style != 'strip' else 0.03) and c['d'] > 0.25: parks.add(i)
    stadium = None
    if style == 'city':
        stadium = min(range(len(cells)), key=lambda i: math.hypot(cells[i]['c'][0] - (-430), cells[i]['c'][1] - 560))
    for i, c in enumerate(cells):
        blk = inset(c['poly'], 6.5)
        if len(blk) < 3: continue
        dn = c['d']
        if i == stadium:
            poly(blk, (180, 178, 172)); cc = c['c']
            disc(cc[0], cc[1], 46, (210, 210, 214), outline=(120, 120, 126)); disc(cc[0], cc[1], 30, (96, 164, 86))
            line([(cc[0] - 18, cc[1]), (cc[0] + 18, cc[1])], (230, 240, 230), 1)
            continue
        if i in parks:
            poly(blk, (108, 158, 84))
            cc = c['c']; line([scale(blk, 0.7)[0], cc, scale(blk, 0.7)[len(blk) // 2]], (214, 204, 170), W(4))
            for _ in range(int(abs(area(blk)) / 260)):
                q = scale(blk, 0.9)[rt.integers(len(blk))]; f = rt.random()
                trees.append((cc[0] + (q[0] - cc[0]) * f + rt.normal() * 8, cc[1] + (q[1] - cc[1]) * f + rt.normal() * 8))
            continue
        if style == 'city' and dn < 0.36:                                 # downtown towers
            poly(blk, (182, 180, 176))
            for lp in lots(blk, 2600, rt):
                b = inset(lp, 3.0)
                if len(b) >= 3 and abs(area(b)) > 120:
                    h = 40 + 190 * (1 - dn / 0.36) ** 1.5 * rt.random() ** 0.6
                    g = rt.choice([0, 1, 2, 3]); c0 = [(126, 142, 160), (176, 176, 172), (204, 198, 186), (150, 160, 170)][g]
                    blds.append((b, h, c0))
        elif style == 'city' and dn < 0.6:                                # mid-rise
            poly(blk, (192, 190, 184))
            for lp in lots(blk, 1300, rt):
                b = inset(lp, 2.5)
                if len(b) >= 3 and abs(area(b)) > 80:
                    blds.append((b, 14 + 26 * rt.random(), [(198, 186, 170), (176, 170, 162), (210, 204, 194), (164, 150, 138)][rt.integers(4)]))
        elif style == 'strip' and abs(c['c'][0] - t['c'][0]) < 200:       # casinos on the strip
            poly(blk, (214, 206, 190))
            b = inset(blk, 9)
            if len(b) >= 3:
                blds.append((scale(b, 0.78), 60 + 80 * rt.random(), [(240, 232, 214), (226, 200, 160), (214, 214, 220), (200, 170, 140)][rt.integers(4)]))
                cc = cent(b); q = scale(b, 0.3, (cc[0] + (b[0][0] - cc[0]) * 0.5, cc[1] + (b[0][1] - cc[1]) * 0.5))
                poly(q, (88, 200, 220))
                for k in range(6): trees.append((b[k % len(b)][0] * 0.9 + cc[0] * 0.1, b[k % len(b)][1] * 0.9 + cc[1] * 0.1))
        elif style == 'beach' and c['c'][1] > t['c'][1] + t['r'][1] * 0.25:  # resort hotels by the beach
            poly(blk, (210, 204, 190))
            for lp in lots(blk, 2400, rt):
                b = inset(lp, 5)
                if len(b) >= 3 and abs(area(b)) > 200:
                    blds.append((scale(b, 0.8), 25 + 30 * rt.random(), (240, 236, 226)))
                    cc = cent(b); poly(scale(b, 0.25, (cc[0], cc[1] + 12)), (90, 200, 214))
        else:                                                              # houses with gardens
            poly(blk, (132, 166, 98) if style != 'strip' else (208, 196, 168))
            amax = {'city': 900, 'beach': 700, 'farm': 1100, 'alpine': 700, 'strip': 800}[style]
            roofs = {'city': [(160, 92, 74), (120, 118, 120), (150, 120, 96), (180, 170, 160)], 'beach': [(232, 226, 214), (200, 120, 90), (110, 150, 170)],
                     'farm': [(150, 70, 56), (120, 110, 104), (170, 130, 90)], 'alpine': [(92, 70, 60), (110, 100, 96), (70, 74, 80)], 'strip': [(222, 210, 190), (200, 140, 100)]}[style]
            for lp in lots(blk, amax, rt):
                b = inset(lp, 3.5)
                if len(b) >= 3 and abs(area(b)) > 60:
                    blds.append((scale(b, 0.62), 7, roofs[rt.integers(len(roofs))]))
                    if rt.random() < 0.6: q = lp[rt.integers(len(lp))]; cc = cent(lp); trees.append(((q[0] + cc[0]) / 2, (q[1] + cc[1]) / 2))
    bldg_layers(blds)
    for x, z in trees: disc(x, z, 4.5 + rt.random() * 2.5, (56, 104, 52), outline=(40, 80, 40))
    # boulevards on top (bridges where they cross the river)
    for bl in t['blv']:
        line(bl, STY['C'][0], W(STY['C'][1]));
    for bl in t['blv']:
        line(bl, STY['C'][2], W(STY['C'][3]))
    TOWN_OUT.append(dict(name=t['n'], shape=t['shape'], boulevards=t['blv'], blocks=[c['poly'] for c in cells]))

# --- waterfront promenade in Bayport and marina on the bay
marina = [(-1650, 2020), (-1350, 2010)]
line(cr([(-1900, 2080), (-1800, 2190), (-1620, 2220), (-1480, 2160)], 12), (150, 146, 138), W(14))
for k in range(5):
    x = -1820 + k * 60; line([(x, 2040), (x, 2140)], (230, 226, 214), W(5))
    for j in range(4):
        for sg in (1, -1): poly([(x + sg * 6, 2050 + j * 24), (x + sg * 22, 2052 + j * 24), (x + sg * 24, 2056 + j * 24), (x + sg * 22, 2060 + j * 24), (x + sg * 6, 2061 + j * 24)], (250, 250, 250), outline=(120, 130, 140))

# --- docks: an industrial port on the east shore of the bay
print('docks...')
DOCK = rough([(-760, 2350), (-360, 2300), (-330, 3150), (-780, 3250), (-850, 2800)], 10)
poly(DOCK, (168, 166, 162))
for k in range(5):      # piers into the bay
    z = 2450 + k * 170; p = [(-1060, z), (-780, z - 8), (-780, z + 42), (-1060, z + 50)]
    poly([(q[0] + 10, q[1] + 10) for q in p], (14, 40, 66)); poly(p, (178, 176, 170))
    sx = -1030 + rr.random() * 60; ship = [(sx, z + 60), (sx + 230, z + 58), (sx + 260, z + 78), (sx + 230, z + 98), (sx, z + 96)]
    if k % 2 == 0: poly(ship, (70, 76, 90)); [poly([(sx + 20 + 28 * j, z + 64), (sx + 44 + 28 * j, z + 64), (sx + 44 + 28 * j, z + 90), (sx + 20 + 28 * j, z + 90)], [(190, 70, 50), (60, 120, 170), (220, 170, 60), (80, 150, 90)][j % 4]) for j in range(7)]
    for j in range(3): line([(-820 + 0 * j, z - 20 + j * 30), (-760, z - 20 + j * 30)], (210, 70, 50), W(6))
blds = []
for row in range(9):
    for colm in range(4):
        x = -700 + colm * 85; z = 2420 + row * 88
        if not pip((x, z), DOCK): continue
        if colm < 2:   # container stacks
            for j in range(4):
                c = [(196, 72, 52), (52, 112, 170), (220, 168, 56), (78, 146, 86), (140, 140, 150)][rr.integers(5)]
                poly([(x + j * 16, z), (x + j * 16 + 12, z), (x + j * 16 + 12, z + 60), (x + j * 16, z + 60)], c)
        else:
            blds.append(([(x, z), (x + 70, z), (x + 70, z + 70), (x, z + 70)], 14, (150, 154, 160)))
bldg_layers(blds)

# --- motor park: a road circuit, pits and grandstands
print('landmarks...')
CIRC = [(900, 700), (1150, 640), (1500, 650), (1640, 760), (1580, 900), (1400, 930), (1330, 1040), (1450, 1120), (1360, 1190), (1080, 1160), (930, 1060), (1010, 930), (860, 860)]
cl = dens(cr(CIRC, 20, True), 8)
poly(rough(CIRC, 0) and scale(cl, 1.15, (1250, 900)), (120, 170, 90))
for q in cl[::9]: disc(q[0] * 1.0, q[1], 18, (222, 208, 170))
line(cl, (40, 40, 44), W(26), closed=True); line(cl, (90, 90, 96), W(18), closed=True)
for i in range(0, len(cl) - 1, 3): line(cl[i:i + 2], (220, 40, 40) if (i // 3) % 2 else (250, 250, 250), W(3))
poly([(1100, 590), (1400, 590), (1400, 615), (1100, 615)], (200, 200, 206)); poly([(1120, 560), (1380, 560), (1380, 585), (1120, 585)], (60, 120, 190))
for k in range(4): poly([(1430 + k * 40, 600), (1462 + k * 40, 600), (1462 + k * 40, 625), (1430 + k * 40, 625)], (200, 60, 60))
line([(1150, 636), (1150, 664)], (255, 255, 255), W(5))
# airfield
RW = ((1250, 1560), (2200, 1720)); ux, uz = RW[1][0] - RW[0][0], RW[1][1] - RW[0][1]; Lr = math.hypot(ux, uz); ux, uz = ux / Lr, uz / Lr; nx_, nz_ = -uz, ux
def rect(a, b, w): return [(a[0] + nx_ * w, a[1] + nz_ * w), (b[0] + nx_ * w, b[1] + nz_ * w), (b[0] - nx_ * w, b[1] - nz_ * w), (a[0] - nx_ * w, a[1] - nz_ * w)]
poly(rect(RW[0], RW[1], 60), (150, 176, 110))
poly(rect(RW[0], RW[1], 24), (78, 78, 84))
for k in range(0, int(Lr), 60): line([(RW[0][0] + ux * k, RW[0][1] + uz * k), (RW[0][0] + ux * (k + 30), RW[0][1] + uz * (k + 30))], (250, 250, 250), W(3))
ta = (RW[0][0] + nx_ * 110, RW[0][1] + nz_ * 110); tb = (RW[1][0] + nx_ * 110, RW[1][1] + nz_ * 110); line([ta, tb], (100, 100, 104), W(12))
for k in range(5): f = 0.15 + 0.17 * k; line([(RW[0][0] + ux * Lr * f, RW[0][1] + uz * Lr * f), (ta[0] + ux * Lr * f, ta[1] + uz * Lr * f)], (100, 100, 104), W(10))
ap = [(ta[0] + ux * 300 + nx_ * 10, ta[1] + uz * 300 + nz_ * 10), (ta[0] + ux * 600 + nx_ * 10, ta[1] + uz * 600 + nz_ * 10), (ta[0] + ux * 600 + nx_ * 120, ta[1] + uz * 600 + nz_ * 120), (ta[0] + ux * 300 + nx_ * 120, ta[1] + uz * 300 + nz_ * 120)]
poly(ap, (150, 150, 152))
blds = [([(ap[3][0] + ux * (k * 70 + 10) - nx_ * 5, ap[3][1] + uz * (k * 70 + 10) - nz_ * 5), (ap[3][0] + ux * (k * 70 + 60) - nx_ * 5, ap[3][1] + uz * (k * 70 + 60) - nz_ * 5),
          (ap[3][0] + ux * (k * 70 + 60) + nx_ * 40, ap[3][1] + uz * (k * 70 + 60) + nz_ * 40), (ap[3][0] + ux * (k * 70 + 10) + nx_ * 40, ap[3][1] + uz * (k * 70 + 10) + nz_ * 40)], 12, (196, 200, 206)) for k in range(4)]
bldg_layers(blds)
# wind farm (east hills) and solar farm (desert)
for k in range(26):
    x, z = 2300 + (k % 7) * 160 + (k // 7) * 50, -1250 + (k // 7) * 170
    disc(x + 6, z + 6, 7, (0, 0, 0, 0)); disc(x, z, 6, (250, 250, 250), outline=(90, 90, 90))
    for a in (0, 2.09, 4.19): line([(x, z), (x + 26 * math.cos(a + k), z + 26 * math.sin(a + k))], (250, 250, 250), W(3))
for row in range(12):
    for c2 in range(3):
        x = 3900 + c2 * 150; z = 1900 + row * 30
        poly([(x, z), (x + 130, z + 6), (x + 130, z + 20), (x, z + 14)], (40, 60, 110), outline=(150, 170, 200), width=1)
# quarry (desert): terraced rings
for k in range(6): disc(4000, -150, 220 - k * 32, [(196, 170, 130), (180, 152, 112)][k % 2])
disc(4000, -150, 30, (120, 150, 150))
# lighthouse on the western point
disc(-3760, 3560, 22, (250, 250, 250), outline=(60, 60, 60)); disc(-3760, 3560, 10, (210, 40, 40))
# coral point: pier and beach umbrellas
poly([(1580, 4230), (1610, 4230), (1610, 4560), (1580, 4560)], (200, 180, 150)); poly([(1540, 4540), (1650, 4540), (1650, 4590), (1540, 4590)], (200, 180, 150))
for k in range(90):
    x = 1050 + rr.random() * 1200; z = 4230 + rr.random() * 90
    if on_land(x, z) and not on_land(x, z + 70): disc(x, z, 4, [(230, 60, 60), (250, 220, 60), (60, 140, 220), (250, 250, 250)][rr.integers(4)])
# pinecrest ski area: runs and lifts on the slopes north of town
for k in range(7):
    x0 = -150 + k * 120; pts = [(x0 + 60 * math.sin(j * 0.9 + k), -3500 - j * 110) for j in range(7)]
    line(cr(pts, 10), (250, 252, 255), W(26 if k % 2 else 18))
    line([(x0 + 40, -3480), (x0 + 30, -4140)], (40, 40, 50), W(3))
bldg_layers([([(x, -3480), (x + 40, -3480), (x + 40, -3455), (x, -3455)], 10, (110, 84, 70)) for x in (-60, 200, 460, 700)])
# crystal lake marina + dam bridge
for k in range(6): line([(-620 + k * 34, -1470), (-620 + k * 34, -1560)], (230, 226, 214), W(4))

# --- highways with interchanges
print('highways...')
Hs = [r for r in R if r['cls'] == 'H']; As = [r for r in R if r['cls'] in ('A', 'H')]
def seg_x(p1, p2, p3, p4):
    d1 = (p2[0] - p1[0], p2[1] - p1[1]); d2 = (p4[0] - p3[0], p4[1] - p3[1]); den = d1[0] * d2[1] - d1[1] * d2[0]
    if abs(den) < 1e-9: return None
    t = ((p3[0] - p1[0]) * d2[1] - (p3[1] - p1[1]) * d2[0]) / den; u = ((p3[0] - p1[0]) * d1[1] - (p3[1] - p1[1]) * d1[0]) / den
    if 0 <= t <= 1 and 0 <= u <= 1: return (p1[0] + d1[0] * t, p1[1] + d1[1] * t), d1, d2
    return None
X_ = []
for h in Hs:
    for r in As:
        if r is h: continue
        a, b = h['line'], r['line']
        for i in range(0, len(a) - 1):
            for j in range(0, len(b) - 1):
                if max(a[i][0], a[i + 1][0]) < min(b[j][0], b[j + 1][0]) or min(a[i][0], a[i + 1][0]) > max(b[j][0], b[j + 1][0]): continue
                if max(a[i][1], a[i + 1][1]) < min(b[j][1], b[j + 1][1]) or min(a[i][1], a[i + 1][1]) > max(b[j][1], b[j + 1][1]): continue
                x = seg_x(a[i], a[i + 1], b[j], b[j + 1])
                if x and all(math.hypot(x[0][0] - q[0][0], x[0][1] - q[0][1]) > 150 for q in X_): X_.append((x[0], x[1], x[2], r['cls']))
# where a road just ends on a highway (a T junction), add a trumpet loop too
for r in R:
    if r['cls'] not in ('A', 'B') or r['closed']: continue
    for e in (r['line'][0], r['line'][-1]):
        for h in Hs:
            if dseg(h['line'], [e])[0] < 40 and all(math.hypot(e[0] - q[0][0], e[1] - q[0][1]) > 150 for q in X_):
                k = int(np.argmin([math.hypot(q[0] - e[0], q[1] - e[1]) for q in h['line']])); a = h['line'][max(0, k - 1)]; b = h['line'][min(len(h['line']) - 1, k + 1)]
                X_.append((e, (b[0] - a[0], b[1] - a[1]), (1, 0), 'T'))
o, od = overlay()
for h in Hs: line([(q[0] + 16, q[1] + 16) for q in h['line']], (0, 0, 0, 80), W(44), dd=od, closed=h['closed'])
merge(o)
ramps = []
for (p, d1, d2, cls) in X_:
    L1 = math.hypot(*d1) or 1; L2 = math.hypot(*d2) or 1; u = (d1[0] / L1, d1[1] / L1); v = (d2[0] / L2, d2[1] / L2)
    rad = 56 if cls == 'H' else 40
    if cls == 'T':
        n_ = (-u[1], u[0]); ramps.append(('ring', (p[0] + n_[0] * 60, p[1] + n_[1] * 60), 40)); continue
    for su in (1, -1):
        for sv in (1, -1):
            bx, bz = su * u[0] + sv * v[0], su * u[1] + sv * v[1]; bl = math.hypot(bx, bz) or 1
            ramps.append(('ring', (p[0] + bx / bl * rad * 1.3, p[1] + bz / bl * rad * 1.3), rad))
for kind, c, rad in ramps:
    a, b = P(c[0] - rad, c[1] - rad), P(c[0] + rad, c[1] + rad); d.ellipse([a, b], outline=STY['A'][0], width=W(STY['A'][1]))
for kind, c, rad in ramps:
    a, b = P(c[0] - rad, c[1] - rad), P(c[0] + rad, c[1] + rad); d.ellipse([a, b], outline=STY['A'][2], width=W(STY['A'][3]))
for h in Hs:
    o_, ow, c_, cw = STY['H']; pts = h['line']
    wet = [not on_land(*q) for q in pts]
    i = 0
    while i < len(pts):
        if wet[i]:
            j = i
            while j < len(pts) and wet[j]: j += 1
            seg = pts[max(0, i - 2):min(len(pts), j + 2)]
            line([(q[0] + 30, q[1] + 30) for q in seg], (8, 28, 48), W(ow + 10)); line(seg, (168, 168, 174), W(ow + 18)); i = j
        i += 1
    line(pts, o_, W(ow), closed=h['closed']); line(pts, c_, W(cw), closed=h['closed']); line(pts, (150, 100, 30), W(2.5), closed=h['closed'])
# bay bridge towers and cables
bb = Hs[3]['line']
for f in (0.28, 0.62):
    (x, z), (dx, dz) = at(bb, plen(bb) * f)
    poly([(x - dz * 32 - dx * 10, z + dx * 32 - dz * 10), (x - dz * 32 + dx * 10, z + dx * 32 + dz * 10 * 0 + dz * 10), (x + dz * 32 + dx * 10, z - dx * 32 + dz * 10), (x + dz * 32 - dx * 10, z - dx * 32 - dz * 10)], (200, 60, 50))
(x0, z0), _ = at(bb, plen(bb) * 0.1); (x1, z1), _ = at(bb, plen(bb) * 0.8)
for sg in (1, -1): line([(x0, z0 + sg * 20), (x1, z1 + sg * 20)], (220, 220, 220), W(2))

# =====================================================================================================
# DOWNSAMPLE + LABELS + PANEL
# =====================================================================================================
print('labels...')
im = im.convert('RGB').resize((OUT, OUT), Image.LANCZOS)
PANEL = 520
big = Image.new('RGB', (OUT + PANEL, OUT), (18, 22, 28)); big.paste(im, (0, 0)); im = big; d = ImageDraw.Draw(im)
k2 = OUT / (2 * M)
def Q(x, z): return ((x + M) * k2, (z + M) * k2)
def F(path, s): return ImageFont.truetype(path, s)
def spaced(x, z, txt, font, fill=(255, 255, 255), sp=4, stroke=4, sfill=(20, 20, 24)):
    w = sum(d.textlength(ch, font=font) for ch in txt) + sp * (len(txt) - 1); px, py = Q(x, z); px -= w / 2
    for ch in txt:
        d.text((px, py), ch, font=font, fill=fill, stroke_width=stroke, stroke_fill=sfill); px += d.textlength(ch, font=font) + sp
for t in TOWNS:
    yoff = {'BAYPORT': -830, 'SUNDOWN STRIP': -830, 'CORAL POINT': -380, 'MILLBROOK': -420, 'PINECREST': -380}[t['n']]
    spaced(t['c'][0], t['c'][1] + yoff, t['n'], F(FB, 34 if t['n'] == 'BAYPORT' else 24), sp=5 if t['n'] == 'BAYPORT' else 3)
spaced(-560, 2150, 'PORT OF BAYPORT', F(FB, 16), sp=2, stroke=3)
spaced(1250, 480, 'MOTOR PARK', F(FB, 18), sp=2, stroke=3)
spaced(1720, 1480, 'AIRFIELD', F(FB, 14), sp=2, stroke=3)
for x, z, t_ in [(-2800, -1700, 'MILLBROOK VALLEY'), (3200, -300, 'RED MESA DESERT'), (-600, -3950, 'FROSTPEAK RANGE'), (1700, -1200, 'IRONWOOD HILLS'),
                 (-2500, 1350, 'VINEYARD COUNTRY'), (2700, 2800, 'COYOTE FLATS'), (-1600, -2700, 'PINE HOLLOW')]:
    spaced(x, z, t_, F(FS, 19), fill=(255, 250, 236), sp=5, stroke=3, sfill=(40, 40, 30))
for x, z, t_, s in [(-3700, 4420, 'WESTERN OCEAN', 30), (-1650, 2750, 'SILVERWATER BAY', 18), (-250, -1850, 'Crystal Lake', 16), (3600, -1650, 'Salt Flat', 14), (200, 4760, 'CORAL SEA', 26), (-760, -420, 'Silver River', 13)]:
    spaced(x, z, t_, F(FS, s), fill=(210, 236, 250), sp=4 if s > 20 else 2, stroke=3, sfill=(16, 48, 80))
for x, z, t_ in [(-1500, -4380, '▲ Glacier Peak'), (1950, -4250, '▲ Summit'), (2500, -3300, '▲ Eagle Crag'), (-3500, 3420, 'Lighthouse Point'), (-2620, 120, 'Golf Club'),
                 (4000, 80, 'Quarry'), (2600, -1500, 'Wind Farm'), (4060, 1840, 'Solar Farm'), (400, -4250, 'Ski Area'), (-430, 420, 'Stadium')]:
    spaced(x, z, t_, F(FR, 13), fill=(255, 255, 255), sp=1, stroke=3)
spaced(-1300, 3500, 'BAY BRIDGE', F(FB, 13), sp=2, stroke=3)
def shield(x, z, num, kind):
    px, py = Q(x, z); f = F(FB, 14); w = max(26, d.textlength(num, font=f) + 14)
    if kind == 'H':
        d.rounded_rectangle([px - w / 2, py - 13, px + w / 2, py + 13], 6, fill=(30, 90, 170), outline=(255, 255, 255), width=2)
        d.rectangle([px - w / 2 + 3, py - 11, px + w / 2 - 3, py - 6], fill=(200, 40, 40))
    else:
        d.ellipse([px - 14, py - 14, px + 14, py + 14], fill=(250, 250, 250), outline=(30, 30, 30), width=2)
    d.text((px - d.textlength(num, font=f) / 2, py - 7), num, font=f, fill=(255, 255, 255) if kind == 'H' else (20, 20, 20))
for r in R:
    if not r.get('num'): continue
    L = plen(r['line']); n = max(1, int(L / 2600))
    for k in range(n):
        (x, z), _ = at(r['line'], L * (k + 0.5) / n); shield(x, z, r['num'], r['cls'])
# compass + scale on the map
cx, cy = OUT - 90, 90
d.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=(255, 255, 255, 0), outline=(255, 255, 255), width=2)
d.polygon([(cx, cy - 40), (cx + 10, cy), (cx, cy - 6), (cx - 10, cy)], fill=(220, 50, 50)); d.polygon([(cx, cy + 40), (cx + 10, cy), (cx, cy + 6), (cx - 10, cy)], fill=(240, 240, 240))
d.text((cx - 6, cy - 72), 'N', font=F(FB, 18), fill=(255, 255, 255), stroke_width=3, stroke_fill=(20, 20, 20))
sx, sy = OUT - 660, OUT - 50; km = 1000 * k2
for i in range(3): d.rectangle([sx + i * km, sy, sx + (i + 1) * km, sy + 8], fill=(255, 255, 255) if i % 2 == 0 else (30, 30, 30), outline=(255, 255, 255))
for i, tx in enumerate(['0', '1', '2', '3 km']): d.text((sx + i * km - 4, sy - 24), tx, font=F(FB, 14), fill=(255, 255, 255), stroke_width=3, stroke_fill=(20, 20, 20))
# panel
lx = OUT + 34; y = 40
d.text((lx, y), 'NEW COUNTY', font=F(FB, 34), fill=(255, 255, 255)); y += 46
d.text((lx, y), 'Map plan v3  ·  10.2 km square, same size as now', font=F(FR, 15), fill=(170, 180, 190)); y += 44
def lrow(txt, draw):
    global y
    draw(lx, y + 10); d.text((lx + 74, y), txt, font=F(FR, 16), fill=(235, 235, 235)); y += 34
for cls, txt in [('H', 'Highway  ·  4-6 lanes, sweeping curves only'), ('A', 'Main road  ·  2-4 lanes'), ('C', 'Town boulevard  ·  4 lanes'), ('B', 'Country road  ·  2 lanes, flowing'), ('P', 'Mountain pass  ·  the only hairpins')]:
    o_, ow, c_, cw = STY[cls]; sc = OUT / VP * K * 1.0
    lrow(txt, lambda x, yy, o_=o_, ow=ow, c_=c_, cw=cw: (d.line([(x, yy), (x + 58, yy)], fill=o_, width=max(3, int(ow * sc * 1.6))), d.line([(x, yy), (x + 58, yy)], fill=c_, width=max(2, int(cw * sc * 1.6)))))
lrow('Interchange (cloverleaf / loop ramps)', lambda x, yy: (d.ellipse([x + 18, yy - 12, x + 42, yy + 12], outline=(58, 58, 58), width=5), d.ellipse([x + 18, yy - 12, x + 42, yy + 12], outline=(252, 250, 242), width=2)))
lrow('Highway shield / route number', lambda x, yy: (d.rounded_rectangle([x + 14, yy - 12, x + 44, yy + 12], 5, fill=(30, 90, 170), outline=(255, 255, 255), width=2)))
y += 10
d.text((lx, y), 'PLACES', font=F(FB, 18), fill=(255, 210, 110)); y += 30
for nm, tx in [('Bayport', 'the city: downtown towers, a river, stadium, marina'), ('Port of Bayport', 'docks, cranes, container yards'), ('Coral Point', 'beach town, resort hotels, pier'),
               ('Millbrook', 'farm town in the valley'), ('Pinecrest', 'mountain town and ski area'), ('Sundown Strip', 'desert casino strip'), ('Motor Park', 'race circuit and airfield')]:
    d.text((lx, y), nm, font=F(FB, 15), fill=(255, 255, 255)); d.text((lx, y + 19), tx, font=F(FR, 14), fill=(180, 188, 196)); y += 46
y += 8
d.text((lx, y), 'HOW IT DRIVES', font=F(FB, 18), fill=(255, 210, 110)); y += 30
for tx in ['No grid streets anywhere. Towns are rings,', 'curving avenues and irregular blocks.', '', 'Every road links up in loops: no dead ends.', 'Highways and main roads: curves sized for',
           'full speed. Hairpins only on the passes.', '', 'Roads are graded into the hills: no bumps,', 'nothing floating.', '',
           'Roads: highways 48 km, main roads 35 km,', 'country roads 37 km, passes 5 km,', 'plus the town streets.']:
    d.text((lx, y), tx, font=F(FR, 14), fill=(214, 220, 226)); y += 21
im.save('mapplan/county_v3.png')
lens = {}
for r in R: lens[r['cls']] = lens.get(r['cls'], 0) + plen(r['line'])
print({k: round(v / 1000, 1) for k, v in lens.items()}, 'town blocks', sum(len(t['blocks']) for t in TOWN_OUT))
json.dump(dict(coast=LAND, lake=LAKE, salt=SALTL, island=ISL, rivers=RIVERS, roads=[dict(cls=r['cls'], name=r['name'], pts=r['pts'], closed=r['closed']) for r in R], towns=TOWN_OUT),
          open('mapplan/county_v3.json', 'w'))
