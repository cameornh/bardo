# Performance and native migration backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

[December 24 live beach](HISTORY.md#december-24-live-beach-at-200-lod) is the latest check of the 1× goal. Replay both workloads on the current world with CPU limits logged. Separate foam sampling, mobile debris, grain support, rigid contacts and wildlife publication. Inspect motion and handoff latency at the fixed 8 Hz decision interval and watch the cost in frames per second. Keep the older runs as controls for their own world revisions.

The [articulated shorebird and worm comparison](../generality/ANIMAL-MOTION.md#shorebird-performance-comparison) separates passive link cost from full-scene timing. Repeat the control alongside every long run. The unchanged beach alone varied from 0.985× to 0.480× at the same settings. The updated beach measured 15.03 FPS and 0.955× median physics in the final run. The first wildlife view reached only 0.58×.

[Fourteen shoreline edits](HISTORY.md#december-22-sustained-shoreline-load) at 1920 × 1080, 200% LOD and 85% resolution on the Mac reached 6.0–6.9 FPS and 0.81–0.86× physics in the twelve seconds after settling. The first four seconds after the last drop remain the priority at 4.2–4.5 FPS and 0.60–0.63×. After seven edits the same view reached 8.1–12.7 FPS and 0.70–0.93×. Preserve the original [shorter comparison](HISTORY.md#december-22-shoreline-edits) and use the longer test to track the slowest windows.

Time active grain contacts and heightfield replacements alongside water exchange when waves reach several piles at once. Profile the cost of loading and publishing the contact graph, including motion through gaps in otherwise resting structures. Keep the full solver for moving and changing loads. Track how many completed ticks each worker is waiting to return during long draws. Repeat with the user's saved terrain, storms, longer sessions and RTX.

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
