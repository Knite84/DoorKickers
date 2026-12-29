# Door Kickers | Performance on lower-spec PCs

Implementation specification • 24 December 2026 • inspected at Git d32d678

## 1. Assignment for the implementing agent

Make first-person missions playable on more WebGL2 PCs while preserving gameplay and the art already built. Start at phase 0. Work in order. Finish all unconditional phases. Run the experiments only when their entry conditions are met. Record a decision for every phase. Keep working through independent tasks when hardware evidence is missing. Do not declare a target achieved without measurements.

**Proposed release target.** On a real Windows laptop or desktop using integrated graphics, at 1920 × 1080 CSS pixels, device pixel ratio (DPR) 1, 60 Hz, plugged in, aim for sustained 30 FPS in Fenwick House and Harlow with eight guards. Use Performance defaults for the primary result. Also compare Medium with automatic resolution targeting 30 to preserve more detail. Treat 60 FPS as a stretch goal. The owner has not specified a minimum GPU or provided a baseline. These targets are engineering decisions, not measured results or minimum system requirements.

**Pass per 60-second measured run** requires at least 29.5 drawn FPS, p95 interval ≤ 36 ms, p99 ≤ 50.5 ms and at most one interval over 100 ms. Require all three runs for each primary scene. At 60 FPS use 59 FPS, 18 ms, 34 ms and the same hitch limit. Report missed targets honestly. A 30 FPS target controls quality, never caps the frame rate.

**Preserve these behaviors**

- Keep the existing default Medium and existing Low, Medium and High appearances at fixed scale. No silent hardware detection or switching presets. Never change the selected preset during play.
- Preserve the 1/60 s simulation step, 50 ms input delta clamp, interpolation, time progression, input, aiming, reloads, melee contact, AI decisions, paths, audio cues, visibility rules, damage, scoring, difficulty and guard count. Do not slow the simulation to make FPS look better. Log lost wall time from the clamp separately.
- Preserve the hands, weapons, NPCs, furnishings, room finishes and destructibility. No permanent removal of a floor, roof, furniture, tree, guard or room based on player location. Windows, sightlines through holes and stairwells matter.
- Keep WebGL2, Three.js and Vite. No engine migration, new dependencies, external services or remote telemetry. Keep the game playable without GPU timing support. Never edit dist, node_modules, stored player records or reference images.
- Use separate reviewable diffs per phase. Preserve unrelated work. No push or deployment. Keep benchmark-only controls out of the shipped client.

## 2. Locate the relevant code first

Read the current revision. Use the symbols below if lines have moved. Record deviations in docs/PERFORMANCE_RESULTS.md. Check git status --short and git rev-parse HEAD. Read package.json, lessons_learned.md section 8, docs/HANDOFF.md and the current graphics tests. Use Node 22.12+ compatible with the lockfile. Use the existing installation when available.

