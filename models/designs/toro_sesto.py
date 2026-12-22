# Toro Sesto: the hybrid Toro: the Toro Diez's lines, mesh wheels, triple-dash tail lamps, carbon lip. Original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _family as F
K = sys.modules['__main__']
def extra(D, body, M):
    P = []
    for i in range(3):
        y = 0.40 + i * 0.16
        P += K.decal('dash', K.rounded([(y, 0.70), (y + 0.11, 0.70), (y + 0.11, 0.735), (y, 0.735)], 0.008, 3), 'rear', body, M['led'], mirror=True, offset=0.009, sub=3)
    return P
D = F.derive('toro_diez', 't4', 't1', extra=extra, wheels=dict(f=dict(design='mesh', n=10), r=dict(design='mesh', n=10)))
_w = F.wing_on(D, 'lip', 0.86)
_bd = D['details']
D['details'] = lambda D_, body, M: _bd(D_, body, M) + _w(D_, body, M)
