# Pebble Coupe: a small, upright three-door hatch with round lamps and a contrast roof, in the manner of a Mini Cooper S; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_coupe', body='hatch', doors=2, cab_k=0.78, round_front=0.42, round_front_p=2.0,
           spec=dict(head='mini', tail_='vert', grille='wide', roof2='plate', hard=0.4, roofR=3.55),
           zt_f=[(0.0, 0.68), (0.12, 0.82), (0.6, 0.90), (1.30, 0.97), (1.88, 1.39), (3.0, 1.42), (3.55, 1.40), (3.80, 1.30), (3.88, 1.02)])
