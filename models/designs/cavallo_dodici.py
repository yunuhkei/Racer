# Cavallo Dodici: a front-engine V12 GT with a very long bonnet and the cabin set far back, in the manner of a Ferrari 812; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('c2', spec=dict(head='swept', tail_='twinround', grille='wide', hard=0.55, cowl=2.12, roofF=2.86, roofR=3.30, rearS=4.15))