| Location | Current behavior and consequence |
|---|---|
| src/graphics.js | stealth-graphics-v1 stores preset, showStats and exposure. Low uses 0.65 scale, 1024 shadows, no context AA or post. Medium uses 0.85, 1536, context AA, bloom and SMAA. High uses 1, 2048 and adds GTAO. |
| src/main.js | #graphics-panel, initialAntialias, scenePreset(), scene creation on boot and deployment, prepareScene(), worthDrawing(now), frame(now), resetStats(). Current stats count callbacks even during skipped draws. worthDrawing has side effects. Call it once. |
| src/steady.js | createClock, remember and drawBetween temporarily interpolate presentation. Never retain interpolated actor positions in gameplay caches. |
| src/scene.js | createScene, resize, setGraphics, draw, prepare, renderStats, reset and dispose. Current ratio is min(DPR, 2) × preset.resolution. At DPR 2 even Low draws 1.3 pixels per CSS axis. 1920 × 1080 CSS becomes 2496 × 1404. A 1280 × 720 limit cuts this pixel count by about 74%. This is pixel arithmetic, not a predicted FPS gain. |
| src/scene-post.js | Only normal first person with effects uses the composer. Direct views and composer views need matching counters. ContactShadowPass temporarily overrides shadow updates. Disabled passes are still constructed today. |
| src/scene-shadows.js, src/scene-lighting.js, src/light-rebake.js | Distinguish the real-time directional shadow map from baked light, contact shading, fixture changes and gameplay lighting. Only the first belongs to the shadow switch. |
| src/scene-batches.js, src/surface-materials.js | Existing batching already saves draw calls. Wall meshes have per-instance colors and sometimes surfaceOutward. Furniture BatchedMesh does its own per-shape culling. Do not turn on global culling blindly. |
| src/spatial.js, src/destruction.js | damageCount caches by elapsed time and piece-array identity and includes props. It cannot prove the same pieces are visible. Direct damage and unsupported collapse both change hp. |
| scripts/play-check.mjs, scripts/score/chrome.mjs | Reuse local Chrome launch, isolated profile, Vite transform and deployment sequence. Headless GPU flags do not prove hardware acceleration. |

## 3. Phase 0 — establish reproducible evidence

1. Add scripts/perf-check.mjs and package script "perf-check" running node scripts/perf-check.mjs. Add a benchmark-only Vite transform patterned on play-check. Bind to loopback only. Use a fresh temporary profile and clean up Chrome, server and profile in finally. Never overwrite an existing run directory. Write raw output under ignored local perf-results/. Commit only the small scenario definitions and a summarized results document.
2. Accept --preset Low|Medium|High|Performance, --target off|30|60, --scenario all|exterior|interior|breach|rain|control, --runs positiveInteger, --seconds positiveInteger, --label safeName. Reject invalid values. Defaults Medium, off, all, 3, 60, baseline. Initially support existing presets and off. Add new options with their implementation. Set storage before page startup to get the correct context AA. Verify actual CSS size, DPR, drawing buffer and applied settings. Do not assume window size equals viewport. Set viewport using the existing Chrome debugging connection.
3. Use real custom mission deployment with default rifle, eight guards, god mode for repeatability, default rules otherwise, day and clear unless specified. Use isolated benchmark state. Record map ID, actual loadout, spawn, guard count, weather, time, fixture seed and rules. Use fixed seed 12345 in the harness for repeatable setup. Do not modify production randomness. Separate visual randomness from simulation in deterministic comparisons. Save initial placements to detect drift.
4. Build a fixture file containing numeric player positions, elevations, yaw, pitch and actions. Select positions from current map definitions and existing preview views. Verify each in-game with a screenshot and valid player support and clearance. Commit these exact values before collecting baseline. Reuse the same fixture across revisions. Fail if any anchor is invalid. Do not guess coordinates or silently fall back to spawn.

| Scenario | Required camera and activity |
|---|---|
| exterior | Fenwick House driveway facing most of the house and foliage. Sweep yaw ±45° sinusoidally every 10 s. |
| interior | Harlow furnished main floor with a window and doorway visible. Same sweep. |
| breach | Fenwick House interior facing a destructible partition. At seconds 5, 20 and 35 fire a one-second burst into distinct intact portions using legal equipment and normal damage paths. Schedule legal reloads as required. Verify newly broken pieces at each event. Record counts. |
| rain | Repeat exterior at dusk in rain. Record actual active weather. |
| control | Courtyard spawn facing building, same sweep, to catch overhead on small maps. |

