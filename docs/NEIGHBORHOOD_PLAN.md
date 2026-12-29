# Neighborhood map: proposed plan

Draft 8, 2026-12-29, for review by the other architects. The game has a first playable version, with guards at Harlow House: choose Larkwater on the first screen. The rest is still a proposal.

## Summary

Put the existing buildings on lots in one large, **invented** lakeside neighborhood called Larkwater. A mission names the houses it uses. Those load in full behind the loading screen, and every other house is a cheap closed shell.

![Map of Larkwater](neighborhood-map.svg)

The four proposals that matter most:

1. **Load by mission, simplify by distance.** The houses a mission needs are known before it starts, so nothing has to stream in during play. Distance only decides how much detail is drawn.
2. **Make the street fit the game.** Walls can only run along x or z today. So the houses that can be entered stand on a stretch of Shore Road that runs exactly east-west, or straight across the water from it. They are all square to each other. Streets curve everywhere else.
3. **Keep the neighborhood separate from the building maps.** It has its own data, ground, collision and drawing. It must not become one giant `map`.
4. **Keep it invented.** No real place was traced, and none should be.

## What the owner decided (2026-12-29)

| Topic | Decision |
|---|---|
| Place | Invented, about 700 by 780 m, with its own lake shape and a broad main water |
| Homes | Harlow and Fenwick House stand on opposite sides of the lake, with no bridge between them |
| Mission, first version | One target house |
| Next | At least two houses in a mission |
| Likely after that | Houses chosen during planning, such as a sniper team in a neighboring house giving overwatch and suppressive fire on the target |
| Other houses | Closed shells: solid, locked, can't be entered |
| First playable version | The whole neighborhood |
| Guards | Some chase off the property, some stay to secure the house. Chasers later break contact and hold |
| Slowest computer | Ideally a five-year-old office laptop with integrated graphics. The owner will accept a higher minimum if that isn't workable |

## The layout

The data is in `src/neighborhoods/lakeside.js`. `npm run neighborhood-map` redraws the picture, and `test/neighborhood.test.js` checks the rules below. This is a first proposal: the owner has not approved the shape, the names or the lots.

| Place | What it gives a mission |
|---|---|
| **Larkwater** | A small basin, a narrow waist, then a broad main water about 330 m across that runs on south. One island |
| **Shore Road** | Harlow, on the south shore with its back to the water |
| **The Point** | Fenwick House, on the north shore with its back to the water. It faces Harlow across the narrows, 73 m from house to house, so either can overlook the other |
| **Over the road** | A house 35 m from Harlow's front: overwatch on the street side |
| **Hill Street, Mill Lane** | A quiet approach from behind, with a wood to cross |
| **North Road, Boathouse Lane** | The far shore: long views, and the longest walk in |

- 119 houses: Harlow, Fenwick House, one possible support house and 116 closed ones. There are about 2.6 km of streets and five ways in.
- Harlow and Fenwick House are about 630 m apart on foot, round the west end of the lake: 3 minutes at a walk. There is no bridge over the narrows, by the owner's choice.
- Lots are spaced along the streets by `fillLots`. Every lot must stay clear of the streets, the water, the edge and its neighbors.
- North is up. Harlow's back faces north here, although its own map calls that side south. The existing sun then shines from the south-west, which is believable.

## Why it can't be one big map

Measured in Node on the owner's PC, with eight guards:

| | Harlow | Fenwick House |
|---|---:|---:|
| Breakable and solid pieces | 8,401 | 9,121 |
| Furniture that collides | 101 | 114 |
| Guard walking grid, cells | 87,920 | 44,384 |
| Building that grid | 42 ms | 17 ms |
| Light bake (in a worker) | 636 ms | 693 ms |
| One simulation step | 0.69 ms | 0.84 ms |

The layout is 700 by 780 m, with 119 houses. Extending today's `map` over all of it would mean:

