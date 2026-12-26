# Lower-spec performance results

Updated 2026-12-26. See the [plan](LOW_SPEC_PERFORMANCE_PLAN.md), [per-run data](PERFORMANCE_RUNS.md) and [archived development journal](PERFORMANCE_HISTORY.md). Raw JSON, screenshots and CSV files stay in the local ignored `perf-results/` directory.

## Current handoff - candidate 9e7f63e

Revision `9e7f63e` contains the Phase 2 and Phase 3 implementation, audited corrections, and the benchmark-only Phase 4 candidate. **Phase 4 desktop timing gate did not pass; live Phase 2/3 acceptance remains open.** The six new captures were valid and demonstrate less structural CPU work but not an improvement in frame p95. The normal game still executes both structural display loops every draw.

- **Phase 1 follow-up.** HUD clamp loss uses the rolling window and excludes the first frame after interruption. GPU query polling skips the just-ended query and drops obsolete handles after context restoration.
- **Phase 2.** Performance and independent graphics controls are wired through the settings panel and scene. Medium remains the default. Performance disables dynamic sun shadows and post effects, caps resolution at 720p and reduces rain and impact effects. Reduced chip visibility retains physics for landing sounds. Dust uses fewer active particles with matching random draws. Existing preset defaults are covered by tests.
- **Phase 3.** The optional 30/60 FPS controller starts at the preset ceiling. It suspends during interruptions, probes upward and recovers detail when repeated reductions achieve little. Automatic mode defaults to Off. The audit corrected resets caused by unrelated effect overrides, guarded subpixel buffers and invalid DPR, tightened allowed resize reasons/directions and captured the starting size atomically. The fixed-preset suite always runs at DPR 1. For standalone high-DPR captures set `DOOR_KICKERS_PERF_DPR=2` and restore the environment afterward.
- **Phase 4.** The mutation audit and pure predicate extraction are complete. The opt-in benchmark tests a byte-scan cache with timing that includes the scan. Diagnostic mode independently computes the former inline predicates and throws on any visibility mismatch. CPU-side checks run the actual loop code and compare every instance matrix across five buildings. The owner ran the paired desktop exterior benchmark: six valid captures, `timing-failed`. Retain the experiment for a slower machine if available; no cache is enabled in production. Do not repeat this desktop comparison or promote the cache without stronger evidence.
- **Verification.** The prior handoff recorded 728 passing Node tests. Implementation completed **752/752 Node tests** and a successful production build (existing chunk-size warning). The Phase 2/3 audit passed 28 focused tests; the structural profiling, comparison and visibility tests are included in the full suite. Both `npm run play-check` and `npm run stats-check` were attempted in the restricted environment, but failed before navigation with `Chrome did not start`. The owner subsequently collected the valid live Phase 4 captures on the desktop. Full visual and gameplay acceptance is still open.

### Next session

1. Start with `npm run play-check` and `npm run stats-check` where Chrome can launch. The latter checks independent effects, reset, shadow restoration and ten Performance/High cycles. Inspect the resource table, check map replacement separately and complete the visual and gameplay checks below. Preserve the user's changes and resolve any failures before accepting the candidate.
2. After committing the candidate and measurement scripts, start with a targeted fixed comparison from the reproduction section. For the new settings use `npm run perf-check -- --preset Performance --target off --scenario exterior --label candidate-performance` and `npm run perf-check -- --preset Medium --target 30 --scenario exterior --label candidate-auto30`. Use fresh labels. Read the local reports directly. The old 15 passing groups remain evidence for instrumentation only.
3. **Phase 4 desktop decision: do not promote the cache.** The completed exterior comparison is archived below; do not request retries or other desktop cache comparisons simply to chase the gate. A fresh targeted run on a genuinely slower machine is worthwhile if available, followed by live equivalence and visual checks only if warranted. Phase 5 is deferred: the refresh-limited desktop comparison does not establish significant main-view geometry cost in a slow scene or a GPU-time improvement from omitting it.

## Phase 4 structural visibility audit and decision

Both original predicates now live in `src/structure-visibility.js`. The wall predicate includes hidden rails, slope, tree and open state; trim deliberately does not. Both honor damage, overview ceilings, stairs and level. The original matrix update, rotation reset and visibility sentinel remain unchanged. No other scene updates or simulation paths are skipped.

