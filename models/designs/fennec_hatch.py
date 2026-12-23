# Fennec Hatch: a five-door hot hatch in the manner of a VW Golf GTI; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
# short blunt bonnet, the roof falling to a raked tailgate
D = G.make('cc_n_courier', body='hatch', doors=4,
           spec=dict(head='slimgt', tail_='slim', hard=0.6, nose=0.74, roofR=3.55),
           zt_f=[(0.0, 0.76), (0.20, 0.85), (0.80, 0.93), (1.20, 0.97), (1.80, 1.44), (2.7, 1.46), (3.55, 1.42), (4.05, 1.18), (4.24, 1.02), (4.29, 0.90)])
