# Drawn rods and deformable materials

Open the [material bench](../../tests/studio-drawn-rods.html) to orbit, twist a vine, load a spring, slide a cord, bounce a ball or crease a sheet. The [beach transect](../../tests/studio-material-beach.html) mounts the selected fixture above the surveyed sand in the live Shell Island scene and starts physics at 200% LOD. **Apply load** repeats the action. **Measure drawing cost** compares the same camera and running simulation with the fixture hidden and visible.

In Asset Studio, select **Asset → Draw curve → Curve physics → XPBD rod with twist and contact**. Draw the rest shape on a sculpt. A stroke can have a clamped root, a swiveling root, both endpoints pinned, or a free body. The tip load is in kilograms. Stroke radius, per-point width, taper, painted flexibility and material density and elasticity feed the solver. An edited or exported stroke retains its solver and mounting choice. The cantilever remains available for fracture.

## What runs

The CPU advances translations and material-frame rotations at 240 Hz. Centerline stretch/shear and relative bend use XPBD multipliers. Twist uses a tridiagonal solve across the curve. Rods exchange mass-weighted corrections at capsule contacts, including tangential friction. Authored curves use non-neighbor self-contact. A loaded tip has a finite contact radius. The render frame uses the simulated material side for ribbon orientation. Every rod uses the simulation clock through camera motion or changes of visual detail. WebGPU computes the parallel strain audit over a recorded pose history and compares every result to the CPU. The browser reports the CPU reference when WebGPU is unavailable.

For programmatic objects, pass world-space point triples, radius and line density to `StudioPhysics.addRod`. Optional pins, clamped frames, tip mass, contact radius, friction and rest compliance work on any such polyline. `removeRod` unregisters it. A coil uses the same rods as a vine. For sheets, `addFabric` accepts an indexed mesh and an optional yield angle and plastic relaxation rate. A closed oriented shell can request volume compliance and restitution. Those material options use the ordinary fabric registration and removal path. [Generic rod solver](../../src/xpbd-rod.js) · [Sheet and volume constraints](../../src/xpbd-materials.js)

## Numerical checks

| Test | Result |
| --- | --- |
| Twist a straight eight-segment rod through 90°, with both ends held | The seven joints each carried 12.86° and the centerline kept its length. |
| Turn the free end of a curling vine through 90° and release it in zero gravity | At ten seconds its tip was 0.031 mm from the authored rest position. Peak segment stretch was 1.95%. |
| Lay a cord with a 65 g tip load over a movable branch for two seconds | At friction 0.5, 1.65 cm of cord passed over the branch and peak stretch was 5.01%. The branch tip moved down an additional 11.4 mm compared with the unloaded branch. |
| Repeat with zero friction | 45.9 cm of cord passed over the branch before losing contact. The weight reached the ground. |
| Pull and release the coil | The tip rebounded 16.9 cm from its low point. |
| Fold both sheets through the same 123° bend, then release | The retained crease rest angles were 69° in paper and 111° in foil. The yield settings are illustrative. |
| Drop the slime ball onto the floor | Its center rebounded about 14 cm. The largest substep volume error remained below 2.5%. |
| Compare 7,680 signed segment strains from 120 poses per fixture | WebGPU and the CPU reference differed by at most 2.11 × 10⁻⁷ in absolute strain. |

The [regression suite](../../tests/xpbd-rods.test.js) also checks schedule independence at 30 and 120 updates per second, attachment to a moved sculpt, rendering with material directors, mesh validation and removing bodies from the live clock. A browser test drew a 21-point curve on a sculpt through the regular editor controls, assigned a swiveling root and a 12 g tip load, then verified that playing physics advanced the drawn rod.

## Shell Island performance

The [matched-view benchmark](../../tests/studio-rod-beach.html) opens fresh seed 2187 scenes at 200% LOD and 85% resolution (807 × 498). Both runs used the same camera transforms as the fabric comparison. Each view settled for three seconds before a 7.5-second measurement. The loaded run adds an 18-segment curling vine, a 17-segment cord and a five-segment branch to the playing beach physics. The three objects stay at one world position across all four views. This run measures their CPU simulation cost independently of drawing. Chrome reported ANGLE Metal on the AMD Radeon Pro 560X.

| View | Baseline FPS | With rods FPS | With rods p95 frame (ms) | Beach / rod speed |
| --- | ---: | ---: | ---: | ---: |
| Wildlife | 29.6 | 29.4 | 56.4 | 0.996× / 0.996× |
| Foredune | 21.3 | 21.5 | 57.2 | 1.000× / 1.000× |
| Swale | 23.3 | 23.3 | 51.4 | 1.000× / 1.000× |
| Nearshore | 32.1 | 32.1 | 43.6 | 1.000× / 1.000× |

In a separate close-up on the same beach, the loaded cord and branch kept simulating through both drawing settings. At 671 × 508 the hidden fixture measured 40.2 FPS, a 39.8 ms p95 frame and 0.997× physics. The visible fixture measured 41.3 FPS, a 44.0 ms p95 frame and 0.936× physics. The visible run occasionally took longer frames and advanced less simulation time despite its higher average FPS.

There was one matched run per configuration on this machine. Small FPS gains and losses should be interpreted in light of frame variability. The number of simultaneous contacts and rod lengths are important when extrapolating to dense grooms.

## Scope

This is a discrete, finite-iteration material model. Friction and restitution are simulation parameters. Rod contact is discrete and currently covers other rods, explicit tip weights and terrain. Arbitrary Rapier meshes, two-way forces at kinematic root mounts, closed-loop welds and high-speed swept contacts are open work. Rod endpoints can be pinned to the same location, but that alone does not create a welded closed rod. Slime uses one closed shell with volume conservation and floor restitution. It can squash and rebound. Splitting, merging and viscous flow need a different topology model. Paper and foil use plastic crease angles, with no tearing or metal fatigue model.
