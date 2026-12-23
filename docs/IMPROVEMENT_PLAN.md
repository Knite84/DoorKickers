# Improvement plan: what to work on next, and how to tell it worked

Drafted 2026-12-21 from an investigation of the working tree that day, including the uncommitted guard-body changes. No game code was changed.

[POLISH_PLAN.md](POLISH_PLAN.md) still covers the visual steps and rendering conventions. This file sits above it: it says which efforts are worth doing, in what order, and what result would prove each one helped. Every effort is a **proposal** until the owner picks it.

## Why it feels like trading one reality for another

The work so far has been real, but most of it changed things the player can't feel in play.

1. **New content plays the same.** There are 34 guns, and every one puts an unarmored guard out of the fight with a single chest hit.
2. **The game around the content hasn't started.** Phase 8 of the polish plan (objectives, scoring, failure) is the only phase not begun. Better guards and guns have nothing to matter to yet.
3. **Nothing defines "better".** 28 of the 33 polish steps are built but unchecked, and most are judged by eye rather than against a number. The guard bodies are on their second full rewrite, with no agreed test for whether the new one won.
4. **The models have hit the limit of their method.** All 33 modelled guns are made of boxes and cylinders only. Another pass with the same shapes lands in the same place.

So the main recommendation is to **make choices matter first, then make them look good, and give every effort a number or a side-by-side to beat.**

## Baseline measured on 2026-12-21

These are the numbers to beat. All 378 automated tests passed.

| What | Result today |
|---|---|
| Chest hits to stop an unarmored guard (6 m) | 1, for all 34 guns |
| Different results across 34 guns (chest / armored chest / leg) | 6; 19 guns share one result |
| Glock 19 against an armored chest | 4 shots at 2 m, 20 m and 70 m alike |
| .50 BMG against a nightstand, desk or bookcase | Stopped, the same as 9mm |
| Unarmed player who just runs for the archive, up to 8 guards | Won 72 of 72, unhurt |
| Unarmed player who walks, 8 guards | Won 16 of 16, unhurt |
| Armed player who never fires, Martelli | Won 16 of 24 with 3 guards, 8 of 24 with 8 |
| Martelli mission length, running | About 10 seconds |
| Guard hit rate on a walking player | 91% at 4 m, 60% at 7 m, 28% at 15 m |
| Frame time at 1920x1080, Low / Medium / High | 10.6–13.5 / 12.6–15.4 / 15.6–19.3 ms (60 fps needs 16.7) |
| In play on Medium at 1600x900, 6 guards | 13.9 ms at spawn, 15.9 ms in a fight, slowest 5% over 33 ms |
| Weapon and equipment list visible on the loadout screen | 218 of 1,574 pixels, at 1600x900 |

How far to trust these:

- The mission runs used a scripted player that opens and unlocks doors instantly, so real players will do somewhat worse.
- Frame times come from the owner's graphics card (RTX 4070 SUPER) in an automated Chrome window. A slower machine will do worse.

## Recommended order

