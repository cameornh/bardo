# Steady shoreline wake

## Alternating wakes

[Replay a wake and change the controls](../../tests/studio-wake-street.html) · [Run inside Shell Island Beach](../../tests/studio-surf-wake.html) · [Solver](../../src/asset-studio/island-shore/face-momentum.js) · [Numerical checks](../../tests/studio-wake-street.test.js)

The live beach transports each horizontal momentum component on the volume surrounding its own cell face. Neighbours exchange the same signed quantity using the adjacent water discharges, a slope-limited velocity and shear stress. There is no transverse exchange past a dry corner. Wall shear, bed drag, open water mixing, hydrostatic pressure and impacts change the remaining momentum. The [shared pressure update](#pressure-at-outlets-and-in-deeper-water) damps short gravity waves while leaving divergence-free circulation alone. No radius, frequency or alternating force enters the solver. Topology is packed when water columns arrive and repaired on retirement. The previous test scenes keep their original transport.

**Steady forcing.** Use the same dimensions and one initial disturbance as the [older comparison](#previous-comparison-at-30-hz). Sample the last half of the run. Count full periods between rising crossings of transverse speed 1.125 m downstream. Require signed rotation in both directions farther down the channel. Correlate the curl at 0.875 and 1.50 m over offsets of 0–4 s, with an equal window for each offset. Ignore crossing and timing statistics below 1 mm/s late transverse RMS or 0.01 /s in either sign of downstream curl. A high correlation can otherwise describe two decaying signals. The replay compares all 97 offsets on WebGPU when available against a CPU reference. The earlier GPU comparison had a maximum absolute difference of 1.2 × 10⁻⁷. The updated measurements below use the CPU reference. The water step itself runs on CPU.

| 24 Hz run unless specified | Approach speed, m/s | Transverse RMS in first / last half of sample, m/s | Mean period, s | Delay, s | Peak correlation |
| --- | ---: | ---: | ---: | ---: | ---: |
| 96 s, beach grid | 0.269 | 0.178 / 0.173 | 10.58 | 2.88 | 0.951 |
| 240 s, beach grid | 0.272 | 0.178 / 0.177 | 10.23 | 2.79 | 0.979 |
| 96 s, 30 Hz | 0.270 | 0.190 / 0.178 | 10.54 | 2.87 | 0.970 |
| 96 s, twice the samples per length | 0.276 | 0.295 / 0.311 | 9.58 | 3.15 | 0.889 |
| 96 s, three times the samples per length | 0.276 | 0.336 / 0.339 | 8.88 | 3.24 | 0.880 |

In the 240 s run the last two minutes contained eleven complete cycles. Mirroring the drive or rotating the flume by 90° produced the same 96 s histories within 10⁻⁷ after transforming the signs. With a 100-fold smaller disturbance the 160 s test also sustained a wake. Removing the rock, equalising the heads or increasing viscosity to 0.012 m²/s put late transverse speed below 0.4 mm/s. Both earlier solvers stayed below 1 mm/s at 24 Hz.

**Resolution limits.** The refinement test scales lengths and depths by *r*, velocities and elapsed time by √*r*, viscosity and discharge per unit width by *r*³ᐟ². It uses *r* steps per original step and reports the equivalent original units. The coarse grid resolves the nominal diameter with six cells. At 96 s its late transverse RMS was 48.8% below the 18-cell run, or 47.6% lower after dividing by the measured approach speed. The period was 19.2% longer. Even the 12-cell amplitude was 8.2% below the 18-cell result. The finer tests change the stair-stepped rock boundary as well as numerical diffusion. This comparison measures sensitivity to resolution in a confined channel. It gives no universal correction factor.

**Transport checks.** With the shared pressure solve the 60 s paired foam test at 30 Hz gave 2.33 s in the lee and 1.47 s in the exposed lane in both directions. Removing the rock gave 2.09 and 2.10 s. The side basin returned water at −0.062 m/s with +0.111 m/s at its mouth. The tracer reached x = −0.37 m and the basin retained 56.8% of its kinetic energy after a minute without forcing. The water budget includes the end reservoirs. Residuals stayed below 10⁻¹² m³.

Run `node tools/asset-studio/bench-wake-street.mjs` to reproduce the controls and longer run. Add `--refine` for the two enlarged flumes.

## Live surf

[Run on the high coquina shelf](../../tests/studio-surf-wake.html) with the live solver, or choose the [original beach](../../tests/studio-surf-wake.html?solver=original) and the [earlier centered solver](../../tests/studio-surf-wake.html?solver=centered). Use the same window size for each. The test runs the whole Shell Island Beach scene in Chrome with seed 2187, the high coquina transect at (40.08, −106.69) m, 200% LOD, 85% resolution, a 6.8 m/s wind at 220°, solar hour 13 and the normal sea. Activating local water at the shelf starts about 5,850 water columns including dry boundaries. No steady head or imposed disturbance is used here. After two simulated seconds, measure ten more at 24 water steps per second. Every sixth step, check column values, volume balance and the RMS horizontal curl in water deeper than 18 mm. Read the full record at `window.result`.

The timing table below predates the [pressure update](#pressure-and-grid-resolution). The earlier shared solver used an explicit pressure cap. Repeat this whole-scene comparison before estimating current playback speed.

| Solver | Water CPU mean / 95th percentile, ms per step | RMS curl, /s | Peak speed, m/s | FPS | Physics speed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original beach | 14.77 / 21.3 | 1.42 | 1.43 | 13.3 | 0.30× |
| Earlier centered | 32.24 / 40.7 | 1.42 | 1.43 | 10.9 | 0.33× |
| Shared momentum | 14.81 / 20.6 | 1.56 | 1.40 | 13.7 | 0.34× |

Local Intel i9-8950HK Mac, 1000 × 501 CSS pixel viewport in a 1060 × 715 test window. Peak sampled water imbalance was below 10⁻¹² m³. Timings vary. A separate pass before reducing the algae transform overhead measured 12.71, 25.79 and 14.84 ms respectively. The shared solver cost 42–54% less than the previous centered variant in the paired trials. Its cost relative to the original ranged from about even to 17% more. That run was well below real time on this machine.

**Limits of the live test.** Overtopping, changing bed heights and incident waves all produce rotation. This short surf run checks cost, finite depths and volume accounting. To identify local shedding under waves, measure longer signed histories relative to the incoming wave phase and a matched unobstructed location. The solved horizontal circulation is depth averaged. The three-dimensional [local wake field](WAKES.md) remains separate.

## Flow after shoreline changes

December 28, 2026 · [Changing supports](../../tests/studio-pool-exchange.test.js) · [Channel and shelf tests](../../tests/studio-shelf-currents.test.js) · [CPU cost in the live scene](../performance/HISTORY.md#pool-exchange)

Changing one supported sand mound used to zero both components of discharge in every finite column. The footprint controls how much of the wave the grid resolves and which edge faces away from the sea. Rebuilding it supplies no impulse. The solver now carries the previous discharge into the wet cross section check. A dry or disconnected face loses its inertial flow. Raising the bed can still displace water and a higher pool can spill over a lip. This depth model does not resolve the impact of individual grains on the water.

A shelf with a partially submerged screen and a localized three-axis impulse gave identical depth, velocity and signed discharge through twelve steps with and without adding, moving and removing a distant mound. A separate check reverses the incident direction at an unchanged footprint and dries a receiving face. Compression, rebound and adding, replacing or removing a solid deposit now refresh both active and exterior bed samples without waiting for wind. A liquid deposit leaves the solid floor unchanged.

### Oblique current

The shared pressure solver ran a 5 m × 2.5 m channel on the 12.5 cm grid for 30 s at 30 Hz with a 3.4 cm head difference and mean depth of 28 cm. Three overlapping circular footprints formed one asymmetric rock. The channel follows the unit vector (0.6, 0.8). The reported means cover the final 15 s, within 14 cm of the centreline, 1.4–1.8 m upstream and 0.50–0.87 m downstream of the rock centre. Positive is downstream in each run. Reservoir transfers enter the water balance.

| Arrangement | Upstream m/s | Behind rock m/s |
| --- | ---: | ---: |
| Original | 0.262 | −0.094 |
| Reversed forcing | 0.266 | −0.077 |
| Rotated 90° | 0.262 | −0.094 |
| Rock removed | 0.331 | 0.350 |
| Equal reservoir levels | 0 | 0 |

### Flooding a natural shelf

Seed 2187, tile (2, −6), using the generated convex rock faces and the beach solver. Select the largest connected depression by area before running the test. The initial high water history filled its 115 columns to their escape level. Drive the exterior level through a single ten-second rise and fall proportional to the square of a half sine wave. Then leave it at zero for 14 s. This deliberate surge isolates overtopping from ongoing wind and surf.

Measure every 25 cm square with its perimeter inside the depression. For a local circuit all eight consecutive faces must carry discharge in the same direction around it, each at least 0.0001 m²/s with over 1 cm of common water. Time the longest uninterrupted circuit from the end of the pulse. This measures circulating flux. An individual parcel may leave before completing a lap.

| Peak outside level | Updates/s | Initial m³ | Peak m³ | At 24 s, m³ | Longest circuit |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.18 m | 24 | 0.444 | 0.444 | 0.444 | 0 s |
| 0.78 m | 24 | 0.444 | 1.369 | 0.538 | 9.92 s |
| 0.78 m | 30 | 0.444 | 1.396 | 0.538 | 9.47 s |

The peak absolute volume error for the whole patch including water in flight, infiltration and reservoir exchange was below 1.6 × 10⁻¹³ m³. The 0.78 m pulse drove circulation at both step sizes. The longest uninterrupted circuit differed by 0.45 s. At 24 s the volumes differed by about 0.11 L.

## Pressure and grid resolution

The measurements in this section describe the first shared pressure solver. See [pressure at outlets and in deeper water](#pressure-at-outlets-and-in-deeper-water) for the current calculation and repeat measurements.

December 28, 2026 · [Wave and outlet checks](../../tests/studio-wave-pressure.test.js) · [Shelf comparison](../../tools/asset-studio/shelf-pressure.mjs) · [Shared momentum](../../src/asset-studio/island-shore/face-momentum.js)

The previous shelf test gave peak volumes of 0.894 and 1.024 m³ at 24 and 30 Hz, a 14.6% difference. Peak times differed by 0.75 s. Bypassing flight over ledges changed each peak by less than 0.0001 m³. A separate flat tank exposed the pressure limit. On a 12.5 cm grid the explicit coefficient capped at 0.215 slowed gravity waves in water deeper than 20 cm at 24 Hz. Raising the update rate changed the effective wave speed. The 120 Hz shelf peak was already 1.366 m³ with that solver.

### Water and momentum

Use only the depths above the higher bed to carry momentum across a face. For connected water of mean depth *h*, gravity wave travel in cells is *C* = √(*gh*) Δ*t* / Δ*x*. The predicted transfer in column metres includes advected discharge, pressure from the old head difference times *C*², and any applied impulse. Add *K* times the difference in the two predicted level changes. With *K* = max(½*C*², *C*² − ½), pressure starts at the average of the old and new levels and puts more weight on the new level above one cell of travel. A fixed wet boundary uses the outgoing characteristic. A dry lip exchanges only water reaching it, without an inertial pressure connection.

Six Jacobi sweeps with relaxation 0.8 estimate the changes in level together. Pressure is approximate. Each face uses one final signed transfer, limited by the actual donor waterline and any submerged branches. All outlets together can draw at most 60% of the donor, counting each requested fraction above its own sill. Water, tracer and discharge use the same transfer. Sheets crossing a drop spend time in transit. Supported branches return the intercepted impulse to the bed. Bed drag, wall shear, compression damping and flux limiting dissipate motion. The externally driven reservoir can supply or remove water and energy.

In a closed 8 m channel, a 0.1 mm standing wave should have period 16 / √(*gh*) seconds. From 0.15 to 2 m depth the period was within 0.06% at both rates. Alternating 0.2 mm column perturbations also decayed without exceeding the initial linear wave energy, counting velocity on the faces. This is a small-signal check. The finite sweep count still requires limiting travel to 1.5 cells per step. At 3 m depth the 24 Hz period was 3.558 s against 2.949 s expected. At 30 Hz it was 2.951 s. The 12 mm minimum signal depth regularises drainage at a dry edge without adding stored water.

### Timestep comparison

Run `node tools/asset-studio/shelf-pressure.mjs` for the same [generated depression](#flooding-a-natural-shelf), measuring the peak in the first 12 seconds. Each entry gives m³ and time of first peak in seconds.

| Pulse | 24 Hz | 30 Hz | 60 Hz | 120 Hz | Change from 24 to 30 Hz |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.18 m | 0.444 unchanged | 0.444 unchanged | 0.444 unchanged | 0.444 unchanged | 0% |
| 0.54 m | 0.720 at 8.75 | 0.726 at 8.73 | 0.699 at 8.83 | 0.683 at 8.90 | +0.87% |
| 0.78 m | 1.369 at 7.33 | 1.396 at 7.27 | 1.384 at 7.32 | 1.361 at 7.40 | +1.98% |
| 1.40 m | 2.715 at 6.17 | 2.729 at 5.97 | 2.669 at 5.95 | 2.639 at 6.02 | +0.54% |

Whole-patch water residuals stayed below 3.6 × 10⁻¹³ m³. Refinement is nonmonotonic. For the weaker 0.54 m pulse, the 30 Hz peak was 6.4% above the 120 Hz peak. [Follow-up measurements](#marginal-overtopping) separate the update rate from the width of the outlet. The [wake comparison](#alternating-wakes) separately measures the spatial error in a steady current.

### CPU cost

A timing run used the [5,005-column workload](../../tools/asset-studio/bench-pool-exchange.mjs) with the same wind, impulses and changing bed. It alternated which solver ran first each step. The benchmark’s exact equality check applies only to implementations of the same equations. For timing the new pressure law against `62299b0`, we skipped that check and tracked the volume residual instead. Across three pairs the medians were 8.12–8.78 ms per water step against 5.41–5.98 ms before, a 47–50% increase. The two older transport options separately matched their previous column and reservoir records for all 800,800 column steps each. These are local CPU measurements. The [subsequent comparison](../performance/HISTORY.md#shore-pressure-and-wake-transport) measured the edited beach and recovered part of that cost without changing the pressure law. Repeat the full [surf](#live-surf) workload.

## Pressure at outlets and in deeper water

December 28, 2026 · [Solver](../../src/asset-studio/island-shore/face-momentum.js) · [Pressure and outlet checks](../../tests/studio-shelf-pressure.test.js) · [Earlier comparison](#pressure-and-grid-resolution)

The previous damping term estimated compression from the last interior discharges. It omitted the open end of a through-current and lost the discharge at a drying lip. The live CPU solver now uses the level changes predicted in the same pressure step. For gravity wave travel *C* in cells per step, a connected face uses *K* = max(0.3*C*, ½*C*², *C*² − ½). The first term damps compression in the pressure solve. A free spill contributes to the predicted withdrawal above its sill. There is no pressure connection across air. Water and dye in flight still arrive together. After screen resistance and donor limiting, the same volume leaves one side and enters the other or travels in the falling sheet.

For a pressure row with diagonal *A*, the sum of its neighbour weights is at most *A* − 1. Add the residual times `min(1/A, 1.5/(2A − 1))` each pass. This bounds the reversal of alternating errors to half their amplitude. At strong coupling each pass removes at least `0.75/A` of a uniform error. Use six passes and continue locally up to ⌈0.8*A*⌉, holding finished neighbours fixed. Each pass reads a common state. A disjoint deep channel cannot change how long a shallow one iterates. Zero net forcing needs no iterations. The 96-pass budget limits wave travel to 5.5 cells per step, about 27.75 m depth at 24 Hz. The model is depth averaged. The comparison tests its long-wave speed, with no frequency dispersion or vertical wave structure.

In the closed 8 m channel at 3 m depth, the 24 Hz period went from 3.558 to 2.952 s against 2.949 s expected. At 30 Hz it was 2.951 s. In a separate 24 m channel, a 0.1 mm pulse spread along either axis at the expected speed within 0.1% for 1, 3, 8 and 18 m depths and 24, 30 and 60 Hz. This uses the second moment over ten staggered velocity updates. The checks also cover alternating heights across a bed step, dye, pressure grid rebuilds, a reversed current and a blocked outlet.

### Marginal overtopping

Run `node tools/asset-studio/shelf-pressure.mjs` on the [same 115-column pan](#flooding-a-natural-shelf). Compare the maximum **added litres** in 12 seconds, excluding 443.91 L already in the depression. For the two smallest rises below, the largest sampled volume occurred at the end of the window.

| Exterior peak | 24 Hz | 30 Hz | 60 Hz | 120 Hz | Previous 24 / 120 Hz |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.38 m | 0.867 | 0.836 | 0.758 | 0.732 | 0.934 / 0.316 |
| 0.41 m | 11.25 | 11.08 | 10.64 | 10.43 | 11.51 / 7.13 |
| 0.46 m | 82.61 | 81.41 | 80.10 | 78.77 | 81.33 / 61.25 |
| 0.54 m | 276.70 | 282.22 | 274.00 | 271.16 | 276.14 / 238.62 |

For the 0.54 m pulse, the 30 to 120 Hz gap in **total** peak fill fell from 6.4% to 1.55%. On added water alone the remaining difference is 4.08%. The 0.18 m control left the pan unchanged. At 0.78 m the 24 to 30 Hz gap in total peak fill grew from 1.98% to 2.14%. Both runs still circulated for over eight seconds during drainage. Across the comparison through 1.40 m the largest whole-patch water residual was below 4 × 10⁻¹³ m³. Refinement is still nonmonotonic.

### Outlet clearance

Run `node tools/asset-studio/shelf-clearance.mjs`. Resample the actual convex faces and underlying land inside one fixed rectangle. Starting at the pan sample nearest its centroid (39.875, −106 m), measure the lowest path to the boundary and the widest axis-aligned square that can move there through flooded samples. Each move crosses one grid edge. This gives a geometric clearance at fixed stage. It does not give discharge.

| Sample pitch | Escape height | Clearance at 0.38 m | At 0.395 m | At 0.41 m |
| --- | ---: | ---: | ---: | ---: |
| 12.50 cm | 37.64 cm | 12.50 cm | 25.00 cm | 50.00 cm |
| 6.25 cm | 37.36 cm | 6.25 cm | 18.75 cm | 50.00 cm |
| 3.125 cm | 36.97 cm | 9.38 cm | 21.88 cm | 50.00 cm |
| 1.5625 cm | 36.87 cm | 9.38 cm | 20.31 cm | 51.56 cm |

All four surveys close the outlet at 0.365 m. The fine surveys are diagnostics. The live 12.5 cm columns still use one bed elevation for both the initial flood and later exchange. Next compare a shared volume and wetted width calculation against these samples, including a thin unbroken ridge and a channel rotated relative to the grid.

### Cost by depth

Three paired local CPU runs against `845aadd` alternated execution order. The [5,005-column workload](../../tools/asset-studio/bench-pool-exchange.mjs) took 4.04–5.61 ms per step at the median against 4.64–5.90 ms previously. The paired comparison checked water balance because the pressure law changed. A separate closed 91 × 55 tank at 24 Hz received the same impulse every seventh step. Taking the median across runs gave 5.64 ms at 3 m and 6.53 ms at 8 m, previously 5.06 and 4.18 ms. With no impulse, the 8 m tank took 4.55 ms. These timings exclude drawing, animals and other scene work.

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

The visible intersection can lie between samples. Hydraulics still resolve one height per column. The [clearance survey](#outlet-clearance) measured a 7.7 mm difference in escape height across four resolutions. A thin crest can be missed, and oblique breaking edges can still show facets. A separate trial could integrate submerged volume and wetted face widths over the actual terrain triangles, then invert that volume curve for stage. Use the same closed-basin, draining, reversed wake and in-scene performance checks. The present solver retains the measured alternating wake, while a full surface-only replacement would also require a new treatment of rotational flow.

[WebGL 2 comparison](../../tests/studio-waterline.html) samples the live height and normal functions with the same texture layout as Shell Island. On the Radeon Pro 560X the maximum absolute discrepancy across height in metres and both dimensionless slopes was 8.69e−5 with fixed-function interpolation and 1.82e−7 with software interpolation in the shader. Each path checks 80 samples including a nonzero background slope, partial coverage and overtopping.
