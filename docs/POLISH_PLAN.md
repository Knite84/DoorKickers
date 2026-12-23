# Polish plan: closing the gap to the reference game

Drafted 2026-11-12. This is the working plan for bringing Door Kickers up to the visual quality, menu depth and physical feel of the reference game ("Golden Hour", a Three.js hotel shooter the owner admires) while keeping Door Kickers a single-player game about planning and assaulting a compound.

Read [HANDOFF.md](HANDOFF.md) first for the state of the repo and the working agreement, then this file. Before changing any shader, material or rendered geometry, read **Rendering conventions** below.

## Decisions this plan rests on

- **The hold on lighting and trim is lifted** (owner, 2026-11-12). Lighting is Phase 2 and trim is Phase 4.
- **No asset pipeline is needed.** The reference game ships no model, texture, font or sound files. Everything is generated in code when the page loads. Door Kickers stays a browser-only game with procedural content; `three` remains the only runtime dependency (its bundled `examples/jsm` add-ons count as part of it).
- **Play style stays different.** The reference is a bot deathmatch. Nothing here adds respawns, score races or killstreaks.
- **The simulation is not rewritten.** Destruction, penetration, ragdolls and guard AI are already ahead of the reference. Presentation is layered on top; pure simulation modules keep running in Node tests without a renderer.

## How to work against this plan

- Take **one numbered step per session**, in order unless a step says it is independent. Each step has a "Done when" line.
- **Step states.**
  - ☐ means not started.
  - ◐ means built but awaiting the owner's check.
  - ☑ means done: the owner has approved it.
  - When you finish building a step, mark it ◐ and list its open checks in the table. Never mark ☑ yourself.
  - A ◐ step does not block the next step. Checks that need the owner's machine, such as frame timing, are collected in the handoff.
- Steps marked **Propose first** are open-ended. Show the owner a short proposal, with a preview page or screenshot where possible, and wait for a go-ahead before building.
- Keep `npm test` green (264 passing on 2026-11-12). Add tests for anything that is pure data or geometry. Change layout tests only on purpose, and say why in the step's notes.
- **Verify every visual step in the browser** on the Martelli map. Follow **Verification** below.
- When a step lands, record it in two places:
  - **This plan:** update its row in the status table and add a short **Built** note under the step: what changed, what was seen, what is open, and before and after screenshot links.
  - **The handoff:** add one line under "Where things stand", replacing any outdated line.
- **Performance budget:** 60 frames per second at 1080p on the owner's machine at the default quality preset. Report draw calls and triangles from the preview pages. Frame time can only come from the owner's foreground measurement.
- **Model choice.** The status table suggests a model tier for each step. This is a judgement from how the work has gone so far, not a measurement.
  - **Sonnet** suits steps with a written brief, a data or geometry core, and clear tests.
  - **Opus** suits steps that change shaders or the render pipeline, touch the simulation or guard AI, or start with a proposal.
  - **Opus brief, then Sonnet** means Opus writes the detailed brief and reviews the result, and Sonnet implements it.

## Rendering conventions

These are traps that have already cost time. Follow them on every rendering change.

1. **Patch order.** `lighting.decorate(material)` in `src/scene-lighting.js` *replaces* `onBeforeCompile`; it does not chain.
   - Always decorate first.
   - Any further patch must wrap the previous `onBeforeCompile` and append to `customProgramCacheKey`. Copy `patch()` in `src/surface-materials.js` or `roundEdges()` in `src/furniture-mesh.js`.
   - Two materials with different shader code but the same cache key share one compiled program and render wrongly.
   - Exterior geometry that sits over the house footprint (the roof) must pass `{ outdoor: true }` as the third argument, or the baked field lights it as indoor and it renders dark.
2. **Vertex colours.** Furniture materials (`createFurnitureMaterials`) set `vertexColors: true`. Any geometry drawn with them needs a `color` attribute. Without one, WebGL reads black: every panelled door rendered black from step 3.3 until 2026-11-12 for this reason.
3. **Breakable structure is instanced.**
   - Wall, floor and ceiling pieces are drawn as one `InstancedMesh` per material (`wallBatches` in `src/scene.js`).
   - `draw()` hides a piece by scaling it to zero when `hp <= 0`, and in the overhead and tactical views when it is a ceiling or on another floor.
   - Anything attached to a piece, such as trim or bullet holes, must reuse that exact visibility rule. Store per-instance data in `instanceColor` or an `InstancedBufferAttribute`.
4. **World-space fields assume 3.2 m storeys.** The light field, contact shading and guard-sight darkness pick a floor with `floor((y + 0.03) / 3.2)`. Generalise this before adding a map with other storey heights.
5. **Special views.** Check each one after any rendering change.
   - The tactical map sets `lightTactical` and skips the lighting block.
   - Night vision and thermal are computed inside the `decorate` patch.
   - Post-processing (bloom, SMAA, GTAO) runs only in normal first person with no goggles (`filmic` in `draw()`).
6. **Vertex patches skip some passes.** Shadow maps and the GTAO normal pass use the unpatched geometry, so a shape changed in a vertex shader casts its original shape.
7. **Keep logic out of the renderer.**
   - Pure data and geometry go in Three-free modules tested in Node, such as `lighting.js`, `contact-shading.js`, `furniture.js`, `clearance.js` and `surface-plan.js`.
   - Three.js glue goes in `scene*.js` and `*-mesh.js`.
8. **Visuals never change collision.**
   - `map.props` and `propHeight` feed movement, shots, cover, guard paths and window climbing.
   - Drawn-only things go in `map.decor` or in scene-only meshes.
9. **Dispose what you create.** `createScene().dispose()` disposes everything reachable from the scene. Textures created outside it, such as data textures held in uniforms, need their own `dispose`, as `lighting.dispose()` does.

## Verification

- **Where to look:**
  - Use `scripts/interior-preview.html` for interiors. It runs the real renderer from fixed viewpoints, with quality, time of day and contact-shading controls.
  - Use `scripts/furniture-preview.html` for single pieces and the cut-away house.
  - In the game, deploy on Martelli and check the overhead view (**V**) and the tactical map (**M**).
- **Every visual step:**
  - Check first person, overhead, tactical, night vision and thermal, at Low and High.
  - Read the console for errors after each reload.
  - Look specifically for black, missing or flickering surfaces. A whole object turning black means a missing attribute or a broken shader, not lighting.
- **Before and after:** compare with an on/off switch on a preview page or a URL flag. Don't compare with `git stash` or a checkout: the owner may have committed, and the comparison then silently shows the same code twice.
- **Frame time:** the automation browser runs at about one frame per second. Report frame time as unmeasured unless the owner measured it in a foreground tab.

## Status

☐ not started · ◐ built, awaiting the owner's check · ☑ done (owner approved). Built steps don't block the next one. The model column is only filled for unfinished work.

| Step | Summary | State | Open checks | Suggested model |
|---|---|---|---|---|
| 0.1 | Fix the two reported pinch points | ☑ |  |  |
| 0.2 | Walkability audit and test | ◐ | Fridge squeeze and great-room couch fixed (owner, 2026-11-12); remaining audit rows deferred by the owner | Sonnet |
| 1.1 | Frame-time readout and quality presets | ☑ | Foreground 1080p frame timing |  |
| 1.2 | Tone mapping, exposure and colour | ◐ | Interior window highlights and shadow detail |  |
| 1.3 | Sky and reflections | ◐ | Interior reflections on glass, tile and metal; timing |  |
| 1.4 | Post-processing stack | ◐ | Per-effect timing; High at 60 fps at 1080p |  |
| 1.5 | Shadow quality | ◐ | Interior shimmer while walking; distance-dependent softness not built |  |
| 2.1 | Lighting design proposal | ☑ |  |  |
| 2.2 | Light fittings and lamps | ◐ | Fixture styles and porch positions against the photos |  |
| 2.3 | Baked indoor light volume | ◐ | Interior lights-off comparison; timing |  |
| 2.4 | Sun patches, time of day, weather | ◐ | Owner look at dusk and night interiors |  |
| 3.1 | Full material sets for existing surfaces | ☑ |  |  |
| 3.2 | Furniture materials | ◐ | Frame time within budget |  |
| 3.3 | Doors, ceilings, glass, exterior | ◐ | Interior walkthrough (door colour fixed 2026-11-12) |  |
| 3.4 | Baked contact shading and softened edges | ◐ | Owner review of shading strength; timing |  |
| 4.1 | Baseboards, casings and door frames | ◐ | Owner look at trim contrast and the casing-versus-window-frame decision; passage returns built; free wall ends and corner notches now get returns too (2026-11-12), and a test finds no raw timber end anywhere; timing |  |
| 4.2 | Stairs, railings and fireplaces | ◐ | Owner look at railing, carpet colour, fireplace and arch shapes against photos; special views and timing not checked |  |
| 4.3 | Roof, deck and site | ◐ | Owner look at the roof against the aerial, the level strips (keep or drop), the solid deck stairs, and the sun direction; Low/High, night vision, thermal and frame time not checked; fence, shrubs and driveway edge not built | Sonnet |
| 4.4 | Known map gaps | ◐ | Built 2026-11-12 from the owner's answers: three great-room windows (two blocked by furniture), lowered garage with steps and ramps. Cubby stays closed. See the Built note |  Sonnet, with owner answers |
| 5.1 | Skinned guard bodies | ◐ | Built and in the game 2026-11-12; owner to look in play and tune outfits. Hit zones slimmed to real size (a gameplay change). Not seen: night vision on the new bodies, eight guards' frame time | Sonnet for tuning |
| 5.2 | First-person weapon and hands | ◐ | All 34 firearms and the hands rebuilt 2026-12-22 (`IMPROVEMENT_PLAN.md`, effort 9): owner to look. Wall clipping fixed in 5.3 by drawing first-person items in front; hands for thrown items not done | Sonnet |
| 5.3 | Weapon handling feel | ◐ | Built 2026-11-12; owner to feel the climb, recovery, draw times, ADS and flash in play and tune the `handling` table. Not felt in play: any of the timing (automation browser runs at about one frame a second); frame time | Opus, then Sonnet for tuning |
| 5.4 | Weapon model refinement | ◐ | All models rebuilt 2026-12-22 (`IMPROVEMENT_PLAN.md`, effort 9), compare in `scripts/weapon-preview.html`. Tools and throwables rebuilt the same day, compare in `scripts/tool-preview.html`. Pistols built 2026-11-13: five real models to choose from (see the Built note). Owner to look at them in `scripts/pistol-preview.html` and in play, and feel the handling differences. Not checked: aiming down each pistol's sights in play. Rifle, shotgun, sniper and minigun still wait on the owner's picks | Opus |
| 6.1 | Impact effects and decals | ◐ | Built 2026-11-12; owner to judge in play: amount of dust and debris, hole size, blood marks, explosion and fire look. Not seen in play: a live firefight, a real grenade or Molotov, the overhead and tactical views with marks, frame time | Sonnet for tuning |
| 6.2 | Loose physics: casings, debris, doors, chairs | ◐ | Built 2026-11-12: loose bits with contacts. Since 2026-12-22 doors have a leaf that moves and furniture can be pushed or tipped (`IMPROVEMENT_PLAN.md`, effort 11). Owner to check in play: door hinge sides against the real house, how far casings fly and how long they lie, tipping chairs. Not seen in play: doors opened by guards, frame time | Sonnet for tuning |
| 6.3 | Movement feel | ◐ | Built 2026-11-12; owner to feel it in play. Mantling stays out, as a separate proposal | Sonnet (mantling: Opus) |
| 6.4 | Sound | ◐ | Stages A, B and C built 2026-11-12; owner to listen and tune. Not heard by Claude: any of it. Not tried in play: a real firefight, guards behind walls reacting to suppressed shots | Sonnet for tuning |
| 6.5 | Destructible furniture | ◐ | Built 2026-11-12, awaiting owner check and tuning. See the **Built** note in the step. Not seen in play: the real firefight feel, frame time | Sonnet |
| 7.1 | Interface foundation | ◐ | Not proposed first, by the owner's instruction to build 7.2 to 7.4. Tokens and a window-relative scale (`src/ui.css`) | Opus to propose |
| 7.2 | In-mission HUD | ◐ | Rebuilt 2026-12-22 (improvement plan, effort 6, step 1), awaiting owner check. Window-climb prompt not seen in play | Sonnet |
| 7.3 | Settings screen | ◐ | Mouse sensitivity, invert and master volume not tried in play; rebound keys not played with (slots 6 to 8 and wheel switching added 2026-11-12, tried in play) | Sonnet |
| 7.4 | Loading, briefing, planning and debrief screens | ◐ | All rebuilt 2026-12-22 (improvement plan, effort 6), awaiting owner check. Debrief not seen at the end of a real mission | Sonnet |
| 8 | Compound-assault game loop (design questions) | ☐ | Owner decisions | Opus, with the owner |

