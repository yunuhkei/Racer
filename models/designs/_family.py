# Family members built from a hand-made design: copy its numbers, then change paint, size and parts.
import sys, os, copy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
K = sys.modules['__main__']

def derive(base, cid, size_from, extra=None, **o):
    m = G.base(base)
    D = {k: (v if callable(v) else copy.deepcopy(v)) for k, v in m.D.items()}
    s = G.SPECS[cid]; b = G.SPECS[size_from]
    D['name'] = s['name']; D['paint'] = tuple(s['paint'])
    if s.get('rim'): D['rim'] = tuple(s['rim'])
    if s.get('caliper'): D['caliper'] = tuple(s['caliper'])
    D['post_scale'] = (s['L'] / b['L'], s['W'] / b['W'], s['H'] / b['H'])
    bd, bc = D.get('details'), D.get('cuts')
    def details(D_, body, M):
        P = bd(D_, body, M) if bd else []
        if extra: P += extra(D_, body, M) or []
        return P
    D['details'] = details
    for k, v in o.items():
        if k == 'sec':
            D['sec'].update(v)
        elif k == 'wheels':
            for a in v: D['wheels'][a].update(v[a])
        else:
            D[k] = v
    return D

def wing_on(D, kind, Wt=0.85):
    zt = K.pchip(D['sec']['zt'])
    deck = zt(0.5)
    return lambda D_, body, M: G.wing(M, kind, deck, Wt, zt)
