# Kestrel Turbo: the Kestrel S body, wider at the rear, intakes ahead of the rear wheels, a raised lip. Original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _family as F
K = sys.modules['__main__']
D = F.derive('kestrel_s', 'k2', 'k1', wheels=dict(f=dict(design='twist', n=7), r=dict(design='twist', n=7, w=0.315)))
D['sec']['ws'] = [(x, w + (0.03 if x < 1.7 else 0.0)) for x, w in D['sec']['ws']]
D['sec']['wbl'] = [(x, w + (0.025 if x < 1.7 else 0.0)) for x, w in D['sec']['wbl']]
_w = F.wing_on(D, 'duck', 0.84)
_bc = D['cuts']
def cuts(D_, body, M):
    _bc(D_, body, M)
    K.recess(body, K.rounded([(1.92, 0.78), (1.60, 0.80), (1.56, 0.52), (1.80, 0.50)], [0.04, 0.05, 0.06, 0.05], 6), 'xz', 0.07, M['black'])
D['cuts'] = cuts
_bd = D['details']
D['details'] = lambda D_, body, M: _bd(D_, body, M) + _w(D_, body, M)
