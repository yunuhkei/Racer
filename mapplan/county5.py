# New county map plan, v4: roads routed over the land, towns grown along coast/river/streets (terrain, towns with blocks and buildings, landmarks, roads).
# World metres: x east, z south, -5120..5120 (the same 10.24 km square as now). North is up.
# Run: python3 mapplan/county.py  ->  mapplan/county_v5.png + mapplan/county_v5.json
import math, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
M = 5120.0
OUT = 2000            # final map size in px
S = 2                 # supersample for vector drawing
VP = OUT * S          # vector canvas px
RG = 2048             # terrain raster px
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
# =====================================================================================================
# ROADS: each road is a list of places it must pass; between them it is routed over the land
# (A* on the height map with a grade limit per road class), then smoothed to the curve size of its class.
# So roads follow valleys, hug the coast and the lake, run through the canyon, and climb passes in switchbacks.
# =====================================================================================================
print('carving valleys...')
def carve(pts, width, base, s, mode='floor'):
    im_ = Image.new('L', (RG, RG), 0); dd_ = ImageDraw.Draw(im_)
    pp = dens(cr(pts, 12), 20)
    dd_.line([((x + M) / (2 * M) * RG, (z + M) / (2 * M) * RG) for x, z in pp], fill=255, width=max(2, int(width * 0.35 / (2 * M) * RG)), joint='curve')
    p = blur(np.array(im_) / 255.0, width * 0.5 / (2 * M) * RG); p = np.clip(p / (p.max() + 1e-6), 0, 1) ** 0.7
    global H
    if mode == 'floor': H = H - p * s * np.clip(H - base, 0, None)
    elif mode == 'smooth': H = H * (1 - p * s) + p * s * HB
    else: H = H + p * base
H1N = [(-4250, -2600), (-3700, -3550), (-2300, -3500), (-900, -3150), (250, -3000), (1500, -3300), (2800, -3700), (4100, -3300), (4600, -1900)]
carve(H1N, 900, 150, 0.85)                                                     # Frost Valley: the northern highway and Pinecrest sit in it
carve([(250, -3000), (300, -3300), (260, -3600)], 500, 220, 0.6)
for p, w0, w1 in RIVERS: carve(p, 420 + 8 * w1, 15, 0.9)                      # river valleys
CANYON = [(2350, 900), (2600, 420), (2700, -60), (2980, -560), (3320, -900), (3600, -1250)]
carve(CANYON, 320, 40, 0.8)                                                      # the canyon floor
carve([(-500, 1700), (300, 1100), (1250, 450), (2350, 900)], 700, 40, 0.7)      # the cross-county valley
carve([(-200, 3800), (300, 2800), (600, 1700), (300, 1100)], 600, 40, 0.6)
_R_CORR = True
R = []
def road(cls, name, anchors, closed=False, num=None, straight=(), zig=None, tunnel=()):
    R.append(dict(cls=cls, name=name, anchors=anchors, closed=closed, num=num, straight=set(straight) | set(tunnel), zig=zig or {}, tunnel=set(tunnel)))
BRW, BRE = (-2420, 3650), (-820, 3560)
road('H', 'Coast Highway', [(-2700, 2150), (-3750, 1600), (-4100, 300), (-4150, -1200), (-4250, -2600), (-3700, -3550), (-2300, -3500), (-900, -3150), (250, -3000),
     (1500, -3300), (2800, -3700), (4100, -3300), (4600, -1900), (4550, 0), (4650, 1600), (4400, 3200), (3600, 4130), (2600, 4100), (1600, 3800), (700, 3900), (-200, 3800),
     BRE, BRW, (-2550, 2900)], closed=True, num='1', straight=(21,), tunnel=(4,))
