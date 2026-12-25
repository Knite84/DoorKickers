# Performance implementation checkpoint

Updated 2026-12-24. This is an incomplete Phase 0 checkpoint, not a performance report.

## Revision and environment

- Inspected revision: `d32d67881dc4afe1f93f5934e6301416c91ccc2c`. The supplied plan was already untracked and has not been changed.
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
| `node --test test/perf-options.test.js` | Pass: 3 tests. |
| `node --test test/perf-options.test.js test/perf-output.test.js` | Pass: 4 tests, including refusal to replace a run or file. |
| `npm test` after adding Phase 0 helpers | Pass: 665 tests. |
| `npm test` after adding scenario and instrumentation prototypes | Pass: 672 tests. Later capture-validation tests were run separately. |
| Latest `npm test` | Pass: 681 tests. |
| `npm run build` after adding the scout | Pass; existing large-chunk warning. |
| `node --check scripts/perf-scout.mjs` | Pass; syntax check only, not browser execution. |

The command-line parser and exclusive output-directory/file helpers are tested pieces of the Phase 0 workflow. `perf-results/` is ignored. The parser accepts the existing presets and `off` only; Performance and automatic targets remain deliberately unavailable until implemented. The `perf-scout` command records diagnostic images and positions, not benchmark results. The owner runs browser commands in normal PowerShell because Chrome exits in the restricted agent environment. Use a fresh label on each retry.

The owner ran scout `fixture-scout-01`: Medium at 1920 × 1080 CSS pixels, DPR 1, produced a 1632 × 918 buffer with context antialiasing enabled. Eight guards and the default rifle were present. The Martelli candidate was blocked; the first New Haven exterior image showed the front walk rather than the required driveway; the Courtyard image was obscured by a guard. Headless Chrome reported `document.hasFocus()` false. These are diagnostic observations, not timed runs or approved fixtures. Revised candidates need another capture. The benchmark must explicitly detect focus and interruptions; the scout cannot establish an eligible timed run.

The owner also ran `fixture-scout-02` and `fixture-scout-03`. In the latter, a visible Chrome window reported focus true. The Martelli candidate `[-2, -1.5]`, elevation 3.2, passed the scout's support and clearance checks and its screenshot shows the furnished main room, windows, and an exterior doorway. The New Haven driveway candidate `[-3, 15]` was clamped by the map boundary to `[-3, 14.91]`; the post-clamp screenshot and support check are available but the corrected pose has not been separately checked for stability. Courtyard's spawn is clear of geometry but a nearby guard obscured the headless screenshot. Breach action, rain, scenario sweeps and interruption handling remain unverified. None of these captures are timed benchmark evidence.

The owner ran `fixture-scout-04` with visible Chrome. The corrected driveway pose `[-3, 14.9]` remained stable over the scout's two-second check; the dusk/rain job reported the requested weather and its screenshot showed rain. The five short diagnostic captures each recorded draws with focus and no reported scout issues, exercising the instrumentation in a live browser. Guards visibly approached or obscured the Martelli, breach and Courtyard cameras; the proposed breach cannot be accepted until all three bursts break new pieces during an actual live mission. The three-second captures are diagnostic, not baseline runs.

Live diagnostic `breach-live-01` used the candidate fixture, default rifle, eight guards and normal damage paths following a ten-second warmup. The three scheduled bursts fired nine shots each and broke 2, 2 and 3 new wall pieces; both reloads succeeded. All 6,114 recorded callbacks drew, reported active/focused gameplay and kept the player at the candidate position. The post-action screenshot shows three holes. This is one diagnostic action test, not a 60-second baseline or proof of repeatability across runs.

Live diagnostic `sweep-live-01` ran one complete sweep in exterior, dusk rain, Martelli interior and Courtyard. Each had a ten-second warmup and at least 10.49 seconds of recorded frames. The recorded camera directions passed the sweep check, and capture validation found no focus, visibility, view, buffer or player-position interruption. This confirms the scripted path on this computer; it is not a baseline measurement.

