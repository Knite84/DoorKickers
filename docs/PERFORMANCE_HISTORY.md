> Archived at commit `b6f6244`. Earlier next steps and status statements are historical. Use [Performance results](PERFORMANCE_RESULTS.md) for current decisions.
>
> Commit ids in this file refer to the project's earlier repository and cannot be looked up here.

# Performance implementation checkpoint

Updated 2026-12-24. This is an incomplete Phase 0 checkpoint, not a performance report.

## Revision and environment

- Inspected revision: `d32d67881dc4afe1f93f5934e6301416c91ccc2c`. The supplied plan was already untracked and has not been changed.
- Measurement-only checkpoint: `d4e4861b424aef27b51f75f54bb612bc1a2a19ac`. The owner committed the fixture and harness without pushing.
- Node: v24.21.0. The existing installation was used.
- Scout GPU metadata: ANGLE reported NVIDIA GeForce RTX 4070 SUPER via Direct3D 11. This is a discrete GPU, not integrated-graphics acceptance. CPU, driver, RAM, power, refresh rate and OS version remain unknown; Windows CIM queries were denied to the agent.
- Fixture version: `v1`, based on the scout and action diagnostics below. Diagnostic screenshots exist locally; no baseline or candidate frame timings, matched before/after images, or hardware acceptance results exist yet.

## Baseline checks

| Command | Result |
|---|---|
| `npm test` | Pass: 661 tests, before adding the benchmark argument tests. |
| `npm run build` | Pass; Vite reported the existing large-chunk warning. |
| `npm run play-check` | Failed before opening the game: `Chrome did not start` in `scripts/score/chrome.mjs` while waiting for `DevToolsActivePort`. No gameplay conclusion can be drawn. |
| `npm run play-check` in the owner's normal PowerShell | Owner reported a pass for all five buildings and all three designed missions. This is separate from the restricted agent environment. |
| `npm run play-check` after the Chrome helper change, in the owner's normal PowerShell | Owner reported a pass for all five buildings and all three designed missions. |
| `node --test test/perf-options.test.js` | Pass: 3 tests. |
| `node --test test/perf-options.test.js test/perf-output.test.js` | Pass: 4 tests, including refusal to replace a run or file. |
| `npm test` after adding Phase 0 helpers | Pass: 665 tests. |
| `npm test` after adding scenario and instrumentation prototypes | Pass: 672 tests. Later capture-validation tests were run separately. |
| Latest full `npm test` | Pass: 696 tests, including Phase 1, cleanup and diagnostic-transform tests. |
| `npm run build` after adding the scout | Pass; existing large-chunk warning. |
| `node --check scripts/perf-scout.mjs` | Pass; syntax check only, not browser execution. |

The command-line parser and exclusive output-directory/file helpers are tested pieces of the Phase 0 workflow. `perf-results/` is ignored. The parser accepts the existing presets and `off` only; Performance and automatic targets remain deliberately unavailable until implemented. The `perf-scout` command records diagnostic images and positions, not benchmark results. The owner runs browser commands in normal PowerShell because Chrome exits in the restricted agent environment. Use a fresh label on each retry.

The owner ran scout `fixture-scout-01`: Medium at 1920 × 1080 CSS pixels, DPR 1, produced a 1632 × 918 buffer with context antialiasing enabled. Eight guards and the default rifle were present. The Harlow candidate was blocked; the first Fenwick House exterior image showed the front walk rather than the required driveway; the Courtyard image was obscured by a guard. Headless Chrome reported `document.hasFocus()` false. These are diagnostic observations, not timed runs or approved fixtures. Revised candidates need another capture. The benchmark must explicitly detect focus and interruptions; the scout cannot establish an eligible timed run.

The owner also ran `fixture-scout-02` and `fixture-scout-03`. In the latter, a visible Chrome window reported focus true. The Harlow candidate `[-2, -1.5]`, elevation 3.2, passed the scout's support and clearance checks and its screenshot shows the furnished main room, windows, and an exterior doorway. The Fenwick House driveway candidate `[-3, 15]` was clamped by the map boundary to `[-3, 14.91]`; the post-clamp screenshot and support check are available but the corrected pose has not been separately checked for stability. Courtyard's spawn is clear of geometry but a nearby guard obscured the headless screenshot. Breach action, rain, scenario sweeps and interruption handling remain unverified. None of these captures are timed benchmark evidence.

