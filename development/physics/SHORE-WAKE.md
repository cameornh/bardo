# Steady shoreline wake

## Alternating wakes

[Replay a wake and change the controls](../../tests/studio-wake-street.html) · [Run inside Shell Island Beach](../../tests/studio-surf-wake.html) · [Solver](../../src/asset-studio/island-shore/face-momentum.js) · [Numerical checks](../../tests/studio-wake-street.test.js)

The live beach now transports each horizontal momentum component on the volume surrounding its own cell face. Neighbours exchange the same signed quantity using the adjacent water discharges, a slope-limited velocity and shear stress. There is no transverse exchange past a dry corner. Wall shear, bed drag, open water mixing, hydrostatic pressure and impacts change the remaining momentum. A gradient of discharge divergence damps short gravity waves while leaving divergence-free circulation alone. No radius, frequency or alternating force enters the solver. Topology is packed when water columns arrive and repaired on retirement. The previous test scenes keep their original transport.

**Steady forcing.** Use the same dimensions and one initial disturbance as the [older comparison](#previous-comparison-at-30-hz). Sample the last half of the run. Count full periods between rising crossings of transverse speed 1.125 m downstream. Require signed rotation in both directions farther down the channel. Correlate the curl at 0.875 and 1.50 m over offsets of 0–4 s, with an equal window for each offset. Ignore crossing and timing statistics below 1 mm/s late transverse RMS or 0.01 /s in either sign of downstream curl. A high correlation can otherwise describe two decaying signals. The replay compares all 97 offsets on WebGPU when available against a CPU reference. Maximum absolute difference was 1.2 × 10⁻⁷. The water step itself runs on CPU.

| 24 Hz run unless specified | Approach speed, m/s | Transverse RMS in first / last half of sample, m/s | Mean period, s | Delay, s | Peak correlation |
| --- | ---: | ---: | ---: | ---: | ---: |
| 96 s, beach grid | 0.273 | 0.143 / 0.195 | 11.51 | 2.79 | 0.835 |
| 240 s, beach grid | 0.270 | 0.203 / 0.204 | 11.77 | 2.67 | 0.931 |
| 96 s, 30 Hz | 0.320 | 0.220 / 0.246 | 9.95 | 2.33 | 0.930 |
| 96 s, twice the samples per length | 0.270 | 0.297 / 0.312 | 10.24 | 3.27 | 0.869 |
| 96 s, three times the samples per length | 0.270 | 0.301 / 0.336 | 10.31 | 3.18 | 0.833 |

In the 240 s run the last two minutes contained nine complete cycles. Mirroring the drive or rotating the flume by 90° produced the same 96 s histories within 10⁻⁷ after transforming the signs. Reducing the seed by 100 delayed onset. Removing the rock, equalising the heads or increasing viscosity to 0.012 m²/s put late transverse speed below 0.01 mm/s. Both earlier solvers stayed below 1 mm/s at 24 Hz.

**Resolution limits.** The refinement test scales lengths and depths by *r*, velocities and elapsed time by √*r*, viscosity and discharge per unit width by *r*³ᐟ². It uses *r* steps per original step and reports the equivalent original units. The coarse grid resolves the nominal diameter with six cells. It understates amplitude and lengthens the period. The explicit pressure coefficient is capped at 0.215 for stability, so deep water propagates too slowly and approach speed changes with timestep. Even the finer amplitudes differ. These periods describe this confined channel and forcing, without predicting the frequency for an arbitrary coast.

**Transport checks.** Repeating the 60 s paired foam test at 30 Hz with the live solver gave 2.30 s in the lee and 1.26 s in the exposed lane in both directions. Removing the rock gave 1.73 s in both lanes. The side basin returned water at −0.087 m/s, with +0.152 m/s at its mouth. The tracer turned at x = −0.36 m and the basin retained 44.1% of its kinetic energy after a minute without forcing. The less diffusive solver exchanges foam faster and lets basin circulation persist longer. The water budget includes the end reservoirs. Residuals stayed below 10⁻¹² m³.

Run `node tools/asset-studio/bench-wake-street.mjs` to reproduce the controls and longer run. Add `--refine` for the two enlarged flumes.

## Live surf

[Run on the high coquina shelf](../../tests/studio-surf-wake.html) with the live solver, or choose the [original beach](../../tests/studio-surf-wake.html?solver=original) and the [earlier centered solver](../../tests/studio-surf-wake.html?solver=centered). Use the same window size for each. The test runs the whole Shell Island Beach scene in Chrome with seed 2187, the high coquina transect at (40.08, −106.69) m, 200% LOD, 85% resolution, a 6.8 m/s wind at 220°, solar hour 13 and the normal sea. Activating local water at the shelf starts about 5,850 water columns including dry boundaries. No steady head or imposed disturbance is used here. After two simulated seconds, measure ten more at 24 water steps per second. Every sixth step, check column values, volume balance and the RMS horizontal curl in water deeper than 18 mm. Read the full record at `window.result`.

| Solver | Water CPU mean / 95th percentile, ms per step | RMS curl, /s | Peak speed, m/s | FPS | Physics speed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original beach | 14.77 / 21.3 | 1.42 | 1.43 | 13.3 | 0.30× |
| Earlier centered | 32.24 / 40.7 | 1.42 | 1.43 | 10.9 | 0.33× |
| Shared momentum | 14.81 / 20.6 | 1.56 | 1.40 | 13.7 | 0.34× |

Local Intel i9-8950HK Mac, 1000 × 501 CSS pixel viewport in a 1060 × 715 test window. Peak sampled water imbalance was below 10⁻¹² m³. Timings vary. A separate pass before reducing the algae transform overhead measured 12.71, 25.79 and 14.84 ms respectively. The shared solver cost 42–54% less than the previous centered variant in the paired trials. Its cost relative to the original ranged from about even to 17% more. The live beach uses it for its sustained wakes and reversal symmetry. The whole scene remains well below real time on this machine.

**Limits of the live test.** Overtopping, changing bed heights and incident waves all produce rotation. This short surf run checks cost, finite depths and volume accounting. To identify local shedding under waves, measure longer signed histories relative to the incoming wave phase and a matched unobstructed location. The solved horizontal circulation is depth averaged. The three-dimensional [local wake field](WAKES.md) remains separate.

## Flow after shoreline changes

December 28, 2026 · [Changing supports](../../tests/studio-pool-exchange.test.js) · [Channel and shelf tests](../../tests/studio-shelf-currents.test.js) · [CPU cost in the live scene](../performance/HISTORY.md#pool-exchange)

Changing one supported sand mound used to zero both components of discharge in every finite column. The footprint controls how much of the wave the grid resolves and which edge faces away from the sea. Rebuilding it supplies no impulse. The solver now carries the previous discharge into the wet cross section check. A dry or disconnected face loses its inertial flow. Raising the bed can still displace water and a higher pool can spill over a lip. This depth model does not resolve the impact of individual grains on the water.

A shelf with a partially submerged screen and a localized three-axis impulse gave identical depth, velocity and signed discharge through twelve steps with and without adding, moving and removing a distant mound. A separate check reverses the incident direction at an unchanged footprint and dries a receiving face. Compression, rebound and adding, replacing or removing a solid deposit now refresh both active and exterior bed samples without waiting for wind. A liquid deposit leaves the solid floor unchanged.

### Oblique current

The CPU solver ran a 5 m × 2.5 m channel on the 12.5 cm grid for 30 s at 30 Hz with a 3.4 cm head difference and mean depth of 28 cm. Three overlapping circular footprints formed one asymmetric rock. The channel follows the unit vector (0.6, 0.8). The reported means cover the final 15 s, within 14 cm of the centreline, 1.4–1.8 m upstream and 0.50–0.87 m downstream of the rock centre. Positive is downstream in each run. Reservoir transfers enter the water balance.

| Arrangement | Upstream m/s | Behind rock m/s |
| --- | ---: | ---: |
| Original | 0.298 | −0.101 |
| Reversed forcing | 0.302 | −0.083 |
| Rotated 90° | 0.298 | −0.101 |
| Rock removed | 0.409 | 0.436 |
| Equal reservoir levels | 0 | 0 |

### Flooding a natural shelf

Seed 2187, tile (2, −6), using the generated convex rock faces and the beach solver. Select the largest connected depression by area before running the test. The initial high water history filled its 115 columns to their escape level. Drive the exterior level through a single ten-second rise and fall proportional to the square of a half sine wave. Then leave it at zero for 14 s. This deliberate surge isolates overtopping from ongoing wind and surf.

Measure every 25 cm square with its perimeter inside the depression. For a local circuit all eight consecutive faces must carry discharge in the same direction around it, each at least 0.0001 m²/s with over 1 cm of common water. Time the longest uninterrupted circuit from the end of the pulse. This measures circulating flux. An individual parcel may leave before completing a lap.

| Peak outside level | Updates/s | Initial m³ | Peak m³ | At 24 s, m³ | Longest circuit |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.18 m | 24 | 0.444 | 0.444 | 0.444 | 0 s |
| 0.78 m | 24 | 0.444 | 0.894 | 0.527 | 6.92 s |
| 0.78 m | 30 | 0.444 | 1.024 | 0.526 | 5.03 s |

The peak absolute volume error for the whole patch including water in flight, infiltration and reservoir exchange was below 1.2 × 10⁻¹³ m³. The surge drove circulation at both step sizes. The peak volume rose 14.6% at 30 Hz and the longest circuit shortened. Treat both as resolution dependent. Next separate the effects of the pressure limit, wet face width and transit over steps before drawing conclusions about exact timing.

## Previous comparison at 30 Hz

[Run the previous comparison](../../tests/studio-shore-wake.html) · [Flume](../../tools/asset-studio/shore-wake.js) · [Mineral transport](../../tools/asset-studio/wake-sediment.js) · [Checks](../../tests/studio-shore-wake.test.js)

A 41 × 21 flume uses Shell Island’s 12.5 cm finite columns. A rock of radius 37.5 cm intersects the free surface. The bed is 28 cm below mean water level. After each step two end reservoirs maintain a 3.4 cm head difference. The 30 Hz run starts at rest with a single transverse disturbance of 0.001 m²/s five cells upstream. Waves, tide and wind are off. The reservoirs supply the energy. Volume changes at both ends are in the water balance, with residuals below 2 × 10⁻¹⁴ m³ in these runs.

Measure over the second half of each 60 s run. Positive streamwise velocity points downstream even when reversing the test. The lee probe is 5 cells from the rock centre and the transverse probe is 9 cells downstream. Peak transverse speed is the largest absolute value and can include a steady bias or a transient.

| Run | Along flow in lee, m/s | Peak transverse, mm/s | Foam residence, lee / exposed, s | Mean foam count per m², lee / exposed |
| --- | ---: | ---: | ---: | ---: |
| Beach, forward | −0.045 | 1.823 | 4.99 / 1.00 | 26.62 / 5.33 |
| Beach, reversed | −0.084 | 19.477 | 2.43 / 1.09 | 12.97 / 5.80 |
| Rock removed | 0.804 | 0.004 | 1.05 / 1.05 | 5.59 / 5.59 |
| Viscosity raised from 10⁻⁶ to 0.012 m²/s | 0.038 | 0.094 | 6.00 / 4.23 | 32.00 / 22.58 |
| Face-centered, forward and reversed | −0.119 | 0.002 | 1.70 / 1.03 | 9.04 / 5.51 |

Release one pair of actual surface foam particles every 0.4 s for 24 s. Both start at rest 5 cells downstream, on the centreline and 7 cells to the side. Each lives 6 s. Measure particle-seconds inside identical 6 × 4 cell windows centred 7 cells downstream. Divide by 60 releases or by window area and 30 s. This measures retention under equal input, without predicting the production rate of breaking surf. Increased viscosity also slows the exposed lane.

**Earlier result.** The previous beach stencil uses one cell velocity for both positive faces. Forward and reverse gave zero and five zero crossings at the same downstream probe. The isolated variant centres advection and stress on the transported face and mirrors to roundoff. Its remaining oscillation is tiny and decays. The centered run took about 3 s versus 1.4 s for 60 simulated seconds locally. The live beach has since moved to [shared face momentum](#alternating-wakes).

## Basin and sediment

In the earlier 30 Hz experiment with the rock replaced by a side basin, water at the mouth moved at +0.164 m/s and returned at −0.054 m/s behind the bank. A tracer released at (0.50, 1.00) m moved upstream to x = −0.067 m, turned, and moved downstream near the mouth. After equalizing both heads for another minute the basin retained 11.9% of its kinetic energy.

The dilute tracer experiment starts with 63 g in the bed upstream. For 12 s, replay the final forward discharges in two half-depth layers. Shear is estimated from bed resistance. A critical Shields number of 0.045 sets the onset of erosion. Eddy diffusion moves material vertically and drag sets settling speed. Each transport face spends its donor's inventory once. The two end reservoirs collect exported mass.

| Diameter | Bed, g | Lower, g | Upper, g | Export, g | Redeposited outside source, g, included in bed |
| --- | ---: | ---: | ---: | ---: | ---: |
| 50 µm | 0.171 | 2.501 | 0.295 | 60.032 | 0.171 |
| 550 µm | 53.548 | 5.998 | 0.175 | 3.279 | 14.870 |

Hydraulics, foam and the reference mineral step run on the CPU. The browser also runs the sediment transport on WebGPU when available. The largest measured per-component difference was 4.66 × 10⁻⁹ kg. CPU mass residuals were below 10⁻⁸ kg. Still water leaves the initial bed untouched. This is an isolated, one-way dilution test. It uses a frozen velocity field and does not change beach bed elevation, turbidity or regional sediment inventories.

## Pools and partly wet banks

[Level, slope and conservation checks](../../tests/studio-waterline.test.js) · [Reading](SOURCES.md#2026-12-24) · [Scene cost](../performance/HISTORY.md#december-24-live-beach-at-200-lod)

The sea is an external wave field with separate local finite volumes at 12.5 cm and 24 Hz. Subtracting the external pressure gradient avoids driving the same wave twice in open water. In an excavation below the exterior datum, that subtraction can force water through a dry rim. When a cell is cut below its original bed and the exterior level lies below that lip, its faces use the full hydrostatic difference over their common sill. Transverse flow, spill and overtopping still operate. This is a local separation criterion. It does not discover every possible connection to the ocean.

A second issue was interpolation across a dry bank. Previously, interpolating toward an exterior level far below the bed made water turn down before the actual bed intersection. Extend the neighbouring wet stage one sample uphill, clipped below the dry bed by the 0.3 mm film threshold. Prefer faces to diagonals. A ridge with competing traces takes the lower stage. These samples carry zero extra volume or momentum and never supply another sample. The CPU queries, wildlife snapshots and rendering use that same height. The optical normal differentiates the mixed level, including the change in coverage over half-cell offsets, before adding contact waves.

A 21 × 21 cell bowl with initially unbalanced depths kept its volume to within 1e−10 m³. Starting with up to 29 mm of vertical error, the deepest part (depth above 12 mm) had maximum errors of 0.111 mm and 0.125 mm after 20 seconds for disturbances rotated by 0 and 0.43 radians. Other checks include 91 shoreline bearings, two different stages across a one-cell ridge, removal of the ridge, a sheltered excavation under a varying exterior gradient and an overtopping control.

The visible intersection can lie between samples. Hydraulics still resolve one height per column. A subcell channel or a thin crest can be missed, and oblique breaking edges can still show facets. A separate trial could integrate submerged volume and wetted face widths over the actual terrain triangles, then invert that volume curve for stage. Use the same closed-basin, draining, reversed wake and in-scene performance checks. The present solver retains the measured alternating wake, while a full surface-only replacement would also require a new treatment of rotational flow.

[WebGL 2 comparison](../../tests/studio-waterline.html) samples the live height and normal functions with the same texture layout as Shell Island. On the Radeon Pro 560X the maximum absolute discrepancy across height in metres and both dimensionless slopes was 8.69e−5 with fixed-function interpolation and 1.82e−7 with software interpolation in the shader. Each path checks 80 samples including a nonzero background slope, partial coverage and overtopping.
