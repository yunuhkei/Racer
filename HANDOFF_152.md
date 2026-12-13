# Handoff after batch 152 (health stations)

Read this, then `NEXT_PROMPT_CLEANUP.md`, `README.md` (last few batch lines) and `HANDOFF.md` (hard rules). The rules in `NEXT_PROMPT_CLEANUP.md` win where they differ.

## Owner rules (short version)
- Push straight to main: `git push -q https://github.com/yunuhkei/Racer.git main`. No pull requests. Commit and push after every change.
- Commit as the repo's last author: `git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -qm "..."`.
  No AI model names anywhere (commits, code, docs), no co-author line naming one.
- Replies: very short (the owner reads on a phone), in mph, end every reply with "Headless only, not tested on a phone."
  Send a screenshot when something visible changes.
- Never make races shorter or change anything that wasn't asked for. Compare event and story lengths before and after.
- No Math.random in the simulation. Never touch Close_Call.html / Close_Call.backup.html. Keep the phone fast (`tests/rbudget.js`).

## What batch 152 did (owner asked: "do the gas-station treatment for the health stations, like 30")
Health stations = the drive-through repair shops (`REPAIRS`).
- `src/21_terrain.js` `pickRepairs`: collects every valid spot (every 50 m, both sides of each wide road), then picks the spot
  farthest from all stations so far, again and again, until none is `RP_GAP` (600 m) away. The slip road is only checked for picked spots.
  Result: **26 stations** (was 9), closest pair 617 m.
  - Kept for 300 mph: no crest sharper than 900 m radius along the slip road (dips allowed to 270 m), no bend under 200 m radius.
    Relaxing these near-bay-only got 30 stations but the car got thrown at 200-300 mph and hit trees. 26 is the most I found that stays safe.
  - Own-road junctions only need 40 m (side roads crossing the slip road where it is within 6 m of the lane are allowed).
  - Stations keep 90 m from every race/story start (`evS`), because a start next to a shop slides along the road and changes the route.
  - Ground may be up to `RP_FLAT` (12 m) off the road.
- `carveRepairs`: levels the whole strip from the lane out past the slip road (8 m) and 6 m round the bay, banks beyond; nearest slip-road point sets the height;
  may raise ground under a road to 0.35 m below it (the strip sagged); never digs under another road.
- `src/22_build5_city.js`: slip road paving is now sloped pieces (`pslope`), not flat slabs (they stepped on hills).
- `src/24_signals.js`: signal poles skip slip roads (one stood on one).
- `pickStops` gas choice: Margo's stays the stop at (-1152, 2429) and no other stop nearer the story point sells gas (a new stop had taken over Margo's).
- `src/74_story1_script.js` Deacon's Run: `s0: 0.57` pins the start where it always was; `src/68_events2_run.js` `evBuild0` reads `d.s0`.
- New `tests/rhealth.js` (count, spacing, coverage, level ground), in `tests/run_quick.sh`. `tests/rrepair.js` now wants at least 24, 600 m apart.

## Test status of the pushed build
Passed: rrepair (every station at 45/60/200/300 mph, no wall hits; the old build failed one at 300 mph), rhealth, rgas, rroutes, rnarrow,
rcoast, rmenus. All 57 event lengths and all 19 story race lengths identical to batch 150.
**Not finished:**
- `tests/rtrail.js` check 4 (cops reach you parked in a field off `ring`) failed twice on the new build, passes on the old one. A new station
  (rp5) is 270 m from that field. Run alone with traffic, the cop reached the car in ~15 s, so it may be state/order dependent.
  Next step: rerun it alone; if it still fails, log cop positions inside the real test to see where they stall (station walls? banks?).
- `tests/rbudget.js` (frame cost: 26 stations instead of 9 add geometry) and `tests/rscenery.js` not run on the final build. Run them one at a time
  (timing checks are noisy when tests run in parallel). rscenery checks 4 and 5 failed before this batch too.
- `tests/revents.js` was started but not read on the final build.
- rlong (bot race times) not run.

## Still open from the cleanup list
- J (bumps): waiting on the owner: which city, and which bumps.
- M part 2 (world pop-in / draw distance): no triangle headroom on Low/Medium; needs impostors. Not started.
- N (cutscenes): not started.

Scratch tools used (not in the repo): build to a scratch path with `python3 build.py /path/X.html`, then run tests with `RFILE=/path/X.html node tests/X.js`.
