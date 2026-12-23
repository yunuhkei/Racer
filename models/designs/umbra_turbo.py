# Umbra Turbo: a low open mid-engine hypercar with exhausts pointing up out of the engine cover, in the manner of a Porsche 918 Spyder; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_phantom', body='open', spec=dict(roofR=2.95, rearS=3.40, head='frog', tail_='fullbar', exhS='top', wing='big', hard=0.8))
