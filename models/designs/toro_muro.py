# Toro Muro: a flat, sharp-edged wedge with NACA side ducts, square lamps and a huge wing, in the manner of a Lamborghini Countach; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('t3', spec=dict(head='square', tail_='cquad', sideIntake=0.6, wing='big', hard=1.0, louvres=5),
           zt_f=[(0.0, 0.40), (0.10, 0.52), (1.40, 0.76), (2.20, 1.12), (2.55, 1.12), (3.30, 0.96), (3.90, 0.94), (4.10, 0.92), (4.14, 0.86)])