5. For sweeps use initialYaw + π/4 × sin(2π × measuredSeconds / 10), fixed pitch, no player translation. For breach use recorded aim points. Keep mission live. Drive inputs at simulation ticks and camera sweep from elapsed wall time. Reject runs that end early, pause, lose focus, resize unexpectedly or fail their scripted actions. Keep raw invalid runs with reasons. Do not discard slow frames. Separately walk stairs and doorways manually for visual checks.
6. Wait for preparation and initial light capture to finish. Warm up for 10 seconds with no damage. Reset counters only, then collect 60 seconds including all scale changes and stalls. Report cold start to first playable frame separately. Do not exclude compilation stalls during action. Record browser, OS, CPU, GPU, driver if available, RAM, power, display refresh, acceleration status, revision, viewport, DPR and harness version. Label unknown fields. Flag SwiftShader and other software rendering as diagnostic only.
7. Keep the measurement-only revision as the comparison baseline. Use the same instrumentation in A and B. Compare on the same computer in alternating order A/B, B/A, A/B. Use the median of three per-run values for comparisons. Repeat if the spread of p95 exceeds 10% of its median. If still unstable, report inconclusive. Do not infer GPU performance from CPU throttling, draw counts or the developer's dedicated GPU.
8. Run npm test, npm run build and npm run play-check on baseline and after each integrated phase. Document existing failures separately. Use npm run perf-check -- --preset Medium --target off --label before-medium and repeat for Low. Include High for post-processing changes. Keep identical commands with unique labels after changes.

## 4. Phase 1 — measure rendered frames correctly

Create src/performance-stats.js with a pure accumulator and an optional WebGL timer adapter. Use an injectable monotonic clock for tests. Keep the existing Show performance switch. Collect detailed timings only while visible or benchmarking. Automatic scale needs only frame intervals and inexpensive CPU timing. Avoid object allocation per frame in the normal path.

- In frame(now) record raw callback time before the clamp. Time the full fixed-step loop, count steps, time drawBetween including scene.draw, and measure total JS callback work through HUD completion with performance.now(). Include remaining work as other CPU time. CPU submission may include driver waits. It is not GPU execution time.
- Count a draw only after an actual successful renderer.render or post.draw. Exclude prepareOnly, covered screens and skipped callbacks. Use differences between consecutive drawn callback timestamps. First draw seeds the clock. FPS = 1000 × interval count / sum of intervals. Use nearest-rank percentiles sorted ascending at index ceil(p × n) − 1. Empty samples display a dash. Track intervals >50 and >100 ms and sum max(0, rawDeltaMs − 50) for active callbacks.
- Update the readout every 500 ms using the last two seconds of samples. Keep the full run for exports. Include FPS, median and p95 frame ms, simulation ms, scene submission ms, total JS ms, GPU ms or unavailable, draw calls, triangles, actual buffer dimensions, effective ratio, target and active shadow mode. Label CPU/GPU numbers as separate overlapping measures. Use compact wrapping and pointer-events none. Avoid covering the reticle. Stop showing stale gameplay samples when paused.
- Move renderer.info.reset and autoReset handling to one wrapper around both render paths in scene.js. Save and restore previous autoReset in finally. Remove nested resets from scene-post.js. Snapshot calls and triangles before restoring. Include shadow and post passes once. Distinguish submitted triangles from visible pixels. Do not count shader preparation.
- Query EXT_disjoint_timer_query_webgl2 once per context. If available, time only the final render path with TIME_ELAPSED_EXT. Use at most four pending queries. Poll availability on later frames without blocking. Skip when busy or another elapsed query is active. Read only completed results, divide nanoseconds by 1e6. On GPU_DISJOINT_EXT discard all outstanding samples. End active queries in finally. Delete completed and abandoned queries on reset and disposal when context is valid. Reacquire on restoration. Never call gl.finish, force readback or wait in a loop. Unsupported, disjoint or missing results mean unavailable, never zero.
- Reset interval history on mission, preset, visibility or view transitions and after returning from menus. Keep benchmark data across automatic resolution adjustments. Benchmark capture must flag interruptions instead of quietly erasing them. Store a per-frame record with elapsed ms, interval, steps, CPU segments, optional GPU result keyed to submitted frame ID, calls, triangles, dimensions and change events. Write JSON plus summary CSV after measurement.
- Acceptance examples. Draw timestamps 0, 16, 50, 100 give intervals 16, 34, 50, 30 FPS and p95 50 ms. Extra skipped callbacks do not increase FPS. With no timer extension everything else works. With stats and Auto off no timer queries or per-frame formatting occur.

