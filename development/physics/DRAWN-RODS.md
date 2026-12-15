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

This is a discrete, finite-iteration material model. Friction and restitution are simulation parameters. Rod contact is discrete and covers rods, explicit tip weights, terrain and rigid colliders. Two-way forces at kinematic root mounts, welded material frames across closed loops and high-speed swept contact remain open. Rod endpoints can be pinned to the same location, but that alone does not create a welded closed rod. Slime uses one closed shell with volume conservation and floor restitution. It can squash and rebound. Splitting, merging and viscous flow need a different topology model. Paper and foil use plastic crease angles, with no tearing or metal fatigue model.

## Loose driftwood and crumpled sheets

[Grab the weighted cord or driftwood in the beach](../../tests/studio-material-beach.html?fixture=cord). The fork has six compound capsule colliders, a mass of about 0.80 kg, and rests on the surveyed sand. One turn of the cord passes underneath the fork. The **Hitch riding turn** control joins two points of the cord with a distance constraint. Clear it to see how an open wrap can slip free. Grab a bend in the wrap to move the wood immediately, or take up the slack by pulling the 65 g weight. The [supported branch](../../tests/studio-material-beach.html?fixture=branch) is also available.

Registered rods and authored XPBD curves query nearby Rapier colliders in world space. A capsule covers the entire segment, including contacts between nodes, and a sphere represents the weight. The contact transfers equal and opposite impulses with friction at the contact point and includes the rigid body's rotational inertia. Sensors are excluded. Root mounts on authored curves still follow their parent pose. The braided test cord stiffens in tension and the hand uses a compliant, force-limited grip. Contact is discrete. A fast or unusually hard pull can produce transient stretch and slip.

The [material bench](../../tests/studio-drawn-rods.html?fixture=paper) includes separate fold and crumple actions. Twelve opposing pressure pads close at staggered times. The free spans buckle between contact points and the paper or foil retains the creases after release. Local chord constraints support sharply folded hinges. A final edge/face check backs up conflicting projections toward the previous accepted pose. Settled layers can sleep on a supporting surface and wake under a new load. Paper and foil retain different rest angles. The fabric is suspended from two corners. Hair and fur use 16 long guides and 28 short guides with tapered follower fibres. The CPU simulates the guides and the GPU draws the bundle.

Paper, foil and fabric splats now stop at the deformed triangle boundary and write surface depth. **Check sheet silhouette** compares the GPU coverage with a triangle rendering at the same pose and camera. The beach uses its live sunlight, spherical-harmonic environment, camera light, local lights, surface shadows and depth for the deformables. The folded sheet and simulated centerlines also supply geometry for the beach's shadow maps.

A pointer test in the playing beach moved a bend in the cord 15.5 cm when the wood was dragged. Dragging that bend moved the wood's center 29.1 cm. The beach camera lamp raised average luminance on 14,979 isolated fixture pixels from 15.4 to 77.3 on an 8-bit scale. Two runs at three camera angles for each fold and crumple produced 348,509 reference sheet pixels across 24 captures. The Gaussian render missed three pixels and drew nine additional boundary pixels, with at most one outside in any view.

A live depth-buffer comparison looked inland across the cord into vegetation. All 3,721 sampled overlap pixels kept the nearer rig depth. Translating the frozen geometry offshore put the actual ocean behind it and then partly in front of it. All 20,923 pixels in the above-water placement kept the rig depth. In the partially submerged placement, 11,364 pixels kept the nearer rig depth and 9,550 kept the nearer water surface. The check compared depth before painterly postprocessing.

### Contact performance at 200% LOD

The same four cameras, seed, run durations and 85% resolution sampled the playing beach at 807 × 498. The loaded scene added the 29-segment cord, its 65 g tip, the loose compound fork and the curling vine at one location. These four camera runs measure the additional simulation work. The close-up below also measures drawing and shadows. The final matched run used hardware-accelerated headless Chrome with ANGLE (AMD, ANGLE Metal Renderer: AMD Radeon Pro 560X, Unspecified Version).

| View | Beach FPS | With contact FPS | With contact p95 frame (ms) | Beach / with contact physics |
| --- | ---: | ---: | ---: | ---: |
| Wildlife | 30.0 | 29.7 | 44.6 | 1.003× / 0.995× |
| Foredune | 21.3 | 21.6 | 56.8 | 1.000× / 1.000× |
| Swale | 23.3 | 23.5 | 51.9 | 1.000× / 1.000× |
| Nearshore | 32.7 | 32.6 | 40.3 | 1.000× / 0.998× |

