# Union GT: a very low mid-engine racer with swept lamps and big round hollow tail lamps, in the manner of a Ford GT; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('u1', spec=dict(head='swept', tail_='ring', sideIntake=0.6, wing='lip', hard=0.85, stripes=1))
