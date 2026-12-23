# Drifter: a small front-engine coupe with a long bonnet and a short boot, in the manner of a Toyota GR86; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_n_drifter', spec=dict(roofR=2.88, rearS=3.55, head='slimgt', tail_='slash', wing='duck', exhS='twin', hard=0.7))
