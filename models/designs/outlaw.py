# Outlaw: a big four-door muscle saloon with a long bonnet and a full-width tail lamp, in the manner of a Dodge Charger; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_h_outlaw', body='saloon', doors=4, spec=dict(head='square', tail_='fullbar', grille='wide', hard=0.75, rearS=4.30))