- about a million pieces, if every house were built like Harlow;
- a walking grid of about 27 million cells at Harlow's 0.2 m spacing, on two levels;
- about 3 minutes of light baking, into a texture about 20,000 pixels tall. Many graphics cards stop at 16,384.

One full house costs what a mission costs now. Two should fit on the owner's PC but need measuring on a weaker one.

### Code that assumes a single building

| Assumption | Where |
|---|---|
| One light field and one contact field, stretched over `map.bounds` | `light-field.js`, `scene-lighting.js`, `contact-shading.js` |
| People, bodies and pushed furniture are clamped to `map.bounds` | `simulation.js`, `npc-body.js`, `shove.js`, `player-cover.js`, `window-traversal.js` |
| Collision boxes are never rotated | `intersectsBox`, `rayBox`, and everything using them |
| The sun's direction is one constant | `lighting.js`, read by the bake, sky and shadows |
| The sun's shadow is fitted around the whole structure | `scene-shadows.js` |
| The first-person camera sees 150 m | `scene.js` |
| Shots reach 80 m, and check every wall piece | `weapons.js:48`, `weapons.js:52` |
| Guards see 7 m by default, 16 m at most | `sightRange` in `rules.js` |
| Ground is a floor slab, a ramp or height 0 | `supportHeight` in `world.js` |

## Architecture

### 1. Three kinds of data

- **Building:** the files in `src/maps/`, almost unchanged. A building gains a *lot template*: which of its ground, trees and fences belong to its own lot, where its street edge is, and the height of that edge.
- **Neighborhood:** a new data file with streets, water, lots, shells, trees and arrival points.
- **Mission:** names a neighborhood and the lots it uses.

```js
// src/neighborhoods/lakeside.js, as it is now (shortened)
{
  version: 1, id: 'lakeside', name: 'Larkwater', bounds, levels: { street: 3.2, water: 0 },
  roads: [{ id: 'shore-road', name: 'Shore Road', width: 7.2, points: [[x, z], ...] }],
  water: [{ id: 'lake', points: [[x, z], ...] }], islands, woods,
  lots: [{ id: 'harlow', position: [x, lift, z], yaw: 0, size: [36, 43],   // yaw 0 faces south
           house: [23.5, 19], building: 'harlow' }],                       // no building: a closed shell
  arrivals: [{ id: 'west', label: 'Shore Road, west end', position: [x, z] }],
}

// in a mission
{ neighborhood: 'lakeside', sites: [{ lot: 'harlow', role: 'target' }] }
```

`sites` is a list from the start, although the first version accepts exactly one. The standalone buildings and their three missions keep working as they do now.

### 2. Coordinates

- **World frame:** metres, x east and z south, fixed for the neighborhood. All neighborhood data is stored in it.
- **Site frame:** the building's own coordinates, where its walls are square.
- **Play frame:** what the simulation and renderer use during a mission. **In the first version this is the target house's site frame.** The neighborhood is moved into it once, at load.

Harlow stands at yaw 0 and Fenwick House is turned exactly half round. A half turn only flips the signs of x and z, so walls still run along x and z. The existing movement, shooting, door, guard and light code keeps receiving square walls, and two houses in one mission stay square to each other.

Only closed shells on the curved streets need turned boxes.

**The cost:** a house that can be entered must stand on the straight stretch, which holds 13 houses, on the Point, or on another stretch built like it. Putting one on a curve would need rotated collision in about 40 files.

### 3. Loading and detail

| Level | Used for | What exists |
|---|---|---|
| Full | Houses named by the mission | Everything the game has today: pieces, furniture, light, guards, damage |
| Near shell | Other houses close to the player | Solid outer box, roof, windows, door, simple trim |
| Far shell | Other houses farther away | The same outline with less detail, drawn in batches |

- **Full houses load before play** and stay in memory until the mission ends, with their damage, doors and guards.
- **Shell detail follows size on screen, not distance alone.** Scopes zoom up to 8x, so a house 200 m away can fill the view.
- **A distant full house can hide its furniture and small trim.** Its simulation doesn't change.
- **Streaming is out of scope.** It would only be needed if every house could be entered without choosing it first.

