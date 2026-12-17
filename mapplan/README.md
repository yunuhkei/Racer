# New county map: layout plan (step 1 of the map rebuild)

Owner: the old map mixes three kinds of game (long racing-game highways, tight free-roam city streets, city-builder terrain). The new one is an original county,
the same size (10.2 km square), with a city plus countryside and highways, built for driving at full speed, with hills where you still stay on the road.

- `layout_v2.png`: the plan to approve (north up). v2: no grid streets anywhere (owner: "why are there still grid cities"); every town is a ring boulevard, an inner loop and curved avenues. (`layout_v1.png` had grid towns.)
- `layout_v2.json`: the same plan as data (coast, lakes, districts, town grids, every road as control points with its class). x east, z south, metres, -5120..5120.
- `layout.py`: draws both (`python3 mapplan/layout.py` from the repo root).

Road classes: H highway (4-6 lanes, wide sweeping curves only), A main road (2-4 lanes, sweeping), B country road (2 lanes, flowing), P mountain pass (the only hairpins).

Next steps once the layout is approved: 2) terrain and roads, drivable but empty; 3) the city and towns; 4) garages, events, story and everything else moved onto it.

## v3 (current): `county_v3.png`, made by `county.py`
Owner feedback on v2: "lack of effort" compared with the reference maps. v3 is a full map render:
shaded terrain from a height map (mountains, mesas, hills), farm fields, forests, beaches, rivers, a salt flat;
towns built from irregular blocks (Voronoi cells, boulevards along block edges, no grids) with buildings, shadows, parks;
landmarks (circuit, airfield, docks, marina, stadium, golf, ski area, quarry, wind and solar farms, lighthouse);
highways with interchanges, bridges and route shields. `county_v3.json` holds the coast, lakes, rivers, roads and town blocks.

## v4 (current): `county_v4.png`, made by `county4.py`
Owner feedback on v3: the road layout had "no soul" next to the reference maps, and no oval towns.
- Each road is a list of places it must pass. Between them it is routed over the height map (A* with a grade limit per class: highways 5%, main 7.5%, country 10%, passes 14%) inside a corridor, then smoothed to its class's curve size. So roads follow river valleys, the coast, the lake shore and the desert canyon; passes climb in hairpins.
- The land is graded round the highway and main-road corridors and carved into valleys (Frost Valley, river valleys, the canyon).
- Towns grow along spines (Bayport round the head of the bay and up the river; Coral Point along the beach; Millbrook at a crossroads; Pinecrest along its valley; Sundown along the Strip). Blocks are Voronoi cells with seeds paired across spines, the river and roads.

## v5 (current): `county_v5.png`, made by `county5.py`
Owner feedback on v4: still lacked energy; towns should be backdrops with main roads through them, like the reference racing maps (no big drivable cities).
- Towns are scenery: building blocks grow along the roads that pass through them, alleys are not drivable. Only the main roads through a town are roads.
- More loops and cross-links (44 roads), dirt shortcuts with jumps, two highway tunnels, roads drawn bolder.

## In the game (batch 169)
county5.py's last block exports `assets/map2/` (grid.bin, map2.json, map.jpg); build.py embeds them and `src/19_map2.js` builds the county from them when NEW MAP is on (pause > CONTROLS, or `?map=2`). Re-run `python3 mapplan/county5.py` after changing the plan, then build.
