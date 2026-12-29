# Harlow House reference

How the Harlow map is authored and the layout decisions behind it. Current status and next steps live in [HANDOFF.md](HANDOFF.md) and [POLISH_PLAN.md](POLISH_PLAN.md). The source plans, pictures and the notes made from them are local only (`references/`, git-ignored); see the privacy rules in the handoff.

## How the map is built

File: `src/maps/harlow.js`. Everything is authored in **main-floorplan pixels** and converted by `point(x, z)` at 0.02 m per pixel, origin at pixel (600, 500). Plan-up is the lake side, which faces **south**. Plan +x is west. The owner talks in real compass directions: "Bedroom 3's west wall" is plan x 1188.

- `h(z, x1, x2, openings, elevation, exterior)` and `v(x, z1, z2, …)` draw axis-aligned walls. Openings are `door(at, width)`, `win(at, width)` or `gap(at, width)`. `door(at, width, { garage: true })` marks an overhead garage door, drawn without a lever (the two garage doors use it). Doors are 2.03 m tall (garage doors 2.13 m) under a breakable wall header; `doorHeight(door)` in `src/world.js` reads `door.height`, and other maps keep 2.8 m ceiling-high doors.
- `rail(axis, fixed, lo, hi)` draws a 1 m guard rail (blocks movement, not sight).
- Main floor is elevation 3.2; Foundation is 0.
- The foundation drawing is about 4% smaller than the main one. Use `fx(x)` and `fz(z)` to convert **foundation-plan pixels** into map pixels.
- `room(name, x1, z1, x2, z2, elevation)` adds a map label only.
- `furnish(kind, variant, x, z, facing, size, options, elevation)` places a kit piece in plan pixels (elevation defaults to Main). `prop(kind, x, z, width, depth, elevation)` places a legacy prop (the two yard planters use it); `bed(...)` is unused.
- **Outside (step 4.3).** All of these are built near the top of the file and drawn by `src/site.js` and `src/roof.js`:
  - `slope(x1, z1, x2, z2, grade)` adds a walkable ramp to `slopes`;
  - `retaining(...)` adds a drawn-only retaining wall;
  - `STRIP` is the level strip's width beside the side walls;
  - the deck posts, rails, screens and stairs follow the deck slab;
  - `trees` holds the solid trunks;
  - `roof.wings` holds the roof outlines.
- `posts` near the bottom lists where guards stand. `navCell: 0.2` gives guards a fine walking grid; interior doors are only 0.8 m wide.
- Walls must be axis-aligned. Angled features (dining bay, corner fireplace, the angled mechanical-room door) are squared off.

A useful trick from this session: crop and upscale regions of the plan images into the scratchpad to read door swings and labels, then express coordinates in plan pixels.

## Props and collision

- A prop is `{ kind, position, size: [width, depth], elevation, height? }`. Kit pieces add `variant`, `facing` and `options`; other maps still use the legacy kinds `table`, `crate`, `planter` and `bed`.
- **Collision is one box per prop.** Its height is `propHeight(prop)` in `src/world.js`: `prop.height`, else the kit variant's height, else 1.1 m. That one function feeds movement, shots, cover, guard pathfinding, window climbing and ragdolls, so a new kind only needs a sensible `height`.
- **Drawing:** kit pieces go through `furnitureBoxes` (`src/furniture.js`) and `furnitureMeshes` (`src/furniture-mesh.js`); legacy kinds are drawn in the `map.props` loop in `src/scene.js`.
- Other maps use `table`, `crate` and `planter`; do not change how those look or collide.

Things to respect when placing furniture:

- Guard posts and the eight legacy `patrols` points must stay clear of props. `test/guard-variation.test.js` and `test/harlow.test.js` check this.
- Test walking routes in `test/harlow.test.js` pass through specific points; a prop on a route fails the test. Move the route in the test if the furniture is right.
- Doors need a clear landing on both sides, and the 13 climbable windows need clear ground inside (`test/ceilings-windows.test.js` requires exactly 13).

## The furniture kit

