# Handoff

Updated 2026-12-22. This is the current state of the project for a fresh session. Keep it short: replace outdated lines instead of adding history on top.

**Read in this order:**
1. This file.
2. [POLISH_PLAN.md](POLISH_PLAN.md): the working plan, its status table, and the **rendering conventions** to follow before touching any shader or material.
3. [MARTELLI_REFERENCE.md](MARTELLI_REFERENCE.md), only when changing the Martelli map or its furniture.
4. As needed: [DESIGN.md](DESIGN.md) for game direction, [lessons_learned.md](../lessons_learned.md) for past bugs and their causes, and [tech_stack.md](../tech_stack.md) for tooling.

## Where things stand

- **A second dressed house, New Haven, was added on 2026-12-22, awaiting owner check** (`src/maps/newhaven.js`, tests in `test/newhaven.test.js`).
  - The owner asked for it from a builder's web page. The plan pictures are not in the repo and should not be added.
  - Room positions follow the plan. Guessed: ceiling heights, roof, yard, colours and all furniture. Angled walls are squared off, because walls run along x or z only.
  - It is a custom-mission building only; there is no designed mission there.
  - `scripts/score/views-page.js` has 14 `newhaven-…` pictures after the Martelli ones.
  - With it came three shared changes: guards path round low furniture on ground between floors, climbing out of a window can land on higher ground, and swapping to a building with more walls no longer freezes the game (this also hit Meridian Lodge).