road('H', 'Cross-County Freeway', [(-500, 1720), (300, 1100), (1250, 420), (2350, 900), (3250, 1080), (3900, 900), (4550, 0)], num='8')
road('H', 'Lake Freeway', [(-200, 3800), (300, 2800), (600, 1700), (300, 1100), (60, -300), (520, -1350), (620, -2300), (250, -3000)], num='5', tunnel=(6,))
road('A', 'Harbour Road', [(-2700, 2150), (-2200, 1950), (-1480, 1850), (-950, 2150), (-500, 1720)])
road('A', 'River Road', [(-1480, 1850), (-1050, 600), (-850, -300), (-650, -1300)])
road('A', 'Lakeshore Drive', [(-650, -1300), (60, -1280), (520, -1350), (600, -1800), (250, -2080), (-300, -2250), (-950, -2020), (-1300, -1800), (-1050, -1400)], closed=True)
road('A', 'Valley Road', [(-2700, 2150), (-2950, 1000), (-3000, -620), (-2500, -1700), (-1300, -1800)])
road('A', 'Millbrook Road', [(-3000, -620), (-2100, 250), (-1560, 980), (-1170, 820)])
road('A', 'Pine Hollow Run', [(-1300, -1800), (-1900, -2500), (-2300, -3500)])
road('A', 'Highland Road', [(520, -1350), (1200, -1900), (2000, -2050), (2700, -1700), (3600, -1250)])
road('A', 'Canyon Road', [(2350, 900), (2600, 420), (2700, -60), (2980, -560), (3320, -900), (3600, -1250), (4100, -1700), (4600, -1900)])
road('A', 'Strip Road', [(3250, 1080), (3650, 1300), (3650, 2150), (3300, 2900), (3600, 4130)])
road('A', 'Ironwood Road', [(60, -300), (900, -600), (1500, -1150), (2100, -800), (2700, -60)])
road('A', 'Airfield Road', [(600, 1700), (1250, 1350), (2000, 1500), (2350, 900)])
road('A', 'Old Coast Road', [(-2550, 2900), (-3100, 2450), (-3800, 2600), (-3650, 3500), (-3000, 3900), BRW])
road('A', 'Beach Boulevard', [(700, 3900), (1100, 4130), (1600, 4250), (2100, 4190), (2600, 4100)])
road('A', 'Desert Run', [(3300, 2900), (4000, 2450), (4650, 1600)])
road('B', 'Mill Creek Road', [(-3000, -620), (-3700, -1500), (-4150, -1200)])
road('B', 'Orchard Lane', [(-3000, -620), (-3650, 100), (-4100, 300)])
road('B', 'Vineyard Lane', [(-2950, 1000), (-2400, 1250), (-1850, 1440)])
road('B', 'Hill Road', [(300, 1100), (-300, 400), (-850, -300)])
road('B', 'Ridge Road', [(1250, 420), (1500, -400), (1500, -1150)])
road('B', 'Coral Back Road', [(1600, 3800), (1300, 2800), (600, 1700)])
road('B', 'Orange Grove Road', [(1300, 2800), (2200, 2700), (3300, 2900)])
road('B', 'Coyote Road', [(2600, 4100), (2900, 3400), (3300, 2900)])
road('B', 'Mesa Track', [(3900, 900), (3950, 200), (4550, 0)])
road('B', 'Salt Flat Road', [(3600, -1250), (3000, -2300), (2800, -3700)])
road('B', 'Gully Road', [(300, 2800), (-300, 2300), (-500, 1720)])
road('B', 'Bluff Road', [(700, 3900), (900, 3300), (1300, 2800)])
road('B', 'Dry Creek Road', [(1250, 420), (1900, -300), (2700, -60)])
road('B', 'Peninsula Road', [(-3100, 2450), (-2950, 3250), BRW])
road('B', 'Silver Hills Road', [(-2100, 250), (-1400, -450), (-850, -300)])
road('B', 'Mid Valley Road', [(-2500, -1700), (-1800, -900), (-1400, -450)])
road('B', 'Timber Road', [(-900, -3150), (-400, -2650), (300, -2250)])
road('P', 'Summit Pass', [(620, -2300), (1600, -2550), (2300, -2950), (2800, -3700)], zig={2: (5, 150)})
road('P', 'Glacier Road', [(-900, -3150), (-1350, -4200), (-2400, -4450), (-3700, -3550)], zig={0: (6, 170), 2: (5, 170)})
road('P', 'Frost Peak Road', [(1500, -3300), (1700, -4100), (2500, -4600), (3400, -4300), (4100, -3300)], zig={0: (5, 150), 3: (4, 160)})
road('P', 'Ski Road', [(300, -3300), (450, -4150)], zig={0: (5, 90)})
# dirt shortcuts: jumps, ruts, quick ways across
road('D', 'Salt Flat Cut', [(3300, -1650), (3650, -1600), (3950, -1500)])
road('D', 'Quarry Cut', [(3950, 200), (4000, -150), (4100, -600)])
road('D', 'Orchard Track', [(-3650, 100), (-3200, -150), (-2700, 120)])
road('D', 'Logging Trail', [(-1900, -2500), (-1500, -2700), (-1000, -2700), (-400, -2650)])
road('D', 'Dry Wash', [(2300, -2950), (2500, -2300), (2700, -1700)])
road('D', 'Fire Road', [(1500, -400), (1800, -900), (2100, -800)])
road('D', 'Golf Course Cut', [(-2950, 1000), (-2650, 650), (-2100, 250)])
road('D', 'Construction Site', [(300, 2800), (800, 2500), (1300, 2800)])
road('D', 'Dune Run', [(3300, 2900), (3000, 2200), (2700, 1600), (2350, 900)])
JUMPS = [(3650, -1600), (4000, -150), (-1500, -2700), (2500, -2300), (800, 2500), (3000, 2200), (-2650, 650)]
print('grading corridors...')
HB = blur(H, 300 / (2 * M) * RG)
for r_ in R:
    if r_['cls'] in ('H', 'A'):
        an_ = r_['anchors'] + ([r_['anchors'][0]] if r_['closed'] else [])
        carve(an_, 700 if r_['cls'] == 'H' else 460, 0, 0.8 if r_['cls'] == 'H' else 0.75, mode='smooth')
GRADE = {'H': 0.055, 'A': 0.095, 'B': 0.12, 'P': 0.14, 'D': 0.16}
SIG = {'H': 200, 'A': 110, 'B': 65, 'P': 16, 'D': 40}
GN = 256; GS = RG // GN; GC = 2 * M / GN
Hg = H.reshape(GN, GS, GN, GS).mean((1, 3)).tolist()
Wg = (Lm.reshape(GN, GS, GN, GS).mean((1, 3)) < 0.5).tolist()
NBL = [(a, b, math.hypot(a, b) * GC) for a, b in [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1), (2, 1), (1, 2), (-2, 1), (-1, 2), (2, -1), (1, -2), (-2, -1), (-1, -2)]]
import heapq
def gidx(p): return min(GN - 1, max(0, int((p[1] + M) / GC))), min(GN - 1, max(0, int((p[0] + M) / GC)))
def gpos(i, j): return (-M + (j + 0.5) * GC, -M + (i + 0.5) * GC)
USED = [[0] * GN for _ in range(GN)]
def zig(a, b, n, amp):
    L = math.hypot(b[0] - a[0], b[1] - a[1]); u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); nm = (-u[1], u[0]); out = [a]; dl = 0.13 / (n + 1)
    for i in range(1, n + 1):
        t0 = i / (n + 1); sg = 1 if i % 2 else -1
        for tt in (t0 - dl, t0 + dl): out.append((a[0] + u[0] * L * tt + nm[0] * amp * sg, a[1] + u[1] * L * tt + nm[1] * amp * sg))
    out.append(b); return dens(cr(out, 12), 10)
