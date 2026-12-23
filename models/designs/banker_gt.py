# Banker GT: a heavy luxury GT with a big mesh grille, four round lamps and broad rear haunches, in the manner of a Bentley Continental GT; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_n_banker', spec=dict(head='quad', tail_='twinround', grille='mesh', chromeTrim=1, hard=0.45), flare=dict(r=(0.035, 0.6, 0.03), f=(0.012, 0.45, 0.02)))
