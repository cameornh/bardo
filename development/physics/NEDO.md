# NeDO deformable solver experiment

December 14, 2026 · Intel MacBook Pro, Radeon Pro 560X, Chrome WebGPU (AMD GCN 4), FP32. The experiment uses the December 5 pretrained deformable checkpoint in `nedo-web-sim` 0.6.1. The two benchmark pages load the solver separately from the normal beach and studio entries. [Implementation and weights](https://github.com/scottstts/NeDO-Web-Sim)

## What the comparison covers

The adapter takes indexed sheet triangles or an ordered strand centerline, physical width and mass per length. Rest positions, an optional current pose and velocities, pins and material properties belong to the object. A strand becomes a two-rail ribbon with a transported frame. Its midpoint drives the guide. A ribbon has directional bending and cannot represent independent axial twist or a round contact section. The CPU reference test inserts a Bardo hair guide into a running world with a Bardo fabric patch, then removes the patch and checks the surviving guide.

The two 25-node sheets start one above the other. The larger sheet has four pinned corners, and the tilted loose sheet falls onto it above a sphere. The string has 13 nodes. The hair fixture has four 13-node guides. Each strand has two pinned nodes. All runs use the same gravity, reversing lateral acceleration, sphere, floor, initial centerlines or sheet geometry and attachment points. The strand widths are 12 mm and 1.5 mm respectively.

XPBD uses Bardo’s CPU constraints with vertex contact. NeDO has layer contact, triangle-aware sphere contact and its own friction and material model. The elastic parameters are not calibrated to give identical stiffness. This experiment compares the two complete configurations. It cannot attribute the contact improvement to neural inference alone.

## Matched solver measurements

The [interactive comparison](../../tests/nedo-deformables.html) samples 36 successive poses at 60 Hz (0.6 simulated seconds). Timings cover the last 33 intervals after three startup intervals. Each timed interval includes compute submission and a fence for GPU completion. Pose readback, the diagram, contact diagnostics and compilation fall outside the timed interval. Browser timings below 0.1 ms are below the timer’s resolution here. For strand comparisons the diagnostics measure centerlines. Crossing pairs count intersecting, non-adjacent triangles in the combined fabric mesh at each sample.

| Fixture | Steps × iterations | Solver | Median / p95 ms | Peak stretch | Inside solid (mm) | Peak crossing pairs |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Layered fabric | 5 × 5 | XPBD CPU | 0.9 / 1.6 | 2.5% | 14.27 | 15 |
| Layered fabric | 5 × 5 | NeDO GPU | 145.3 / 155.0 | 10.6% | 0.00 | 0 |
| String | 5 × 5 | XPBD CPU | 0.1 / 1.2 | 0.3% | 0.00 | — |
| String | 5 × 5 | NeDO GPU | 139.0 / 144.3 | 3.4% | 0.00 | — |
| Hair guides | 5 × 5 | XPBD CPU | 0.6 / 1.2 | 0.4% | 0.00 | — |
| Hair guides | 5 × 5 | NeDO GPU | 145.2 / 152.1 | 228.1% | 0.00 | — |
| Layered fabric | 1 × 2 | XPBD CPU | 0.1 / 2.0 | 78.6% | 40.23 | 20 |
| Layered fabric | 1 × 2 | NeDO GPU | 22.1 / 45.9 | 39.9% | 0.84 | 0 |
| String | 1 × 2 | XPBD CPU | 0.1 / 1.0 | 40.9% | 0.72 | — |
| String | 1 × 2 | NeDO GPU | 36.3 / 40.9 | 97.4% | 0.00 | — |
| Hair guides | 1 × 2 | XPBD CPU | 0.1 / 0.4 | 44.7% | 0.87 | — |
| Hair guides | 1 × 2 | NeDO GPU | 35.1 / 38.4 | 137.7% | 0.00 | — |

The CPU NeDO reference and GPU first pose differed by less than 0.001 mm on the sheets at both budgets. By 0.2 simulated seconds, during contact, their largest coordinate discrepancies reached 15.12 mm at 5 × 5 and 9.16 mm at 1 × 2. The string passed the 0.1 mm first-pose tolerance at both budgets. Four hair guides missed it at 5 × 5 (1.64 mm). Every pin stayed within 0.000001 mm of its starting position during these trials.

## Cost alongside Shell Island Beach

The [beach load test](../../tests/nedo-beach-load.html) starts a fresh production beach for each solver at seed 2187, 200% LOD and 85% internal resolution (807 × 498). The fixture runs offscreen under a reversing load. It shares compute resources with the live beach and adds no fabric drawing. Both solvers use one substep and two iterations per 1/60 s. Each view gets three seconds to settle and at least 7.5 seconds of sampling. Timings include the entire window, including periods without a draw. The driver requests work from elapsed beach physics time, caps each batch at six ticks and permits one outstanding batch. The fabric rate counts completed ticks, so a responsive camera cannot hide an accumulating physics delay.

| Transect | XPBD / NeDO FPS | XPBD / NeDO p95 frame interval (ms) | Beach speed with XPBD / NeDO | Completed fabric speed, XPBD / NeDO |
| --- | ---: | ---: | ---: | ---: |
| Wildlife | 23.1 / 15.7 | 57.3 / 134.0 | 0.99× / 1.00× | 0.99× / 0.31× |
| Foredune | 18.5 / 14.6 | 63.2 / 143.9 | 1.00× / 1.00× | 1.00× / 0.28× |
| Swale | 26.5 / 21.6 | 45.3 / 85.2 | 1.00× / 1.00× | 1.00× / 0.41× |
| Nearshore | 33.7 / 21.6 | 52.7 / 111.9 | 1.00× / 1.00× | 1.00× / 0.43× |

One four-view pass per solver. The WebGPU solver fell behind beach time in all four views even at the reduced solve budget. The default beach does not load this experiment. No RTX timings were collected.

## Interpretation

Layered fabrics warrant further contact experiments. A useful control would add triangle and layer contact to XPBD and compare it with NeDO on the identical fixture. Keep the current strand solver available for cords and grooms. A candidate replacement needs tests for twist, curl retention and guide contacts as well as stretch. Repeat the same workloads on the RTX 5070 Ti before selecting a hardware policy.