**Classify before tuning.** On the same scene, temporarily force 70% of the original linear scale, leaving shadows and all other settings fixed. Verify approximately 49% of the pixels. A ≥15% p95 improvement suggests pixel cost. If improvement is <5% and simulation or scene CPU consumes ≥50% of the frame budget, inspect that CPU segment. Otherwise mark mixed or unknown. Repeat with only shadows disabled. At refresh cap compare GPU time or CPU work instead of inferring a bottleneck from flat FPS. Never add CPU and GPU durations.

## 5. Phase 2 — independent graphics controls

Implement in src/graphics.js, src/main.js, src/scene.js, src/scene-post.js and the existing settings styles. Keep a single resolver shared by boot, map replacement, live changes and reset. Add tests in test/graphics-performance.test.js. Inspect existing exact-object assertions and preserve their original coverage.

| Preset | Base scale | Maximum buffer width × height | Sun shadow | Context AA | Bloom | SMAA | GTAO | Rain density | Cosmetic particles |
|---|---:|---|---|---|---|---|---|---|---|
| Performance | 0.65 | 1280 × 720 | Off | Off | Off | Off | Off | Half | Half |
| Low | 0.65 | Display | 1024 | Off | Off | Off | Off | Full | Full |
| Medium | 0.85 | Display | 1536 | On | On | On | Off | Full | Full |
| High | 1 | Display | 2048 | On | On | On | On | Full | Full |

Display means retain the current DPR cap of 2. Maximum dimensions are ceilings, never requests to upscale. At 1080p DPR 1, Performance initially renders 1248 × 702, exactly like Low. Its savings there come from shadows and cosmetic work. At 4K or high DPR the ceiling matters.

### Settings contract

1. Keep storage key stealth-graphics-v1 and existing fields. Add targetFps as numeric 0, 30 or 60, default 0. Add overrides as a plain object. Allowed fields are maxBuffer (display, 720p, 900p, 1080p), shadowSize (0, 512, 1024, 1536, 2048), bloom, smaa and occlusion (booleans), rain and particles (full or half). The respective ceilings are unlimited, 1280 × 720, 1600 × 900 and 1920 × 1080. Missing field means inherit. Drop unknown keys, arrays, nulls and invalid values independently. Preserve valid old preset, exposure and stats. Never store current dynamic scale. Storage errors must leave an operational in-memory session.
2. Place Performance first in the selector but explicitly select saved value or Medium. Add Automatic resolution with Off, Target 30 FPS, Target 60 FPS. Include a collapsible Advanced section with Maximum render size, Sun shadows, Bloom, Edge smoothing (SMAA), Ambient occlusion, Rain density and Impact particles. First option in each is Preset with resolved default shown. Show an explicit Off for shadows and each boolean. Use accessible labels, keyboard controls and existing styling. Ensure scrolling at 1280 × 720. Explain that automatic resolution can soften the 3D image. Keep DOM HUD text at native size.
3. Changing preset clears overrides, preserves targetFps, exposure and stats. Explain this beside the selector. Reset graphics overrides clears overrides and turns Auto off while retaining preset, exposure and stats. Apply and save once per change. Effects inherit independently. Do not make a new preset named Custom. Do not confuse SMAA with context antialiasing.
4. Preserve initialAntialias across scene recreation on the same canvas. Compare requested context AA with the original selection for the existing reload notice. No forced reload. All other settings apply immediately. Report actual context AA in benchmark metadata. Preserve the kit preview's independent renderer.
5. In setGraphics, off means disable renderer.shadowMap.enabled and sun.castShadow together. Release prior shadow targets, clear references and skip size tuning while off, including sun-direction updates. Never set a zero-sized shadow map. On enabling, restore casting, positive map size, fit and tune with current sun, force refresh. Ensure affected materials reselect the correct shader on transitions. Do not disable sun illumination. Preserve contact strength 0.45 with GTAO and 0.75 otherwise. Verify map, thermal, night vision, dusk and power cuts.
6. Resolve usePost from the three effective effect flags. Preserve the existing filmic condition. If all flags are off, dispose the previous composer once and set post to null. Construct only enabled optional passes in the existing Render → GTAO → Bloom → Output → SMAA order. Rebuild once when the effect combination changes, never on ordinary draws. Preserve half-size GTAO, prepare target, special material disposal and shadow update restoration. Resize only on actual buffer changes. Check repeated switches for growing texture counts after warmup.
7. In src/rain.js and scene.js retain identical weather rules, visibility, fog and audio. Half means update and draw the first ceil(N/2) drops of the original distribution. Confirm spatial coverage before using a prefix. Reinitialize resumed drops if necessary. In scene-effects.js halve decorative impact chips and dust spawn counts per burst, rounding up. Keep glass breaks, tactical smoke, flash, fire, tracer, hit feedback, sounds and casing events intact. Do not halve pool capacity while leaving full update loops. Use visual-only random streams where needed so cosmetic changes cannot shift gameplay randomness. If separation cannot be proven, retain full spawning and reduce only decorative drawing, documenting the limitation.
8. Confirm loading old storage, malformed storage, denied storage, changing presets in both directions without reload, restart, switching buildings, reopening settings and full reload. Match original effective defaults exactly for the three existing presets. Ensure combinations like Low + bloom only and High + shadows off work.