The owner ran `fixture-scout-04` with visible Chrome. The corrected driveway pose `[-3, 14.9]` remained stable over the scout's two-second check; the dusk/rain job reported the requested weather and its screenshot showed rain. The five short diagnostic captures each recorded draws with focus and no reported scout issues, exercising the instrumentation in a live browser. Guards visibly approached or obscured the Harlow, breach and Courtyard cameras; the proposed breach cannot be accepted until all three bursts break new pieces during an actual live mission. The three-second captures are diagnostic, not baseline runs.

Live diagnostic `breach-live-01` used the candidate fixture, default rifle, eight guards and normal damage paths following a ten-second warmup. The three scheduled bursts fired nine shots each and broke 2, 2 and 3 new wall pieces; both reloads succeeded. All 6,114 recorded callbacks drew, reported active/focused gameplay and kept the player at the candidate position. The post-action screenshot shows three holes. This is one diagnostic action test, not a 60-second baseline or proof of repeatability across runs.

Live diagnostic `sweep-live-01` ran one complete sweep in exterior, dusk rain, Harlow interior and Courtyard. Each had a ten-second warmup and at least 10.49 seconds of recorded frames. The recorded camera directions passed the sweep check, and capture validation found no focus, visibility, view, buffer or player-position interruption. This confirms the scripted path on this computer; it is not a baseline measurement.

`scripts/perf-summary.mjs` supplies tested nearest-rank draw-interval summaries and per-run median calculation. Its `thresholdPass` reports numeric thresholds only; the future harness must separately check duration, scenario validity and interruptions before declaring a pass.

`scripts/perf-transform.mjs` is isolated benchmark-only instrumentation. It verifies source anchors, records initial deployment placements, counts fixed steps and successful returns from the existing draw site, and captures callback, simulation, submission and raw timing samples. Vite transformation, syntax and short live-browser checks pass, and it is connected to `perf-check`. Existing renderer counters do not yet consistently include both render paths, and GPU timing is unavailable; neither may be presented as completed Phase 1 instrumentation.

`scripts/perf-schedule.mjs` has unit-tested sweep and tick-driven breach scheduling, including detection of skipped bursts. `scripts/perf-driver.mjs` applies those actions through benchmark-only adapters to the game's aim, shoot and reload paths and checks newly broken pieces. Breach and sweep drivers each passed one live diagnostic; repeated-run validation remains outstanding.

`scripts/perf-validation.mjs` has unit-tested capture-level interruption, duration and buffer checks. These checks alone do not validate fixture placement, action success, hardware or benchmark thresholds.

The original warmup check detected only destroyed wall pieces. It has been replaced with snapshots that also detect partial wall damage, door, window, furniture and decorative-object damage, destroyed lights, actor health changes, and furniture pushes or tipping, including changes before warmup begins. A 600-tick simulation-only check passed for all five fixtures. The owner then ran `warmup-live-01` in visible Chrome: all five scenes passed the live check, reported focus and had no recorded issues.

`scripts/perf-check.mjs` has passed one short end-to-end exterior diagnostic (`workflow-probe-01`). Its only invalidity reason was the mandatory short-diagnostic label; Chrome reported focus, hardware acceleration, the expected buffer and eight initial guards, with no interruptions. The full five-scenario, three-run workflow has not yet been exercised. The explicitly selected `DOOR_KICKERS_PERF_DIAGNOSTIC=1` mode permits only one short scenario and always marks it invalid as a benchmark. Normal benchmark collection requires the fixture and measurement code to be committed first, so the recorded Git revision identifies the measurement-only baseline. The current agent environment has read-only access to `.git`; the owner must make that checkpoint. Direct/composer renderer counters remain provisional until Phase 1.

An offline candidate probe used `fireWeapon` against Fenwick House wall 123 with the default rifle, eight seeded guards, player eye `[0.468, 4.85, -1.95]`, and target points on x=5.148 at z=-0.95, 0.4 and 1.4. Eight shots per point removed 2, 2 and 3 pieces, respectively. This only identifies a possible breach fixture: it did not run the normal frame loop, recoil, guard movement, one-second timing, reloads, or visual checks and is not an accepted scripted action.

## Decisions and next steps

