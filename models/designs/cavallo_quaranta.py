# Cavallo Quaranta: a low, flat, square-cut mid-engine car with a full-width wing, louvred rear screen and four round tail lamps, in the manner of a Ferrari F40; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('c4', spec=dict(head='square', tail_='quadround', wing='big', hard=1.0, louvres=6, intake='wide'),
           zt_f=[(0.0, 0.42), (0.10, 0.54), (1.40, 0.77), (2.20, 1.12), (2.45, 1.12), (3.30, 0.97), (4.25, 0.95), (4.40, 0.94), (4.45, 0.86)])
