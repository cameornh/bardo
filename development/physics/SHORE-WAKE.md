# Steady shoreline wake

[Run the comparison](../../tests/studio-shore-wake.html) · [Flume](../../tools/asset-studio/shore-wake.js) · [Mineral transport](../../tools/asset-studio/wake-sediment.js) · [Checks](../../tests/studio-shore-wake.test.js)

## What the beach solver reproduces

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

**Do not infer alternating shedding.** The current beach stencil uses one cell velocity for both positive faces. Forward and reverse gave zero and five zero crossings at the same downstream probe. The isolated variant centres advection and stress on the transported face and mirrors to roundoff. Its remaining oscillation is tiny and decays. The centered run took about 3 s versus 1.4 s for 60 simulated seconds locally. Keep the live stencil while testing less diffusive transport and finer grids. Require reversal symmetry, a sustained alternating signal above the open and viscous controls and convergence with resolution before trying surf.

## Basin and sediment

With the rock replaced by a side basin, water at the mouth moved at +0.164 m/s and returned at −0.054 m/s behind the bank. A tracer released at (0.50, 1.00) m moved upstream to x = −0.067 m, turned, and moved downstream near the mouth. After equalizing both heads for another minute the basin retained 11.9% of its kinetic energy.

The dilute tracer experiment starts with 63 g in the bed upstream. For 12 s, replay the final forward discharges in two half-depth layers. Shear is estimated from bed resistance. A critical Shields number of 0.045 sets the onset of erosion. Eddy diffusion moves material vertically and drag sets settling speed. Each transport face spends its donor's inventory once. The two end reservoirs collect exported mass.

| Diameter | Bed, g | Lower, g | Upper, g | Export, g | Redeposited outside source, g, included in bed |
| --- | ---: | ---: | ---: | ---: | ---: |
| 50 µm | 0.171 | 2.501 | 0.295 | 60.032 | 0.171 |
| 550 µm | 53.548 | 5.998 | 0.175 | 3.279 | 14.870 |

Hydraulics, foam and the reference mineral step run on the CPU. The browser also runs the sediment transport on WebGPU when available. The largest measured per-component difference was 4.66 × 10⁻⁹ kg. CPU mass residuals were below 10⁻⁸ kg. Still water leaves the initial bed untouched. This is an isolated, one-way dilution test. It uses a frozen velocity field and does not change beach bed elevation, turbidity or regional sediment inventories.
