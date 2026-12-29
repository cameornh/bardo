# Frame cost and playback regressions

[Current priorities](BACKLOG.md) · [All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Worker replies between physics slices

December 29, 2026 · [Measurements](beach-turns-2026-12-29.csv) · [Numerical controls](../../tests/studio-beach-turns.test.js) · [Live benchmark](../../tools/asset-studio/bench-beach.mjs)

**Cause.** The [previous trace](#wildlife-handoffs-during-contact) caught both unfinished work and completed patches queued behind a long main-thread task. A busy timer could run up to 200 ms of simulated time as three consecutive calls into the physics solver. Even a patch posted before the first call could sit unread throughout all three. A possible animal strike then forced a synchronous repeat of its outstanding decisions.

**Change.** In **Performance experiments**, select **Accept wildlife updates between physics steps**. It is off by default. When it is on, the main loop posts a continuation after a solver slice if the worker has outstanding decisions and at least one more full step fits. This gives messages and input a chance to run. It never waits for the worker. The timer charges elapsed time, reserve, wind capacity and wildlife capacity once. The same turn can resume at most twice. A pause, reset, visibility change or exit invalidates the continuation. A local solver or a browser without MessageChannel keeps the synchronous path. Switching the option mid-turn takes effect on the next admission. An unfinished turn allows at most one presentation of the previous completed turn. The 60 FPS ceiling remains in place.

Each slice still admits at most 75 ms. The 120 Hz solver, 24 Hz water and 8 Hz wildlife clocks keep their phases. No collision sweep is interrupted. A possible strike with pending work still runs the remaining decisions and checks the current pose before applying any impulse. The unchanged fallback only rechecks when the available pose yields a candidate. A target entering the path entirely within unpublished motion can still be missed.

**Partial wildlife updates and water.** The earlier code applied each swimmer's impulse to live water on publication. A later decision could already hold a frozen water snapshot from before that impulse. The worker carried the missing motion forward. A local replay of the later decision lost it. On f71839c, the third probe after two submerged strokes read 0 instead of −0.013696 m/s along x. With either scheduling mode, replay now retains only water loads newer than the oldest outstanding snapshot. The existing [water exchange](../physics/WAKES.md) adds their mean impulses and circulation to the appropriate frozen views. Acknowledging a snapshot, completing the queue or abandoning the world releases the history. The live sea receives each impulse once.

**Controls.** Compare publication after all three decisions, publication in one or two partial batches, a mix of old and current snapshots, a fresh snapshot for every decision and a fully local replay. At 7.2 cm below the surface in 31 cm of water, velocities and final wake energy agree within 10⁻¹¹ for forward, reversed and absent pushes. With both target sizes the projectile trials compare the first contact time, a second hit across a cell boundary and momentum with a synchronous control. They also check misses, a target leaving the path, a published target entering it and rejection of a late answer after recoil. Irregular wall times, wind limits, a worker that never replies and cancellation during an outstanding turn preserve the fixed-step counts and decision phases.

**Full beach.** Fresh Chrome pages with a disposable profile, muted sound and the 14-scoop or shelf route in [bench-beach](../../tools/asset-studio/bench-beach.mjs). The control was f71839c. Split used the revised delivery schedule and the wake fix. Each CPU speed limit reading was 100%. Use seed 2187 at 200% LOD, 1920 × 1080 at 85% resolution (1632 × 918). The Mac i9-8950HK ran the clocks, physics, replay and decision logic on the CPU. The Radeon Pro 560X ran the WebGL film via Metal and the worker reported validated WebGPU for schooling, spine poses and hearing. Run `pressureEdits` for playback, `BEACH_SKIP_PROFILE=1` with `contactEdits` for the trace and `shelfTravel` for the two visits. Use `BEACH_SPLIT_UPDATES=1` to exercise the option on the current build. One control trace failed clock validation when the apparent worker start preceded submission by 8.1 ms. It was discarded and rerun. The table uses total simulated seconds divided by elapsed time. Settling covers the first four simulated seconds after the last drop.

| Workload | Build | Overall | Settling | FPS | Frame p95, ms | Median delivery, ms | Median submission to application, ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Playback | Control | 0.426× | 0.373× | 1.60 | 907 | — | — |
| Playback | Split | 0.408× | 0.361× | 2.12 | 649 | — | — |
| Traced edits | Control | 0.408× | 0.316× | 1.54 | 983 | 228 | 534 |
| Traced edits | Split | 0.407× | 0.345× | 2.17 | 666 | 121 | 400 |
| Shelf trip 1 | Control | 0.447× | — | 2.11 | 908 | 142 | 599 |
| Shelf trip 1 | Split | 0.379× | — | 2.40 | 720 | 80 | 590 |
| Shelf trip 2 | Split | 0.461× | — | 2.60 | 617 | 112 | 535 |
| Shelf trip 2 | Control | 0.509× | — | 2.20 | 768 | 135 | 560 |

**What reached the solver.** The edit control applied no wildlife results in the gaps between its 388 follow-up slices. The revised run applied 248 decision ticks there, over 356 follow-up slices. Some messages carry two ticks. Median delay from posting the patch to handling it fell 47%, while end-to-end p95 fell from 833 to 722 ms. The trace showed four interruptions costing 1.63 s in the control and three costing 1.20 s in the update. During drop 12 a patch was still queued after 60 ms and the strike forced a 311 ms replay. The worker completed one other decision 72 ms before replay but posted its batch 26 ms after replay began. Delivery, batching and unfinished solves all still matter. These are separate runs with different contact histories.

**Travel.** The first trip included two interruptions and three replayed ticks in the control, four interruptions and six ticks with splitting. The longest replay took 1.35 s. None of these replays had a patch posted in time. The repeat reversed test order. Neither run had a contact interruption. The split run accepted 98 ticks between slices, the control zero. The first travel control predates the two new counters, so those cells are empty. The shelf was generated on the first visit and reused on return in every trial.

**Why the option is off by default.** During playback, posing and drawing went from 107.5 to 99.0 ms per frame. But the split run presented 207 frames in 39.8 simulated seconds compared with 152 in 40.4 seconds. That took 514 versus 405 ms per simulated second. The solver took 1,771 versus 1,785 ms per simulated second. Both split runs against f71839c also spent more time drawing per simulated second. Shorter frame gaps and earlier delivery have value for interaction, but these trials show no sustained improvement in simulation speed. These timings cover one machine, one seed and fresh terrain.

**Final control check.** On the same build and route, the default accepted zero ticks between 141 follow-up slices. Enabling the checkbox accepted 87 ticks between 129 slices. Frame p95 fell from 921 to 650 ms and median delivery from 167 to 103 ms. This time playback rose from 0.370× to 0.388×. Both trials included two interruptions, with four replayed ticks off and three on. The [measurements](beach-turns-2026-12-29.csv) include these runs as `switchOff` and `switchOn`. CPU monitoring resumed during the first run and returned 100% on all 33 checks across the pair. They lack individual timestamps, so the per-run CPU columns are blank.

## Wildlife handoffs during contact

December 29, 2026 · [Beach measurements](wildlife-handoff-2026-12-29.csv) · [Matched replay](../../tools/asset-studio/bench-wildlife-handoff.mjs) · [Collision and boundary checks](../../tests/studio-wildlife-handoff.test.js)

**Why a possible hit stalls.** The shore moves loose objects at 24 Hz. The wildlife worker makes decisions at 8 Hz and can publish several together. A strike against the last visible pose needs a second check against the current pose. An interrupted worker batch therefore runs locally before the solver decides who actually takes the impulse. The next decision starts from a new snapshot. The [previous comparison](#loose-objects-during-shoreline-edits) could only tell when an acknowledgement had arrived. It left open whether a missing reply meant unfinished work.

**What changed.** The shore keeps a list of potential targets and their reach over the water step while a published wildlife snapshot remains current. The lookup uses the worker graph, applied tick count, time interval and area covered by the previous search. It rounds coverage outward to two-metre cells and filters again against the exact bounds in the original order. Local control, release of worker ownership, replacement of the graph, a publication, changed step size or leaving the surveyed area forces fresh work. Each step still builds its own bins, checks current bed objects and resolves the posed geometry. An animal struck during this solve can receive another impulse beyond its starting cell.

The worker and the local replay each keep up to 640 generated shelter tiles across restarts. Their boundaries include the seed, coast version, storm runup, formation climate, sand material and planting options. A change to runup during playback also bypasses the old survey. Only the support geometry survives. Each world gets private rows and shell records. Supplied tiles, edits, floor measurements, occupancy and displaced objects use the current world. These changes run on the CPU. Collision timing, the rules for replay, impulses and ecological step size are unchanged.

**Identical inputs.** Run `node tools/asset-studio/bench-wildlife-handoff.mjs /path/to/control` with dependencies in both checkouts. The runner alternates execution order, queues one or two 125 ms decisions with replies withheld, and surveys three water steps per decision. It compares candidate counts and first crossings, resident positions, velocities, state, energy and refuges, simulation time, food patches and resources after each handoff. The first handoff warms both runs. Each row times ten more handoffs and 45 index builds. These are CPU timings on the Mac i9-8950HK in Node 22.22.2. They exclude snapshot preparation and browser message delivery.

| Seed and search | Replay median, ms | Replay p95, ms | Mean index build, ms | Median index build, ms |
| --- | ---: | ---: | ---: | ---: |
| 2187 local | 356.6 → 178.3 | 623.6 → 368.1 | 0.973 → 0.287 | 0.884 → 0.017 |
| 2187 local repeat | 372.7 → 253.5 | 658.0 → 453.6 | 1.231 → 0.355 | 1.042 → 0.018 |
| 2191 local | 330.7 → 205.0 | 578.9 → 403.9 | 1.318 → 0.335 | 1.108 → 0.013 |
| 2187 unbounded | 343.2 → 186.8 | 569.3 → 409.9 | 2.241 → 1.375 | 1.726 → 1.124 |

All compared values matched b759e97 exactly for 1,341 residents and 16 decision ticks in each pair. The local searches saw 531 and 348 candidates including repeats. The `--all` search removes the spatial bound as for a rebound beyond the initial search area and saw 76,308 candidates. Use `--seed=2191` for the second beach. Each updated run reused 37 lists in 48 searches including warmup. Median replay fell 32–50%. With ten timed replays the p95 is the slowest sample. Separate collision tests compare hits, misses, a target moving clear on synchronization, a second throw after recoil and momentum at different sizes to a fresh search.

**Live beach.** Seed 2187 at 200% LOD and 1632 × 918 on the same Mac with Chrome, ANGLE Metal and a Radeon Pro 560X. School, spine and hearing kernels reported validated WebGPU in the worker. Other decision logic, local replay and contact searches ran on the CPU. The two `pressureEdits` runs measure playback through 14 scoops and drops. The two `contactEdits` runs repeat those actions with per-tick tracing and `BEACH_SKIP_PROFILE=1` to avoid collecting a CPU profile. They ran independently. Neither matching seeds nor matching actions guarantee identical interruption times. The table sums simulated and elapsed time before taking their ratio. Settling is the first four simulated seconds after the last drop.

| Scenario | Build | Overall | Settling | FPS | Frame p95, ms | Replay ms/s | Decision startup ms/s |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Playback | b759e97 | 0.379× | 0.358× | 1.58 | 976.8 | 109.3 | 38.5 |
| Playback | Updated | 0.415× | 0.332× | 1.60 | 924.3 | 44.5 | 18.2 |
| Traced | b759e97 | 0.408× | 0.373× | 1.62 | 956.2 | 30.2 | 8.6 |
| Traced | Updated | 0.426× | 0.372× | 1.68 | 944.7 | 32.0 | 9.5 |

Times in ms/s are per simulated second. In the traced pair target indexing fell from 39.34 to 22.67 ms/s. The updated run reused a list in 707 of 969 builds. The control made 970 builds. Local shelter queries fell from 9.92 to 2.19 ms/s, though the updated run replayed four ticks compared with two in the control. Neither change removes the need to synchronize. In the playback pair the updated run had two interruptions totalling 555 ms during settling and the control had none. The traced pair had none during settling on either build. All four runs were slower than the earlier session near 0.55×. Compare within each pair. These measurements do not establish a sustained speedup.

**When the worker finished.** `bench-beach.mjs` joins replies to the interrupted work using the worker epoch and decision tick. The clocks are aligned by their time origins. The queue spans submission to the start of a tick. Batching includes waiting for the next tick or timer and preparing the patch. Delivery runs from posting the patch to entering the receiver. Application ends when the patch is published to the main simulation. Ticks in a batch share its delivery and application times. Each entry below gives the median and p95 in milliseconds. Stage quantiles are independent.

| Traced edits | Applied ticks | Queue | Solve | Batch | Delivery | Apply | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| b759e97 | 320 | 0.8 / 253.3 | 151.9 / 248.6 | 90.0 / 267.6 | 221.5 / 422.1 | 7.8 / 13.8 | 531.1 / 828.6 |
| Updated | 318 | 2.4 / 251.6 | 146.9 / 210.7 | 88.0 / 247.8 | 233.1 / 426.9 | 7.7 / 13.3 | 508.8 / 804.6 |

Both causes from the earlier investigation occurred in the control. During scoop 3 the worker finished 69 ms **after** the local replay began. During drop 8 it had already finished 208 ms earlier and posted its patch 118 ms before replay began. The main thread had yet to process that message and spent 465 ms repeating the work. The CSV counts early acknowledgements separately from later evidence found in replies for superseded epochs. Missing timing data means completion is unknown. In the updated trace all four replayed ticks were solved when replay began and three already had patches in transit. Only one had been acknowledged on the main thread.

**Shelf travel.** Both visits reused the same destination. The first survey took 112.6 ms in the control and 112.3 ms in the update. Neither resurveyed on the second visit. In the control the first arrival incurred two handoffs, one finishing on the worker 22 ms into replay and one with no surviving timing reply. In the update the return to the beach incurred two handoffs (1,278 and 396 ms). The first of those interrupted two ticks. One had finished 47 ms earlier but the other was still running, so the combined patch had yet to be sent. The updated beach reused 311 of 393 target lists across the trip. The CPU speed limit dipped to 68% in the travel control. The other five runs reported 100% at each four-second sample. Treat the travel observations as evidence of interruption timing only. The early travel control predates the shelter timer and reuse counter.

**Remaining work.** Test whether the main loop can service pending replies between existing physics slices before it advances into a new contact step. Check the same hit, escape, miss and second impact against the synchronous control. Never delay an impulse, advance an animal twice or use an obsolete patch. Measure end-to-end publication alongside the 125 ms decision budget and repeat playback on saved terrain and RTX.

## Loose objects during shoreline edits

December 29, 2026 · [Playback windows](shore-contacts-2026-12-29.csv) · [Diagnostic windows](swash-trace-2026-12-29.csv) · [Numerical checks](../../tests/studio-swash-contacts.test.js)

**Where the work went.** In the first four seconds after release 14, the initial diagnostic saw 97 water ticks, 236 loose bodies per tick, 50 initially awake and only 21 in the swept contact graph. The solver averaged 41.4 substeps and reached the limit of 48 on 26 ticks. It visited 147,373 candidate pairs. There were 3,143 ordinary overlaps and three fitted contact patches. A resting contact can contribute on many consecutive substeps.

**What changed.** The first integration pass now records all participants in body order, including sleepers. Only these bodies need further integration during the tick. Fitted shells keep a separate list for recording their starting pose and updating sand support. A candidate retains its contact radius through the tick, including the rest spacing of adjacent gel sections.

For a shelf plane, projecting the upright collision envelope depends on the plane normal, radius and thickness. These projections survive translation and spin. Resizing the grain or replacing the planes after cutting the shelf invalidates them. Every substep still checks separation and solves the current contact, including cuts and sliding friction. This cache assumes the existing axisymmetric envelope. An oriented moving support would also need its current relative orientation. The solver remains on the CPU with the same step sizes, ordering and impulse laws.

**Matched replay.** Run `node tools/asset-studio/bench-pool-exchange.mjs --mixed` for contact counts. Append a checkout of `d7c02bb` with dependencies for alternating execution and exact comparisons each tick. Run `--rolling` instead for the original 779-stone control. Node 22.22.2 on the i9-8950HK, 160 ticks of 1/24 s per pair, last 120 timed.

The [mixed fixture](../../tools/asset-studio/bench-mixed-swash.mjs) uses the fourteen edited piles, 209 stones across the strand, two eight-section gel deposits, a tilted shelf, fixed driftwood and 801 passive wildlife targets. Each release adds a stone and a spinning valve. It exercises 4,506 substeps, 200 fitted patches, 74 shelf contacts and 2,569 surface contacts. It deliberately loads the wood more often than the beach run. The targets coast and receive recoil. Decisions, handoff, sand bearing and free timber dynamics are outside this fixture.

All three pairs of each workload agreed on all 800,800 water column updates and 38,351 wake records per run. Peak volume error was 2.92 × 10⁻¹³ m³ or less. The 38,660 mixed and 124,640 stone-only body states matched exactly, including lift, velocity, spin and orientation. The mixed comparison also checks target positions and velocities, gel link history, contact heat and candidate counts.

| Workload | Motion median in ms, control → final | Motion p95 in ms, control → final |
| --- | --- | --- |
| Mixed | 11.949 → 12.067 · 13.008 → 12.558 · 12.226 → 12.026 | 21.017 → 19.332 · 21.417 → 20.807 · 21.479 → 20.179 |
| Stones | 4.127 → 4.020 · 3.864 → 4.035 · 4.216 → 4.235 | 8.893 → 8.474 · 8.245 → 8.557 · 10.395 → 9.856 |

The first pass made separate scans to collect participants and pair radii. The stone-only medians rose in three pairs by 0.06–0.16 ms. Folding that work into the existing passes left no consistent median direction. Mixed p95 fell in all three final pairs.

**Full playback.** Run `pressureEdits` in the [local setup](#what-ran) with seed 2187, 200% LOD, 1632 × 918, Radeon Pro 560X. Each row combines the six measured windows on a fresh page. Settling covers the first four simulated seconds after the last drop. Combined time includes timber preparation and wildlife catch-up during possible contacts. The last column excludes timber preparation and all nested timers, including replay. Both costs are milliseconds per simulated second.

| Build in run order | Overall | Settling | FPS | Frame p95, ms | Combined | Stones only |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| d7c02bb | 0.545× | 0.470× | 2.18 | 641.3 | 212.9 | 157.6 |
| First pass | 0.569× | 0.526× | 2.23 | 647.0 | 189.4 | 138.6 |
| First pass | 0.573× | 0.533× | 2.24 | 630.6 | 181.3 | 133.8 |
| d7c02bb | 0.541× | 0.425× | 2.13 | 731.5 | 240.7 | 162.6 |
| Final | 0.537× | 0.520× | 2.18 | 658.7 | 234.9 | 146.6 |
| d7c02bb | 0.553× | 0.512× | 2.22 | 640.2 | 199.5 | 126.5 |
| d7c02bb | 0.550× | 0.522× | 2.12 | 656.4 | 219.5 | 159.0 |
| Final | 0.565× | 0.510× | 2.14 | 651.1 | 180.7 | 145.3 |

Pooling simulated time over wall time, the first pass rose from 0.543× to 0.571× overall and 0.446× to 0.529× during settling. **The gain did not repeat.** The final pairs changed from 0.552× to 0.551× overall and 0.517× to 0.515× during settling. The two comparisons went in opposite directions. Stone time excluding nested work went from 142.9 to 145.9 ms per simulated second. Synchronous replay alone varied from 32.1 to 83.6 ms per simulated second between the two final runs. Live runs have different contact histories. Use matched replay to compare the same work. The macOS CPU speed limit read 100% at every four-second check during the final pairs. The earlier pairs lack this measurement.

**Contact counts.** Run `contactEdits` for a separate trace with a CPU profile. The diagnostic CSV uses `diagnosis` for the original survey, `checked` for the first pass and `verified` for the final implementation. Empty columns indicate unavailable measurements. Counts of overlaps, fitted patches and hits include repeated contact across substeps. Profiling adds overhead, so the playback table uses separate runs.

In the final settling window, 97 ticks covered 22,816 loose body entries, 4,727 initially awake and 2,381 included in the contact graph. Gel and shelf work needed at most five substeps. Swept pairs raised the mean to 32.4 and reached 48 on 19 ticks. The solver checked 108,645 candidate pairs, with 1,785 overlaps, 11 fitted patches and 3,203 shelf hits.

Across all 967 ticks of this trace, the two old loops would visit 10,493,100 entries at the recorded body counts and step sizes. The new loops visited 1,115,908 including setup, down 89.4%. The old cost is twice the number of bodies times the substeps. The new cost includes the first integration pass, paired bodies on later passes, a survey when fitted contacts exist and each fitted start pose on every substep. Only 11,926 of 3,720,458 plane tests required a fresh support projection. These counts describe work inside the solver. The CPU profile still put 1,523 of 9,641 samples under stone advancement in the wildlife target index.

**Shelf visits.** The `shelfTravel` diagnostic moves from the swash view to the high coquina ledge at (40.08, −106.69) m, back to the beach and then to the same ledge. Each view lasts four simulated seconds. All three runs registered one new shelf on arrival and zero on return. The three-metre shore survey excludes the camera cut and the search for the viewpoint. Publication delay runs from queueing each wildlife tick through applying the worker result. A tick belongs to the window in which it was published. Replayed ticks are counted separately.

| Visit | Survey, ms | Published ticks | Median / p95 delay, ms | Replayed ticks | Synchronous replay, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| First pass, arrival | 76.7 | 30 | 537 / 1,573 | 3 | 1,478 |
| First pass, return | <0.1 | 34 | 469 / 710 | 0 | 0 |
| Final, arrival | 78.0 | 31 | 515 / 1,325 | 4 | 1,741 |
| Final, return | <0.1 | 26 | 637 / 1,300 | 5 | 1,389 |
| Final repeat, arrival | 75.0 | 32 | 542 / 1,365 | 1 | 836 |
| Final repeat, return | <0.1 | 34 | 466 / 625 | 0 | 0 |

The CSV labels these runs `travel1`, `travel2` and `travel3`. Only the last recorded acknowledgements and queue age at the handoff. The single replay there began 57 ms after queueing, before the main thread had received a positive reply. A worker could still have finished with its message waiting for delivery.

A potential hit must resolve pending movement and check the target again before applying an impulse. This can cost several full decision ticks even if the animal has moved clear. The return visit can incur the same cost with the shelf already loaded. Next separate time waiting for publication from actual unsolved work at each handoff. Verify the same hit, miss and recoil outcomes against local replay before changing synchronization.

## Sparse shoreline surveys

December 29, 2026 · [Playback windows](shore-surveys-2026-12-29.csv) · [Checks](../../tests/studio-shore-sampling.test.js) · [Pile replay](../../tools/asset-studio/bench-pile-survey.mjs)

**What changed.** The 12.5 cm water grid and the 40 cm film survey share the same vertical intersection test. Each versioned deposit now projects its grains onto the stations within reach. The water footprint extends 0.44 cell widths from the centre. The film uses point samples. Both keep the sorted, nonempty spans and walk them from the current floor, so changes in support beneath a bridge still matter. Replacing the deposit or changing its version discards the projection. Moving queries and unversioned deposits keep direct intersection tests. Compressed ground indexes occupied strips and still reads live node depths in triangular basis order.

A bilinear water sample can see columns within one cell along each axis. At the current pitch each column can therefore reach at most one distinct film station. The survey marks all copies of that station at page boundaries for the current tick. A finer pitch with overlapping supports, or a snapshot missing coordinates, uses the full query. Selection, spectral interpolation, wetting history, resolution, solver steps and the 60 FPS ceiling are unchanged. The CPU prepares the inputs and WebGL 2 advances the film.

**Where time went.** Run `node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/shore surveyEdits` in the [local setup](#what-ran). The diagnostic uses a fresh fourteen-dig beach and a 500 µs CPU sampling interval. Inspect `shore.cpuprofile` separately from playback. In the control at `0fa484b`, 2,184 of 5,387 samples under `Pools.forceColumns` included the wave driver (40.5%) and 1,790 included the bed survey (33.2%). Under the optical fill, 15,297 of 21,430 included the water height (71.4%). These are inclusive call-tree estimates. Inlining can charge work to the caller.

Excluding transport, 5,044 samples landed in wake preparation. Projecting the two layer velocities took 1,223 and sampling the background and local flow took 832. Strain and eddy viscosity took about 136 combined, counting the arithmetic at lines 290–296 of the control's `wake.js` and the two stress functions. Transport took another 5,108. Reusing the face's current depth limits and precomputing the two full-window phases gave inconsistent gains in the reversal test. Both experiments were removed. The original two wake buffers and clipping are intact.

**Moving deposits.** Across 4,153,809 column visits on bed refreshes, 77,416 (1.86%) overlapped a supported grain horizontally. Of 317 changes of deposit snapshot, 304 changed the ordered grain geometry, including arrivals and removals. A separate diagnostic found 1.94% and 294 of 307. Horizontal overlap can still leave a vertical gap. The diagnostic also records the underlying ground and active stations inside the broad envelope. It adds work and is excluded from the live timing table.

Run `node tools/asset-studio/bench-pile-survey.mjs /tmp/shore/piles.json /path/to/control` against a checkout of `0fa484b` with dependencies. The replay prescribes the captured floor and grain motion, without stepping the animals or the rest of the water grid. After four warm-ups, twelve passes alternate the order of the builds. All 560,967 elevations across 753 surveys agreed exactly. Grains raised the floor on 32,021 visits. Median time for the complete deposit query replay fell from 112.98 to 51.10 ms (54.8%).

**Matched controls.** These timings use Node 22.22.2 on the i9-8950HK. Supply the control checkout as the last argument to each command. Execution order alternates within a pair.

- `node tools/asset-studio/bench-swash-survey.mjs` checks 1,984,279 forcing nodes including shared and interpolated edges and a separate case with 49,643 shelf columns. In three pairs, median survey time went from 9.27 to 7.69, 8.75 to 7.71 and 8.64 to 7.60 ms. The five-shelf medians changed by less than 3% in either direction. Shelf p95 varied widely.
- `node tools/asset-studio/bench-pool-exchange.mjs --bed-replay` keeps the fourteen supported piles in prescribed positions. Median water step time changed from 8.79 to 8.61, 8.94 to 8.79 and 8.49 to 8.46 ms. The p95 rose in all three, by 0.10–0.79 ms. Each pair matched all 800,800 column records and 38,351 wake records. Removing the flag runs the original changing-bed control.
- `node tools/asset-studio/bench-pool-exchange.mjs --tank=8` uses 5,005 closed columns. Three contacts load the upper, middle and bottom layers every seventh step. Their horizontal direction reverses halfway through the 160 steps. Repeat with `--tank=3` and add `--still` for the quiet control. Both loaded tanks matched all 3,701 wake records. Maximum water imbalance was below 4 × 10⁻¹² m³. The quiet 8 m control had no wake and zero residual.
- `node tools/asset-studio/bench-shore-kernels.mjs --wake-cycle` checks 415,238 transported records across repeated reversals. The [long wake tests](../../tests/studio-wake-street.test.js) also exercise rotation and the finer timestep.

**Live beach.** Each `pressureEdits` run used the same [setup](#what-ran) at seed 2187, 200% LOD, 1632 × 918 on the Radeon Pro 560X. The table follows run order. Each rate divides simulated seconds by wall seconds over the six measured windows. The settling window starts immediately after the last release. All four reported a maximum WebGL 2 film error of 1.2 × 10⁻⁶ and zero scene GL errors. The CPU speed limit reported by `pmset -g therm` stayed at 100% throughout.

| Build | Overall | Settling | FPS | Frame p95, ms | Survey µs/page | Survey ms/s simulated | Bed and waves µs/column |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0fa484b | 0.551× | 0.469× | 2.14 | 713.5 | 79.82 | 355.3 | 0.820 |
| Updated | 0.522× | 0.417× | 2.16 | 714.4 | 72.84 | 321.2 | 0.856 |
| Updated | 0.534× | 0.411× | 2.09 | 679.9 | 70.98 | 315.4 | 0.835 |
| 0fa484b | 0.546× | 0.499× | 2.06 | 659.0 | 81.37 | 360.9 | 0.879 |

Across both pairs, survey time per active page fell 10.8% and the complete film update fell from 378 to 342 ms per simulated second. Bed and wave forcing stayed close at 0.849 versus 0.846 µs/column. **Full playback fell from 0.548× to 0.528×.** The first four simulated seconds after release fell from 0.484× to 0.414×. During that window stones and timber took 188 and 209 ms per simulated second in the controls and 277 and 412 ms in the updated runs. The wildlife tick including publication averaged 137 versus 145 ms overall. The live runs vary in worker timing, contacts and active water columns. They do not isolate the cause of the slowdown.

**Loose object check.** Run `node tools/asset-studio/bench-pool-exchange.mjs --rolling /path/to/control`. Place 779 stones of five thicknesses on the edited grid. The same waves, wetting and fourteen edits drove both checkouts. All 124,640 stone states matched in position, support, velocity, orientation, spin and travel. 745 stones ended more than 12.5 cm from their starts. Median motion cost fell from 5.22 to 4.21, 7.06 to 5.69 and 6.68 to 5.69 ms. The control excludes wildlife, loose timber, gel deposits, grab constraints and mixed rigid bodies. The next comparison should count active contacts, paired bodies and contact substeps in the live settling window and replay the same mixed load before changing the contact law.

## Water flow around edited sand

December 29, 2026 · [Live windows](shore-bed-2026-12-29.csv) · [Matching grid and contact checks](../../tests/studio-shore-stations.test.js) · [Edited bed replay](../../tools/asset-studio/bench-shore-bed.mjs)

The CPU solver stages the two positive faces of an interior column from its packed neighbours. At an open edge it visits all four directions in the original order whenever the exterior could contribute. A quiet or dry owner can still receive water from a disturbed neighbour. The grid remains 12.5 cm, the local wake spacing 6.25 cm and the nominal water step 1/24 s.

A cut node contributes to triangles at most one ground cell away. The fixed survey skips lookups outside the rectangle enclosing those triangles. It also keeps the sorted vertical intersections of a station with a versioned pile of settled grains. Each step still walks those spans upward from the **current** sand elevation. A gap beneath a bridge can close and reopen. A moved station, changed footprint or replaced pile gets a new survey. Moving contacts and unversioned piles keep the direct intersection test. Weak references let retired columns and old snapshots go. The extra storage scales with stations inside the pile bounds and their intersections.

**Matched CPU runs.** On the i9-8950HK with Node 22.22.2, run `node tools/asset-studio/bench-pool-exchange.mjs --bed-replay /path/to/control` with dependencies in a checkout of `c855117`. Omit the flag for the original changing-bed control. Each pair alternates execution order over 160 steps and times the last 120. The replay uses the same wave, wind and pressure changes, fourteen spherical scoops of radius 16 cm, their supported piles, compression, relaxation, moving sand and twelve attempted strokes per step for the first 140 steps. The final twenty steps let the wakes decay. Pile positions are prescribed boundary inputs. The test includes gathering and publishing wakes and excludes rendering and the wildlife worker.

| Scenario and pair | Control median / p95, ms | Updated median / p95, ms |
| --- | ---: | ---: |
| Edited sand 1 | 9.275 / 15.601 | 7.876 / 14.235 |
| Edited sand 2 | 9.236 / 14.042 | 7.597 / 12.481 |
| Edited sand 3 | 9.077 / 14.410 | 7.719 / 13.076 |
| Original 1 | 4.803 / 6.158 | 4.834 / 6.289 |
| Original 2 | 4.632 / 5.595 | 4.501 / 5.408 |
| Original 3 | 4.536 / 5.517 | 4.424 / 5.434 |

The edited median fell by 15.0–17.7%. The original median ranged from 0.6% higher to 2.8% lower. Each pair matched 800,800 column records, falling sheets, water and impulse accounts and, for the edits, 38,351 exported wake records. Maximum absolute water balance error was below 3 × 10⁻¹³ m³. The [direct neighbour walk](../../tests/studio-shore-stations.test.js) also checks the sequence of face visits through drying, retirement, slot swaps and reactivation.

**Live beach.** Run `node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/bed pressureEdits` in the [local setup](#what-ran). Each run started on a fresh page at seed 2187 with a stationary camera, 200% LOD and 1632 × 918 pixels. The Radeon Pro 560X ran WebGL 2 film and validated WebGPU school, spine and hearing kernels. The maximum reported film error was 1.2 × 10⁻⁶ with zero scene GL errors. All 182 readings from `pmset -g therm` at two-second intervals reported a 100% CPU speed limit. The limit does not measure clock frequency.

| Run order | Physics overall | First settling window | FPS | Frame p95, ms | Staging, µs/column | Bed and wave forcing, µs/column |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| c855117 | 0.600× | 0.514× | 2.38 | 632.0 | 0.558 | 0.762 |
| Updated | 0.615× | 0.585× | 2.38 | 603.5 | 0.534 | 0.783 |
| Updated | 0.596× | 0.548× | 2.33 | 605.6 | 0.524 | 0.789 |
| c855117 | 0.604× | 0.492× | 2.27 | 667.6 | 0.586 | 0.783 |

Across both pairs, staging transfers took 7.6% less time per column, and face exchange including the pressure solution and application took 4.5% less. Bed and wave forcing took 1.7% more per column. The replay deliberately keeps supported piles in place. Live contact histories and bed occupancy differ across runs. The first four simulated seconds after the final drop went from 0.503× to 0.566×. Across all windows, total simulated time divided by total wall time was 0.602× and 0.605× respectively. The two pairs disagree on the direction of the overall change, so a general playback improvement remains unconfirmed.

**Wake experiments.** Tried storing separate addresses, direct references, linking vertical samples, sharing the sample and transfer index, and inserting directly into the receiving map. The [complete wake cycle](../../tools/asset-studio/bench-shore-kernels.mjs) with `--wake-cycle` agreed on all 415,238 records. Direct insertion took 4.66–4.82 ms against 3.85–4.14 ms, and the shared index took 4.04–4.20 ms against 3.93–4.15 ms. None showed a reliable saving worth the storage or complexity. Kept the existing solver and both buffers.

## Shore pressure and wake transport

December 28, 2026 · [Edited beach windows](shore-pressure-2026-12-28.csv) · [Rebuild and wake checks](../../tests/studio-shore-reuse.test.js) · [Pressure law and resolution](../physics/SHORE-WAKE.md#pressure-and-grid-resolution)

The CPU solver still advances 12.5 cm columns and 6.25 cm local wakes. It gathers bed elevation, sea level, applied pressure and impulses per column before exchanging water. When a falling sheet lands, it refreshes the receiving column. This uses six additional doubles per allocated column (48 bytes). The pressure correction starts at zero, so only the diagonal contributes on the first of the six sweeps. Two wet sides above the same sill exchange water and tracer directly. A drop below that sill can still put both in flight. Only the scratch corrections reset each step. A sustained external load keeps its remaining impulse and duration.

Wake transport, contact impulses, simulation resolution, the time step and worker payloads are unchanged. Both wake maps remain available to callers. The optional profiling mode measures stages from outside the solver.

**Identical inputs.** Run `node tools/asset-studio/bench-pool-exchange.mjs /path/to/control` and `node tools/asset-studio/bench-shore-kernels.mjs --wake-cycle /path/to/control` with a checkout of `bdf0bad` and dependencies. Node 22.22.2 on the i9-8950HK, 160 steps per comparison, alternating order each step, last 120 steps timed. The water comparison applies the same changing wind, tide, bed and loads at 24 Hz to 5,005 columns. The wake comparison covers contact sampling, impulses, transport and writing the next snapshot. It matched all 415,238 serialized face records.

| Matched pair | Control median / p95, ms | Updated median / p95, ms | Median reduction |
| --- | ---: | ---: | ---: |
| Water 1 | 5.832 / 7.013 | 4.931 / 6.189 | 15.4% |
| Water 2 | 5.643 / 6.785 | 4.868 / 5.983 | 13.7% |
| Water 3 | 5.616 / 6.465 | 4.783 / 5.827 | 14.8% |

Every pressure comparison matched all 800,800 column records plus airborne transfers and the exchange and impulse accounts. The peak water budget residual was below 1.57 × 10⁻¹³ m³. The original and centered transport controls separately matched all 800,800 column records each, with residuals below 2 × 10⁻¹³ m³. Compare within each pair. Absolute times vary, including against the [earlier pressure comparison](../physics/SHORE-WAKE.md#cpu-cost).

**Live beach.** Run `node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/pressure pressureEdits` with the [local setup](#what-ran). This repeats the [fourteen edits](#pool-exchange) on a fresh page at seed 2187 and 200% LOD, 1632 × 918 in muted headless Chrome on the Radeon Pro 560X. The pressure sweep ran inside the solve on the older build, so its separate field is empty. Weight rates by wall time, stage costs by simulated seconds and per-unit costs by counts.

| Run | Physics rate | Pool ms / sim s | Exchange µs / column | Wake µs / donor |
| --- | ---: | ---: | ---: | ---: |
| 1 · updated | 0.618× | 375 | 0.901 | 1.408 |
| 2 · bdf0bad | 0.612× | 410 | 1.069 | 1.437 |

The updated build spent 94.9 ms per simulated second on face exchange. Gathering and staging transfers took 57.6 ms, the pressure solve took 14.1 ms including 9.3 ms for all six sweeps, and applying the corrected transfers took 23.3 ms. In the CSV, assembly is the exchange time left after subtracting solve and application. Wake preparation is the wake time left after transport, covering velocity sampling, strain and substep selection. It took 73.5 ms, close to transport at 76.3 ms. Packing the outgoing wake took 1.0 ms of the 4.5 ms pool snapshot. Nested times overlap.

Face exchange took 15.7% less time per column. The full scene ran at nearly the same rate. Holding rose from 0.509× to 0.570× and the first settling window fell from 0.583× to 0.477×. These windows have different contact histories and column counts, so one pair cannot establish a change in overall playback. The Mac reported a 100% CPU speed limit at all 94 readings two seconds apart. That limit does not measure the actual clock frequency. Both runs reported maximum WebGL film error 1.2 × 10⁻⁶ and no scene GL errors.

**Wake trials.** The timing boundaries matter. Reusing the transport index in place of the two wake maps cut the isolated cycle median by 7–10%, with exact agreement on all 415,238 exported faces. But the previous donor buffer was unavailable for the [induced current check](../../tests/studio-currents.test.js). Two instrumented runs also reached only 0.400× and 0.399× physics speed against 0.467× and 0.468× for the control. A second trial kept both maps and reused the column lookup for two halves of the same column. Its median cycle time ranged from 0.8% lower to 4.1% higher across three pairs, again with exact outputs. Both trials were dropped. Keep the full cycle in comparisons so moving work between contact, transport and publication cannot masquerade as a gain.

## Pool exchange

December 28, 2026 · [Recorded windows](pool-exchange-2026-12-28.csv) · [Numerical checks](../../tests/studio-pool-exchange.test.js) · [Rock and pool currents](../physics/SHORE-WAKE.md#flow-after-shoreline-changes)

The 12.5 cm hydraulic grid receives waves from a half-metre lattice. Interior columns and their open edges now retain the spectral coordinates of their shared lattice points. Each step evaluates the moving spectrum, tide, attenuation and breaker sections again. The last user of a block releases its sample references. Each stationary column keeps its ground survey through edits. A changed storm record or replacement of the fine sand field invalidates that survey. Mobile sand, cuts, solid deposits and the supported mound surface can change independently.

**Matched CPU comparison.** Run `node tools/asset-studio/bench-pool-exchange.mjs /path/to/control` using a checkout of `3afaa8e` with dependencies. On the i9-8950HK with Node 22.22.2, each of three runs alternated evaluation order for 160 steps at 24 Hz and timed the last 120. Each step changed the bed. The wind, sea level, crests, pressures and impulses varied over the run. The mound footprint stayed fixed to separate timing from the corrected discharge reset. All 800,800 column records in each run matched across 17 fields, with identical water in flight, external exchange, infiltration and impulse ledgers. The peak absolute volume residual was 1.78 × 10⁻¹³ m³.

| Per step | Control, ms | Updated, ms |
| --- | ---: | ---: |
| Median | 6.62–7.29 | 5.74–6.26 |
| 95th percentile | 12.19–12.64 | 7.08–8.53 |

A separate experiment reused the full-window trigonometric terms and wet bounds in wake transport. [The paired wake workload](../../tools/asset-studio/bench-shore-kernels.mjs) matched all 415,238 serialized face records. Median time fell by 2–5%, but the 95th percentile rose in all three runs. Discarded that change. The wake solver is unchanged.

**Live beach.** Run `node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/pools poolEdits` with the [local setup](#what-ran) against each build. This optional trace runs the same fourteen grips and releases as [the surface survey](#water-surface-surveys), including five initial seconds, four seconds settling and the two later windows. It counts water cells entering each step and wake donors entering each transport substep. The three new stage timers are blank for the control, where these stages ran inline. Timing never enters the solver.

Seed 2187, fresh page, 200% LOD, 85% resolution (1632 × 918), muted headless Chrome on the Mac. Water dynamics and the survey ran on CPU. The Radeon Pro 560X ran the WebGL 2 film with maximum validation error 1.2 × 10⁻⁶. The WebGPU wildlife worker reported successful validation. No graphics errors were reported.

| Run order | Physics, all windows | First four seconds settling | Later windows | Pool ms/sim s, all windows | µs per column excluding wakes |
| --- | ---: | ---: | ---: | ---: | ---: |
| 3afaa8e | 0.534× | 0.507× | 0.495× | 482 | 2.824 |
| Updated | 0.493× | 0.477× | 0.430× | 479 | 2.554 |
| Updated repeat | 0.345× | 0.243× | 0.315× | 664 | 3.722 |
| 3afaa8e repeat | 0.328× | 0.378× | 0.329× | 692 | 4.041 |

The first pair had 100% CPU speed limits at the recorded spot checks. The reverse pair reached 39% during each run, with 52% between them and 50% at the end. These are readings from `pmset -g therm`. The full timing history between readings is unknown. Contact timing and active cell counts also vary. Across the two runs per version, total simulated time divided by total recorded wall time was 0.407× for the control and 0.405× for the change. The two settling windows were slower in the updated build. The repeated measurements support a lower cost per column across the whole run. They do not establish a gain in overall playback.

**Settling breakdown.** The first updated settling window measured 568 ms per simulated second in pool updates. Wakes used 225 ms, including 113 ms moving circulation between faces. The other stages measured 128 ms for bed refresh, tides, loads and arrivals, 45 ms for momentum transport, 112 ms for interior and exterior water exchange, 32 ms for mixing, seepage and retirement, and 22 ms for bank reconstruction. The bed changed on 95 of 98 steps. Timings include nested work, so do not add the wake transport time twice.

**Next work.** The [pressure comparison](#shore-pressure-and-wake-transport) now measures wake publication and the [edited bed replay](#water-flow-around-edited-sand) holds sand inputs and strokes constant. Split the remaining preparation time into velocity sampling and strain per substep. Repeat under stable clock limits with saved terrain and on RTX. Keep the fixed simulation step and use the [shelf pulse](../physics/SHORE-WAKE.md#flooding-a-natural-shelf) to guard against temporal changes to flow.

## Water surface surveys

December 28, 2026 · [Recorded windows](swash-2026-12-28.csv) · [Water queries](../../tests/studio-swash-survey.test.js) · [Rock shelves](../../tests/studio-shelf-survey.test.js) · [Storm support](../../tests/studio-overwash-contacts.test.js)

The 12 Hz film measures the moving water over each 4 m patch. It still uses 11 × 11 forcing nodes with the existing coarse interpolation, shared edges and 32 × 32 transport grid. Fixed points keep the grid address and two interpolation weights for each spectral band. Each pass shares the two neighbouring surf sections along a strip. The CPU rejects a crest, scoop or pool lookup only outside its possible footprint. A resting depression can still hold water between disconnected live pools. These measurements supply the optical film only. The finite water volume, velocity, material history and wave clocks remain in the simulation.

**Isolated checks.** Run `node tools/asset-studio/bench-swash-survey.mjs /path/to/control` against a checkout of `444ca4b` with dependencies. Three runs on the i9-8950HK, Node 22.22.2, alternating evaluation order. Ranges below span the three medians or 95th percentiles. The film comparison times selection and input preparation without transport, GPU submission or drawing. It compares all 96 updates and times the last 80. It changes tide, wind, ground, camera, pool positions and occupancy, with curved breakers, ripples and a scoop. The shelf comparison uses the same generated geometry in both versions, with four warmups and 20 measured passes.

| CPU work | Median ms before → after | 95th percentile ms before → after | Agreement |
| --- | ---: | ---: | --- |
| Water survey | 12.34–12.90 → 9.43–10.12 | 18.85–20.71 → 15.13–18.99 | All input arrays matched exactly across 1,984,279 active nodes including shared edges and interpolation |
| Five shelves | 115.93–119.28 → 41.56–42.85 | 138.14–154.71 → 52.31–71.90 | All 49,643 column keys, positions, heights and their iteration order matched |

**First visit.** In a separate CPU profile, assembling resting water took about 280 ms of a 415 ms film update, including 173 ms testing vertical lines against rock faces. Opposing face planes now bound the horizontal extent of each row before exact vertical clipping. The interval can only shrink, so a disjoint pair ends the query. Tests include inverted axes, grazing edges, eroded terraces, gaps and the water retained behind their outlets. Rock generation and finding outlets still run on first use.

**Browser comparison.** Run `node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/water swashEdits opticsSwash` with the [local setup](#what-ran). The control ran edits first. Both later runs reversed that order. The CSV labels the first pass `survey` and the repeat after the fine bed restore checks `final`. Each case used a fresh page on seed 2187 at 200% LOD and 85% of 1920 × 1080 (1632 × 918). The CPU ran the surveys, sand and fluid dynamics. WebGL 2 on the Radeon Pro 560X advanced the film with maximum validation error 1.2 × 10⁻⁶. The wildlife worker validated its WebGPU kernels. The Mac reported a 100% CPU speed limit at each recorded check around these runs. Neither saved player terrain nor the RTX machine was measured.

| Measurement | Control | Survey | Final |
| --- | ---: | ---: | ---: |
| Fourteen edits and recovery, all recorded windows | 0.487× | 0.554× | 0.545× |
| First four seconds of settling | 0.459× | 0.524× | 0.498× |
| Later six and eight second windows together | 0.445× | 0.511× | 0.530× |
| Mean water survey per update across edit run | 41.57 ms | 30.70 ms | 30.74 ms |
| Mean survey cost per active 4 m patch | 119.85 µs | 88.52 µs | 88.56 µs |
| Mixed object drop and roll | 0.212× | 0.232× | 0.229× |
| Longest film update during drop, 293 active patches | 330.3 ms | 194.1 ms | 185.4 ms |

The fourteen edits include five unedited simulation seconds, fourteen holds and releases, four seconds settling and two later windows of six and eight seconds separated by an unmeasured four seconds. The 32 objects include balls, cups and lenses, with 14 wall seconds dropping and 12 rolling. Rates divide total simulated time by total recorded wall time. Each run has different contact timing and can overshoot the measurement window. The unedited window alone went from 0.823× to 0.819× and 0.868×. These runs do not establish a general frame rate gain.

`film_survey_ms` is CPU time between preparing the atlas and submitting the step. `film_step_ms` measures submission on the main thread. No isolated GPU duration is inferred. Timers overlap. The grain count excludes cached resting groups, and terrain replacement counts a changed array on an existing tile. Pool exchange is the signed change in the external water ledger. Different time windows and different impacts change that volume.

**Next work.** In the final settling window, pool updates took 502 ms per simulated second, the film 421 ms, grain contacts 73 ms and collision terrain 12 ms. There were 91 moving or disturbed grains per solve on average and 280 collision tile replacements over 4.05 simulated seconds. The [pool comparison](#pool-exchange) separates the stages of that cost. The mixed run still spent 2.88 seconds in five wildlife replays. First visits to large shelves still cause a visible pause. The 1× goal remains open.

## Shoreline contacts and wake transport

December 28, 2026 · [Measured windows](shore-contacts-2026-12-28.csv) · [Dune checks](../../tests/studio-formation-replay.test.js) · [Wake and cutting checks](../../tests/studio-shore-kernels.test.js)

The [beach runner](../../tools/asset-studio/bench-beach.mjs) now has two optional contact traces. Use the [same local setup](#what-ran) and run `node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/contact opticsTrace opticsMixed`. Point this runner at a second server on `9ae8339` for the control. Both release 32 loose bodies from 1.7 m. Trace uses the original 16 glass and 16 mirror balls. Mixed replaces half with eight mirror cups and eight convex glass lenses.

One launch per case and build, fresh seed 2187, stationary view, 200% LOD, 1632 × 918, muted headless Chrome on a Mac with a Radeon Pro 560X. The control ran mixed first, then balls. The update ran balls first, then mixed. The CPU ran the contact and wake solvers. WebGL 2 ran the water film with maximum validation error 1.2 × 10⁻⁶. The wildlife worker validated its WebGPU school, spine and hearing passes. macOS reported a 100% CPU speed limit with no recorded thermal warning immediately after the trials. Continuous speed readings were unavailable.

| Load | Physics during drop | Physics while rolling | Combined physics | Time in contact replay | Wake µs per input face |
| --- | ---: | ---: | ---: | ---: | ---: |
| Balls, control | 0.178× | 0.320× | 0.243× | 3.80 s | 6.20 |
| Balls, updated | 0.205× | 0.414× | 0.302× | 1.93 s | 3.63 |
| Mixed, control | 0.117× | 0.096× | 0.107× | 4.92 s | 5.72 |
| Mixed, updated | 0.160× | 0.202× | 0.179× | 3.07 s | 3.56 |

Each window runs for at least 14 and 12 wall seconds respectively, starting on Play. Combined rates divide total simulation time by total elapsed time. A long frame can extend a window. Different amounts of simulated time and worker publication timing change when contacts occur. The five mixed replays moved from all five in Rolling to three in Drop and two in Rolling. Compare both windows together. The timers overlap. Wake counts come from the active pool at entry to each advance, before substeps. Discarded an earlier comparison with an unbound wake timer. The runner now rejects an empty trace.

**Dunes.** Contacts can bring pending wildlife decisions back to the main thread. In the ball drop there were two replays in each build. Main-thread dune solves during that window fell from 496 to 119. Replays now borrow immutable formation fields from the beach when the survey inputs match. The preview worker also copied 13.92 MiB of missing fields per launch, capped at 16 MiB of array data. Missing fields still solve on demand. Wind, damaged shelter, ripples and animal inputs come from the queued time. Startup copying falls outside these windows.

**Cuts and water.** A separate CPU profile attributed 26% of mixed main-thread samples to the cutting path. Bounds in material coordinates now reject distant sweeps before polygon clipping. Coincident planes still use the vertex test. Wake transport reuses storage for each receiving field and sampled velocity. It visits the same faces in the same order at the existing resolution.

Run `node tools/asset-studio/bench-shore-kernels.mjs /path/to/control` with a checkout of `9ae8339` and its dependencies. The [paired CPU check](../../tools/asset-studio/bench-shore-kernels.mjs) alternated order on an i9-8950HK with Node 22.22.2. It compared all 160 steps in each case, timing the last 120.

| CPU work | Median ms, control → updated | 95th percentile ms, control → updated | Equality check |
| --- | ---: | ---: | --- |
| Wakes at 24 Hz, 32 sources with six impulses each, reversing flow over a varying bed | 8.37 → 5.45 | 13.49 → 8.33 | All 415,238 serialized face records matched exactly |
| 33 edge sweeps per trial across a rotating, nonuniformly scaled beam with a bore | 4.16 → 0.85 | 5.49 → 1.61 | Notches, kerf and remaining work matched for 94 bites and 66 misses |

**Still open.** The revised mixed load spent 1,067 ms per simulated second in stone updates. Timber preparation took under 10 ms per window. The surface film still used 470–534 ms per simulated second across loads. Wildlife solve and packing averaged 271–352 ms per tick across the four revised windows against a 125 ms budget. Check restart overhead, joined assemblies, sustained edits, saved terrain and RTX before extrapolating these results.

## Vertex wobble and beach playback

December 28, 2026. Shell Island Beach, seed 2187. Chrome headless on macOS, WebGL 2 via ANGLE Metal on a Radeon Pro 560X. Wildlife worker active. Stationary camera, 1920 × 1080 at 85% resolution (1632 × 918), 100% detail. The live grid came up at 498 × 280 and full strength. The grid snaps positions after projection. Triangle counts, Gaussian counts, buffer dimensions and shading resolution are unchanged by the grid.

Measured elapsed simulation time and draw calls in four consecutive windows per launch after an eight-second warmup, allowing 0.65 s after each setting change. The windows lasted 11.1–12.3 s each. World activity evolves during each sequence. Compare the two orders before attributing a change to the grid.

| Order | Physics at 100% | Physics at 0% | FPS at 100% | FPS at 0% |
| --- | ---: | ---: | ---: | ---: |
| On, off, off, on | 0.726× | 0.670× | 2.87 | 2.55 |
| Off, on, on, off | 0.638× | 0.651× | 2.43 | 3.04 |
| Combined by elapsed time | 0.681× | 0.661× | 2.64 | 2.79 |

The sign of the difference changed with order. On this machine CPU time inside physics advancement accounted for 71–74% of wall time. The beach remains under the real-time target. In earlier instrumented runs some loose-body contacts had to complete pending wildlife decisions immediately. Rebuilding the original dunes during these replays was costly. The [survey cache](../../src/asset-studio/island-shore/aeolian.js) now reuses immutable formation data across compatible snapshots. Wind, erosion, ripple changes and local damage stay private to each history.

The [presentation queue](../../src/asset-studio/playback-pacing.js) polls the last frame's GPU fence with a zero timeout while the beach runs. A busy frame yields to the independent island timer. The same policy applies to both grid settings. In an isolated live test the browser reported a busy fence across both grid settings. With the draw count held at 12, the simulation clock advanced from 2.292 s to 2.883 s with snapping off, then to 3.675 s at 100%. Releasing the test fence let drawing resume. Main-thread rendering and simulation still share time. [Checks](../../tests/studio-beach-presentation.test.js) cover the settings, a busy or lost graphics context and two wind histories that share a revision number.

## Loose bodies and pressure chambers

December 26, 2026 · [Measured windows](chambers-2026-12-26.csv) · [Geometry and transport checks](../../tests/studio-chamber-remap.test.js)

### Rolling glass and mirrors

A loose layer of round objects can look deep in the frame of a rotating collider. The [pressure search](../../src/asset-studio/vessel-geometry.js) now measures how far the centres and capsule axes extend across the layer. A free cube of width D needs room to move a probe of width D/4 within it. If the probe centre reaches outside the convex hull of the wall axes expanded by the probe, it can move away from every wall along a separating direction. Projecting the hull and the allowed probe centres onto any normal of unit L1 length therefore bounds D by twice the projected span of the axes. A loose layer admits only a very small enclosure, if any. This tightens the distance at which walls can form a closed group. An ambiguous group still goes to the full solver.

In a separate cold trace the earlier build returned 198 candidate grids in 118 searches, including 107 grids with interior labels. Replaying the same bounds rejected all 198 before sampling the curved surfaces. Six overlapping spheres surrounding an actual void still gave the same sealed volume as the full grid. The checks also rotate, reverse and rescale open layers and change the orientation of capsule shafts.

The [beach runner](../../tools/asset-studio/bench-beach.mjs) used `opticsDrop` with 32 loose bodies and the same seed 2187 in fresh tabs. The comparison starts at `f6d4ae0`. The first run used the original followed by the geometry change alone. The repeat ran the completed change first and the original second. The drop and rolling windows cover 14 and 12 wall seconds respectively. Numbers in the search columns are CPU milliseconds per simulated second. Each pair of columns reads from the original to the revised solver.

| Window | Search before | Search after | FPS before | FPS after | Physics before | Physics after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Drop | 1,582 | 58 | 5.87 | 7.07 | 0.088× | 0.107× |
| Rolling | 2,076 | 52 | 1.46 | 3.54 | 0.182× | 0.203× |
| Drop repeat | 1,260 | 58 | 6.79 | 7.34 | 0.090× | 0.097× |
| Rolling repeat | 2,274 | 60 | 1.47 | 3.49 | 0.191× | 0.241× |

In the rolling repeat the search count fell from 94 to 24 and the simulation advanced 2.90 seconds, up from 2.35. A material update still checks for new closures. A moving object can also trigger searches between material ticks while a pressure pocket exists. The search timer includes both paths and overlaps the enclosing timers.

**1× remains open.** In the revised repeat, rolling still spent 2,606 ms on the main physics path per simulated second, including 445 ms on the water film, 263 ms on pools and 211 ms stepping rigid bodies. The wildlife worker averaged 479 ms per delivered tick against a 125 ms interval. During the initial drop, stones and timber took 1,465 ms per simulated second. The two windows cover different amounts of simulation time across builds. Avoid attributing the whole frame rate change to one timer.

### Heated vessel comparison

Run `node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/chambers vesselSealed vesselLeak vesselSpread` with the [same local setup](#what-ran). These are opt-in cases. [Six fixed stone panels](../../tools/asset-studio/bench-vessels.js) enclose a roughly 32 cm cube. The second case opens a 1.5 mm gap around the lid. The third moves every panel outward by 28 cm. Each fresh beach applies the same one-second heat input to a side wall, lifts the floor 6 mm, then returns it. The JSON includes the starting positions and panel dimensions. The trial checks that a chamber and flow actually form, that the stroke does work, and that exhaust depends on the opening.

The table covers the compression phase. Search and internal flow times are CPU milliseconds per simulated second. Reuse counts previously labelled grids found during discovery. Peak pressure includes the instant before venting. Negative work means the moving floor did work on the gas.

| Configuration | Search | Internal flow | Reused / searches | Peak gauge Pa | Work by gas J | Air out mg |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sealed | 6.73 | 282.91 | 5 / 6 | 2,670 | −62.99 | 0 |
| Lid gap | 12.20 | 346.60 | 4 / 5 | 2,724 | −63.07 | 754 |
| Spread | 3.82 | 0.55 | 0 / 5 | — | 0 | 0 |

Both chambers ran 512 gas cells. The gapped vessel had about 1,920 mm² of opening. After the floor returned, it drew in 718 mg over the recovery window. The first pressure reading within 10% of the compression rise from the pre-stroke gauge took one physics tick for the sealed vessel and two for the gapped vessel. This measures pressure recovery only. The spread control had no interior. In both enclosed cases circulation and gas exchange cost far more than finding the walls.

### Conditions for the chamber runs

The [local setup](#what-ran) used a 1,632 × 918 drawing buffer at 85% resolution and 200% LOD on the Radeon Pro 560X. Pressure ran on the CPU. The wildlife worker reported validated WebGPU. The CSV includes sampled peak JavaScript heap for the vessel trials. It excludes GPU and other process memory. For the repeat and vessel trials, a separate sample of the Mac CPU speed limit every five seconds covered each run including startup. Limits ranged from 25–50% for the revised rolling trial and 27–41% for the original. Vessel limits ranged from 25–41% sealed, 22–31% with a gap and 29–47% spread. The first pair has no speed log. Timing comparisons are indicative under this throttling.

## December 26 beach workload comparisons

[Phase timings](beach-2026-12-26.csv) · [Replay tool](../../tools/asset-studio/bench-beach.mjs) · [Numerical checks](../../tests/studio-beach-experiments.test.js)

The largest surprise was the difference between **stationary and rolling objects**. An open arrangement of solids could repeatedly trigger a complete search for a trapped gas volume. For 32 rolling balls the old search alone cost 11.15 seconds of main thread time per simulated second. It fell to 0.58 seconds. The moving scene is still well short of real time.

### What ran

Muted Chrome on the Mac, Radeon Pro 560X through ANGLE Metal, fresh world seed 2187, 1920 × 1080 scene, 85% resolution (1632 × 918), 200% LOD except where marked. The main physics loop and wildlife decisions run on CPU. The wildlife worker reported validated WebGPU for school, spine and hearing kernels, with CPU fallback. The water film used WebGL 2. The tests leave the normal presentation cap, simulation clocks and saved terrain alone.

With Vite on port 5207 and a separate muted Chrome with an empty profile and a localhost debugging port, run `node tools/asset-studio/bench-beach.mjs 5207 9482 /tmp/beach` in recent Node with built-in WebSocket. Append scenario IDs to run a subset. Each run opens and closes a fresh test tab and writes phase counters, sampled GPU times, worker timings and a summary. The `workers` run also samples the worker stacks. Thermal limits below were read separately with `pmset -g therm`.

| Scenario ID | Load and control |
| --- | --- |
| workers | Beach for 8 simulation seconds, then travel for 6 and stop for 4. Includes worker profiling in the first window. |
| again, long | Seven or fourteen wet shoreline grips. Lift by 78 cm, 31 cm radius, 72 cm spacing. Include the first grab. Settling covers the first four simulated seconds after the last release, After covers seconds 4–10 and Later covers 14–22. |
| shelf | High coquina with over 5,000 active water cells. |
| lod | Preview at 200%, then four 3.5 s live windows at 200, 100, 100 and 200%. Pool matching windows by elapsed time. |
| school | Add 300 independent baitfish to an existing Gulf pod in a 2 × 2 m patch. Follow normal feeding, movement and mortality. The first pair finished with 299 of those fish among 1,889 residents. |
| grove | Look into a myrtle oak stand, traverse the scrub and then stop. |
| night | The same beach clock set to 01:00. |
| storm | Tropical storm with full rain, observed winds 24–26 m/s. Lightning and the inventory of moving objects vary. |
| fire | Dry dune before ignition, then 12 nearby fuel sites heated by 900 kJ/kg each. About 470 kW of flaming power at the end of both 5 s windows. This tests local spread and smoke. |
| optics, optics32 | 100 glass and 100 silver mirror balls in render preview. Live physics caps authored parts at 32, so the live control uses 16 of each held fixed. |
| opticsDrop | Release the same 32 from 1.7 m above the fixed layout. Drop and Rolling are 14 and 12 **wall** seconds. Faster runs reach different physical states. |

### Measurements

The first pair compares `0407a9c` with the full optimization pass before the final school lookup change. Repeats include that change. Each entry is **drawn FPS / simulated seconds per wall second**. Preview has no physics. A CPU speed limit of 100% at a boundary does not guarantee the same clock speed throughout. Keep slower runs in the comparison. The observed differences include heat, different worker scheduling, different contacts and weather.

| Run and phase | Before | First pass | Repeat | Repeat CPU limit % |
| --- | ---: | ---: | ---: | ---: |
| storm · Storm | 2.22 / 0.33× | 8.75 / 0.86× | — | — |
| fire · Dry dune | 9.98 / 0.66× | 10.34 / 0.72× | — | — |
| fire · Dune fire | 4.56 / 1.03× | 4.84 / 1.02× | — | — |
| optics · Optics preview | 8.61 | 8.33 | — | — |
| optics32 · Optics | 14.62 / 0.80× | 14.29 / 0.81× | — | — |
| workers · Baseline | 14.73 / 0.96× | 14.73 / 0.92× | 14.69 / 0.80× | 100 → 31 |
| workers · Moving | 12.41 / 0.96× | 12.28 / 0.93× | 8.60 / 0.72× | 100 → 31 |
| workers · Stopped | 19.57 / 1.00× | 19.74 / 1.00× | 13.52 / 0.65× | 100 → 31 |
| again · Unedited | 14.56 / 1.01× | 14.82 / 0.99× | 14.32 / 0.76× | 100 → 64 |
| again · Holding | 7.96 / 0.70× | 7.88 / 0.73× | 6.26 / 0.60× | 100 → 64 |
| again · Dropped | 10.28 / 0.89× | 8.82 / 0.79× | 7.11 / 0.67× | 100 → 64 |
| again · Settling | 6.89 / 0.92× | 7.29 / 0.84× | 7.46 / 0.66× | 100 → 64 |
| again · After | 6.62 / 0.88× | 6.84 / 0.81× | 4.99 / 0.69× | 100 → 64 |
| again · Later | 12.58 / 0.97× | 7.85 / 0.78× | 7.58 / 0.77× | 100 → 64 |
| long · Unedited | 14.65 / 1.01× | 14.61 / 0.84× | 14.71 / 0.74× | 100 → 47 |
| long · Holding | 5.88 / 0.68× | 5.99 / 0.70× | 4.84 / 0.48× | 100 → 47 |
| long · Dropped | 6.91 / 0.81× | 6.51 / 0.72× | 4.61 / 0.54× | 100 → 47 |
| long · Settling | 5.24 / 0.79× | 4.78 / 0.72× | 3.04 / 0.46× | 100 → 47 |
| long · After | 5.05 / 0.76× | 5.41 / 0.81× | 3.41 / 0.51× | 100 → 47 |
| long · Later | 5.12 / 0.77× | 6.05 / 0.91× | 3.77 / 0.57× | 100 → 47 |
| shelf · Shelf200 | 13.16 / 0.78× | 12.15 / 0.79× | — | — |
| lod · Preview200 | 12.60 | 8.98 | 7.25 | 100 → 33 |
| lod · Idle200 | 17.60 / 1.02× | 15.67 / 1.01× | 13.06 / 0.66× | 100 → 33 |
| lod · Idle100 | 19.55 / 1.00× | 16.25 / 1.00× | 14.80 / 0.81× | 100 → 33 |
| school · School | 14.86 / 0.80× | 14.92 / 0.78× | 14.81 / 0.55× | 100 → 100 |
| grove · Scrub | 8.77 / 0.99× | 8.81 / 0.72× | 8.81 / 0.67× | 100 → 27 |
| grove · Moving | 4.99 / 0.61× | 4.43 / 0.45× | 4.15 / 0.38× | 100 → 27 |
| grove · Stopped | 9.45 / 1.00× | 9.45 / 0.62× | 6.33 / 0.47× | 100 → 27 |
| night · Night | 14.58 / 0.96× | 14.79 / 0.74× | — | — |
| opticsDrop · Drop | 3.94 / 0.10× | 4.65 / 0.24× | — | — |
| opticsDrop · Rolling | 0.55 / 0.08× | 2.38 / 0.36× | — | — |

In the first fourteen-edit run the final window rose from 0.77× to 0.91×. The repeat started at 0.74× even before editing, finished at 0.57× and the CPU limit fell to 47%. The seven-edit recovery, nighttime wildlife and movement through scrub were also slower in some runs. The storm changed substantially between runs. Different wind, mobile material and pressure workloads prevent attributing that entire difference to the new search. Pre-run CPU limits are left blank where they were not recorded.

A later replay of the **original** school on the same warmed-up machine recorded 14.75 FPS and 0.51×, with CPU limits of 100% and 33% at its endpoints. The revised school on repeat recorded 14.81 FPS and 0.55×. These are additional controls for run-to-run variation.

The CSV reports time per completed simulation second for main thread work, time per delivered decision tick for the wildlife worker and time per rendered frame for drawing. Columns are inclusive. In particular, pressure discovery is part of material work and bridge projection is part of sand work. GPU, main and worker times overlap. FPS counts completed draws. A short sampling window can include a tick of carry from the previous one.

### Checks independent of whole-scene speed

- **Pressure.** Alternate old and new searches over the same rigid poses, with cold discovery caches and 20 measured runs after seven warmups. Median time for 750 heat probes near three capsules went from 27.95 to 2.02 ms. Eight balls in an open row went from 14.59 to 0.35 ms. A vessel with a lid advancing 0.1 mm per step went from 0.55 to 0.46 ms. Trapped volume matched at all 27 positions. The screen uses convex wall connectivity and the existing clearance threshold. Concave or ambiguous cases still go to the grid. The grid still measures throats in half-octaves.
- **Sand.** Connected groups solve separately. Two opposite sweeps must both settle within 10 µm/s at contacts before early exit. The normal budget remains 32 sweeps and every active group participates again on the next tick. Accumulate equal and opposite impulses before writing to the rigid solver. This changes roundoff and allows a small residual. For 200 grains on flat ground, alternating 70 measured solves after 20 warmups gave medians of 1.03 → 0.30 ms for 100 quiet pairs, 1.16 → 0.41 ms for 25 eight-grain strips with seven in motion, and 1.06 → 0.80 ms for two moving 100-grain chains. The last still used all 32 sweeps. These use inertial test bodies outside Rapier.
- **Wildlife.** In an alternating CPU comparison of 1,054 agents over 88 ticks, positions, survival, state and energy matched. Mean decision time fell from 52.28 to 51.15 ms and mean publication time from 33.32 to 31.92 ms. Looking up the five nearest neighbors for a packed 300-fish school fell from 3.94 to 1.76 ms in Node. At 800 fish it fell from 18.49 to 5.89 ms. The fine search falls back to the full radius unless all five are closer than every excluded candidate. Sparse groups keep their ordinary index. Dense full-scene workers still exceeded the 125 ms decision budget.

### Live comparisons

**Accept wildlife updates between physics steps** is an optional [delivery experiment](#worker-replies-between-physics-slices). It takes effect at the next physics interval and resets to off. It leaves the wildlife clock and batch setting unchanged.

Open **Performance experiments** at the top of the live beach controls. All sections start closed. The live beach starts with FXAA and restores it on reset. Standalone benchmarks keep anti-aliasing off. Switch anti-aliasing, shore transport, foliage depth and projection reuse, ambient foam range, reflection frequency, decision batching, grain sweeps, convergence and local plume circulation. The default wildlife batch target is 250 ms with an idle flush. This changes delivery latency while preserving the 8 Hz decision clock. Water, sand and fire changes can affect the future trajectory. Changes apply immediately. Refreshing the live beach in the same tab restores the selected values when session storage is available. Choose **Restore performance defaults** before reloading for a clean baseline. The button leaves the current physical state intact. Use the same camera path, initial state and elapsed simulation time for each pass.

Checked live switching in the swash view and reset during play. Projection reuse reported 4,086 splats in a coastal overview and 17,959 at the myrtle oak. Mixed meshes containing swept blades retain both original passes. Eligible Gaussian batches can be tried below the old 8,192-splat cutoff from this panel. The option remains off by default.

The panel now appears only once the beach can accept input. On the Intel Mac in the in-app browser, changed the solver and two sliders during startup, then changed the other six settings during playback. The clock advanced and the address stayed unchanged. All nine settings survived an intentional refresh. After restoring defaults, a second refresh kept the defaults. [Control tests](../../tests/studio-performance-controls.test.js) check the applied rendering and solver values, isolated launch flags, change-only events and unavailable storage. This check covered control behavior only.

## December 24 live beach at 200% LOD

[Raw samples](shoreline-200-2026-12-24.json) · [Seven edits](../../tests/studio-beach-edits.html?test=wetland&seed=2187&large&edits=7&after=6) · [Fourteen edits](../../tests/studio-beach-edits.html?test=wetland&seed=2187&large&edits=14&after=12) · [Water reconstruction](../physics/SHORE-WAKE.md#pools-and-partly-wet-banks)

Muted Chrome on the Mac, Radeon Pro 560X, seed 2187, 1920 × 1080 viewport, 1632 × 918 drawing buffer. Values are completed simulation seconds per wall second followed by drawn FPS. Settling covers four simulation seconds, then the next six or twelve seconds. The first pickup is included. Two runs of the unchanged revision show the variability. The processor speed limit at the start and end is only a pair of readings. Active water and grain counts also vary. Treat the differences as observed throughput, with no precise causal speedup inferred.

| Workload | Before edits | Editing | Settling | After settling | CPU limit |
| --- | --- | --- | --- | --- | --- |
| 78032de, seven | 0.36× / 12.8 | 0.35× / 6.7 | 0.39× / 8.0 | 0.44× / 5.7 | 60 → 39% |
| 78032de, repeat | 0.52× / 14.6 | 0.43× / 8.7 | 0.53× / 9.6 | 0.54× / 7.0 | 100 → 64% |
| Revised, seven | 0.83× / 14.5 | 0.58× / 6.3 | 0.63× / 6.7 | 0.72× / 6.3 | 100 → 100% |
| Revised, seven, isolated current correction | 0.84× / 14.5 | 0.57× / 6.0 | 0.59× / 5.3 | 0.58× / 3.9 | 100 → 39% |
| Revised, fourteen | 0.79× / 14.5 | 0.56× / 5.1 | 0.47× / 3.1 | 0.51× / 3.4 | 100 → 45% |

The final seven-edit rerun also excluded orbital flow in sheltered excavations on the main thread and in the wildlife worker. The other timings predate that change. The second control and final seven-edit run started at the same reported CPU limit but ended at different limits.

One 200% shelf pass ran 169 water steps averaging 15.83 ms for 5,845 active cells. The wall clock ran about 12.34 s for 7.025 s of world time (0.57×, 10.4 FPS). The water step alone accounted for about 22% of elapsed time. A separate profile of the last ten wall seconds of the seven-edit run attributed about 7% of main thread samples to water volumes, 15% to optical film, 14% to rolling objects, 8% to rigid stepping and 28% to presentation including pose application. Wildlife ran concurrently. Changing the water discretization alone would leave substantial load.

Fixed bed surveys now reuse spectral and drift addresses while both temporal wave frames, disturbances, contact and erosion remain live. The optical film ran on WebGL 2 with the existing CPU comparison. The face solver and rigid physics run on CPU. The decision worker reported validated WebGPU hearing, school and pose kernels. In a 1,351-agent replay at the original decision interval the packed free-link sweeps and original object sweeps matched the per-tick digest of positions, velocities, yaw, state, age, energy and survival over seven seconds. [Direct checks](../../tests/studio-beach-work.test.js) also cover mounted links, reversals, unequal masses and grounded links. Interleaved body contacts still take the full solve.

The live beach now advances decisions every 15 fixed steps (8 Hz, previously 15 Hz), independent of camera and LOD. This can add 58 ms between decisions and changes individual trajectories. The replay equivalence above only applies at equal timesteps. The main 120 Hz clock, 24 Hz shoreline and 12 Hz foam retain their steps. Up to one decision interval of delayed time can be recovered from spare capacity. The presentation ceiling remains 60 FPS. More simulation work per wall second also left fewer frames during editing than in the faster control. Sustained 1×, especially on a changed beach, remains open.

## December 24 water transport and shelf frame cost

[Live comparison and replay](../physics/SHORE-WAKE.md#live-surf). Packing the neighbouring cells and momentum into dense rows brought the revised transport close to the original water step on the high coquina shelf. The largest sampled display cost came from repeatedly looking up the axes of the algae strokes by constructed names. Reading the same fields directly and updating consecutive strokes of a blade together raised measured frame rate from 7.8 to 13.7 FPS on the shared solver. An independent before and after comparison matched 2,457,600 centre and axis values exactly across 20 timesteps. Physics still ran at about one third of real time there. Keep water time per step separate from frame rate and physics speed.

## December 22 sustained shoreline load

[Run fourteen edits](../../tests/studio-beach-edits.html?test=wetland&seed=2187&large&edits=14&after=12) · [Run seven edits](../../tests/studio-beach-edits.html?test=wetland&seed=2187&large) · [Full timings and settings](shoreline-load-2026-12-22.json)

### What changed

- Resting piles retain their supports and sleeping contacts. Both approaching grains and swept rigid probes check for actual material inside the bounds of a pile. A contact at its friction limit can rest after an additional 0.32 seconds of sustained support and stable load. Displacement is cumulative against a fixed reference. Digging, a moving foot, changed pore conditions and approaching objects still invalidate rest.
- Each volume of disturbed water shares wave samples with its neighbours and retains direct references across faces. A retiring column releases the references in both directions. Exchange, fall time, momentum, infiltration and the order of flux accumulation are unchanged.
- Terrain, contact and wind queries reject edits outside their sampling footprints. The transport bed and fine wind deposits have separate revisions. Stationary rigid shore objects can reuse rotated axes while their bed height, travel and lift continue to change. Replay retains the independent water and stone snapshots without a second deep copy.
- Released wet sand shares vertices along intersected grid edges. The regression compares the ordered triangle positions and normals against the previous extraction. The renderer keeps the same field, resolution, normals and wetness.

### Measurements

Two runs per build and edit count on the Mac with Radeon Pro 560X in headless Chrome using Metal. The comparison used fresh pages, seed 2187, 200% LOD, 1920 × 1080 at 85% resolution (1632 × 918), muted sound and a fixed camera. Both builds used the same 120 Hz physics steps, wildlife cadence, queue limits and 60 FPS presentation ceiling. The CPU ran rigid, granular and finite water physics. The wildlife worker validated WebGPU schooling, hearing and spine computation. No local replay or worker invalidations occurred. The WebGL 2 film reported a maximum error of 1.2 × 10⁻⁶.

Each run warmed up for 2.5 simulated seconds, ran undisturbed for four, then picked up and dropped 31 cm radius scoops 72 cm apart, 78 cm up and 48 cm inland. The stress run extends the original seven digs outward on alternating sides. Editing includes every pickup, hold and drop. Settling covers the next four seconds. The final observation lasts six simulated seconds for seven edits and twelve for fourteen. Intervals end on a rendered frame, so wave phases and active grain counts vary. The table gives ranges across runs against `968f72c`.

| Edits | Phase | FPS before | FPS now | Physics before | Physics now | p95 ms before | p95 ms now |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 7 | Undisturbed | 14.9 | 15.0 | 0.74–0.83× | 0.84× | 87–100 | 89–96 |
| 7 | Editing | 9.9–10.3 | 11.2–13.1 | 0.50–0.63× | 0.70–0.87× | 223–227 | 139–190 |
| 7 | Settling | 9.0–10.3 | 9.4–11.8 | 0.64–0.85× | 0.65–0.85× | 166–170 | 170–224 |
| 7 | After edits | 7.4–8.0 | 8.1–12.7 | 0.69–0.83× | 0.70–0.93× | 218–219 | 131–218 |
| 14 | Undisturbed | 15.0 | 15.0 | 0.79–0.94× | 0.84–0.96× | 83–91 | 85–86 |
| 14 | Editing | 7.2–9.7 | 9.9–10.4 | 0.60–0.79× | 0.68–0.79× | 223–269 | 200–215 |
| 14 | Settling | 3.4–4.9 | 4.2–4.5 | 0.51–0.74× | 0.60–0.63× | 284–384 | 308–322 |
| 14 | After edits | 4.2–4.8 | 6.0–6.9 | 0.62–0.72× | 0.81–0.86× | 278–366 | 229–260 |

After fourteen edits the two-run average rose from 4.5 to 6.45 FPS and from 0.67× to 0.835×. The weakest complete post-edit windows were 0.56× and 0.66×. At the end of settling, 3,600–3,723 water columns and 76–84 active sand parcels still coincided with frame intervals over 300 ms. The seven-edit settling p95 got worse in one repeat. Neither workload held 1×. The trial covers one part of the shoreline and two runs per condition. Results do not establish long-session performance or RTX throughput.

A separate deterministic comparison against `968f72c` exercised a changing wave train, moving barrier footprints, lateral impulses, repeated excavations, deposition and wind over 185 updates. All four terrain tiles matched after 45,783 node changes. All 135,521 water column comparisons matched exactly for depth, velocities, discharges, bed, wave datum, surface, foam, bias, blend, stain and carried water. Exchange, infiltration and volume in transit also agreed at every update.

The first seven-edit control used the original reporting without short windows. A screenshot was captured after the seventh drop in the first revised seven-edit run. Profiling and experiments are excluded from the table. Dispatching wind steps early on an empty queue failed to help the loaded case. In the instrumented run the queue was busy at every post-edit admission, so the original scheduler remains in use.

## December 22 shoreline edits

[Raw timings and settings](shoreline-edits-2026-12-22.json) · [Run seven edits](../../tests/studio-beach-edits.html?test=wetland&seed=2187) · [Large viewport](../../tests/studio-beach-edits.html?test=wetland&seed=2187&large)

The old beach slowed down as each handful reached the water. A moving compound repeatedly rebuilt its internal pressure grid. Wind kept wet grains in the active collision solver because it used the surface moisture of the whole scoop. Water, terrain and support contacts also kept sampling unchanged layers.

The cavity calculation now reuses the walls and empty spaces in the moving body's own coordinates. Gravity, pressure forces and the liquid surface still follow its current pose. Independently moving or changing walls invalidate the partition. The faster clearance calculation produced identical ranks on 30 irregular grids up to 36³ in a separate comparison with `955769b`.

Wind now acts on each grain according to its retained pore water. Supported piles can release sleeping rigid bodies even below the old 160 parcel threshold. They retain their mass, positions, bonds and water exchange. Moving contacts, pickup, erosion, changing moisture and lost support can wake them. Contact iteration uses compact numerical records and the original 32 sweeps. The bed queries reuse unchanged geology and wind deposits separately from local cuts, piles and flow.

### Measurements

Headless Chrome on a Mac with Radeon Pro 560X, Metal, seed 2187, 200% LOD and 85% resolution. The 900 × 520 and 1920 × 1080 viewports rendered at 765 × 442 and 1632 × 918. The CPU ran the rigid, granular and water solves and the wildlife worker ran decisions. The worker validated WebGPU for hearing, schooling and spine poses. No wildlife ticks replayed locally. The WebGL 2 shoreline film reported a maximum error of 1.2 × 10⁻⁶.

Compare `955769b` and the revised beach with the same harness. Each run used a fresh page and a fixed view. After 2.5 simulated seconds of warmup and four undisturbed seconds, the hand lifted seven 31 cm radius scoops along the waterline, 72 cm apart, then dropped each 48 cm inland from 78 cm up. Editing includes all hold and release frames. Four settling seconds and six more seconds after the edits follow. Intervals end on a rendered frame, so exact wave and parcel counts can vary. The second large comparison ran the revised build first.

Each column gives the range across two runs of that build. Frame times are the 95th percentile within each run.

| View | Period | FPS before | FPS after | Physics before | Physics after | Frame ms before | Frame ms after |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Compact | Undisturbed | 15.6–17.9 | 14.7–15.9 | 0.98–1.01× | 0.59–0.99× | 77 | 77–102 |
| Compact | Editing | 5.6–7.4 | 10.5–14.1 | 0.55–0.65× | 0.50–0.95× | 275–303 | 146–202 |
| Compact | Settling | 4.4–5.1 | 8.9–14.7 | 0.66–0.77× | 0.67–1.00× | 229–341 | 100–192 |
| Compact | After edits | 3.6–5.2 | 7.9–15.6 | 0.55–0.79× | 0.70–0.99× | 236–489 | 108–213 |
| Large | Undisturbed | 15.0 | 14.9 | 0.76–0.90× | 0.84–0.96× | 85–101 | 83–90 |
| Large | Editing | 4.3–4.7 | 11.0–11.4 | 0.38–0.46× | 0.74–0.81× | 421–1151 | 174–193 |
| Large | Settling | 3.1–3.9 | 8.6–9.8 | 0.47–0.59× | 0.55–0.70× | 343–383 | 192–273 |
| Large | After edits | 3.8–4.3 | 8.8–9.0 | 0.57–0.64× | 0.72–0.78× | 300–344 | 206–224 |

The biggest gain was avoiding long frames during pickup and after release. A second compact run started at 0.59× before the first grab and dipped to 0.50× while editing. The test does not establish a steady idle speedup or sustained 1× playback. Recheck worker tick cost and publication alongside wave, grain and rendering time on a saved beach, with storms, dense planting and a longer session. The 96-edit numerical test covers capacity and re-grabbing separately from presentation speed.

## December 18 wildlife and sponge surfaces

[Raw timings and settings](sustained-beach-surfaces-2026-12-18.json) · [Repeat the six-pass check](../../tests/studio-sustained-beach.html?passes=6)

The user saw about 10 FPS and 0.5× physics. To separate startup cost from a growing backlog, the same Mac ran the previous commit and the updated beach at fixed settings. Headless Chrome used Metal on the Radeon Pro 560X, seed 2187, 200% LOD and 85% resolution. Each circuit covers wildlife, foredune, swale and nearshore. Every other pass includes 20 extra rigid colliders. Decisions and food run on the CPU in the worker. Spatial kernels used WebGPU throughout, with zero local replay ticks.

The first three rows average 12 windows of 7.5 seconds at 807 × 498. The six-pass check uses 24 windows and includes the final correction for rays grazing a sponge. The repeat first passes used the same 807 × 498 test canvas inside a larger browser window. The four large views cover the first circuit only in a 1920 × 1080 viewport at the same resolution setting (1632 × 918 drawn), except the 50% run at 960 × 540. The last row repeats the three-pass standard test after the sky and filter changes. Each p95 is the mean of the individual window percentiles. Solve and pack times are per wildlife tick. The machine and scene affect these numbers, especially the first circuit.

| Run | FPS | Physics | Wildlife | Lowest physics | Mean p95 ms | Solve ms | Pack ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original at 84afb70 | 24.3 | 0.986× | 0.990× | 0.912× | 61.5 | 33.1 | 10.2 |
| Intermediate without worker warmup | 24.5 | 0.978× | 0.982× | 0.729× | 62.4 | 29.4 | 8.7 |
| Revised | 26.0 | 1.000× | 1.002× | 0.998× | 54.4 | 27.9 | 8.8 |
| Revised, six passes | 26.0 | 0.999× | 1.001× | 0.996× | 53.9 | 27.3 | 8.8 |
| Original, repeat first pass | 20.5 | 0.991× | 1.002× | 0.968× | 72.0 | 35.4 | 10.6 |
| Revised, repeat first pass | 24.2 | 0.995× | 1.011× | 0.985× | 63.4 | 33.8 | 9.6 |
| Original, large view | 11.2 | 0.987× | 1.004× | 0.973× | 120.0 | 39.0 | 10.9 |
| Before sky and filter changes, large view | 11.6 | 0.990× | 0.995× | 0.980× | 115.5 | 34.4 | 9.5 |
| Final, large view | 11.8 | 0.992× | 0.999× | 0.981× | 111.8 | 29.2 | 8.4 |
| Final, large view at 50% | 22.7 | 0.998× | 0.998× | 0.993× | 63.8 | 30.4 | 8.7 |
| Final, standard view | 26.4 | 0.999× | 1.001× | 0.995× | 52.2 | 27.4 | 8.6 |

The intermediate version still fell to 13.7 FPS and 0.729× in the first wildlife window. During loading the worker now exercises movement, food and publication on a disposable world for up to 24 ticks with a 2.1 second time budget. It decodes the original state again before Play. [Parity tests](../../tests/studio-wildlife-decisions.test.js) compare the first real decision, positions and energy with a fresh CPU run. Exact-coordinate terrain caches distribute lattice points across more slots. Active residents keep stable storage as new shelter, feeding and flood state appears. In particular, the first flood exchange formerly deleted a field on every active fiddler crab.

The presentation loop uses worker reply time as well as queue pressure, up to the existing 60 FPS limit. It skips building poses outside a padded camera volume while keeping carried, airborne and potentially shadow-casting animals. It resolves empty foliage pixels directly from base depth and color. [Sponge rendering](../rendering/HISTORY.md#2026-12-18--animal-surfaces-and-sponge-canals) retains the contact patches while drawing one surface per colony. None of these choices changes simulation distance or the fixed wildlife timestep.

The larger viewport reproduced the low frame rate in the foredune and swale. The 0.5× physics report remains open. The final live renderer draws the sky at clear depth after opaque terrain, filters only brush footprints capable of covering the current pixel and fixes the 49 Kuwahara sample memberships at shader construction. Feeding the original and revised GPU filters identical day and night inputs at 510 × 306 produced at most one 8-bit step of difference per RGB channel. These changes give modest gains at high resolution. Compare the 50% alternative separately, keeping LOD fixed. No resolution slider defaults changed.

## December 18 frame pacing and Gaussian fitting

The [sustained beach test](../../tests/studio-sustained-beach.html?passes=3) ran in headless Chrome on the Radeon Pro 560X with Metal. All runs used seed 2187, 200% LOD and 85% resolution (807 × 498 pixels). Each row averages 12 windows of 7.5 seconds after the usual settling time. The last two runs used separate checkouts back to back. [Measurements by view](sustained-beach-2026-12-18.json) include the middle pass with 20 rigid colliders. The p95 column averages the individual windows’ 95th percentiles. Decisions and food ran in the CPU worker with WebGPU spatial kernels and no local replay.

| Run | FPS | Physics | Wildlife | Lowest physics | Mean p95 ms | Solve ms/tick | Pack ms/tick |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original, first run | 16.0 | 0.989× | 0.990× | 0.861× | 75.9 | 36.8 | 11.5 |
| Original, repeat | 15.2 | 0.949× | 0.955× | 0.628× | 81.9 | 50.1 | 12.7 |
| Revised | 16.4 | 0.958× | 0.952× | 0.688× | 80.2 | 49.2 | 13.0 |

After one full circuit, the last eight windows averaged 15.0 FPS and 0.976× physics in the repeat baseline and 17.1 FPS and 0.996× after the change. The first wildlife window remains costly. Its p95 draw interval rose from 125.8 to 135.9 ms in that comparison. Load varied even between runs of the original, so these numbers describe this machine and session.

A preliminary six-pass run at more conservative recovery thresholds stayed at 15.0 FPS with 0.962× physics, including four consecutive real-time windows that never left the lowest drawing rate. The [revised scheduler](../../src/asset-studio/playback-pacing.js) tracks unfinished ticks as well as worker cost. It allows 30 FPS at moderate load and can recover to 20 FPS after sustained pressure subsides. Three unsolved ticks reserve 1.5 seconds at 15 FPS. Solved ticks awaiting publication do not count as backlog. The ceiling remains 60 FPS. No physics or decision steps were removed.

The covariance fit stops after a whole Jacobi sweep performs no rotations and uses a stable three-axis sort. A Node comparison on 4,000 seeded positive semidefinite matrices and four degenerate or near-diagonal cases gave identical binary results. The median of five runs of 80,080 fits fell from 189 to 60 ms. This measures the eigensolver alone. [Regression coverage](../../tests/studio-gaussian-budget.test.js) includes axis order, ties and handedness.

The emergence pass shares food checks within each stock and feeding sector until the first animal acts. Meals still rescale every tracked cell in accounting order. Interleaving the original and revised workers over 200 identical CPU ticks reduced food queries from 835,791 to 723,170. Full tick time was within 2% and the serialized changes matched. A separate 300-tick check also gave identical changes. A larger resident layout and a split graph traversal failed to improve packing consistently and were dropped.

## December 17 sustained playback

Run the [sustained beach check](../../tests/studio-sustained-beach.html?passes=6) on seed 2187 at 200% LOD and 85% resolution. Each pass visits wildlife, foredune, swale and nearshore in the same live world. Each view settles for 1.4 s and measures 7.5 s. Even passes add four five-sided pens to the worker’s animal obstacle input only. The check uses 20 fixed Rapier colliders without drawing them. It does not measure pile dynamics. The default three passes take about 107 s of playback. Six passes take about 214 s, with 180 s sampled.

Headless Chrome on a Mac with Radeon Pro 560X, Metal and an 807 × 498 drawing buffer reported WebGPU for hearing, schooling and spine poses. The CPU worker ran all recorded decision and food ticks, with no local replay. Physics speed uses elapsed solver time divided by elapsed wall time. Wildlife speed uses the published wildlife clock, which can lag by a batch. Values below are means of the four windows in each pass.

| Pass | Original physics | Revised physics | Revised wildlife | Revised FPS | Decision ms/tick | Prepare results ms/tick |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.960× | 0.985× | 0.995× | 15.4 | 36.9 | 11.4 |
| 2 | 1.000× | 0.980× | 0.977× | 15.0 | 36.9 | 11.8 |
| 3 | 0.759× | 0.862× | 0.850× | 14.8 | 63.4 | 12.3 |
| 4 | — | 0.947× | 0.937× | 15.0 | 57.6 | 11.5 |
| 5 | — | 0.999× | 1.000× | 15.0 | 43.2 | 14.1 |
| 6 | — | 0.962× | 0.952× | 15.0 | 52.4 | 12.9 |

Over the matching first three passes the original averaged 0.907× and 22.0 FPS, and the revised run averaged 0.943× and 15.0 FPS. The worst per-view p95 draw interval fell from 220 to 108 ms. The first wildlife sample rose from 0.843× to 0.942×. The six-pass run with the four new marsh species averaged **0.956× physics, 0.952× wildlife and 15.0 FPS**. The final eight windows averaged 0.980× physics. Three of 24 windows fell below 0.90×, with a low of 0.734× in nearshore on pass three. These are individual runs. The late slowdown varies in severity and coincided with longer CPU decision times. Machine load and the changing ecology were not isolated.

The [presentation clock](../../src/asset-studio/playback-pacing.js) now uses smoothed worker time per 15 Hz decision, including preparation for transfer. It reserves headroom at 20 FPS above 57% capacity used and at 15 FPS above 66%, with recovery thresholds of 42% and 54%. Light loads retain the normal 60 FPS ceiling. A 20 FPS-only trial averaged 0.935× over six passes and fell to 0.670× on one view. The 120 Hz physics and 15 Hz decision steps, resolution and requested LOD are unchanged. [Pacing checks](../../tests/studio-sustained-beach.test.js) cover both thresholds and recovery. The worker now indexes animal state during loading and reconciles intervening edits before play. [Handoff checks](../../tests/studio-wildlife-decisions.test.js) compare immediate and delayed starts against local decisions.

A separate CPU profile on a seeded sector found about half of samples under individual decisions and roughly a quarter in preparing the state graph. We removed temporary key/value pairs from its retirement sweep. Rewriting general object enumeration was slower. A finer terrain cache plus cached barrier cells preserved six successive state digests over the comparison but made no clear difference to tick cost, so both experiments were dropped. Next sample a sustained slow window on the target device, especially crab foot placement and local food transfers, and compare disturbance and storm workloads.

## December 17 first grab

On the Radeon Pro 560X Mac, headless Chrome with Metal, [live swash view](../../tests/asset-studio.html?test=wetland&seed=2187), 1072 × 720 window, 85% resolution and automatic LOD, a first 6.3 L scoop took **1,614 ms before and 31 and 42 ms after** from pointer release to the pickup readout. These are individual runs. Hold at 50% across and 78% down the canvas for about 230 ms, release and observe the first sand volume message. Both revised runs had the browser cache disabled. The second animation callback after release arrived after 144 and 147 ms respectively. This measures frame scheduling only. Neither timing measures display latency or sustained throughput.

An intermediate profile showed 175 ms on the main thread to initialize the wildlife decision graph after the first pickup. Sending the initial state at load and updating it at handoff reduced that call to 58 ms in a follow-up profile. Local preview continues to own animal and food state until play. The worker receives current changes before making a decision. The extra baseline stays in memory until handoff or reset. Publication can still lag the pickup. In one run the first wildlife batch was still pending at the 1.6 s check.

The first grab and Play share the ready world. Reset, restoring an authored world and returning from the asset editor rebuild it. Edits invalidate old shapes. The browser check covered repeated scoops, pause, reset, switching modes during preparation and two Play requests while a reset was loading. Only one wind worker and one decision worker started for that last world. [Preparation tests](../../tests/studio-physics-preparation.test.js) cover cancellation and zero initial solver steps. [Decision tests](../../tests/studio-wildlife-decisions.test.js) compare preview feeding and disturbances through handoff against local ticks.

## December 16 wildlife check

The [four-view beach test](../../tests/studio-rod-beach.html) ran with its baseline load, physics playing, seed 2187, 200% LOD and 85% resolution (807 × 498 on a Radeon Pro 560X). Each camera settled for three seconds before 7.5 seconds of sampling. Wildlife ran first and included worker startup. Each cell gives FPS, physics speed and the 95th percentile frame interval.

| View | Before | Revised run 1 | Revised run 2 | Revised run 3 |
| --- | --- | --- | --- | --- |
| Wildlife | 17.07 / 0.19× / 177 ms | 20.53 / 0.26× / 131 ms | 20.00 / 0.36× / 120 ms | 19.33 / 0.31× / 138 ms |
| Foredune | 20.01 / 0.49× / 74 ms | 19.72 / 0.74× / 75 ms | 19.86 / 0.75× / 72 ms | 19.73 / 0.61× / 86 ms |
| Swale | 19.20 / 0.51× / 96 ms | 20.00 / 0.69× / 65 ms | 21.86 / 0.81× / 60 ms | 20.66 / 0.73× / 61 ms |
| Nearshore | 18.93 / 0.48× / 87 ms | 21.20 / 0.82× / 72 ms | 20.78 / 0.79× / 76 ms | 19.86 / 0.83× / 77 ms |

The revised renderer caches fitted surfaces and uses one Gaussian for very distant imagined animals. The last run includes the new skipper face and precedes the final arm extension on the forkclaw. Other browser activity varied. These short runs cannot isolate the cost of a particular animal or establish a repeatable speedup. None reached real-time physics.

A separate startup profile found up to 1,117 active animals across five Gulf sectors. The worker used WebGPU for spatial calculations and CPU time for decisions, food transactions and publication. About 67% of sampled worker CPU time was in `CoastalFaunaSim.step`, including 56% in `updateAgentAI` and 10.5% in grazing. `WildlifeState.encode` took another 10.7%. Nested samples overlap. When the worker falls behind its 15 Hz schedule, the bounded queue slows the shared clock. Next, time decision batches and publication separately during cold streaming, retaining checks for feeding, nearby reactions and sector changes.

## Earlier measurements

Historical notes in their original order. The current backlog takes precedence over earlier next steps.

**December 12, 2026 · physics and presentation pacing.** The four-view pacing test runs the live Shell Island studio at seed 2187 with physics playing, 200% LOD and the default painterly effects. On the Radeon Pro 560X the 950 × 586 viewport rendered at 85% (807 × 498). Each transect gets 4.5 seconds to settle and at least 8.5 seconds of sampling. The first wildlife view includes cold streaming. Frame times come from completed studio draw calls. Physics and biology speeds come from their independent simulation clocks. Half-second windows count the frames and simulated seconds actually presented, including empty windows during stalls. [Run the pacing test](../../tests/studio-beach-pacing.html?run=1)

The original worker handed recurring half-hour recruitment and sector transitions back to the main thread. A region now carries the three seeded random cursors required to create the same next animals in either solver. Streaming, recruitment and the resulting resource changes publish together. Solved acknowledgments allow partial physics strides while a publication is in flight. The queue holds at most five unsolved decisions and seven unpublished ticks. Fitted distant vegetation now comes from the canopy worker, and a stationary view reuses near instances when distant tiles arrive.

The shared clock still waits when wildlife work exceeds its 66.7 ms budget. A seeded CPU profile found both behavioral updates and traversing the actor and food graph expensive. An isolated trial refreshing wind shadows less often reached only 11.3 FPS in nearshore with 588 ms p99. Shadow reuse was dropped. The shipped worker reuses exact terrain and bulk wave samples, invalidates wave samples each forcing update, and applies new ripples immediately.

Two independent launches of the revised scene kept all feeding, recruitment and streaming ticks on the decision worker (281 and 369 published ticks, zero main-thread replays). Both validated schooling, fish spine offsets and hearing against their CPU references. Each kernel now has an independent numerical check. An out-of-tolerance spine result on an earlier build had also disabled the other two kernels.

| View | Original FPS / physics | Revised A FPS / physics | Revised B FPS / physics | 95th percentile frame, original / A / B | Half-second FPS SD, original / A / B | Half-second physics SD, original / A / B |
| --- | --- | --- | --- | --- | --- | --- |
| Wildlife | 18.1 / 0.32× | 12.1 / 0.23× | 8.5 / 0.21× | 77 / 141 / 254 ms | 2.6 / 2.7 / 2.9 | 0.21 / 0.21 / 0.22× |
| Foredune | 8.8 / 0.49× | 8.1 / 0.42× | 8.3 / 0.71× | 399 / 240 / 155 ms | 3.4 / 1.7 / 0.9 | 0.32 / 0.20 / 0.09× |
| Swale | 11.8 / 0.53× | 9.6 / 0.50× | 10.2 / 0.67× | 103 / 136 / 119 ms | 1.4 / 1.3 / 1.2 | 0.22 / 0.18 / 0.09× |
| Nearshore | 13.3 / 0.45× | 10.3 / 0.49× | 13.3 / 0.51× | 109 / 120 / 104 ms | 3.8 / 1.8 / 1.0 | 0.22 / 0.12 / 0.14× |

Biology advanced at 0.26× / 0.23× (wildlife), 0.40× / 0.69× (foredune), 0.48× / 0.68× (swale) and 0.49× / 0.54× (nearshore) in the two revised runs. Nearshore still had an isolated 538 ms interval at p99 in A versus 121 ms in B. The final worker batch took 399 / 325 ms to solve and 65 / 71 ms to pack. Neither run met 15–20 FPS with physics near 1×.

Repeating the original build immediately after A and B gave wildlife 8.1 FPS / 0.33×, foredune 8.5 / 0.46×, swale 10.0 / 0.48× and nearshore 8.9 / 0.37×. Its p95 frame intervals were 292, 160, 132 and 392 ms respectively. Its half-second FPS deviations were 3.8, 1.9, 1.8 and 3.1 FPS and its physics deviations were 0.21, 0.29, 0.20 and 0.25×. That control launch fell back to the CPU for all three spatial kernels and replayed 13 ticks on the main thread. Absolute FPS varied even between launches of the original build. The revised foredune, swale and nearshore all showed less short-window variability on both metrics than either original run. Cold wildlife physics remained slower in both revised runs.

The production build and 76 targeted tests passed. Coverage includes deterministic worker/local feeding, predator captures and prey debits, player splashes, hover, grab and release, recruiting and revisiting sectors, terrain and wave contact, canopy streaming and clock pacing.

**Coupled wildlife decisions and food transactions, Radeon Pro 560X.** Compared the earlier helper at `9abdf23` with two runs of the authoritative worker in the local in-app browser. Seed 2187, 200% LOD, 950 × 586 CSS pixels, 85% resolution (807 × 498), default effects and physics playing. Each view settled for 4.5 seconds and counted presented frames and elapsed physics time for at least 6.5 seconds. Wildlife was first and includes streaming. [Run the same four views](../../tests/studio-wildlife-worker-playback.html?run=1)

| View | Earlier FPS / physics | Worker run A FPS / physics | Worker run B FPS / physics | p95 frame time, earlier / A / B |
| --- | --- | --- | --- | --- |
| Wildlife | 5.2 / 0.70× | 24.2 / 0.45× | 13.7 / 0.71× | 342 / 74 / 153 ms |
| Foredune | 9.4 / 0.97× | 11.7 / 0.66× | 12.3 / 0.82× | 171 / 215 / 121 ms |
| Swale | 13.2 / 1.01× | 14.8 / 0.75× | 14.7 / 0.67× | 110 / 85 / 95 ms |
| Nearshore | 10.7 / 0.97× | 19.8 / 0.51× | 18.0 / 0.54× | 139 / 88 / 89 ms |

The earlier nearshore profile spent 70.7 ms per presented frame on animal updates, 6.8 ms advancing ecology and 14.0 ms constructing animal models. The water GPU pass measured 10.3 ms and can overlap CPU work. An isolated cold nearshore run with the earlier helper reached 6.5 FPS versus 7.3 with local wildlife. Only one fish pose from 23 helper batches was reusable. These observations implicate main-thread biology and wasted speculative work. They do not account for every difference between runs.

The worker owns routine decisions, movement, animal feeding, predation and spatial food updates. Float64 changes to the actor and food graphs publish together. WebGPU validated its hearing, fish-school and spine kernels against the CPU references in both final runs. The two runs completed 296 and 359 worker ticks, with 13 and 11 local ticks respectively. The owner still handles sector changes, half-hour recruitment, accelerated calendar updates, carrying wildlife and recovery if worker execution fails. User edits first settle any outstanding ticks in order.

One earlier run identified 13 placement refreshes among 17 interruptions. Refreshing identical authored inputs now preserves worker state. Both final runs had zero placement interruptions. Biology still limits the shared physics clock. In run B the last worker batch took 393 ms to compute and 75 ms to pack. These are a single batch's timings. A seeded CPU profile identified animal decision execution and the full graph comparison used for publication among the most expensive operations. Prioritize reducing publication cost and the sustained solver cost. Check frame time and simulated time together. The four-view goal remains open.

**Wildlife worker, Radeon Pro 560X.** Compared revision `375790c` with two runs of the worker in the same in-app browser on the local Mac. Seed 2187, 950 × 586 CSS pixels, 85% resolution (807 × 498), 200% LOD, default postprocessing and physics playing. One benchmark tab ran at a time. Each view settled for 4.5 s and counted frames and simulated time for at least 6.5 s. The first view includes streaming. [Run the four views](../../tests/studio-wildlife-worker-playback.html?run=1)

| View | Before FPS / physics | Worker run A FPS / physics | Worker run B FPS / physics | p95 frame time, before / A / B |
| --- | --- | --- | --- | --- |
| Wildlife | 7.8 / 0.90× | 8.8 / 0.92× | 9.3 / 0.93× | 227 / 199 / 180 ms |
| Foredune | 13.4 / 1.00× | 13.9 / 1.00× | 14.3 / 1.00× | 113 / 104 / 104 ms |
| Swale | 14.0 / 0.87× | 13.4 / 0.95× | 4.9 / 0.49× | 175 / 142 / 602 ms |
| Nearshore | 11.2 / 0.93× | 6.9 / 0.93× | 6.8 / 0.76× | 141 / 209 / 248 ms |

Both runs used the numerically validated WebGPU worker for hearing, fish-school candidates and fish spine offsets. The worker completed 157 and 123 batches, respectively. CPU worker results also contributed to insect movement and metabolism. The paired simulation test exercises a live predation transaction, feeding, a player splash and moving and releasing wildlife. A 180-tick local reference run with 1,057 animals retained the original state trace. The 15–20 FPS target remains open. A trial limiting submissions to one per 0.24 simulated seconds gave 5.4–7.6 FPS for wildlife and 6.9–7.9 for the foredune over two runs, so the live version allows another batch as soon as the previous one completes.

**2026-12-11 · Shell Island playing at 200% LOD.** The in-app preview used seed 2187, a 950 × 586 CSS viewport, 85% resolution (807 × 498 render pixels), and the live default postprocessing stack. The benchmark selects each transect through the studio, waits 4.5 s, then counts draws and simulation seconds over at least 6.5 s. The first view includes ongoing scene streaming. [Rerun the benchmark](../../tests/studio-beach-playback.html?run=1)

| View | Original FPS (Intel UHD 630) | Final FPS (Radeon Pro 560X) | Original / final physics speed | Final p95 frame time |
| --- | ---: | ---: | ---: | ---: |
| Wildlife | 3.6 | 5.2 | 0.77× / 0.85× | 442 ms |
| Foredune | 3.9 | 5.6 | 1.00× / 1.02× | 208 ms |
| Swale | 4.1 | 6.2 | 1.00× / 1.00× | 188 ms |
| Nearshore | 4.7 | 6.7 | 0.99× / 1.00× | 172 ms |

The studio previously requested a low-power GPU. Selecting the Radeon alone gave 2.8 / 5.0 / 5.3 / 5.8 FPS in view order on a separate run. A return to the foredune after the final four views measured 5.6 FPS and 1.00×. The 1.02× sample includes accumulator catch-up across the timing boundary. The 15–20 FPS goal remains open.

The reduced-cost patch shader estimates the union in an eight-neighbor footprint when the temperature-adjusted radius is at most 1.5 physical pixels. Wider radii use global connected components. On the Radeon this reduced the pass from 16–20 ms to about 1 ms. Before the painterly filters, a frozen foredune frame had a mean absolute RGB difference of 0.92/255 against the global algorithm (12.92% of pixels differed by more than 3/255 in any channel). The underwater frame measured 0.004/255 and 0.02%. Secondary water views use four fixed logarithmic transparency bands. Main-view vegetation still resolves sorted depth ranges per pixel. Wind pose textures grow with the active stand. Cached terrain triangles, periodic grid indexing and contact lookups reuse the existing field values.

During warmed foredune playback, instrumentation attributed about 87 ms per presented frame to wildlife updates and roughly 45–53 ms of GPU time to the water capture and composite, including vegetation. CPU and GPU times overlap. Cutting resolution to 55% in an intermediate build reached only 6.0 FPS in the foredune. Any worker split for wildlife must preserve same-step predation, resource withdrawals and player edits. The 180-tick seed-2187 wildlife trace matched the earlier digest with 1,057 agents remaining.

**2026-12-09 · Shell Island frame cost.** Seed 2187, Chrome on Intel UHD 630, 1500 × 980 window at DPR 2, local bounce off. The paused foredune ran at 3.9 FPS, 20.3 with plant draws bypassed for diagnosis and 5.2 at half dimensions alone. The initial beach setting targets at most 480k pixels (815 × 588 here), uses earlier continuous plant transitions and height-based outer fades, reuses padded visibility lists and reprojects small changes in water reflections. Append &detail=full for the high resolution and long distance defaults. Keep individual plumes separate. Merging an entire crown made conspicuous blobs. A camera return restored root offsets across 41 batches. After Play, four-second samples measured 17.1 FPS fully paused and 18.2 during a gentle paused pan. Interpolated ground contact now passes the center directly instead of copying every agent field. Live foredune still ran at 11.8–11.9 FPS at 1.00× simulation and nearshore at 13.5 FPS at 0.94× in the warm repeat. Profile wildlife decisions and main-thread frame scheduling under sustained load before lowering visual detail further.

**2026-12-04 · Repeated grabs and placements.** Sleeping sand keeps its contacts and reuses the surface until disturbed. The active parcel budget excludes sleeping piles. Deliberate picks can now lift anchored seabed props including sponges and hardbottom. In a still-air CPU test with 16 wet scoops, 300 steps averaged 2.28 ms before and about 0.28 ms after. On Shell Island terrain, steady buoyancy was waking even supported piles. Checking loads against friction brought the 16-scoop shoreline case from 3.75 to 0.30 ms per step in isolation. See `tests/studio-repeat-grab.test.js`. Settled prop destinations are indexed. Isolated settled sand piles release their Rapier bodies, retain grains and bonds, and restore locally. The 96-scoop regression re-grabs an early pile after passing 768 parcels. Full Shell Island, seed 2187, 640 × 400, CPU physics, 60 frames each side, six releases per batch in tests/studio-edit-throughput.html?edits=48 measured initial / editing including settle / settled FPS and realtime of 18.94/1.005×, 3.22/0.475×, 3.16/0.474× before and 19.63/1.001×, 4.46/0.660×, 5.76/0.862× after. Settled mesh update fell from 121.86 to 2.33 ms/frame. Original longer run stopped at the active budget during excavation. With ?edits=96 measured 19.50/0.999×, 3.90/0.579×, 4.85/0.727× with 1,222 parcels retained and 26 active. Still open — remove history-wide support, bond and thermal scans, page cold geometry and saved grain data by world tile, measure memory and frame time across extended travel, dense repeated edits, wind and surf. No constant-cost or unlimited storage claim.

**Shell Island playback restoration (November 23).** With zero lamps the comparison sampler had no compatible depth texture. WebGL rejected terrain and water draws with INVALID_OPERATION. A regression test now measures visible pixels contributed by each pass during actual beach playback. Distant terrain outside each shadow camera skips the terrain shader. Wildlife uploads only occupied instance ranges, and fauna sample sand edits once. Lens and mirror caustics on the coastal ground are deferred. The studio light-path bench retains focused lighting. Two 42-frame runs per camera after warm-up at 675 × 450 in the local preview gave the following mean results against the pre-optics beach at `57045ac`. Overview rose from 10.4 to 11.4 FPS and 0.89× to 0.96× physics. Wildlife rose from 9.3 to 11.3 FPS and 0.79× to 0.92× physics. Both restored runs displayed over 203,000 terrain pixels and 96,000 water pixels in the frozen overview pass checks, with zero graphics errors. At the normal full-window layout (1187 × 731), two runs per build averaged 8.54 → 8.67 FPS and 0.816× → 0.829× physics in the overview, and 9.00 → 9.82 FPS and 0.836× → 0.877× in the wildlife view. The overview difference is within run-to-run variation. Further coast lighting work should first measure a beach with multiple authored lamps. [Playback and visibility check](../../tests/studio-shell-playback.html)

**Shell Island CPU, physics, shadow & foliage/optics performance pass (November 25).** Accelerated CPU fauna/physics stepping and GPU shadow/foliage/optics passes for Shell Island Beach while preserving exact CPU/GPU parity, 120 Hz `windWorld` stability, terrain-flush seating, and optical ordering: (1) Eliminated per-agent neighbor allocations and redundant terrain/wind probes across `coastal-fauna.js`, `coastal-ai.js`, and `coastal-kinematics.js` (per-sector read-only `nearList` slices, monomorphic `switch`-dispatched species AI functions, pooled scratch buffers/Maps, stationary crab IK fast path, aquatic wind-exposure skip + `0.65–0.85 m` microhabitat caches, and `cachedLandHeight` / `cachedHeightAt`); (2) Tuned `StudioPhysics` and `windWorld` (`physics.js`, `fluid-forces.js`, `joint-load.js`, `painted-hinges.js`, `reed-stand.js`) via `numSolverIterations = 4` on `reference` `windWorld` (keeping `windWorld.step` at 120 Hz so `gulf-bluestem` remains settled at `0.0295 rad/s`), single-read `flexureTorquePair`, cached degree counts, calm settled aerodynamic early-out, reused load Maps, `unitScale` normal fast path, and `60 Hz` reference `paintedHinges`; (3) Added single-tap `sampleSunShadowFast` (`coastal-shadows.js`, enabled on foliage via `HAS_FAST_SUN_SHADOW` within `max(shadowParams.y, shadowParams.z) + 18 m`), throttled static-paused Near Cascade (`every 3rd frame`) and Far Cascade (`8th` active / `16th` static-paused) with immediate invalidation on camera/sun/sand/placed/gizmo/physics changes, synced tighter `coastal-lod.js` & `wetland-reeds.js` LOD bands (`6.5/11.5/19/28/46` to `12/23/38/58/94` by `treeF`), added perspective site-sphere early frustum reject, skipped `landHeight`/`wetlandSurfaceDelta` inside `<= 4.5 m` (`wetland-surface.js`) and near upright crowns (`< 10.5 m`, `effConform <= 0.01`), tightened `inView` pad (`r + max(1.5, d * 0.045)`) & mirror cull, and added `minDist` + Near `lod === 2` + `primaryIndexCount` + orthographic clip culling and 0-`landHeight` slope/sand transforms (keeping `lod === 2` collapse/sway) across `wetland-reeds.js`, `coastal-props.js`, and `coastal-fauna.js`; (4) Keyed `ReedTransparency` target cache by `${camera.uuid}:${w}x${h}` (LRU cap `8`) with `reedSolidDepthScale` & `baseScale` (`reed-transparency.js`) so Shell Island `opticsSource`/`opticsBounce` render at half resolution with `skipHorizon = true` and restored full viewport before drawing full-res optics (`water-capture.js`, leaving the isolated optical bench at full resolution). Paired Node seed-2187 CPU benchmarks improved `CoastalFaunaSim.step()` from `47.27 ms` (`17,733` `land.height()` calls) to `15.887 ms` (`3,411` calls, `-80.8%` probes; `12.29 ms` / `3,129` calls in isolated fauna run) and `StudioPhysics.step(1/120)` from `3.342 ms` to `2.494 ms` (`116` wind bodies; `2.382 ms` isolated). After the final edit, `217/217` tests in `tests/studio-*.test.js tests/asset-studio-physics.test.js` (`37.58 s`), `15/15` in `tests/asset-studio.test.js` (`396 ms`, `0` fail, `0` skipped total), and `npm run build` (`440` modules, `15.80 s`) passed. Live WebGL 2 verification (`http://localhost:5173`, `0` console/WebGL errors, uncommitted local workspace) passed all 5 HTML checks — `/tests/studio-shell-playback.html` (`675×450`: `overview` `5.89 -> 8.76 FPS`, `0.580× -> 0.732×` physics; `wildlife` `13.81 -> 32.91 FPS`, `0.998× -> 1.006×` physics; `terrainPixels: 203295`, `waterPixels: 96162`), `/tests/studio-wetland-gpu.html` (`pass: true`, `192` pts, `maximumErrorMetres: 0.0001525573816678616`, `maximumFieldError: 0.00046922994439779764`), `/tests/studio-reed-overlap.html` (`8/8` pass), `/tests/studio-water-optics.html` (`pass: true`, `connectedHandfulDrawBoxes: 1`), and `/tests/studio-optical-bench.html` (`pass: true`, `flat.mean: 0`, `dented.mean: 0`) — and raised live `1280×800` Shell Island Beach rates across `overview` paused (`7.7 -> 8.6 FPS`), `overview` Play (`5.7–6.1 -> 7.7 FPS`, `0.57–0.61× -> 0.77×` physics, `2.10–2.20 -> 1.60 ms` last step), `foredune` (`2.8–3.7 -> 7.2 FPS`), `swale` paused (`3.9–4.5 -> 5.4 FPS`, and `~1.9–2.0 -> 2.7 FPS` with placed `Glass concave lens` + `Mirror concave lens` showing crisp plant refraction/reflection and foreground reed occlusion), `nearshore` (`14.7 -> 27.0 FPS`), and `wildlife` Play (`24.6 FPS / 1.00×` physics, `2.00 ms` last step). Next: profile dense GPU rasterization/overdraw in `swale` with optics on hardware RTX GPU. [Shell playback check](../../tests/studio-shell-playback.html) · [Reed overlap check](../../tests/studio-reed-overlap.html) · [Optical bench](../../tests/studio-optical-bench.html) · [Terrain & field agreement check](../../tests/studio-wetland-gpu.html)

Performance work has resumed at the user's request and must now measure both the beach and asset studio. Use isolated in-memory fixtures so neither benchmark touches saved work. The separate `?scene=asset-studio` authoring test now implements constructive sculpting, material painting, named parts/pivots, keyframe transforms, editable material properties, library placements, an unbounded ground material preview, local autosave and portable JSON libraries. See [ASSET_STUDIO_PLAN.md](../../ASSET_STUDIO_PLAN.md) for the schema, boundaries, inspiration and ordered follow-ups. The studio now also previews CPU rigid bodies, editable joints and open-loop force/torque animation. Mechanical properties, surface heat and water transport, resistive circuits and oxygen-limited combustion interact during playback. General soft-body deformation remains open. The beach and historical test implementations remain unchanged.

1. **Coastal playback regression coverage — isolate storm draw spikes next.** [Bounded playback](../../tests/coastal-endurance.html) runs one isolated scene at a time, saves per-phase checkpoints in tab storage and compares matching views with lap two. Stop on unhealthy results. No automatic retries. Quick, comparison, repeated and extended runs cover 96, 384, 1,440 and 9,600 frames with a 30-minute ceiling. Counters cover live scene resources and measured WebGL buffer/texture creation calls, not total process memory.
   - Dec 3 in-app browser, four laps including view changes. Sand Lab (384 × 216, 1× resolution, CPU WebAssembly fields, WebGL2) ran 384 frames in 183.52 s, 50.93 s simulated, 2.09 FPS, 0.28×, p95/p99 866/1199 ms. Wind, rotating camera, 24 grabs/drops and 24 carves, rain, four objects, underwater, day and lunar changes. Programs held at 58 after lap one. Edit FPS recovered from 2.00 → 1.45 → 2.33 on laps 2–4.
   - Shell Island (seed 2187, 675 × 450, CPU physics and wind worker, WebGL2) ran 384 frames in 113.61 s, 53.56 s simulated, 3.38 FPS, 0.47×, p95/p99 660/1961 ms. Storm foredune peaks 2438/421/2130/881 ms. Wildlife and nearshore both fell below half warm speed on lap three with programs steady at 34. Only 25 of 8,990 buffer creations occurred after lap two. Added a consecutive-view stop after this run and replayed that trace numerically. Longer soaks and cross-device validation remain open.
   - Dec 3 follow-up. [Shell Island breakdown](../../tests/studio-stall-profile.html) alternates weather at fixed views and moves between views under matching conditions. At 540 × 360 across 144 frames, 4.89 → 6.11 FPS, 0.81× → 0.88× simulation, worst frame 1967 → 1387 ms. Finishing individual surface bakes used to reset the entire landscape. Keep vegetation resident, refresh roots and wind poses independently, and invalidate only tiles near moved plantings. Fixed fair foredune vegetation time fell from 90/82 to 14/13 ms per frame. Wildlife simulation still took 93/91 ms there. Nested timings overlap.
   - Four-lap repeat of the 675 × 450 Shell Island route after the changes completed in 63.46 s of measured playback, 46.60 s simulated, 6.05 FPS, 0.73×, p95/p99 326/416 ms. Foredune peaks 1316/774/373/370 ms. No repeated collapse on lap three.
   - Dec 3 vegetation streaming. Shell Island now generates distant crowns and horizon stands in batches of up to 32 tiles on a CPU worker. Nearby tiles within 120 m are immediate. Distant plants fill in over several frames. Use `canopy=sync` for the local reference. Seed 2187 matches the local instance buffers after a camera turn and worker failure. In the same 144-frame, 540 × 360 browser route before and after streaming, 3.81 → 5.06 FPS, 0.90× → 0.91× simulation, worst frame 1669 → 949 ms. First storm foredune peak 1669 → 826 ms, main-thread crown tiles 347 → 50, crown time 64 → 9 ms/frame. Timings vary across runs. The largest remaining stall was switching the overview to storm.
   - Dec 3 wildlife. A consistent resident layout across species and births and reusable species/sector counts reduced CPU time in `node tools/profile-wildlife.mjs [checkout] [expectedDigest]` from 4751 to 2069 ms against e5121c4. Seed 2187, flat water, WASM perception, 180 × 50 ms, 18 disturbances, 1042 survivors. Every tick matched for identity, position, yaw, fear, activity state, energy, life stage, drive, speed and survival. The extra optional slots per animal trade memory for speed. Rigs remain allocated on demand.
   - Two 144-frame runs per version, 540 × 360 in-app browser, original / changed / changed / original. Fair foredune animal work fell from 132–139 to 84–97 ms/frame. Overall 5.46 / 5.41 / 5.01 / 5.16 FPS at 0.91 / 0.91 / 0.91 / 0.92×. No reliable end-to-end gain. Live population counts vary with elapsed time. All safety checks held.
   - Dec 3 [Shell Island frame timing](../../tests/studio-frame-timing.html), seed 2187, 540 × 360, 144 draws per run in the in-app browser. GPU queries on / off gave 5.92 / 5.97 FPS and 0.87 / 0.86× simulation. Poll asynchronously. Checking GL errors on every draw during development cost ~105 ms/frame and distorted wind delivery. The final test checks errors after playback and monitors context loss throughout. Direct probe cost averaged 0.086 ms, with 143 valid GPU samples. Draw intervals include scheduling and overlap GPU execution. Pending fences alone cannot quantify blocked time.
   - Fair foredune averaged 215/207 ms GPU on the two laps vs wildlife 43/46 ms. Foredune still advanced at ~1× with no wind limits. Storm overview peaks on frames 13 and 96 spent 589/603 ms inside draw, GPU 119/147 ms, wind queue 9 of 36. With graphics probes disabled the same draws took 544/609 ms and entering wildlife also spiked to 704 ms inside draw. Across the timed run the 200 ms catch-up cap excluded 2.22 s, wind limits 0.83 s. Wind batches averaged 10.6 ms compute and 20.4 ms round trip.
   - Next, break down the storm and view transition spikes inside draw into scene preparation, uploads, first-use shader work and driver waits. Profile individual GPU passes in the steady foredune separately. Keep safety stops and measure longer playback and memory on both devices.

**Native presentation follow-up (2026-11-10):** one scalar SIMD-comparison baseline stopped after 76 frames with `Invalid Surface Status` while acquiring the window image, including the existing one-time reconfigure retry. It is excluded from performance aggregates. No new shader failure was reported; offscreen parity passed. Investigate window occlusion/resize/surface lifecycle separately; do not hide repeated failures with unbounded retries or weaken the one-frame guard. [Failure retained in the report](../../tests/results/simd-2026-11-10/report.html).

**Repeated November 14:** eight normal 96-frame runs completed, but a later shared-water-input run stopped at 27 frames with the same window-image acquisition error. Excluded from averages; no retry run. The runtime's `contextLost` field here means any renderer failure, not proof of GPU device loss. No shader compilation/device-loss reason was logged. Final offscreen image checks, GPU oracles and 32-frame rain playback passed. **The captured occlusion race is repaired below; broader OS lifecycle testing remains open.** Preserve both failures and the existing bounded stop/reconfigure policy. [New failure and completed runs](../../tests/results/water-consumers-2026-11-14/report.html).

**November 14 native presentation repair:** captured status `8192` means the Mac window was occluded. Fresh visibility checks now cover the gap between the event pump and asynchronous frame preparation/acquisition. One already-running hidden frame finishes into a bounded temporary image; later callbacks suspend, and visible frames still present directly without a blit. Repeated visible-surface failures and unrelated/device errors still stop work. Native diagnostics now distinguish `rendererFailed` from actual `deviceLoss` / `contextLost`. 76 focused tests and both builds pass; a 24-frame real-GPU clear/readback alternation passes, full-scene hidden/restored images are exact, 24 fixed physics steps pass, and 96 ordinary windowed rain/wind/object/carve frames complete without reconfiguration or device loss. Measured 5.42 FPS / .722× realtime / 209 ms p95 at fixed 320 × 200, 3,024 markers; a stability run, not an A/B speedup claim. Two optional OS interaction probes ended without a complete hide/restore cycle (one observed hiding, the other stayed visible); simulated restoration is verified, actual OS restoration/resize/display switching, longer sessions and Windows remain open. Do not erase previous failures or claim all historical crashes solved. [Diagnosis, raw results and images](../../tests/results/native-presentation-2026-11-14/report.html).

## 2026-12-09 · Dense vegetation at high detail

Shell Island 2187, eye (0, 5, 0) toward (25.368, 0, −11.8328), in-app browser at 774 × 619 internal pixels. Camera stationary, animation on, physics stopped, camera lamp off. Timed 25 full studio draw intervals after four seconds of warmup and worker queue drain.

| LOD | FPS before → after | p95 frame ms | Vegetation triangles submitted |
| --- | --- | --- | --- |
| 250% | 2.14 → 4.04 | 721 → 295 | ~778k → ~382k |
| 500% | 2.05 → 4.00 | 786 → 287 | ~932k → ~450k |

The padded view and reflected view now cull close stands outside both views. Skip dormant layers for whole days. Above 100%, logarithmic increases replace the previous growth in articulated range and crown budget. Similar foreground silhouettes and shoreline in the paired views, with some change in middle-distance detail. Still slow in this view. These short fixed-camera runs do not measure physics throughput or travel stalls.