## What the reference game does

Findings from reading its published code on 2026-11-12 (minified, so details are inferred from names and strings; the game was not played). The "Door Kickers today" column describes the game before Phase 1. The status table above is current.

| Area | Reference | Door Kickers today |
|---|---|---|
| Engine | Three.js, WebGL | Three.js 0.187, WebGL2 |
| Assets | None; all generated at load in named stages (build geometry, build furniture, paint materials, capture light, assemble weapons) | None; all generated |
| Materials | Painted in code as full sets: colour, surface bumps, roughness, with reflections | Painted colour textures on walls and floors only; furniture, doors, ceilings flat |
| Lighting | Indoor light volume baked at load from sun patches and fittings; contact shading baked into geometry; spot, point and area lights | One sun, one sky light, a room light field in `src/lighting.js` |
| Post-processing | Ambient occlusion, bloom, film tone mapping, motion blur, depth of field | None |
| Quality control | Low/Medium/High/Ultra preset | None |
| Characters | Skinned, boned meshes built in code; first-person arms | Capsule segments drawn from simulation joints |
| Weapons | Modelled in code with attachments, camo finishes, recoil, aim-down-sights, inspect | No first-person weapon model |
| Effects | Per-material impact particles, decals, debris, casings, ricochets | Tracers, simple flashes and spheres |
| Sound | Fully synthesized, with reverb, positional sound, occlusion, music | Synthesized gunfire only |
| Interface | Custom HUD scaled to the window, minimap, settings for graphics, audio, controls, interface | Native dialogs and a side panel |
| Opponents | Bots; no networking | Guards with perception, radio, wounds, tactics |

Its game code is several times the size of ours. Expect this plan to take many sessions; each step is sized to land something visible on its own.

---

## Phase 0: Walkability

Fix this first. Better lighting will not matter if the house cannot be walked.

Background: the player collides with furniture using a 0.28 m radius allowance (`movePlayer` in `src/simulation.js`), so any gap of 0.56 m or less is impassable. Guards path on a 0.2 m grid (`navCell` in `src/maps/martelli.js`).

### 0.1 Fix the two reported pinch points

**Family room sectional (lower level).** The sectional's back run occupies plan x 465–515, z 250–420 (`sectional('L', point(540,335), …)` at `src/maps/martelli.js:249`). The brick pier at the north end of the wet-bar arch is at plan x 433 (z 373–393) with its face at about x 437. The gap is about 0.56 m, exactly the blocked width. The bar counter ends at x 429 beside it.
- Recommended fix: move the sectional about 0.4 m east (centre x 540 → 560). That gives roughly 0.96 m at the pier and still leaves about 1.2 m between the return and the media console.
- The owner described the blocking piece as the part extending toward the stairs. Confirm in the browser which gap they mean before moving anything; if it is a different gap, measure it the same way.

**Dining set (main floor).** The six chairs sit entirely outside the table edge (`src/maps/martelli.js:300-302`), so the set occupies 3.0 m × 2.0 m. The east chair ends at plan x 445, 0.14 m from the kitchen/great-room line at x 452.
- Fix: tuck each chair about 0.3 m under the table edge. The set becomes about 2.4 m × 1.4 m. Overlapping collision boxes between a chair and the table are fine.
- Chairs stay fixed for now. Pushable chairs are an optional part of step 6.2.

Done when: the owner can walk both routes in the browser, `npm test` passes (move test routes or guard posts only if the furniture is right), and the furniture preview page still looks correct.

### 0.2 Walkability audit and test

- Add a pure function (suggested: `src/clearance.js`) that, for a map, lists every gap between a prop and a wall or another prop that is wider than "flush" (about 0.1 m) and narrower than a minimum walkway.
- Minimum walkway: **0.9 m** on main routes (door to door through a room), **0.7 m** elsewhere. Flush-to-wall furniture is exempt.
- Add a reachability test: every room centre on Martelli is reachable from every entry by an agent 0.35 m in radius, reusing the walking grid in `src/navigation.js`.
- Run the audit on Martelli, list the pinch points for the owner, and fix the ones they agree are wrong. The owner knows the real house; ask rather than guess where a tight spot is true to life.
- Add an overlay to `scripts/furniture-preview.html` that draws pinch points in red.

Done when: the audit reports no unapproved pinch points on Martelli and the reachability test is in the suite.

#### Martelli audit for review

In the furniture preview, select either Martelli floor, then **Show clearance gaps** and **Overhead view**. Bright red marks widths under 0.70 m. Muted red marks 0.70 m to under 0.90 m and needs review only where the gap is part of a main route. The overlay shows all 86 measured spans, including furniture groupings and fixture gaps. The table lists candidates where someone might expect to walk through. [Main without overlay](martelli-clearance-before.jpg) · [Main with overlay](martelli-clearance-after.jpg) · [Foundation with overlay](martelli-clearance-foundation.jpg)

| Floor | Gap | Width | Review |
|---|---|---:|---|
| Main | South end of the kitchen island to the mudroom-side cabinet run and fridge | 0.68 m, then 0.48 m | **Owner, 2026-11-12: players should squeeze past the fridge.** The island and stools moved 0.2 m toward the dining table: now 0.88 m to the cabinets and 0.68 m to the fridge (player-passable, not guard-width). The island is 0.70 m from the dining chairs. A walking test covers the squeeze. |
| Main | Fridge to nearest island stool | 0.75 m | Now 0.95 m after the island move. |
| Main | Great-room armchair to wall | 0.62 m | Confirm whether the aisle behind the chair should be walkable. |
| Main | Great-room end table to media console | 0.58 m | **Owner, 2026-11-12: no window-side route; the couch is against the windows.** The sectional's return now backs onto the lake wall, 2.56 m deep, and the end table closes the run to the console. The east lake window is no longer climbable (13 climbable windows); the west one still is. The great-room centre now falls in the seating, so the reachability test lists it as displaced. The "deck windows" guard post moved to plan (495, 235). |
| Main | Laundry machines to wall | 0.80 m | Adequate for a local aisle. Review if treated as part of the closet through-route. |
| Foundation | Armchair to wall in the stair nook | 0.63 m | Confirm whether the chair should leave a path along the wall. |
| Foundation | Bedroom 5 bed to wall | 0.66 m | Confirm whether the wall-side gap is intentionally tight. |
| Foundation | Bedroom 4 bed to bookcase | 0.62 m | Confirm whether this gap should serve as a walkway. |

The 0.35 m-radius audit reuses the walking grid at 0.10 m spacing. From both entries it reaches walkable space in 15 of 17 Main rooms. The powder room and the entry-side closet have no reachable cell within their bounds. The return staircase also breaks connectivity for this radius, so the test checks Foundation separately from the stair foot. From there it reaches 9 of 10 playable rooms. The lower bath is the exception. Some room centres fall inside furniture or a partition, including the dining table and shared bath. The test records those separately from inaccessible rooms. The existing player test still walks both stair flights and returns through them with the standard 0.28 m collision padding.

---

## Phase 1: Rendering foundation

Small in code, the largest single visual jump, and everything later is judged through it. All of it lives in or beside `src/scene.js`.

### 1.1 Frame-time readout and quality presets

- Add a toggleable readout of frame time, draw calls and triangle count (`renderer.info`).
- Add a **Low / Medium / High** quality setting, saved in its own `localStorage` key, controlling resolution scale, shadow resolution, anti-aliasing and each post-processing effect as it arrives.
- Record baseline numbers on Martelli with eight guards. GPU cost has never been measured (see the sluggishness notes in the handoff).

Done when: the readout works in all camera views and switching preset changes resolution scale live.

**Verification.** Open **Settings → Graphics** (before step 7.3: Sandbox rules → Graphics) to choose a preset or enable the readout. Medium is the default. Resolution and shadow size change live. Crossing between Low and either higher preset changes WebGL anti-aliasing on page reload. The readout averages frame intervals over roughly half a second and reports the latest frame's draw calls, triangles and buffer dimensions.

Chrome on Martelli, with eight guards deployed and the sidebar closed:

| Preset and view | Render buffer | Draw calls | Triangles |
|---|---:|---:|---:|
| Medium, first person at spawn | 1475 × 1040 | 2745 | 272,638 |
| Medium, overhead | 1475 × 1040 | 1564 | 206,274 |
| Low, first person at spawn | 1128 × 795 | 2735 | 272,518 |

Guard movement makes the first-person counters vary slightly. The tactical map also displayed stats and confirmed eight guards. Chrome throttled the automation tab to roughly one frame per second, so the numbers above are render counters only. A foreground 1080p frame-time baseline is still needed to judge the 60 fps budget. [Medium screenshot](martelli-graphics-before.jpg) · [Low screenshot](martelli-graphics-after.jpg)

### 1.2 Tone mapping, exposure and colour

- Turn on film-style tone mapping (ACES or AgX) with an exposure control.
- Current light strengths (sky 2.5, sun 3.2 in `src/scene.js`) were tuned without tone mapping. Retune them, and the painted texture colours if needed, so interiors are not washed out or crushed.
- Check night vision and thermal: `src/scene-lighting.js` patches materials through `onBeforeCompile` and must keep working. Check the tactical and overhead views, which should stay flat and readable.

Done when: before/after screenshots show a clear improvement with no blown-out windows, and night vision, thermal and the tactical map look as intended.

**Built.** Normal first person uses AgX tone mapping and a saved exposure slider, now under Settings → Graphics. Clear daylight uses a softer sun and slightly brighter ambient light. Chrome confirmed the slider and camera and vision transitions. [Before](martelli-tone-before.jpg) · [After](martelli-tone-after.jpg). The screenshots show the exterior spawn. Interior window highlights and shadow detail still need a walkthrough.

### 1.3 Sky and reflections

