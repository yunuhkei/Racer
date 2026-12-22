# Kestrel RS: the track version of the Kestrel: swan-neck wing, bonnet vents, stripes. Original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _family as F
K = sys.modules['__main__']
def extra(D, body, M):
    P = []
    R = K.rounded
    for y0, y1 in ((0.10, 0.34), (-0.34, -0.10)):
        P += K.decal('hoodvent', R([(4.02, y0), (4.02, y1), (3.62, y1), (3.62, y0)], 0.03, 5), 'xy', body, M['black'], offset=0.005)
    for yc in (0.12, -0.12):
        P += K.decal('stripe', [(0.05, yc - 0.05), (4.47, yc - 0.05), (4.47, yc + 0.05), (0.05, yc + 0.05)], 'xy', body, M['caliper'], offset=0.006, sub=5)
    return P
D = F.derive('kestrel_s', 'k3', 'k1', extra=extra, wheels=dict(f=dict(design='blade', n=6, w=0.255), r=dict(design='blade', n=6, w=0.32)))
_w = F.wing_on(D, 'gt', 0.80)
_bd = D['details']
D['details'] = lambda D_, body, M: _bd(D_, body, M) + _w(D_, body, M)
