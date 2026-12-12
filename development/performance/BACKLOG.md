# Performance and native migration backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Reach 15–20 FPS at 200% LOD with physics near real time. Decisions, prey removal and food transactions now share a worker. Nearshore reached 18.0–19.8 FPS at 0.51–0.54× physics. Foredune reached 11.7–12.3 FPS, swale 14.7–14.8 and wildlife varied from 13.7 to 24.2. Reduce the cost of publishing the full actor and food graph and profile the behavior solver with a populated nearshore sector. Preserve atomic transactions, exact edit recovery and the fixed biology timestep. Measure both clocks before and after. Check long-tail frame times on the foredune and time spent entering a sector. Recheck storm and accelerated-calendar paths after changing ownership.

Measure full-scene FPS, simulation speed, p95 frame time and memory at fixed settings. For the native vegetation port, share resident terrain and water, check edited ground and shadows, then compare composited captures against WebGL. Keep the existing renderer until parity is measured.

## Evidence

- [Frame cost and playback regressions](HISTORY.md)
- [Migration sequence and measured trials](MIGRATION.md)
- [Earlier experiments and research queue](EXPERIMENTS.md)
- [Benchmarks and rejected approaches](REPORTS.md)


## Optional workload suite

- A small saved workload suite (calm shore, storm, rain on glass, edited terrain, busy objects) with per-stage timing and before/after image export would make future tuning more reliable. Keep it behind QA controls.
