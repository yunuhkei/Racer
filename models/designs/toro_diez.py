# Toro Diez: mid-engine V10 wedge, all-wheel drive. Original design in the spirit of an angular Italian
# mid-engine supercar: knife-edge nose, cab-forward glasshouse, crisp shoulder crease, big side intakes.
import sys, math
K = sys.modules['__main__']
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G


D = dict(
    name='Toro Diez', L=4.52, axle=(0.87, 3.49), paint=(255, 196, 0), metal=0.2,
    rim=(52, 54, 58), rim_rough=0.35, caliper=(255, 196, 0), steer=8,
    wheels=dict(
        f=dict(r=0.330, rim_r=0.254, w=0.245, track=1.67, design='blade', n=5),
        r=dict(r=0.345, rim_r=0.254, w=0.305, track=1.62, design='blade', n=5),
    ),
    round_front=0.24, round_front_p=2.2, round_rear=0.12, round_rear_p=5.0,
    flare=dict(r=(0.01, 0.5, 0.02), f=(0.006, 0.45, 0.02)),
    sec=dict(
        zb=[(0, 0.30), (0.4, 0.16), (1.0, 0.12), (3.4, 0.12), (4.2, 0.12), (4.52, 0.14)],
        zs=[(0, 0.56), (0.87, 0.60), (2.0, 0.52), (3.49, 0.55), (4.2, 0.45), (4.52, 0.32)],
        ws=[(0, 0.92), (0.87, 0.965), (1.6, 0.94), (2.2, 0.905), (3.0, 0.93), (3.49, 0.955), (4.2, 0.90), (4.52, 0.75)],
        zbl=[(0, 0.80), (0.87, 0.86), (1.5, 0.84), (2.2, 0.79), (3.0, 0.76), (3.49, 0.69), (4.0, 0.59), (4.52, 0.41)],
        wbl=[(0, 0.90), (0.87, 0.93), (1.6, 0.87), (2.2, 0.85), (3.0, 0.88), (3.49, 0.92), (4.2, 0.86), (4.52, 0.72)],
        zt=[(0, 0.86), (0.1, 0.89), (0.4, 0.92), (0.9, 0.96), (1.3, 1.03), (1.75, 1.14), (2.15, 1.165), (2.6, 1.13),
            (3.38, 0.78), (3.6, 0.71), (4.0, 0.62), (4.3, 0.53), (4.52, 0.43)],
        wt0=[(0, 0.64), (0.9, 0.62), (1.5, 0.50), (2.1, 0.47), (2.7, 0.50), (3.25, 0.60), (3.6, 0.68), (4.52, 0.60)],
        rr=[(0, 0.04), (1.0, 0.05), (1.6, 0.12), (2.7, 0.12), (3.3, 0.06), (3.6, 0.03), (4.52, 0.03)],
        p=[(0, 0.15), (4.52, 0.15)],
        wb0=[(0, 0.6), (0.6, 0.7), (4.0, 0.7), (4.52, 0.55)],
        q=[(0, 3.0), (4.52, 3.0)],
        crown=[(0, 0.02), (1.4, 0.02), (2.0, 0.03), (2.8, 0.02), (3.3, -0.005), (4.52, -0.01)],
    ),
)

