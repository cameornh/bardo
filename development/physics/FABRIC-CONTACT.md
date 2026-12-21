# XPBD fabric layer contact

December 14, 2026. Follow-up to the [original NeDO comparison](NEDO.md).

## Using it

In **07 · Fabrics**, enable **XPBD fabric layer contact (CPU)** to use the current, possibly torn, swatches. The [solver comparison](../../tests/nedo-deformables.html) shows all three solvers at the same pose. The [beach load test](../../tests/nedo-beach-load.html) exercises the full Shell Island Beach physics and render paths at 200% LOD.

For authored or newly formed fabric, pass an indexed simulation mesh to `physics.addFabric({positions, triangles, pins, material, initialPositions, initialVelocities})`. Positions are in world-space metres. Triangle indices and pins identify nodes. Material density is in kg/m². Optional stretch and bend compliances control edge springs and opposite-vertex bending. The returned body exposes the live positions. Remove it with `physics.removeFabric(body)`. To register an existing XPBD body, pass the body, triangle indices, and optional callbacks for active faces, forces and external contacts. Replace a registration after remeshing. A body can change its pins and mass while registered.

Each fixed interval predicts all sheets together, then projects elastic and contact constraints before reconstructing velocities. Vertex–triangle and edge–edge contacts use the swept world-space mesh, including non-adjacent features on the same body. Corrections follow inverse masses and contact barycentric weights. Contact with a supporting sphere includes triangle interiors. Larger meshes use a spatial hash with a separate path for unusually large swept bounds. The beach advances registered sheets on its own clock at 60 Hz with two solver iterations. The measured contact distance was 2 mm.

## Validation

The comparison uses the same 36 poses, fixtures, material settings, contact distances, loading and metrics as the original experiment. Timings are for a completed 1/60-second simulation interval. CPU XPBD and GPU NeDO use different constitutive and friction models. The stretch column describes those configurations. Diagnostics count triangle crossings at sampled poses. A fast feature passing through another between samples is covered separately by the numerical tests.

### Matched fixtures on the Radeon Pro 560X

Chrome used hardware acceleration in a continuously visible headless viewport. WebGPU reported AMD GCN 4. Each cell gives the **median / p95 in milliseconds**. Timing starts after three startup poses. Browser timings under 0.1 ms fall below the timer resolution.

| Fixture | Substeps × iterations | Vertex XPBD, CPU | Layer XPBD, CPU | NeDO, GPU |
| --- | --- | ---: | ---: | ---: |
| Layered fabric | 5 × 5 | 0.9 / 1.3 | 3.6 / 6.2 | 150.8 / 161.1 |
| String | 5 × 5 | 0.1 / 0.6 | 0.2 / 0.3 | 127.2 / 133.9 |
| Hair guides | 5 × 5 | 0.4 / 0.9 | 0.3 / 0.5 | 135.5 / 139.9 |
| Layered fabric | 1 × 2 | 0.1 / 0.5 | 0.4 / 2.0 | 20.1 / 40.7 |
| String | 1 × 2 | <0.1 / 0.1 | <0.1 / 0.1 | 35.0 / 37.9 |
| Hair guides | 1 × 2 | 0.1 / 0.2 | 0.1 / 0.1 | 35.4 / 38.8 |

| Sheet budget | Solver | Peak crossing pairs | Peak solid penetration (mm) | Peak edge stretch |
| --- | --- | ---: | ---: | ---: |
| 5 × 5 | Vertex XPBD | 15 | 14.27 | 2.5% |
| 5 × 5 | Layer XPBD | 0 | 0.00 | 1.3% |
| 5 × 5 | NeDO | 0 | 0.00 | 10.6% |
| 1 × 2 | Vertex XPBD | 20 | 40.23 | 78.6% |
| 1 × 2 | Layer XPBD | 0 | 0.64 | 12.7% |
| 1 × 2 | NeDO | 0 | 0.76 | 39.5% |

[Side elevations at 0.6 seconds using the beach solver budget](fabric-layer-comparison.png)

All sheet pins stayed fixed. The loose sheet falls through the support in vertex-only XPBD. Both layer solvers keep it on the lower sheet. At 5 × 5, the XPBD pair hangs higher and flatter than NeDO. The elastic parameters differ between the two material models.

Extending XPBD to 360 sampled poses (six simulated seconds) produced zero crossings at both budgets. Reduced-budget penetration peaked at 0.64 mm and stretch at 16.0%. Full-budget penetration remained zero and stretch peaked at 1.3%. Additional numerical checks cover both sides of a moving contact, reversed winding, edge-only crossings, pins, mass-weighted corrections, non-contacting tangential motion, torn faces, removal and the live physics clock.

The XPBD string and hair kept their original stretch, penetration and final centerline poses. NeDO sheet CPU/GPU first poses agreed within 0.0004 mm, with maximum coordinate differences of 14.92 mm (5 × 5) and 9.30 mm (1 × 2) at 0.2 seconds. The 5 × 5 NeDO hair trial had a 1.37 mm first-pose difference at a tolerance of 0.1 mm.

| Strand fixture | Budget | XPBD peak stretch | NeDO peak stretch | XPBD / NeDO solid penetration (mm) |
| --- | --- | ---: | ---: | ---: |
| String | 5 × 5 | 0.3% | 3.4% | 0.00 / 0.00 |
| Hair guides | 5 × 5 | 0.4% | 202.7% | 0.00 / 0.00 |
| String | 1 × 2 | 40.9% | 97.4% | 0.72 / 0.00 |
| Hair guides | 1 × 2 | 44.7% | 189.0% | 0.87 / 0.00 |

### Shell Island Beach with physics playing

