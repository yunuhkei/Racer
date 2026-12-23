# Nightjar GT: a two-seat GT with a very long bonnet, the cabin far back and a tall vertical-bar grille, in the manner of a Mercedes-AMG GT; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_h_wraith', spec=dict(head='swept', tail_='slim', grille='vbars', wing='lip', hard=0.45, cowl=2.02, roofF=2.72, roofR=3.20, rearS=4.05))
