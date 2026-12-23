# Stiletto Super: generated from the car's game spec (_gen.py); original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_super', spec=dict(head='swept', tail_='twinround', sideIntake=0.5, hard=0.55))