- **The loadout and menu screens were rebuilt on 2026-12-22, awaiting owner check** (improvement plan, effort 6, steps 2 to 5; the owner chose "workbench + armoury" from three sketches). The kit lies on a bench (`src/bench-layout.js`, `src/kit-view.js`), guns are compared in an armoury (`src/kit-stats.js`), mission settings are a screen of their own (`setup` in `src/screens.js`), and the other screens are paper on the same table (`src/screens.css`). The game's name (step 6) is still the owner's to choose.
- **The in-mission HUD was rebuilt on 2026-12-22, awaiting owner check** (improvement plan, effort 6, step 1; the owner chose "quiet until it matters" with a kit strip on switching, from three sketches). What shows and for how long is `watchHud` in `src/hud-model.js`, with its times in `linger`; `src/hud.js` only draws. Holding ` shows everything. The page header is gone, so the mission fills the window.
- **Polish steps 0.1 to 3.4 are built.** The [status table](POLISH_PLAN.md#status) gives each step's state and the checks still open. Steps marked ◐ are waiting on the owner. Don't treat them as finished, and don't redo them.
- **Step 4.1 (baseboards, casings, door frames) is built, awaiting owner check** (`src/trim.js`). Step 4.2 (stairs, railings, fireplaces, arches) is also built, awaiting owner check. Step 4.3 (roof, side-yard slopes, deck, trees, and now the fence, shrubs, driveway curbs and open deck treads) is **built, awaiting owner check**: `src/roof.js`, `src/site.js` and their `*-mesh.js` glue. See the 4.3 notes for what is open. Step 4.4 (great-room windows, lowered garage) is also built, awaiting owner check. The remaining plan steps are tagged for Opus (5.1, 6.1, 6.2, 6.4); see the status table. The Martelli HUD compass now reads S toward the lake (`map.planUpHeading`). Passage openings now have plain drywall returns instead of casings (the owner says the real ones have none); see the 4.1 note. Steps 7.1 to 7.4 are built together and await the owner's check: HUD (`src/hud-model.js`, `src/ui.css`), settings dialog (`src/settings.js`, `src/settings-menu.js`), screens (`src/screens.js`, `src/debrief.js`, `src/plan-view.js`). 7.1 was not proposed first. Step 5.2 (firearm models and hands) is also waiting on the owner. Pending owner checks don't block the next step.
- **Door changes (2026-11-12, committed in b45fa24 and earlier):**
  - **Black doors fixed:** every panelled door rendered black from step 3.3 until the fix. The furniture materials read vertex colours and the door geometry had none; `src/door-visual.js` now adds them.
  - **Garage doors:** the two garage doors carry `garage: true` and are drawn without a lever.
  - **Door height:** Martelli doors are 2.03 m tall (garage doors 2.13 m) under a breakable wall header, instead of ceiling-high slabs. `doorHeight(door)` in `src/world.js` reads `door.height`; other maps keep 2.8 m doors. As a result, light no longer passes over doors between rooms, and a jump inside a doorway can hit the header.
- **Controls (2026-11-12):** keys 6, 7 and 8 equip the grenade, flashbang and det cord. The mouse wheel cycles slots 1 to 8 in first person. See the 7.3 note.
- **Bedroom 3 fix (2026-11-12):** light samples that landed inside walls baked black patches in eleven rooms, and accent paint wrapped round corners. Both are fixed; see `lessons_learned.md`.
- **Step 5.3, weapon handling, is built, awaiting owner check** (committed in `aac8919`). Muzzle climb and a weapon draw delay are real gameplay, each behind a rule in Gunplay; everything else (kick, sway, ADS, reload and draw animations, flash with a brief light, casings, no wall clipping) is drawn only. Tuning is in the `handling` table in `src/weapon-handling.js`. See the 5.3 Built note.
- **Shotgun slugs** (owner asked, 2026-11-12): a shotgun-only ammo type, one projectile at 7x a pellet's damage (84) with no spread, 3x penetration and 2.5x wall damage; it tips a chair in one hit. `ammoFor(id)` in `src/kit.js` limits ammo per weapon (the loadout menu and validation use it). Tests in `test/slug.test.js`.
- **Chairs and stools tip over** (2026-11-12, committed in `ee20457`): hits, strikes and blasts knock them over; see the 6.2 notes.
- **Step 5.1 is built and in the game, awaiting owner check** (committed in `ee20457`): skinned guard bodies in `src/npc-shape.js` and `src/npc-visual.js` (preview on `scripts/npc-preview.html`); `scene.js` rebuilds each guard's body per mission. **Hit zones are slimmed to real size** (gameplay change, `bodySegments`). Outfits mix tactical and private security per map (`mapGuardMix`). See the 5.1 Built note.
- **Small follow-ups done (2026-11-12, committed in `5df382d`):** raw timber ends covered everywhere (free wall ends and corner notches, `src/trim.js`, with a whole-house test); handrails on the deck stairs and both garage step flights (`stepRailsFor` in `src/stair-dress.js`, sloped, drawn only); furniture drawn as single meshes now darkens with damage (lamp shades keep glowing while lit). **Guards hear the player's footsteps** (owner asked, 2026-11-12): rule "Guards hear footsteps" in Guards, a multiplier with 0 for off, default 1; `footstepNotice` in `src/sound-plan.js` holds the reach by pace and floor and a 1.5 s cooldown; a guard who hears one turns and goes to look, without raising the alarm (`hearFootstep` in `src/combat.js`).
- **Step 6.4 (sound) is built in full, awaiting owner check** (not committed when written; 6.2 is in the same uncommitted change): engine, gun reports, footsteps, shared hearing (rule in Guards, on by default), weapon handling, doors, glass, breaches, furniture, casings, impacts, explosions, flashbang ringing, fire, guard footsteps, reloads and radio, ambience, and Effects and Ambience volume sliders. Tuning is all in `src/sound-plan.js`; see the 6.4 notes.
- **Step 6.2 is built, awaiting owner check** (also not committed when written): casings and debris bounce off the house and lie still (`src/loose-bits.js`), and open doors are drawn swung against the wall (`src/door-swing.js`). Since 2026-12-22 the leaf really moves (`src/door-motion.js`) and chairs can be pushed (`src/shove.js`). See the 6.2 Built note.
- **Step 6.1, impact effects and decals, is built, awaiting owner check** (committed in `da2ad76`): per-material particles, bullet holes, blood marks, scorch, explosions, fire and four shared effect lights. Tuning is in `recipes` in `src/impacts.js`. See the 6.1 Built note. Owner's running order from here: 6.4 and the small follow-ups, then 5.1.
- **Stairwell fixes (2026-11-12):** the landing's garage side now has a wall (foundation to Main ceiling), and the light field no longer bakes the top of the wall between the flights black. See `lessons_learned.md`. 108 light samples are still pitch black in windowless spaces with no light fitting (closets, mostly on the primary-bedroom side); not yet reviewed.
- **Step 6.5, destructible furniture, is built, awaiting owner check and tuning** (committed in `a44a692`). All the tuning is in the `durability` table in `src/furniture.js`.
- **Built 2026-11-12 and not yet committed when this was written:** the 4.1 passage returns, the 4.3 leftovers (fence, shrubs, curbs, open deck treads), step 4.4 (three great-room windows, lowered garage with steps and ramps), and step 6.3 (movement feel: acceleration, view bob, placeholder footsteps; tuning in the `motion` table in `src/player-motion.js`). Run `git status` and `git log -3` first: the owner may have committed since.
- Each of those has a **Built** note in `POLISH_PLAN.md` with what was seen on screen and what was not.
- `npm test`: 356 passing on 2026-11-12, about 3 seconds.

## Good next work

**Start here (2026-12-21):** [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md) proposes 13 efforts in order, with measured baselines. All are proposals until the owner picks one.

**Built 2026-12-21, awaiting owner check (committed in `508ca0e`):** efforts 1 (step 1) and 2.
- **Arrests and Retry (effort 3, steps 1 and 2) are built, awaiting owner check.** Rule `arrests`, tuning in `src/arrest.js`. The same change fixed runners sticking on stairs at low frame rates.
- **Guards recognise you faster up close** (rule `closeNotice`, `src/noticing.js`), built, awaiting owner check, not committed. Difficulty needs a human playtest; the slider is the first thing to adjust.
- **Ammunition and armor (effort 4, steps 1 to 4) are built, awaiting owner check.** Real cartridge loads in `src/calibers.js`, tuning in `src/ballistics.js`, rules `armorType` and `gradedWounds` (off brings back the one-hit chest takedown). One guard is armored by default (owner's decision); tests about bare guards must set `armoredGuards: 0`. Steps 5 (accuracy that depends on you) and 6 (limited spare magazines) are not started.
- **Goals, challenges and personal bests (effort 3, steps 3 to 5) are built, awaiting owner check.** `src/objectives.js`, `src/captive.js`, `src/records.js`; rules `objective` and `challenge…`. A new map needs a `captives` list to offer rescues.
- **Three designed Martelli missions (effort 3, step 6) are built, awaiting owner check.** `src/missions.js` holds them as data: change a mission there. Everything in a mission's `intel` must stay true; `test/missions.test.js` checks it. `planned()` in `main.js` is the one place that combines the mission with the player's own rules. The test players in `scripts/score/missions.mjs` can now back away from guards and shoot. `navigation.js` changed on every map: guards step onto stairs only from the foot, and route around stair rails.
- **Drawn routes (effort 3, step 7) are built for one person, awaiting owner check.** Pure logic in `src/route.js`. The owner wants a team eventually, so a route has an `owner` and `followRoute` takes any person's place, not just the player's.
- **One teammate (stage 2 of the team) is built, awaiting owner check.** Rule `teammate` (none by default), logic and tuning in `src/teammate.js`, person in `state.mate`. Guards deal with one person at a time, `guard.foe`; anything about "where the player is" in guard code must go through `src/intruders.js`. Do not start a whole team without the owner's word. The shared walk moved to `src/walking.js`, and two walking faults were fixed for guards too: the gap at door sills and the side of ramps.
- **Guard bodies (owner, 2026-12-21): the new ones stay.** Don't rewrite them again; fix the listed faults (`IMPROVEMENT_PLAN.md`, effort 10, step 1).
- **Armored guards were rebuilt on 2026-12-22 at the owner's request, awaiting owner check.** They, the teammate and the captive were still on the older tube-and-box body. Everyone now shares one person: `src/guard-parts.js` (shaping tools, face, hair, hands), dressed by `src/guard-suit.js` (the black suit, unchanged triangle for triangle) or `src/guard-gear.js` (rifle plates, handgun vest, teammate, captive). Outfits are matched sets (`armoredKits` in `src/npc-shape.js`). No guard may wear blue: that marks the teammate, and a test checks it. Drawing only; hit zones and the simulation are untouched.
- **How bodies fall was fixed on 2026-12-22, awaiting owner check.** All in `src/npc-body.js` (tuning in `falling`): a topple from the hit direction plus the person's own balance (`luck`, repeatable), legs that hold briefly (`holding`), `limitLegs` (one-way knees, thighs that do not cross), weight-based friction, and `disturb` / `calm`, which make a lying body settle within a few seconds. Limits ease in over half a second because a crouched or aiming pose starts outside them; snapping flung bodies up to 4 m. Anything new that moves a resting body must call `disturb`. Look at `scripts/fall-study.html?t=5` (or `?play`) before and after touching it. Bodies still do not collide with each other.
- **Fixes:** guards sent to the wrong floor by upstairs noise (`noiseFloor` in `src/combat.js`); guard bullets now break windows (`fireGuardShot`); the map description clears after 15 mission seconds (`briefingSeconds` in `src/main.js`).
- **Firearm models (effort 9, 2026-12-22) are rebuilt, awaiting owner check, on the same branch.** Guns are lists of parts in `src/weapon-models.js`, turned into geometry by `src/weapon-mesh.js` and shown by `src/weapon-view.js`. Compare them in `scripts/weapon-preview.html`.
- **Tools and throwables (2026-12-22) are rebuilt the same way, awaiting owner check, on the same branch.** `src/tool-models.js` (shapes), `src/tool-view.js` (in the hand and in the world), `src/tool-handling.js` (movement, drawn only). Look at them in `scripts/tool-preview.html`.
- **Furniture materials and physics (efforts 5 and 11, 2026-12-22) are built, awaiting owner check, on the branch `furniture-physics-guns` (committed in `f9fe42b`).** Read the status notes in `IMPROVEMENT_PLAN.md`. Never read `map.props[i]` for where a piece is: use `propAt` / `propsOf` (`src/world.js`). Open a door for anyone with `openDoor` (`src/door-motion.js`), not by setting `state.doors`, and heed its answer: false means something holds the door. Pass `props: activeProps(state, map)` to `movePlayer`, or people walk by the old furniture positions.
- **Before and after any gameplay change, run `npm run score`.** Before and after any visual change, run `npm run views -- "name"` and compare on `scripts/score-views.html`. Don't move the existing cameras in `scripts/score/views-page.js`, or old pictures stop being comparable.

Everything a Sonnet session could start alone is built. What remains in the [status table](POLISH_PLAN.md#status):
1. **Owner's order from here:** the owner's check of 5.1 in play. Every numbered step in the plan is now built; what remains is owner checks, tuning, and the open proposals below.
2. **Proposals still to write:** mantling over low cover (6.3, a gameplay change).
4. **Step 5.4, weapon model refinement:** pistols built 2026-11-13 (five real models, picked in planning), and rifles the same day (six models; `scripts/weapon-preview.html` shows either set side by side). Stage A of the new kit layout is built: primary and alternate, separate throwables and equipment, new number keys, and the Tab cheat menu. Stage B has rifles, SMGs, DMRs, LMGs and sniper rifles (21 models on top of the rifles and pistols); only the shotgun list is still to come; stage C is the Other weapons and the derringer suit. See the 5.4 entry.
3. **Small follow-ups:** none open. Possible later: the 108 pitch-black light samples in windowless closets (see the stairwell fix note).

## Waiting on the owner

These need the owner's machine or knowledge, so a session can't finish them. Remind the owner when relevant; don't block on them.

0. **Newest work to check in play:** guards hearing footsteps (tune the rule), the new handrails, the covered wall ends; sound (6.4): gun reports, footsteps (yours and guards'), guard gunfire direction, reload and door sounds, casings, explosions, flashbang ringing, radio, ambience balance, and whether guards behind walls react sensibly to suppressed shots; doors and casings (6.2): which way each door swings (give the real hinge sides if they are wrong), how far casings fly; impact effects (6.1): dust and debris amounts, hole size, blood marks, explosions and fire; weapon handling (5.3): how much the rifle climbs and settles, the draw times, aiming down the sights, the flash and casings; furniture damage numbers (the axe and crowbar are probably too slow), the movement feel, the garage and its ramps, the great-room windows (two are not climbable because the sectional and end table stand against them; the owner asked for all three), the fence layout (a guess), and whether the outdoor planters should become breakable.

1. **Frame timing.** Measure 1080p at Low, Medium and High in a foreground tab using `scripts/interior-preview.html`. This is the 60 fps budget check for steps 1.1, 1.4, 3.2 and 3.4.
2. **Interior walkthrough.** Check window highlights (1.2), reflections (1.3), shadow shimmer (1.5), contact shading strength (3.4), and fixture styles and positions against the photos (2.2).
3. **Site check.** On the interior preview page's exterior views:
   - Look at the roof against the aerial.
   - Decide whether the level strips along the side walls stay (see the 4.3 notes).
   - Say whether the sun should come from the lake side, which is south.
4. **Walkability decisions.** The remaining rows of the [0.2 audit](POLISH_PLAN.md#martelli-audit-for-review) are deferred by the owner. Don't change them until asked.

## Working agreement with the owner

- For open-ended work, report findings and a short proposal first and wait for a go-ahead. Clearly scoped fixes can be done directly. Steps marked **Propose first** in the plan always need the proposal.
- The owner knows the real house and can answer anything the plans or photos leave unclear. Ask rather than guess on layout.
- The owner is new to game development and wants the game to stay a simple browser game with no asset pipeline.
- Keep `npm test` green. Change a layout test (walking routes, window count, displaced rooms, guard posts) only on purpose, never just to make a failure go away. Say in the docs why it changed.
- **Never tick a step ☑ yourself.** Mark it ◐ (built, awaiting owner check) and list what is open. The owner decides when a step is done.
- **The owner sometimes commits between turns.** Check `git status` and `git log -3` before any stash, reset or checkout. Don't use `git stash` to produce a "before" render: on 2026-11-12 a stash silently did nothing because the work was already committed, and the comparison was wrong. Use an on/off switch in a preview page instead.
- Commit before any history-rewriting git command. A previous rewrite reset the working tree and lost uncommitted work.
- Report verification honestly. "Verified" means seen on screen in this session. Name what was not seen, especially frame time, which the automation browser can't measure.

## Privacy

- `references/` (floorplans, photos, its README) is git-ignored and was removed from history. Never re-add it, and never copy photo content, file names with locations, or EXIF data into tracked files.
- Tracked files may describe rooms and furniture generically. The map name and the screenshots under `docs/` are already public.

## Running and checking

- `npm run dev` starts the game; `npm test` runs the suite; `npm run score` and `npm run views` measure the game (see `IMPROVEMENT_PLAN.md`, effort 2); `npm run build` must still succeed (its chunk-size warning is known).
- `.claude/launch.json` defines a `dev` server on port 5173 for the in-app browser preview.
- **Game:**
  - To play Martelli: Start a mission → Custom mission → Building → Martelli House → Continue to the briefing → Deploy. The designed missions are there too.
  - **M** opens the map and **F** switches floors.
  - "Live guard tracking" and "Reveal patrol routes" in Settings → Game show the guards and their rounds.
- **Preview pages** (`scripts/*.html`, open under `/scripts/...` on the dev server):
  - `interior-preview.html` runs the real game renderer from fixed interior viewpoints. It has controls for quality, time of day and contact shading, and a frame-time readout. In the console:
    - `preview.state` is the mission state.
    - `preview.place()` reapplies the current view.
    - `preview.scene.reset(heading)` and `preview.scene.look(dx, dy)` aim the camera.
  - `furniture-preview.html` shows every kit piece:
    - **Show → Martelli · Main / Foundation** gives a cut-away house.
    - **Show clearance gaps** draws the walkability audit.
    - **Show → Finishes** shows every surface texture.
    - `preview.view(x, z, height)` frames a point in metres.
  - Other pages cover poses, cover, lighting, the light volume and windows.
- **Limits of the automation browser:**
  - It throttles the page to about one frame per second, so frame times read there are meaningless and keyboard walking is impractical.
  - Use the preview pages to reach interior views.
  - Check `read_console_messages` for errors after every reload.

## System notes

**Guard systems.** All of these apply only when the rule "Guard variety & realism" is on, which gives guards a `traits` sheet. With it off, or in tests that pass no `missionSeed`, guards behave exactly as before.

| File | What it does |
|---|---|
| `src/guard-traits.js` | Seeded random, the five traits (perception, discipline, communication, handling, nerve), and their multipliers |
| `src/guard-posts.js` | Weighted posts, per-mission assignment, and the walk-pause-look routine |
| `src/guard-wounds.js` | Flinch, leg falls, gut-shot clock, surrender, and shot dispersion |
| `src/guard-weapon.js` | 12-round magazine, reloads, stoppages, falling back to cover |
| `src/guard-radio.js` | Delayed, sometimes inaccurate radio calls and listener delay |

The mission seed is shown on the mission card and can be pinned with the "Mission seed" rule. "Guard marksmanship" scales guard accuracy. Not yet done: sounds for reloads and jams, securing a surrendered guard, a dropped-weapon model, and stopping a guard in cover from leaning out while reloading.

**Simulation performance (profiled 2026-11-11).**
- Movement and sight query a 1 m plan grid over the wall pieces (`src/spatial.js`) instead of scanning all pieces.
- Downed bodies sleep after lying still for a second.
- As a result, guards patrolling cost about 0.35 ms per frame, down from 6 ms.
- GPU cost is the open question. Measure it with the interior preview page or the browser's Performance tab, not by guessing.