1. **New module `src/furniture.js`.** Each component is a function that returns a list of coloured boxes plus a collision height, with size variants and a facing so a piece can sit against a wall.
2. **Map entries stay plain:** what, where, how big, which way. A model can replace the drawing later without touching the map. Existing `table`, `crate` and `planter` props on other maps must look and collide exactly as before.
3. **Collision stays one box per piece.** An L- or U-shaped sectional is two or three pieces. Rugs, wall TVs, mirrors, ceiling fans and the yoga mat are drawn only and must not block movement, shots or guard paths.
4. **Preview page `scripts/furniture-preview.html`**, in the style of the other `scripts/*.html` pages, showing every component side by side. Show it to the owner before filling the house.
5. **Place room by room, in this order:** bedroom wing, family room and wet bar, baths and laundry, utility and gym, then kitchen, dining and great room.

**Owner's answers on placement order (2026-11-11):**
- "Bedroom wing" means the **upstairs**: master suite (bedroom, bath, closet), bedrooms 2 and 3, and their shared bath. Bedrooms 4 and 5 go with the lower level.
- Powder room and lower-level bath go with "baths and laundry"; entry bench, entry rug and the main-hall linen cabinet go with the kitchen/great-room step; deck furniture comes last.
- The under-stair cubby stays closed.
- Furniture blocking sight and shots by its one collision box (a sofa is crouch cover; tall pieces block fully) is fine for now; the owner may tune it later.

### Using the kit

- A kit map entry is `{ kind, variant, position, size, facing, elevation, options }`. `size` is the **world-axis footprint**, like every prop, so collision code is unchanged. `facing` is where the front points on the floorplan: `down` (default, +z), `up` (-z, lake side), `left`, `right`; the back goes against the wall.
- Author entries with `piece(kind, variant, position, { size: [width, depth], facing, elevation, options })`, which takes the piece's own width x depth (default: the variant's size) and turns it into the world footprint. `sectional('L' | 'U', position, { size, facing, variant })` returns 2 or 3 ordinary sofa pieces.
- Collision height comes from the variant through `propHeight` in `src/world.js` (an explicit `prop.height` still wins). `table`, `crate` and `planter` are not kit kinds and are unchanged. The legacy `bed` entries are now drawn by the kit's queen bed but keep their 0.6 m collision.
- Drawn-only kinds (`rug`, `yogaMat`, `wallTV`, `mirror`, `ceilingFan`) go in a new `map.decor` list, never `map.props`; a test fails if one lands in props. The scene draws `map.decor` per floor and hides ceiling fans in the overhead view. Harlow's `furnish()` helper routes drawn-only kinds to `decor` automatically.
- Kit drawing choices to know about: the tub/shower alcove collides as the tub only (0.55 m); the walk-in shower is a 2 m box, so its glass blocks sight; upper cabinets, mirrors and lamps are drawn above the collision box and do not block.
- Preview: `npm run dev`, then open `/scripts/furniture-preview.html`. It has a facing switch, a focus list for each piece, collision frames, and a yellow line marking the wall behind each piece.

## Layout decisions

- **Gym:** empty except a wall TV and a yoga mat.
- **Garage:** walls and stairs only, no contents.
- **Lower storage:** walled off.
- **Bedroom 4's hall door** is in the right place. Leave it.
- **Bedroom 5** is an office with a daybed.

## Placement history and trade-offs

- Rooms done, in order: upstairs bedroom wing; family room and wet bar; baths and laundry; Bedrooms 4 and 5; gym and utility room; kitchen, dining and great room; entry and deck.
- Map changes made along the way (beyond furniture):
  - The wet bar's full-height north wall became the kit's brick half wall with the bar top.
  - New walls split the old open lower "UTILITY / STORAGE" area into a **gym** (double doors) and a **utility room** (mechanical door). The owner confirmed this layout. The **archive objective moved into the utility room** (plan 1150, 590); the retrieval test route goes through the mechanical door.
  - Kit additions: corner and stone wall fireplaces, mirrored L sectionals, dresser `options.tv`, shower `options.side`.
  - All old placeholder props (tables, crates, beds) are gone.
  - Guard data moved off furniture: patrols (480,470)–(600,470), (985,180)–(1090,180), (1045,620)–(1140,620), (1030,575)–(1140,550); posts 'great room' (470,460), 'kitchen' (312,450), 'family room' (440,300), 'rear deck' (478,145), 'archive' (1150,590).