1. Run `npm run perf-check -- --preset Medium --target off --label before-medium`, then the same command for Low using `--label before-low`. Each command runs five scenarios three times with 60-second measurements and ten-second warmups. Leave the temporary Chrome window focused. Preserve invalid runs and repeat any comparison with a p95 spread above 10%; report persistent instability as inconclusive.
2. Review all raw outputs, action validation, initial placements, viewport and hardware metadata. The three-run and full-duration workflows have not yet been exercised; fix defects and repeat as required. Hardware acceptance on integrated graphics remains pending.
3. Proceed through Phases 1-4 in order after the applicable evidence is available; Phase 5 is conditional on the specified geometry measurements. Follow the plan's measurement, visual and regression gates throughout.

Visual comparisons, gameplay checks, adaptive-resolution checks, resource-leak checks and integrated-graphics acceptance remain outstanding. No performance optimization has been accepted, and no phase has been completed.

## Medium baseline: `before-medium`

Captured on the owner’s Windows PC at revision `d4e4861b424aef27b51f75f54bb612bc1a2a19ac`, fixture v1. GPU reported NVIDIA GeForce RTX 4070 SUPER via ANGLE/Direct3D 11; CPU Intel(R) Core(TM) i9-14900F; RAM 31.8 GiB. Driver, display refresh and power state were not recorded. CSS viewport 1920 x 1080, DPR 1, Medium fixed, target off, drawing buffer 1632 x 918. GPU timing unavailable; renderer counters are provisional. The measurements appear refresh-limited near 160 FPS; they do not establish integrated-graphics performance.

| Run | Valid | FPS | p50 / p95 / p99 ms | >100 ms | Sim / submit / JS ms | Draws / triangles | Lost clamp time ms |
|---|---|---:|---|---:|---|---|---:|
| exterior-01 | yes | 159.81 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.10 / 3.40 | 691 / 759805 | 0.00 |
| exterior-02 | yes | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.10 / 3.30 | 691 / 759721 | 0.00 |
| exterior-03 | yes | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | 691 / 759793 | 0.00 |
| interior-01 | yes | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | 582 / 688909 | 0.00 |
| interior-02 | no | 85.52 | 6.30 / 6.40 / 250.10 | 114 | 0.00 / 2.70 / 2.90 | 571 / 685569 | 6.30 |
| interior-03 | yes | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | 581 / 688745 | 0.00 |
| breach-01 | yes | 159.50 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | 565 / 702733 | 31.20 |
| breach-02 | yes | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | 565 / 702733 | 24.90 |
| breach-03 | yes | 159.53 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 | 565 / 702625 | 31.20 |
| rain-01 | yes | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | 692 / 759803 | 0.00 |
| rain-02 | yes | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 | 692 / 759803 | 0.00 |
| rain-03 | yes | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.10 / 3.30 | 692 / 759793 | 0.00 |
| control-01 | yes | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | 291 / 188917 | 0.00 |
| control-02 | yes | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.50 / 1.60 | 291 / 188917 | 0.00 |
| control-03 | yes | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.30 / 1.50 | 291 / 188917 | 0.00 |

Interior-02 is invalid: the page lost focus or visibility, the mission paused and callbacks skipped draws. Retain its raw file; do not use it in comparisons. Two interior runs remain valid, so a third valid run is required. All other scenarios have three valid captures. Per-scenario median FPS / p95 ms among currently valid runs: exterior 159.84 / 6.40 (3 runs); interior 159.94 / 6.40 (2 runs); breach 159.50 / 6.40 (3 runs); rain 159.84 / 6.40 (3 runs); control 159.96 / 6.40 (3 runs). This table is evidence on this desktop only, not a lower-spec acceptance result.

All raw JSON, CSV and metadata files were written before the harness stalled at shutdown; exact shutdown cause remains unverified. Complete Low and the replacement interior run with the same measurement-only revision.

## Low baseline: `before-low`

Same desktop and measurement revision as Medium, 1920 x 1080 CSS pixels, DPR 1; Low fixed, target off, 1248 x 702 drawing buffer. GPU timing unavailable. Renderer counters are provisional. All 15 runs were recorded as valid.

