# Sprite Zero: an open frame car with a bare tube chassis, almost no body and a tall wing, in the manner of an Ariel Atom; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
def frame(D, body, M):
    g = D['_G']; L, zt = g['L'], g['zt']; P = []
    ck = D['cockpit']; x0, x1, hw = ck['x0'], ck['x1'], ck['hw']
    zt0 = 0.95; r = 0.022; m = M['paint']
    for y in (hw + 0.04, -hw - 0.04):
        P.append(G.tube('rail', (0.35, y * 0.8, 0.42), (L - 0.70, y * 0.9, 0.52), r, m))          # top rail
        P.append(G.tube('rail', (x0 - 0.10, y, zt0), (x1 + 0.35, y * 0.9, 0.58), r, m))           # cowl brace
        P.append(G.tube('rail', (x0 - 0.10, y, zt0), (0.35, y * 0.8, 0.42), r, m))                 # rear stay
        P.append(G.tube('rail', (x0 - 0.10, y, zt0), (x0 - 0.10, y * 0.9, 0.30), r, m))            # hoop leg
        P.append(G.tube('rail', (x1 + 0.35, y * 0.9, 0.58), (x1 + 0.35, y * 0.9, 0.28), r, m))
    P.append(G.tube('rail', (x0 - 0.10, hw + 0.04, zt0), (x0 - 0.10, -hw - 0.04, zt0), r, m))    # hoop top
    return P
D = G.make('l3', body='open', more=frame, spec=dict(head='round', tail_='twinround', wing='big', hard=0.8, roofR=1.95, rearS=2.60))
