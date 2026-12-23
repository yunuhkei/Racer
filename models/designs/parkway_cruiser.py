# Parkway Cruiser: a four-door executive saloon in the manner of a Mercedes E-Class; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_n_cruiser', body='saloon', doors=4, spec=dict(head='slimgt', tail_='slim', chromeTrim=1, hard=0.55, rearS=3.92, deck=1.02))