| Run | Valid | FPS | p50 / p95 / p99 ms | >100 ms | Sim / submit / JS ms | Draws / triangles | Lost clamp time ms |
|---|---|---:|---|---:|---|---|---:|
| exterior-01 | yes | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | 674 / 759704 | 0.00 |
| exterior-02 | yes | 159.83 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.20 / 3.40 | 674 / 759784 | 0.00 |
| exterior-03 | yes | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | 674 / 759786 | 0.00 |
| interior-01 | yes | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.80 / 3.10 | 563 / 688052 | 0.00 |
| interior-02 | yes | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 | 563 / 688056 | 0.00 |
| interior-03 | yes | 159.94 | 6.30 / 6.30 / 6.40 | 0 | 0.00 / 2.70 / 3.00 | 563 / 688056 | 0.00 |
| breach-01 | yes | 159.46 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 | 548 / 702620 | 31.30 |
| breach-02 | yes | 159.44 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 | 548 / 702716 | 31.30 |
| breach-03 | yes | 159.48 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 | 548 / 702608 | 31.20 |
| rain-01 | yes | 159.83 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | 675 / 759788 | 0.00 |
| rain-02 | yes | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | 675 / 759788 | 0.00 |
| rain-03 | yes | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | 675 / 759788 | 0.00 |
| control-01 | yes | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | 274 / 188900 | 0.00 |
| control-02 | yes | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | 274 / 188900 | 0.00 |
| control-03 | yes | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | 274 / 188900 | 0.00 |

## Medium interior replacement

`before-medium-interior-retry/interior-01` is valid with 159.94 FPS, p50 / p95 / p99 6.30 / 6.40 / 6.40 ms, 0 intervals over 100 ms, and 0.00 / 3.40 / 3.80 ms median simulation / submission / JS. Its individual pass flag is false because the command requested one run. Together with `before-medium/interior-01` and `interior-03`, it supplies three valid runs; the invalid `interior-02` remains in the raw data.

Both presets were approximately 160 FPS with a 6.4 ms p95 on this desktop. The result appears refresh-limited, and without GPU timings it does not establish which preset is faster or predict integrated-GPU performance. The display refresh was not captured. The benchmark stalled during shutdown after both full runs, but each run’s JSON and summary were already written. A bounded shutdown change is being checked separately.

The displayed CPU segment values are per-drawn-frame medians. At roughly 160 drawn frames per second with a 60 Hz fixed simulation step, more than half of frames can contain no simulation step, so a 0.00 ms median simulation value does not mean the simulation is free. CPU submission and GPU execution overlap and must not be added together.

## Current checkpoint

The fixture v1 Medium and Low baselines are recorded above. The shutdown change in `scripts/score/close-chrome.mjs` bounds the wait for a Chrome debugging response, then closes the socket and process. Unit tests cover a missing response and a rejected request; a live `npm run play-check` is needed to verify shutdown in the owner's environment. This change affects cleanup after capture, not the render loop; any future comparison must record the revision and use identical measurement instrumentation.

Phase 1 has started: `src/performance-stats.js` supplies the draw-interval accumulator, shared render-counter wrapper and optional nonblocking WebGL timer-query adapter. The main loop and HUD use them while Show performance is on; the direct and composer paths share counter bookkeeping. Focused synthetic tests and the build pass. This integration has not yet been exercised in a browser, and Phase 1 is not complete. Run `npm run play-check` and `npm run stats-check` in the owner's environment, then complete lifecycle and transition verification and perform the plan's overhead, classification and regression checks before Phase 2. Hardware acceptance on integrated graphics, visual inspection and the remaining phases are outstanding.

The performance readout records consecutive drawn-frame intervals and shows CPU and optional GPU timings separately; an unsupported or disjoint timer displays an unavailable value. The owner ran `play-check` successfully for all five buildings and three missions, and `stats-check` successfully exercised Low, Medium, pause and resume in Chrome. Its GPU readouts were 3.3 ms and 3.4 ms in those short checks, not baseline or regression results. One Low readout showed 28.8 FPS alongside a 6.3 ms p95; the original diagnostic did not retain intervals, so the cause cannot be established. A synthetic test confirms that an isolated long interval can produce such a difference, and the readout now shows hitch counts; the updated diagnostic reports its longest captured interval.

The owner ran the revised readout check. Its Low diagnostic recorded one 3,088.5 ms interval among 96 intervals, explaining how its 22 FPS average coexisted with a 6.4 ms p95; the cause of that long interval has not been established. The Medium diagnostic recorded no interval over 100 ms. These short diagnostics are not benchmarks.

