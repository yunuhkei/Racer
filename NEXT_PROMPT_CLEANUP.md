# Next sessions: the cleanup list (written after batch 139)

Paste to a new session: **"Work on yunuhkei/Racer. Read NEXT_PROMPT_CLEANUP.md, README.md and HANDOFF.md first, then do the next unchecked batch below."**

## Rules (the owner's, all of them)
- Push straight to main: `git push https://github.com/yunuhkei/Racer.git main`. No pull requests, ever. Commit and push after every change.
- Commit as the repo's last author: `git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -qm "..."`. No AI model names in commits, code or docs, and no co-author line naming one.
- Talk in mph. Keep replies very short. End every reply with "Headless only, not tested on a phone."
- Send a screenshot when something visible changes.
- Don't make races shorter, and don't make anything else worse that wasn't asked for. Before and after each batch, compare race length, difficulty and speed (`tests/rlong.js`: harbor 184 s, mojave 359 s, down 228 s at batch 139; `tests/rstorydiff.js`).
- No `Math.random` in the simulation: use the seeded `TR.rng()`.
- Never modify `Close_Call.html` or `Close_Call.backup.html`.
- Keep the phone cool and fast (batch 133 cut phone heat): any draw-distance or world change must be measured for frame cost.
- Saves live in the phone's localStorage in 5 slots (`src/00_slots.js`): never rename or wipe a save key without migrating it.
- If something is unclear, ask the owner one short question rather than guess.

## How a batch is done
1. Edit `src/NN_*.js`.
2. Run `python3 build.py`, which builds `Racer_Prototype.html`.
3. Run the matching tests in `tests/`. They are headless Playwright via `tests/rlib.js`; a test that needs `assets/` files must load the page over a local http server, like `tests/rvox.js`.
4. Add a `* **Batch N: ...**` line to README.md after the last one.
5. Commit and push.
6. Take a screenshot if something visible changed.

The site is https://yunuhkei.github.io/Racer/ and redeploys on every push.

**Tests to re-run** after anything that touches them: rstory, revents, rlong, rslots, rcops2, rpolice, rvox, rnetsafe, and rnet2 (needs `PEER_MOD=<path to npm 'peer'>`).

## The list, in order (smallest risk first; one batch each unless noted)

**UI**
- [x] **A. Menus.** (batch 140) On every result and offer card, OK/CONTINUE sits on the LEFT and is the gold button. After a WIN, RESTART must not be where OK was: the owner restarted a race they had won by accident. DRIVE ON closes the garage menu. The big map pauses the game when not online. The pause menu is grouped into sections with a page for each: game / controls / sound / graphics / saves / online.
- [x] **B. Second control scheme** (batch 141) (a setting).
  - Hold anywhere on the screen to go.
  - On-screen BRAKE and DRIFT buttons.
  - Double tap for nitro.
  - Steering (the owner's answer): hold the left half of the screen to steer left, the right half to steer right. Holding either half also means go.

**Gameplay**
- [x] **C. Respawns.** (batch 142) In free roam or a police chase, a crash (wrecked or stuck) puts you back on the road close to where it happened, facing the road's direction. Not at the last event or garage. Events keep their own rules.
- [x] **D. Rewards.** (batch 143)
  - Takedown Mode runs until the timer ends and counts takedowns. It does not end at the first one or at the target.
  - In ALL modes (free roam, every race and event type, police chases, story, Takedown Mode), a takedown gives a little health.
  - The harder the victim crashes, the more boost and health you get.
- [x] **E. Damage looks.** Light damage is barely visible. Medium is maybe one door open. Heavy is both doors open, and that is all: no broken-up body. (batch 144)
- [x] **F. Crash physics.** After a hit the car sometimes bounces back and drifts backwards the other way: make crashes settle believably. The car gets stuck too easily on side rails, houses and other racers: it should slide off and get free. (batch 145)
- [x] **G. Racer AI.** On every difficulty racers defend first place as hard as they chase it. (batch 146)
  - They must not wait for a slow player, let them pass, and then fight back.
  - On Hard they must hold the lead, not just catch up.
  - Check with `tests/rstorydiff.js` and `tests/rlong.js` that difficulty does not swing too far.

**Map**
- [x] **H. Minimap in races.** Show the route ahead, not just the line to the next checkpoint. (batch 147)

**World**
- [x] **I. Race routes.** No tight turns up small roads in death races or any race, unless the road is wide and fun. Keep each race's length about the same. (batch 148)
- [x] **J. Roads and hills.** (batch 156: the city is San Francisco, downtown and Russian Hill: empty lots filled, ground meets the streets, hillsides planted; batch 157: the hill bumps smoothed, owner: "Cities with bumped downtown Russian hills")
  - In the city the owner means, the roads don't sit on the ground. Ask which city if it's unclear.
  - Hills have bumps that can't be used as jumps: smooth them, or shape them into real jumps.
- [x] **K. Gas stations.** Spread them out and add more. Remove ones right next to each other. Blend the road into each station. (batch 149)
- [x] **L. North-east of the map is empty.** Add places, roads and things to do there. Check how this affects frame cost. (batch 150)

**Rendering**
- [x] **M. Pop-in and draw distance** (batch 151: traffic cars far off are now the same car; batch 154: far trees out to 720 m Low, 760 m Medium, 1800 m High, within the frame budget. Buildings already reach 840 m Low, 1615 m Medium, 2400 m High)
  - Things appear late.
  - Traffic cars change into different cars as you get close: the far model or impostor must be the same car as the near one.
  - Fix it within the phone's frame and heat budget, and measure before and after.

**Story**
- [ ] **N. Cutscenes** (biggest, probably 2 sessions). (batch 155, first part: `75_cine.js` casts, actions and moving shots; Jules's wreck, the police before each escape, Jules pulling in and leaving. Still to do: the race intros (the rivals on the grid), the bosses' win scenes, the chapter openings, the Vegas helicopter.) Make them little movies with world logic: cars that drive, chase, crash and explode, with camera moves, explosions and sound effects. Keep the story text and the recorded voices (`assets/vox`, batch 139) in sync with the subtitles.

## After the list
Steam / Steam Deck and consoles come next: controller support first, then an Electron wrapper for Steam. That is not part of this cleanup.