## 6. Phase 3 — resolution ceiling and adaptive control

Create src/render-scale.js as pure functions plus a controller. Integrate sizing once in scene.js. Keep controller timing in main.js. Do not call setGraphics for a scale-only change.

### Exact sizing

For a positive CSS rectangle w,h and a valid DPR d, set base = min(d,2) × preset.resolution. Use d = 1 if invalid. Let upper = min(base, capWidth/w, capHeight/h), ignoring absent limits. Let lower = min(upper, max(upper × 0.60, min(960/w, 540/h))). The floor approximates a 960 × 540 fit at 16:9 and never raises the preset. Start at upper. Auto off always uses upper. For zero dimensions defer until valid.

Use one uniform ratio for both axes. Expected buffer is max(1, floor(w × ratio)) by max(1, floor(h × ratio)). Use renderer.setDrawingBufferSize(w,h,ratio) if supported by the installed renderer, or equivalent existing sizing without CSS writes. Avoid duplicate allocations. Use actual canvas dimensions for post targets, rain, particles and reporting. Preserve CSS camera aspect, orthographic bounds, pointer coordinates and crosshair alignment. Handle ResizeObserver, display DPR changes and fullscreen. Recompute limits on real size changes, reset adaptation and clear stale samples. Avoid a resize feedback loop.

| Input | Expected fixed buffer |
|---|---|
| Medium 1920 × 1080 DPR 1, display | 1632 × 918 |
| Low 1920 × 1080 DPR 2, display | 2496 × 1404 |
| Performance 1920 × 1080 DPR 2 | 1280 × 720 |
| Performance 1280 × 720 DPR 1 | 832 × 468, no further reduction |
| High 2560 × 1080 DPR 1, 720p limit | 1280 × 540 |

### Controller state machine