| Mutation site | Relevance to structural display |
|---|---|
| `src/destruction.js:3–99` | Builds placement, classification, indices, and initial HP. Those placement/classification fields are not subsequently changed by the audited mission paths. |
| `src/destruction.js:143,158` | Unsupported collapse and direct damage (including weapon and melee callers). Multiple pieces can cross zero between draws. |
| `src/equipment.js:101,156` | Blast and detonation charge damage, including support collapse. |
| `src/teammate.js:289` | Teammate breach damage and collapse. |
| `src/simulation.js:108`; `src/main.js` deployment | New wall array per mission; same-map restart resets scene, map replacement constructs a new scene. |
| `src/light-field.js:55–58` | Independent lighting-worker copies; not the rendered mission pieces. |
| `scripts/player-cover-preview.html:29` | Direct HP writes to real scene state bypass damage helpers. |
| `scripts/cover-preview.html:33`; various Node tests | Direct writes in a separate preview renderer and simulation fixtures confirm state is intentionally mutable. |
| `src/trim.js:243`, `src/site.js:68`, `src/door-motion.js` | Trim copies, site-local boxes and door leaves respectively; not structural piece placement or open flags. |

Choose the safe preallocated byte scan instead of an explicit revision counter: one byte per piece encodes `hp > 0` and `open`. Array identity, length, overview floor, and scene reset also invalidate. First-person floor changes do not force a redundant visibility sync. The candidate is injected only by `scripts/perf-structure-cache.mjs` on the local benchmark server, and has no default production cache or diagnostic work. The full scan remains part of measured segment cost even when wall/trim visits are zero. If mutable structural placement is introduced later, audit and handle it explicitly before relying on this approach; the byte scan alone does not capture it.

Node equivalence checks cover original versus candidate matrices for all five buildings, same-tick direct writes, unchanged idle, floor switching, new arrays, invalidation and rail rotations. Separate tests exercise indirect support collapse and two damage calls in one tick. Browser validation still needs the actual live scenarios and visual checks; these CPU-side tests do not prove identical final pixels or a measurable frame-time savings.

### Desktop structural comparison — completed

