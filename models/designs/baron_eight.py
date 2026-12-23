# Baron Eight: a low futuristic hybrid coupe with a black roof, thin lamps and floating panels, in the manner of a BMW i8; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('b2', spec=dict(head='blade', tail_='tri', grille='kidney', kid=(0.07, 0.05, 0.03), roof2='gloss', hard=0.9, stripes=0))
