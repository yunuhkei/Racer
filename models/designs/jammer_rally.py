# Jammer Rally: generated from the car's game spec (_gen.py); original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_h_jammer', body='hatch', doors=4, spec=dict(head='slimgt', tail_='slash', grille='hex', wing='big', hard=0.6))
