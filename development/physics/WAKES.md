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

The [flow](CURRENTS.md) transports the coefficients in x, y and z. Four samples on either side of a face at two heights combine the wave field, column discharge and circulation from the surrounding faces. A change in vertical speed across the window mixes the first and third harmonics. Only the skew part of the transfer is retained so it can rotate the mass-normalized pair without adding energy. Uniform translation preserves the shape up to viscous decay.

At most one box is crossed per substep. Incoming windows are clipped to the new wet interval after translation. When incoming weights sum to more than one, scaling by the reciprocal square root of that sum bounds the resulting energy. Viscosity starts at 0.0012 m²/s and increases with local strain. Faster harmonics dissipate sooner. A speed over eight boxes per tick in the sum of the three absolute components (12 m/s at 24 Hz), travel out of the active water, and amplitudes below 0.1 mm/s retire a mode.

The three-mode approximation captures limited stretching and shear. It omits overturning surfaces, fine eddies below the sampling scale and distant wake history. Fractional-cell transport blurs adjacent opposite flows. Forces act at representative contact points.

## Checks

[Automated checks](../../tests/studio-wakes.test.js) use metres, seconds and kilograms. The values below are simulation results in still water.

| Test | Observation |
| --- | --- |
| Equal opposite 0.010 N·s strokes, 18.8 cm apart vertically | +9.65 and −9.65 mm/s at the contacts. Depth mean zero. Coincident strokes leave no wake. |
| Downward 0.015 N·s stroke at 9.7 cm depth | 17.23 mm/s down, balanced by 4.31 mm/s up in each of four neighbouring boxes. The bed receives −0.015 N·s. |
| Horizontal drift, ascent and descent by one or two boxes per update | Translation matches viscous decay alone. A dry step or a free surface stops the wake. |
| Strain and self-advection | Reversing vertical strain reverses the third harmonic. The fast four-sample update agrees with direct velocity sampling across a worker snapshot. |
| Tide nautilus diving in either horizontal direction | The upward return persists into the next update. Reversing propulsion reverses the horizontal velocity difference. |
| Worker and boundary controls | Signed world coordinates survive publication. A raised bed retires circulation. Pure pressure and a 6 mm film excite no internal modes. Foam follows the surface even when the mean is zero. |
| [Interrupted updates](../performance/HISTORY.md#worker-replies-between-physics-slices) | After two strokes, the third sample and final wake energy match across partial publication, immediate publication and local replay. Reversing or removing the pushes preserves agreement. Live water receives each impulse once. |

Run `node tools/asset-studio/bench-wakes.mjs` for a deliberately dense case. It samples six moving contacts each on 32 swimmers, with three impulse exchanges per contact. After 60 warmup steps, 140 timed steps include contact, water update and snapshot creation. On the local Intel i9-8950HK with Node 22.22.2 the two runs measured 9.83 and 8.42 ms median with circulation, compared with 0.77 and 0.61 ms for the mean alone. The earlier horizontal-only transport took about 2.9 ms. The final snapshots were 135,120 and 36,000 bytes respectively. This deliberate stress test prescribes a uniform transporting velocity. It excludes rendering, inter-thread transfer and AI.

In a separate four-sector run with the live wave and wake field, seed 2187 and 918 residents, medians over 60 updates after 30 warmups were 201 depth samples taking 0.81 ms, then 1.44 ms for the entire pool update and snapshot. These measurements do not predict frame rates.

## Design references

The [SWASH manual](https://swash.sourceforge.io/online_doc/swashuse/swashuse.html) describes resolving vertical structure with multiple layers. For a sparse set of contacts, the more useful precedent was the compact, divergence-free flow representation in [Mercier and colleagues, Local Bases for Model-reduced Smoke Simulations](https://www.oliviermercier.com/res/publications/basisFluid/mercier2020_BasisFluid.pdf#page=4). The face functions, wet clipping and interaction with the depth mean here are specific to Bardo.
