# Baron M-Four: a two-door sports saloon with a separate boot and tall twin grilles, in the manner of a BMW M4; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('b1', body='notch', seats=4, spec=dict(head='angel', tail_='boomer', grille='kidney', kid=(0.10, 0.18, 0.06), hard=0.8, roofR=3.10, rearS=3.70, deck=1.02))
