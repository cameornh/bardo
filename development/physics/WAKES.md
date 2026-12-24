# Local wakes in Shell Island Beach

A diving tide nautilus expels water upwards. A second swimmer above it can feel the jet even when the average vertical velocity of the water is zero. The previous water column could transmit a pressure pulse to the bed but had no way to retain that local motion.

[Open the vertical sections](../../tools/asset-studio/wake-section.html) through the development server. Both tanks run the live CPU contact and water code. Use **Depth average only** to rerun the same input through the original column path. Move the strokes together to test cancellation, or scrub forward to watch diffusion and mixing.

## What the water carries

- The [shoreline solver](../../src/asset-studio/island-shore/pools.js) still owns the free surface, volume, mean horizontal momentum, discharge and bed pressure. Weight supported by buoyancy acts through pressure. A resting load on its own creates no circulation.
- Each submerged [contact](../../src/asset-studio/animal-water.js) samples a velocity at its height and returns its opposite dynamic impulse. A load changes the mean and excites [local circulation](../../src/asset-studio/island-shore/wake.js). Nearby contacts can feel it in the same tick. Unpublished increments travel with the worker’s pending loads until acknowledged. A snapshot sends each active face window once, with its wet bounds and three coefficients.
- The surface foam and whitewater tracers sample the upper current. The velocity field is a physical input to them and to animals using water exchange. There is no extra foam source or drawn wake. The offshore spectrum remains prescribed.

## Resolution and balance

Each 12.5 cm column splits into four 6.25 cm boxes horizontally. A vertical face has overlapping 12.5 cm windows spaced 6.25 cm apart, clipped to the common wet interval on its two sides. Less than 1.25 cm of overlap leaves only the column response. Contact locations and water bounds are sampled on wildlife ticks. The layer is sparse, independent of camera and visual detail. It runs on the CPU alongside the sequential contact solve.

For a face normal to x, take distance x from the face, elevation y from the bottom of its window, wet height H and box width S. For each of the three harmonics the stream function is

```
ψ = A max(0, 1 − |x|/S) H/(nπ) sin(nπ y/H)     n = 1, 2, 3
u = ∂ψ/∂y     v = −∂ψ/∂x
```

Apply the same construction in z. Horizontal velocity integrates to zero in each box. Vertical flow on one side returns on the other. Normal velocity is continuous, with zero through the outer faces. This adds neither water nor a second copy of the net impulse. Tangential velocity can jump between boxes. The net vertical impulse still reacts at the bed through the original pressure model.

Sampling and spreading use the same coefficients. For 1,000 kg/m³ water, the modal mass is the integral of density times squared unit velocity over the two boxes, multiplied by eight to bound overlap from four faces and two simultaneous windows. The three harmonics within a window are orthogonal. Half the sum of squared mass-normalized coefficients bounds kinetic energy in the added motion. The contact solve uses an upper bound on inverse mass to limit the energy a passive stroke can transfer. Active strokes and the prescribed wave boundary can supply energy.

The current transports the coefficients horizontally at the shoreline update rate. Donor interpolation and clipping to new wet intervals dissipate motion. A converging transfer is scaled if the incoming weights exceed one, bounding the energy after mixing. An effective viscosity of 0.0012 m²/s damps short modes fastest. This is an estimated mixing rate. The solver substeps at one box per crossing and discards unresolved currents faster than eight boxes per tick, motion leaving the active water, and contributions below 0.1 mm/s. At 24 Hz the speed cutoff is 12 m/s in summed horizontal components.

These are short local wakes. The approximation leaves out vertical advection of the coefficients, nonlinear vortex stretching, fine turbulence, overturning surfaces and distant wake history. Fractional-cell transport blurs adjacent opposite flows. Forces act at representative contact points. The model cannot recover jets narrower than the sampling scale.

## Checks

[Automated checks](../../tests/studio-wakes.test.js) use metres, seconds and kilograms. The values below are simulation results in still water.

| Test | Observation |
| --- | --- |
| Equal opposite 0.010 N·s strokes, 18.8 cm apart vertically | +9.65 and −9.65 mm/s at the contacts. Depth mean zero. Coincident strokes leave no wake. |
| Downward 0.015 N·s stroke at 9.7 cm depth | 17.23 mm/s down, balanced by 4.31 mm/s up in each of four neighbouring boxes. The bed receives −0.015 N·s. |
| Horizontal drift by one or two boxes per update | Translation matches viscous decay alone. A dry step stops the fast case. |
| Tide nautilus diving in either horizontal direction | The upward return persists into the next update. Reversing propulsion reverses the horizontal velocity difference. |
| Worker and boundary controls | Signed world coordinates survive publication. A raised bed retires circulation. Pure pressure and a 6 mm film excite no internal modes. Foam follows the surface even when the mean is zero. |

Run `node tools/asset-studio/bench-wakes.mjs` for a deliberately dense case. It samples six moving contacts each on 32 swimmers, with three impulse exchanges per contact. After 60 warmup steps, 140 timed steps include contact, water update and snapshot creation. Two local runs measured 2.87 and 2.91 ms median with circulation and about 0.19 ms for the mean alone. The last snapshot grew from 13,728 to 117,024 bytes. This excludes rendering, transport between threads and AI. In a separate four-sector run with seed 2187 and 918 residents, the median across 60 updates was 201 depth samples taking 0.50 ms and 0.74 ms for the entire pool update and snapshot. Rendering performance requires a separate measurement.

## Design references

The [SWASH manual](https://swash.sourceforge.io/online_doc/swashuse/swashuse.html) describes resolving vertical structure with multiple layers. For a sparse set of contacts, the more useful precedent was the compact, divergence-free flow representation in [Mercier and colleagues, Local Bases for Model-reduced Smoke Simulations](https://www.oliviermercier.com/res/publications/basisFluid/mercier2020_BasisFluid.pdf#page=4). The face functions, wet clipping and interaction with the depth mean here are specific to Bardo.