### 4. Ground and water

One pure function, `groundHeight(x, z)`, should drive drawing, feet and shots, so they can't disagree.

- Streets sit at 3.2 m and the lake at 0 m, the heights Harlow already uses.
- Lakeside land falls toward the shoreline. Inside a full house's lot, its own template takes over.
- Fenwick House's front yard is at 2.66 m, so its lot is lifted 0.54 m to meet the same street.
- The water's edge stops the player. There is no swimming or boat in the first version.

**Main risk:** the seam where a detailed lot meets the general ground. The street and shore are placed to match Harlow's own map: 50.5 m from the middle of the street to the water, with a lot 36 m wide for a 32 m map. Harlow's own street and lake bank give way to the neighborhood's.

### 5. Collision outside

- Shells, fences and tree trunks are turned boxes in a coarse lookup grid, separate from `wallPieces`.
- The player slides along turned walls. Today's sliding works on one axis at a time, so this needs a new, tested routine.
- Shells stop all bullets and explosions. They don't break.
- `map.bounds` splits in two: `site.bounds` for light, guards and furniture, and a play area for the player.

### 6. Guards in the first version

Guards start on the target lot. When the alarm goes up, they split:

- **Securers** stay. They cover the doors, stairs and objective, and don't leave the lot. At least one guard is always a securer.
- **Chasers** follow the player off the lot. Existing traits, such as nerve and discipline, can decide who goes.
- **Breaking contact:** a chaser stops after losing sight of the player for a while, or on reaching a set distance from the lot. First guesses are 20 seconds and 60 m. They hold in cover there, then walk back to guard the house.

Chasing needs a walking grid outdoors. A coarse one around the target lot is enough: 120 by 120 m at 0.65 m spacing is about 34,000 cells, fewer than Harlow has now. It joins the house's grid at the lot edge.

This changes difficulty, so check win rates with `npm run score`. It also overlaps effort 7 in [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md), and the two should be designed together.

### 7. Drawing and light

- The neighborhood is its own group in the scene, merged into chunks of about 100 m so off-screen parts are skipped. Shells are instanced by shape.
- Neighborhood materials use the existing "always outdoors" light path (`forceOutdoor`), so they need no baked light.
- **Sun:** one direction for the whole neighborhood. Today's sun already suits Harlow, so its light shouldn't change. Fenwick House is turned round, so the sun will reach it from the other side; show the owner before and after pictures.
- **Shadows:** keep the sharp shadow map fitted to the target house. Stretching it over the neighborhood would blur every shadow. Shells get simple ground shadows.
- **View distance:** seeing across the lake needs roughly 800 m, against 150 m now. The near limit is 4 cm, for the gun, so distant surfaces may flicker. The first tests favor three.js's reversed depth buffer. It needs a browser feature that some machines may lack, so those need a fallback, such as plainer distant houses.

## First test results (2026-12-29)

A throwaway page drew Larkwater around the real Harlow, with the game's own renderer. The game itself was not changed. Everything ran at 1080p on the owner's PC (RTX 4070 SUPER), **so none of it says how a weak laptop would do.**

| Test | Result |
|---|---|
| **118 closed houses, 1,464 simple trees, ground and lake** | Too cheap to measure on this PC: switching the whole neighborhood on and off changed a frame by less than the noise (about 0.6 ms) on Performance, Medium and High. It adds 19 to 29 draw calls and 50,000 to 72,000 triangles in one pass; High draws the scene twice, so double that |
| **Loading** | About 1.2 s to build, unoptimized |
| **Seeing across the lake** | Possible, with two changes. The sky is a dome 70 m away and hides everything beyond it, so it must grow. Distant windows look torn, worst through an 8x scope. Three.js's reversed depth buffer cut the wrong pixels from 0.20% to 0.03% in that view, and works with the Low, Medium and High effects |
| **Walking along angled walls** | Solved in the test. In 809,100 random steps nobody entered a wall, and sliding kept its full expected speed at every angle. Today's square boxes would instead block empty air up to 9.9 m from a turned house |
| **Walking the streets** | 7.7 km of streets and sidewalks walked without sticking |
| **Harlow's lot meeting the ground** | Fits when the ground near the lot blends into Harlow's own slopes over 8 m. Every step along the edge can then be walked over, except in the last 2 m, where Harlow's map runs past the shoreline into the lake |

