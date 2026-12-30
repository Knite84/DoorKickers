# Handoff

Updated 2026-12-29. The current state of the project for a fresh session. Keep it short: replace outdated lines instead of adding history. The history is in `git log` and in the **Built** and **Status** notes of the two plans.

**Read in this order:**
1. This file.
2. [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md): 13 efforts, what is built, and how each one proves it helped. New work usually comes from here.
3. [POLISH_PLAN.md](POLISH_PLAN.md): the visual steps, their [status table](POLISH_PLAN.md#status), and the **rendering conventions** to follow before touching any shader or material.
4. As needed: [lessons_learned.md](../lessons_learned.md) (past bugs and their causes; search it before debugging something odd), [DESIGN.md](DESIGN.md) (game direction), [tech_stack.md](../tech_stack.md) (how the code fits together), [HARLOW_REFERENCE.md](HARLOW_REFERENCE.md) (only for the Harlow map).

## Where things stand

- Everything built so far is on `main`. Pushing `main` runs the tests and publishes the site through GitHub Pages, once Pages is switched on for the repository. Commit ids in older notes belong to an earlier repository. Changes made on or after 2026-12-23 may not be committed: run `git status` and `git log -3` first.
- Five buildings (courtyard, partitions, Meridian Lodge, Harlow House, Fenwick House), Larkwater (Harlow in its neighborhood), and three designed missions, all at Harlow (`src/missions.js`).
- The big house was renamed Harlow House on 2026-12-29 (files, ids and notes). Browser saves under its old id are converted in `src/saved-names.js`. The owner's local files in `references/` keep their old names; so do the old Harlow screenshots, now in `references/old-screenshots/`, which show the old name on screen. Take new ones with `npm run views`. Never write the old name in tracked files. The ranch house became Fenwick House the same day; its old id stays only in `src/saved-names.js` and its test.
- **Begun:** a whole neighborhood to play in, [NEIGHBORHOOD_PLAN.md](NEIGHBORHOOD_PLAN.md). Walking around (phase 2) and missions with guards there (phase 3) are built (2026-12-29) and await the owner; phase 4 is planning and finish. The place is invented (Larkwater): never trace or adjust it toward a real one. Its layout is in `src/neighborhoods/`; `npm run neighborhood-map` redraws the picture. The owner has still to approve the layout, may move to a new repository, and wants nothing pushed until they say so.
- **Every numbered polish step except phase 8 is built (◐), and almost nothing has been checked by the owner.** Don't redo built steps, and don't treat them as finished.
- Newest work, all awaiting the owner's check: the mouse turns the view more slowly through a scope, in step with the zoom, so aim no longer jumps (2026-12-27; `lookScale` in `src/weapon-handling.js`), a deeper front yard at Harlow (5 m more) open to a sidewalk and a street people can walk on as far as the far kerb, with neighbours' ground drawn past the map's edge (2026-12-27; the front fence run was removed because it was drawn only and the photos show none), guards who step and tip out from behind cover as one body, instead of the chest sliding 80 cm sideways off the hips in a single step (2026-12-27; the owner approved the look from pictures, not yet in play), a deeper back lawn at Harlow, with the lake 12 m past the deck stairs instead of around them (2026-12-26; the owner approved the depth from pictures), no title screen, the page opens on Choose location, then Choose objective, Plan operation and Choose kit, and every rule sits where it belongs: Difficulty (Easy, Normal, Hard) on the objective step in place of the old presets, intel and support funds on the plan, cheats on the kit screen, the rest in Settings (2026-12-26; the numbers behind Easy and Hard are a first guess nobody has played), a knife whose edge sweeps up to a straight back (2026-12-26), straighter wrists on every gun and tool (2026-12-23, effort 9; the owner chose this over also reshaping the thumb and wrist), speed-ups that leave the look alone (2026-12-23, effort 8), pistols that fire as fast as you click (2026-12-23; an early click also waits for any one-shot-per-click gun, `clickWaits` in `src/combat-input.js`), choosing the building as the first step of a new game (2026-12-23), stopping power (2026-12-23, after the owner saw 8.6 chest hits fail to drop guards: arms no longer shield the chest, heavy rounds always drop and bleed out, and armor that stops one, or a solid core, leaves the guard winded on a knee), the owner's seven fixes of 2026-12-23 (open doors take damage, handles opposite the hinges, guards look around instead of spinning, map then kit then start, sounds without beeps or birds, the pistol points ahead, guards with pistols or submachine guns), Fenwick House, how bodies fall, armored guards, the HUD, the loadout and menu screens, tools and throwables, firearm models, furniture materials and physics.

## Good next work

Ask the owner which. Suggested order:

1. **The owner plays, and we fix what they notice.** The backlog of unchecked steps is the biggest risk; see "Waiting on the owner".
2. **Effort 7, guard behaviour.** Not started: guard bullets still stop at drywall while the player's do not, and pass through an open door's leaf, which stops or slows the player's; guards don't work together. Their guns are a first step: pistols and submachine guns only, as the owner asked. It makes the game harder, so check win rates with `npm run score` after each step.
3. **Effort 8, frame time.** The part that leaves the look alone is built. Next: a Low setting that is really low (offered 2026-12-23, and the owner said not now; show pictures first), and sharpness that adjusts itself. The owner means to keep adding detail to people, guns and rooms: join pieces that share a material, and time each addition.
4. **Smaller pieces:** a designed mission at Fenwick House; variety among the suited guards, who share one face (effort 10); accuracy that depends on the player and limited spare magazines (effort 4, steps 5 and 6); splitting `scene.js` and `main.js` (effort 13); mantling over low cover (needs a proposal first).
5. **Known faults:** soft dark smudges on a few doors at Fenwick House, and 108 pitch-black light samples in windowless closets at Harlow. Both come from light samples that fall inside or behind walls. `npm run map-check -- harlow` lists 11 hints, among them that nobody can walk into LOWER BATH; not looked into, and the owner has deferred layout changes there.

## What the owner has decided

- The guard bodies stay. Fix faults; don't rewrite them.
- One teammate now, a whole team eventually. **Do not start a whole team without the owner's word.**
- One guard is armored by default. The player can be arrested and lose. Claymores may be placed inside furniture.
- No guard wears blue: it marks the teammate, and a test checks it.
- Still theirs to decide: the game's name ("Untitled" for now) and whether to ship free model files.
- The rows left in the [walkability audit](POLISH_PLAN.md#harlow-audit-for-review) are deferred. Don't change them until asked.

## Waiting on the owner

A session can't do these. Remind the owner when relevant; don't block on them.

- **Play and judge:** how guards lean out of cover, how bodies fall, armored guards at a distance, the HUD staying quiet, the kit bench and armoury, Fenwick House's layout against the plan, difficulty (rule `closeNotice` is the first slider to try), arrests, the three missions, the teammate, weapon climb and draw times, impact effects, furniture damage, which way doors swing, movement feel, how the guards' submachine guns feel to face, whether guards in plates should fall over rather than go to a knee when a heavy round is stopped, and whether long guns should also point straight ahead at rest (only the pistol was changed).
- **Listen:** Claude has heard none of the sound. The owner heard birds and seventies casino beeps; casings, metal, glass, china and the radio were pure notes and are now short bursts of noise, and the birds and crickets are gone. The owner has since played it and says it feels and sounds better. Gun reports, footsteps, direction of guard gunfire, reloads, doors, explosions, radio, ambience balance, whether suppressed shots behind walls draw a sensible reaction.
- **Look at Harlow against the source plans:** window highlights, reflections, contact shading, light fittings, roof, level strips along the side walls, fence layout, where the sun comes from.
- **Frame time** on their machine, Low to High at 1080p, and on any ordinary laptop: no weak machine has been tried.

## Traps in the code

- **Larkwater (`map.area`, `map.outside`) is Harlow's map plus a neighborhood.** Off the lot, ground, walls, sight and shots come from `map.outside`. `findGuardPath` hands over to `src/neighborhoods/roaming.js` when either end is off the lot; such a search costs up to about 30 ms in Node, so `walkTo` repeats it rarely and does one a step. `map.from(entryPoint)` retains the arrival-specific default exit and guard posts; all variants share `map.extractions`, one zone per arrival. Use the map `planned()` gives, never `maps.larkwater`, for a mission. `src/extraction.js` resolves all valid zones, the player's current zone and the nearest one; successful extraction records the actual zone in `state.extractedAt`. Whether it is a stroll depends on the goal (`state.goals` has 'walk'), not on the map; `rulesAt` settles which rules a place allows.
- **Who chases and who holds** is in `src/guard-duty.js` (`duty` has the numbers: half go, 55 m, 40 s, 30 s of watch). It does nothing on maps without `outside`.
- **A drawn route can hug Harlow's east ledge too closely** and drop off it (from the back lawn's far west to Bedroom 3). Rare, there before Larkwater, on both maps; `straighten` in `src/route.js`.
- **Larkwater's depth.** Its depth buffer runs backwards (near is 1): a shader that writes `gl_Position.z` needs a `USE_REVERSED_DEPTH_BUFFER` branch, or what it draws vanishes.
- **Furniture moves.** Never read `map.props[i]` for where a piece is: use `propAt` / `propsOf` (`src/world.js`), and pass `props: activeProps(state, map)` to `movePlayer`.
- **Doors move.** Open one with `openDoor` (`src/door-motion.js`), never by setting `state.doors`, and heed its answer: false means something holds the door.
- **A door's hinge end is fixed** for the mission (`state.hinges`, `doorHinges` in `src/door-swing.js`), so the handle can sit opposite. Aim, blasts and tools must use `rayDoor` / `openLeaf`, which know where an open leaf stands. Marks on a door are stored where it hangs shut, and `scene.js` carries them.
- **`scene.reset` wipes bullet holes,** so don't use it to turn the camera when checking them.
- **A shot can meet an arm first.** `hitGuard` then also gives `behind`, the head or torso further along; `src/weapons.js` decides which counts.
- **A guard leans in one place:** `src/guard-lean.js`. The drawn body, what can be hit and `guardEye` all read `guard.lean` and `guard.out` through it, so change it there and move people with `stepLean`; setting `duck` or `lean` directly makes them jump.
- **Guards fight a person, not "the player".** Go through `guard.foe` and `src/intruders.js`.
- **Resting bodies sleep.** Anything new that moves one must call `disturb` (`src/npc-body.js`). Look at `scripts/fall-study.html?t=5` before and after.
- **Swap a scene and its mission together,** with no wait in between (`deploy` in `src/main.js`).
- **Doors, window frames, trees and loose lamps are drawn in batches** (`src/scene-batches.js`). A door's own mesh only says where it is; its colour and visibility go through `leafBatch.sync`.
- **The light arrives a moment after a door moves,** from a worker (`src/light-worker.js`). What it needs from a map is listed in `lightMap` (`src/light-field.js`): add to that if the light reads something new.
- **Tests never load `src/scene.js` or `src/main.js`.** All of them can pass while the game does not start. Run `npm run play-check`.
- **Tests about bare guards** must set `armoredGuards: 0`; tests about a guard's pistol, `guardGuns: 'pistols'`.
- **Each rule is asked for in one place.** `chosenOn` in `src/rules.js` names the step that asks for it; rules without one are in Settings, under Sandbox unless `tab` says otherwise. Difficulty changes only `difficultyRules`.
- **Every start goes location, objective, plan, kit** (`src/flow-steps.js`): only the kit screen starts a mission, apart from "Try again" and "Play again", which replay the last one at once.
- **Mission `intel` must stay true;** `test/missions.test.js` checks it. `planned()` in `main.js` is the one place that combines a mission with the player's rules.
- **Storeys are 3.2 m** in the light field, contact shading and guard sight.
- **Many files have Windows line endings.** Keep each file's own; a careless `sed` changes the whole file.

**Adding a building:** a data file in `src/maps/`, two lines in `src/maps/index.js` (one is the sentence on its card). It needs `captives` for rescues, two `entries`, `posts` and eight `patrols`. Walls run along x or z only. The navigation grid can miss ground drops between 0.5 and 2.7 m that have no stair or slope, so step the ground by 0.54 m or add one, and overlap neighbouring floor slabs slightly. Check with `npm run map-check -- <id>`, then `npm run play-check`; copy the shape of `test/fenwick.test.js`. For Fenwick House, room positions follow a reference plan; heights, roof, yard and furniture are guesses, and the plan pictures must not be added to the repo.

## Where to tune things

| What | Where |
|---|---|
| Rules and sliders, with defaults | `src/rules.js` |
| Easy, Normal and Hard | `difficulties` in `src/rules.js` |
| Designed missions | `src/missions.js` |
| Cartridges, penetration, armor | `src/calibers.js`, `src/ballistics.js` |
| What one heavy round does | `heavy`, `clings` in `src/ballistics.js`; `heavyHits` in `src/guard-wounds.js` |
| Recoil, draw times, aiming | `handling` in `src/weapon-handling.js` |
| Furniture strength and materials | `durability` in `src/furniture.js`, `src/furniture-makeup.js`, `src/materials.js` |
| Walking, running, view bob | `motion` in `src/player-motion.js` |
| Falling bodies | `falling` in `src/npc-body.js` |
| Outfits and who wears what | `mapGuardMix`, `armoredKits` in `src/npc-shape.js`; shapes in `src/guard-parts.js`, `guard-suit.js`, `guard-gear.js` |
| What guards shoot with | `guardGuns`, `smgShare` in `src/guard-guns.js`; the rule `guardGuns` |
| How guards lean out of cover, and how far and fast | `leaning` in `src/guard-lean.js`; limits in `test/guard-lean.test.js` |
| How guards look around | `looking` in `src/look-around.js` |
| Noticing and arrests | `src/noticing.js`, `src/arrest.js` |
| Teammate | `src/teammate.js` |
| Sound levels and reach | `src/sound-plan.js` (tones stay under 400 Hz; use `ting` for what rings) |
| Impact effects | `recipes` in `src/impacts.js` |
| What the HUD shows, and for how long | `linger` in `src/hud-model.js` |
| Gun and tool shapes | `src/weapon-models.js`, `src/tool-models.js` |
| How the player's hands and forearms lie | `wrist`, `elbow` and `yaw` in `src/weapon-hands.js`; `fist` in `src/tool-models.js`; limits in `test/wrists.test.js` |

## Working agreement with the owner

- For open-ended work, report findings and a short proposal first and wait for a go-ahead; sketches of two or three choices have worked well for screens. Clearly scoped requests can be done directly.
- The owner is new to game development. Explain in plain words, show pictures, and keep it a simple browser game: `three` is the only runtime dependency, and there is no asset pipeline.
- Commit and push only when asked.
- **Never tick a step ☑ yourself.** Mark it ◐ and list what is open.
- Keep `npm test` green. Change a layout test only on purpose, and say why in the notes.
- The owner decides Harlow's layout. Ask rather than guess.
- The owner sometimes commits between turns. Check `git status` and `git log -3` before any reset or checkout, and never use `git stash` to make a "before" picture; `npm run views` keeps old sets for that.
- Report verification honestly. "Verified" means seen on screen in this session. Name what was not seen or heard.

## Privacy

- `references/` (floorplans, photos, the furniture notes made from them, old screenshots, its README) is git-ignored. Never re-add it, and never copy photo content, file names with locations, or EXIF data into tracked files.
- Tracked files may describe rooms and furniture generically. Say nothing in them about the owner's neighbours or where anyone lives.

## Running and checking

| Command | When | Time |
|---|---|---|
| `npm test` | always | about 10 s |
| `npm run play-check` | after touching `scene.js`, `main.js`, screens or a map: starts every building and mission in the real game | about 35 s |
| `npm run views -- "name"` | before and after a visual change; compare on `scripts/score-views.html` | 30 to 60 s |
| `npm run score` | before and after a gameplay change | about 100 s; `SCORE_LANES=24` before it is a little faster |
| `npm run map-check -- <id>` | after changing a map; hints, not a test | 1 s |
| `npm run build` | before a push (its chunk-size warning is known) | 2 s |

- **Run `views` and `play-check` one at a time.** Together, one timed out and the other never ended.
- In `views`, add cameras at the end and leave the existing ones alone. Unchanged Harlow pictures come out identical byte for byte, so `cmp` finds any change; `screen-loadout` and `fenwick-storage` can differ a little.
- `npm run dev` starts the game (port 5173). To play a building: the building → Custom mission (buildings without designed missions go straight there). **M** opens the map, **F** switches floors, and holding **`** shows the whole HUD. "Every guard, live" on Plan operation shows the guards on the map.
- **Preview pages** (`/scripts/*.html` on the dev server): `interior-preview` (the real renderer from fixed places, with frame times), `furniture-preview`, `weapon-preview`, `tool-preview`, `npc-preview`, `guard-study`, `peek-study` (a guard leaning out, moment by moment; options in its first lines), `fall-study`, and others for cover, lighting and windows.
- The desktop app's browser pane may slow a hidden page to about one frame a second, so don't time frames there. `scripts/score/chrome.mjs` drives a hidden Chrome with the graphics card, which can.

## System notes

**Guard systems.** All of these apply only when the rule "Guard variety & realism" is on, which gives guards a `traits` sheet. With it off, or in tests that pass no `missionSeed`, guards behave exactly as before.

| File | What it does |
|---|---|
| `src/guard-traits.js` | Seeded random, the five traits (perception, discipline, communication, handling, nerve), and their multipliers |
| `src/guard-posts.js` | Weighted posts, per-mission assignment, and the walk-pause-look routine |
| `src/guard-wounds.js` | Flinch, leg falls, gut-shot clock, surrender, and shot dispersion |
| `src/guard-guns.js` | Pistol or submachine gun: rounds, bursts, damage, who carries which |
| `src/guard-weapon.js` | Rounds left, reloads, stoppages, falling back to cover |
| `src/guard-radio.js` | Delayed, sometimes inaccurate radio calls and listener delay |

The mission seed is shown on the mission card and can be pinned with the "Mission seed" rule. "Guard marksmanship" scales guard accuracy. Not yet done: sounds for reloads and jams, securing a surrendered guard, a dropped-weapon model, and stopping a guard in cover from leaning out while reloading.

**Simulation performance (profiled 2026-11-11).**
- Movement and sight query a 1 m plan grid over the wall pieces (`src/spatial.js`) instead of scanning all pieces.
- Downed bodies sleep after lying still for a second.
- As a result, guards patrolling cost about 0.35 ms per frame, down from 6 ms.
- GPU cost is the open question. Measure it with the interior preview page or the browser's Performance tab, not by guessing.