- Only sample real, consecutive, visible, focused, active first-person frames. Suspend during preparation, initial light capture, menus, kit, tactical map, overhead, pause, hidden tab and focus loss. Retain current ratio through temporary interruptions. Clear prior timestamp, windows and streaks. Wait two seconds of eligible play after resumption. Reset to upper for a new mission, preset, target or sizing bounds. Turning Auto off immediately restores upper.
- Budget B = 1000 / targetFps ms. Use raw drawn intervals, never clamped dt. Accumulate non-overlapping windows until elapsed ≥1000 ms with at least five intervals. Use nearest-rank p75. Slow means p75 > 1.10 × B. Fast means p75 < 0.85 × B. Other windows are neutral. On a slow window increment slow streak and clear fast. Reverse for fast. Neutral clears both. A single isolated hitch must not force a change.
- Two consecutive slow windows lower ratio by 0.10 × upper. Five consecutive fast windows raise it by 0.05 × upper. Clamp to [lower,upper]. Quantize by integer steps of 5% of upper to avoid drift, allowing the exact floor. Never resize for identical dimensions. Apply a pending change once before the next eligible draw. Clear streaks and discard the next one second of controller samples after each resize. Keep these frames in the benchmark.
- Refresh lock can prevent fast windows at 60 Hz. After ten consecutive neutral windows at or below 1.03 × B and below upper, probe one upward step. If either of the first two complete windows after cooldown is slow, revert once and block further neutral probes for 30 seconds. Continue ordinary slowdown handling. Clear the probe on interruptions. Do not oscillate every few seconds.
- Avoid reducing detail indefinitely on CPU-limited machines. Compare median frame interval across two slow windows before a decrease with the next two complete windows after cooldown. If still slow and improvement <5% on two consecutive decreases, restore the ratio before those two decreases and hold reductions for 15 seconds. Clear that history when no longer slow, after raising or after interruption. Show "Limited benefit" in stats during the hold. Do not infer CPU saturation from this alone.
- Tests with synthetic time must cover stable 60 Hz at target 60, 45 FPS at target 30, sustained 20 FPS, one 200 ms hitch, exact boundaries, recovery, unsuccessful probe, no-benefit hold, bounds, background gap, zero-size canvas and turning Auto off. Assert exact adjustment counts and dimensions. Log all adjustments with reason and before/after size.

## 7. Phase 4 — reduce repeated CPU work without changing behavior

Always measure this phase. Retain changes using the gates in section 9. Start with the structural display loops in scene.js near wallBatches and trimBatches. They currently skip unchanged matrix writes but still visit each instance. Instrument their combined time and number of entries visited using benchmark-only counters.

1. Extract the current two visibility predicates verbatim into pure functions. Wall visibility includes hp, hiddenRails, slope, tree, open, overview, ceiling, stair and level. Trim follows its owner piece and its own existing rules. Do not unify those predicates. Preserve the initial sentinel 2 in visibility arrays and reset instanceTransform.rotation after rotated trim.
2. Audit all assignments to wallPieces, piece.hp, piece.open and structural placement fields across src, including direct damage, support collapse, explosions, resets and preview helpers. Write a table of mutation sites in the results. If mutations cannot all be tracked, use the safe scan below. Never key solely on elapsed, damageCount, event queue length or number of destroyed pieces.
3. Preferred path when all mutations are traceable. Use a WeakMap keyed by the wallPieces array with a monotonically increasing visual revision. Bump synchronously when a relevant value changes, including indirect collapse in src/destruction.js. A batch of mutations may bump once before control returns to rendering. Cache last array identity, revision, overview and overview floor per scene. On changes perform the original full sync once. On cache hit skip both loops. Force first sync after reset, map recreation and invalidation. Preserve all other per-frame updates, including doors, furniture, lighting, NPCs and effects. Do not skip any simulation step.
4. Safe alternative if mutation coverage is uncertain. Compare hp > 0 and open bits in a single preallocated byte per piece against the preceding draw. Only use this when other structural fields are immutable for the array lifetime. On any difference resync both loops and refresh bits. If placement is mutable, explicitly update affected matrices even if visibility did not change. If safety or savings cannot be demonstrated, keep the original loops.
5. Validate in a diagnostic build by computing original visibility on every draw and comparing every entry with the optimized result. Include damage twice in one tick, collapse, new array with equal broken count, restart, floor switch, stairs, a newly opened hole visible through a window and stable idle. Require zero mismatches. Remove diagnostic work from production.
6. If HUD is a measured hot spot, cache unchanged labels and values before DOM writes in main.js and hud.js. Keep interaction prompts, scope overlay, damage and flash effects responsive. If simulation dominates, profile stepMission, pathfinding, sight and collision individually. First reuse identical pure queries within a proven immutable interval or improve spatial candidate filtering while preserving original candidate order. Keys must include every relevant position, stance and blocker state. Invalidate immediately on actor, door, glass, furniture, lighting or damage changes as applicable. Do not delay guard perception, stagger AI decisions or reuse paths across changed obstacles. If no exact optimization is supported by data, document the profile and stop this branch.
7. For simulation changes compare a fixed-seed, fixed-tick input replay against the original at every tick. Include patrol, detection, pursuit, door opening, damage, reload, arrest and mission end. Compare positions, HP, alert states, target choices, ammo, event order and objectives. Require identical outcomes. Do not compare two uncontrolled real-time playthroughs as deterministic evidence.

