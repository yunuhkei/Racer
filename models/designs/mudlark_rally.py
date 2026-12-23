# Mudlark Rally: a four-door rally saloon with a bonnet scoop and a tall wing, in the manner of a Subaru WRX STI; original design.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gen as G
D = G.make('cc_rally', body='saloon', doors=4, spec=dict(roofR=3.28, rearS=3.78, deck=1.05, head='boomer', tail_='boomer', scoop=1, wing='big', hard=0.6))