Found along the way, to handle in phases 2 and 3:

- Harlow's street is 8 cm lower than its verge, so the neighborhood's streets must dip too, or a thin gap shows.
- Harlow's lawn and road textures are darker and more detailed than plain ones. The neighborhood should use the same materials near the lot.
- Harlow's iron fence is only drawn. Once people can leave the lot, it needs collision.
- The rows of simple trees around Harlow's map must go, or they stand in the neighbors' yards.

Not tested: guards, shooting and sound outdoors, dusk, night and weather, sun shadows from the closed houses, and any other computer.

## Changing the layout

- **Edit the data file,** then run `npm run neighborhood-map` and `npm test`. A test fails if a lot overlaps something, a street gets wet, or a support house is out of range.
- **The owner can mark up the picture** and a session makes the change. No editor page is needed, since nothing is being traced. Build one only if moving houses by hand becomes a regular job.
- **Privacy:** don't adjust the layout toward a real place, and don't use real street, place or family names.

## Phases

Each phase ends with something the owner can look at. Phases 1 to 4 make the first playable version.

### Phase 0: agree and test the risks

- Settle the open questions below.
- The owner agrees the layout and names.
- Throwaway tests: done on the owner's PC; see the first test results.
- **Laptop test:** run today's Harlow on a real office laptop with integrated graphics. No such machine has been tried. If it misses the target alone, the neighborhood can't meet it either, and the minimum has to rise or the building has to get cheaper first.
- **Done when** each test has a picture or a number, and this plan is updated.

### Phase 1: finish the data

- The layout, its checks and its picture are done as a proposal. Still needed: `src/frames.js` for the shift and half turn, house shapes for the shells, and trees, fences and docks.
- **Done when** the owner has approved the picture and the checks pass.

### Phase 2: walk around it

- Ground, water, streets, shells, trees, outdoor collision, and a choice of arrival points. No guards.
- **Done when** the player can walk every street without falling through, sticking or leaving the area, within the frame budget.
- **Built 2026-12-29, waiting for the owner to walk it.** Data and rules in `src/neighborhoods/outside.js`, drawing in `src/neighborhood-mesh.js`, the place in `src/maps/larkwater.js`. Harlow House stands open on its lot, with nobody in it; the other houses are closed. Six starting points, day, dusk, night and weather all work, and shots mark walls, ground and trees.
- **Measured:** the neighborhood adds at most about 35 draw calls and 130,000 triangles a pass (budget 60 and 250,000), about 0.003 ms a step out in the streets, and 0.7 s of loading. `test/outside.test.js` checks the drawing budget. Frame time was not measured again for this version, and no weaker computer has been tried.
- **Still plain or missing:** house shapes, garden trees and docks; closed houses cast only a soft shade at their feet, no sun shadow. `src/frames.js` was not needed for one house: the neighborhood is moved to Harlow's own coordinates instead. Phase 5 needs it.

### Phase 3: Harlow on its lot