Seed 2187, LOD 200%, internal resolution 85% (807 × 498). WebGL reported ANGLE Metal on the AMD Radeon Pro 560X. Each solver got a fresh scene and the same two offscreen 25-node sheets, sphere, pins and lateral forcing. Each view had three seconds to settle and at least 7.5 seconds of sampling. The baseline recorded the exact camera positions and targets for the other two backends, including the views originally selected by a moving animal. One four-view pass per solver at those matched poses. Initial shader and scene warm-up can influence the first transect. The benchmark rejects samples interrupted by a hidden page.

The new solver registers both objects with the live beach physics clock. The two reference backends use the original benchmark scheduler, which serves accumulated beach time after each draw, up to six ticks per batch. NeDO also waits for GPU completion before submitting the next batch. Fabric speed is measured from completed work for all three.

| View | Solver | FPS | p95 frame interval (ms) | Beach speed | Completed fabric speed |
| --- | --- | ---: | ---: | ---: | ---: |
| Wildlife | Vertex XPBD | 23.7 | 54.3 | 1.00× | 1.00× |
| Wildlife | Layer XPBD | 23.9 | 52.2 | 1.00× | 1.00× |
| Wildlife | NeDO | 14.7 | 191.5 | 0.89× | 0.31× |
| Foredune | Vertex XPBD | 18.7 | 63.3 | 1.00× | 0.99× |
| Foredune | Layer XPBD | 18.7 | 62.9 | 1.00× | 1.00× |
| Foredune | NeDO | 10.8 | 237.6 | 0.98× | 0.21× |
| Swale | Vertex XPBD | 26.7 | 44.1 | 1.00× | 1.00× |
| Swale | Layer XPBD | 26.7 | 45.3 | 1.00× | 1.00× |
| Swale | NeDO | 12.4 | 245.0 | 0.84× | 0.25× |
| Nearshore | Vertex XPBD | 35.1 | 36.9 | 1.00× | 1.00× |
| Nearshore | Layer XPBD | 34.7 | 36.8 | 1.00× | 1.00× |
| Nearshore | NeDO | 10.9 | 246.5 | 0.80× | 0.29× |

The beach figures cover the physics cost of the offscreen sheets alongside normal rendering. Fabric drawing, larger stacks, calibrated sliding friction and RTX performance are separate measurements. The swept tests bracket a change of side between the beginning and end of a substep. Multiple crossings within one substep and initially tangled meshes can need a more complete collision solver.

### Cost of finding contacts

The solver retains pairs that might touch before any vertex exceeds its movement allowance. A separating-axis test discards provably distant pairs. Changing topology, opening or closing a tear, or exhausting the movement allowance refreshes the list. This changes the amount of collision work independently of the camera.

The following measures CPU milliseconds spent inside the fabric step per second of wall time. Both passes used the same camera positions and targets above. Changes in total scene FPS can also reflect wildlife scheduling and other machine load.

| View | CPU ms/s before caching | CPU ms/s after caching | p95 fabric tick after caching (ms) |
| --- | ---: | ---: | ---: |
| Wildlife | 35.1 | 7.1 | 0.2 |
| Foredune | 41.4 | 6.3 | 0.2 |
| Swale | 41.4 | 6.1 | 0.2 |
| Nearshore | 36.5 | 6.6 | 0.2 |

The four existing fabric swatches have 1,140 nodes and 2,016 triangles in total. In a separate CPU-only Node check, all four ran with their authored wind and pins for 90 ticks at three substeps and three iterations. The last 75 ticks took a median 9.75 ms and p95 15.78 ms with cached contact. The initial uncached layer solver took 33.04 / 37.67 ms. The vertex-only control alongside the cached test took 4.51 / 5.64 ms. This measures physics in isolation on four draping swatches. Highly folded piles have a different number of nearby contact pairs.

## Two crossings in one step

**December 21, 2026.** An isolated CPU check in Node 22.22.2 compared the [existing layer solver](../../src/fabric-contact.js#L43-L65) at [7a651fe](https://github.com/cameornh/bardo/commit/7a651fe) with one application of the [Planar-DAT separating plane rule](SOURCES.md#2026-12-21). This is a check of one idea from the paper. The beach still uses its existing physics.

Reproduce with two triangles in millimetres, equal movable vertex masses and a 2 mm contact distance. Over one linear step from t = 0 to 1, set s = 0.4(1 − 2t) and x = 45(2t − 1). The first triangle has vertices (−100, −100s, −100), (100, 100s, −100) and (0, 0, 150). The second has vertices (x, −4.5, 0), (x + 3, −4.5, 0) and (x, −4.5, 3). The signed vertical gap of its first vertex is 18(2t − 1)² − 4.5 mm. The point crosses inside the moving face at 25% and 75% of the step and finishes on its original side.

- Five contact passes caught a single crossing when the proposed step ended at t = 0.5. With the full step both crossings escaped detection. At the midpoint the vertex was 4.5 mm through the other patch.
- For the three vertex–face pairs, divide the initial gap in proportion to the two sides’ maximum approaching normal motions. Limit each vertex to the most restrictive fraction of its proposed displacement using equations 9–11 and 16 with a relaxation factor of 0.8. The projected separation along the starting normal stayed at least 2.28 mm over the full linear path. The first vertex advanced only 8.38 mm of the proposed 90 mm. A separate 30 mm slide parallel to the initial face passed in full with both methods.

A single limit can stall a busy contact. A useful trial would refresh nearby pairs during the solve, retain the current friction and equal-and-opposite reactions, and compare crossings, slip and momentum at equal cost. Include fast folds, cord withdrawal, a taut wrap around rotating wood and a nearly frictionless slide. Measure the CPU baseline and any WebGPU variant in the same 200% beach run. This check did not cover edge pairs, rotating solids, existing intersections or real-time performance.
