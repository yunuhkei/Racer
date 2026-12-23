# Bruiser SUV: a sleek luxury SUV with a floating roof and a clamshell bonnet, in the manner of a Range Rover Sport; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_n_bruiser', body='suv', doors=4, cab_k=0.80,
           spec=dict(head='slimgt', tail_='slim', grille='wide', hard=0.7, roofF=1.98, roofR=4.55, nose=1.06, hood=1.22, roof2='gloss'),
           zt_f=[(0.0, 1.00), (0.12, 1.12), (0.6, 1.19), (1.32, 1.24), (1.98, 1.78), (3.2, 1.80), (4.55, 1.74), (4.80, 1.62), (4.88, 1.30)],
           zbl_f=[(0.05, 0.98), (0.6, 1.10), (1.40, 1.13), (3.5, 1.17), (4.7, 1.20), (4.88, 1.10)])
