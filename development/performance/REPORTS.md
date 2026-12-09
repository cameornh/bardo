# Benchmarks and rejected approaches

[Current priorities](BACKLOG.md) · [All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

Historical notes in their original order. The current backlog takes precedence over earlier next steps.

## Evidence and maintenance

- Latest spatial-query investigation: [exact CPU candidates and failed complete-scene measurement gates](../../tests/results/cpu-spatial-2026-11-19/report.md). Both remain experimental; no new live speedup is claimed.

- Latest dual-scene pass: [studio CPU improvements, beach contact trial, full-frame measurements and exclusions](../../tests/results/dual-scene-2026-11-19/report.md). Studio editing is about 3× faster and the cursor-query workload gains 5.25% FPS; physics stays near realtime. Beach results are mixed; its trial remains isolated. Future performance passes must cover both scenes.

- Latest CPU field batch: [exact grid/scalar work, full-scene throughput, alternating rain and limitations](../../tests/results/field-batch-2026-11-14/report.html). Busy +6.1%; alternating rain +5.2%; standalone rain noisy and negative in aggregate. Next profile surface/contact preparation and neighbor construction.

- Latest native presentation repair: [occlusion race, exact full-scene images and bounded window playback](../../tests/results/native-presentation-2026-11-14/report.html). Visible drawing/physics are unchanged; no speedup claimed. CPU deposition/air/scalar batching is now measured below; remaining surface/neighbor work is next. Retain actual OS restoration, resize and long-session checks in priority 0.

- Latest shared-water-input pass: [consumer ownership, full-frame timings, 11 GPU cases and 12 image comparisons](../../tests/results/water-consumers-2026-11-14/report.html). Live WebGPU/native uses shared flow/foam/rain input preparation with a CPU toggle/fallback. Busy +4.1%, rain +2.1%, calm flat; physics mirrors and optical density remain. The captured window-acquisition timing gap is repaired above. CPU field batching now has separate evidence below; full GPU ownership and optical reconstruction remain open.

- Latest terrain-bound trial: [GPU/CPU ceilings, three image variants and six full-scene runs](../../tests/results/empty-space-2026-11-13/report.html). Numerically conservative; no throughput win, so live defaults remain unchanged. Its recommended water-consumer follow-up has now been measured above; do not repeat this terrain trial without a different workload hypothesis.

- Latest active-list trial: [ordered GPU compaction, exact images, seven full-scene runs](../../tests/results/particle-compaction-2026-11-13/report.html). Keep it experimental: reduced vertex submissions do not establish a throughput gain. No change to live defaults, physics or historical snapshots.

- Latest CPU SIMD trial: [exact numerical checks, full-scene timings and native image comparison](../../tests/results/simd-2026-11-10/report.html). Optional pressure/particle toggles are available in both live hosts but stay off by default: the ~2% edited-scene average did not repeat reliably. Larger raised-sculpture and Windows/RTX timings remain unmeasured.

- Latest native desktop experiment: [completion ordering, exact image parity and full-loop measurements](../../tests/results/native-waits-2026-11-10/report.html). Restored CPU/GPU overlap improves native FPS by 45% and realtime by 40% on the AMD Mac; the native host still trails the earlier browser measurement. See research item 9 for remaining waits and rejected worker architecture, and item 10 for the completed, inconclusive SIMD trial.

- Latest queue experiments: [field topology and coarse pressure locality](../../tests/results/field-locality-2026-11-08/report.html). Two ABBA comparisons: 8.74 → 9.85 and 9.55 → 10.35 FPS; 0.583× → 0.656× and 0.637× → 0.690× realtime, at 320 × 200 / 1,164 water markers on AMD GCN-4. CPU-only FPS was flat. Seven GPU/CPU oracle cases plus overflow guard passed, and live factory/toggle playback passed 24 steps. 91 relevant tests passed and build passed; one pre-existing routing source assertion in `tests/rtx-profile.test.js:81` still expects the old WebGPU startup backend expression. Update that assertion when deliberately refreshing the routing test, rather than changing historical behavior here. No observed device loss in completed checks; longer/busier/RTX validation remains open.

- Latest full-scene WebGPU: [shared scene, appearance and complete-workload comparison](../../tests/results/full-webgpu-2026-11-08/report.html). Native rendering preserves the shared live scene; connected GPU water shares its device but CPU ownership/readback remain. Keep the reduced prototype and full port distinct.

- Earlier WebGPU prototype: [resident simulation + rendering](../../tests/results/resident-water-2026-11-08/report.html). 24 numerical tests/build passed, independent CPU/GPU comparisons at 48/192/1,164 markers, deliberate overflow guard and bounded calm/wind playback. No unexpected device/context loss in completed checks. The live scene and historical implementations were not changed. The renderer uses Gaussian water and cached raster terrain, not Gaussian conversion of every surface. Startup now has a single Start test action that verifies, prepares and plays a bounded 30-second run; opening an HTML file directly points to localhost. Browser startup/playback and the build were rechecked.

- Latest CPU / editing evidence: [complete frames, normal playback and edit soak](../../tests/results/cpu-throughput-2026-11-07/report.html). Exact transfer now has a WebAssembly CPU path; do not relist it as unimplemented. Fine visual updates are combined across at most two fixed bulk steps; retain a visual regression check when changing that cadence.
- Current compute baseline: [connected fields](../../tests/results/connected-fields-2026-11-07/report.html); [particle compute, video transcript review](../../tests/results/particle-compute-2026-11-07/report.html); [earlier field pass](../../tests/results/field-performance-2026-11-06/report.md).
- Instancing, split surface tracing/shading, half-resolution soft water particles, CPU multigrid and optional connected GPU compute already exist. Do not relist them as wholly unimplemented ideas.
- Rejected particle prototypes: a full-screen max-depth hierarchy, an extra grain preparation pass, and covariance projection moved into the fine-lighting pass were slower. Keep them rejected until a different workload provides evidence. Current raw-depth occlusion is conservative and optional. Audit signed `pow(x, 2)` in future live shader changes; use `x*x` for signed covariance terms without silently modifying historical snapshots.
