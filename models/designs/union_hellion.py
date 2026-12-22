# Union Hellion: drag-strip muscle coupe. Original design in the spirit of a modern American muscle car:
# long flat bonnet with a big scoop, upright full-width grille, short tall glasshouse, fat rear drag tyres.
import sys, math
K = sys.modules['__main__']
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G


D = dict(
    name='Union Hellion', L=5.03, axle=(1.09, 4.04), paint=(150, 24, 24), metal=0.4,
    rim=(28, 28, 30), rim_rough=0.2, caliper=(220, 30, 30), steer=6, sun=220,
    wheels=dict(
        f=dict(r=0.350, rim_r=0.267, w=0.245, track=1.60, design='split', n=5),
        r=dict(r=0.372, rim_r=0.267, w=0.335, track=1.58, design='dish', n=5),
    ),
    arch_gap=0.022,
    round_front=0.20, round_front_p=3.0, round_rear=0.18, round_rear_p=3.0,
    nose_profile=[(0.18, 0.10), (0.30, 0.06), (0.50, 0.025), (0.80, 0.0), (0.95, 0.0)],
    tail_profile=[(0.30, 0.08), (0.45, 0.025), (0.60, 0.0), (1.10, 0.0)],
    flare=dict(r=(0.03, 0.55, 0.04), f=(0.018, 0.5, 0.03)),
    sec=dict(
        zb=[(0, 0.36), (0.12, 0.30), (0.45, 0.22), (1.0, 0.15), (4.3, 0.15), (4.85, 0.18), (5.03, 0.22)],
        zs=[(0, 0.50), (1.09, 0.52), (2.5, 0.46), (4.04, 0.50), (5.03, 0.48)],
        ws=[(0, 0.93), (1.09, 0.95), (1.9, 0.945), (2.7, 0.935), (4.04, 0.945), (5.03, 0.92)],
        zbl=[(0, 0.94), (0.3, 1.01), (1.09, 1.02), (2.0, 0.995), (3.0, 0.965), (4.04, 0.935), (4.8, 0.91), (5.03, 0.85)],
        wbl=[(0, 0.91), (1.09, 0.94), (1.9, 0.925), (2.7, 0.915), (4.04, 0.93), (5.03, 0.90)],
        zt=[(0, 1.0), (0.1, 1.05), (0.22, 1.065), (0.5, 1.06), (0.95, 1.10), (1.35, 1.21), (1.75, 1.36), (2.1, 1.435), (2.8, 1.445), (3.05, 1.42),
            (3.55, 1.08), (3.72, 1.0), (4.2, 0.985), (4.75, 0.95), (4.95, 0.91), (5.03, 0.85)],
        wt0=[(0, 0.72), (0.9, 0.70), (1.6, 0.62), (2.5, 0.58), (3.1, 0.60), (3.6, 0.72), (5.03, 0.76)],
        rr=[(0, 0.04), (0.9, 0.07), (1.7, 0.11), (3.1, 0.10), (3.6, 0.05), (5.03, 0.04)],
        p=[(0, 0.12), (5.03, 0.12)],
        wb0=[(0, 0.65), (0.6, 0.72), (4.4, 0.72), (5.03, 0.66)],
        q=[(0, 5.0), (0.5, 4.0), (4.5, 4.0), (5.03, 5.0)],
        crown=[(0, 0.015), (1.0, 0.02), (2.0, 0.03), (3.1, 0.03), (3.7, 0.02), (5.03, 0.02)],
    ),
)

def cuts(D, body, M):
    R = K.rounded
    K.recess(body, R([(-0.74, 0.54), (0.74, 0.54), (0.76, 0.82), (-0.76, 0.82)], [0.04, 0.04, 0.06, 0.06], 6), 'front', 0.06, M['black'], mirror=False)
    K.recess(body, R([(-0.52, 0.29), (0.52, 0.29), (0.46, 0.43), (-0.46, 0.43)], 0.04, 6), 'front', 0.06, M['black'], mirror=False)
    K.recess(body, R([(-0.66, 0.32), (0.66, 0.32), (0.62, 0.45), (-0.62, 0.45)], 0.04, 6), 'rear', 0.05, M['black'], mirror=False)

