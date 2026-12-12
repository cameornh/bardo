# Performance and native migration backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Reach 15–20 FPS at 200% LOD during Shell Island playback. The local Mac currently reaches 5.2–6.7 FPS at 807 × 498, with 0.85× simulation in the first wildlife view and approximately real time in the three warmed views. Budget 50–67 ms per frame. Profile wildlife feeding, terrain and water queries against the remaining water and vegetation passes. Check tile stalls and CPU packing during travel. Separate scene preparation, upload, compilation and driver waits during storms and view changes.

Measure full-scene FPS, simulation speed, p95 frame time and memory at fixed settings. For the native vegetation port, share resident terrain and water, check edited ground and shadows, then compare composited captures against WebGL. Keep the existing renderer until parity is measured.

## Evidence

- [Frame cost and playback regressions](HISTORY.md)
- [Migration sequence and measured trials](MIGRATION.md)
- [Earlier experiments and research queue](EXPERIMENTS.md)
- [Benchmarks and rejected approaches](REPORTS.md)


## Optional workload suite

- A small saved workload suite (calm shore, storm, rain on glass, edited terrain, busy objects) with per-stage timing and before/after image export would make future tuning more reliable. Keep it behind QA controls.
