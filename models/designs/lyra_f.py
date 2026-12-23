# Lyra F: generated from the car's game spec (_gen.py); original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('j3', spec=dict(head='boomer', tail_='tri', grille='hex', wing='lip', hard=0.75))