| # | Effort | Size | Why here |
|---|---|---|---|
| 1 | [Quick fixes and a clean slate](#1-quick-fixes-and-a-clean-slate) | S | Real bugs, and unfinished work to settle first |
| 2 | [A scoreboard](#2-a-scoreboard) | S | Turns "is this better?" into a command |
| 3 | [Mission stakes](#3-mission-stakes) | L | The biggest gap in the game |
| 4 | [Ammunition, armor and firearm data](#4-ammunition-armor-and-firearm-data) | M | Makes 34 guns into real choices |
| 5 | [Furniture and wall materials](#5-furniture-and-wall-materials) | M | Uses the same rules as effort 4 |
| 6 | [Menus and HUD](#6-menus-and-hud) | M | Very visible, low risk |
| 7 | [Guard behaviour](#7-guard-behaviour) | L | Needs stakes and ballistics to be worth it |
| 8 | [Frame time](#8-frame-time) | M | Must come before heavier models |
| 9 | [Firearm models](#9-firearm-models) | L | Needs the frame time from effort 8 |
| 10 | [Guard models](#10-guard-models) | L | Needs a decision about model files |
| 11 | [Physics](#11-physics) | M | Independent; can move earlier |
| 12 | [Sound review](#12-sound-review) | S | Only the owner's ears can do this |
| 13 | [Code health](#13-code-health) | M | Do in slices alongside the others |

S is one or two steps, M is three to five, L is six or more or needs a design decision. Take one numbered step per session, as in the polish plan.

---

## 1. Quick fixes and a clean slate

**Status, 2026-12-21: step 1 is built, awaiting the owner's check.** Step 2 is decided: the owner kept the new guard bodies, and the `_OLD` copies are deleted. They still need committing. Step 3 is the owner's.

**Bugs found**

- **Guards go to the wrong floor.** Upstairs footsteps arrive at a height of exactly 3.2 m, but the check is "greater than 3.2", so guards are sent to the ground floor. Confirmed on Martelli and the lodge. Two lines, in `alertGuards` and `hearFootstep` in `src/combat.js`.
- **Guard bullets follow different rules from yours.** They stop at drywall without marking it, and pass through intact glass without breaking it. The full fix is in effort 7; breaking the glass can be done now.
- **The map description stays on screen** from deployment until some other message replaces it (see [screenshot](audit/hud-at-spawn.jpg)).

**Steps**

1. Fix the three above, each with a test that fails first.
2. Settle the guard-body work. **Decided 2026-12-21: keep the new bodies.** Their remaining faults (aiming grip, armored neck and head, fallen heap, no variety) are effort 10, step 1.
3. Clear the backlog of 28 unchecked polish steps in one sitting: approve, reject or drop each. A step nobody misses can be dropped.

**Done when:** the footstep test passes on both two-storey maps, `git status` is clean, and every polish step is approved, rejected or dropped.

## 2. A scoreboard

**Status, 2026-12-21: built, awaiting the owner's check.**

- **`npm run score`** prints the numbers beside the last saved ones, in about 12 seconds. `npm run score -- --save "armor levels"` also records them in `docs/score-history.json`.
- **`npm run views -- "a name"`** takes 20 fixed pictures in about 12 seconds, using a hidden Chrome. `/scripts/score-views.html` on the dev server shows two sets side by side. Pictures stay on this computer, in `views/`.
- **How steady they are:** the same code gives the same numbers. Two picture runs matched exactly except for the loadout screen.
- **How to read win rates:** each is 48 missions, so a change of a few percent means little. The quick fixes moved two of them by 4 points (2 missions).
- **Not included:** frame time, which still needs a real screen.

**Goal:** one command that prints the baseline table above, so every later effort shows before and after.

**Steps**

1. `npm run score`: lethality for every gun, what each material stops, guard hit rates, and win rates for scripted players. It uses the real simulation and needs no browser.
2. A fixed set of camera positions, reusing `scripts/interior-preview.html`, for before-and-after pictures: a guard at 3 m, a guard aiming, the first-person view of each gun class, and the loadout screen.
3. Save each result to a small history file, so drift shows up.

**Done when:** the command runs in under a minute, reproduces today's table, and is mentioned in `HANDOFF.md`.

## 3. Mission stakes

**Evidence**

- An unarmed player can ignore every guard and win every time. Guards "detain" but never restrict you. The README says this is deliberate for the prototype; it has now become the winning strategy.
- All four maps have the same objective: collect one archive and leave.
- The debrief lists statistics but gives no result to improve on, and has no one-click retry.
- The default map is a two-room box, while Martelli, by far the richest map, has to be chosen.

**Goal:** a mission you can fail, do well, and want to replay.

**Steps**

1. **Detention that counts.** If a guard holds you within arm's reach for a few seconds, you are arrested and the mission ends. You can break away by moving off, drawing a weapon or using a flashbang. Keep it as a rule, so today's behaviour is still available.
2. **Retry.** A button on the debrief that redeploys with the same map, kit and seed.
3. **Mission results.** Time, noise, casualties, injuries and whether you were seen, shown as separate results with your personal best. No single score: `DESIGN.md` says not to penalise how people choose to play.
4. **Objectives as data.** A mission becomes a list of goals instead of one fixed archive. Start with two new types: *rescue* (lead someone out) and *clear* (every guard down or surrendered).
5. **Optional constraints:** no kills, never seen, time limit.
6. **Three authored Martelli missions** using the pieces above, with Martelli as the default map.
7. **Planning that carries into play:** draw a route on the floor plan and see it on the tactical map. This is the start of the "Door Kickers" idea itself.

**Files:** `src/simulation.js`, `src/guard-ai.js`, `src/debrief.js`, `src/screens.js`, `src/plan-view.js`, `src/maps/`, and a new `src/objectives.js`.

**Steps 1 and 2 built 2026-12-21, awaiting the owner's check** (tuning in `src/arrest.js`). Arrests alone left the runner winning 69% of missions against 3 guards. The cause was recognition: suspicion grew at the same rate at any distance, and in every run nobody noticed, the bot had passed within 0.6 m of a guard. Guards now recognise you faster up close (rule `closeNotice`, default 0.5, `src/noticing.js`).

Missions won unarmed on Martelli, 3 and 8 guards: running 0% and 0%; creeping with a varied plan 67% and 35%. The planned bot's bumps are ignored, as if it had stepped round guards. At strength 1 the same bot won 19% and 0%. Earlier figures for creeping (94% to 100%) are not comparable: that bot was walking through guards.

Still open: how hard this feels to a person, and armed play. The armed bot, which never fires, fell from 77% to 2% against 3 guards.

**Steps 3, 4 and 5 built 2026-12-21, awaiting the owner's check.** Goals are in `src/objectives.js`, the captive in `src/captive.js`, personal bests in `src/records.js`. A captive follows the exact path you walked, can be hurt only by the player, and their death ends the mission. Breaking a challenge never ends a mission.

**Step 6 built 2026-12-21, awaiting the owner's check.** Three designed missions in `src/missions.js`: The Ledger (take it, dusk, 3 guards), The Guest (rescue, night, 4 guards) and Closing Time (clear, day, 8 guards, two in plates). Martelli and The Ledger are the defaults for a new player. The guards a briefing describes are always there; the others are drawn at random.

Missions won by the test players, 48 each: The Ledger 60% and The Guest 19%, creeping, unarmed, with no equipment, backing away from guards; Closing Time 60%, all-out fighting without cover. These are bots, not people: use them to compare versions, not to predict how hard a mission feels.

The review also found guards stuck at the garage and deck steps (20 of 120 test missions). They now climb from the foot and keep clear of the rails: 0 of 120.

**Step 7 built 2026-12-21 for one person, awaiting the owner's check.** Draw a route on the briefing plan, follow it on the tactical map, and compare it with the way you went in the results.

**One teammate built 2026-12-21, awaiting the owner's check.** They walk a route you draw, wait at marked points for your go, follow you, fight, and can be found and shot. The mission waits for them at the exit. A whole team is a later stage, to start only when the owner asks for it.

**Done when:** the unarmed runner wins fewer than 1 in 4 missions with 3 guards, a careful player can still win unseen, and the owner replays a mission by choice.

**Owner decided (2026-12-21): eventually both.** One operator comes first; a team follows as its own project. So step 7 stores a route as plain data that belongs to a person (a list of points with floors, and what to do at each), not to "the player". The same route can later be given to a teammate.

## 4. Ammunition, armor and firearm data

**Status, 2026-12-21: steps 1 to 4 are built, awaiting the owner's check.** Steps 5 and 6 are not started. The evidence below describes the game before this change.

- **Where it lives:** `src/calibers.js` (published loads and links), `src/ballistics.js` (all the tuning), `armorType` and `gradedWounds` in the rules.
- **Changed from the table below:** plates have one level, not two, and stop all 5.56.
- **Weak data:** barrel-length speed changes marked `perInchEstimate` borrow a similar cartridge's figure. The 6.8x51 row is the commercial load; no complete figures were found for the military one, and its beating plates is a guess. 8.6 Blackout comes from a retailer's own measurements.
- **Barrels** match the models as drawn. Sources disagree on the M250 (16 or 17.5 in) and the M240L (20.8 to 21.7 in).
- **Measured:** guns that drop an unarmored guard with one standard chest hit went from 34 of 34 to 19. Standard ammunition gives 9 different results across the guns, and 14 when all three types are counted (the target was 12). Hollow-point beats standard somewhere for 13 guns, solid for 26. (Before the stopping-power change of 2026-12-23; run `npm run score` for today's figures.)
- **Side effects:** a round that armor stops no longer hits anyone behind. Doors and furniture take the new damage too: a Glock needs 5 shots on a door, not 4, and the minigun does about 70% more per round.
- **Default (owner, 2026-12-21):** one armored guard. With mixed armor, the mission seed picks vest or plates. Settings saved before armor types existed move from 0 to 1 once; a later choice of 0 is kept.
- **Still open:** the .50s need the fewest hits against everything; their cost is handling, not stopping power.

**Evidence**

- One chest hit ends any fight, whatever the calibre. In `reactToHit` (`src/npc-body.js`), any surviving, unprotected chest hit puts the guard down for good, even at 65 health.
- Armor is one type: 35% damage for 10 hits. A .338 sniper rifle needs 3 shots against it, the same as a .45 pistol.
- Hollow-point and solid ammunition gave no benefit over standard against armor. Solid was worse in the M4 (4 shots, not 3).
- Moving, firing from the hip and long bursts don't widen your shots; only the shotgun spreads.

**What a paper test showed.** I tried a simple model on seven rounds, outside the game: damage grows gently with bullet energy, a guard drops after enough damage, and armor stops some rounds and not others. The seven rounds gave **five different results**. Changing the damage curve barely mattered: 10 of the 12 settings I tried also gave five, and the other two gave six. **Armor that stops some rounds and not others is what makes calibre a choice.**

| Round | Energy | Chest hits to drop: none | Handgun vest (HG2) | Rifle plate (RF1) | Better plate (RF2) |
|---|---|---|---|---|---|
| 9mm 124 gr | 637 J | 2 | 12 | 12 | 12 |
| .300 BLK subsonic 220 gr | 676 J | 2 | 12 | 12 | 12 |
| 5.56 M193 | 1,779 J | 2 | 2 | 8 | 8 |
| 5.56 M855 | 1,805 J | 2 | 2 | 2 | 8 |
| .300 BLK supersonic 125 gr | 1,845 J | 2 | 2 | 8 | 8 |
| 7.62 NATO M80 | 3,461 J | 1 | 1 | 7 | 7 |
| .338 Norma 300 gr | 6,221 J | 1 | 1 | 1 | 1 |

Energies are worked out from the masses and speeds in the sources below. The hit counts are game tuning, not medical or ballistic fact. The armor levels follow the tests in the US armor standard, with three guesses for rounds it doesn't test: RF1 fails against M855, plates stop .300 Blackout, and nothing here stops .338.

**Steps**

1. **Calibre table** in a new `src/ballistics.js`: bullet mass, speed, energy, a source link for every row, and a "not sourced yet" flag. Guns point to a calibre; barrel length adjusts speed.
2. **Armor levels:** none, handgun vest, rifle plate. Armor is visible on the guard, so you can choose ammunition or aim elsewhere.
3. **Graded chest hits:** stagger, then down. Pistols need follow-up shots; big rifles don't.
4. **Ammunition as a trade:** hollow-point is best against no armor, solid beats plates, standard sits between.
5. **Accuracy that depends on you:** wider when moving, firing from the hip or in long bursts; tight when aimed and still. This separates SMGs, rifles and LMGs more than damage can.
6. **Limited spare magazines**, as a rule.

**Leave out for now:** bullet drop and travel time. At house distances neither would be noticeable. Weaker hits at long range matter little for the same reason, so treat them as optional.

**Done when:** the scoreboard shows at least 12 different results across the guns, no gun is best at everything, and each ammunition type wins at least one situation.

**Owner decides:** today's instant chest takedown is documented behaviour. Is step 3 on by default, or a "realistic wounds" rule?

**Sources:** now one per cartridge in `src/calibers.js`. The general table I found lists the highest value recorded per cartridge, so it isn't safe to copy.

## 5. Furniture and wall materials

**Status, 2026-12-22: built, awaiting the owner's check.** Materials are in `src/materials.js`, how each piece is built in `src/furniture-makeup.js`. Guards' bullets follow the same rules through furniture, but walls still stop them (effort 7).

| Damage left after | 9mm | 5.56 | .338 | .50 | Buckshot |
|---|---|---|---|---|---|
| Interior wall | 75% | 88% | 94% | 96% | 89% |
| Masonry | 0 | 0 | 0 | 52% | 0 |
| Nightstand | 0 | 46% | 78% | 84% | 0 |
| Full bookcase | 0 | 0 | 0 | 44% | 0 |
| Sofa | 46% | 78% | 90% | 93% | 36% |
| Fridge | 0 | 43% | 77% | 84% | 0 |
| Washing machine | 0 | 0 | 53% | 69% | 0 |

The evidence below describes the game before this change.

**Evidence:** in `durability` (`src/furniture.js`), wood, appliances and fixtures all stop every bullet. Sofas and beds let every bullet through with no loss. A nightstand is perfect cover against a .50.

**Goal:** you learn what is cover and what only hides you.

**Steps**

1. **Material table** shared by walls and furniture: density, and how much a bullet loses per centimetre. Replaces both the separate wall costs and "infinite" furniture.
2. **Give each piece a real make-up:** an outer thickness and material, and whether it is hollow. A dresser is thin panels and air; a full bookcase is a deep block of paper; a washer is thin steel around a heavy drum.
3. **Slow bullets by path length**, so shooting a desk end-on differs from shooting through its top.
4. **Weights** worked out from size and material, used by effort 11.
5. **Show it:** splinters and an exit hole when a shot goes through.

| Material | Density, kg/m³ |
|---|---|
| Red oak / white oak | 705 / 753 |
| Pine | 400–657, by species |
| MDF | 600–900 |
| Particleboard | 600–800 |
| Plywood | 400–750 |

**How good the penetration data is:** good enough for the order of things, not for exact numbers. In one informal test, 9mm, .45, 5.56 and 00 buckshot all went through four sheets of drywall, while #4 birdshot stopped at the third. In the game, a standard 9mm stops inside **one** two-sheet wall. That is too weak, and worth correcting here. Buckshot does get through (75% of its damage), because the first pellets open a hole for the rest. I found no solid data for bullets through furniture, or furniture weights by piece, so those will be calculated estimates and labelled that way.

**Done when:** 9mm and buckshot pass an interior wall, a nightstand stops no rifle, and a full bookcase or washer stops pistols but not a .50.

## 6. Menus and HUD

**Evidence** ([loadout](audit/loadout-screen.jpg), [in play](audit/first-person-weapon.jpg))

- The loadout screen shows 14% of its list at once. Mission settings and paragraphs fill the rest.
- A rifle and a DMR share the same silhouette. No gun shows damage, recoil or handling, so you can't compare.
- 71 pieces of text on that screen are 10 pixels or smaller.
- In play, a website-style header covers the top 80 pixels, three rows of key hints never leave, and "Click here to aim" sits just under the door prompt.
- The game is still called "UNTITLED".

**Steps**

1. **Clean HUD.** A Minimal HUD setting exists but is off, and it hides useful things such as the objective along with the clutter. Make the normal HUD tidy instead. No header in play. Key hints fade after the first minute and come back with a held key. Smaller health panel. One place for prompts.
2. **Split the screens:** mission, then loadout, then briefing. Each fits without scrolling at 1600x900.
3. **Weapon picker:** list on the left, a turning 3D view of the actual model in the middle, comparison bars on the right. The bars come from real game data, so they can't drift from play.
4. **"What will this stop?" strip:** drywall, door, desk, vest and plate, ticked for the chosen gun and ammunition. It replaces the penetration paragraph. Needs effort 4.
5. **Consistent type:** one set of sizes, nothing under 12 pixels, readable contrast.
6. **Name and title screen.**

**Files:** `src/menus.js`, `src/screens.js`, `src/main.js`, `src/style.css`, `src/ui.css`.

**Done when:** two guns can be compared without scrolling, nothing is under 12 pixels, and the HUD covers less than 10% of the screen in a calm moment.

**Owner decides:** the name.

**◐ Steps 2 to 5 built 2026-12-22, awaiting owner check.** The owner chose a workbench for the kit with an armoury for swapping guns, from three sketches.

- **Bench** (`src/menus.js`, `src/kit-view.js`, `src/bench-layout.js`): everything you carry, drawn with the models used in play, at true relative size. Quantities change the pile; things left behind stay as faint copies. The same screen is the Tab inventory during a mission.
- **Armoury** (`src/kit-stats.js`): the guns of one kind, the chosen one turning (drag it, or use the arrow keys), and six bars against the gun carried now. A full bar is the best gun of the kinds being compared. The hits and "Goes through" figures call the same functions as a shot in play.
- **Screens** (`src/screens.js`, `src/screens.css`): title over the house, missions as sheets with their own floor plans, custom mission settings on their own screen, briefing, debrief, pause and settings to match.
- **Measured:** nothing scrolls and no text is under 12 px on the loadout, missions, custom mission or briefing screens, at 1280x720, 1600x900 and 1920x1080. The loadout showed 14% of its list before. It opens in about 60 ms the first time.
- **Left:** step 6 (the name). The goggles have simple new models (`src/worn-models.js`), seen only on the bench. Phone-sized windows stack the panels but were not looked at.

**◐ Step 1 built 2026-12-22, awaiting owner check.** The owner chose a HUD that is quiet until something matters, with a strip of the kit when you switch.

- **What shows** (`watchHud`, `src/hud-model.js`): health when it changes or is at half; ammunition when you fire, reload or are down to a third; the goal and compass when the goal changes; the kit strip when you switch or use something up. Holding ` shows all of it with every key.
- **Being noticed:** marks round the crosshair point at a guard who can see you and fill as they become sure. A mark stays where they last saw you from and fades, so it never tracks anyone through a wall. This tells more than the old exposure bar, which had no direction. So does the goal on the compass. Each has a switch in Settings; a captive's room and the last guards are never marked.
- **One place for prompts,** under the crosshair, using the keys you bound (some used to say E or Q whatever you had chosen).
- **Measured** at 1280x720, 1600x900 and 1920x1080: 22% of the screen covered in a calm moment before, under 2% now, most of it the key hints that leave after the first minute. No text under 12 px (48 pieces before), nothing overlapping, about 0.1 ms a frame.
- **Not seen:** a long real mission, a real gunfight, phone-sized windows.

## 7. Guard behaviour

**Evidence:** guards share sightings and take cover when hurt, but don't coordinate. When they lose you, they walk to your last reported position and turn on the spot. All carry the same pistol, firing every 0.8 seconds. Their bullets can't pass through drywall, so walls are perfect cover for you and not for them.

**Steps**

1. **One bullet for everyone.** Guards fire through the same code as the player, so walls, glass and furniture behave the same both ways. Do this right after effort 4.
2. **Guard weapons:** pistol, SMG, shotgun and rifle, matched to their armor and shown on the body.
3. **Roles in a fight:** one holds you in place, another moves around. Start with two guards and one simple rule: never both through the same door.
4. **Hold and search:** guards who lose you watch the exits, then search room by room.
5. **Reactions you can read:** a short aiming delay and a visible or spoken cue before the first shot. Today a guard who has identified you as armed fires as soon as the line is clear.

**Done when:** an armed player standing still in one room is attacked from two sides in most runs, and players can say why they were hit.

**Risk:** steps 1 and 2 make the game much harder. Re-check win rates after each.

## 8. Frame time

**Evidence:** High misses 60 fps even on a strong graphics card. Most of the time goes on the processor issuing 440 to 870 separate draw instructions per frame in the first measurement, and up to 1,250 in the outdoor comparison views on High, not on the graphics card. All 33 gun models are built at the start (1,223 separate parts), and deploying took 3.6 seconds. Opening a door or breaking a wall triggers a lighting update that costs about 3 ms a frame for up to 4 seconds.

**Steps**

1. **Join each gun's parts** into one mesh per moving piece, and build a gun only when it is carried. `mergeGeometries` is already used for doors.
2. **Join or batch furniture and trim** that share a material. Three.js has `BatchedMesh` for this; it allows only one material per batch.
3. **Redraw shadows only when something moves.** They cost about 2 ms a frame.
4. **Move the lighting update to a background worker.**
5. **Check on a weaker machine**, such as a laptop with built-in graphics.

**Done when:** High stays under 14 ms at 1080p, the slowest 5% of frames in a fight stay under 20 ms, and draw instructions are at least halved.

**Measured again (2026-12-23), for weaker machines.** Hidden Chrome on the owner's computer (RTX 4070 SUPER), Martelli unless said. No weak machine was tested: the processor was slowed 4 to 6 times, and pixels were drawn by the processor to see which effects cost most. Step 1 above is done (effort 9). These are the figures from before the changes listed under **Built** below.
- **Low is no faster than Medium** here: 11.0 against 10.7 ms of work a frame, 517 against 539 draw instructions. It only lowers the picture size and drops two effects.
- **Relighting never rests.** Guards working doors changed the light 8 times in 15 s, and 73% of frames spent up to 3 ms on it. The slice is per frame, so slow machines take longest: at under 2 frames a second it had not finished after 30 s.
- **Small separate objects.** Skipping about 200 plain boxes and cones (window frames, trees) took draw instructions from 576 to 373 and work from 4.5 to 3.3 ms. Joining them should come close.
- **Sun shadows** are redrawn every frame: 375 of 576 draw instructions, about 1.5 of 4.5 ms.
- With relighting moved away, those objects skipped and shadows every third frame, work fell by about a third at 6 times slower (about 15 to 10.6 ms, three rounds).
- **Surface shading is most of the pixel cost:** a plain shader took a Low frame from 672 to 222 ms when the processor drew it. Drawing depth first did not help.
- **The title and planning screens** cover the building, yet it is still drawn behind them as fast as the screen allows (160 a second here).
- **Deploying to Martelli takes 4.6 to 5.8 s:** about 2.5 s is the first picture (mostly preparing shaders, 56 to 64 of them) and about 1.1 s is light, worked out twice.

**Built (2026-12-23): the speed-ups that leave the look alone.**
- **Light in the background:** `src/light-field.js` does the sums and `src/light-worker.js` runs them. The last 8 results are kept, since guards work the same few doors. Without a worker the page does it as before.
- **Joined objects:** window frames, trees, loose lamps, doors and handles are drawn in batches (`src/scene-batches.js`).
- **Menus:** nothing is drawn behind a screen that hides the building, and four pictures a second behind the title and pause screens, where it shows through.
- **Loading:** shaders are prepared side by side (`scene.prepare`), and the building being left is no longer drawn again while the next one loads.
- **Measured** on Low with the processor slowed 4 times, old and new in turn (a hidden Chrome from `scripts/score/chrome.mjs`, `Emulation.setCPUThrottlingRate`, and one full turn of the view over 240 frames; the script was not kept):

| Building | Work a frame | Slowest 5% | Draw instructions | Time to start |
|---|---|---|---|---|
| Martelli | 18.7 → 14.2 ms | 28.2 → 21.5 ms | 516 → 324 | 7.0 → 2.7 s |
| New Haven | 17.4 → 13.7 ms | 29.1 → 21.1 ms | 498 → 304 | 7.1 → 2.8 s |
| Lodge | 9.3 → 8.1 ms | 13.0 → 10.8 ms | 315 → 121 | 1.4 → 1.6 s |

- Memory in use rose by roughly 40 MB in the big houses; not looked into.
- **Looks the same:** 53 comparison views and 18 more (doors, lamps, power cut, optics, overhead, tactical map) differ clearly in under 0.1% of their pixels.
- **Still to do:** a Low setting that is really low (plainer surfaces, shadows less often; show the owner pictures first), sharpness that adjusts itself, and a try on a real weak machine.

## 9. Firearm models

**Evidence:** 33 models use 1,078 boxes, 145 cylinders and no other shape. The six rifles have almost the same outline. In first person you mostly see the back of the stock and a flat green box for an arm ([screenshot](audit/first-person-weapon.jpg)).

**Recommendation:** keep making guns in code, but with better shapes. The free packs I found are generic guns in formats that need converting. They wouldn't give you a recognisable HK416 or Mk 23.

**Steps**

1. **Better building blocks:** a side outline cut to shape with softened edges (receivers, stocks, grips, curved magazines) and turned shapes (barrels, suppressors, scopes). Three.js includes both.
2. **Prove it on one gun.** Rebuild the M4A1 and put it beside the current one, in first person and side-on. **Stop here if the owner doesn't clearly prefer it.**
3. **Hands and sleeves.** Replace the box arm with shaped gloves and a sleeve. You see this in every frame of the game, so it is worth more than any single gun.
4. **First-person framing:** move the gun so its recognisable side is visible, and lighten the near-black materials.
5. **Roll out by family:** AR-type rifles share parts, then pistols, MP5s, bolt-actions and belt-feds. Rebuild the most-used gun in each family first.
6. **Surface detail:** worn edges, metal against polymer, small markings.

**Done when:** the owner can name each rifle from its black outline, and no gun is more than 5 draw instructions.

**Built (2026-12-22, waiting for the owner to look).** All 34 guns are rebuilt from side outlines and turned shapes, with gloved hands that wrap the grip.
- Shapes: `src/weapon-parts.js` (part types), `weapon-pieces.js` (shared stocks, sights, scopes), `weapon-hands.js`, `weapon-models.js` (the guns). `weapon-mesh.js` turns parts into geometry and `weapon-view.js` shows the held gun, building it when first carried.
- **Measured:** 3 to 4 draw instructions per gun with hands (was 10 to 52), one more with a suppressor or while loading a shell; 8,360 to 14,950 triangles (was 204 to 840).
- Resting poses are in `rests` in `weapon-handling.js`. The reload is drawn differently: the gun comes up and the free hand changes the magazine. No timings changed.
- Look at them in `scripts/weapon-preview.html`, which has a black outline switch. Closest look-alikes: the two MRADs, the two Q Fixes, the two Glocks.
- **Checked in the running game:** frame time is no worse (2.5 ms against 3.4 before, same spot), and aiming, reloading, switching and holstering look right with the M4A1. Not yet looked at in play: cover poses and casings with every gun.

**Straighter wrists (2026-12-23, waiting for the owner to look).** The owner saw that the player's hands looked bent backwards. At rest, most were turned about 60 degrees towards the little finger (the knife 77); a real wrist manages about 35.
- Wrists sit lower on the grip, forearms come in flatter, and the left hand lies slantwise under a fore-end, following its forearm (`lean` in `hand()` keeps each finger centred on the gun). At rest, none now turns more than 36 degrees; `test/wrists.test.js` checks every gun and tool.
- In swings and throws the forearm keeps its slope, and the knife tips less in a stab. Wrists still bend up to about 88 degrees at the end of an axe swing (109 before).
- Offered and not chosen: a thumb with a muscle at its base, and a slimmer wrist and cuff. As sketched, it put the HK416 and the claymore just over the triangle limits.

**Tools and throwables built the same way (2026-12-22, waiting for the owner to look).** All ten things you can hold: grenade, flashbang, Molotov, knife, axe, crowbar, pick gun, det cord, claymore, med kit.
- Shapes are in `src/tool-models.js`, at published sizes where there are any (the pick gun, bottle and med kit are guesses). `src/tool-view.js` draws them in the hand and in the world, and `src/tool-handling.js` moves them: throw, swing, stab, place, pick, heal. Look at them in `scripts/tool-preview.html`.
- Thrown things tumble, roll and lie on the floor. A charge lies flat on its wall or door and swings with the door. The Molotov's rag burns in the air. A grenade's pin and lever stay behind.
- Drawn only: `npm run score` gives the same numbers as before. The simulation only notes `state.toolUse` (when a tool was used) and a charge's `normal` (which way its wall faces).
- **Measured in the running game:** 2.1 to 2.5 ms a frame with any of them in hand, the same as with the rifle.
- Known: a claymore can be placed inside a sofa, where it can't be seen. It could before, too. The goggles have no model, since they are never seen in the hand.

## 10. Guard models

**Evidence** ([screenshot](audit/guard-3m.jpg)): the new suited guard holds up at 2–3 m. But every unarmored guard is now identical, the armored guard has a long neck and small head, the pistol sits beside the hands when aiming, and a fallen body folds into a heap. This is the second full rewrite by the same method.

**Recommendation:** don't start a third rewrite. Finish what's there, then run one fair trial against a ready-made body.

**Steps**

1. **Fix the four visible faults:** grip and elbows when aiming, neck and head proportions, the fallen heap, and variety in face, hair, build and clothing.
2. **One trial with a ready-made character.** Quaternius offers a rigged set of human bodies and a separate library of 120+ animations, both free for any use (CC0) and in formats Three.js can load. Three.js already includes the loader, so no new dependency.
3. **Compare on the preview page:** both guards standing, walking, aiming, hit and fallen, at 3 m and 10 m. The owner picks. **The loser is deleted.**
4. **If the ready-made body wins:** drive it from the existing 16 joints, so hit zones, wounds and falls stay exactly as they are.
5. **Clothing and gear that mean something:** armor and weapons visible, matching efforts 4 and 7.

**◐ Step 5 (gear) and the neck and head part of step 1, built 2026-12-22, awaiting owner check.** The armored guard was still the older body, with a tube neck and boxes for armor.
- **One person, two wardrobes:** the face, hair, hands and shaping tools of the suited guard moved to `src/guard-parts.js`; `src/guard-gear.js` dresses everyone else. The suit is the same, triangle for triangle.
- **Gear follows the body.** Pouches, pads and webbing are laid on the surface of the clothes (`surface` and `pad`), so they bend with it when a guard crouches or falls.
- **Rifle plates:** plate carrier, pouches, radio, back pack, belt with an empty holster, high-cut helmet, often ear protection, a mask, goggles or glasses, gloves, knee pads, laced boots. Four matched color sets.
- **Handgun vest:** a zipped vest with badge and name strip over a uniform shirt, bare head, duty belt. Four sets. Armor is always clearly darker than the shirt, and no guard wears the teammate's blue. Tests check both.
- **Measured in the running game:** eight armored guards 3.0 ms a frame, eight suits 3.0. A guard in plates is about 10,700 triangles, in a vest about 7,500.
- **Falls (built 2026-12-22, awaiting owner check):** bodies topple and lie down instead of folding up. The legs hold for a moment, the body tips mostly the way it was hit, knees bend only forwards, thighs do not cross, and a lying body grows still until it rests. Over 96 fatal hits on open floor, head to feet went from about 0.4 m to 1.3 to 1.4 m; about one in six still ends up curled under a metre. `scripts/fall-study.html` shows twenty falls at once.
- **Still open from step 1:** variety among the suited guards, who still share one face.

**Known limits:** the ready-made bodies average 13,000 triangles, against roughly 2,000–3,000 for the first skinned guards. I haven't confirmed that the library has pistol-aiming or hit animations; its page only says it covers "combat and gun".

**Done when:** at 10 m you can tell guards apart and see who is armored, and aiming hands hold the gun.

**Owner decides:** may the game include model files? The polish plan says nothing needs an asset pipeline. `DESIGN.md` already allows CC0 art, and the README names GLB files as the future replacement path. They would ship with the game, so it stays browser-only.

## 11. Physics

**Status, 2026-12-22: built, awaiting the owner's check.** No physics library. What each step became:

1. `src/steady.js`: the mission moves in steps of 1/60 s and is drawn between them. The same play gives the same result at 30, 60 and 144 fps (`test/physics.test.js`).
2. Grenades bounce and roll (`thrown` in `src/equipment.js`). The frag fuse went from 1.5 to 2.2 s, to leave time for a bank shot.
3. Bodies are pushed by the bullet's momentum (`bodyPush` in `src/npc-body.js`) and thrown a little by blasts.
4. Furniture shields a blast by material (`blastTuning`).
5. Doors have a leaf that moves (`src/door-motion.js`). Sight, shots and walking still treat a door as open or shut, so you can't yet peek through a crack or shoot past a half-open leaf.
6. Loose furniture can be pushed, dragged or tipped with U (`src/shove.js`). Pieces only turn by going over, and light baked into the room does not follow a moved piece.

An independent review then found 11 faults, all fixed and, apart from the rubble that stayed between missions, the arrest hold and the smaller hitches, covered by tests. The ones that shaped the design:

- A person never stops a door half way. Opened by hand it moves them aside for a moment and then goes past; only a kick hurts. So a door always looks as open or shut as it is.
- Guards give a barricade 4 seconds without getting anywhere, then knock the piece over. In 603 trials on Martelli and 195 on a small map, every guard got through.
- Guards could never open the garage door from its ends, and could get stuck stepping off the drive. Both were older faults. The garage door now goes up and over.
- While a piece slides, routes and shadows are refreshed about once a second, which costs a short frame of about 18 ms. Refreshing only the cells round the piece would remove it.

The evidence below describes the game before this change.

**Evidence**

- Thrown items stop dead when they touch a wall and drop straight down, and they ignore furniture. You can't bounce a grenade round a corner.
- Every bullet pushes a falling body by the same tiny amount, from 9mm to .50. Explosions don't push bodies at all.
- Furniture doesn't shield anyone from a blast.
- The simulation advances by however long the last frame took, so results can differ slightly between fast and slow computers.

**Steps**

1. **Fixed time steps** of 1/60 second for the whole simulation. Do this first: it makes tests, replays and tuning dependable.
2. **Grenades that bounce and roll** off walls, floors and furniture.
3. **Impacts with weight:** push a body by the bullet's momentum (from effort 4), kept modest, because real bullets don't throw people. Blasts push harder.
4. **Furniture shields blasts** according to its material (effort 5).
5. **Doors that swing** and can be nudged, kicked, or blocked by a body.
6. **Furniture you can shove**, using the weights from effort 5: tip a table for cover, block a door.

**Use a physics library?** Not yet. Rapier is free and capable, but its easy-to-bundle version is about 2.2 MB (about 0.8 MB compressed), and it would need to be kept in step with walls that break apart. Steps 1–5 don't need it. Reconsider at step 6 if stacked or tumbling furniture is wanted.

**Done when:** the same seed and inputs give the same result at 30 and 144 fps, and a grenade can be bounced through a doorway.

## 12. Sound review

The sound system is built, but the polish plan still lists it as unchecked, and I can't hear it.

1. The owner plays one Martelli mission with headphones and notes anything wrong, using the list in `HANDOFF.md`.
2. Fix the top three.
3. Give each calibre its own report, from the effort 4 table, so guns can be told apart by ear.

**Done when:** with eyes closed, the owner can tell a pistol, a rifle and a .50 apart, and say which side a guard is on.

## 13. Code health

**Evidence:** `src/scene.js` (937 lines) and `src/main.js` (739) each do several jobs, so most changes touch them. The README is out of date in places.

1. Split `main.js` into input, game loop and HUD, just before effort 6.
2. Move weapon drawing out of `scene.js`, just before effort 9.
3. Bring the README up to date and shorten `HANDOFF.md`.

**Done when:** tests still pass, nothing changes on screen, and neither file is over 400 lines.

---

## If only three things get done

1. **Quick fixes and the scoreboard** (efforts 1 and 2).
2. **Detention that counts, plus retry** (effort 3, steps 1 and 2). The smallest change that turns this into a game.
3. **Armor levels and graded hits** (effort 4, steps 1 to 4). The moment 34 guns become 34 choices.

## Decisions for the owner

| Decision | Recommendation | Holds up |
|---|---|---|
| Can the player be arrested and lose? | Yes, as a rule that is on by default | Effort 3 |
| One operator, or a team? | **Decided: eventually both**, one operator first. One teammate is built (2026-12-21) | Effort 3, step 7 |
| Does one chest hit always stop a guard? | No; graded, with the old way as a rule | Effort 4, step 3 |
| May the game ship free model files? | Yes, for one trial | Effort 10, step 2 |
| What is it called? | Yours to choose | Effort 6, step 6 |

## Sources

**Ammunition and armor**
- [NIJ ballistic protection levels, Standard 0123.00](https://nij.ojp.gov/specification-nij-ballistic-protection-levels-and-associated-test-threats-nij-standard-012300): test rounds, weights and speeds for 9mm, M193, M855 and M80
- [.300 AAC Blackout](https://en.wikipedia.org/wiki/.300_AAC_Blackout): 125 gr and 220 gr loads from a 16-inch barrel
- [7.62x51mm NATO](https://en.wikipedia.org/wiki/7.62%C3%9751mm_NATO): cross-check for M80
- [Black Hills .338 Norma load](https://www.black-hills.com/?p=1502): 300 gr at 2,625 ft/s from a 24-inch barrel. Taken from a search summary; confirm before use
- [Table of cartridges](https://en.wikipedia.org/wiki/Table_of_handgun_and_rifle_cartridges): highest values recorded per cartridge, so not used for tuning

**Walls and materials**
- [Drywall test, The Truth About Guns](https://thetruthaboutguns.com/sheetrock-penetration-testing-take-1): four sheets about an inch apart; informal
- [Shooting through walls, Gun Digest](https://gundigest.com/gear-ammo/ammunition/terminal-ballistics-shooting-through-walls): handguns only; informal
- Densities, from search summaries: [wood](https://engineeringtoolbox.com/wood-density-d_40.html), [panel products](https://www.engineeringtoolbox.com/timber-mechanical-properties-d_1789.html)

**Models and tools**
- [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) and [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html): CC0
- [Ultimate Guns Pack](https://quaternius.com/packs/ultimategun.html): CC0, generic guns, no GLB
- [Three.js BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html)
- [Rapier size and licence](https://mcp.depscope.dev/pkg/npm/%40dimforge/rapier3d-compat): from a third-party index