def details(D, body, M):
    P = []
    R = K.rounded
    # glass
    P += K.decal('side_glass', R([(3.27, 0.79), (2.70, 1.085), (2.1, 1.11), (1.66, 1.02), (1.80, 0.86)],
                                 [0.02, 0.05, 0.10, 0.05, 0.03], 8), 'xz', body, M['glass'], offset=0.004)
    P += K.decal('screen', R([(3.33, 0.66), (3.33, -0.66), (2.70, -0.49), (2.70, 0.49)], 0.04, 8), 'xy', body, M['glass'], offset=0.004)
    # engine cover: carbon panel with three body-colour bars
    P += K.decal('engine', R([(1.48, 0.44), (1.48, -0.44), (0.52, -0.56), (0.52, 0.56)], 0.03, 6), 'xy', body, M['carbon'], offset=0.004)
    for x in (1.2, 0.95, 0.70):
        P += K.decal('bar', [(x + 0.03, 0.50), (x + 0.03, -0.50), (x, -0.50), (x, 0.50)], 'xy', body, M['paint'], offset=0.007, sub=3)
    # side intake behind the door, sill blade
    P += K.decal('sill', R([(1.20, 0.13), (3.15, 0.13), (3.05, 0.24), (1.30, 0.24)], 0.02, 3), 'xz', body, M['black'], offset=0.004, sub=3)
    P += K.decal('doorF', K.line_strip([(3.10, 0.30), (3.16, 0.60), (3.12, 0.815)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    P += K.decal('doorR', K.line_strip([(2.0, 0.28), (1.98, 0.60), (1.96, 0.80)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    # headlamps: slim arrows on the nose corners
    P += K.decal('lamp_body', R([(0.40, 0.505), (0.78, 0.555), (0.87, 0.535), (0.74, 0.485), (0.43, 0.470)], [0.02, 0.03, 0.02, 0.02, 0.02], 6),
                 'front', body, M['lampring'], mirror=True, offset=0.004)
    P += K.decal('drl', K.line_strip([(0.44, 0.488), (0.70, 0.52), (0.80, 0.53), (0.72, 0.50)], 0.010), 'front', body, M['lamp'], mirror=True, offset=0.008)
    P += K.decal('lamp', R([(0.55, 0.505), (0.66, 0.52), (0.66, 0.497), (0.55, 0.487)], 0.006, 3), 'front', body, M['lamp'], mirror=True, offset=0.009, sub=3)
    # front intakes and splitter
    P += K.decal('splitter', R([(-0.66, 0.135), (0.66, 0.135), (0.64, 0.165), (-0.64, 0.165)], 0.01, 3), 'front', body, M['carbon'], offset=0.005, sub=3)
    # rear: full-width black grille, slim tail blades above it
    for i in range(6):
        z = 0.38 + i * 0.06
        P += K.decal('fin', [(-0.80, z), (0.80, z), (0.80, z + 0.012), (-0.80, z + 0.012)], 'rear', body, M['carbon'], offset=0.004, sub=3)
    P += K.decal('tail', R([(0.42, 0.83), (0.88, 0.855), (0.90, 0.825), (0.48, 0.795)], 0.01, 4), 'rear', body, M['smoke'], mirror=True, offset=0.004)
    P += K.decal('led', K.line_strip([(0.46, 0.81), (0.72, 0.83), (0.88, 0.84)], 0.010), 'rear', body, M['led'], mirror=True, offset=0.008)
    P += K.decal('plate', R([(-0.26, 0.47), (0.26, 0.47), (0.26, 0.585), (-0.26, 0.585)], 0.01, 3), 'rear', body, M['plate'], offset=0.010, sub=3)
    # mirrors
    for s in (1, -1):
        m = K.blob('mirror', (2.95, s * 0.99, 0.87), (0.12, 0.07, 0.048), M); K.set_mat(m, M['paint']); P.append(m)
        st = K.blob('stalk', (2.98, s * 0.92, 0.84), (0.05, 0.06, 0.016), M); K.set_mat(st, M['black']); P.append(st)
    # exhausts: two big tips high in the grille
    for y in (0.13, -0.13):
        e = K.cylinder('exhaust', 0.055, 0.3, (0.08, y, 0.40), seg=40, axis='y')
        e.rotation_euler = (0, math.pi / 2, 0); K.set_mat(e, M['chrome']); P.append(e)
    P += G.extras_from_sec(D, body, M, cowl=3.33, roofF=2.70, roofR=2.10, rearS=1.48, layout='mid', side=[(3.27, 0.79), (2.70, 1.085), (2.1, 1.11), (1.66, 1.02), (1.80, 0.86)],
                           lamp=(0.40, 0.87, 0.50, 0.07), tailz=0.825, Wt=0.88, ze=0.40, ys=(0.13, -0.13), kind='tri')
    return P

def cuts(D, body, M):
    R = K.rounded
    K.recess(body, R([(1.98, 0.78), (1.33, 0.85), (1.24, 0.62), (1.62, 0.44)], [0.04, 0.05, 0.08, 0.06], 8), 'xz', 0.09, M['black'])
    K.recess(body, R([(0.30, 0.16), (0.80, 0.18), (0.84, 0.36), (0.62, 0.41), (0.34, 0.28)], 0.03, 6), 'front', 0.10, M['black'])
    K.recess(body, R([(-0.26, 0.17), (0.26, 0.17), (0.22, 0.26), (-0.22, 0.26)], 0.02, 4), 'front', 0.08, M['black'], mirror=False)
    K.recess(body, R([(-0.84, 0.30), (0.84, 0.30), (0.86, 0.72), (-0.86, 0.72)], 0.03, 6), 'rear', 0.10, M['black'], mirror=False)

D['details'] = details
D['cuts'] = cuts
