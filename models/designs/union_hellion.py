# Union Hellion: drag-strip muscle coupe. Original design in the spirit of a modern American muscle car:
# long flat bonnet with a big scoop, upright full-width grille, short tall glasshouse, fat rear drag tyres.
import sys, math
K = sys.modules['__main__']

D = dict(
    name='Union Hellion', L=5.03, axle=(1.09, 4.04), paint=(150, 24, 24), metal=0.4,
    rim=(28, 28, 30), rim_rough=0.2, caliper=(220, 30, 30), steer=6, sun=220,
    wheels=dict(
        f=dict(r=0.350, rim_r=0.267, w=0.245, track=1.60, design='split', n=5),
        r=dict(r=0.372, rim_r=0.267, w=0.335, track=1.58, design='dish', n=5),
    ),
    arch_gap=0.03,
    round_front=0.12, round_front_p=5.0, round_rear=0.12, round_rear_p=5.0,
    flare=dict(r=(0.012, 0.6, 0.02), f=(0.006, 0.5, 0.01)),
    sec=dict(
        zb=[(0, 0.33), (0.4, 0.22), (1.0, 0.15), (4.3, 0.15), (5.03, 0.22)],
        zs=[(0, 0.70), (1.09, 0.72), (2.5, 0.70), (4.04, 0.72), (5.03, 0.68)],
        ws=[(0, 0.93), (1.09, 0.96), (2.5, 0.95), (4.04, 0.955), (5.03, 0.925)],
        zbl=[(0, 0.95), (0.3, 0.99), (1.09, 1.0), (2.0, 0.98), (3.0, 0.96), (4.04, 0.93), (4.8, 0.90), (5.03, 0.86)],
        wbl=[(0, 0.91), (1.09, 0.935), (2.5, 0.92), (4.04, 0.93), (5.03, 0.905)],
        zt=[(0, 0.99), (0.25, 1.03), (0.8, 1.05), (1.35, 1.10), (1.75, 1.32), (2.1, 1.44), (2.8, 1.45), (3.05, 1.42),
            (3.55, 1.08), (3.7, 1.0), (4.2, 0.98), (4.8, 0.95), (5.03, 0.92)],
        wt0=[(0, 0.72), (1.2, 0.72), (1.7, 0.60), (2.5, 0.58), (3.1, 0.60), (3.6, 0.72), (5.03, 0.76)],
        rr=[(0, 0.05), (1.3, 0.06), (1.8, 0.10), (3.1, 0.10), (3.6, 0.05), (5.03, 0.04)],
        p=[(0, 0.2), (5.03, 0.2)],
        wb0=[(0, 0.65), (0.6, 0.72), (4.4, 0.72), (5.03, 0.66)],
        q=[(0, 3.6), (5.03, 3.6)],
        crown=[(0, 0.015), (1.3, 0.015), (2.0, 0.03), (3.1, 0.03), (3.7, 0.02), (5.03, 0.02)],
    ),
)

def cuts(D, body, M):
    R = K.rounded
    K.recess(body, R([(-0.82, 0.56), (0.82, 0.56), (0.84, 0.86), (-0.84, 0.86)], [0.03, 0.03, 0.05, 0.05], 6), 'front', 0.07, M['black'], mirror=False)
    K.recess(body, R([(-0.56, 0.28), (0.56, 0.28), (0.50, 0.44), (-0.50, 0.44)], 0.04, 6), 'front', 0.07, M['black'], mirror=False)
    K.recess(body, R([(-0.78, 0.30), (0.78, 0.30), (0.74, 0.44), (-0.74, 0.44)], 0.04, 6), 'rear', 0.06, M['black'], mirror=False)

