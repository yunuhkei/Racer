# Kestrel S: rear-engine 2+2 coupe. Original design in the spirit of a classic rear-engine sports coupe:
# low sloping nose, fenders standing above the bonnet, a single fastback arc, wide rear haunches.
import sys, math
K = sys.modules['__main__']
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G


D = dict(
    name='Kestrel S', hole_tol=True, L=4.52, axle=(1.04, 3.49), paint=(196, 28, 36), metal=0.15,
    rim=(200, 204, 210), caliper=(205, 28, 28), steer=8,
    wheels=dict(
        f=dict(r=0.338, rim_r=0.254, w=0.245, track=1.58, design='split', n=5),
        r=dict(r=0.352, rim_r=0.267, w=0.305, track=1.55, design='split', n=5),
    ),
    round_front=0.36, round_front_p=2.3, round_rear=0.24, round_rear_p=3.0,
    nose_profile=[(0.18, 0.08), (0.28, 0.03), (0.42, 0.0), (0.60, 0.0)],
    tail_profile=[(0.30, 0.08), (0.45, 0.02), (0.60, 0.0), (1.0, 0.0)],
    flare=dict(r=(0.012, 0.55, 0.02), f=(0.008, 0.45, 0.03)),
    sec=dict(
        zb=[(0, 0.32), (0.35, 0.22), (1.0, 0.15), (3.6, 0.15), (4.2, 0.17), (4.52, 0.21)],
        zs=[(0, 0.50), (0.5, 0.52), (1.04, 0.54), (1.7, 0.50), (2.5, 0.46), (3.1, 0.47), (3.49, 0.50), (4.1, 0.45), (4.52, 0.36)],
        ws=[(0, 0.87), (0.55, 0.915), (1.04, 0.925), (1.6, 0.905), (2.3, 0.885), (3.0, 0.888), (3.49, 0.903), (4.1, 0.87), (4.52, 0.74)],
        zbl=[(0, 0.82), (0.5, 0.86), (1.04, 0.92), (1.5, 0.935), (2.6, 0.925), (3.0, 0.905), (3.25, 0.87), (3.5, 0.82), (4.0, 0.72), (4.35, 0.61), (4.52, 0.48)],
        wbl=[(0, 0.80), (0.6, 0.86), (1.04, 0.875), (1.6, 0.84), (2.4, 0.83), (3.0, 0.835), (3.49, 0.86), (4.1, 0.82), (4.52, 0.66)],
        zt=[(0, 0.88), (0.08, 0.945), (0.25, 0.965), (0.75, 1.02), (1.1, 1.09), (1.55, 1.19), (2.0, 1.275), (2.35, 1.30), (2.68, 1.28),
            (2.95, 1.13), (3.22, 0.94), (3.5, 0.865), (4.0, 0.76), (4.32, 0.645), (4.52, 0.49)],
        wt0=[(0, 0.55), (0.9, 0.58), (1.45, 0.52), (2.2, 0.53), (2.75, 0.53), (3.1, 0.56), (3.4, 0.54), (4.0, 0.50), (4.52, 0.42)],
        rr=[(0, 0.10), (1.0, 0.12), (1.6, 0.11), (2.2, 0.10), (2.9, 0.10), (3.3, 0.07), (3.6, 0.05), (4.52, 0.06)],
        p=[(0, 0.3), (1.04, 0.35), (2.0, 0.25), (3.0, 0.25), (3.49, 0.32), (4.52, 0.3)],
        wb0=[(0, 0.5), (0.6, 0.62), (4.0, 0.62), (4.52, 0.52)],
        q=[(0, 3.4), (4.52, 3.4)],
        crown=[(0, 0.03), (2.8, 0.03), (3.25, -0.01), (3.55, -0.08), (4.2, -0.075), (4.52, -0.03)],
    ),
)

