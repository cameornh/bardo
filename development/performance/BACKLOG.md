# Performance and native migration backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

[Replies between physics slices](HISTORY.md#worker-replies-between-physics-slices) reduced median delivery delay from 228 to 121 ms in the fourteen-scoop trace. Playback frame p95 fell from 907 to 649 ms. Drawing more often cost time, and playback went from 0.426× to 0.408×. Two shelf comparisons were slower, and the final switch check was faster. The setting stays off by default. [Interrupted swimmer updates](../physics/WAKES.md#checks) now retain the current and wake missing from older water snapshots in both modes. The [prior contact controls](HISTORY.md#wildlife-handoffs-during-contact) still cover sweeps and reuse of generated shelter geometry.

First measure whether presentation can wait for a completed catch-up interval while still bounding input and display delays. Compare both delivery modes with the same drawing budget and the same physics steps. Next compare the existing 125 and 250 ms publication settings on the same recorded queue of decisions and contacts. Split the idle wait from encoding and measure the extra work per second alongside the number of replays avoided. Keep tick order, contact timing, live edits, water impulses and fallback identical. Profile the busiest water steps where a result posted during one slice can still miss a possible strike. Keep the [loose object](HISTORY.md#loose-objects-during-shoreline-edits) and [sparse survey](HISTORY.md#sparse-shoreline-surveys) controls.

The [December 26 workloads](HISTORY.md#december-26-beach-workload-comparisons) cover 13 cases including storms, multi-source fires, dense fish, plant cover, moving rigid bodies and the seven and fourteen shoreline edits. The **1× goal is open**. [Matched shoreline edits](HISTORY.md#water-flow-around-edited-sand) cut median water step time by 15.0–17.7% in the fourteen-scoop replay. Live playback at 200% LOD averaged 0.602× before and 0.605× after, with the two pairs differing on the direction of the change. The [rolling glass and mirror comparison](HISTORY.md#rolling-glass-and-mirrors) cut pressure search cost from 2,274 to 60 ms per simulated second in the repeat. The [contact trials](HISTORY.md#shoreline-contacts-and-wake-transport) now include cups and lenses. Reusing the initial dunes, rejecting distant cuts and reducing wake work brought the combined drop and roll to 0.30× for balls and 0.18× for the mixed load. The [water survey comparison](HISTORY.md#water-surface-surveys) separates the cost of measuring the water surface from submitting the film to the GPU. The [pool measurements](HISTORY.md#pool-exchange) now separate wakes, forcing, face transport and settling. Timber preparation took less than 10 ms per window in these loads. A complete 8 Hz wildlife tick including publication needs to fit in 125 ms. Profile the crowded school and the arrival in scrub from a cold start and after a long run. Keep publication latency and capture response in the comparison. Log CPU speed limits throughout, repeat with saved terrain and on RTX, and retain the [December 24 control](HISTORY.md#december-24-live-beach-at-200-lod).

The [vertex wobble comparison](HISTORY.md#vertex-wobble-and-beach-playback) found similar physics rates in both directions of the toggle. Repeat on the Windows GPU under camera motion. Use the separate replay and wake timers in `opticsTrace` and `opticsMixed` to compare the first contact after travel and the cost of the preview copy at startup. Preserve fixed solver steps and the 60 FPS ceiling.

The [live controls](HISTORY.md#live-comparisons) retain per-tab choices through reloads. The live default is FXAA. Choose Off to match earlier unfiltered runs. A forced refresh previously discarded every setting. An automatic reload on selection did not reproduce in Chrome or the in-app browser. If it recurs, record the browser, launch URL and navigation reason alongside any development server reload.

### Additional paired scenarios to try

Vary one cause at a time. Use recorded starting states, count the live participants and confirm the event happened. Report frame pacing, completed physics ticks, peak memory and time to recover alongside each specific measure. Keep all earlier comparisons available.

| Pair | What to check |
| --- | --- |
| Resting shorebird colony, then a predator crosses it | Simultaneous perception, alarm propagation, takeoff poses, shadows and worker delivery latency. Compare the same number spread along a beach. |
| One dense school vs the same fish in scattered pods, at the same depth | Candidate counts, exact fallback frequency and feeding transactions. Keep a separate unstocked control at the same location. |
| A quiet beach at dusk vs the same view with several carcasses through dawn | Spawning, decomposition, light-dependent activity, retirement and retained memory over several nights. |
| Stationary hand-built enclosure vs repeatedly lifted and replaced roof | Shelter access and invalidation, restricted animal movement, cost of waking rigid and sleeping contacts. |
| Flood over an intact sand berm vs a small breach in the same berm | Wet-front growth, erosion, transport of loose grains, water mass error and recovery once flow stops. |
| Loaded wet sand span before and after removing a support | Contact graph splits, sleeping, convergence, rigid shape swaps and maximum tick time at collapse. |
| Loose driftwood vs the same logs with tangled rope and algae in moving water | Self-contact pairs, bending, two-way fluid coupling and tension error. |
| Head-on reflections vs a grazing view through overlapping glass and mirror layers | Ray depth, GPU draw time, reflection frequency and overdraw at fixed object count. |
| Several return trips across habitat boundaries after edits vs an unedited loop | Resident counts, stale terrain, cumulative memory, load stalls and recovery after re-entering a sector. |

### Prior comparisons

[Heated vessels](HISTORY.md#heated-vessel-comparison) retained air under a sealed lid, vented 754 mg through a 1.5 mm gap during compression and did no pressure work with the walls spread apart. Internal flow took 283–347 ms per simulated second in the closed and vented cases. Repeat with several interacting compartments.

The [articulated shorebird and worm comparison](../generality/ANIMAL-MOTION.md#shorebird-performance-comparison) separates passive link cost from full-scene timing. Repeat the control alongside every long run. The unchanged beach alone varied from 0.985× to 0.480× at the same settings. The updated beach measured 15.03 FPS and 0.955× median physics in the final run. The first wildlife view reached only 0.58×.

[Fourteen shoreline edits](HISTORY.md#december-22-sustained-shoreline-load) at 1920 × 1080, 200% LOD and 85% resolution on the Mac reached 6.0–6.9 FPS and 0.81–0.86× physics in the twelve seconds after settling. The first four seconds after the last drop remain the priority at 4.2–4.5 FPS and 0.60–0.63×. After seven edits the same view reached 8.1–12.7 FPS and 0.70–0.93×. Preserve the original [shorter comparison](HISTORY.md#december-22-shoreline-edits) and use the longer test to track the slowest windows.

In the [fourteen-edit comparison](HISTORY.md#pool-exchange), matched column updates ran faster and all 800,800 records agreed. Real-time playback remains open. In the first updated settling window, wakes cost 225 ms per simulated second, water and bed forcing 128 ms, face exchange 112 ms and settling including seepage 32 ms. Profile the cost of loading and publishing the contact graph, including motion through gaps in otherwise resting structures. Keep the full solver for moving and changing loads. Track how many completed ticks each worker is waiting to return during long draws. Repeat with the user's saved terrain, storms, longer sessions and RTX.

The subsequent [shared water pressure solve](../physics/SHORE-WAKE.md#cpu-cost) reduced the timestep error in shelf flooding. Median water step time increased by 47–50% in three paired CPU runs with 5,005 columns. The [pressure and wake comparison](HISTORY.md#shore-pressure-and-wake-transport) recovered part of that cost. Median water step time fell by 13.7–15.4% with identical inputs. On the edited beach, staging face transfers took 58 ms per simulated second against 9 ms for all six pressure sweeps. Wake preparation took 73 ms, transport 76 ms and writing the wake snapshot 1 ms. The [depth comparison](../physics/SHORE-WAKE.md#cost-by-depth) now separates still water from moving water. Extra pressure sweeps in a moving 8 m tank cost about 2.35 ms per step. The [edited bed comparison](HISTORY.md#water-flow-around-edited-sand) now replays identical contacts and measures the full wake cycle. Staging took 7.6% less time per live column. Bed and wave forcing together took 1.7% more. The [separate profiles](HISTORY.md#sparse-shoreline-surveys) put the wave driver at 40.5% of column forcing and bed sampling at 33.2%. Wake velocity projection and flow sampling outweighed strain. Keep the changing and fixed pile controls, 3 m and 8 m loaded tanks and quiet control alongside future changes. Recheck the fixed-pile p95 and five-shelf outliers. Preserve both wake buffers, peak timing, short-wave energy loss, water and tracer budgets and the steady wake under reversal and rotation.

Shell Island Beach now prepares the collision world, wind and wildlife workers, initial wildlife snapshot and held-sand shaders during load. [First-grab measurements](HISTORY.md#december-17-first-grab) cover the swash view on the Mac. Check the first rendered pickup after a long preview or a sector jump on RTX, including the cost of sending changed wildlife state.

At 200% LOD the [six-pass Mac check](HISTORY.md#december-18-wildlife-and-sponge-surfaces) averaged 26.0 FPS and 0.999× physics. The weakest 7.5-second window was 0.996×. The larger viewport averaged 11.8 FPS and 0.992× over one circuit. Routine recruitment and travel can now complete entirely in the wildlife worker. Focus on the cost of a 15 Hz wildlife tick and publishing the actor and food graph, including the first population after a camera jump. Measure time spent in individual species updates, serializing rigs and delivering state. The foredune and swale still need rendering work in dense vegetation and water. Compare steady frame intervals, half-second physics speeds and cold arrivals at fixed settings. Preserve ordered food transactions, edit recovery, capture and the fixed biology timestep. [Four-view timings and repeatable test](HISTORY.md)

Measure full-scene FPS, simulation speed, p95 frame time and memory at fixed settings. For the native vegetation port, share resident terrain and water, check edited ground and shadows, then compare composited captures against WebGL. Keep the existing renderer until parity is measured.

The [WebGPU workload audit](WEBGPU-AUDIT.md) separates completed solver throughput from presentation and single-tick latency. Repeat the solver test on RTX. For GPU scaling, test a resident sediment field against the CPU and measure mass exchange, readbacks and frame pacing.

## Evidence

- [Frame cost and playback regressions](HISTORY.md)
- [Migration sequence and measured trials](MIGRATION.md)
- [Earlier experiments and research queue](EXPERIMENTS.md)
- [Benchmarks and rejected approaches](REPORTS.md)


## Optional workload suite

- A small saved workload suite (calm shore, storm, rain on glass, edited terrain, busy objects) with per-stage timing and before/after image export would make future tuning more reliable. Keep it behind QA controls.