The owner also ran `play-check` and `stats-check` after the bounded Chrome shutdown change; both completed and PowerShell accepted the next command. This supports that the original shutdown hang was addressed, although a complete 15-run benchmark has not yet been repeated with the change.

The benchmark exporter has been extended to associate asynchronous GPU query results with submitted frames. Live diagnostic `gpu-export-probe-01` returned 821 GPU samples, but it was correctly marked invalid because its first animation-frame timestamp preceded the capture request by 4.9 ms and did not match the sweep check. The clock was then aligned to the first frame and repeated as described below. The original Medium and Low baseline runs at `d4e4861` did not collect GPU samples and used different instrumentation; they must not be treated as matched GPU A/B results. A matched measurement-only comparison and the Phase 1 overhead gate remain outstanding.

The owner ran the subsequent `experiment-probe-off`, `experiment-probe-scale70`, and `experiment-probe-shadows-off` diagnostics. Each began at elapsed time zero, captured GPU samples and had only the expected short-diagnostic invalidity. Normal and shadow-off buffers were 1632 x 918; the 70% linear-scale buffer was 1142 x 642, or approximately 48.9% of the pixels. Both shadow flags remained on for the scale test and were off for the shadow test. These were five-second functional checks, not matched performance runs; the agent's test suite was running during the normal-path probe, so their timings must not be compared.

To support the required alternating comparison, `perf-ab-check` now prepares a temporary source snapshot of the saved `d4e4861` baseline without changing the working tree. Both baseline and candidate use the same current capture instrumentation with GPU queries off, for the stats-off CPU-overhead and fixed-preset checks. The comparison verifies run order and matching fixture, settings, initial placements and available hardware metadata before reporting median values. Source extraction and Vite transforms have passed local tests; the baseline and candidate paths have not yet been exercised in Chrome. Power state and display refresh cannot be verified automatically and must be kept consistent by the operator. No matched A/B performance result exists yet.

Next, validate both source paths in visible Chrome with `DOOR_KICKERS_PERF_DIAGNOSTIC=1`, `DOOR_KICKERS_PERF_GPU=off` and `DOOR_KICKERS_PERF_SOURCE` set in turn to `baseline` and `current`: run `npm run perf-check -- --preset Medium --target off --scenario exterior --runs 1 --seconds 5 --label source-probe-baseline` for the first and the same command with label `source-probe-current` for the second. Both should be invalid solely because they are short diagnostics. Remove the environment variables afterward. Then run the integrated tests and browser checks, commit the candidate measurement revision, and run the alternating comparisons with unique labels, for example `npm run perf-ab-check -- --preset Medium --target off --scenario exterior --label phase1-medium-exterior`. Repeat the required comparisons and classification experiments before making an acceptance decision. Phase 1 remains incomplete; Phases 2–4, the conditional Phase 5 decision, visual and gameplay checks, and integrated-GPU acceptance are outstanding.

Both source diagnostics subsequently completed in the owner's Chrome with only the expected short-diagnostic invalidity. Their fixture, viewport, graphics settings, mission rules and initial guard placements match; each used a 1632 x 918 buffer. These runs establish that the two source paths load, not that their performance matches. The current source was uncommitted, so both metadata records show the same HEAD; the actual candidate comparison requires a separate committed revision. The current local test suite reported 700 passing tests and `npm run build` succeeded, with Vite's large-chunk warning. Updated browser smoke checks and the matched comparisons remain to be run.

The owner then ran the updated browser smoke checks: `play-check` passed all five buildings and three missions, and `stats-check` passed both render paths and pause/resume/hidden handling. The short Low check included one 1912.9 ms interval (1900.4 ms clamp time lost); the Medium check recorded no interval over 100 ms. The cause of the Low interval is unknown. These checks are not benchmark comparisons. The matched measurements and lifecycle, visual and gameplay validation remain outstanding.

### Phase 1 Medium exterior matched comparison

The owner committed the instrumentation candidate as `462170bb9af749d82e32f09350aecc600ee9a711` and ran `npm run perf-ab-check -- --preset Medium --target off --scenario exterior --label phase1-medium-exterior`, alternating the saved `d4e4861b424aef27b51f75f54bb612bc1a2a19ac` baseline and candidate. All six 60-second captures were valid on the same desktop and fixture v1, with a 1632 x 918 buffer and GPU timing disabled for both paths. No run had an interval over 100 ms.