## 8. Phase 5 — conditional spatial batching experiment

Enter only if geometry work remains significant after phase 4. Require either wall and trim batches accounting for ≥30% of submitted main-view triangles in a slow scene, or a diagnostic omission of those draws reducing GPU time by ≥15% in a fixed camera. Measure the main camera separately from shadow and GTAO passes. Any omission is strictly a local profiling experiment. Never ship missing geometry. If neither condition holds, record the numbers and skip.

- Keep the current path available to the benchmark as the reference. Add a pure partition helper. Start with structure only. Within each material kind, group by floor(centerX / 12), floor(centerZ / 12) in metres. Use Math.floor for negative coordinates. Keep original global indices in stable order. Leave kinds under 256 instances unsplit. Evaluate 8 m and 16 m only if 12 m helps. Try trim separately after choosing a wall configuration. No new player setting.
- Build one InstancedMesh per nonempty group. Call surfaceShading.dress with that group's exact piece order. Keep colors and surfaceOutward aligned. Never attach different per-instance attributes to one shared geometry. Reuse compatible materials where safe. Keep wallDisplay indexed globally and trimDisplay local to each mesh. Preserve item.piece owner mapping and rotated stair rails.
- Compute a conservative local bounding box and enclosing sphere from full-size transforms of every member before hiding any. Include extents of long pieces crossing cell boundaries and rotated trim. Store bounds on the instance mesh. Enable frustumCulled only after bounds are valid. Never shrink bounds when damage or cutaways hide instances. Use Three's camera-specific culling so off-camera objects can still cast shadows. Never set mesh.visible solely from the first-person frustum. Keep setTrim, reset, preparation and disposal working.
- Compare full rotations at the driveway, windows, stairs, basement, roof line and breached walls. Check overhead, tactical floors, shadows from objects behind the camera, scoped zoom and all five maps. Test negative coordinates, exact boundaries, no duplicates, no missing indices and containment of all eight transformed corners. Fail on popping, missing shadows, changed finish mapping or cutaway errors.
- Accept only with the performance and visual gates below. Select the largest cell size within 2% of the best passing p95. If none pass, remove the experimental path and keep documented measurements. Defer room portals and occlusion queries. Closed doors alone cannot establish invisibility in this game.

## 9. Acceptance, rollback and handoff

### Evidence gates

