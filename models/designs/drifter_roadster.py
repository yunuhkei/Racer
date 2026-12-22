# Drifter Roadster: generated from the car's game spec (_gen.py); original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
# a short hardtop (the game spec has only a roll hoop)
D = G.make('cc_n_drifter', spec=dict(roofR=2.743, rearS=3.043))
