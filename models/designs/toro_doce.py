# Toro Doce: the bigger V12 Toro: the Toro Diez's lines stretched longer and wider, carbon lip, more louvres. Original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _family as F
K = sys.modules['__main__']
def extra(D, body, M):
    P = []
    for x in (1.45, 1.32):
        P += K.decal('bar', [(x + 0.03, 0.50), (x + 0.03, -0.50), (x, -0.50), (x, 0.50)], 'xy', body, M['paint'], offset=0.007, sub=3)
    P += K.decal('ydrl', K.line_strip([(0.50, 0.40), (0.62, 0.47), (0.80, 0.50)], 0.012), 'front', body, M['lamp'], mirror=True, offset=0.010)
    return P
D = F.derive('toro_diez', 't2', 't1', extra=extra, wheels=dict(f=dict(design='twist', n=7), r=dict(design='twist', n=7)))
_w = F.wing_on(D, 'lip', 0.86)
_bd = D['details']
D['details'] = lambda D_, body, M: _bd(D_, body, M) + _w(D_, body, M)