- Replace the flat background with a generated sky (Three's `Sky` add-on or a small gradient shader) matched to the sun direction and the weather rule.
- Generate an environment map from it (`PMREMGenerator`) and set it as the scene environment so every standard material picks up soft ambient light and reflections.
- Lower the sky light accordingly so the two do not double up.

Done when: glass, tile and metal show believable reflections and outdoor ambient light matches the sky.

**Built.** Normal first person has a procedural sky with weather and night palettes and a reflection map generated when the palette changes. The sky adds one draw per normal first-person frame. Chrome showed the clear and rain palettes and switched through both goggles and the overhead and tactical views. [Flat sky](martelli-tone-after.jpg) · [Procedural sky](martelli-sky.jpg). Interior material reflections and foreground timing remain to be checked.

### 1.4 Post-processing stack

- Add `EffectComposer` with, in order: scene render, ambient occlusion (`GTAOPass`), bloom (`UnrealBloomPass`, subtle, for lamps and muzzle flash), output/tone mapping, anti-aliasing (multisampled target or SMAA).
- Bypass or simplify the stack in the tactical/overhead views and in thermal view.
- Wire each effect into the quality presets. Report frame-time cost per effect.
- Motion blur and depth of field are not planned; they suit a fast shooter more than a tactical game. Revisit only if the owner asks.

Done when: corners and furniture bases show soft contact shadows, bright sources glow slightly, edges are clean, and High holds 60 fps at 1080p.

**Built.** Medium adds bloom and SMAA in normal first person. High also adds half-resolution contact shadows. Low, overhead, tactical, night vision, and thermal use direct rendering. Chrome verified preset switching and those view transitions. [Before](martelli-sky.jpg) · [High](martelli-post.jpg). The exterior comparison shows the render paths. Interior contact shadows, per-effect timing, and the 1080p 60 fps target still need a foreground check.

### 1.5 Shadow quality

- Switch to soft shadows, fit the sun's shadow area to the house, and tune bias to remove acne and detached shadows.
- Shadow resolution follows the quality preset.

Done when: sun shadows through windows are sharp-edged at contact, soft further away, with no shimmering while walking.

**Built.** Each map uses its structure to set a fixed light-space frustum. The quality presets tune filtering and bias to the shadow texel size. The geometry test covers all maps. Chrome showed the Martelli exterior and switched through the camera and vision modes. [Before](martelli-post.jpg) · [After](martelli-shadows.jpg). The filter uses a fixed radius per preset. Distance-dependent penumbra and an interior shimmer check remain open.

---

## Phase 2: Lighting (hold lifted)

### 2.1 Lighting design proposal — Propose first

Read `src/lighting.js`, `src/scene-lighting.js` and `scripts/lighting-preview.html` in full, then propose how real light fittings and a baked light volume fit with what exists. The proposal must answer:

- How the existing room light field, power cuts and night-vision amplification carry over.
- **How baked light stays correct when walls, floors and doors are destroyed or opened.** The reference never has to solve this; we do. Likely answer: rebake only the affected region, spread over a few frames.
- How many real-time lights are affordable (expected: a handful nearest the camera, shadows from the sun plus at most one or two fittings).
- Whether guard sight (`darknessSightFactor`) reads from the same light data so that what looks dark is dark to guards.

Done when: the owner approves a written proposal and a preview page showing one room lit the new way.

#### Proposed implementation

- Replace the per-floor 2D field with a coarse 3D grid of light samples. Keep separate daylight and electric contributions so a power cut can remove electric light immediately. Give each authored fixture a stable ID, color, intensity and circuit. Keep one generated fixture per room as a fallback for maps without authored fixtures. Visible fixture meshes use the same circuit and damage state as the field.
- Sample the grid in the existing material patch. Keep direct sunlight on the sun and its shadow map. Feed the combined visible light into the existing night-vision amplification and keep thermal based on body heat. The tactical map keeps its own lighting.
- Build the field from the live wall, floor, door and window state. During sampling, record which geometry each source-to-probe ray crosses, including its first blocker. When a door changes or a piece breaks, enqueue the affected chunks, including chunks on adjacent floors for a slab change. Re-evaluate against the latest geometry and spread updates over multiple frames. Publish each finished chunk to the CPU and GPU together. A power cut changes the electric weight immediately. Destroying a fixture changes the source list and invalidates the chunks it previously lit.
- Keep the sun as the only shadow caster in the first implementation. Use the baked field for most fixtures and budget up to two nearby real-time accent lights on High after profiling. Use emissive shades and bloom for fixture glow.
- Have `darknessSightFactor` read the same CPU grid at player eye height and apply the same daylight and circuit weights. Keep its existing response curve initially. Compare guard detection at a few fixed light levels before retiring the daytime shortcut, since that shortcut currently gives a factor of 1 with power on.

The [room preview](../scripts/lighting-volume-preview.html) shows a warm lamp and daylight through an open doorway. It uses a small vertex bake to demonstrate the intended look and the independent light contributions. The production probe grid and geometry-driven rebake are implementation steps.

### 2.2 Light fittings and lamps

- Add fittings to the furniture kit and maps: ceiling fixtures, recessed lights, the lamps already drawn on nightstands and end tables, bathroom vanity lights, exterior porch lights.
- Each fitting has a position, colour, strength and a circuit, so the existing power-cut rule can switch them.
- Lit fittings glow (emissive material, picked up by bloom).

Done when: every Martelli room has fittings placed from the reference photos and they respond to a power cut.

**Built.** Ceiling fittings, table lamps, vanity lights and porch lights share the building circuit. Chrome verified the tactical power cut and camera and vision transitions. [Power on](martelli-fixtures-on.jpg) · [Power cut](martelli-fixtures-off.jpg). Ceiling styles and porch placements are room-based approximations and still need a photo comparison.

### 2.3 Baked indoor light volume

- Build what 2.1 approved: at load, compute a coarse 3D grid of light for the house from windows and fittings, with walls as occluders, and sample it in the material patch that already exists for walls and floors, extended to furniture and characters.
- Add a "Capturing light" stage to loading and log the bake time.
- Rebake on destruction, door and power changes as designed in 2.1.

Done when: rooms have visible light falloff from windows and lamps, interiors with the lights off are properly dark, and blowing a hole in an exterior wall lets daylight in.

**Built.** Martelli checks doors and surviving structure when baking light. After the first capture, geometry and fixture changes rebake the columns that could receive affected light. The bounds are conservative and cover both floors. Updates publish together for rendering and guard sight, and power cuts apply immediately. The mission card shows “Capturing light…” during the initial live bake. An interior comparison and foreground timing remain open. [Browser smoke test](martelli-live-light.jpg)

### 2.4 Sun patches, time of day and weather

- Time-of-day setting (day, dusk, night) driving sun angle, sky, exposure and which fittings are on.
- Tie the existing fog and rain weather rules into sky colour and ambient light.

Done when: the same mission reads clearly differently at day, dusk and night, and guards' sight follows.

**Built.** Day, Dusk and Night are available in mission planning. Dusk lowers and warms the sun, changes the sky and exposure, and turns on porch lights when the building has power. Fog and rain dim the light and have their own sky colors. Guard sight uses the time-of-day light weights when its darkness check applies. Chrome verified dusk and the camera and vision transitions. [Martelli at dusk](martelli-dusk.jpg)

---

## Phase 3: Materials everywhere

### 3.1 Full material sets for existing surfaces

- Extend `src/surface-textures.js` so each finish produces colour, a surface-bump (normal) map and a roughness map from the same generated height pattern and fixed seed.
- Extend the world-space shader patch in `src/surface-materials.js` to apply them on walls and floors.
- Update the Finishes view on the preview page to show them under a moving light.

Done when: tile grout, plank joints, carpet pile and siding laps catch light as relief, not as flat print.

**Built.** Plank joints and grout use the same layout as the color texture. Carpet pile, paint and siding use relief derived from their generated patterns. The furniture preview’s Finishes view has a moving light and a relief toggle. Chrome verified the swatches, in-game exterior, and camera and vision transitions. [Color only](martelli-finishes-before.jpg) · [With relief](martelli-finishes-after.jpg)

### 3.2 Furniture materials

- Give `src/furniture.js` boxes a material name instead of a flat colour (wood grains, fabric, leather, painted cabinet, stone counter, stainless, white ceramic, glass, mirror).
- Add those finishes to the texture generator and apply them in `src/furniture-mesh.js`. Keep draw calls low by batching per material.

Done when: every furniture piece on the preview page is textured and the Martelli frame time is within budget.

**Built.** Wood, woven fabric, leather, stone, painted cabinets, brushed metal, ceramic, glass, and mirrors use different materials. Opaque parts share batches by material, shape and floor. Martelli’s 996 furniture parts produce 112 render objects before culling. Chrome verified the furniture preview and game camera and vision transitions. Foreground frame time is still unverified. [Kitchen cabinet preview](martelli-furniture-materials.jpg)

### 3.3 Doors, ceilings, glass and exterior

- White two-panel doors with bronze levers, ceiling texture, window glass with reflection and slight tint, mirrors, grass and ground outside.

Done when: no flat untextured surface remains in a walk-through of Martelli.

**Built.** Martelli has white two-panel doors with bronze levers, textured ceilings, procedural grass, and lightly tinted window glass. Glass and furniture mirrors use the sky reflection map. Chrome verified the exterior and camera and vision transitions. An interior walkthrough remains open. [Before](martelli-dusk.jpg) · [After](martelli-architectural-finishes.jpg) **Correction (2026-11-12):** every panelled door actually rendered black, because the door geometry had no vertex colours (see Rendering conventions, item 2). The earlier screenshot check missed it. `src/door-visual.js` now adds the attribute. **Later the same day:** the two garage doors lost their levers (`garage: true` on the door), and Martelli doors were lowered to 2.03 m (garage doors 2.13 m) under a breakable wall header. Door panels and the handle height scale with the door. A test in `test/martelli.test.js` checks each door's height and header.

### 3.4 Baked contact shading and softened edges

- Bake soft contact shading into static geometry as vertex colours at load, as the reference does, to back up screen-space ambient occlusion on Low.
- Replace razor-sharp box edges on furniture with slightly bevelled or rounded boxes where it is cheap.

Done when: furniture no longer reads as stacked boxes at arm's length.

**Built (2026-11-12).**
- **Contact shading** (`src/contact-shading.js`, tested in `test/contact-shading.test.js`). The structure is thousands of shared instanced boxes, so vertex colours cannot carry per-place shading. Each floor instead gets a 10 cm plan field with two distances: to anything standing on the floor (walls and furniture 0.3 m or taller), and to full-height walls. The lighting patch in `src/scene-lighting.js` turns these into darkening where floors meet walls and furniture, and indoors where walls meet the ceiling (2.4 m Foundation, 2.8 m Main). It dims ambient and electric light only, never direct sun, and the tactical map skips it. Strength is 0.75 on Low and Medium and 0.45 on High, where GTAO also applies. Martelli bakes in about 30 ms. Breaking pieces rebakes the field at most every 0.25 s.
- **Softened edges** (`src/furniture-mesh.js`). Upholstery has rounded edges: fabric 4.5 cm and leather 4 cm. Hard finishes have narrow bevels: ceramic 2.5 cm, plastic 1.2 cm, wood 8 mm, painted cabinets and stone 6 mm, metal 4 mm. A vertex patch rebuilds every corner at its true radius after scaling, so corners no longer stretch with a part's size. Parts thinner than 5 cm, glass and mirrors keep plain boxes. Shadows use the unpatched shape, which has 2 % unit rounding.
- **New preview page `scripts/interior-preview.html`.** It runs the game's renderer from fixed interior viewpoints, with quality, time of day, contact shading and a frame-time readout. Use it for the open interior walkthroughs and foreground timing.
- In Chrome, the great room on Medium uses 582 draws and 318k triangles. High uses 805 draws and 474k triangles in the family room. Night vision and thermal render correctly. Frame time was throttled in the automation tab and is still unmeasured. [Contact off](martelli-contact-before.jpg) · [Contact on](martelli-contact-after.jpg) · [Rounded edges](martelli-rounded-edges.jpg)

---

## Phase 4: Trim and architecture (hold lifted)

Trim is drawn-only unless noted. It must never change collision, sight lines or the walking grid, and a test should assert that. Read **Rendering conventions** items 1–3 and 8 first. Maps without `surfaces` (every map except Martelli) get no trim, so they stay unchanged.

### 4.1 Baseboards, casings and door frames

Goal: tall white baseboards along interior wall faces, wide white casings around doors and windows, and door frames, all from the existing wall and opening data. Trim on a piece disappears when that piece is destroyed.

**Data you have:**
- `map.walls` holds axis-aligned wall segments `{ center, size, elevation, height, axis, exterior }`. They are already split at openings: see `segment()` in `src/maps/martelli.js`. Rails are walls with `height: 1`.
- `map.doors` holds `{ position, size, elevation }`, and `map.windows` holds `{ position, size, elevation, sill, height }`. Use `doorCenter`/`doorSize` and `windowCenter`/`windowSize` from `src/world.js` for 3D boxes.
- The breakable pieces come from `buildWallPieces(map)` (`src/destruction.js`). Each piece has `center` and `size` (3D), `wall` (the index into `map.walls`), `level` and `hp`.
  - The bottom row of a wall's pieces is where its baseboard attaches.
  - The pieces beside and above an opening carry its casing.
- `exteriorFaces(map, piece)` in `src/surface-plan.js` says which face of an exterior piece is outside. Exterior walls get trim on the inside face only.

**Build:**
1. **A new pure module `src/trim.js`.**
   - `trimFor(map, pieces)` returns boxes `{ kind: 'baseboard' | 'casing' | 'doorFrame', center: [x, y, z], size: [x, y, z], piece }`, where `piece` is the index of the wall piece the box hangs on.
   - Suggested sizes: baseboard 0.11 m tall and 0.012 m proud of the wall face; casing 0.07 m wide and 0.015 m proud; door-frame jamb lining the opening's reveal.
   - Skip rails, stairs, ceilings, floors and the bar half wall.
2. **Rendering.**
   - Use one `InstancedMesh` per trim kind in `src/scene.js` with a white painted material: decorate first, and give the geometry a `color` attribute or use a material without `vertexColors`.
   - In `draw()`, hide each instance with the same rule the wall batches use (convention 3), keyed on `trim.piece`.
3. **Existing window frames.** `windowFrames` in `src/scene.js` already draws grey frames. Decide with the owner whether casings replace them inside. The photos show wide white casings.

**Tests (`test/trim.test.js`):**
- Every trim box references an existing piece and sits within 0.05 m of that piece's face.
- No trim box intrudes into a door's clear opening.
- Trim is not added to `map.props`, `map.walls` or the mission state. Assert that `createMission(martelli)` has the same piece count and the same `segmentClear` results for a few fixed rays as before.
- Every Martelli room with a surface finish gets at least one baseboard.
- Courtyard, partitions and lodge produce no trim.

**Done when:**
- Every Martelli room has trim.
- Destroying a wall piece removes its trim, checked on the interior preview page by setting pieces' `hp` to 0 as the 3.4 check did.
- Draw calls rise by no more than 4.
- There are before and after interior screenshots.

**Built (2026-11-12).**
- `src/trim.js` (pure, tested in `test/trim.test.js`) returns 874 boxes for Martelli: 669 baseboards, 147 casings and 58 door-frame linings. Maps without `map.surfaces` get none.
- Baseboards sit on the bottom row of drywall skins and, on exterior walls, on the inside face of the masonry pieces. Rails (height 1) and walls above a floor level, such as the strip over a window, are skipped. Runs are clipped where a wall ends inside a door leaf.
- Door casings were floor-to-ceiling jambs when this step landed, because doors were full wall height. Since Martelli doors were lowered to 2.03 m under a header (later on 2026-11-12), each door gets jambs that rise to meet a head casing across the top. Martelli now has 923 trim boxes: 669 baseboards, 196 casings and 58 door-frame linings. Windows get jambs, a head and a sill apron. Each door also gets a thin lining over the wall ends beside the opening. Exterior walls are trimmed on the inside face only.
- `src/scene.js` draws one `InstancedMesh` per kind (3 extra draws) and hides each box with the wall-piece rule, so trim goes with its piece and follows the overhead and tactical floor rules. Trim does not cast shadows. `scene.setTrim(on)` and a **Trim** checkbox on `scripts/interior-preview.html` give the on/off comparison.
- Seen on the interior preview in Chrome (Medium): the primary bedroom window casing, a baseboard under the lake window, and baseboards disappearing when their pieces are set to `hp = 0`. No console errors. `npm test`: 246 passing.
- **Not seen or open:** Low and High, night vision, thermal and the overhead and tactical views were not re-checked for trim. Frame time is unmeasured. No before and after screenshot files were saved. Contact shading dims the base of walls, so baseboards read as soft grey rather than bright white at the floor line.
- **Existing window frames kept.** The grey frames in `windowFrames` stay inside the reveal, behind the new casings. Say if the casings should replace them.
- **Free wall ends (2026-11-12, follow-up):** the orange ends were wall ends that stop in open space or at corners where one wall overshoots the other or meets one that starts higher (the garage). `freeEndReturns` in `src/trim.js` gives each such row a return, deciding per row along both drywall skin lines; railing walls do not hide an end, and a passage hides only the ends of its own wall line. A test in `test/trim.test.js` samples every timber face in Martelli and finds none showing. Seen: the stub near the passage and the garage corner. The passage test now counts only passage returns.
- **Passages (2026-11-12, owner's answers):** none of the six plain passages (`gap()`) has casings in the real house, and the great-room opening stays plain. So `segment()` in `src/maps/martelli.js` now records them in `map.passages` (same shape as a door, never collision), and `passageReturns` in `src/trim.js` covers each wall end with a thin white drywall return, one box per wall-piece row (`return` kind, 84 boxes). The top trim the real openings have is left out for now. Seen on the interior preview: the white returns at one passage. Orange timber ends are still visible further down that hall; their cause was not traced. Casing counts and collision are unchanged (`test/trim.test.js`).

### 4.2 Stairs, railings and fireplaces

**Built (2026-11-12).**
- **Railing** (`src/stair-dress.js`, tested in `test/stair-dress.test.js`): wood handrail and newels with black iron balusters over the three `rail()` walls. The scene stops drawing the rails' drywall slabs (`hiddenRails` in `src/scene.js`) so the railing shows through. The rail walls stay in `map.walls`, so collision and sight are untouched. Each box hides with the nearest rail piece.
- **Carpet:** a flat beige slab on each of the 16 lower-flight treads (plain colour, not the carpet texture).
- **Fireplaces** (`src/furniture.js`): both variants gained a hearth cap, dark surround, logs, lintel and corbelled mantel, all inside the old footprint. Collision height is unchanged at 2.35 m.
- **Arches:** a new drawn-only kit kind `arch` (stepped brick header) over the wet-bar gap and the alcove gap, placed through `map.decor`.
- **Preview:** four new views on `scripts/interior-preview.html` (stair head, lower flight, corner fireplace, wet-bar arch). Seen in Chrome at Medium, no console errors. The stone-wall fireplace and the alcove arch were not looked at. `npm test`: 246 passing.
- **Open:** Low and High, night vision, thermal, overhead and tactical views, and frame time were not checked. Upper flight is not carpeted (the photos only show the lower one).

**Data:**
- The stair guard rails are `rail()` walls. In `src/maps/martelli.js` they are on z 565 and z 620, from 510 to 590, and on x 510 from 510 to 565.
- Stair treads are pieces with `stair: true`.
- The wet-bar arch is the 92-pixel gap in `v(fx(440), …)`.
- The arched alcove is the 46-pixel gap in `h(518, 425, 510, …)` on Foundation.
- The stone and corner fireplaces are the kit kind `fireplace` in `src/furniture.js`.

**Build:**
- Entry stair guard as drawn-only meshes over the existing rails: newels, handrail and iron balusters. The rails keep their collision.
- Carpeted treads on the lower flight.
- More detail on both fireplace variants in the kit: a hearth, mantel and firebox. Keep their collision boxes as they are.
- A brick arch header over the wet-bar gap, and an arch over the alcove, both drawn-only.

**Tests:**
- Rails still stop movement and leave sight open: the existing test in `test/martelli.test.js` must pass untouched.
- New kit options get cases in `test/furniture.test.js`.

**Done when:** the stair head and both fireplaces read as finished in the interior preview, with screenshots, and no collision test changed.

### 4.3 Roof, deck and site

- **Roof.**
  - A pitched roof drawn above the Main ceilings. It is drawn-only and hidden in the overhead and tactical views, like pieces with `ceiling: true`.
  - A vaulted great-room ceiling or a primary-bedroom tray ceiling would change ceiling collision, which shots and sight use. **Propose first** for those.
- **Deck.**
  - Screens, a picket rail, posts, and exterior stairs with a landing, plus a covered patio below.
  - **Deck stairs add an outdoor route between floors. Confirm with the owner first, then update guard routes, `test/martelli.test.js` and the reachability expectations in `test/clearance.test.js`.**
- **Site.** Sloped side yards with retaining walls, a driveway, and simple trees and shrubs. **Propose first** for the terrain: it changes foot support and window drops.

**Roof built (2026-11-12).**
- `src/roof.js` (pure, tested in `test/roof.test.js`) turns `map.roof` into triangles: each wing, a wall-line rectangle, becomes a hip roof at one eave height and pitch, with fascia and a flat soffit. Overlapping wings intersect like real hips. `src/roof-mesh.js` draws it as two meshes (shingles with a shingle texture painted in code, and white trim): 4 extra draw calls with shadows.
- Martelli has six wings in `src/maps/martelli.js`: the main block, the primary bump-out and bay, the Bedroom 3 corner, Bedroom 2 and the shared bath, the garage, and the entry with its eave over the front door. The eave is 6.4 m, the soffit sits on the 6.0 m wall tops, the pitch is 5 in 12 and the overhang 0.45 m. All of these are guesses for the owner.
- The roof is not in `map.walls`, `map.props` or the mission state. It hides in the overhead and tactical views. It is double-sided, so a destroyed ceiling shows its underside rather than sky.
- `lighting.decorate(material, heat, { outdoor: true })` is new: the roof sits inside the house footprint, where the baked light field says "indoor", and would otherwise render dark. The soffit is level with the Main ceiling's underside, so the trim material uses a polygon offset to let the ceiling win; without it the great-room ceiling showed streaks.
- `scripts/interior-preview.html` has a **Roof** checkbox and five exterior views (front walk, driveway, lake side, and two raised corners; a view's `y` lifts the eye).
- Seen in Chrome at Medium: both raised corners, the front walk, the lake corner at dusk, the overhead view (roof hidden) and the great room (ceiling clean). No console errors. Not checked: Low and High, night vision, thermal and frame time. The deck has no roof yet; it needs the deck's posts.
- **Terrain and deck:** see [TERRAIN_PROPOSAL.md](TERRAIN_PROPOSAL.md) for the proposal and the owner's answers.

**Roof reworked, site and deck built (2026-11-12, after the owner's answers).**
- **Roof:** the owner pointed at the aerial photo. The wings now follow its main ridges: the main block stops at the primary bedroom (x 965), the primary bath and Bedroom 3 get their own front-to-back ridge, and the deck has a hipped roof running toward the lake. Eight wings in all. Shape is still approximate.
- **Compass:** the owner noticed north and south were reversed. Plan up on Martelli is the lake, which faces south, but the HUD compass read N there. `headingDegrees(facing, planUp)` in `src/hud-model.js` now takes `map.planUpHeading` (180 on Martelli). The sun still comes from plan down, the real north, which the owner may want fixed too.
- **Slopes** (`map.slopes`): both side yards fall from the front grade (3.2 m) to the lake grade (0 m) at plan z 40, beside a level strip at Main grade along each side wall (`STRIP` in `src/maps/martelli.js`, 2 m). A slope is a ramp like a stair: `stairHeight` in `src/world.js` reads `map.slopes` too, so foot support, guard height and the walking grid needed no other change. `src/destruction.js` puts solid earth steps (`slope: true`, `stair: true`) just under the surface for shots and sight. The scene hides them and `src/site.js` draws a smooth lawn.
- **Retaining walls** (`map.retainingWalls`): stucco with a brick cap, drawn only, along each strip edge and continuing each side wall's line toward the lake, as in the photos. The earth slabs behind them collide.
- **Deck:** posts under and above the deck (solid floor slabs with `material: 'post'` and an explicit `level`), three picket rails (`rail()` walls, drawn by the stair railing code), screens (drawn only, see-through), and a U-shaped stair: a flight down from the deck's lake edge at the east corner to a landing at 1.6 m, then back to the patio. The deck stairs use the stair mechanism with `material: 'deck'`.
- **Trees** (`map.trees`): three, from the aerial (west slope, front lawn, beside the front walk). Each trunk is a solid, indestructible wall piece (`tree: true`) that stops movement, shots and sight; det cord leaves trunks and slope earth alone. Canopies are drawn only and hidden in the overhead views.
- **Routes changed on purpose:** the slopes and the deck stairs are outdoor routes between floors, approved by the owner. `test/clearance.test.js` now expects Foundation rooms reachable from both entries, and `test/stair-dress.test.js` counts six rails. `test/site.test.js` covers slopes, strips, deck stairs, trunks and det cord.
- **Seen in Chrome at Medium:** raised lake corner, lake side, both slopes from the lake lawn, and the roof from above. No console errors. **Not checked:** Low and High, night vision, thermal, frame time, and walking the slopes in the game itself.
- **Open:**
  - The level strips leave a 2 to 2.4 m retaining face at each house corner, which the photos don't show. Setting `STRIP` to 0 puts the slope against the wall as photographed, but then the kitchen's two west windows can no longer be climbed in from outside.
  - ~~The deck stairs are solid blocks down to the ground~~: now open treads, see below.
  - The floor framing between storeys shows as a brown band on the outside walls, now easier to see from the side yards.

**Leftovers built (2026-11-12), awaiting owner check.** All drawn only; collision, routes and guard paths are unchanged.
- **Iron fence** (`map.fences`, `fenceFor` in `src/site.js`): black pickets, two rails and posts, 1.2 m, just inside the west, east and front edges, following the side-yard grades. Gaps at the driveway (plan x 14 to 514) and the front walk (635 to 710). None on the lake side. The layout is a guess; there are no photos of it in the repo.
- **Shrubs** (`map.shrubs`): about 35 green clumps along the fence and either side of the front walk.
- **Driveway and walk edging** (`map.curbs`): a 0.12 m concrete curb laid on the slab edges.
- **Open-tread deck stairs:** both deck flights have `open: true`. The 32 solid steps stay as collision but the scene skips them (`piece.open`). `openTreadsFor` in `src/stair-dress.js` draws a tread and two stepped stringers per step. No handrail on the stairs yet.
- Seen in Chrome at Medium: the lake-side view (open treads) and a front view (fence, shrubs). No console errors. Not checked: curbs close up, Low and High, night vision, thermal, frame time.

**Done when:**
- The exterior from the front walk and from the lake side shows a roof, a finished deck and shaped yards, with screenshots.
- Any route changes were approved by the owner and are covered by tests.

### 4.4 Known map gaps

Work through "Known gaps" in [MARTELLI_REFERENCE.md](MARTELLI_REFERENCE.md#known-gaps), one item at a time, asking the owner about anything the photos leave open. Each item changes collision or window counts, so update the affected tests on purpose and record why.
- **Great-room window wall.** It needs more windows to match the near-continuous glass. The sectional now backs onto this wall, so ask the owner which new windows should be climbable. The 13-window count, the light field and the 0.2 audit all change.
- **Garage.** The floor should be about four steps below Main, with a rear side door and two overhead doors. Build walls and stairs only.
- **Under-stair cubby.** It stays closed unless the owner says otherwise.

**Built (2026-11-12), awaiting owner check.** Owner's answers: three large great-room windows, all climbable; garage steps at the mudroom door; garage doors and side door already right.
- **Great room:** `src/maps/martelli.js` has three lake windows. The sectional and the end table block the middle and east ones, so those two are `climbable: false` with a reason. Making all three climbable means moving that furniture, which the owner should decide. The 13 climbable-window test still holds.
- **Garage:** floor 0.72 m below Main (a solid concrete slab in five overlapping rectangles that follow the garage outline), walls from that floor up to 6.0 m (new `raise` option on a door lifts its leaf off the wall base), two 4-step flights with flat landings (new `steps` field on `map.stairs`), and two paved driveway ramps (`paving: true` slopes, drawn as concrete by `src/site.js`). The old lower walls under the garage were removed, since they would poke through the new floor. The Main floor strips skip the garage outline.
- **Routes changed on purpose:** the garage floor is now a half-level (like the deck landing), reached by the two flights and the two ramps. `test/martelli.test.js` walks driveway to garage to mudroom and out the side door. `test/clearance.test.js` still passes unchanged, with the GARAGE room's elevation set to the garage floor.
- Seen in Chrome at Medium: the garage interior from its middle (steps up to the mudroom door) and the front from above (walls to the roof, ramp in front of the doors). **Not checked:** garage lighting at night, Low and High, thermal, frame time, the side-door steps, and guards walking through (the 'garage' post now stands on the lower floor).
- Known small things: a 3 cm ledge where the Foundation family-room wall meets the garage wall at plan x 248; the driveway curbs now start past the ramps.

Done when (phase): exterior and interior screenshots from the same angles as the reference photos are recognisably the same house.

---

## Phase 5: Characters and weapons

### 5.1 Skinned guard bodies — Propose first

Start from: `src/npc-body.js` (simulated joints, shared with hit capsules), `src/npc-visual.js` (current capsule drawing), `scripts/npc-preview.html`, `test/npc-body.test.js`. Hit capsules are simulation data and must not move; only the drawing changes.

- Replace the capsule segments in `src/npc-visual.js` with one skinned mesh per guard, generated in code (torso, limbs, head, hands, boots, vest, helmet), bound to bones that follow the joints `src/npc-body.js` already simulates. Poses, wounds and ragdolls then carry over for free.
- Variation by seed: build, clothing colours, gear. Cloth and skin materials from Phase 3.
- Propose with a turntable on `scripts/npc-preview.html` before replacing the in-game guards.

Done when: guards read as people at 3 m, hit capsules still line up with the visible body, and eight guards stay within budget.

**Built, preview stage (2026-11-12), awaiting owner check.** Owner chose real-size hit zones and a mix of tactical and private-security guards that varies by map.
- **Hit zones slimmed** (`bodySegments` in `src/npc-body.js`, a gameplay change): head 0.2 to 0.125 m, chest 0.2 to 0.175, stomach 0.23 to 0.165, upper and lower arm 0.095/0.08 to 0.058/0.048, thigh and shin 0.12/0.1 to 0.085/0.065. Guards, and headshots, are harder to hit. No existing test needed changing.
- **Bodies as data** (`src/npc-shape.js`, tested in `test/npc-shape.test.js`): 11 bones, each spanning two of the 16 simulation joints; every frame a bone carries its rest span onto the current one, so walking, aiming, wounds, surrender and ragdolls carry over. One mesh per guard (about 2,000 to 3,000 triangles, vertex colours): torso wider than deep, shoulders bridging to the arms, tapered limbs bending at elbows and knees, hands, boots, head with nose and ears or a balaclava with an eye opening, and gear (plate carrier or soft vest with pouches, helmet or cap with brim, belt). Tests: weights sum to one, the rest pose is unchanged, bones meet their joints exactly, every face points outward, the solid body stays within 4 cm of the hit capsules standing, walking and aiming (4 cm because the top of the shoulder sits in the seam between the chest and arm zones), and the torso and head fill most of their zone.
- **Updated 2026-12-22:** unarmored guards wear the suit (`src/guard-suit.js`) and everyone else is dressed by `src/guard-gear.js`; see `IMPROVEMENT_PLAN.md`, effort 10. The outfits in the next point are gone.
- **Outfits** (`guardLook`, `mapGuardMix`): Martelli is 65% private security, Lodge 70% tactical, others even. Private security: dark polos or jackets, short or long sleeves, caps or bare heads, sometimes a soft vest, bare faces. Tactical: green, coyote or black, helmets or caps, a plate carrier, gloves, and often a balaclava. Armoured guards always wear plates. Chosen from the mission seed and the guard's number.
- **Drawing** (`src/npc-visual.js`): `createGuardVisual(material, { body: 'skinned', look, bodyMaterial })` builds a SkinnedMesh with flat bones; the pistol is now the 5.2 pistol model. `body: 'capsules'` (still the default, so the game is unchanged) draws the old capsules, which are the hit zones.
- **Preview** (`scripts/npc-preview.html`): eight guards for a chosen map and seed, hit reactions, aim, surrender, turntable, and a "Body with hit zones" overlay. The preview's fake mission also gained the player, door and window fields the wound and ragdoll code needs (it had stopped working).
- **Seen in Chrome:** outfits at 3 m and from afar, hit reactions (limp, arm, stomach curl, chest fall, head-shot ragdoll), the aim pose with the hit zones overlaid. A first build had every tube wound inside out (dark holes, inverted lighting); a test now checks every part's faces point outward.
- **In the game (owner approved, 2026-11-12):** `scene.js` rebuilds each guard's body when the mission or guard changes (`rebuildGuard`), from the mission seed (or one random seed per deployment when the seed rule is 0), with one shared vertex-colour material that is warm in thermal. Seen in Chrome: two guards in their outfits in first person, both glowing as people in thermal, the overhead view, no console errors. **Not seen:** night vision on the new bodies (the toggle did not switch on in the automation browser), Martelli guards up close in play, frame time with eight guards.

### 5.2 First-person weapon and hands

Start from: the placeholder weapon boxes built with `weaponBox()` in `src/scene.js`, held items in the same file, and the item catalogue in `src/kit.js` and `src/weapons.js`. Keep the models as data in a new Three-free module where possible, as `src/furniture.js` does for furniture.

- Model each firearm in `src/kit.js` in code from primitives, lathes and extrusions, plus arms and gloves, drawn in a separate view layer so it never clips into walls.
- Melee and thrown items after firearms.

Done when: every carried item has a visible first-person model.

**Built (2026-11-12, firearms only).**
- `src/weapon-models.js` (pure, tested in `test/weapon-models.test.js`) holds the rifle, pistol, shotgun and sniper as box and cylinder parts, each with a suppressor part and gloved hands with sleeves. `src/scene.js` builds one group per weapon and shows the equipped one. The suppressor toggles with the loadout, and the muzzle flash follows the muzzle.
- `scripts/interior-preview.html` has a Weapon picker and a Suppressor checkbox (the weapon is hidden by default there).
- Seen in Chrome at Medium: rifle, shotgun, sniper with suppressor and pistol, no console errors. `npm test`: 246 passing.
- **Not done:** the separate view layer, so long barrels can still clip into walls (it needs a second render pass that works with the post-processing stack, Opus-sized); hands on melee and thrown items, which keep their old box models; the minigun, unchanged. The old weapon bobbing and recoil are unchanged, so Step 5.3 is untouched. Models are dark and small at the bottom right; tune their position and colours against the owner's taste.

### 5.3 Weapon handling feel

Start from: the weapon group's recoil and bob in `draw()` in `src/scene.js`, and the reload and cadence timings in `src/weapons.js`. Do not change `src/weapons.js` behaviour; `test/gunplay.test.js` and the other weapon tests must pass untouched. (Owner, 2026-11-12: muzzle climb and the draw delay are real gameplay, each behind a rule; `weapons.js` is still untouched.)

- Aim-down-sights with a real sight picture, visual recoil and recovery, sway, reload and equip animations driven by the existing timings, shell ejection, improved muzzle flash with a brief light.
- These are presentation only. Hit rays, cadence, magazines and penetration in `src/weapons.js` do not change.

Done when: firing, reloading and switching feel weighty, and all weapon tests pass untouched.

**Built (2026-11-12), awaiting owner check.** The owner chose real muzzle climb and a real draw delay over drawn-only versions.
- **Where it lives:** `src/weapon-handling.js` (pure, tested in `test/weapon-handling.test.js`). Every tuning number is in its `handling` table (per weapon) and `sway`. `src/scene.js` draws the pose and owns the flash, casings and puffs; `main.js` gates firing and reloading and calls `scene.fired()` once per trigger pull. `src/weapons.js` and all existing weapon tests are untouched.
- **Muzzle climb (rule "Muzzle climb", on by default):** each shot lifts pitch and nudges yaw in a fixed, learnable pattern (the rifle drifts slightly right). Aiming and crouching each take 20% off. After you stop, about 60% (rifle) to 80% (pistol) settles back by itself; the rest you pull down. Rule off: the aim never moves, the weapon still kicks visibly. The crosshair always shows where the next shot goes: the old drawn camera tilt is gone.
- **Draw delay (rule "Weapon switch takes time", on by default):** `equip()` in `src/kit.js` records the switch; the old item lowers for half its draw time, the new one rises for its draw time (pistol 0.3 s, rifle 0.45, shotgun 0.5, sniper 0.6, minigun 1.0, items 0.3). Firing, throwing and reloading wait; the HUD says DRAWING. Re-selecting the item in hand starts nothing. Rule off: the animation plays 2.5 times faster and never blocks.
- **Drawn only:** spring kick per weapon, idle breathing sway, look lag on fast turns, aim-down-sights (the sight lands on the crosshair; the crosshair hides while aimed; the zoom eases in; the sniper overlay waits until the scope reaches the eye), magazine drop and insert (rifle, pistol, sniper), shell-by-shell loading (one per missing round) and pump on the shotgun, the sniper bolt and shotgun pump cycling after each shot, a star-and-flame muzzle flash with random turn and size, a smoke puff, and world-space casings that bounce once and lie for two seconds. The models gained rear sights, a pistol magazine, and `sight`, `port`, `casing` and `moves` data in `src/weapon-models.js`.
- **Muzzle light:** a `muzzleLight` uniform in the lighting patch (`src/scene-lighting.js`) lights surfaces within 4.5 m for 50 ms. It ignores walls, so a little light reaches the room behind a thin partition.
- **Wall clipping:** first-person materials squeeze their depth into the front 2% of the range (`inFront` in `src/scene.js`), so barrels no longer poke through walls. This replaces the separate view layer that 5.2 left open. GTAO still sees the weapon at its true depth (Rendering conventions 6).
- **Seen in Chrome** on the interior preview page (with a test hook, since removed): rifle at the hip and aimed (post between the rear ears), pistol aimed with kick, shotgun shell-loading pose, rifle magazine-out pose, flash by day and the muzzle light at night with the power off, a casing arcing to the floor, night vision. In the game: the two rules in the panel, a mission with a shot and a switch, no console errors. **Not seen or felt:** any timing or feel in play (the automation browser runs at about one frame a second), the scope transition, the minigun, thermal beyond a glance (the weapon is as dark as before), frame time.

---

### 5.4 Weapon model refinement (owner, 2026-11-12)

Start from: `src/weapon-models.js` (the first-person models as data), `src/npc-visual.js` (the guard pistol reuses it), and the ammo types in `src/kit.js`.

- The owner picks one real firearm for each slot (rifle, pistol, shotgun, sniper, minigun) and supplies side-on reference photos with overall and barrel lengths. Photos stay in the git-ignored `references/`; the models carry no brand marks or logos.
- Rebuild each model to those proportions, with sights, controls and magazine shapes that match, keeping the 5.3 `sight`, `port`, `casing` and `moves` data working and its tests passing.
- Ammo looks stay as they are for now (owner, 2026-11-12). Shotgun slugs were added as a fourth, shotgun-only type the same day.
- Later, if wanted: ammo types (standard, hollow-point, solid core, slug, plus subsonic) get visible differences where the player sees ammo: magazine and casing colours, shotgun shell colours, tracer tint. Owner to say which.

Done when: each weapon reads as its real counterpart at a glance, and every 5.3 and 6.2 test still passes.

**Built (pistols, 2026-11-13).** The owner chose five real pistols for the pistol slot, picked in loadout planning (the model is fixed once deployed):

| Model | Length | Magazine | Notes |
|---|---|---|---|
| Glock 19 (default) | 185 mm | 15 | Compact: quickest draw, a little snappier |
| Glock 17 | 202 mm | 17 | Full size, a touch steadier |
| SIG M17 | 203 mm | 17 | Coyote finish, optic plate, thumb safety; slower draw (the M18 was left out by the owner) |
| Staccato 2011 | 216 mm | 17 | Quickest trigger, least climb; hammer, beavertail, magwell |
| HK Mk 23 | 245 mm | 12 | .45: damage 50 vs 35, slightly more penetration; slowest draw and fire, bigger suppressor |

- Balance numbers are in `kit.js` `pistolModels`; handling in `weapon-handling.js` `pistolHandling`; shapes in `weapon-models.js` `pistolSpecs`, built from published lengths, barrel lengths and heights. No markings or logos.
- A weapon key names the exact gun: `'pistol:mk23'`. `weaponKey`, `weaponSpec` and `equippedWeapon` in kit.js resolve it; `handlingFor` and `modelFor` do the same for handling and shapes.
- Real names are shown in the menu, HUD and briefing (owner, 2026-11-13).
- Guards carry a model by outfit: security Glock 19 or 17, tactical mostly the M17 (`npc-shape.js` `guardPistols`). Looks only; guard damage is unchanged.
- Gameplay change: the default pistol now holds 15 rounds instead of 12; tests that assumed 12 now read the model's magazine.
- Not done: a separate gunshot sound for the .45; each model's sights seen while aiming in play.

**Kit layout (owner, 2026-11-13; stage A built the same day).** The owner's plan for the armoury, in stages:

- **Weapon categories:** Rifle, DMR, SMG, Pistol, Shotgun, Sniper, Other (`kit.js` `weaponCategories`). Each category is one card with a model picker, as the pistol has. Empty categories are hidden until their lists arrive. The M134 sits in Other.
- **You carry a primary and an alternate**, chosen in planning. The Tab menu is a cheat menu: any weapon can be swapped into either slot mid-mission, or equipped straight away (it replaces the slot in hand), and the pistol model can change with a fresh magazine. Older saved kits migrate: their starting weapon becomes the primary and the pistol (or another carried weapon) the alternate. Weapon drop or staging points may come later.
- **Throwables and equipment are separate** (`items[id].group`). Throwables are for the fight and each has its own key; equipment is setup gear for a breach or an ambush and shares one key that cycles it, so it never slows a quick frag.
- **Keys:** 1 primary, 2 alternate, 3 frag, 4 flashbang, 5 Molotov, 6 equipment (press again for the next: det cord, claymore, pick gun, crowbar, axe; it remembers the last used), 7 knife, 8 med kit. The mouse wheel swaps primary and alternate. All rebindable.
- **Stage B:** the owner's lists, each as models in its category. DMRs aim through a 2–4× LPVO. Rifles built 2026-11-13 (below); DMR, SMG, sniper and shotgun lists still to come.

**Built (rifles, 2026-11-13).** Six rifles on the Rifle card, built the same way as the pistols (`kit.js` `rifleModels`, `weapon-handling.js` `rifleHandling`, `weapon-models.js` `rifleSpecs`):

| Model | Calibre | Barrel | Mag | How it plays |
|---|---|---|---|---|
| M4A1 URG-I (default) | 5.56 NATO | 14.5 in | 30 | The old assault rifle's numbers; tan rail |
| HK416 | 5.56 NATO | 14.5 in | 30 | Least climb; slightly slower cadence, draw and reload |
| SIG MCX Rattler | .300 BLK | 5.5 in | 30 | Fastest to draw and aim; jumps more; 55 damage, less penetration |
| Noveske N4 | 5.56 NATO | 14.5 in (assumed) | 30 | A little more damage and penetration |
| Q Boombox | 8.6 BLK | 9 in (assumed) | 20 | 70 damage, most penetration and climb, slower cadence |
| Q Honey Badger | .300 BLK | 7 in | 30 | Built-in suppressor: always quiet, no muzzle flash |

- Model choice is now general: `modelSets` and `defaultModels` in kit.js; any weapon listed there gets a model picker showing calibre and magazine. Weapon keys are `'rifle:hk416'` and so on.
- Calibre: subsonic ammo keeps 95% of damage and 90% of penetration for the Blackout rounds, against 80% and 85% for 5.56 and the rest (`subsonic` on the model).
- `isSuppressed` in kit.js covers fitted and built-in suppressors for the guard alert radius, the sound and the muzzle flash. The Honey Badger's checkbox shows "Built-in suppressor", fixed on.
- The models are true size now, so the rifle in hand is shorter than the old placeholder (muzzle about 40 cm ahead of the grip instead of 78).
- `scripts/weapon-preview.html` (was pistol-preview) shows pistols or rifles side by side at true scale.
- Not done: separate sounds per calibre; aiming down each rifle's sights in play; the owner to confirm the N4 and Boombox barrel lengths.

**Built (SMGs, DMRs, LMGs, sniper rifles, 2026-11-13).** The owner's lists; LMG is a new category (the owner added it). Stats in `kit.js` (`smgModels`, `dmrModels`, `lmgModels`, `sniperModels`), handling in `weapon-handling.js`, shapes in `weapon-models.js` (`smgModel`, `longGunModel` for DMRs and snipers, `lmgModel`).

- **SMGs:** HK MP5 (default), MP5K, B&T APC45 (.45, 25 rounds, flattest), APC10 (10mm, most penetration and climb).
- **DMRs** (2–4× LPVO, the wheel zooms while aiming): HK M110A1 CSASS (default), KAC SR-25/M110, Geissele MRGG-S (6.5 CM), FN Mk 20 SSR, and three bolt actions that hit harder and fire slower: Q Fix in 8.6 BLK and in 6.5 CM (one model per calibre), SIG Cross (5 rounds).
- **LMGs:** FN Mk 46 (200-round belt), Mk 48 (default), M240L, SIG M250 (6.8x51), SIG MMG 338 (.338 NM, the heaviest hitter and kick). Long reloads; the ammunition pouch comes off on a reload. LMGs can still sprint, unlike the M134.
- **Sniper rifles** (2–8×): Barrett Mk22 MRAD in .338 NM (default) and .300 NM, Accuracy International AXSR, McMillan TAC-50 and Barrett M107A1 (.50 BMG; the M107A1 is semi-automatic, the rest bolt actions). The .50s knock a chair over in one hit, and break masonry walls (owner, 2026-11-13): three hits break a masonry piece and each round carries on through it (`masonryBreak` and the masonry cost in weapons.js). Floors and stairs still stop them, and every other round still stops at masonry.
- Scopes are now general: any weapon with `scope: [min, max]` aims through the scope overlay and zooms with the wheel.
- Barrel lengths are published specs except the MRGG-S (18 in), Q Fix and SIG Cross (16 in) and the LMG barrels, which are close approximations. Owner to correct.
- The default sniper is now the Mk22 MRAD (.338), stronger than the old placeholder (115 damage, 10 rounds against 100 and 5).
- Placeholder sounds per kind (DMR, SMG, LMG) until the sound pass.
- Not done: the shotgun list; the "Other" weapons and derringer suit (stage C);  aiming down the new sights in play; frame time with all models built.
- **Stage C, Other:** minigun (exists), grenade launcher, crossbow, flamethrower, RPG, and an Easter egg: a flight suit covered in Velcro and two-shot derringers. The operator grabs two at a time, fires akimbo (four shots a pair), throws them down and grabs the next pair. 24 derringers (12 pairs), refilled by Restock. Seen as hands and dropped derringers for now; a full third-person suit later.

## Phase 6: Effects, physics and sound

### 6.1 Impact effects and decals

Start from: `shotEffect` and `eventEffect` in `src/scene.js` (the current tracers and flashes), the hit results produced in `src/combat.js`, and piece materials in `src/destruction.js`. Decals must follow the piece visibility rule (Rendering conventions, item 3).

- Per-material impact response keyed off what the ray hit (drywall, wood, masonry, glass, metal, fabric, flesh): dust, chips, sparks, splinters.
- Bullet-hole and scorch decals with a capped pool, removed with the piece they sit on.
- Better explosions, fire and smoke; glass shards.

**Built (2026-11-12), awaiting owner check.** Owner chose blood puffs and marks.
- **Where it lives:** `src/impacts.js` (pure, tested in `test/impacts.test.js`) decides what a hit throws up and which marks it leaves; every look number is in its `recipes`, `blood` and `scorch` tables. `src/scene-effects.js` draws it: one instanced mesh of chips, two point clouds (puffs, and additive glows for fire and sparks) and one instanced mesh of decals from a painted atlas. `scene.js` routes shots and events to it.
- **Hit data:** `traceShot` in `src/weapons.js` now also reports, for drawing only, the piece or object index and distance of each impact, the soft furniture and decor a shot passed through (`softHits`), and whether the bullet stopped (`stopped`). The existing `impacts` entries and every weapon test are unchanged.
- **Per material:** drywall dust and chalk, wood splinters, masonry grit, metal sparks, ceramic chips, fabric fluff, glass shards, outdoor dirt, and a dark-red mist on guards. Floors take their finish from the room plan (carpet, tile, wood).
- **Marks:** entry holes, exit holes on the far face when a bullet goes through (none inside a wall cavity), blood on the first surface behind a hit guard within 1.8 m and sometimes on the floor below, scorch on the floor and nearest walls around a blast. Capped at 400, oldest replaced. Marks follow piece visibility (convention 3), closed doors, intact furniture, and the shown floor in the overhead and tactical views.
- **Big moments:** blasts (fireball, smoke that lingers 3 to 5 s, debris, sparks, scorch), flashbangs (white flare, smoke), Molotov fires (rising flames, smoke, flickering light; the old cone is gone), glass, door and furniture breaks by material, wall breaches.
- **Lights:** the muzzle light became four shared short-lived lights (`setDynamicLights` in `src/scene-lighting.js`): muzzle, blasts, flashbangs and fires. They ignore walls, so a little light reaches the next room.
- **Seen in Chrome** on the interior preview page, firing through the game's own `fireWeapon`: holes on the Bedroom 3 accent wall and the bunk bed, dust and splinters, an explosion (fireball, room light, smoke, floor scorch), blood spatter on the wall behind a simulated guard hit, a fire at night with the power off, night vision and thermal (fire white-hot). The game loads and deploys with no console errors. **Not seen:** a live firefight with real guards, a thrown grenade, flashbang or Molotov in play, the overhead and tactical views with marks on other floors, minigun spam, frame time. The fire is soft round glows rather than tongues of flame.

### 6.2 Loose physics: casings, debris, doors and chairs

- Short-lived rigid bits (casings, wall chunks) using the same contact queries as the ragdolls, capped and put to sleep quickly.
- Doors that swing with momentum and can be pushed or kicked, if the owner wants it: this touches `src/doors.js` and guard pathing, so **Propose first**.
- Optional: light furniture (chairs, stools) that can be shoved or knocked over. Also **Propose first**; it affects cover, sight and the walking grid.

**Built (2026-11-12), awaiting owner check.** Owner chose drawn-only swinging doors and deferred chairs.
- **Loose bits** (`src/loose-bits.js`, pure, tested in `test/loose-bits.test.js`; tuning in `looseBits`): spent casings and every chip, splinter, shard and chunk from 6.1 now collide with the same solids as the ragdolls: wall, floor and stair pieces, closed doors, intact glass and standing furniture. Moves are swept, so a fast chip cannot pass through a drywall skin. Bits bounce, slide, come to rest and then cost nothing; damage, a door or broken furniture nearby wakes them. Casings lie for about 20 s (up to 60 at once, oldest recycled), other debris about 8 s, then shrink away. Each audible landing is queued for step 6.4 (`takeLandings()` in `src/scene-effects.js`). The 5.3 casing pool in `scene.js` is gone; casings go to the same pool.
- **Swinging doors** (`src/door-swing.js`, pure, tested in `test/door-swing.test.js`; tuning in `swing`): an open door is now drawn swung against the wall instead of vanishing, and opening or closing turns it over 0.45 s. It swings away from whoever is nearest when it opens (player or guard) on the hinge end whose open leaf clashes least with walls and furniture. A map can fix either with `door.hinge` and `door.swing` (each -1 or 1) once the owner says which way the real doors open. The simulation still sees open or closed only, so movement, sight, shots and guard routes are unchanged; a half-swung door blocks like a closed one until it finishes. Door cracks swing with the leaf; 6.1 bullet holes on a door wait for it to close.
- **Seen in Chrome** on the interior preview page: four Primary-bedroom-area doors swinging open against their walls and closing back into their frames, rifle casings landing and resting on the carpet beside the bed, no console errors. **Not seen:** doors opened by guards, the hinge choice on every door, casings on stairs or the garage ramps, frame time.

- **Tipping chairs and stools** (owner asked, 2026-11-12; `src/furniture-tip.js`, tested in `test/furniture-tip.test.js`; tuning in `tipping`): dining, desk and office chairs and bar stools collect a push from hits (bullet 0.35, sniper 0.7, shotgun pellet 0.2, melee 1.2, blast 2) and tip over at 1, away from the hit: a rifle needs three hits, one shotgun shot or one strike does it. A tipped piece stops blocking movement and shots (`activeProps`, `propBox`), hides only below 0.45 m, makes a 6 m noise for guards, and is reported as disturbed furniture like a broken piece; caches see it through the broken-furniture count. It falls over 0.45 s about its floor edge (`applyTips` in `src/scene.js`), with a little dust and a wooden clatter. The "Breakable furniture" rule switches it off. Seen in Chrome: a dining chair lying on its back. **Not seen:** in play, a guard reacting to one.

### 6.3 Movement feel

Start from: `movePlayer` in `src/simulation.js` (do not change collision), the camera and weapon bob in `draw()` in `src/scene.js`, and floor finishes from `surfaceAt` in `src/surface-plan.js` for footstep surfaces.

- Acceleration and deceleration, subtle head bob and landing dip, lean, footstep timing tied to speed and surface.
- Mantling over low cover is a gameplay change: **Propose first**.

**Built (2026-11-12), awaiting owner check.** Owner chose a pronounced feel, strafe roll, and a placeholder footstep sound; mantling is a separate proposal.
- **Where it lives:** `src/player-motion.js` (pure, tested in `test/player-motion.test.js`). All tuning numbers are in its `motion` table. `main.js` shapes the held movement through it before `stepMission`, then asks it for footstep events and the camera offset. The only change in the simulation is that `stepMission` multiplies speed by `input.pace` (default 1), so collision and every existing test are unchanged.
- **Acceleration:** 0.15 s to full speed, 0.10 s to stop; direction is kept while slowing, a reversal passes through a stop, a wall zeroes the speed and a slide along it keeps part of it. Frozen (no motion) in cover and when not active.
- **Camera** (drawn only, first person, never in cover): vertical bob per footfall (walk 2.5 cm, run 4 cm, crouch 1.2 cm, creep 0.6 cm), sideways sway, strafe roll of about 1.2 degrees, landing dip up to 12 cm over 0.25 s. Driven by distance, so it stops when you stop. The held weapon bobs on the same phase. Shots and aim still use the true eye position.
- **Footsteps:** a `footstep` event per stride (walk 1.6 m, run 2.2 m, crouch and creep 1.0 m) with floor type (from `surfaceAt`, or `stairs`, `outdoor`, `floor`), gait and foot; landings add `landing: true`. Guards do not react to them yet (that would be a gameplay change). `scene.eventEffect` ignores them. `audio.step()` in `src/audio.js` plays a placeholder filtered-noise tick, a different tone per floor type; step 6.4 replaces it.
- **Settings:** View bob (0 to 1.5, default 1), Movement smoothing (on), Footstep sounds (on).
- Seen in Chrome: the game starts, walks and opens settings with no console errors, and the three settings show. **Not seen or felt:** the bob, roll and acceleration themselves (the automation browser runs at about one frame a second), the placeholder sound, and frame time.

### 6.4 Sound

Start from: `createGunAudio()` in `src/audio.js` (synthesized gunfire), the noise events guards react to in `src/guard-ai.js`, and `segmentClear` in `src/combat.js` for muffling. Audio must stay optional: autoplay limits must never block play (see `lessons_learned.md`, section 8).

- Grow `src/audio.js` into a synthesized sound set: distinct weapon reports, suppressed variants, reloads, casings on each floor type, footsteps per surface for player and guards, doors, glass, impacts, explosions, guard radio chatter.
- A mix bus with a compressor, positional sound, room reverb sized from the current room, and muffling through walls using the existing obstruction checks.
- Sound matters to play here: what the player hears should match what guards are deemed to have heard.

**Stage plan (owner, 2026-11-12):** shared hearing yes (guards use the same model as the speakers, behind a rule); no music, ambience only. Built in three stages, one per turn, so the owner can listen and commit between them.
- **A. Engine, guns and footsteps.** Built, below.
- **B. Handling and the house.** Reload, draw and dry-fire sounds timed to 5.3; casing tinkles from 6.2 landings (`takeLandings()`); bullet impact sounds by material (6.1 bursts); doors, locks, pick gun, door breaks; glass, breaches, furniture; explosions; flashbang ringing with the mix dulled while `state.flashUntil` runs; Molotov whoosh and fire crackle.
- **C. Guards and atmosphere.** Guard footsteps and their reload and jam events, radio squelch and garble on reports, room tone, wind, birds by day and crickets at night, rain; Effects and Ambience volume sliders in Settings.

**Built, stage A (2026-11-12), awaiting owner check.**
- **Where it lives:** `src/sound-plan.js` (pure, tested in `test/sound-plan.test.js`) holds the hearing model, room reverb choice and every sound recipe (`gunSounds`, `suppressed`, `subsonic`, `stepSounds`, `stepLoudness`, `occlusion`, `reverbs`). `src/audio.js` is the engine: shared noise buffer, voices with a muffle filter and an HRTF panner, weapons, effects and steps buses, a limiter, four generated reverbs, and a 40-voice cap.
- **Shared hearing:** `hearing()` gives the level of a sound where someone listens: 20·log10(reach / distance) minus what is in the way. In open air it matches the old alert radii exactly. Each wall counts once (a hole through its skins lets sound pass), and walls, doors, glass and floors cut the reach (partition about ×0.8, outside wall ×0.63, floor ×0.6, closed door ×0.84, glass ×0.9) and dull the sound. The first values (up to 20 dB a wall) made a rifle inaudible through one outside wall at 10 m and failed an existing alert test; the gentler values keep gunfire loud and make walls matter for suppressed shots and quiet tools. Every `alertGuards` call now passes the map; rule **Guards hear through walls realistically** (Guards group, on by default) switches back to the straight-line radius. No existing test changed.
- **Sounds:** a layered report per weapon (crack, body, falling thump, tail, action click), suppressed and subsonic variants, guard gunfire placed where it happens and heard through the same model, and footsteps per floor finish and pace (tap, knock, grit) replacing the 6.3 placeholder. The listener follows the camera; the reverb follows the size of the room the player is in. The Gunfire volume rule scales the weapons bus.
- **Checked in Chrome:** the audio context runs after a click, every weapon, suppressed variant, guard shot and footstep surface plays with no errors, and a mission runs with the listener updating. **Not heard:** Claude cannot listen, so the sound itself, its balance and its direction are unchecked. Not tried in play: guards reacting to a suppressed shot through walls.

**Built, stage B (2026-11-12), awaiting owner check.**
- **Recipes:** `effectSounds` in `src/sound-plan.js`, 41 of them, each a list of noise and tone layers; the engine plays any of them with `audio.effect(name, { position, heard })`. `speakerReach` (3) lets the speakers hear a sound fade out at three times the distance a guard would notice it, so a grenade is heard across the house even where no guard reacts.
- **Weapon handling:** `handlingCues()` turns the 5.3 timings into cues: magazine out, in and charging handle; one shell click per missing round then the pump; minigun box swap; the pump and bolt after each shotgun and sniper shot; a holster rustle when a switch starts and a draw when the new item rises; an empty click when the trigger is pulled on an empty gun (at most every 0.3 s).
- **The house:** door open (latch and creak) and close (thud and latch) for anyone, a rattle on a locked door, a crash when one breaks; glass shatter; drywall and timber breaches; furniture breaks by material (wood, fabric, metal, ceramic, masonry); casing tinkles from the 6.2 landings, brass ringing on hard floors and dull on carpet and grass, shotgun hulls a plastic tock; debris ticks; the first bullet impact of each pellet by the 6.1 effect class.
- **Big moments:** blast (deep boom, rumble, debris patter), flashbang bang, and when the player is flashed a ringing tone with the whole mix dulled for about 3.5 s; Molotov whoosh, then a looping roar and random pops for as long as each fire burns.
- **Checked in Chrome:** every recipe, near and far, the deafening and a fire loop play with no errors; a mission runs through a switch, reload and interact with no errors. **Not heard**, and not tried in play: a real firefight, guards opening doors, explosions.

**Built, stage C (2026-11-12), awaiting owner check.**
- **Guards:** a footstep every stride for each moving guard (`guardStep()` in `src/sound-plan.js`, walk or run from their speed, surface from the room plan), heard through the shared model at 1.4 times the player's footstep reach; their reload and jam events; radio chatter (squelch, about a second of garbled speech-band bursts, closing squelch) from a guard whenever they transmit (`guard.lastRadio`). Guard reload and jam events no longer draw the old orange placeholder sphere.
- **Ambience** (`ambience` and `ambienceMix()`): a low room tone indoors; wind that breathes slowly, quieter inside; birds by day, fewer at dusk, crickets at night, placed around the listener and dulled when heard from inside; rain when it rains, a dull roof patter indoors (and no birds in the rain). On its own Ambience bus.
- **Settings:** Effects volume (effects and footsteps, default 1) and Ambience volume (default 0.8) in Audio, next to Master. Gunfire stays on the Gunfire volume rule.
- **Checked in Chrome:** the ambience beds and calls by day and at night in the rain, radio, guard reload and jam and a guard footstep play with no errors; a mission with patrolling guards runs with no errors; both sliders show in Settings. **Not heard.**

### 6.5 Destructible furniture

The owner asked on 2026-11-12 for furniture that can be destroyed. Today every piece in `map.props` is one indestructible collision box. Shots stop dead at it: `traceShot` in `src/weapons.js` leaves `resistance` at Infinity for props. Blasts and tools never damage it.

**Where furniture is read.** Every one of these must respect a broken piece, or the game will disagree with what is drawn:
- **Shots:** `traceShot` in `src/weapons.js`, and `consider(..., 'prop')` in `src/equipment.js` for tool strikes and throws.
- **Movement and standing:** `obstacles` and `playerSupport` in `src/simulation.js`. Players can stand on furniture tops.
- **Guards:** the walking grid in `src/navigation.js`. Its cache `signature` must change when a piece breaks. Also cover and concealment in `src/guard-tactics.js`.
- **The player:** cover in `src/player-cover.js` (its signature uses `map.props.length`), and window landings in `src/window-traversal.js`.
- **Ragdolls:** contacts in `src/npc-body.js`.
- **Lighting:** contact shading in `src/contact-shading.js`, and the rebake trigger in `src/light-rebake.js` / `src/scene-lighting.js`.
- **Drawing:** kit pieces are drawn by `furnitureMeshes` and batched into instanced meshes by `batchFurnitureMeshes` (`src/furniture-mesh.js`). The legacy `table`, `crate`, `planter` and `bed` kinds are drawn in `src/scene.js`. Hiding one broken piece inside a batch needs per-instance visibility, like the wall pieces (convention 3).

**Owner's answers (2026-11-12).** The proposal stage is done. Build from these, and expect the owner to tune the numbers afterwards.
1. **What breaks: lean toward more, not less.** Almost everything breaks, including TVs, mirrors, rugs, bathroom fixtures, benches and end tables. Only counters and kitchen appliances stay unbreakable: `cabinets`, `island`, `barCounter` and `fridge` in `src/furniture.js`.
   - Laundry machines, the furnace, the water heater and the fireplace are not kitchen appliances, so they break, with high health.
   - The drawn-only brick `arch` is part of the walls and stays.
   - TVs, mirrors, rugs, the yoga mat and ceiling fans are drawn-only `map.decor`, with no collision. Breaking them changes only the drawing: they need their own health in the mission state, hit by the same shots and blasts.
2. **Soft furniture never stops bullets,** even intact: sofas, armchairs, beds, the bench cushions and similar pieces. It is concealment, not cover. It still blocks movement and sight until broken.
3. **What is left is low debris** on the piece's footprint, about 0.9 m high. The player and guards can both crouch behind it. It is **concealment only**:
   - it blocks sight below its top, the way the planters' foliage does in `src/guard-tactics.js` and `src/player-cover.js`;
   - it does not stop bullets or blasts;
   - it does not block movement, so it can be walked through, which is what opens routes (answer 5).
4. **Damage by source, fastest first:**
   - explosions;
   - fire (Molotov);
   - shotguns;
   - pistols and rifles, which "poke holes but are surprisingly slow";
   - the axe and crowbar, the slowest against anything but walls.

   Bullet holes are a visual (decals, step 6.1). Until 6.1 exists, show damage some other way, for example darkening as doors do.
5. **Broken furniture opens routes.** Debris is no longer collision, so the walking grid rebuilds and guards path through it.

**Build:**
- Keep `map.props` and `map.decor` unchanged; they are shared map data. Put damage in the mission state, as doors do: `state.propHealth[i]` and `state.decorHealth[i]`, reset on each deployment.
- Add one helper in `src/world.js`, for example `propIntact(state, index)` and `propBox(state, map, index)`, which returns the full box, the debris box or nothing. Use it everywhere listed above.
- **One tuning table** in `src/furniture.js`, so the owner can tune from one place:
  - each kind's class: `soft`, `wood`, `heavy`, `fixture`, `glass` (TV, mirror) or `unbreakable`;
  - health per class, scaled by the piece's size;
  - per-class multipliers for each damage source;
  - whether bullets pass through, with a penetration cost.
- Consider a sandbox rule "Furniture durability" next to "Door durability" in `src/rules.js`. The owner expects to tweak.
- Reuse the door pattern in `src/doors.js` for damage, the break event and guard discovery. Guards already radio about damaged walls, doors and windows.

**Tests:**
- A shot stops at an intact `wood` or `heavy` piece, and passes through an intact `soft` piece and through debris.
- Debris hides a crouched player from a guard, and the player can walk through it.
- The order of damage sources holds for one piece: a blast breaks it fastest, then fire, the shotgun, the rifle and pistol, and the axe and crowbar.
- Counters and kitchen appliances never break.
- Cover turns into concealment when its piece breaks, for both the player and guards.
- The walking grid rebuilds after a break.
- `map.props` and `map.decor` are unchanged, and a new deployment restores every piece.
- Furniture must stay identical on the courtyard, long house and lodge unless the owner says otherwise. Their legacy `table`, `crate` and `planter` props are part of other tests.

**Built (2026-11-12), awaiting owner check.**
- **Tuning:** one table, `durability` at the end of `src/furniture.js`: class of each kind, health per class, damage per source, class multipliers, bullet stopping, debris height. Sandbox rules "Breakable furniture" and "Furniture durability" (25 to 400 %) are in `src/rules.js`.
- **Logic:** `src/furniture-damage.js` (`damageProp`, `damageDecor`, health in `state.propHealth` / `state.decorHealth`, reset each deployment). Helpers in `src/world.js`: `propBox(state, map, i, use)` with use `solid`, `sight` or `bullet`, and `activeProps(state, map)`. `damageCount` now includes broken props, so the walking grid, cover cache, ragdoll sleep and contact shading refresh by themselves.
- **Readers switched:** shots and tool strikes, blasts, fire, movement, standing, the walking grid, guard and player cover, guard shots, window landings, ragdolls and contact shading. Guards treat smashed furniture as damage evidence.
- **Drawing:** a broken piece is hidden inside its instanced batch, damage darkens it, and a low pile stands in its place (`syncFurniture` in `src/scene.js`). Seen on screen in the interior preview: hiding, darkening and piles. Not seen: pieces drawn as single meshes (glass, fixtures, lamps) do not darken, they only vanish.
- **Choices to confirm:**
  - Only kit furniture breaks. The legacy `planter`, `table` and `crate` props stay solid on every map, including the Martelli planters outside.
  - Axe and crowbar now strike furniture in front of them, so a wall behind a table is out of reach until the table breaks.
  - Current times to break a dresser, from the test: blast instant, fire 1.4 s, shotgun 2.4 s, rifle 5 s, pistol 18 s, axe 46 s, crowbar 64 s. Likely too slow for the axe and crowbar. Tune the `sources` and `raw` numbers.
  - Soft furniture (sofas, beds, armchairs, benches, rugs, mats) and the player: a guard's shot passes through a sofa you hide behind, and the HUD says CONCEALMENT.
  - No sound or bullet-hole decals yet (6.1 and 6.4).

**Done when:** almost everything in Martelli breaks in the owner's order of damage sources, debris gives crouch-height concealment, what is drawn always matches what collides, and the tests above pass. Knocking light furniture over (6.2) is separate; this step only breaks it.

Done when (phase): a firefight in the great room leaves marks, debris and brass, and can be followed by ear.

---

## Phase 7: Interface and menus

### 7.1 Interface foundation — Propose first

Start from: `src/style.css`, the HUD markup built in `src/main.js`, and the dialogs in `src/menus.js`. There is no UI framework; keep it that way.

- A small design system in `src/style.css`: one type scale, colour tokens, spacing, button and panel styles, all sized relative to the window so the layout holds from 1280×720 to 4K. Icons as inline SVG.
- Propose with a static mock of the HUD and one menu before converting anything.

### 7.2 In-mission HUD

**Rebuilt 2026-12-22;** see step 1 of effort 6 in [IMPROVEMENT_PLAN.md](IMPROVEMENT_PLAN.md). What follows describes the version before it.

**Built (2026-11-12, with 7.3 and 7.4).** The HUD markup is rebuilt in `src/main.js` and styled in the new `src/ui.css`. Pure rules live in `src/hud-model.js` (tested in `test/hud-model.test.js`).
- Compass strip and heading readout, objective line, guard alert state (undetected, suspicious, searching, hunted), compact health with status and stance, weapon and ammo, vision and funds, door and window prompts from `nearbyInteraction`, a damage arrow, and the existing radio line.
- The damage arrow needs a hit source. `damagePlayer` in `src/combat.js` takes an optional source and guard shots pass theirs; blasts and fire pass none, so they show no arrow. Nothing else about damage changed.
- Controls hints are generated from the current key bindings.
- Clusters scale with the window (`--hud-auto`) and the HUD scale setting. Minimal mode keeps health, ammo and the alert state.
- Seen in Chrome at 1280×760: the HUD in play, the pause screen. Not seen: the damage arrow, minimal mode, HUD scale at other sizes, narrow windows.

- Rebuild the HUD on the new system: health and stance, weapon and ammunition, equipment, objective and compass, guard-alert state, interaction prompts, hit and damage-direction feedback, radio intercepts.
- A minimal mode and a HUD scale setting.

### 7.3 Settings screen

**Built (2026-11-12).** The side panel is gone; **Settings** in the top bar and on the main and pause screens opens a tabbed dialog (`src/settings-menu.js`).
- **Graphics:** the existing preset, performance and exposure controls. **Game:** the existing rules, preset, import and export. **Audio:** master volume. **Controls:** sensitivity, invert, and a key table. **Interface:** HUD scale, minimal HUD, crosshair style, control hints.
- `src/settings.js` holds the schema, validation, saving and key bindings, with conflict detection that refuses a taken key and names its owner (`test/settings.test.js`). Tab and Esc are fixed.
- The key handler in `main.js` now reads the bindings. Movement still also answers to the arrow keys.
- **Not built:** music and radio volume sliders (those sounds do not exist yet; see 6.4) and a separate effects volume (gunfire volume stays a Game rule).
- **Added later (2026-11-12, owner request):** slots 6, 7 and 8 equip the grenade, flashbang and det cord (`weapon6` to `weapon8` in `src/settings.js`, rebindable; older saved bindings gain them on their default keys). The mouse wheel cycles the eight slots in first person, skipping anything not carried or used up. While aiming the sniper, the wheel still zooms the scope. The slot order and `cycleEquipped` live in `src/kit.js` (`test/kit-equipment.test.js`). Tried in play in Chrome: keys 6, 7, 8 and 1, and the wheel in both directions.
- Seen in Chrome: all five tabs, rebinding with a refused conflict and an accepted key saved to storage (reset afterwards).

- Tabbed settings: Graphics (preset plus individual toggles from Phase 1), Audio (master, effects, music, radio), Controls (sensitivity, invert, key bindings with conflict detection), Interface (HUD scale, crosshair, hints), Game (the existing sandbox rules, with import and export kept).

### 7.4 Loading, briefing, planning and debrief screens

**Built (2026-11-12).** `src/screens.js` provides the main menu, briefing, pause, debrief and loading screens, wired in `main.js`.
- **Flow:** menu, briefing (floor plan drawn by `src/plan-view.js`, objective, entry, guards, conditions, kit, floor tabs), optional Loadout & planning (the existing kit dialog, unchanged), then Deploy with a staged loading screen (structure, guards and gear, light capture).
- **Pause:** P, window blur or releasing the mouse opens the pause screen: Resume, Inventory & kit, Settings, Abort mission.
- **Debrief:** time, shots, guards down, worst alert, and a timeline built by `src/debrief.js` from state changes (`test/ui-models.test.js`).
- Seen in Chrome: menu, briefing on the courtyard and Martelli plans, the loading stages, pause, and the debrief with test data. The loading screen is nearly instant outside the throttled automation browser, so it may flash by.
- Not done: restyling the kit dialog itself, and a real end-of-mission debrief was not reached in the browser.

- A staged loading screen that names what is being built, as the reference does.
- Main menu, mission briefing with the floor plan, the loadout and planning screen restyled (`src/menus.js`), pause menu, and an after-action debrief with timeline and statistics.

Done when (phase): a new player can go from the main menu through briefing, loadout, mission and debrief without touching the side panel.

---

## Phase 8: Compound-assault game loop (design questions)

Not polish, but the plan's destination. These need the owner's decisions before any work, and can be discussed at any time in parallel with the phases above:

- Is the player one operator or a team that is given orders? **Decided 2026-12-21: eventually both, one operator first.** One teammate is built, awaiting the owner's check.
- Does planning mean drawing routes and timings on the floor plan before deployment, or choosing entry point and kit as now?
- Objectives beyond retrieval: hostage rescue, arrest, clear, defuse?
- Scoring and failure: time, noise, casualties, rules of engagement?
- More compounds, or one deep one (Martelli)?

## Risks to watch

- **Destruction versus baked lighting and trim.** Every baked or decorative layer must react to pieces being removed. Design for it in 2.1 and 4.1 rather than patching later.
- **Draw calls.** Structure is drawn in a few instanced batches today. Textured furniture, trim and fittings can multiply that; batch by material and measure each step.
- **Special views.** Night vision, thermal, the scope, and the tactical and overhead cameras each need checking after every rendering change.
- **Test routes.** Walking-route and window-count tests encode the current layout. Change them on purpose, never to make a failure go away.
- **Bundle size.** The build already warns about chunk size. Post-processing add-ons grow it; consider splitting preview pages and loading heavy modules after the menu appears.