- The mission's site loads in full; lot seam, light, shadows and guards all work, including chasing and breaking contact.
- **Done when** a Harlow mission can be won from the street, and standalone Harlow still produces identical `npm run views` pictures.
- **Built 2026-12-29, waiting for the owner to play it.** Every goal works at Larkwater, from any of the six starting points, and you leave where you arrived. "Look around" is still there, without guards.
- **What guards do** when they see someone off the lot (`src/guard-duty.js`): half of those on their feet go, at least one. The rest each hold a place in the house, facing the trouble. Out of doors they see three times as far, and keep going the way someone ran. They turn back 55 m from the lot, or after 40 s without anyone in sight, walk home, watch for 30 s, and take up their rounds. All these numbers are a first guess.
- **Ways through the streets** come from a grid of 1 m squares over the whole neighborhood, looked at only where a search goes (`src/neighborhoods/roaming.js`). A search between a room and the street takes up to about 30 ms, the first one longer, so it is repeated every 8 s at most and never twice in one step.
- **Not there yet:** a teammate cannot come along. Guards do not climb fences or use the closed houses.

### Phase 4: planning and finish

- A neighborhood picture on the plan screen, with target and arrival points. Tactical map, compass, sound and extraction at the larger scale.
- Low, Medium and High checked on the owner's PC and on one weaker machine.
- **Done when** the owner has played it through from the location screen to the debrief.

### Phase 5: two houses

- Mission state splits into shared parts (player, time, inventory, events) and one set per site (pieces, doors, furniture, light, guards).
- Each person belongs to a site or to the outdoors, and moves between them at lot edges.
- A shot is tested against each house, and the results are sorted by distance. Its remaining power must carry from one house to the next. Sight and sound use the same route.
- **Done when** Harlow and Fenwick House in one mission pass the same movement, shooting and damage tests as one house alone.

### Phase 6: choose a support house

- Planning lets the player pick from lots marked as suitable, with the line of sight to the target shown.
- **Two houses are within today's 80 m shot range of Harlow:** Fenwick House, 73 m across the narrows and already built inside, and the one 35 m over the road, which needs at least one real room.
- Also needs guards who react to distant fire they can't see, and teammates who can hold a window and suppress.
- The project rule still applies: a whole team starts only on the owner's word. This phase needs its own proposal.

## Budgets to agree

These are proposals, not measurements. The recorded exterior benchmark draws about 691 calls and 760,000 triangles on Medium.

| Neighborhood layer, added to one full house | Limit |
|---|---:|
| Draw calls | 60 |
| Triangles | 250,000 |
| Simulation per step, outdoors | 0.2 ms |
| Extra loading time | 2 s |

**Slowest computer:** aim for 30 frames a second at 1080p on the Performance setting, on a five-year-old office laptop with integrated graphics. That matches the target already in [LOW_SPEC_PERFORMANCE_PLAN.md](LOW_SPEC_PERFORMANCE_PLAN.md), which has never been tested on such a machine. On Performance, the neighborhood should also shorten the view with haze, thin out trees and use far shells sooner. If phase 0 shows the target is out of reach, propose a higher minimum with the measurements.

## Travel time

At today's 3.5 m/s walk, crossing 780 m takes about 3.7 minutes, and about 2.2 at a run. The first version should offer several arrival points and start most missions within a minute's walk of the target. Vehicles and boats are separate projects.

## Questions for the architects

1. **Frames.** Is it acceptable that houses you can enter must stand square to each other, or will we want one on a curve soon?
2. **State.** Nearly every function takes `(state, map)`. In phase 5, should each site get its own full `state` with shared parts passed separately, or should the signatures change?
3. **Ground.** One height function that blends into the lot worked in the first tests. Will it still work for Fenwick House, whose back yard is lower and lifted?
4. **Far view.** Reversed depth works in the first tests. Any reason not to use it, and what should the fallback be?
5. **Scene.** Should `scene.js` (1,014 lines) be split into building and neighborhood layers before phase 2? I think yes, as a small first change with identical pictures.
6. **What is missing,** and which phase would you cut or reorder?

## Questions for the owner

1. Is the layout right: the lake shape, the narrows, and where Harlow and Fenwick House stand?
2. Do you like the names? Larkwater and the street names are invented, but nobody has checked whether a real place shares one.
3. Is there an office laptop to test on?