def details(D, body, M):
    P = []
    R = K.rounded
    # glass
    P += K.decal('side_glass', R([(3.52, 1.0), (3.07, 1.36), (2.2, 1.385), (1.62, 1.12), (1.80, 1.02)],
                                 [0.02, 0.05, 0.08, 0.04, 0.03], 8), 'xz', body, M['glass'], offset=0.004)
    P += K.decal('bpillar', K.line_strip([(2.48, 1.0), (2.46, 1.39)], 0.05), 'xz', body, M['gloss'], offset=0.006, sub=3)
    P += K.decal('screen', R([(3.58, 0.73), (3.58, -0.73), (3.07, -0.60), (3.07, 0.60)], 0.04, 8), 'xy', body, M['glass'], offset=0.004)
    P += K.decal('backlight', R([(2.04, 0.57), (2.04, -0.57), (1.12, -0.68), (1.12, 0.68)], 0.06, 8), 'xy', body, M['glass'], offset=0.004)
    # grille mesh + lamps inside the grille recess
    for i in range(6):
        z = 0.575 + i * 0.042
        P += K.decal('gbar', [(-0.40, z), (0.40, z), (0.40, z + 0.012), (-0.40, z + 0.012)], 'front', body, M['carbon'], offset=0.004, sub=3)
    P += K.decal('lamp_body', R([(0.46, 0.61), (0.71, 0.61), (0.71, 0.76), (0.46, 0.76)], 0.03, 6), 'front', body, M['lampring'], mirror=True, offset=0.004)
    P += K.decal('lamp', R([(0.50, 0.65), (0.67, 0.65), (0.67, 0.72), (0.50, 0.72)], 0.02, 6), 'front', body, M['lamp'], mirror=True, offset=0.007)
    halo = R([(0.485, 0.635), (0.685, 0.635), (0.685, 0.735), (0.485, 0.735)], 0.03, 6)
    P += K.decal('halo', K.line_strip(halo + [halo[0]], 0.008), 'front', body, M['lamp'], mirror=True, offset=0.009, sub=3)
    chin = K.boxmesh('chin', [(4.80, -0.80, 0.16), (4.98, -0.72, 0.16), (4.98, 0.72, 0.16), (4.80, 0.80, 0.16),
                              (4.80, -0.80, 0.19), (4.97, -0.72, 0.19), (4.97, 0.72, 0.19), (4.80, 0.80, 0.19)])
    K.bevel(chin, 0.01, 3); K.set_mat(chin, M['black']); P.append(chin)
    # bonnet shut line and pins
    lid = [(3.72, 0.0), (3.72, 0.70), (4.96, 0.72), (4.98, 0.0)]
    lid = lid + [(x, -y) for (x, y) in reversed(lid[:-1])]
    P += K.decal('lid', K.line_strip(lid, 0.005), 'xy', body, M['black'], offset=0.005, sub=3)
    for y in (0.62, -0.62):
        P += K.decal('pin', R([(4.86, y - 0.03), (4.86, y + 0.03), (4.80, y + 0.03), (4.80, y - 0.03)], 0.03, 6), 'xy', body, M['chrome'], offset=0.006, sub=3)
    # bonnet scoop
    sc = K.boxmesh('scoop', [(3.80, -0.30, 0.95), (4.62, -0.25, 0.93), (4.62, 0.25, 0.93), (3.80, 0.30, 0.95),
                             (3.80, -0.27, 0.99), (4.56, -0.23, 1.035), (4.56, 0.23, 1.035), (3.80, 0.27, 0.99)])
    K.bevel(sc, 0.03, 5); K.set_mat(sc, M['paint']); P.append(sc)
    mouth = K.boxmesh('mouth', [(4.55, -0.19, 0.965), (4.60, -0.19, 0.96), (4.60, 0.19, 0.96), (4.55, 0.19, 0.965),
                                (4.55, -0.19, 1.02), (4.60, -0.19, 1.02), (4.60, 0.19, 1.02), (4.55, 0.19, 1.02)])
    K.bevel(mouth, 0.008, 2); K.set_mat(mouth, M['black']); P.append(mouth)
    # sides: door cut, handle, rocker, fender vent
    P += K.decal('doorF', K.line_strip([(3.55, 0.34), (3.60, 0.70), (3.55, 1.0)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    P += K.decal('doorR', K.line_strip([(2.20, 0.32), (2.16, 0.70), (2.14, 1.0)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    P += K.decal('handle', R([(2.30, 0.90), (2.50, 0.90), (2.50, 0.935), (2.30, 0.935)], 0.012, 4), 'xz', body, M['gloss'], offset=0.005, sub=3)
    P += K.decal('rocker', R([(1.50, 0.18), (3.65, 0.18), (3.65, 0.27), (1.50, 0.27)], 0.02, 3), 'xz', body, M['black'], offset=0.004, sub=3)
    P += K.decal('vent', R([(3.70, 0.66), (3.90, 0.70), (3.90, 0.76), (3.72, 0.73)], 0.015, 4), 'xz', body, M['black'], offset=0.004, sub=3)
    # rear: two slim tail blocks, black centre panel, ducktail
    P += K.decal('tail_surround', R([(0.24, 0.86), (0.80, 0.86), (0.80, 0.96), (0.24, 0.96)], 0.02, 4), 'rear', body, M['smoke'], mirror=True, offset=0.004)
    P += K.decal('tail', R([(0.28, 0.875), (0.78, 0.875), (0.78, 0.945), (0.28, 0.945)], 0.015, 4), 'rear', body, M['tail'], mirror=True, offset=0.007)
    for z in (0.895, 0.925):
        P += K.decal('led', K.line_strip([(0.30, z), (0.76, z)], 0.008), 'rear', body, M['led'], mirror=True, offset=0.010, sub=3)
    P += K.decal('centre', R([(-0.22, 0.86), (0.22, 0.86), (0.22, 0.96), (-0.22, 0.96)], 0.02, 4), 'rear', body, M['gloss'], offset=0.004, sub=3)
    P += K.decal('plate', R([(-0.26, 0.56), (0.26, 0.56), (0.26, 0.675), (-0.26, 0.675)], 0.01, 3), 'rear', body, M['plate'], offset=0.005, sub=3)
    # mirrors
    for s in (1, -1):
        m = K.blob('mirror', (3.38, s * 1.0, 1.05), (0.12, 0.075, 0.06), M); K.set_mat(m, M['paint']); P.append(m)
        st = K.blob('stalk', (3.42, s * 0.94, 1.02), (0.05, 0.06, 0.018), M); K.set_mat(st, M['black']); P.append(st)
    # exhausts: one big tip each side in the lower rear recess
    for y in (0.52, -0.52):
        e = K.cylinder('exhaust', 0.06, 0.16, (0.05, y, 0.37), seg=40, axis='y')
        e.rotation_euler = (0, math.pi / 2, 0); K.set_mat(e, M['chrome']); P.append(e)
    P += G.extras_from_sec(D, body, M, cowl=3.58, roofF=3.07, roofR=2.04, rearS=1.12, layout='front', bonnet=False, chrome=True,
                           side=[(3.52, 1.0), (3.07, 1.36), (2.2, 1.385), (1.62, 1.12), (1.80, 1.02)],
                           lamp=(0.46, 0.71, 0.66, 0.15), tailz=0.91, Wt=0.86, ze=0.37, ys=(0.52, -0.52), kind='box')
    return P

D['details'] = details
D['cuts'] = cuts