def details(D, body, M):
    P = []
    R = K.rounded
    # glass
    P += K.decal('side_glass', R([(3.52, 1.005), (3.07, 1.36), (2.2, 1.385), (1.84, 1.10), (1.92, 1.005)],
                                 [0.02, 0.05, 0.08, 0.04, 0.03], 8), 'xz', body, M['glass'], offset=0.004)
    P += K.decal('bpillar', K.line_strip([(2.48, 1.0), (2.46, 1.39)], 0.05), 'xz', body, M['gloss'], offset=0.006, sub=3)
    P += K.decal('screen', R([(3.58, 0.73), (3.58, -0.73), (3.07, -0.60), (3.07, 0.60)], 0.04, 8), 'xy', body, M['glass'], offset=0.004)
    P += K.decal('backlight', R([(2.05, 0.58), (2.05, -0.58), (1.42, -0.68), (1.42, 0.68)], 0.05, 8), 'xy', body, M['glass'], offset=0.004)
    # grille mesh + lamps inside the grille recess
    for i in range(6):
        z = 0.59 + i * 0.045
        P += K.decal('gbar', [(-0.46, z), (0.46, z), (0.46, z + 0.012), (-0.46, z + 0.012)], 'front', body, M['carbon'], offset=0.004, sub=3)
    P += K.decal('lamp_body', R([(0.52, 0.64), (0.80, 0.64), (0.80, 0.79), (0.52, 0.79)], 0.03, 6), 'front', body, M['lampring'], mirror=True, offset=0.004)
    P += K.decal('lamp', R([(0.56, 0.68), (0.76, 0.68), (0.76, 0.75), (0.56, 0.75)], 0.02, 6), 'front', body, M['lamp'], mirror=True, offset=0.007)
    halo = R([(0.545, 0.665), (0.775, 0.665), (0.775, 0.765), (0.545, 0.765)], 0.03, 6)
    P += K.decal('halo', K.line_strip(halo + [halo[0]], 0.008), 'front', body, M['lamp'], mirror=True, offset=0.009, sub=3)
    P += K.decal('splitter', R([(-0.86, 0.19), (0.86, 0.19), (0.84, 0.23), (-0.84, 0.23)], 0.01, 3), 'front', body, M['black'], offset=0.005, sub=3)
    # bonnet shut line and pins
    lid = [(3.72, 0.0), (3.72, 0.70), (4.96, 0.72), (4.98, 0.0)]
    lid = lid + [(x, -y) for (x, y) in reversed(lid[:-1])]
    P += K.decal('lid', K.line_strip(lid, 0.005), 'xy', body, M['black'], offset=0.005, sub=3)
    for y in (0.62, -0.62):
        P += K.decal('pin', R([(4.86, y - 0.03), (4.86, y + 0.03), (4.80, y + 0.03), (4.80, y - 0.03)], 0.03, 6), 'xy', body, M['chrome'], offset=0.006, sub=3)
    # bonnet scoop
    sc = K.boxmesh('scoop', [(3.95, -0.30, 0.95), (4.70, -0.24, 0.95), (4.70, 0.24, 0.95), (3.95, 0.30, 0.95),
                             (3.95, -0.28, 1.04), (4.62, -0.22, 1.09), (4.62, 0.22, 1.09), (3.95, 0.28, 1.04)])
    K.bevel(sc, 0.02, 4); K.set_mat(sc, M['paint']); P.append(sc)
    mouth = K.boxmesh('mouth', [(4.60, -0.20, 1.0), (4.64, -0.20, 1.0), (4.64, 0.20, 1.0), (4.60, 0.20, 1.0),
                                (4.60, -0.20, 1.075), (4.64, -0.20, 1.075), (4.64, 0.20, 1.075), (4.60, 0.20, 1.075)])
    K.bevel(mouth, 0.008, 2); K.set_mat(mouth, M['black']); P.append(mouth)
    # sides: door cut, handle, rocker, fender vent
    P += K.decal('doorF', K.line_strip([(3.55, 0.34), (3.60, 0.70), (3.55, 1.0)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    P += K.decal('doorR', K.line_strip([(2.20, 0.32), (2.16, 0.70), (2.14, 1.0)], 0.004), 'xz', body, M['black'], offset=0.005, sub=3)
    P += K.decal('handle', R([(2.30, 0.90), (2.50, 0.90), (2.50, 0.935), (2.30, 0.935)], 0.012, 4), 'xz', body, M['gloss'], offset=0.005, sub=3)
    P += K.decal('rocker', R([(1.50, 0.18), (3.65, 0.18), (3.65, 0.27), (1.50, 0.27)], 0.02, 3), 'xz', body, M['black'], offset=0.004, sub=3)
    P += K.decal('vent', R([(3.70, 0.66), (3.90, 0.70), (3.90, 0.76), (3.72, 0.73)], 0.015, 4), 'xz', body, M['black'], offset=0.004, sub=3)
    # rear: two slim tail blocks, black centre panel, ducktail
    P += K.decal('tail_surround', R([(0.24, 0.86), (0.88, 0.86), (0.88, 0.96), (0.24, 0.96)], 0.02, 4), 'rear', body, M['smoke'], mirror=True, offset=0.004)
    P += K.decal('tail', R([(0.28, 0.875), (0.86, 0.875), (0.86, 0.945), (0.28, 0.945)], 0.015, 4), 'rear', body, M['tail'], mirror=True, offset=0.007)
    for z in (0.895, 0.925):
        P += K.decal('led', K.line_strip([(0.30, z), (0.84, z)], 0.008), 'rear', body, M['led'], mirror=True, offset=0.010, sub=3)
    P += K.decal('centre', R([(-0.22, 0.86), (0.22, 0.86), (0.22, 0.96), (-0.22, 0.96)], 0.02, 4), 'rear', body, M['gloss'], offset=0.004, sub=3)
    P += K.decal('plate', R([(-0.26, 0.56), (0.26, 0.56), (0.26, 0.675), (-0.26, 0.675)], 0.01, 3), 'rear', body, M['plate'], offset=0.005, sub=3)
    lip = K.boxmesh('lip', [(0.02, -0.80, 1.02), (0.22, -0.80, 1.035), (0.22, 0.80, 1.035), (0.02, 0.80, 1.02),
                            (0.02, -0.80, 1.075), (0.20, -0.80, 1.05), (0.20, 0.80, 1.05), (0.02, 0.80, 1.075)])
    K.bevel(lip, 0.01, 3); K.set_mat(lip, M['paint']); P.append(lip)
    # mirrors
    for s in (1, -1):
        m = K.blob('mirror', (3.38, s * 1.0, 1.05), (0.12, 0.075, 0.06), M); K.set_mat(m, M['paint']); P.append(m)
        st = K.blob('stalk', (3.42, s * 0.94, 1.02), (0.05, 0.06, 0.018), M); K.set_mat(st, M['black']); P.append(st)
    # exhausts: one big tip each side in the lower rear recess
    for y in (0.62, -0.62):
        e = K.cylinder('exhaust', 0.06, 0.16, (0.05, y, 0.37), seg=40, axis='y')
        e.rotation_euler = (0, math.pi / 2, 0); K.set_mat(e, M['chrome']); P.append(e)
    return P

D['details'] = details
D['cuts'] = cuts
