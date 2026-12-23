# Godzilla R: a boxy, muscular four-seat coupe with four round tail lamps and a tall wing, in the manner of a Nissan GT-R; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('j1', seats=4, spec=dict(head='boomer', tail_='quadround', grille='wide', wing='gt', hard=1.0, rearS=4.10, deck=1.04))
