# Car models (Blender)

Original car models for the PC version, built by script in Blender 4.2 (no hand modelling).

- `carkit.py`: the builder. A car is a design table: cross-sections along the car (floor, widest
  line, belt crease, glasshouse, roof corner, crown) turned into a lofted body. Wheel arches and
  intakes are cut in with booleans. Glass, lamps, shut lines and trim are thin decals projected onto the body.
  Wheels are built on a lathe, with tyre, rim, spokes, hub, brake disc and caliper.
- `designs/*.py`: one file per car (dimensions in metres, x forward, front bumper at x = L).

Run (renders a studio shot per view, plus `GLB=1` to export a .glb for the game):

    blender -b --factory-startup -P carkit.py -- kestrel_s out front34,rear34,side,low

Views: front34, rear34, side, front, rear, top, low. Env: SAMPLES, RX, RY, EXPO, GLB, BLEND.

Test cars (batch 1): Kestrel S (rear-engine coupe), Toro Diez (mid-engine wedge), Union Hellion
(drag muscle). Each takes the type, size and stance of a real-car class; the details are original.