CORW = {'H': 520, 'A': 420, 'B': 380, 'P': 500, 'D': 250}
def astar(a, b, gmax, wpen, wid=500):
    si, sj = gidx(a); ti, tj = gidx(b); INF = float('inf')
    ax_, az_ = a; ux_, uz_ = b[0] - a[0], b[1] - a[1]; L2_ = ux_ * ux_ + uz_ * uz_ + 1e-9
    g = [INF] * (GN * GN); par = [-1] * (GN * GN); closed = [False] * (GN * GN)
    s = si * GN + sj; t = ti * GN + tj; g[s] = 0; hq = [(0.0, s)]
    while hq:
        f, u = heapq.heappop(hq)
        if closed[u]: continue
        if u == t: break
        closed[u] = True; ui, uj = divmod(u, GN); hu = Hg[ui][uj]
        for di, dj, L in NBL:
            vi, vj = ui + di, uj + dj
            if vi < 0 or vj < 0 or vi >= GN or vj >= GN: continue
            v = vi * GN + vj
            if closed[v]: continue
            gr = abs(Hg[vi][vj] - hu) / L
            c = L * (1 + 3 * (gr / gmax) ** 2) if gr <= gmax else L * (4 + 150 * (gr - gmax) / gmax)
            if Wg[vi][vj]: c += L * wpen
            if USED[vi][vj]: c *= 1.25          # keep roads apart unless they have to meet
            px_, pz_ = -M + (vj + 0.5) * GC, -M + (vi + 0.5) * GC; tt_ = min(1, max(0, ((px_ - ax_) * ux_ + (pz_ - az_) * uz_) / L2_))
            dc_ = math.hypot(px_ - ax_ - ux_ * tt_, pz_ - az_ - uz_ * tt_)
            if dc_ > wid: c *= 1 + 4 * ((dc_ - wid) / wid) ** 2      # stay in a corridor round the straight line
            ng = g[u] + c
            if ng < g[v]:
                g[v] = ng; par[v] = u; heapq.heappush(hq, (ng + math.hypot(vi - ti, vj - tj) * GC, v))
    path = []; u = t
    while u != -1 and u != s: path.append(gpos(*divmod(u, GN))); u = par[u]
    path.reverse()
    return [a] + path[1:-1] + [b] if len(path) > 2 else [a, b]
