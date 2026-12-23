# Warden SUV: a full-size body-on-frame SUV in the manner of a Chevrolet Tahoe; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
# tall flat bonnet, blunt upright front, a flat roof carried to an upright tailgate
D = G.make('cc_h_warden', body='suv', doors=4, cab_k=0.84,
           spec=dict(head='square', tail_='vert', chromeTrim=1, roofRails=1, hard=0.85, roofF=2.02, roofR=4.80, nose=1.14, hood=1.30),
           zt_f=[(0.0, 1.08), (0.10, 1.20), (0.55, 1.27), (1.40, 1.31), (2.02, 1.90), (3.4, 1.93), (4.80, 1.91), (5.08, 1.80), (5.18, 1.42)],
           zbl_f=[(0.05, 1.02), (0.6, 1.16), (1.45, 1.20), (3.5, 1.24), (4.9, 1.24), (5.18, 1.12)])