- Trade-offs made while placing, for the owner to overrule:
  - The primary-bath window sits over the tub deck, so it is now **not climbable** (like the stairwell window). On 2026-11-12 the great-room east window followed (the sectional backs onto it), leaving **13** climbable windows; `test/ceilings-windows.test.js` checks the count.
  - Left out for space or door/window clearance: a second primary-bedroom dresser, Bedroom 2's nightstand and dresser, and Bedroom 3's nightstand. Bedroom 2's desk is 1.0 m and sits just south of the closet door's landing; Bedroom 3's bunk is 2.0 m and its desk 0.75 m and a little north of the corner, so the corner window stays climbable.
  - The Bedroom 3 patrol starts at plan x 1045 instead of 1030, clear of the cube bookcase. Walking routes in `test/harlow.test.js` moved slightly off the new furniture (primary bedroom x 775, bath x 295, Bedroom 3 x 1045, its closet z 420).
- The preview page's **Show** menu now has "Harlow · Main" and "Harlow · Foundation": the real walls cut at 1.6 m with every placed piece (red windows are not climbable). In the console, `preview.view(x, z, height)` frames a map point in metres.

## Known gaps

- **Great-room window wall (built 2026-11-12).** Three windows (plan x 498, 586, 674, 1.5 m wide) replace the two small ones. Only the west one is climbable: the sectional and the end table stand against the other two, so there is no floor to land on inside (the owner asked for all three to be climbable; that needs the furniture moved).
- **Garage (built 2026-11-12).** The floor is a solid slab 0.72 m (four steps) below Main. Its walls start at that floor and rise to the usual 6.0 m top. Two four-step flights, each with a flat landing against its door, lead up to the mudroom door and to the side door (both stay at Main level). Two paved ramps run from the front grade down to the two overhead doors (4 m each, `paving` slopes). The old lower walls under the garage are gone. Mudroom and side door positions are unchanged; the overhead doors and side door were already right.
- The under-stair storage cubby is closed (owner's decision); the corner fireplace and bathroom fixtures are placed but squared off.
- **Front yard and street (2026-12-27).** The yard ends at plan z 1450 (19 m, `FRONT`), open to a sidewalk, verge and a 7.2 m kerbed street. Those are solid `floors`, walkable up to `bounds.maxZ` just past the far kerb (29.5 m); along the street people stop at x ±16 like everywhere else. Steps stay under 0.1 m because `supportHeight` lets people step up only 0.12 m. `outskirts` carries the street and the neighbours' lawns on past the map's edge: drawn only (src/site.js), out of reach, hidden in overhead views, and kept out of `floors` because the sun's shadow map is fitted to the wall pieces and would lose sharpness. The street's width and distance are a guess, not taken from the plans.
- **Site (step 4.3).** Both side yards slope from the front grade to the lake grade (`slopes`). A level strip along each side wall is held by brick-capped retaining walls (`retainingWalls`). The deck has posts, rails, screens and a U-shaped stair to the patio. Three trees have solid trunks. These outdoor routes between floors were approved by the owner on 2026-11-12. The back lawn runs to the shore at world z -25 (`bounds` and `scenery`), 12 m past the deck stairs; the owner asked for much more grass on 2026-12-26 and approved this depth.
- The pitched roof (`roof` in the map) is drawn only and is approximate. Ceilings inside are still flat.
- Plan up is south. `planUpHeading: 180` makes the HUD compass agree. The sun still comes from plan down, which is north.
- Not placed: the main-hall flush linen cabinet (location not confirmed) and the family-room ladder shelf (location not confirmed).