def smooth(pts, sigma, closed):
    p = np.array(dens(pts, 10)); n = len(p); k = int(3 * sigma / 10)
    w = np.exp(-0.5 * (np.arange(-k, k + 1) * 10 / sigma) ** 2); w /= w.sum()
    if closed: pad = np.vstack([p[-k:], p, p[:k]])
    else: pad = np.vstack([np.repeat(p[:1], k, 0), p, np.repeat(p[-1:], k, 0)])
    out = np.stack([np.convolve(pad[:, 0], w, 'valid'), np.convolve(pad[:, 1], w, 'valid')], 1)
    if not closed:     # ease back onto the exact end points
        m = min(n // 2, k)
        for i in range(m):
            f = (1 - i / m) ** 2; out[i] = out[i] * (1 - f) + p[i] * f; out[-1 - i] = out[-1 - i] * (1 - f) + p[-1 - i] * f
    return [tuple(q) for q in out]
print('routing roads...')
for cls in ('H', 'A', 'B', 'P', 'D'):
    for r in R:
        if r['cls'] != cls: continue
        an = r['anchors'] + ([r['anchors'][0]] if r['closed'] else []); pts = [an[0]]
        r['tun'] = []
        for k in range(len(an) - 1):
            if k in r['tunnel']: r['tun'].append((an[k], an[k + 1]))
            if k in r['straight']: leg = dens([an[k], an[k + 1]], 10)
            elif k in r['zig']: leg = zig(an[k], an[k + 1], *r['zig'][k])
            else:
                leg = astar(an[k], an[k + 1], GRADE[cls], 60, CORW[cls])
                if cls == 'P': leg = smooth(leg, 70, False)
            pts += leg[1:]
        if r['closed']: pts = pts[:-1]
        ln = smooth(pts, SIG[cls], r['closed'])
        # snap the ends onto a bigger road that was already laid
        if not r['closed']:
            for e in (0, -1):
                best = None
                for q in R:
                    if q is r or 'line' not in q: continue
                    dd = dseg(q['line'] + ([q['line'][0]] if q['closed'] else []), [ln[e]])[0]
                    if dd < 160 and (best is None or dd < best[0]):
                        arr = np.array(q['line']); i = int(np.argmin(np.hypot(arr[:, 0] - ln[e][0], arr[:, 1] - ln[e][1]))); best = (dd, tuple(arr[i]))
                if best:
                    m = min(25, len(ln) // 3); dx, dz = best[1][0] - ln[e][0], best[1][1] - ln[e][1]
                    for i in range(m):
                        f = (1 - i / m) ** 2; idx = i if e == 0 else -1 - i; ln[idx] = (ln[idx][0] + dx * f, ln[idx][1] + dz * f)
        r['line'] = dens(ln, 12) if not r['closed'] else ln[::1]
        r['pts'] = [(round(x, 1), round(z, 1)) for x, z in r['line'][::4]]
        for x, z in r['line']:
            i, j = gidx((x, z)); USED[i][j] = 1

# =====================================================================================================
# TOWNS: grown along spines (the coast, the river, main streets), not ovals
# =====================================================================================================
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
# towns are scenery: blocks of buildings along the roads that run through them (only those roads are drivable)
TOWNS = [
    dict(n='BAYPORT', core=(-1450, 1820), cr=1150, w=430, seed=1, bs=(50, 105), style='city', lab=(-1500, 700)),
    dict(n='CORAL POINT', core=(1650, 4150), cr=950, w=250, seed=3, bs=(48, 80), style='beach', lab=(1650, 3560)),
    dict(n='MILLBROOK', core=(-3000, -620), cr=650, w=210, seed=4, bs=(55, 95), style='farm', lab=(-3000, -1180)),
    dict(n='PINECREST', core=(250, -3100), cr=750, w=230, seed=5, bs=(44, 75), style='alpine', lab=(-250, -2760)),
    dict(n='SUNDOWN STRIP', core=(3600, 1500), cr=950, w=230, seed=6, bs=(85, 110), style='strip', lab=(3650, 400)),
]
_tn = np.array(Image.fromarray((np.random.default_rng(77).random((70, 70)) * 255).astype(np.uint8)).resize((LR, LR), Image.BICUBIC)).astype(np.float32) / 255
def _tblur(a, r):
    a = a.astype(np.float32); b = max(1, int(r))
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.pad(a, [(b + 1, b), (0, 0)] if ax == 0 else [(0, 0), (b + 1, b)], mode='edge'), axis=ax)
            a = (np.take(c, range(2 * b + 1, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * b - 1), axis=ax)) / (2 * b + 1)
    return a
for t in TOWNS:
    cx, cz = t['core']; t['c'] = t['core']; t['blv'] = []
    im_ = Image.new('L', (LR, LR), 0); dd_ = ImageDraw.Draw(im_)
    for r in R:
        if r['cls'] not in ('H', 'A', 'B'): continue
        ln = r['line'] + ([r['line'][0]] if r['closed'] else []); seg = []
        for q in ln + [None]:
            if q is not None and math.hypot(q[0] - cx, q[1] - cz) < t['cr']: seg.append(q); continue
            if len(seg) > 3:
                t['blv'].append(seg)
                for i in range(len(seg) - 1):
                    dd = math.hypot(seg[i][0] - cx, seg[i][1] - cz) / t['cr']; w = t['w'] * (1 - dd * dd) * (0.55 if r['cls'] == 'H' else 1)
                    if w < 20: continue
                    dd_.line([((x + M) / (2 * M) * LR, (z + M) / (2 * M) * LR) for x, z in seg[i:i + 2]], fill=255, width=int(2 * w / (2 * M) * LR))
                    x_, z_ = (seg[i][0] + M) / (2 * M) * LR, (seg[i][1] + M) / (2 * M) * LR; r_ = w / (2 * M) * LR; dd_.ellipse([x_ - r_, z_ - r_, x_ + r_, z_ + r_], fill=255)
            seg = []
    m_ = _tblur(np.array(im_) / 255.0, 6) + (_tn - 0.5) * 0.55
    t['mask'] = (m_ > 0.5) & LANDR
    t['band'] = (_tblur(t['mask'].astype(np.float32), 14) > 0.01) & ~t['mask']
    ii, jj = np.nonzero(t['mask']); t['bbox'] = (jj.min() / LR * 2 * M - M, jj.max() / LR * 2 * M - M, ii.min() / LR * 2 * M - M, ii.max() / LR * 2 * M - M)
    t['r'] = ((t['bbox'][1] - t['bbox'][0]) / 2, (t['bbox'][3] - t['bbox'][2]) / 2)
def tin(t, p, key='mask'):
    i = int((p[1] + M) / (2 * M) * LR); j = int((p[0] + M) / (2 * M) * LR)
    return 0 <= i < LR and 0 <= j < LR and bool(t[key][i, j])
def town_cells(t, extra_lines=()):
    rr = np.random.default_rng(100 + t['seed']); cx, cz = t['core']
    bs0, bs1 = t['bs']
    def bsize(p): return bs0 + (bs1 - bs0) * min(1, math.hypot(p[0] - cx, p[1] - cz) / t['cr'])
    seeds = []
    lines = list(t['blv']) + [rl for rl, _, _ in RIVL]
    for bl in lines:
        L = plen(bl); s = 0
        while s < L:
            (px, pz), (dx, dz) = at(bl, s); h = bsize((px, pz)) * 0.5
            if tin(t, (px, pz)) or tin(t, (px, pz), 'band'):
                for sg in (1, -1): seeds.append((px - dz * h * sg, pz + dx * h * sg))
            s += bsize((px, pz))
    keep = []
    for p in seeds:
        if all(math.hypot(p[0] - q[0], p[1] - q[1]) > bsize(p) * 0.45 for q in keep): keep.append(p)
    arr = np.array(keep) if keep else np.zeros((0, 2))
    x0, x1, z0, z1 = t['bbox']
    for _ in range(14000):
        p = (x0 + rr.random() * (x1 - x0), z0 + rr.random() * (z1 - z0))
        if not tin(t, p): continue
        r = bsize(p)
        if len(arr) and (np.hypot(arr[:, 0] - p[0], arr[:, 1] - p[1]) < r).any(): continue
        arr = np.vstack([arr, p])
    ghosts = np.zeros((0, 2))
    for _ in range(9000):
        p = (x0 - 300 + rr.random() * (x1 - x0 + 600), z0 - 300 + rr.random() * (z1 - z0 + 600))
        if not tin(t, p, 'band'): continue
        allp_ = np.vstack([arr, ghosts]) if len(ghosts) else arr
        if (np.hypot(allp_[:, 0] - p[0], allp_[:, 1] - p[1]) < bs1 * 0.8).any(): continue
        ghosts = np.vstack([ghosts, p])
    allp = np.vstack([arr, ghosts]); n = len(arr); cells = []
    for i in range(n):
        p = allp[i]; d_ = np.hypot(allp[:, 0] - p[0], allp[:, 1] - p[1]); nb = np.argsort(d_)[1:16]
        c = [(p[0] - 300, p[1] - 300), (p[0] + 300, p[1] - 300), (p[0] + 300, p[1] + 300), (p[0] - 300, p[1] + 300)]
        for j in nb:
            q = allp[j]; a, b = q[0] - p[0], q[1] - p[1]; m = ((q[0] + p[0]) / 2, (q[1] + p[1]) / 2)
            c = clip(c, a, b, a * m[0] + b * m[1])
            if len(c) < 3: break
        if len(c) < 3 or abs(area(c)) > (bs1 * 2.2) ** 2: continue
        cc = cent(c)
        if not tin(t, cc) or not all(on_land(*q) for q in c): continue
        if any(dseg(rl, [cc])[0] < 0.5 * w1 + 12 for rl, w0, w1 in RIVL): continue
        cells.append(dict(poly=c, c=cc, d=math.hypot(cc[0] - cx, cc[1] - cz) / t['cr']))
    return cells

townM = blur(np.array(Image.fromarray((sum(t['mask'].astype(np.uint8) for t in TOWNS) > 0).astype(np.uint8) * 255).resize((RG, RG))).astype(np.float32) / 255, 8)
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
STY = {'H': ((44, 36, 28), 66, (252, 186, 56), 50), 'A': ((40, 40, 44), 40, (255, 255, 255), 28),
       'B': ((50, 46, 40), 28, (246, 236, 208), 18), 'P': ((70, 50, 40), 28, (255, 196, 140), 18), 'C': ((120, 116, 110), 22, (255, 255, 255), 15)}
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
    xl = [r['line'] for r in R if r['cls'] in ('A', 'B') and any(tin(t, q) for q in r['line'][::5])]
    cells = town_cells(t, xl); rt = np.random.default_rng(200 + t['seed'])
    t['cells'] = cells
    for c in cells: poly(scale(c['poly'], 1.06), (170, 168, 162))     # alleys (scenery, not drivable)
    # rivers over the streets inside the town
    for pts, w0, w1 in RIVL:
        if True:
            n = len(pts)
            for i in range(n - 1):
                if not (tin(t, pts[i]) or tin(t, pts[i], 'band')): continue
                w = w0 + (w1 - w0) * i / (n - 1); line(pts[i:i + 2], (60, 140, 168), W(w + 12)); disc(*pts[i], (w + 12) / 2, (60, 140, 168))
    blds = []; trees = []
    style = t['style']
    # pick parks: a few cells, plus a central plaza
    parks = set()
    for i, c in enumerate(cells):
        if rt.random() < (0.07 if style != 'strip' else 0.03) and c['d'] > 0.25: parks.add(i)
    stadium = None
    if style == 'city':
        stadium = min(range(len(cells)), key=lambda i: math.hypot(cells[i]['c'][0] - (-760), cells[i]['c'][1] - 1250))
    for i, c in enumerate(cells):
        blk = inset(c['poly'], 3.2)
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
        elif style == 'strip' and dseg([q for r in R if r['name'] == 'Strip Road' for q in r['line']], [c['c']])[0] < 230:       # casinos on the strip
            poly(blk, (214, 206, 190))
            b = inset(blk, 9)
            if len(b) >= 3:
                blds.append((scale(b, 0.78), 60 + 80 * rt.random(), [(240, 232, 214), (226, 200, 160), (214, 214, 220), (200, 170, 140)][rt.integers(4)]))
                cc = cent(b); q = scale(b, 0.3, (cc[0] + (b[0][0] - cc[0]) * 0.5, cc[1] + (b[0][1] - cc[1]) * 0.5))
                poly(q, (88, 200, 220))
                for k in range(6): trees.append((b[k % len(b)][0] * 0.9 + cc[0] * 0.1, b[k % len(b)][1] * 0.9 + cc[1] * 0.1))
        elif style == 'beach' and not on_land(c['c'][0], c['c'][1] + 200):  # resort hotels by the beach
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
    TOWN_OUT.append(dict(name=t['n'], blocks=[c['poly'] for c in cells]))
# --- roads over the towns: dirt, country, passes, main
def dashed(pts, col, w, on=26, off=18):
    acc = 0; cur = [pts[0]]; drawing = True
    for a_, b_ in zip(pts, pts[1:]):
        acc += math.hypot(b_[0] - a_[0], b_[1] - a_[1]); cur.append(b_)
        if acc > (on if drawing else off):
            if drawing: line(cur, col, w)
            drawing = not drawing; acc = 0; cur = [b_]
    if drawing and len(cur) > 1: line(cur, col, w)
for r in R:
    if r['cls'] == 'D':
        line(r['line'], (80, 58, 38), W(24)); dashed(r['line'], (226, 178, 112), W(13), 34, 22)
for cls in ('B', 'P', 'A'):
    for r in R:
        if r['cls'] == cls: draw_road(r)
for x, z in JUMPS:
    poly([(x - 34, z + 26), (x, z - 34), (x + 34, z + 26)], (255, 120, 30), outline=(40, 20, 10), width=2)
    poly([(x - 14, z + 14), (x, z - 10), (x + 14, z + 14)], (255, 236, 200))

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
    x, z = 1300 + (k % 7) * 160 + (k // 7) * 50, -2350 + (k // 7) * 170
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
                if x and abs(x[1][0] * x[2][1] - x[1][1] * x[2][0]) > 0.35 * math.hypot(*x[1]) * math.hypot(*x[2]) and all(math.hypot(x[0][0] - q[0][0], x[0][1] - q[0][1]) > 450 for q in X_): X_.append((x[0], x[1], x[2], r['cls']))
# where a road just ends on a highway (a T junction), add a trumpet loop too
for r in R:
    if r['cls'] not in ('A', 'B') or r['closed']: continue
    for e in (r['line'][0], r['line'][-1]):
        for h in Hs:
            if dseg(h['line'], [e])[0] < 40 and all(math.hypot(e[0] - q[0][0], e[1] - q[0][1]) > 450 for q in X_):
                k = int(np.argmin([math.hypot(q[0] - e[0], q[1] - e[1]) for q in h['line']])); a = h['line'][max(0, k - 1)]; b = h['line'][min(len(h['line']) - 1, k + 1)]
                X_.append((e, (b[0] - a[0], b[1] - a[1]), (1, 0), 'T'))
o, od = overlay()
for h in Hs: line([(q[0] + 22, q[1] + 22) for q in h['line']], (0, 0, 0, 80), W(72), dd=od, closed=h['closed'])
merge(o)
ramps = []
for (p, d1, d2, cls) in X_:
    L1 = math.hypot(*d1) or 1; L2 = math.hypot(*d2) or 1; u = (d1[0] / L1, d1[1] / L1); v = (d2[0] / L2, d2[1] / L2)
    rad = 78 if cls == 'H' else 58
    if cls == 'T':
        n_ = (-u[1], u[0]); ramps.append(('ring', (p[0] + n_[0] * 85, p[1] + n_[1] * 85), 55)); continue
    for su in (1, -1):
        for sv in (1, -1):
            bx, bz = su * u[0] + sv * v[0], su * u[1] + sv * v[1]; bl = math.hypot(bx, bz) or 1
            ramps.append(('ring', (p[0] + bx / bl * rad * 1.3, p[1] + bz / bl * rad * 1.3), rad))
for kind, c, rad in ramps:
    a, b = P(c[0] - rad, c[1] - rad), P(c[0] + rad, c[1] + rad); d.ellipse([a, b], outline=STY['A'][0], width=W(24))
for kind, c, rad in ramps:
    a, b = P(c[0] - rad, c[1] - rad), P(c[0] + rad, c[1] + rad); d.ellipse([a, b], outline=STY['A'][2], width=W(15))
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
    line(pts, o_, W(ow), closed=h['closed']); line(pts, c_, W(cw), closed=h['closed']); line(pts, (170, 110, 30), W(4), closed=h['closed'])
# tunnels: the highway goes inside the hill; portals and a dashed line show it
for r in R:
    for a_, b_ in r.get('tun', []):
        L_ = math.hypot(b_[0] - a_[0], b_[1] - a_[1]); u_ = ((b_[0] - a_[0]) / L_, (b_[1] - a_[1]) / L_)
        p0 = (a_[0] + u_[0] * 260, a_[1] + u_[1] * 260); p1 = (b_[0] - u_[0] * 260, b_[1] - u_[1] * 260)
        tile = terrain.resize(im.size) if False else None
        line([p0, p1], (88, 84, 78), W(46)); dashed(dens([p0, p1], 10), (252, 186, 56), W(10), 40, 30)
        for q in (p0, p1): disc(q[0], q[1], 30, (40, 36, 34), outline=(220, 220, 220))
# bay bridge towers and cables
bb = dens([BRE, BRW], 12)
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
    spaced(t['lab'][0], t['lab'][1], t['n'], F(FB, 34 if t['n'] == 'BAYPORT' else 24), sp=5 if t['n'] == 'BAYPORT' else 3)
spaced(-560, 2150, 'PORT OF BAYPORT', F(FB, 16), sp=2, stroke=3)
spaced(1250, 480, 'MOTOR PARK', F(FB, 18), sp=2, stroke=3)
spaced(1720, 1480, 'AIRFIELD', F(FB, 14), sp=2, stroke=3)
for x, z, t_ in [(-2800, -1700, 'MILLBROOK VALLEY'), (3200, -300, 'RED MESA DESERT'), (-600, -3950, 'FROSTPEAK RANGE'), (1700, -1200, 'IRONWOOD HILLS'),
                 (-2500, 1350, 'VINEYARD COUNTRY'), (2700, 2800, 'COYOTE FLATS'), (-1600, -2700, 'PINE HOLLOW')]:
    spaced(x, z, t_, F(FS, 19), fill=(255, 250, 236), sp=5, stroke=3, sfill=(40, 40, 30))
for x, z, t_, s in [(-3700, 4420, 'WESTERN OCEAN', 30), (-1650, 2750, 'SILVERWATER BAY', 18), (-250, -1850, 'Crystal Lake', 16), (3600, -1650, 'Salt Flat', 14), (200, 4760, 'CORAL SEA', 26), (-760, -420, 'Silver River', 13)]:
    spaced(x, z, t_, F(FS, s), fill=(210, 236, 250), sp=4 if s > 20 else 2, stroke=3, sfill=(16, 48, 80))
for x, z, t_ in [(-1500, -4380, '▲ Glacier Peak'), (1950, -4250, '▲ Summit'), (2500, -3300, '▲ Eagle Crag'), (-3500, 3420, 'Lighthouse Point'), (-2620, 120, 'Golf Club'),
                 (4000, 80, 'Quarry'), (1700, -2480, 'Wind Farm'), (4060, 1840, 'Solar Farm'), (400, -4250, 'Ski Area'), (-760, 1130, 'Stadium')]:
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
d.text((lx, y), 'Map plan v5  ·  10.2 km square, same size as now', font=F(FR, 15), fill=(170, 180, 190)); y += 44
def lrow(txt, draw):
    global y
    draw(lx, y + 10); d.text((lx + 74, y), txt, font=F(FR, 16), fill=(235, 235, 235)); y += 34
for cls, txt in [('H', 'Highway  ·  4-6 lanes, sweeping curves only'), ('A', 'Main road  ·  2-4 lanes'), ('B', 'Country road  ·  2 lanes, flowing'), ('P', 'Mountain pass  ·  the only hairpins')]:
    o_, ow, c_, cw = STY[cls]; sc = OUT / VP * K * 1.0
    lrow(txt, lambda x, yy, o_=o_, ow=ow, c_=c_, cw=cw: (d.line([(x, yy), (x + 58, yy)], fill=o_, width=max(3, int(ow * sc * 1.6))), d.line([(x, yy), (x + 58, yy)], fill=c_, width=max(2, int(cw * sc * 1.6)))))
lrow('Dirt shortcut', lambda x, yy: (d.line([(x, yy), (x + 58, yy)], fill=(92, 70, 48), width=6), [d.line([(x + k, yy), (x + k + 8, yy)], fill=(214, 170, 110), width=3) for k in range(0, 58, 14)]))
lrow('Jump', lambda x, yy: d.polygon([(x + 18, yy + 10), (x + 30, yy - 12), (x + 42, yy + 10)], fill=(255, 120, 30), outline=(40, 20, 10)))
lrow('Tunnel', lambda x, yy: ([d.line([(x + k, yy), (x + k + 9, yy)], fill=(252, 186, 56), width=4) for k in range(0, 58, 16)], d.ellipse([x - 6, yy - 6, x + 6, yy + 6], fill=(40, 36, 34), outline=(220, 220, 220))))
lrow('Town: scenery, drive through on its main roads', lambda x, yy: (d.rectangle([x, yy - 9, x + 58, yy + 9], fill=(150, 148, 144)), [d.rectangle([x + 3 + k, yy - 6, x + 12 + k, yy + 6], fill=(190, 180, 170)) for k in range(0, 50, 14)]))
lrow('Interchange (cloverleaf / loop ramps)', lambda x, yy: (d.ellipse([x + 18, yy - 12, x + 42, yy + 12], outline=(58, 58, 58), width=5), d.ellipse([x + 18, yy - 12, x + 42, yy + 12], outline=(252, 250, 242), width=2)))
lrow('Highway shield / route number', lambda x, yy: (d.rounded_rectangle([x + 14, yy - 12, x + 44, yy + 12], 5, fill=(30, 90, 170), outline=(255, 255, 255), width=2)))
y += 10
d.text((lx, y), 'PLACES', font=F(FB, 18), fill=(255, 210, 110)); y += 30
for nm, tx in [('Bayport', 'harbour city skyline, river, stadium, marina'), ('Port of Bayport', 'docks, cranes, container yards'), ('Coral Point', 'beach town, resort hotels, pier'),
               ('Millbrook', 'farm town in the valley'), ('Pinecrest', 'mountain town and ski area'), ('Sundown Strip', 'desert casino strip'), ('Motor Park', 'race circuit and airfield')]:
    d.text((lx, y), nm, font=F(FB, 15), fill=(255, 255, 255)); d.text((lx, y + 19), tx, font=F(FR, 14), fill=(180, 188, 196)); y += 46
y += 8
d.text((lx, y), 'HOW IT DRIVES', font=F(FB, 18), fill=(255, 210, 110)); y += 30
lens = {}
for r in R: lens[r['cls']] = lens.get(r['cls'], 0) + plen(r['line'])
for tx in ['Roads follow the land: river valleys, the coast,', 'the lake shore, the desert canyon. Passes', 'climb the mountains in hairpins.', '',
           'Towns are scenery you blast through on the', 'main roads. No town streets to get lost in.', '', 'Every road links up in loops: no dead ends.', '',
           'Roads: highways %d km, main roads %d km,' % (lens['H'] / 1000, lens['A'] / 1000), 'country roads %d km, passes %d km,' % (lens['B'] / 1000, lens['P'] / 1000), 'plus the town streets.']:
    d.text((lx, y), tx, font=F(FR, 14), fill=(214, 220, 226)); y += 21
im.save('mapplan/county_v5.png')
lens = {}
for r in R: lens[r['cls']] = lens.get(r['cls'], 0) + plen(r['line'])
print('roads', len(R))
print({k: round(v / 1000, 1) for k, v in lens.items()}, 'town blocks', sum(len(t['blocks']) for t in TOWN_OUT))
json.dump(dict(coast=LAND, lake=LAKE, salt=SALTL, island=ISL, rivers=RIVERS, roads=[dict(cls=r['cls'], name=r['name'], pts=r['pts'], closed=r['closed']) for r in R], towns=TOWN_OUT),
          open('mapplan/county_v5.json', 'w'))

# =====================================================================================================
# EXPORT for the game (assets/map2): heights, coast distance, ground types, roads, the map picture
# =====================================================================================================
import os, base64
os.makedirs('assets/map2', exist_ok=True)
GS2 = 256; st = RG // GS2
HS = 0.5                                                      # plan metres -> game metres
Hg2 = H.reshape(GS2, st, GS2, st).mean((1, 3)) * HS
# (rivers and Crystal Lake get their own water level in the game: the grid keeps the valley floors as they are)
LmL = rast([LAND, ISL])                                       # land with the lake counted as land (the sea alone is the sea)
Lg2 = LmL.reshape(GS2, st, GS2, st).mean((1, 3))
Hg2 = np.where(Lg2 < 0.5, np.minimum(Hg2, -12), Hg2)
hq = np.clip((Hg2 + 60) / 720 * 65535, 0, 65535).astype('>u2')
# signed distance to the shore (inland +), 10 m units, from the full-res land mask
lmg = Lg2 > 0.5; G2 = GS2; INF_ = 1e9
def chamfer(mask):
    d = np.where(mask, 0, INF_).astype(np.float64).tolist(); c1, c2 = 1.0, 1.4142
    for i in range(G2):
        for j in range(G2):
            v = d[i][j]
            if i: v = min(v, d[i - 1][j] + c1, d[i - 1][j - 1] + c2 if j else INF_, d[i - 1][j + 1] + c2 if j < G2 - 1 else INF_)
            if j: v = min(v, d[i][j - 1] + c1)
            d[i][j] = v
    for i in range(G2 - 1, -1, -1):
        for j in range(G2 - 1, -1, -1):
            v = d[i][j]
            if i < G2 - 1: v = min(v, d[i + 1][j] + c1, d[i + 1][j + 1] + c2 if j < G2 - 1 else INF_, d[i + 1][j - 1] + c2 if j else INF_)
            if j < G2 - 1: v = min(v, d[i][j + 1] + c1)
            d[i][j] = v
    return np.array(d)
cell_ = 2 * M / G2
sd_ = np.where(lmg, chamfer(~lmg), -chamfer(lmg)) * cell_ - np.where(lmg, cell_ / 2, -cell_ / 2)
sdg = np.clip(sd_ / 10, -127, 127).astype(np.int8)
# ground types
cls_ = np.ones(H.shape, np.uint8)                              # 1 grass
cls_[forest] = 2
cls_[(farmM > 0.5)] = 3
cls_[(desert > 0.5)] = 4
cls_[(rockM > 0.5) | (steep > 0.5)] = 5
cls_[(snowM > 0.5)] = 6
cls_[beach & ~west_rock] = 7
cls_[beach & west_rock] = 5
cls_[saltM > 0.5] = 8
cls_[townM > 0.5] = 9
cls_[LmL < 0.5] = 0
cls_[lakeM > 0.5] = 10
clg = cls_[st // 2::st, st // 2::st]
blob = hq.tobytes() + sdg.tobytes() + clg.astype(np.uint8).tobytes()
roads_ = []
for r in R:
    ln = r['line']; step_ = 3
    pts_ = [(round(x, 1), round(z, 1)) for x, z in ln[::step_]]
    if not r['closed'] and pts_[-1] != (round(ln[-1][0], 1), round(ln[-1][1], 1)): pts_.append((round(ln[-1][0], 1), round(ln[-1][1], 1)))
    roads_.append(dict(c=r['cls'], n=r['name'], p=pts_, cl=1 if r['closed'] else 0, num=r.get('num'), tun=[[list(a_), list(b_)] for a_, b_ in r.get('tun', [])]))
towns_ = [dict(n=t['n'], c=list(t['core']), r=t['cr'], st=t['style']) for t in TOWNS]
json.dump(dict(gs=GS2, hs=HS, roads=roads_, jumps=JUMPS, towns=towns_, rivers=[dict(p=[[round(x, 1), round(z, 1)] for x, z in pl[::2]], w0=w0, w1=w1, dry=1 if k_ == 3 else 0) for k_, (pl, w0, w1) in enumerate(RIVL)], lake=[[round(x, 1), round(z, 1)] for x, z in LAKE]), open('assets/map2/map2.json', 'w'), separators=(',', ':'))
open('assets/map2/grid.bin', 'wb').write(blob)
im.crop((0, 0, OUT, OUT)).resize((1400, 1400), Image.LANCZOS).save('assets/map2/map.jpg', quality=80, optimize=True)
print('exported', len(blob), 'bytes grid,', len(roads_), 'roads, map.jpg', os.path.getsize('assets/map2/map.jpg'))