| Change | Required evidence | If unsuccessful |
|---|---|---|
| Instrumentation | Correct synthetic counts, direct and composer paths, unsupported timer fallback. Stats off and Auto off add ≤2% median JS frame cost or ≤0.10 ms absolute overhead. | Remove always-on measurements, retake baseline. |
| Existing fixed presets | Same settings, camera, lighting and buffer. No median p95 regression exceeding max(1 ms, 5% of baseline) in any scenario. | Isolate the offending phase. Keep baseline behavior until fixed. |
| Performance | Report against Low at identical viewport, including actual pixels, quality differences and target attainment. Aim for ≥15% lower p95 in at least one struggling large scene or meeting target where Low failed. | Report shortfall. Do not lower simulation quality or quietly change ceilings. |
| Automatic resolution | Under sustained pixel load reach target or report limiting bound. No scale changes on stable native-rate play at upper. No continual up/down cycling. | Retain Off by default. Fix controller defects before shipping the option. |
| CPU optimization | ≥10% reduction in affected segment and ≥0.2 ms absolute reduction, or ≥5% lower frame p95 in a slow large scene. Require identical gameplay and visuals. | Revert only the candidate change. Keep measurement and findings. |
| Spatial batching | ≥10% lower p95 or GPU ms in a slow large scene at identical resolution and effects. No >10% increase in memory counts or preparation time without explicit review. Apply fixed-preset regression gate everywhere. | Retain original batches. Lower triangle count alone does not pass. |

Use a refresh-limited result only to establish stability. State when timings are below measurement precision. Never average percentiles across frames from different machines. If integrated graphics are unavailable, finish the harness, controls, tests and local comparisons. Mark hardware acceptance pending. Keep unproven experimental changes out of the default path.

### Required checks before completion

- Run npm test, npm run build and npm run play-check. Add focused Node tests for settings migration, sizing, timing, adaptation, visibility and partitioning as applicable. Run the harness on all five scenarios with Low, Medium and Performance fixed, Medium target 30 and Performance target 30. Run High for post changes and target 60 on a capable PC. Use identical fixture versions. Include a separate high-DPR run at 1920 × 1080 CSS DPR 2. Do not pool it with DPR 1.
- Capture matched before/after images with weather clear, identical static poses, fixed exposure and movement stopped. Compare at native buffer dimensions for fixed presets. Inspect trim, cabinet surfaces, hands, NPC silhouettes, foliage, shadow edges, transparent glass, railings and every opening. Mask only identified time-varying elements. Investigate any stable difference at unchanged settings. For Performance and Auto document expected softer edges, lighter shadows and reduced cosmetic density.
- Play through sprint, crouch, stairs, melee, aiming, firing, reload, broken glass, blast collapse, moving furniture, door swing, rain, night vision, thermal, power loss, map floor changes, inventory, pause, resume, restart and map replacement. Check reticle and hit alignment after resize. Verify the kit menu and the god mode toggle still work.
- Alternate Performance and High ten times, then switch Fenwick House and Harlow ten times. Allow warmup before comparing equivalent states. Record active renderer geometry, texture, program and pending query counts. Investigate monotonic growth, stale observers, duplicated listeners, context loss and console errors. Fail on leaked query handles or broken restoration. Do not treat renderer counts as exact VRAM bytes.
- When a gate fails, save the run IDs, identify the smallest responsible diff and undo only that work. Never reset the working tree or discard user changes. Repeat the failing comparison and smoke checks. Do not leave unfinished switches, debug globals or abandoned alternate renderers in production.

### Deliverables and final response from the implementing agent

Update README.md with controls, defaults, AA reload behavior and how to use Show performance. Update tech_stack.md with the actual render paths, controller and cache invalidation. Add docs/PERFORMANCE_RESULTS.md with reproduction commands, benchmark fixture version, measured hardware, baseline and candidate revisions, known limitations and a decision log. Keep raw captures local. Include the following columns per run and a separate median summary.

| Hardware / run | Map / scenario | Preset / target | Actual buffer min–max | FPS | p50 / p95 / p99 ms | >100 ms | Sim / submit / total JS ms | GPU ms or unavailable | Draws / triangles | Scale changes | Pass |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Fill from recorded data | | | | | | | | | | | |

Report completed phases, skipped experiments and reasons, changed files, executed checks and failures, before/after values for the same machine, visual tradeoffs and remaining hardware validation. Explicitly distinguish measurements from estimates. If only one phase fits the current session, finish it cleanly and record the next numbered step, exact commands and outstanding gates in the results file. Do not describe partial work as complete.
