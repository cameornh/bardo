# Performance and native migration backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Reach 15–20 FPS at 200% LOD during Shell Island playback. At 807 × 498 the worker improves the wildlife and foredune views, but nearshore fell from 11.2 to 6.8–6.9 FPS and the swale varies substantially. Budget 50–67 ms per frame. The worker handles perception, fish posing, metabolism coefficients and insect movement. Most animal decisions, contacts and feeding transactions still share the rendering thread. Move the coupled animal and spatial food state together, with ordered player inputs and edit notifications. Use the paired feeding and carry tests to check correctness. Compare CPU worker and GPU timings nearshore to distinguish graphics contention from terrain queries, worker packing and asset streaming. Check tile stalls during travel and distinguish preparation, upload, compilation and driver waits in storms and on view changes.

Measure full-scene FPS, simulation speed, p95 frame time and memory at fixed settings. For the native vegetation port, share resident terrain and water, check edited ground and shadows, then compare composited captures against WebGL. Keep the existing renderer until parity is measured.

## Evidence

- [Frame cost and playback regressions](HISTORY.md)
- [Migration sequence and measured trials](MIGRATION.md)
- [Earlier experiments and research queue](EXPERIMENTS.md)
- [Benchmarks and rejected approaches](REPORTS.md)


## Optional workload suite

- A small saved workload suite (calm shore, storm, rain on glass, edited terrain, busy objects) with per-stage timing and before/after image export would make future tuning more reliable. Keep it behind QA controls.
