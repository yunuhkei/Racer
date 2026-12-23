# Halcyon Roadster: an open two-seater with a long bonnet in the manner of a BMW Z4; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_roadster', body='open', spec=dict(roofR=2.77, rearS=3.10, head='angel', tail_='slash', grille='kidney', hard=0.75))