| Order | Revision | FPS | p50 / p95 / p99 ms | Sim / submit / JS ms | >100 ms |
|---|---|---:|---|---|---:|
| 01 | baseline | 159.93 | 6.30 / 6.40 / 6.40 | 0.00 / 2.90 / 3.20 | 0 |
| 02 | candidate | 159.88 | 6.30 / 6.40 / 6.40 | 0.00 / 2.90 / 3.20 | 0 |
| 03 | candidate | 159.86 | 6.30 / 6.40 / 6.40 | 0.00 / 3.00 / 3.20 | 0 |
| 04 | baseline | 159.86 | 6.30 / 6.40 / 6.40 | 0.00 / 3.00 / 3.20 | 0 |
| 05 | baseline | 159.88 | 6.30 / 6.40 / 6.40 | 0.00 / 2.90 / 3.20 | 0 |
| 06 | candidate | 159.81 | 6.30 / 6.40 / 6.40 | 0.00 / 2.90 / 3.20 | 0 |

The median per-run p95 was 6.40 ms for both versions and median JS was 3.20 ms for both, passing the instrumentation overhead and fixed-preset regression gates for this scene. The apparent refresh limit and approximately 0.1 ms timing precision limit the conclusion: this does not establish equal GPU performance or prove the other scenes pass. Remaining Low and Medium scenes, High after the render-path changes, classification experiments and hardware validation still require measurement.

### Additional Medium comparisons and Low interruption

All four Medium comparisons used revisions `d4e4861` and `462170b`, fixture v1, a 1632 x 918 buffer and GPU timing off. The values below are per-run; each comparison passed the automated overhead and fixed-preset checks. Refresh-limited timing restricts interpretation.

| Scenario / order | Source | FPS | p50 / p95 / p99 ms | >100 ms | Sim / submit / JS ms |
|---|---|---:|---|---:|---|
| interior / 01 | baseline | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 |
| interior / 02 | current | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 |
| interior / 03 | current | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 3.00 |
| interior / 04 | baseline | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 |
| interior / 05 | baseline | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 |
| interior / 06 | current | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 |
| breach / 01 | baseline | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 |
| breach / 02 | current | 159.40 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 |
| breach / 03 | current | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 |
| breach / 04 | baseline | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.80 |
| breach / 05 | baseline | 159.50 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 |
| breach / 06 | current | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 |
| rain / 01 | baseline | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 |
| rain / 02 | current | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 |
| rain / 03 | current | 159.83 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 |
| rain / 04 | baseline | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 |
| rain / 05 | baseline | 159.91 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 |
| rain / 06 | current | 159.83 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.20 |
| control / 01 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 |
| control / 02 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 |
| control / 03 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 |
| control / 04 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 |
| control / 05 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 |
| control / 06 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 |

Median p95 was 6.40 ms for both revisions in every scenario. Median JS baseline / candidate: interior 2.90 / 2.90 ms, breach 2.80 / 2.90 ms, rain 3.20 / 3.20 ms, control 1.50 / 1.60 ms. Differences of 0.10 ms are at the observed timing precision.

`phase1-low-exterior` is inconclusive: the sixth capture lost focus or visibility and was invalid. Its raw records remain available locally. Repeat the entire alternating comparison using a fresh label. Low and High comparisons and all other Phase 1 gates remain outstanding.

The repeated `phase1-low-exterior-retry1` was also inconclusive: its first capture lost focus approximately 50.75 seconds into measurement, after which the mission paused. The earlier invalid capture lost focus approximately 0.35 seconds into measurement. The remaining five captures in each comparison were valid. Both interruptions occurred within the measured interval and cannot be excluded; their cause is not known. Investigate recurring focus loss before asking for another full comparison.

### Low exterior retry

`phase1-low-exterior-retry2` supplied six valid alternating 60-second runs at 1248 x 702; GPU timing was off.

| Order | Source | FPS | p50 / p95 / p99 ms | >100 ms | Sim / submit / JS ms |
|---|---|---:|---|---:|---|
| 01 | baseline | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.80 / 3.10 |
| 02 | current | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 |
| 03 | current | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 |
| 04 | baseline | 159.89 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 |
| 05 | baseline | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 |
| 06 | current | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 |

