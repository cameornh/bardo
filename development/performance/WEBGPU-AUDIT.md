# What WebGPU does in Bardo, NeDO and Tidemote

December 14, 2026. Hardware-accelerated Chrome 158 on an Intel MacBook Pro with a Radeon Pro 560X. WebGPU identified AMD GCN 4 and exposed timestamp queries and shader-f16. The workloads ran individually. The RTX 5070 Ti still needs a separate measurement. [Raw measurements](webgpu-audit-2026-12-14.json)

## Where work runs

| Path | Executes on | Data ownership |
| --- | --- | --- |
| Shell Island scenery, Gaussian vegetation, water captures and painterly effects | Three.js WebGL2 on Metal | The studio supplies transforms and visual state. Drawing and postprocessing already use the GPU. [View](../../src/asset-studio/view.js) |
| Wildlife decisions, feeding, predation and food balances | JavaScript decision worker in normal playback | The worker publishes changed actor and resource fields together. The owner reconciles pending ticks for player actions. [Decision worker](../../src/asset-studio/wildlife-decision-worker.js) |
| School neighbors, hearing candidates and fish spine offsets | WebGPU in the wildlife worker, with CPU references | The kernels upload inputs and return masks or offsets through staging buffers. The CPU reconciles school candidates against double-precision positions. The school kernel compares all pairs and its live caller accepts up to 512 fish. [Compute service](../../src/asset-studio/wildlife-compute-service.js) · [School queries](../../src/asset-studio/wildlife-runner.js) |
| Fabric layer contact | CPU XPBD for registered fabric, WebGPU NeDO in opt-in tests | The standalone NeDO fixture reads node positions for quality checks. The beach cloth test tracks completed solver time separately from the beach clock. [Matched contact tests](../physics/FABRIC-CONTACT.md) |
| Full WebGPU sand lab | Separate, opt-in WebGPU rendering and connected water compute | Simulation and rendering still exchange CPU and GPU data. The earlier full water configuration returned about 1.36 MB per update. A matched cleanup reduced render passes from 49 to 40 and produced roughly 8 FPS in both arms at 320 × 200. These figures concern the sand lab. [Backend](../../src/webgpu-sand-lab/README.md) · [Pass measurements](../../tests/results/webgpu-pass-cleanup-2026-11-08/report.html) |

## Same-machine comparisons

