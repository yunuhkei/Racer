# Car builder for Blender 4.2 (run: blender -b --factory-startup -P carkit.py -- <design> <out_dir> [views])
# Original cars built from a design table: a lofted body (sections along the car), wheel arches cut out,
# windows / lamps / trim as thin decals projected onto the body, and lathe-built wheels.
# Axes: x forward (front bumper at x = L), y left, z up, ground at z = 0. Units: metres.
import bpy, bmesh, math, sys, os, json, importlib.util
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))

# ------------------------------------------------------------------ curves
def pchip(keys):
    """Monotone cubic through [(x, v), ...]; returns f(x). Flat outside the ends."""
    keys = sorted(keys)
    xs = [k[0] for k in keys]; vs = [k[1] for k in keys]; n = len(xs)
    if n == 1:
        return lambda x: vs[0]
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [(vs[i + 1] - vs[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n
    m[0] = d[0]; m[-1] = d[-1]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1 = 2 * h[i] + h[i - 1]; w2 = h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    def f(x):
        if x <= xs[0]: return vs[0]
        if x >= xs[-1]: return vs[-1]
        i = 0
        while xs[i + 1] < x: i += 1
        t = (x - xs[i]) / h[i]; t2 = t * t; t3 = t2 * t
        return ((2 * t3 - 3 * t2 + 1) * vs[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
                + (-2 * t3 + 3 * t2) * vs[i + 1] + (t3 - t2) * h[i] * m[i + 1])
    return f

def bump(x, c, w):
    u = (x - c) / w
    return math.exp(-u * u * 2.2) if abs(u) < 2.5 else 0.0

def spow(v, e):
    return math.copysign(abs(v) ** e, v)

# ------------------------------------------------------------------ body loft
NB, NL, NS_, NG, NC, NR = 4, 9, 9, 6, 8, 7   # points per part of the half section

def _bez(p0, p1, p2, p3, t):
    u = 1 - t
    return (u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
            u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1])

def section(P):
    """Half section, bottom centre -> top centre, as (y, z).
    floor (0..wb0 at zb) -> lower side up to the widest point (ws at zs, squareness q) -> shoulder up to the belt
    (wbl at zbl; p = how soft the belt edge is) -> greenhouse / bonnet side in to the top corner -> top corner
    (radius rr) -> crown to the centre line (zt + crown)."""
    zb, zs, zt = P['zb'], P['zs'], P['zt']
    wb0, ws, wt0 = P['wb0'], P['ws'], P['wt0']
    q, crown, rr = P['q'], P['crown'], max(P['rr'], 0.005)
    zbl = max(P['zbl'], zs + 0.02); wbl = min(P['wbl'], ws)
    soft = P['p']
    zc = max(zt - rr, zbl + 0.003)             # top corner starts here
    wc = wt0 + rr
    pts = []
    for i in range(NB):
        pts.append((wb0 * i / NB, zb))
    for i in range(NL):
        a = (i / NL) * math.pi / 2
        pts.append((wb0 + (ws - wb0) * spow(math.sin(a), 2 / q), zs - (zs - zb) * spow(math.cos(a), 2 / q)))
    g = Vector((wc - wbl, zc - zbl)); gl = max(g.length, 1e-4); g = g / gl
    h = zbl - zs
    p0 = (ws, zs); p3 = (wbl, zbl)
    p1 = (ws, zs + h * 0.55)
    p2 = (wbl - g.x * h * soft, zbl - g.y * h * soft)
    for i in range(NS_):
        pts.append(_bez(p0, p1, p2, p3, i / NS_))
    for i in range(NG):                         # greenhouse / bonnet flank: straight with a slight bow
        t = i / NG
        y = wbl + (wc - wbl) * t; z = zbl + (zc - zbl) * t
        bow = 0.012 * math.sin(math.pi * t) * min(1.0, gl / 0.2)
        pts.append((y + bow * g.y, z - bow * g.x))
    # top corner: from the end of the flank round to horizontal at (wt0, zt)
    c0 = (wc, zc); c3 = (wt0, zt)
    c1 = (wc + g.x * rr * 0.55, zc + g.y * rr * 0.55)
    c2 = (wt0 + rr * 0.55, zt)
    for i in range(NC):
        pts.append(_bez(c0, c1, c2, c3, i / NC))
    for i in range(NR + 1):
        y = wt0 * (1 - i / NR)
        pts.append((y, zt + crown * (1 - (y / max(wt0, 1e-4)) ** 2)))
    return pts

PARAMS = ('zb', 'zs', 'zt', 'wb0', 'ws', 'wt0', 'p', 'q', 'crown', 'zbl', 'wbl', 'rr')

def build_body(D):
    L = D['L']
    f = {k: pchip(D['sec'][k]) for k in PARAMS}
    xr, xf = D['axle'][0], D['axle'][1]
    fl = D.get('flare', {})
    # stations, dense near the ends
    NS = 140
    xs = []
    for i in range(NS + 1):
        u = i / NS
        xs.append(L * (0.5 - 0.5 * math.cos(math.pi * u)) * 0.6 + L * u * 0.4)
    rn, rt = D.get('round_front', 0.35), D.get('round_rear', 0.3)
    nprof = pchip(D['nose_profile']) if 'nose_profile' in D else None
    tprof = pchip(D['tail_profile']) if 'tail_profile' in D else None
    pn, pt = D.get('round_front_p', 3.0), D.get('round_rear_p', 3.0)
    rings = []
    for x in xs:
        P = {k: f[k](x) for k in PARAMS}
        # wheel flares: hips over each axle
        for ax, key in ((xf, 'f'), (xr, 'r')):
            if key in fl:
                a, wdt, dz = fl[key]
                b = bump(x, ax, wdt)
                P['ws'] += a * b; P['zs'] += dz * b; P['wb0'] += a * 0.5 * b
        half = section(P)
        # plan / profile rounding at the ends
        ky = 1.0
        if x > L - rn:
            u = (x - (L - rn)) / rn; ky = (max(0.0, 1 - u ** pn)) ** (1 / pn)
        if x < rt:
            u = (rt - x) / rt; ky = (max(0.0, 1 - u ** pt)) ** (1 / pt)
        half = [(y * ky, z) for (y, z) in half]
        full = half + [(-y, z) for (y, z) in reversed(half[1:-1])]
        # side-view shape of the nose / tail face: set each height back by the profile, eased in over the end zone
        if nprof and x > L - rn:
            u = (x - (L - rn)) / rn; e = u * u
            rings.append([(x - nprof(z) * e, y, z) for (y, z) in full])
        elif tprof and x < rt:
            u = (rt - x) / rt; e = u * u
            rings.append([(x + tprof(z) * e, y, z) for (y, z) in full])
        else:
            rings.append([(x, y, z) for (y, z) in full])
    me = bpy.data.meshes.new('body')
    bm = bmesh.new()
    vr = [[bm.verts.new(v) for v in r] for r in rings]
    n = len(rings[0])
    for i in range(len(vr) - 1):
        for j in range(n):
            a, b = vr[i][j], vr[i][(j + 1) % n]
            c, d = vr[i + 1][(j + 1) % n], vr[i + 1][j]
            try:
                bm.faces.new((a, b, c, d))
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    # drop degenerate faces left at the tips
    bad = [fc for fc in bm.faces if fc.calc_area() < 1e-9]
    bmesh.ops.delete(bm, geom=bad, context='FACES')
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('Body', me)
    bpy.context.collection.objects.link(ob)
    return ob

def apply_all(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    old = ob.data; ob.data = me
    bpy.data.meshes.remove(old)

def smooth(ob, ang=40):
    for p in ob.data.polygons: p.use_smooth = True
    m = ob.modifiers.new('sm', 'NODES') if False else None
    try:
        ob.data.set_sharp_from_angle(angle=math.radians(ang))
    except Exception:
        pass

# ------------------------------------------------------------------ materials
MATS = {}
def mat(name, col, metal=0.0, rough=0.5, coat=0.0, emit=None, estr=0.0, alpha=1.0, trans=0.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.03
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = estr
    if trans:
        b.inputs['Transmission Weight'].default_value = trans
    MATS[name] = m
    return m

def srgb(c):
    def l(v):
        v /= 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(l(v) for v in c)

def materials(D):
    return dict(
        paint=mat('paint', srgb(D['paint']), metal=D.get('metal', 0.3), rough=0.28, coat=1.0),
        black=mat('trim_black', srgb((18, 18, 20)), rough=0.55),
        gloss=mat('gloss_black', srgb((8, 8, 10)), rough=0.12, coat=0.6),
        glass=mat('glass', srgb((70, 80, 90)), metal=0.0, rough=0.02, coat=0.3, trans=0.92),
        inter=mat('interior', srgb(D.get('interior', (34, 32, 31))), rough=0.7),
        chrome=mat('chrome', (0.9, 0.9, 0.9), metal=1.0, rough=0.08),
        lamp=mat('lamp', srgb((235, 238, 245)), metal=0.3, rough=0.05, emit=(1, 0.97, 0.9), estr=4.0),
        lampring=mat('lamp_body', srgb((60, 62, 66)), metal=0.9, rough=0.2),
        tail=mat('tail', srgb((90, 4, 6)), rough=0.06, coat=1.0, emit=(1, 0.03, 0.02), estr=0.6),
        led=mat('led', srgb((255, 40, 30)), rough=0.1, emit=(1, 0.06, 0.03), estr=14.0),
        smoke=mat('smoke', srgb((14, 10, 10)), rough=0.05, coat=1.0),
        amber=mat('amber', srgb((230, 120, 10)), rough=0.1, emit=(1, 0.45, 0.02), estr=1.0),
        rubber=mat('rubber', srgb((22, 22, 24)), rough=0.85),
        rim=mat('rim', srgb(D.get('rim', (190, 192, 196))), metal=1.0, rough=D.get('rim_rough', 0.25)),
        disc=mat('disc', srgb((120, 120, 122)), metal=1.0, rough=0.45),
        caliper=mat('caliper', srgb(D.get('caliper', (200, 20, 20))), rough=0.35, coat=0.5),
        well=mat('well', srgb((10, 10, 11)), rough=0.9),
        plate=mat('plate', srgb((235, 235, 228)), rough=0.4),
        carbon=mat('carbon', srgb((24, 25, 28)), metal=0.2, rough=0.25, coat=1.0),
    )

def set_mat(ob, m):
    ob.data.materials.clear(); ob.data.materials.append(m)

# ------------------------------------------------------------------ arch cuts
def cylinder(name, r, w, centre, seg=96, axis='y'):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=w)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if axis == 'y':
        ob.rotation_euler = (math.pi / 2, 0, 0)
    ob.location = centre
    return ob


def _ext(ob):
    vs = ob.data.vertices
    if not len(vs): return (99, 99, 99)
    return (max(abs(v.co.y) for v in vs), max(v.co.x for v in vs) - min(v.co.x for v in vs), max(v.co.z for v in vs))

def safe_bool(body, cutter, mat_transfer=True):
    """Boolean difference that checks itself: if the result grew (the solver took the body for inside-out), undo and
    retry with the hole-tolerant exact solver, then the fast solver; give up on the cut if all fail."""
    e0 = _ext(body); keep = body.data.copy()
    for mode in ('exact', 'tol', 'fast'):
        m = body.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = cutter
        m.solver = 'FAST' if mode == 'fast' else 'EXACT'
        if mode == 'tol': m.use_hole_tolerant = True
        if mat_transfer:
            try: m.material_mode = 'TRANSFER'
            except Exception: pass
        apply_all(body)
        e1 = _ext(body) if len(body.data.vertices) > 100 else (99, 99, 99)
        if e1[0] <= e0[0] + 0.01 and e1[1] <= e0[1] + 0.01 and e1[2] <= e0[2] + 0.01 and len(body.data.vertices) > 100:
            bpy.data.meshes.remove(keep); return True
        old = body.data; body.data = keep.copy(); bpy.data.meshes.remove(old)
    bpy.data.meshes.remove(keep); print('CUT FAILED', cutter.name); return False

def cut_arches(body, D, M):
    W = D['wheels']
    for (ax, key) in ((D['axle'][1], 'f'), (D['axle'][0], 'r')):
        w = W[key]
        r = w['r'] + D.get('arch_gap', 0.035)
        tr = w['track'] / 2
        inner = tr - w['w'] / 2 - 0.06
        for s in (1, -1):
            yc = s * (inner + 0.8) / 1.0
            c = cylinder('cut', r, 1.6, (ax, s * (inner + 0.8), w['r'] + D.get('ride', 0.0)))
            set_mat(c, M['well'])
            safe_bool(body, c)
            bpy.data.objects.remove(c)
    bm = bmesh.new(); bm.from_mesh(body.data)
    for e in bm.edges:
        lf = e.link_faces
        if len(lf) == 2 and lf[0].material_index != lf[1].material_index:
            e.smooth = False
    bm.to_mesh(body.data); bm.free()

# ------------------------------------------------------------------ decals
def poly_mesh(name, outline, plane, depth_side, subdiv=5):
    """outline: [(a, b)] in the plane; plane 'xz' (side, placed at y = depth_side),
    'xy' (top, z = depth_side), 'yz' (front/back, x = depth_side)."""
    bm = bmesh.new()
    vs = []
    for (a, b) in outline:
        if plane == 'xz': co = (a, depth_side, b)
        elif plane == 'xy': co = (a, b, depth_side)
        else: co = (depth_side, a, b)
        vs.append(bm.verts.new(co))
    fc = bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=[fc], quad_method='BEAUTY', ngon_method='BEAUTY')
    for _ in range(subdiv):
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if not e.is_boundary] + [e for e in bm.edges if e.is_boundary and e.calc_length() > 0.012], cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob

def project(ob, body, axis, positive, offset=0.003):
    m = ob.modifiers.new('wrap', 'SHRINKWRAP')
    m.wrap_method = 'PROJECT'; m.target = body; m.offset = offset
    m.use_project_x = axis == 'x'; m.use_project_y = axis == 'y'; m.use_project_z = axis == 'z'
    m.use_negative_direction = not positive; m.use_positive_direction = positive
    m.cull_face = 'OFF'
    i = 'xyz'.index(axis)
    start = [v.co[i] for v in ob.data.vertices][0]
    apply_all(ob)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    miss = [v for v in bm.verts if abs(v.co[i] - start) < 1e-3]
    if miss:
        bmesh.ops.delete(bm, geom=miss, context='VERTS')
    bm.to_mesh(ob.data); bm.free()
    for p in ob.data.polygons: p.use_smooth = True

def decal(name, outline, plane, body, material, mirror=False, offset=0.003, sub=5):
    """Side decals (plane xz) are projected onto the +y side, then mirrored to -y."""
    obs = []
    if plane == 'xz':
        o = poly_mesh(name, outline, 'xz', 3.0, sub); project(o, body, 'y', False, offset)
        obs.append(o)
        o2 = poly_mesh(name + '_R', [(a, b) for (a, b) in outline], 'xz', -3.0, sub)
        project(o2, body, 'y', True, offset); obs.append(o2)
    elif plane == 'xy':
        o = poly_mesh(name, outline, 'xy', 5.0, sub); project(o, body, 'z', False, offset); obs.append(o)
        if mirror:
            o2 = poly_mesh(name + '_R', [(a, -b) for (a, b) in reversed(outline)], 'xy', 5.0, sub)
            project(o2, body, 'z', False, offset); obs.append(o2)
    elif plane in ('front', 'rear'):
        xx = 9.0 if plane == 'front' else -9.0
        o = poly_mesh(name, outline, 'yz', xx, sub); project(o, body, 'x', plane == 'rear', offset); obs.append(o)
        if mirror:
            o2 = poly_mesh(name + '_R', [(-a, b) for (a, b) in reversed(outline)], 'yz', xx, sub)
            project(o2, body, 'x', plane == 'rear', offset); obs.append(o2)
    for o in obs:
        set_mat(o, material)
    return obs

def recess(body, outline, plane, depth, material, mirror=True):
    """Cut a real pocket into the body (side 'xz', 'front' or 'rear' plane); pocket walls get `material`."""
    import mathutils
    cx = sum(a for a, b in outline) / len(outline); cz = sum(b for a, b in outline) / len(outline)
    jobs = []
    if plane == 'xz':
        for s in ((1, -1) if mirror else (1,)):
            hit = body.ray_cast(Vector((cx, s * 5, cz)), Vector((0, -s, 0)))
            if not hit[0]: continue
            ys = hit[1].y
            jobs.append([((a, ys - s * depth, b), (a, s * 4.0, b)) for (a, b) in outline])
    else:
        sx = 1 if plane == 'front' else -1
        sides = ((1, -1) if mirror else (1,))
        for s in sides:
            ol = [(s * a, b) for (a, b) in outline]
            ccx = sum(a for a, b in ol) / len(ol)
            hit = body.ray_cast(Vector((sx * 20, ccx, cz)), Vector((-sx, 0, 0)))
            if not hit[0]: continue
            xs = hit[1].x
            jobs.append([((xs - sx * depth, a, b), (sx * 20, a, b)) for (a, b) in ol])
    for ring in jobs:
        bm = bmesh.new()
        inn = [bm.verts.new(p0) for (p0, p1) in ring]; out = [bm.verts.new(p1) for (p0, p1) in ring]
        n = len(ring)
        bm.faces.new(inn); bm.faces.new(list(reversed(out)))
        for i in range(n):
            bm.faces.new((inn[i], inn[(i + 1) % n], out[(i + 1) % n], out[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new('pocket'); bm.to_mesh(me); bm.free()
        c = bpy.data.objects.new('pocket', me); bpy.context.collection.objects.link(c)
        set_mat(c, material)
        safe_bool(body, c)
        bpy.data.objects.remove(c)
    bm = bmesh.new(); bm.from_mesh(body.data)
    for e in bm.edges:
        lf = e.link_faces
        if len(lf) == 2 and lf[0].material_index != lf[1].material_index:
            e.smooth = False
    bm.to_mesh(body.data); bm.free()

def rounded(pts, r=0.03, seg=6):
    """Round the corners of a polygon. r may be a number or a list per corner."""
    n = len(pts); out = []
    rs = r if isinstance(r, (list, tuple)) else [r] * n
    for i in range(n):
        p0 = Vector(pts[i - 1]); p1 = Vector(pts[i]); p2 = Vector(pts[(i + 1) % n])
        a = (p0 - p1); b = (p2 - p1)
        la, lb = a.length, b.length
        rr = min(rs[i], la * 0.45, lb * 0.45)
        if rr < 1e-4:
            out.append(tuple(p1)); continue
        a.normalize(); b.normalize()
        s = p1 + a * rr; e = p1 + b * rr
        for k in range(seg + 1):
            t = k / seg
            q = (1 - t) ** 2 * s + 2 * (1 - t) * t * p1 + t * t * e
            out.append((q.x, q.y))
    return out

def line_strip(pts, w):
    """Closed polyline -> thin outline polygon pair is awkward; return a thin open strip as polygon."""
    left, right = [], []
    for i, p in enumerate(pts):
        p = Vector(p)
        a = Vector(pts[max(i - 1, 0)]); b = Vector(pts[min(i + 1, len(pts) - 1)])
        t = (b - a); t.normalize(); nrm = Vector((-t.y, t.x))
        left.append(tuple(p + nrm * w / 2)); right.append(tuple(p - nrm * w / 2))
    return left + list(reversed(right))

# ------------------------------------------------------------------ wheels
def lathe(name, prof, seg=72):
    """prof: [(r, y)] around the y axis."""
    bm = bmesh.new()
    rings = []
    for k in range(seg):
        a = 2 * math.pi * k / seg
        rings.append([bm.verts.new((r * math.cos(a), y, r * math.sin(a))) for (r, y) in prof])
    for k in range(seg):
        A, B = rings[k], rings[(k + 1) % seg]
        for i in range(len(prof) - 1):
            try: bm.faces.new((A[i], A[i + 1], B[i + 1], B[i]))
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def join(obs, name):
    obs = [o for o in obs if o]
    ctx = bpy.context
    for o in ctx.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    ctx.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    obs[0].name = name
    return obs[0]

def spoke_mesh(name, design, R, w, n):
    """Spokes between hub and rim, built as tapered boxes; design: 'split', 'twist', 'mesh', 'dish', 'blade'."""
    bm = bmesh.new()
    hub = R * 0.26
    def box(a, r0, r1, w0, w1, y0, y1, twist=0.0):
        vs = []
        for (r, ww, yy, tw) in ((r0, w0, y0, 0), (r1, w1, y1, twist)):
            c, s = math.cos(a + tw), math.sin(a + tw)
            t = Vector((-s, 0, c)); rd = Vector((c, 0, s))
            for (dx, dy) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = rd * r + t * (dx * ww / 2) + Vector((0, yy + dy * 0.012, 0))
                vs.append(bm.verts.new(p))
        F = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        for fz in F: bm.faces.new([vs[i] for i in fz])
    yo = -w * 0.32   # outer face sits near the outside of the rim
    for k in range(n):
        a = 2 * math.pi * k / n
        if design == 'split':
            for d in (-0.075, 0.075):
                box(a + d, hub, R * 0.96, R * 0.09, R * 0.05, yo + 0.01, yo - 0.02)
        elif design == 'twist':
            box(a, hub, R * 0.96, R * 0.16, R * 0.06, yo + 0.01, yo - 0.03, twist=0.35)
        elif design == 'blade':
            box(a, hub, R * 0.96, R * 0.22, R * 0.10, yo + 0.015, yo - 0.02, twist=0.12)
        elif design == 'mesh':
            box(a, hub, R * 0.96, R * 0.07, R * 0.04, yo, yo - 0.01, twist=0.45)
            box(a, hub, R * 0.96, R * 0.07, R * 0.04, yo, yo - 0.01, twist=-0.45)
        else:  # five-hole dish / drag wheel: wide spokes
            box(a, hub, R * 0.96, R * 0.34, R * 0.30, yo + 0.01, yo - 0.005)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    bv = ob.modifiers.new('bv', 'BEVEL'); bv.width = 0.004; bv.segments = 2
    apply_all(ob)
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def build_wheel(D, M, key, side):
    w = D['wheels'][key]
    r, wd, rr = w['r'], w['w'], w['rim_r']
    sw = (r - rr)                                     # sidewall height
    tyre = lathe('tyre', [
        (rr * 0.99, -wd * 0.44), (rr + sw * 0.15, -wd * 0.5), (rr + sw * 0.6, -wd * 0.52),
        (r - sw * 0.12, -wd * 0.49), (r, -wd * 0.40), (r, wd * 0.40), (r - sw * 0.12, wd * 0.49),
        (rr + sw * 0.6, wd * 0.52), (rr + sw * 0.15, wd * 0.5), (rr * 0.99, wd * 0.44)], seg=96)
    set_mat(tyre, M['rubber'])
    lip = 0.018
    barrel = lathe('barrel', [
        (rr + lip, -wd * 0.46), (rr + lip * 0.4, -wd * 0.5), (rr - 0.004, -wd * 0.47),
        (rr - 0.012, -wd * 0.40), (rr * 0.93, -wd * 0.30), (rr * 0.93, wd * 0.40),
        (rr - 0.004, wd * 0.46), (rr + lip, wd * 0.47)], seg=96)
    set_mat(barrel, M['rim'])
    spokes = spoke_mesh('spokes', w.get('design', 'split'), rr * 0.95, wd, w.get('n', 5))
    set_mat(spokes, M['rim'])
    hub = lathe('hub', [(0.0, -wd * 0.37), (rr * 0.12, -wd * 0.37), (rr * 0.17, -wd * 0.34),
                        (rr * 0.27, -wd * 0.33), (rr * 0.27, -wd * 0.25), (rr * 0.2, -wd * 0.1)], seg=48)
    set_mat(hub, M['rim'])
    cap = lathe('cap', [(0.0, -wd * 0.385), (rr * 0.08, -wd * 0.38), (rr * 0.1, -wd * 0.36)], seg=32)
    set_mat(cap, M['gloss'])
    disc = lathe('disc', [(rr * 0.35, -wd * 0.12), (rr * 0.86, -wd * 0.12), (rr * 0.86, wd * 0.02),
                          (rr * 0.35, wd * 0.02)], seg=72)
    set_mat(disc, M['disc'])
    # caliper: a curved block at the rear-top of the disc
    cal = lathe('caliper', [(rr * 0.62, -wd * 0.22), (rr * 0.9, -wd * 0.22), (rr * 0.9, wd * 0.08),
                            (rr * 0.62, wd * 0.08)], seg=64)
    bm = bmesh.new(); bm.from_mesh(cal.data)
    kill = [v for v in bm.verts if not (math.atan2(v.co.z, v.co.x) > math.radians(115) and math.atan2(v.co.z, v.co.x) < math.radians(165))]
    bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bm.to_mesh(cal.data); bm.free()
    set_mat(cal, M['caliper'])
    parts = [tyre, barrel, spokes, hub, cap, disc, cal]
    wh = join(parts, 'Wheel_%s_%s' % (key, 'L' if side > 0 else 'R'))
    # local wheel: outside is -y. Place: left wheel outside faces +y => rotate 180 about z
    ax = D['axle'][1] if key == 'f' else D['axle'][0]
    if side > 0:
        wh.rotation_euler = (0, 0, math.pi)
        if key == 'f': wh.rotation_euler = (0, 0, math.pi + math.radians(D.get('steer', 0)))
    elif key == 'f':
        wh.rotation_euler = (0, 0, math.radians(D.get('steer', 0)))
    wh.location = (ax, side * w['track'] / 2, r + D.get('ride', 0.0) * 0)
    return wh

# ------------------------------------------------------------------ small parts
def blob(name, centre, size, M, seg=24):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    ob.location = centre
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def boxmesh(name, verts):
    """8 verts in order: bottom 4 (ccw from above) then top 4."""
    bm = bmesh.new(); vs = [bm.verts.new(v) for v in verts]
    for fz in [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]:
        bm.faces.new([vs[i] for i in fz])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob

def bevel(ob, wdt=0.01, seg=3):
    m = ob.modifiers.new('bv', 'BEVEL'); m.width = wdt; m.segments = seg; m.limit_method = 'ANGLE'
    apply_all(ob)
    for p in ob.data.polygons: p.use_smooth = True
    try: ob.data.set_sharp_from_angle(angle=math.radians(50))
    except Exception: pass

# ------------------------------------------------------------------ scene
def studio(D, view):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = int(os.environ.get('SAMPLES', 48)); sc.cycles.use_denoising = True
    sc.render.resolution_x = int(os.environ.get('RX', 1600)); sc.render.resolution_y = int(os.environ.get('RY', 900))
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    sc.view_settings.exposure = float(os.environ.get('EXPO', -0.85))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    nt = w.node_tree; bg = nt.nodes['Background']
    grad = nt.nodes.new('ShaderNodeTexGradient'); grad.gradient_type = 'LINEAR'
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0, math.radians(-90), 0)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.006, 0.006, 0.007, 1); ramp.color_ramp.elements[1].color = (0.10, 0.10, 0.11, 1)
    ramp.color_ramp.elements[0].position = 0.45; ramp.color_ramp.elements[1].position = 0.75
    nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], grad.inputs[0])
    nt.links.new(grad.outputs[0], ramp.inputs[0]); nt.links.new(ramp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = 1.0
    # floor curving up into a back wall (studio cyclorama)
    bm = bmesh.new(); prof = []
    for i in range(40):
        t = i / 39
        if t < 0.6: prof.append((-30 + 50 * t / 0.6, 0.0))
        else:
            a = (t - 0.6) / 0.4 * math.pi / 2; prof.append((20 + 6 * math.sin(a), 6 * (1 - math.cos(a))))
    rows = []
    for yv in (-40, 40):
        rows.append([bm.verts.new((x, yv, z)) for (x, z) in prof])
    for i in range(len(prof) - 1):
        bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
    me = bpy.data.meshes.new('ground'); bm.to_mesh(me); bm.free()
    g = bpy.data.objects.new('Ground', me); bpy.context.collection.objects.link(g)
    for p in me.polygons: p.use_smooth = True
    cx = D['L'] / 2
    yaw = {'front34': 35, 'rear34': 150, 'side': 90, 'front': 0, 'rear': 180, 'top': 90, 'low': 38}[view]
    g.rotation_euler = (0, 0, math.radians(yaw + 180)); g.location = (cx, 0, 0)
    gm = mat('ground', srgb((16, 16, 18)), rough=0.6)
    set_mat(g, gm)
    def area(name, e, sx, sy, loc, rot, col=(1, 1, 1)):
        ld = bpy.data.lights.new(name, 'AREA'); ld.energy = e; ld.shape = 'RECTANGLE'; ld.size = sx; ld.size_y = sy
        ld.color = col
        lo = bpy.data.objects.new(name, ld); bpy.context.collection.objects.link(lo)
        lo.location = loc; lo.rotation_euler = rot
    area('top', 1300, 7.5, 2.4, (cx, 0, 5.2), (0, 0, 0))
    area('top2', 500, 7.5, 0.5, (cx, 1.8, 4.6), (math.radians(-12), 0, 0))
    area('stripL', 900, 6, 0.6, (cx, 4.2, 1.8), (math.radians(-70), 0, 0))
    area('stripR', 600, 6, 0.6, (cx, -4.2, 1.8), (math.radians(70), 0, 0))
    area('front', 500, 3, 1.5, (cx + 6, 0, 2.2), (0, math.radians(70), 0), (1, 0.97, 0.92))
    area('back', 700, 3, 1.5, (cx - 6, 0, 2.6), (0, math.radians(-65), 0), (0.85, 0.9, 1))
    cd = bpy.data.cameras.new('cam'); cd.lens = 70
    cam = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(cam); sc.camera = cam
    views = {
        'front34': ((cx + 6.2, 4.6, 1.55), (cx + 0.15, 0, 0.55)),
        'rear34': ((cx - 6.4, 4.4, 1.6), (cx - 0.1, 0, 0.6)),
        'side': ((cx, 9.5, 0.95), (cx, 0, 0.62)),
        'front': ((cx + 9.5, 0, 0.95), (cx, 0, 0.6)),
        'rear': ((cx - 9.5, 0, 1.0), (cx, 0, 0.6)),
        'top': ((cx, 0.01, 11), (cx, 0, 0)),
        'low': ((cx + 4.4, 3.4, 0.5), (cx + 0.6, 0, 0.6)),
    }
    pos, tgt = views[view]
    cam.location = pos
    d = Vector(tgt) - Vector(pos)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if view in ('side', 'front', 'rear', 'top'):
        cd.type = 'ORTHO'; cd.ortho_scale = D['L'] * 1.15 if view in ('side', 'top') else 2.6

def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

def build(D):
    clear(); MATS.clear()
    M = materials(D)
    body = build_body(D)
    sub = body.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    apply_all(body)
    set_mat(body, M['paint'])
    global D_HOLE_TOL
    D_HOLE_TOL = bool(D.get('hole_tol'))
    if 'cuts' in D:
        D['cuts'](D, body, M)
    cut_arches(body, D, M)
    if D.get('cockpit'):
        open_top(body, D['cockpit'])
    for p in body.data.polygons: p.use_smooth = True
    parts = [body]
    if 'details' in D:
        parts += D['details'](D, body, M) or []
    if not D.get('no_cabin'):
        tops = [(i * 0.05, body.ray_cast(Vector((i * 0.05, 0, 5.0)), Vector((0, 0, -1)))) for i in range(int(D['L'] / 0.05) + 1)]
        tops = [(x, h[1].z) for x, h in tops if h[0]]   # the body top before the windows are cut (the cabin is sized from it)
        parts += cabin(D, body, parts, M, tops)   # measured on the closed body, then the windows are cut
        open_windows(body, parts)
    if 'post_scale' in D:
        # a family member built from another car's design, scaled to its own size (wheels are built after, at the scaled axles)
        kx, ky, kz = D['post_scale']
        for ob in parts:
            ob.location = (ob.location.x * kx, ob.location.y * ky, ob.location.z * kz)
            ob.scale = (ob.scale.x * kx, ob.scale.y * ky, ob.scale.z * kz)
            bpy.context.view_layer.objects.active = ob
            for o2 in bpy.context.selected_objects: o2.select_set(False)
            ob.select_set(True)
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        D['axle'] = (D['axle'][0] * kx, D['axle'][1] * kx); D['L'] = D['L'] * kx
        del D['post_scale']
    for key in ('f', 'r'):
        for s in (1, -1):
            parts.append(build_wheel(D, M, key, s))
    return body

# ------------------------------------------------------------------ windows and cabin
def open_top(body, ck):
    """An open car: take the top of the body away over the cockpit (x0..x1 from the rear, half width hw)."""
    x0, x1, hw = ck['x0'], ck['x1'], ck['hw']
    bm = bmesh.new(); bm.from_mesh(body.data)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        if x0 < c.x < x1 and abs(c.y) < hw * (1 - 0.35 * max(0.0, (c.x - (x1 - 0.25)) / 0.25)) and f.normal.z > 0.35:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(body.data); bm.free(); body.data.update()
    print('OPEN TOP %d faces' % len(kill))

def _glass_objs(parts):
    return [o for o in parts if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name.startswith('glass')]

def open_windows(body, parts):
    """Take the body away under every glass panel (a face goes when a short ray out along its normal meets the glass), so the glass is a
    real window: the game draws it see-through and the cabin shows."""
    from mathutils.bvhtree import BVHTree
    gl = _glass_objs(parts)
    if not gl: return
    dg = bpy.context.evaluated_depsgraph_get()
    trees = [BVHTree.FromObject(o, dg) for o in gl]
    mw = body.matrix_world
    bm = bmesh.new(); bm.from_mesh(body.data); bm.faces.ensure_lookup_table()
    kill = []
    for f in bm.faces:
        c = mw @ f.calc_center_median(); n = (mw.to_3x3() @ f.normal).normalized()
        o = c - n * 0.002
        for t in trees:
            h = t.ray_cast(o, n, 0.035)
            if h[0] is not None: kill.append(f); break
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(body.data); bm.free(); body.data.update()
    print('WINDOWS opened %d faces' % len(kill))

def _box(name, x0, x1, y0, y1, z0, z1, m, bev=0.01):
    o = boxmesh(name, [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)])
    if bev: bevel(o, bev, 2)
    set_mat(o, m); return o

def cabin(D, body, parts, M, tops):
    """A simple cabin seen through the glass: floor, door cards, dash, steering wheel, seats (two, or four when the cabin is long), console,
    a dark headliner under the roof and a bulkhead behind the seats. Sized from the glass panels and the body (x from the rear)."""
    gl = _glass_objs(parts)
    ck = D.get('cockpit')
    if not gl and not ck: return []
    pts = lambda obs: [o.matrix_world @ v.co for o in obs for v in o.data.vertices]
    if ck:   # an open car: the cockpit opening sets the cabin
        side = [Vector((ck['x0'], 0, ck['belt'])), Vector((ck['x1'], 0, ck['belt']))]
        gl = [o for o in gl if o.name.startswith('screen')]
    if not ck: side = pts([o for o in gl if 'side' in o.name] or gl)
    sx0, sx1, belt = min(p.x for p in side), max(p.x for p in side), min(p.z for p in side)
    scr = pts([o for o in gl if o.name.startswith('screen')])
    cowl = max(p.x for p in scr) if scr else sx1
    roofF = min(p.x for p in scr) if scr else sx1 - 0.4
    bl = pts([o for o in gl if o.name.startswith('backlight')])
    roofR = max(p.x for p in bl) if bl else sx0 + 0.3
    def top(x):
        for (xa, za), (xb, zb) in zip(tops, tops[1:]):
            if xa <= x <= xb: return za + (zb - za) * (x - xa) / max(xb - xa, 1e-6)
        return belt
    def half(x, z):
        h = body.ray_cast(Vector((x, 3.0, z)), Vector((0, -1, 0)))
        return h[1].y if h[0] and h[1].y > 0.15 else None
    hwl = [w for w in (half(x, belt - 0.08) for x in (sx0 + 0.15, (sx0 + sx1) / 2, sx1 - 0.1)) if w]
    hw = (min(hwl) if hwl else 0.8) - 0.05
    rz = min(top(x) for x in (roofR + 0.05, (roofF + roofR) / 2, roofF - 0.05)) if not ck else belt + 0.75
    fl = max(0.22, min(D.get('floor', 0.30), belt - 0.45))
    I, B = M['inter'], M['black']
    P = []
    x0 = sx0 - 0.02; x1 = cowl - 0.05
    # floor, door cards up to the belt
    hf = min([w for w in (half(x, fl + 0.01) for x in (x0 + 0.05, (x0 + x1) / 2, x1 - 0.05)) if w] + [hw]) - 0.03
    P.append(_box('cab_floor', x0, x1, -hf, hf, fl - 0.03, fl, B, 0))
    xd1 = min(x1, sx1 - 0.02)
    hwd = min([w for w in (half(x, z) for x in (x0 + 0.05, (x0 + xd1) / 2, xd1 - 0.03) for z in (belt - 0.02, fl + 0.03)) if w] + [hw + 0.05]) - 0.05
    for sd in (1, -1):
        P.append(_box('cab_door', x0, xd1, sd * hwd - 0.025, sd * hwd, fl, belt - 0.01, I, 0.004))
    # headliner: just under the roof, between the glass, as wide as the roof is there
    hx0, hx1 = roofR + 0.06, roofF - 0.06
    if hx1 - hx0 > 0.2 and not ck:
        zh = rz - 0.045
        hh = min([w for w in (half(x, zh - 0.03) for x in (hx0, (hx0 + hx1) / 2, hx1)) if w] or [0.5]) - 0.03
        P.append(_box('cab_head', hx0, hx1, -hh, hh, zh - 0.012, zh, I, 0))
    # dash under the windscreen, steering wheel on the left (+y), centre console
    dz = min(belt + 0.03, top(cowl - 0.25) - 0.03) if not ck else belt + 0.02
    hd = min([w for w in (half(x, z) for x in (cowl - 0.05, cowl - 0.3) for z in (dz - 0.2, dz - 0.02)) if w] or [hw]) - 0.03
    P.append(_box('cab_dash', cowl - 0.50, cowl - 0.04, -hd, hd, dz - 0.24, dz, B, 0.03))
    yw = hw * 0.47; wr = 0.17; xw = cowl - 0.62
    wh = bpy.data.meshes.new('cab_wheel'); bmw = bmesh.new()
    bmesh.ops.create_cone(bmw, cap_ends=False, segments=20, radius1=wr, radius2=wr, depth=0.035)
    ob = bpy.data.objects.new('cab_wheel', wh); bmw.to_mesh(wh); bmw.free(); bpy.context.collection.objects.link(ob)
    ob.rotation_euler = (0, math.radians(90 - 24), 0); ob.location = (xw, yw, dz - 0.10)
    set_mat(ob, B); P.append(ob)
    P.append(_box('cab_col', xw, cowl - 0.45, yw - 0.03, yw + 0.03, dz - 0.16, dz - 0.10, B, 0.01))
    # seats: the back reaches up to a hand below the roof
    sxf = xw - 0.50
    hb = max(0.35, min(0.60, rz - 0.13 - (fl + 0.16)))
    def seat(xs_, ys_, wdt, rest=True, h=hb):
        o = [_box('cab_seat', xs_ - 0.26, xs_ + 0.22, ys_ - wdt, ys_ + wdt, fl + 0.05, fl + 0.18, I, 0.035)]
        lean = 0.12; za, zb = fl + 0.14, fl + 0.14 + h; xa = xs_ - 0.38
        bk = boxmesh('cab_back', [(xa, ys_ - wdt, za), (xa + 0.13, ys_ - wdt, za), (xa + 0.13, ys_ + wdt, za), (xa, ys_ + wdt, za),
                                  (xa - lean, ys_ - wdt, zb), (xa - lean + 0.11, ys_ - wdt, zb), (xa - lean + 0.11, ys_ + wdt, zb), (xa - lean, ys_ + wdt, zb)])
        bevel(bk, 0.035, 2); set_mat(bk, I); o.append(bk)
        if rest and rz - zb > 0.2:
            o.append(_box('cab_rest', xa - lean - 0.01, xa - lean + 0.09, ys_ - wdt * 0.55, ys_ + wdt * 0.55, zb + 0.02, zb + 0.16, I, 0.03))
        return o
    sw = min(0.25, hw * 0.31)
    for sd in (1, -1):
        P += seat(sxf, sd * hw * 0.47, sw)
    P.append(_box('cab_console', sxf - 0.25, cowl - 0.45, -0.09, 0.09, fl, fl + 0.22, B, 0.02))
    xb = sxf - 0.58
    four = D.get('seats', 4 if xb - 0.75 > x0 else 2) == 4
    if four:
        xr_ = xb - 0.38
        P += seat(xr_, 0, hw * 0.82, rest=False, h=max(0.3, min(hb, top(xr_ - 0.3) - 0.12 - fl - 0.16)))
        xb = xr_ - 0.55
    # bulkhead behind the seats (hides the engine bay or boot), up to just under the body top there
    xb = max(x0 + 0.02, xb)
    zt_ = top(xb) - 0.05 if not ck else belt - 0.02
    hb_ = min([w for w in (half(xb, z) for z in (zt_ - 0.02, (zt_ + fl) / 2, fl + 0.02)) if w] or [hw]) - 0.04
    P.append(_box('cab_bulk', xb - 0.03, xb, -hb_, hb_, fl, zt_, B, 0))
    for o in P:
        bpy.context.view_layer.objects.active = o
        for o2 in bpy.context.selected_objects: o2.select_set(False)
        o.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if os.environ.get('CABDBG'):
            zz = [v.co.z for v in o.data.vertices]; xx = [v.co.x for v in o.data.vertices]
            print('  %s z %.2f..%.2f x %.2f..%.2f' % (o.name, min(zz), max(zz), min(xx), max(xx)))
    print('CABIN %d parts, belt %.2f roof %.2f floor %.2f x %.2f..%.2f (cowl %.2f roofF %.2f roofR %.2f) %s' % (len(P), belt, rz, fl, x0, x1, cowl, roofF, roofR, 'four seats' if four else 'two seats'))
    return P

# ------------------------------------------------------------------ game export
D_HOLE_TOL = False
GAME_MAT = {'paint': 0, 'glass': 1, 'trim_black': 2, 'carbon': 3, 'chrome': 4, 'lamp': 5, 'tail': 6, 'led': 6,
            'rubber': 7, 'rim': 8, 'caliper': 9, 'plate': 11, 'well': 13, 'disc': 14, 'lamp_body': 16, 'amber': 17,
            'gloss_black': 19, 'smoke': 19, 'interior': 15}

def export_game(D, path, target=16000):
    """Body + decals + small parts (no wheels) -> the game's car mesh: game axes x right, y up, z backwards,
    origin on the ground half way along the body; int16 positions (1/8192 m), int8 normals, material ids, glass last."""
    import base64, array
    L = D['L']
    obs = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith(('Wheel_', 'Ground'))]
    dg = bpy.context.evaluated_depsgraph_get()
    tri_tot = sum(len(o.data.polygons) for o in obs) * 2
    keep = max(0.02, min(1.0, target / max(tri_tot, 1)))
    for o in obs:
        n = len(o.data.polygons)
        r = keep if o.name == 'Body' else min(1.0, max(keep * 0.8, 60.0 / max(n, 1)))
        if o.name == 'Body':
            w = o.modifiers.new('weld', 'WELD'); w.merge_threshold = 0.0008
        if r < 0.98:
            m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = r; m.use_collapse_triangulate = True
        t = o.modifiers.new('tri', 'TRIANGULATE')
    dg = bpy.context.evaluated_depsgraph_get()
    verts = {}; P = []; N = []; Mi = []; tris = []
    def gx(co): return (-co.y, co.z, L / 2 - co.x)
    for o in obs:
        oe = o.evaluated_get(dg); me = oe.to_mesh()
        mw = o.matrix_world; nm = mw.to_3x3().inverted().transposed()
        # normals by crease angle: a corner averages only the faces within 35 degrees of its own (and of the same material), so the shading
        # does not smear across the sharp edge of an intake, a lamp or a panel and catch a false highlight
        fnorm = [pl.normal.copy() for pl in me.polygons]; farea = [pl.area for pl in me.polygons]; fmat = [pl.material_index for pl in me.polygons]
        vf = [[] for _ in me.vertices]
        for pl in me.polygons:
            for vi in pl.vertices: vf[vi].append(pl.index)
        cosk = math.cos(math.radians(35))
        cn_ = {}
        for pl in me.polygons:
            for li in range(pl.loop_start, pl.loop_start + pl.loop_total):
                vi = me.loops[li].vertex_index; n0 = fnorm[pl.index]; acc = Vector((0, 0, 0))
                for fi in vf[vi]:
                    if fmat[fi] == pl.material_index and fnorm[fi].dot(n0) > cosk: acc += fnorm[fi] * max(farea[fi], 1e-9)
                cn_[li] = acc if acc.length > 1e-12 else n0
        mats = [ (m.name if m else 'paint') for m in me.materials ] or ['paint']
        for poly in me.polygons:
            if poly.loop_total != 3: continue
            mname = mats[poly.material_index] if poly.material_index < len(mats) else mats[0]
            mid = GAME_MAT.get(mname.split('.')[0], 2)
            ids = []
            for li in range(poly.loop_start, poly.loop_start + 3):
                vi = me.loops[li].vertex_index
                co = mw @ me.vertices[vi].co
                nv = (nm @ cn_[li]).normalized()
                g = gx(co); gn = (-nv.y, nv.z, -nv.x)
                key = (round(g[0], 4), round(g[1], 4), round(g[2], 4), round(gn[0], 2), round(gn[1], 2), round(gn[2], 2), mid)
                k = verts.get(key)
                if k is None:
                    k = len(Mi); verts[key] = k
                    P.extend(g); N.extend(gn); Mi.append(mid)
                ids.append(k)
            tris.append((mid == 1, ids))
        oe.to_mesh_clear()
    tris.sort(key=lambda t: t[0])
    gf = sum(1 for t in tris if not t[0]) * 3
    I = [i for t in tris for i in t[1]]
    assert len(Mi) < 65535, len(Mi)
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()
    p16 = array.array('h', [max(-32767, min(32767, int(round(v * 8192)))) for v in P])
    n8 = array.array('b', [max(-127, min(127, int(round(v * 127)))) for v in N])
    m8 = array.array('B', Mi); i16 = array.array('H', I)
    W = D['wheels']
    def lamp_pos(prefix):
        best = None
        for o in obs:
            if o.name.split('.')[0].startswith(prefix) and len(o.data.vertices):
                vs = [o.matrix_world @ v.co for v in o.data.vertices]
                c = sum(vs, Vector()) / len(vs)
                if c.y > 0 and (best is None or c.y > best.y): best = c
        return best
    hl = lamp_pos('lamp') or Vector((L - 0.3, 0.6, 0.6)); tl = lamp_pos('tail') or Vector((0.1, 0.6, 0.8))
    def xs_of(prefix, fn):
        v = [ (o.matrix_world @ q.co).x for o in obs if o.name.split('.')[0] == prefix for q in o.data.vertices]
        return fn(v) if v else None
    cowl_x = xs_of('screen', max) or L * 0.7; roof_x = xs_of('side_glass', min) or L * 0.35
    allv = [o.matrix_world @ v.co for o in obs if o.name == 'Body' for v in o.data.vertices]
    out = dict(
        L=round(L, 4), W=round(2 * max(abs(v.y) for v in allv), 4), H=round(max(v.z for v in allv), 4),
        fz=round(L / 2 - D['axle'][1], 4), rz=round(L / 2 - D['axle'][0], 4),
        rf=W['f']['r'], rr=W['r']['r'], wf=W['f']['w'], wr=W['r']['w'], rimF=W['f']['rim_r'], rimR=W['r']['rim_r'],
        tf=W['f']['track'] / 2, tr=W['r']['track'] / 2,
        cowl=round(L - cowl_x, 4), roofR=round(L - roof_x, 4),
        lights=dict(hx=round(hl.y, 3), hy=round(hl.z, 3), hz=round(L / 2 - hl.x, 3), tx=round(tl.y, 3), ty=round(tl.z, 3), tz=round(L / 2 - tl.x, 3)),
        nv=len(Mi), gf=gf, P=b64(p16), N=b64(n8), M=b64(m8), I=b64(i16))
    if path.endswith('.bin'):
        # binary: uint32 header length, JSON header, then int16 positions, int8 normals, uint8 materials, uint16 indices (each 4-byte aligned)
        import struct
        hdr = {k: v for k, v in out.items() if k not in ('P', 'N', 'M', 'I')}; hdr['ni'] = len(I)
        hb = json.dumps(hdr, separators=(',', ':')).encode(); hb += b' ' * ((4 - len(hb) % 4) % 4)
        pad = lambda b: b + b'\0' * ((4 - len(b) % 4) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<I', len(hb))); f.write(hb)
            f.write(pad(p16.tobytes())); f.write(pad(n8.tobytes())); f.write(pad(m8.tobytes())); f.write(pad(i16.tobytes()))
    else:
        with open(path, 'w') as f:
            json.dump(out, f, separators=(',', ':'))
    print('GAME EXPORT', path, 'verts', len(Mi), 'tris', len(I) // 3, 'glass from', gf // 3)

def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    name = argv[0]; out = argv[1]; views = argv[2].split(',') if len(argv) > 2 else ['front34']
    spec = importlib.util.spec_from_file_location('d', os.path.join(HERE, 'designs', name + '.py'))
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    D = mod.D
    body = build(D)
    os.makedirs(out, exist_ok=True)
    if os.environ.get('GAMEJSON'):
        export_game(D, os.environ['GAMEJSON'], int(os.environ.get('TRIS', 16000)))
        return
    if os.environ.get('GLB'):
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + '.glb'), export_format='GLB', export_apply=True)
    for v in views:
        for o in list(bpy.data.objects):
            if o.type in ('CAMERA', 'LIGHT') or o.name == 'Ground': bpy.data.objects.remove(o)
        studio(D, v)
        bpy.context.scene.render.filepath = os.path.join(out, '%s_%s.png' % (name, v))
        bpy.ops.render.render(write_still=True)
    if os.environ.get('BLEND'):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, name + '.blend'))

if __name__ == '__main__':
    main()