def details(D, body, M):
    P = []
    R = K.rounded
    # side glass (one piece with a slim quarter divider)
    side = R([(3.03, 0.925), (2.63, 1.225), (2.15, 1.245), (1.78, 1.13), (1.56, 1.0), (1.64, 0.945)],
             [0.03, 0.06, 0.12, 0.18, 0.05, 0.04], 8)
    P += K.decal('side_glass', side, 'xz', body, M['glass'], offset=0.004)
    P += K.decal('quarter', K.line_strip([(2.02, 0.93), (1.96, 1.24)], 0.012), 'xz', body, M['black'], offset=0.006)
    # windscreen and rear glass (from above)
    P += K.decal('screen', R([(3.21, 0.64), (3.21, -0.64), (2.73, -0.50), (2.73, 0.50)], 0.05, 8), 'xy', body, M['glass'], offset=0.004)
    P += K.decal('backlight', R([(2.02, 0.47), (2.02, -0.47), (1.40, -0.54), (1.40, 0.54)], 0.07, 8), 'xy', body, M['glass'], offset=0.004)
    # engine-lid vents: two rounded panels
    for y0, y1 in ((0.06, 0.40), (-0.40, -0.06)):
        P += K.decal('vent', R([(1.18, y0), (1.18, y1), (0.62, y1 * 1.05), (0.62, y0 * 1.05)], 0.04, 6), 'xy', body, M['black'], offset=0.004)
    for i in range(7):
        x = 0.68 + i * 0.075
        for y0, y1 in ((0.08, 0.38), (-0.38, -0.08)):
            P += K.decal('slat', [(x + 0.02, y0), (x + 0.02, y1), (x, y1), (x, y0)], 'xy', body, M['paint'], offset=0.006, sub=2)
    # headlamps: slanted ovals on the fender fronts, with a split light signature
    lamp = R([(0.44, 0.64), (0.64, 0.705), (0.75, 0.70), (0.77, 0.655), (0.62, 0.615), (0.46, 0.612)], [0.03, 0.05, 0.04, 0.04, 0.04, 0.03], 8)
    inner = R([(0.48, 0.637), (0.63, 0.69), (0.72, 0.686), (0.74, 0.660), (0.62, 0.628), (0.49, 0.625)], 0.025, 6)
    P += K.decal('lamp_body', lamp, 'front', body, M['lampring'], mirror=True, offset=0.004)
    P += K.decal('lamp', inner, 'front', body, M['lamp'], mirror=True, offset=0.007)
    P += K.decal('drl', K.line_strip([(0.47, 0.62), (0.60, 0.624), (0.75, 0.66)], 0.010), 'front', body, M['lamp'], mirror=True, offset=0.010)
    # front intakes
    # tail lamps: smoked blades joined by a gloss band, a thin LED line through each
    P += K.decal('tail_surround', R([(0.16, 0.815), (0.86, 0.83), (0.89, 0.775), (0.17, 0.745)], [0.01, 0.03, 0.03, 0.01], 6), 'rear', body, M['smoke'], mirror=True, offset=0.004)
    P += K.decal('tail', R([(0.30, 0.805), (0.84, 0.818), (0.86, 0.785), (0.31, 0.765)], 0.015, 6), 'rear', body, M['tail'], mirror=True, offset=0.007)
    P += K.decal('led', K.line_strip([(0.32, 0.79), (0.6, 0.795), (0.85, 0.80)], 0.008), 'rear', body, M['led'], mirror=True, offset=0.010)
    P += K.decal('band', [(-0.17, 0.80), (0.17, 0.80), (0.17, 0.76), (-0.17, 0.76)], 'rear', body, M['smoke'], offset=0.004, sub=3)
    P += K.decal('diffuser', R([(-0.72, 0.30), (0.72, 0.30), (0.62, 0.43), (-0.62, 0.43)], 0.05, 6), 'rear', body, M['black'], offset=0.004)
    P += K.decal('plate', R([(-0.26, 0.48), (0.26, 0.48), (0.26, 0.595), (-0.26, 0.595)], 0.01, 3), 'rear', body, M['plate'], offset=0.005, sub=3)
    # door cut and sill
    door = [(3.07, 0.36), (3.10, 0.60), (3.06, 0.86), (3.03, 0.925)]
    P += K.decal('doorF', K.line_strip(door, 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    P += K.decal('doorR', K.line_strip([(1.90, 0.36), (1.86, 0.70), (1.84, 0.93)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    P += K.decal('sill', R([(1.42, 0.17), (3.12, 0.17), (3.12, 0.25), (1.42, 0.25)], 0.02, 3), 'xz', body, M['black'], offset=0.004, sub=3)
    # front lid shut line and door handle
    lid = [(3.30, 0.0), (3.30, 0.50), (3.36, 0.585), (4.0, 0.595), (4.30, 0.55), (4.40, 0.40), (4.43, 0.0)]
    lid = lid + [(x, -y) for (x, y) in reversed(lid[:-1])]
    P += K.decal('lid', K.line_strip(lid, 0.005), 'xy', body, M['black'], offset=0.005, sub=3)
    P += K.decal('handle', K.rounded([(2.62, 0.855), (2.80, 0.855), (2.80, 0.885), (2.62, 0.885)], 0.012, 4), 'xz', body, M['gloss'], offset=0.005, sub=3)
    P += K.decal('splitter', K.rounded([(-0.80, 0.18), (0.80, 0.18), (0.78, 0.215), (-0.78, 0.215)], 0.01, 3), 'front', body, M['black'], offset=0.004, sub=3)
    # mirrors
    for s in (1, -1):
        m = K.blob('mirror', (2.92, s * 0.975, 0.985), (0.125, 0.07, 0.052), M); K.set_mat(m, M['paint']); P.append(m)
        mg = K.blob('mirror_glass', (2.855, s * 0.975, 0.985), (0.06, 0.06, 0.045), M); K.set_mat(mg, M['black']); P.append(mg)
        st = K.blob('stalk', (2.97, s * 0.915, 0.95), (0.05, 0.06, 0.018), M); K.set_mat(st, M['black']); P.append(st)
    # exhausts
    for y in (0.10, -0.10):
        e = K.cylinder('exhaust', 0.05, 0.16, (0.03, y, 0.37), seg=32, axis='y')
        e.rotation_euler = (0, math.pi / 2, 0); K.set_mat(e, M['chrome']); P.append(e)
    P += G.extras_from_sec(D, body, M, cowl=3.21, roofF=2.73, roofR=2.02, rearS=0.52, layout='rear', side=side, bonnet=False,
                           lamp=(0.44, 0.77, 0.64, 0.09), tailz=0.79, Wt=0.86, ze=0.37, ys=(0.10, -0.10), kind='oval')
    return P

def cuts(D, body, M):
    R = K.rounded
    K.recess(body, R([(-0.34, 0.20), (0.34, 0.20), (0.29, 0.32), (-0.29, 0.32)], [0.03, 0.03, 0.05, 0.05], 6), 'front', 0.06, M['black'], mirror=False)
    K.recess(body, R([(0.44, 0.21), (0.66, 0.23), (0.62, 0.36), (0.46, 0.33)], 0.04, 6), 'front', 0.06, M['black'])

D['details'] = details
D['cuts'] = cuts
