# New county map: layout plan (step 1 of the map rebuild)

Owner: the old map mixes three kinds of game (long racing-game highways, tight free-roam city streets, city-builder terrain). The new one is an original county,
the same size (10.2 km square), with a city plus countryside and highways, built for driving at full speed, with hills where you still stay on the road.

- `layout_v2.png`: the plan to approve (north up). v2: no grid streets anywhere (owner: "why are there still grid cities"); every town is a ring boulevard, an inner loop and curved avenues. (`layout_v1.png` had grid towns.)
- `layout_v2.json`: the same plan as data (coast, lakes, districts, town grids, every road as control points with its class). x east, z south, metres, -5120..5120.
- `layout.py`: draws both (`python3 mapplan/layout.py` from the repo root).

Road classes: H highway (4-6 lanes, wide sweeping curves only), A main road (2-4 lanes, sweeping), B country road (2 lanes, flowing), P mountain pass (the only hairpins).

Next steps once the layout is approved: 2) terrain and roads, drivable but empty; 3) the city and towns; 4) garages, events, story and everything else moved onto it.