In the close-up at 697 × 473, the same cord and fork kept simulating throughout. Hidden geometry measured 59.9 FPS, 23.0 ms p95 and 0.999× physics. Showing geometry and shadows measured 60.1 FPS, 24.8 ms p95 and 0.998× physics. The cloth and groom fixtures have different cost profiles and were outside this four-view measurement.

The final **foreground-window close-up**, at 697 × 474, measured **40.9 FPS hidden** and **42.2 FPS visible**. The respective p95 frame times were 38.3 and 37.9 ms, with 0.999× and 1.000× physics. An earlier foreground sample before caching collider bounds and inverse mass measured 25.7 FPS visible, 116.6 ms p95 and 0.956× physics. Each row is one 7.5-second sample. Small FPS differences between hidden and visible runs fall within the observed variation.

### Hand controls in the live world

Hold the left button to aim the grey circle. Scroll to change its depth. While holding left, press right to step down through five radii (80, 45, 26, 15 and 8 cm, then back to 80). Release left to catch the contents of the sphere. The circle turns white. Move or scroll to pull, then click left to let go. The hand also works under pointer lock. When another editing tool is active, a stationary 220 ms hold invokes the hand. Its quick click or drag still operates the selected tool.

The grey aiming disk and white holding disk use the same depth buffer as the beach. Their radius is measured in metres. Once material is caught, its actual attachment points pull the disk toward them as the hand falls behind its target. The hand reaches 18 m from the eye, measured to the outside of the sphere. An 825 N force budget is shared across the grip. Placed rigid bodies receive load at the selected material point. A soft attachment distributes the load to the ends of the touched rod segment or the vertices of a sheet face. The aiming sphere collects intersecting objects, finite deposits, terrain and sea water together. At the shore, the water sample uses the wave and seabed heights before any sand is removed. The regression covers a placed object on a puddle over sand, an object at the sea surface and underwater, and an object clear of both surfaces. Loose procedural props, wildlife and water use a mass-limited moving target. Detailed rigid contact and structural fracture apply to registered physics bodies. Grip strength and slime optical coefficients are choices for interaction and appearance.

In the running Shell Island Beach cord fixture, a 0.15 m grab at the end of the driftwood limb also lifted 3.79 L of beach sand. A separate 0.45 m grab in the swash caught coastal props, 16.6 L of water and sand in one grip. Both cleared their hand state on release. Volumes in the swash depend on the wave phase.

With the eye submerged in Shell Island Beach, the hand aimed through water at a test body 3.09 m away. A 0.15 m radius picked up 14.14 L in open water and the same volume with the test body. The wheel moved the open-water grab from 2.00 to 2.38 m. At the natural pen shell transect the same sphere caught the weathered shell, neighboring turtle grass and pen shells, 11.15 L of water and 2.96 L of seabed sand. Empty offshore tiles, sea-surface crossings, finite liquid deposits and a full water parcel pool have regression coverage.

The material bench shades the bouncy slime using one covariance-projected Gaussian per front-facing shell triangle. The GPU estimates optical thickness from the deformed bounds and combines transmitted scene color, scattered light and a surface reflection. Extreme folds or concavities can depart from the ellipsoid thickness estimate. The paper and foil regression checks inspect compaction, layer intersections, floor clearance, late motion and waking on both time steps. The hand tests include catching a segment or face between nodes, a shared force limit and weak versus strong joints.

Newly excavated sand keeps its volume and shape until release, including when its weight exceeds the hand force. The cut resumes local slumping on release. Existing loose grains caught together keep their relative positions until the hand opens.

In the beach hair fixture, a single grip moved six guides 25–33 cm with their roots still anchored. **Release supports** removes the fixture’s invisible pins and twist clamps on both the bench and beach. A freed root dropped 1.24 m in 0.7 simulated seconds. A depth-buffer check found 989 pixels of visible hand disk. Moving an opaque object in front of it hid all 989.

In the playing seed-2187 beach at 200% LOD, seven simulated seconds after starting the crumple, paper spanned 23.8 × 15.4 × 23.7 cm and foil 21.3 × 24.1 × 24.1 cm (world X, Y, Z). Both had zero RMS node speed, zero intersecting face pairs in the sampled pose and 2.3 mm minimum clearance above the sand. The separate bench regression folds foil first, crumples it, lifts it again by the layers inside the hand and checks that every node stays still after the second drop. The contact mesh has 121 nodes and 200 triangles. Its folds remain visibly faceted at close range.