**Tidemote.** We bundled the upstream simulation engine at revision 4bf7f717 into a temporary ES module and ran its ordinary frame method in Chrome. It keeps particle state on the GPU, bins particles into a grid and dispatches work indirectly for living cells. The GPU resolves feeding claims. The interface receives periodic census information. These operations have different costs from iterating a learned cloth solver with mesh contact. [Simulation design](https://github.com/thallada/tidemote/blob/4bf7f717863dda25a586f045c6e0e0b92a89de04/docs/simulation.md) · [Upstream hardware and performance methods](https://github.com/thallada/tidemote/blob/4bf7f717863dda25a586f045c6e0e0b92a89de04/docs/performance.md)

| World | Living at final read | Median completed ms/step, one step per wait | Median completed ms/step, four steps per wait |
| --- | ---: | ---: | ---: |
| 8,192 particles, fresh | 145 | 1.8–2.6 | 1.32–1.45 |
| 32,768 particles, fresh | 612 | 2.6–2.8 | 2.03 |
| 131,072 particles, fresh | 2,488 | 2.5 | 1.93 |
| 131,072 particles after two simulated minutes | 31,425 | 4.8–5.7 | 4.07–4.25 |

Each range brackets two block medians. These are simulation-only measurements with a null draw target, 1/60-second steps, seed 23 for particle placement, a 16:9 world and default engine settings. The fresh worlds warmed for eight steps and the older world warmed for 7,200. Each then ran eight samples at each batch size in order 1, 4, 4, 1. Every sample ended at queue completion. The final particle read was outside timing and all particle positions were finite. The upstream million-particle and four-million-particle mature-world figures were collected on an RTX 4070 Ti.

**Official NeDO demo.** The authors publish both CUDA code and an interactive WebGPU implementation. In their live Cloth Sphere tab the Radeon ran FP16 on 2,883 vertices and 5,400 triangles at five iterations. The displayed clock went from 0.01 to 1.76 seconds over 11.00 wall seconds, or 0.16×. The interval includes initial settling. The browser code budgets solver iterations, can group several simulation steps and schedules drawing separately. This makes mesh size, presentation rate and physical time three different measurements. [Interactive demo](https://zhoujingyu.com/nedo/) · [Browser code inspected](https://zhoujingyu.com/_astro/SimulationExamples.astro_astro_type_script_index_0_lang.BEs5JmzT.js) · [Native implementation](https://github.com/zhojyu/nedo)

**Bardo’s NeDO fixture.** Bardo uses version 0.6.1 of the separate WebGPU port. Two 25-vertex sheets interact with one another, a floor and a sphere. Each block starts from the same authored state, warms for five ticks and measures 32 ticks. The two wait schedules run identical geometry, forces, exact contact refresh and FP32 settings. The median JavaScript step call took 0.13–0.8 ms per tick across both budgets. [Rerun the workload audit](../../tests/webgpu-workload-audit.html) · [WebGPU solver](https://github.com/scottstts/NeDO-Web-Sim)

| Substeps × iterations | One wait per tick | One wait per four ticks | Encoded dispatches in a separate tick trace | GPU compute pass in that trace |
| --- | ---: | ---: | ---: | ---: |
| 1 × 2 | 22.7–24.5 ms/tick | 13.6–18.7 ms/tick | 59 direct + 161 indirect | 5.70 ms |
| 5 × 5 | 156.0–157.8 ms/tick | 78.4 ms/tick | 478 direct + 1,060 indirect | 43.25 ms |

Each traced tick used one queue submission and one compute pass. Indirect dispatches can launch zero workgroups. The hardware timestamp covers the compute pass. Completed wall time also includes copies, scheduling and browser notification. The difference cannot be attributed entirely to any one of these. A separate continuously advancing run reached 12.0–12.1 ms/tick for the four-tick reduced-budget blocks. Batching improves throughput and increases the time before individual results become available. Bardo’s existing beach benchmark already groups up to six overdue ticks and measures completed fabric time.

We explicitly enabled shader-f16 and compared actual FP32 and FP16 worlds in FP32/FP16/FP16/FP32 order at 1 × 2. Each world supplied 36 poses for quality checks followed by twenty timed four-tick groups. FP32 took 11.92–12.20 ms/tick and FP16 took 11.72–12.45. Both preserved the pins and had zero sampled sheet crossings. Maximum sphere penetration was 0.76 mm in FP32 and 1.94 mm in FP16. At pose 12 the largest coordinate differences from the CPU FP32 reference were 9.30 and 31.92 mm respectively. FP16 showed no consistent timing advantage.

## Shell Island playback and the buffer fix

The school kernel previously allocated input, output and staging buffers whenever the fish count changed. It now retains capacity and binds just the active range so a smaller school has the correct row stride. In 96 updates alternating between 127 and 128 fish after warmup, allocations fell from **288 to zero**. The median completed query changed from 1.0 to 0.7 ms and p95 from 1.2 to 1.1 ms. Every result matched the CPU. The diagnostic also checks empty schools, one fish, mask-word boundaries, shrinkage and regrowth to 512.

Two full beach runs used seed 2187, LOD 200%, 807 × 498 internal resolution and playing physics. The existing four-view benchmark warmed each transect for 4.5 s and sampled for at least 6.5 s. The moving-wildlife transect can select a slightly different camera pose on each visit. The baselines here use ordinary wildlife and no added NeDO load.

| View | Before / after FPS | Before / after p95 frame ms | Before / after physics |
| --- | ---: | ---: | ---: |
| Wildlife | 21.6 / 21.5 | 57 / 56 | 1.00× / 1.00× |
| Foredune | 18.7 / 18.7 | 63 / 65 | 1.00× / 1.00× |
| Swale | 26.5 / 26.7 | 46 / 45 | 1.00× / 1.00× |
| Nearshore | 35.7 / 34.0 | 35 / 38 | 1.00× / 1.00× |

All three wildlife kernels validated and contributed results in both runs. The decision worker completed 635 and 631 ticks with zero local replays. The post-change run recorded 449,530 hearing-mask uses, 197 school candidate uses and 1,333 spine poses. The measurable gain was allocation churn. One playback run per revision does not establish a whole-scene FPS gain.

## A practical next experiment

Suspended sediment is a good candidate for Tidemote’s approach. Keep advection, settling and spatial bins on the GPU across ticks and exchange deposited mass per terrain cell with the terrain owner. Verify suspended plus deposited mass, edits and completed simulation time against the CPU. Measure transferred bytes and frame pacing. To draw directly from the same storage buffers, the rendering consumer needs a shared WebGPU device. Bardo’s WebGL2 beach cannot bind them directly. This experiment can test residency before moving complex animal decisions or replacing the beach renderer.