`scripts/perf-summary.mjs` supplies tested nearest-rank draw-interval summaries and per-run median calculation. Its `thresholdPass` reports numeric thresholds only; the future harness must separately check duration, scenario validity and interruptions before declaring a pass.

`scripts/perf-transform.mjs` is isolated benchmark-only instrumentation. It verifies source anchors, records initial deployment placements, counts fixed steps and successful returns from the existing draw site, and captures callback, simulation, submission and raw timing samples. Vite transformation, syntax and short live-browser checks pass, and it is connected to `perf-check`. Existing renderer counters do not yet consistently include both render paths, and GPU timing is unavailable; neither may be presented as completed Phase 1 instrumentation.

`scripts/perf-schedule.mjs` has unit-tested sweep and tick-driven breach scheduling, including detection of skipped bursts. `scripts/perf-driver.mjs` applies those actions through benchmark-only adapters to the game's aim, shoot and reload paths and checks newly broken pieces. Breach and sweep drivers each passed one live diagnostic; repeated-run validation remains outstanding.

`scripts/perf-validation.mjs` has unit-tested capture-level interruption, duration and buffer checks. These checks alone do not validate fixture placement, action success, hardware or benchmark thresholds.

The original warmup check detected only destroyed wall pieces. It has been replaced with snapshots that also detect partial wall damage, door, window, furniture and decorative-object damage, destroyed lights, actor health changes, and furniture pushes or tipping, including changes before warmup begins. A 600-tick simulation-only check passed for all five fixtures. The owner then ran `warmup-live-01` in visible Chrome: all five scenes passed the live check, reported focus and had no recorded issues.

`scripts/perf-check.mjs` has passed one short end-to-end exterior diagnostic (`workflow-probe-01`). Its only invalidity reason was the mandatory short-diagnostic label; Chrome reported focus, hardware acceleration, the expected buffer and eight initial guards, with no interruptions. The full five-scenario, three-run workflow has not yet been exercised. The explicitly selected `DOOR_KICKERS_PERF_DIAGNOSTIC=1` mode permits only one short scenario and always marks it invalid as a benchmark. Normal benchmark collection requires the fixture and measurement code to be committed first, so the recorded Git revision identifies the measurement-only baseline. The current agent environment has read-only access to `.git`; the owner must make that checkpoint. Direct/composer renderer counters remain provisional until Phase 1.

An offline candidate probe used `fireWeapon` against New Haven wall 123 with the default rifle, eight seeded guards, player eye `[0.468, 4.85, -1.95]`, and target points on x=5.148 at z=-0.95, 0.4 and 1.4. Eight shots per point removed 2, 2 and 3 pieces, respectively. This only identifies a possible breach fixture: it did not run the normal frame loop, recoil, guard movement, one-second timing, reloads, or visual checks and is not an accepted scripted action.

## Decisions and next steps

1. Run `npm run play-check` in the owner's normal PowerShell after the Chrome helper change. Chrome cannot start in the restricted agent environment; it exits with decimal status `2147483651` before producing a debugging port.
2. Commit the fixture and measurement-only harness so the baseline revision is reproducible. Keep the supplied, previously untracked plan and any unrelated work separate unless the owner chooses to include them. No push or deployment.
3. Run `npm run perf-check -- --preset Medium --target off --label before-medium`, then the same command for Low using `--label before-low`. Each command runs five scenarios three times with 60-second measurements and ten-second warmups. Leave the temporary Chrome window focused. Preserve invalid runs and repeat any comparison with a p95 spread above 10%; report persistent instability as inconclusive.
4. Review all raw outputs, action validation, initial placements, viewport and hardware metadata. The three-run and full-duration workflows have not yet been exercised; fix defects and repeat as required. Hardware acceptance on integrated graphics remains pending.
5. Proceed through Phases 1-4 in order after the applicable evidence is available; Phase 5 is conditional on the specified geometry measurements. Follow the plan's measurement, visual and regression gates throughout.

All performance targets, visual comparisons, gameplay checks, adaptive-resolution checks, resource-leak checks and integrated-graphics acceptance remain outstanding. No optimization or gameplay change has been made, and no phase has been completed.