`perf-results/phase4-structure-exterior/report.json`, app and harness `9e7f63e`, New Haven exterior, Medium fixed at 1632 x 918, DPR 1, GPU timer off, RTX 4070 SUPER. Six valid 60-second captures in A/B, B/A, A/B order, all with zero intervals over 100 ms. The raw data remains intact; see [per-run summary](PERFORMANCE_RUNS.md#phase-4-structural-visibility).

| Metric (median of three runs per mode) | Original | Cache candidate |
|---|---:|---:|
| Drawn FPS | 159.86 | 159.86 |
| Frame p95 (ms) | 6.40 | 6.40 |
| CPU submit (ms) | 2.90 | 2.80 |
| Total JS (ms) | 3.20 | 3.10 |
| Structural median (ms) | 0.20 | 0.00 |
| Structural p95 (ms) | 0.30 | 0.10 |
| Structural mean per draw (ms; exploratory) | 0.189 | 0.051 |
| Wall/trim loop entries visited per draw | 10,961 | 0 |
| Draws skipping both loops | 0% | 100% |

The structural median difference was `0.19999998807907104` ms, narrowly below the absolute 0.2 ms gate in the runner. This is a floating-point/timer-quantization boundary, not evidence of a meaningful 0.000000012 ms shortfall. The timer's roughly 0.1 ms granularity also means the 0.00 ms median is not zero CPU work. As a cross-check, taking the median of each run's mean structural duration gives approximately 0.138 ms (73%) savings including the byte scan, below the 0.2 ms gate; no frame p95 improvement was measured. The average-based calculation is exploratory, not a replacement acceptance criterion. The desktop remains refresh-limited near 160 FPS. Decision: leave the default path unchanged, retain the benchmark-only experiment and all six valid records, and prioritize the outstanding graphics-control and lower-spec hardware acceptance. Do not loosen the gate or round the result into a pass.

### Reproducing the targeted structural comparison

Use a fresh label on a machine where Chrome launches. Start with the exterior case; this is a single automated comparison, not six manually launched tests. It first measures the original loops, then alternates A/B, B/A, A/B (three valid 60-second captures each). The runner verifies matching hardware, fixture, revision, graphics, source and mode, stops on invalid data, preserves raw captures, and writes `perf-results/<label>/report.json`. Do not rerun the old Phase 1 matrix just to collect these measurements.

```powershell
node scripts/perf-structure-check.mjs --preset Medium --scenario exterior --label phase4-structure-exterior
```

The report compares the median combined segment cost and actual wall/trim entries visited, and the frame p95. A cache hit still scans the HP/open bytes once per piece. A timing pass is not overall acceptance: the plan requires at least 10% and 0.2 ms segment savings, or at least 5% frame p95 improvement in a genuinely slow large scene, plus visual/gameplay equivalence and fixed-preset regression checks. If the exterior result is promising, repeat the targeted command for `interior` and `breach` with different labels. If the gate fails, preserve the report and leave the original loops active.

For independent visibility validation on real draws (including all three scripted breach events), use a diagnostic-only capture. The script deliberately returns a non-passing benchmark status, even on a successful diagnostic; inspect the recorded reasons for any error beyond the validation-only reason before accepting the check. This run is not timing evidence.

```powershell
try {
  $env:DOOR_KICKERS_PERF_STRUCTURE = 'validate'
  $env:DOOR_KICKERS_PERF_DIAGNOSTIC = '1'
  $env:DOOR_KICKERS_PERF_GPU = 'off'
  npm run perf-check -- --preset Medium --target off --scenario breach --runs 1 --seconds 60 --label phase4-validate-breach
} finally {
  Remove-Item Env:DOOR_KICKERS_PERF_STRUCTURE, Env:DOOR_KICKERS_PERF_DIAGNOSTIC, Env:DOOR_KICKERS_PERF_GPU -ErrorAction SilentlyContinue
}
```

## Decisions for Phases 0 and 1

- **Phase 0 desktop baseline complete.** Keep `d4e4861` as the measurement baseline. Low and Medium each have three valid 60-second captures for every scene, including the replacement Medium interior run. Retain the original invalid capture. The old shutdown stalls occurred after data export. Bounded Chrome cleanup subsequently worked in smoke checks.
- **Phase 1 desktop timing gates passed.** Keep the instrumentation from `462170b`. Rechecking the saved JSON with `compareCapturedRuns` confirmed 15 successful comparisons across all fixed presets and scenes. No need to repeat this matrix for those revisions. The plan still requires visual, lifecycle and hardware checks.
- **Bottleneck mixed or unknown.** Proceed with independent controls. The desktop results support a shadow option but cannot predict a speedup on integrated graphics. Keep the existing default Medium. No spatial batching experiment is justified by these measurements.
- **Hardware acceptance pending.** Test the proposed 30 FPS target on a plugged-in Windows integrated GPU at 1920 x 1080 CSS, DPR 1 and 60 Hz, with eight guards. Use the three-run thresholds in section 1 of the plan. Report the 60 FPS stretch target separately.

## Conditions and capture accounting

Fixture v1, seed 12345, default rifle, eight guards, god mode, live missions, 10-second warmup and 60-second measurement. The desktop used an i9-14900F, 31.8 GiB RAM, RTX 4070 SUPER via ANGLE/D3D11, Windows build 26300 and Chrome 159. Driver, power and display refresh were unrecorded. CSS viewport was 1920 x 1080, DPR 1. Fixed buffers were Low 1248 x 702, Medium 1632 x 918 and High 1920 x 1080.

| Stage | Captured | Valid | Used |
|---|---:|---:|---:|
| Low and Medium baseline | 31 | 30 | 30 |
| Fixed-preset comparisons | 114 | 110 | 90 |
| Medium exterior experiments | 12 | 12 | 12 |
| Total | 157 | 152 | 132 |

One focus or visibility interruption affected each of four Low comparison groups, two exterior and two breach. Their other 20 captures remain available but are excluded from paired results. A single-run command historically set `pass: false` even when valid because it could not satisfy a three-run gate alone.

## Fixed-preset medians

Each cell gives baseline / instrumented medians from three runs per revision, ordered A/B, B/A, A/B. GPU queries were off on both sides. **Median p95 was 6.40 / 6.40 ms for every row.** All comparisons passed the overhead and fixed-preset regression gates. Apparent refresh limiting near 160 FPS and roughly 0.1 ms timing precision constrain interpretation. First playable is elapsed from navigation, reported separately from the timed capture.

| Comparison label | FPS | Total JS ms | First playable ms |
|---|---:|---:|---:|
| phase1-high-breach-run3 | 159.38 / 159.36 | 3.70 / 3.70 | 4529.30 / 4403.70 |
| phase1-high-control-run3 | 159.96 / 159.96 | 1.90 / 1.90 | 3557.00 / 3409.50 |
| phase1-high-exterior-run3 | 159.76 / 159.74 | 4.20 / 4.20 | 4571.00 / 4390.50 |
| phase1-high-interior-run3 | 159.93 / 159.93 | 3.70 / 3.70 | 4666.00 / 4486.50 |
| phase1-high-rain-run3 | 159.64 / 159.71 | 4.30 / 4.20 | 4570.90 / 4381.50 |
| phase1-low-breach-retry4 | 159.43 / 159.46 | 2.80 / 2.70 | 3736.30 / 3650.60 |
| phase1-low-control-run3 | 159.96 / 159.96 | 1.50 / 1.60 | 3338.50 / 3209.20 |
| phase1-low-exterior-retry2 | 159.86 / 159.88 | 3.10 / 3.10 | 3888.30 / 3741.30 |
| phase1-low-interior-run2 | 159.94 / 159.93 | 2.90 / 2.90 | 3845.70 / 3898.00 |
| phase1-low-rain-run3 | 159.88 / 159.86 | 3.10 / 3.10 | 3992.90 / 4085.50 |
| phase1-medium-breach | 159.45 / 159.45 | 2.80 / 2.90 | 3900.60 / 3734.00 |
| phase1-medium-control | 159.96 / 159.96 | 1.50 / 1.60 | 3309.70 / 3210.70 |
| phase1-medium-exterior | 159.88 / 159.86 | 3.20 / 3.20 | 4128.10 / 4088.50 |
| phase1-medium-interior | 159.94 / 159.93 | 2.90 / 2.90 | 4048.00 / 3822.80 |
| phase1-medium-rain | 159.86 / 159.83 | 3.20 / 3.20 | 4237.80 / 4072.90 |

At 160 FPS the fixed 60 Hz simulation skips many draw callbacks, so median simulation time of 0.00 ms does not measure cost per simulation step. CPU submission can include driver waits and overlaps GPU execution.

## Medium exterior experiments

Each pair used three normal and three modified runs on `462170b` with GPU queries enabled. All p95 medians stayed at 6.40 ms.

| Change | Buffer | Median GPU ms, normal / modified | Median submission ms, normal / modified |
|---|---|---:|---:|
| 70% linear scale | 1142 x 642 | 6.09 / 6.06 | 3.00 / 3.00 |
| Shadows off | 1632 x 918 | 6.10 / 6.05 | 3.00 / 2.20 |

Reducing the pixel count to 48.9% left submission time essentially unchanged. Disabling shadows reduced median draw calls from 691 to 391, submitted triangles from 759,805 to 404,851 and total JS from 3.20 to 2.40 ms. GPU medians varied even among normal runs, so the timing data cannot establish a GPU improvement.

## Verification and reproduction

The archived checks report 696 passing Node tests, a successful build with the existing chunk warning, `play-check` across five buildings and three missions, and a Low/Medium pause-resume `stats-check`. A 3,088.5 ms hitch in one short Low diagnostic remains unexplained. Keep long frames in benchmark results.

Run `npm test`, `npm run build`, `npm run play-check` and `npm run stats-check` for integration checks. For a future committed candidate, use a fresh label. Keep Chrome focused during collection. These examples run a targeted comparison, resume that same comparison after interruption, or launch the entire fixed-preset suite respectively.

```powershell
npm run perf-suite -- --label candidate-exterior --preset Medium --scenario exterior
npm run perf-suite -- --label candidate-exterior --preset Medium --scenario exterior --resume
npm run perf-suite -- --label candidate-fixed
```

Resume only on the same revision and machine. Preserve the numbered reports in the label directory. For an individual fixed-preset capture group use `npm run perf-check -- --preset Medium --target off --label candidate-medium`.

Remaining acceptance checks include matched native-buffer images, manual gameplay through stairs and doorways, interruption and context restoration, resource counts across repeated preset and map switches, a separate DPR 2 run and the new preset and adaptive scenarios in section 9. Recheck changed render paths against the baseline when the candidate is ready.
