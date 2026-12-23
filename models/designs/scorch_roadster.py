# Scorch: an open mid-engine two-seater with side intakes, in the manner of a Porsche Boxster; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_h_scorch', body='open', spec=dict(roofR=2.70, rearS=3.15, head='frog', tail_='fullbar', wing='duck', sideIntake=0.4, hard=0.6))