Median p95 was 6.40 / 6.40 ms and median JS was 3.10 / 3.10 ms (baseline / candidate). Both comparison gates passed for this scene. Refresh-limited timing cannot establish GPU equivalence.

### Low interior and breach interruption

`phase1-low-interior-run2` passed with six valid captures, 1248 x 702, GPU timing off.

| Order | Source | FPS | p50 / p95 / p99 ms | >100 ms | Sim / submit / JS ms |
|---|---|---:|---|---:|---|
| 01 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 |
| 02 | current | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 |
| 03 | current | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 |
| 04 | baseline | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 |
| 05 | baseline | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.70 / 2.90 |
| 06 | current | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.60 / 2.90 |

Median p95 was 6.40 / 6.40 ms and median JS 2.90 / 2.90 ms (baseline / candidate). `phase1-low-breach-run2` was inconclusive because its fifth run lost focus and paused, interrupting the scripted breach. Raw captures are retained.

`phase1-low-breach-retry3` was also inconclusive: the third run lost focus 47.37 seconds into capture, after the three breach actions had completed. The other five captures were valid. The reason for the focus loss remains unknown; neither interrupted six-run comparison is accepted as a complete paired result.

### Low breach retry

The owner reported clicking away during retry3. The subsequent `phase1-low-breach-retry4` completed six valid alternating captures at 1248 x 702, GPU timing off.

| Order | Source | FPS | p50 / p95 / p99 ms | >100 ms | Sim / submit / JS ms |
|---|---|---:|---|---:|---|
| 01 | baseline | 159.43 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 |
| 02 | current | 159.46 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 |
| 03 | current | 159.45 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.70 |
| 04 | baseline | 159.48 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.40 / 2.70 |
| 05 | baseline | 159.38 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.80 |
| 06 | current | 159.48 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.50 / 2.70 |

Median p95 was 6.40 / 6.40 ms and median JS was 2.80 / 2.70 ms (baseline / candidate); both checks passed for this scene. The observed timing precision and refresh limit restrict interpretation.

### Remaining Low and High fixed-preset comparisons

The existing `run3` directories contain seven complete alternating comparisons. Each comparison reports six valid captures and passed its automated gates. GPU timing was off; results are refresh-limited.

| Preset / scene / order | Source | FPS | p50 / p95 / p99 ms | >100 ms | Sim / submit / JS ms | Buffer |
|---|---|---:|---|---:|---|---|
| low / rain / 01 | baseline | 159.88 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.00 / 3.30 | 1248 x 702 |
| low / rain / 02 | current | 159.84 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.20 | 1248 x 702 |
| low / rain / 03 | current | 159.91 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | 1248 x 702 |
| low / rain / 04 | baseline | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | 1248 x 702 |
| low / rain / 05 | baseline | 159.88 | 6.30 / 6.40 / 6.50 | 0 | 0.00 / 2.90 / 3.10 | 1248 x 702 |
| low / rain / 06 | current | 159.86 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 2.90 / 3.10 | 1248 x 702 |
| low / control / 01 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | 1248 x 702 |
| low / control / 02 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | 1248 x 702 |
| low / control / 03 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | 1248 x 702 |
| low / control / 04 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.50 / 1.60 | 1248 x 702 |
| low / control / 05 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.50 | 1248 x 702 |
| low / control / 06 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.40 / 1.60 | 1248 x 702 |
| high / exterior / 01 | baseline | 159.73 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.20 | 1920 x 1080 |
| high / exterior / 02 | current | 159.66 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | 1920 x 1080 |
| high / exterior / 03 | current | 159.74 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | 1920 x 1080 |
| high / exterior / 04 | baseline | 159.76 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.20 | 1920 x 1080 |
| high / exterior / 05 | baseline | 159.78 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | 1920 x 1080 |
| high / exterior / 06 | current | 159.74 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.10 | 1920 x 1080 |
| high / interior / 01 | baseline | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / interior / 02 | current | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / interior / 03 | current | 159.94 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.80 | 1920 x 1080 |
| high / interior / 04 | baseline | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / interior / 05 | baseline | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / interior / 06 | current | 159.93 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / breach / 01 | baseline | 159.33 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.50 / 3.70 | 1920 x 1080 |
| high / breach / 02 | current | 159.01 | 6.30 / 6.40 / 6.40 | 1 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / breach / 03 | current | 159.36 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / breach / 04 | baseline | 159.38 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.60 | 1920 x 1080 |
| high / breach / 05 | baseline | 159.40 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / breach / 06 | current | 159.36 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.40 / 3.70 | 1920 x 1080 |
| high / rain / 01 | baseline | 159.79 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | 1920 x 1080 |
| high / rain / 02 | current | 159.71 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | 1920 x 1080 |
| high / rain / 03 | current | 159.71 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.20 | 1920 x 1080 |
| high / rain / 04 | baseline | 159.64 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.30 | 1920 x 1080 |
| high / rain / 05 | baseline | 159.64 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 4.00 / 4.30 | 1920 x 1080 |
| high / rain / 06 | current | 159.74 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 3.90 / 4.20 | 1920 x 1080 |
| high / control / 01 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | 1920 x 1080 |
| high / control / 02 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.80 | 1920 x 1080 |
| high / control / 03 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | 1920 x 1080 |
| high / control / 04 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | 1920 x 1080 |
| high / control / 05 | baseline | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | 1920 x 1080 |
| high / control / 06 | current | 159.96 | 6.30 / 6.40 / 6.40 | 0 | 0.00 / 1.70 / 1.90 | 1920 x 1080 |

Median p95 was 6.40 ms on both revisions for all seven comparisons. Median JS baseline / candidate (ms): Low rain 3.10 / 3.10, control 1.50 / 1.60; High exterior 4.20 / 4.20, interior 3.70 / 3.70, breach 3.70 / 3.70, rain 4.30 / 4.20, control 1.90 / 1.90. Differences of 0.10 ms are at observed timing precision. These desktop measurements do not establish integrated-GPU performance. Classification and remaining Phase 1 checks are still outstanding.

### Medium exterior classification experiments

All twelve 60-second captures were valid on `462170b`, RTX 4070 SUPER, fixture v1, in A/B B/A A/B order. GPU timing is per-run median; CPU and GPU overlap.

| Experiment / order | Mode | Buffer | FPS | p95 ms | GPU ms | Submit / JS ms |
|---|---|---|---:|---:|---:|---|
| scale70 / 01 | off | 1632 x 918 | 159.79 | 6.40 | 6.09 | 3.00 / 3.30 |
| scale70 / 02 | scale70 | 1142 x 642 | 159.91 | 6.40 | 4.76 | 3.00 / 3.20 |
| scale70 / 03 | scale70 | 1142 x 642 | 159.84 | 6.40 | 6.06 | 3.00 / 3.20 |
| scale70 / 04 | off | 1632 x 918 | 159.86 | 6.40 | 6.09 | 3.00 / 3.20 |
| scale70 / 05 | off | 1632 x 918 | 159.88 | 6.40 | 6.10 | 3.00 / 3.20 |
| scale70 / 06 | scale70 | 1142 x 642 | 159.86 | 6.40 | 6.08 | 2.90 / 3.20 |
| shadows-off / 01 | off | 1632 x 918 | 159.86 | 6.40 | 4.89 | 3.00 / 3.20 |
| shadows-off / 02 | shadows-off | 1632 x 918 | 159.94 | 6.40 | 6.05 | 2.20 / 2.40 |
| shadows-off / 03 | shadows-off | 1632 x 918 | 159.93 | 6.40 | 4.47 | 2.20 / 2.40 |
| shadows-off / 04 | off | 1632 x 918 | 159.88 | 6.40 | 6.10 | 3.00 / 3.20 |
| shadows-off / 05 | off | 1632 x 918 | 159.86 | 6.40 | 6.10 | 2.90 / 3.20 |
| shadows-off / 06 | shadows-off | 1632 x 918 | 159.94 | 6.40 | 6.05 | 2.20 / 2.40 |

At the apparent refresh limit, p95 remained 6.40 ms. GPU medians varied substantially between runs (scale70: 4.76–6.08 ms; shadows-off: 4.47–6.05 ms; matching normal runs also varied), so GPU attribution is inconclusive and should be repeated or investigated. The shadow-off submission median was 2.20 ms versus 3.00 ms with shadows, a measured CPU submission difference for this scene only. The 70% linear scale used 1142 x 642 versus 1632 x 918, approximately 48.9% of pixels. These observations do not establish integrated-GPU performance or justify a general optimization claim.
