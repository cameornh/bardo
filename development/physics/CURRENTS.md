# Vortices and local currents

[Physics backlog](BACKLOG.md) · [Water sections](../../tools/asset-studio/wake-section.html) · [Flow past a cylinder](../../tools/asset-studio/current-section.html)

In the cylinder comparison, leave Reynolds number at **100**. A single small transverse disturbance passes the cylinder. With steady inflow, the two shear layers behind it roll up and shed alternating vortices. The white marker measures transverse velocity two diameters downstream of the centre. Switch to **20** to increase viscosity fivefold or remove the cylinder to see the disturbance decay. The colours show the signed curl of the computed velocity. Neither the side nor the frequency of the next vortex is supplied to the simulation.

## What each fluid resolves

| Domain | Momentum and coupling | Resolution and limits |
| --- | --- | --- |
| [Air](../../src/asset-studio/air-current.js) | Hot gas rises, colder gas sinks and pressure redirects flow around terrain and fixed solid samples. The carrier moves heat, moisture, smoke, vapour and oxygen deficit. It also affects fire spread, glowing fragments, ash, spray and aerodynamic loads. | Up to two 8 × 12 × 8 volumes chosen from thermal activity and fixed obstructions in wind. Grid spacing is 25, 50 or 100 cm according to wind speed. The gas inventories remain on 1 m cells at 8 Hz. |
| [Sealed chambers](../../src/asset-studio/chamber-flow.js) | Gas carries heat, air, steam and other vapour around the interior. Temperature and mixture density create buoyancy. The local mixture affects evaporation, wall exchange, condensation and discharge. | Up to 8 cells along the longest dimension, minimum 3 mm spacing. One thermodynamic pressure and one liquid level per compartment. |
| [Shore and submerged contacts](WAKES.md) | Both horizontal discharge components persist and move across wet faces. Overlapping divergence-free modes carry vertical circulation and get swept by waves, discharge and each other. Immersed contacts return impulse. Foam, wrack, stones, driftwood and grains sample the changed velocity. | 12.5 cm columns and 6.25 cm wake spacing at shoreline cadence. A single free surface remains. Thin films have no vertical rolls. |
| [Mobile deposits](../../src/asset-studio/shallow-current.js) | Both horizontal momentum components travel with the same volume transfers that move mass and enthalpy. Falling parcels bring horizontal momentum. Immersed solids can stir neighbouring cells and receive the reaction torque. Gravity, bed drag, air shear and viscosity change the flow. | 20 cm columns at 20 Hz. One mean velocity per material and column. Bound film and frozen material resist flow. At overlapping beds, the locally deepest layer receives the drag impulse. |
| [Loose parcels](../../src/asset-studio/loose-matter.js) and [gels](../../src/asset-studio/island-shore/gel-cohesion.js) | Central pressure and viscous impulses between nearby liquid parcels conserve pair linear and angular momentum. In a cohesive gel the viscous contribution acts through strain in the surviving elastic links. | Motion depends on parcel spacing, neighbouring parcels in the same group and remaining connections. Intact gels can turn and deform while resisting internal circulation. |

All of these updates run on the CPU alongside existing contact and material state. The small simulation volumes require pressure exchanges between substeps and immediate point samples. The GPU continues drawing the plume and performing the existing beach surface work. Physics detail is independent of the camera.

### Pressure, mixing and boundaries

The [air grid](../../src/asset-studio/current-grid.js) stores velocities on faces and pressure impulses in cells. Each pair of neighbouring momentum volumes shares a flux. A red-black pressure solve corrects the tentative velocities toward zero divergence. A moving eddy can reverse flow through an exit. Incoming fluid then takes its momentum from the exterior. Extrapolating the reversed jet upstream repeatedly amplified it during a gust over a sloping dune. A [regression test](../../tests/studio-currents.test.js) exercises that geometry.

The [shared stress law](../../src/asset-studio/flow-stress.js) adds kinematic viscosity equal to (0.12 × spacing)² times the magnitude of local strain. Each discretization uses the derivatives it can resolve. Rigid rotation contributes no strain in the full tensor. This is an estimate of mixing below the grid scale. The coarse velocity transport also dissipates energy numerically. Unresolved kinetic energy leaves the mechanical model without being converted to a measurable temperature change.

The surrounding atmosphere and offshore spectrum supply boundary velocity. Small volumes fade back into that reservoir and can lose history when replaced. Freely moving solids receive air drag. Only resolved fixed obstacles and surface heights supply the air boundary. The 1 m gas transport and near-field heat exchange cannot resolve narrow barriers or airtight seals. The open beach flame has a finite reaction lifetime and source rise velocity. Smoke persists in the same air after the flame cools.

## Fire and sealed vessels

[Burner](../../tests/studio-fire-flow.html) · [Sealed vessel](../../tests/studio-fire-flow.html?mode=vessel) · [Transport](../../src/asset-studio/gas-transport.js)

The two views share face velocities from the pressure projection. Each substep moves the same bounded donor volume for all species and sensible energy. Every internal transfer is subtracted upstream and added downstream. Diffusion uses the resolved viscosity and strain closure with a common effective Prandtl and Schmidt number of 0.72. This dissipates small-scale detail. The flow is low Mach and the mass and heat ledgers do not include the energy of the velocity fluctuations.

### Burner comparison

The isolated [burner](../../src/fire-flow/model.js) has 26 × 26 × 6 cells at 5 cm spacing. Transparent front and back walls are impermeable. Side vents admit wind and the roof can exhaust or entrain air. Closing the vents shuts the faces without deleting their inventories. Choose the shelf, two baffles or no obstacle before a run. Change the fuel rate or wind during a run. The arrows sample the middle layer. The temperature and oxygen views show the same section. The fire view integrates through the whole depth.

A 450 g reservoir supplies fuel vapour. Ignition adds measured heat to the exposed port cells. The [one-step reaction](../../src/fire-flow/reaction.js) requires fuel, heat and oxygen. The fraction reacting grows through a 475–720 K transition with a 70 ms hot time constant. A 4.3% soot residue leaves the remaining fuel to release 17 MJ/kg, spending oxygen at the existing 13.1 MJ/kg of oxygen. These are experiment parameters. Wall transfer and estimated radiation remove heat. Suspended soot survives a cold reaction zone. The projected Gaussian samples subdivide each cell’s optical weight and follow its velocity. Their count has no effect on combustion. This experiment assumes constant reference heat capacity per volume, ignores combustion expansion and uses ambient cooling surfaces. It does not replace Shell Island's fire or simulate pressure failure in the burner.

In the [numerical checks](../../tests/studio-fire-flow.test.js) at 1.33 s with no wind, 55.7% of the airborne soot was above 60 cm without the shelf and 0.86% with it. A ±0.75 m/s crosswind reversed the horizontal displacement of the smoke. A cold chamber sealed on all sides remained stationary in wind.

Run `node tools/asset-studio/bench-fire-flow.mjs` for the matched 36 s comparison at 4 g/s and 0.10 m/s wind. On the Intel i9-8950HK with Node 22.22.2, the largest absolute balance residuals were below 10⁻¹⁵ kg for the tracked species together and 8 × 10⁻⁸ J for heat, including exchanges at the openings.

| Opening | Final heat release | Oxygen relative to fresh fill | Suspended soot | CPU ms per 48 Hz tick, median / p95 |
| --- | ---: | ---: | ---: | ---: |
| Closed | 0 kW | 6.0% | 4.31 g | 12.0 / 15.0 |
| Two thirds | 63.5 kW | 76.7% | 1.06 g | 12.6 / 15.2 |

Flow and pressure run on the CPU. The page checks WebGPU reaction and heat loss against the CPU over a range of conditions, times both including readback and selects the faster path. A failed readback completes the same tick on the CPU. Local muted Chrome on the Radeon Pro 560X returned maximum cell differences of 3.46 × 10⁻¹² kg and 4.42 × 10⁻⁵ J. In the 1120 × 860 preview, the automatic CPU path showed 24 FPS at 0.94× physics in the default burner. A later manual WebGPU check read 16 FPS at 0.69×. These are individual preview samples during different flows. They are separate from the CPU timing table and do not measure beach performance.

### Live chamber circulation

The [pressure solver](../../src/asset-studio/vessel-pressure.js) can also discover a dry chamber from a wall more than 1 K above or below ambient. A local grid occupies the gas above the free surface, following the collider frame with gravity expressed in its axes. A thin divider crossed between centres blocks the coarse connection. The original geometric partition still controls exact gas volume, pressure work and throat area. Local heat exchange uses samples across each wall. Steam enters beside its source. Cold faces collect locally available vapour and its phase energy. An opening draws from its upstream cell first, entraining the remaining mixture for withdrawals exceeding half that cell’s mass in a step. Incoming gas enters beside the opening.

In the [chamber checks](../../tests/studio-chamber-flow.test.js), heating one side of a closed 16 cm cube drives a return flow along the opposite wall. A rotated copy circulates too. Removing gravity removes the roll. Other cases check steam travel, condensation, local discharge, a 2 mm fin across a 20 mm grid and conservation at impermeable walls. The interactive view uses this same solver with five walls held at 20 °C and one adjustable thermal reservoir.

Repartitioning or changing the grid dimensions can mix out local gradients and lose eddy history. Unresolved gas slivers fall back to the compartment mean. Pressure remains uniform for wall loads. The model does not resolve narrow gas jets, individual bubbles, liquid convection below the waterline or a combustion front inside a live sealed vessel.

## Reproducing the comparison

Run `node tools/asset-studio/bench-currents.mjs`. This uses the same pressure solver as live air in a single layer with slip sidewalls. The inlet speed is one, the cylinder diameter is eight cells and the channel is seven diameters wide. Molecular viscosity alone sets the Reynolds number. For the late measurements the elapsed time in units of diameter divided by speed runs from 48 to 95.

| Reynolds number | Obstacle | RMS transverse speed / inlet speed | Strouhal number |
| --- | --- | ---: | ---: |
| 100 | Cylinder | 0.481 | 0.173 |
| 20 | Cylinder | 5.45 × 10⁻⁸ | No sustained oscillation |
| 100 | None | 2.82 × 10⁻¹⁴ | No sustained oscillation |

Peak late RMS divergence in grid units was below 0.00016. This demonstrates shedding in a resolved section. A short open patch around a small beach obstacle may not have enough downstream distance or resolution to form a street.

Local CPU timings on the Intel i9-8950HK with Node 22.22.2 ranged from 2.45 to 5.45 ms median per air update for 40 updates adding 10 kJ every 125 ms in wind from 0 to 20 m/s. This isolates gas transport from terrain queries and rendering. See [wake costs](WAKES.md#checks) for immersed contacts and dense overlapping wakes.

In a fresh local Shell Island Beach visit, **Test dune fire** lit the sea oats. The fuel probe stayed finite past the gust that had amplified the returning jet. **Douse patch** lowered the sampled surface from 650 °C to 79 °C, and the active air volumes retired as their sources cooled. During this spot check the in-app preview reported 7.5–15 FPS and 0.25–0.42× physics. It overlapped other checks and had no matched baseline. A clean performance comparison is still needed.

[Bridson and Müller-Fischer](https://www.cs.ubc.ca/~rbridson/fluidsimulation/fluids_notes.pdf) describe the staggered grid and pressure projection. [Meneveau and Katz](https://courses.washington.edu/mengr544/handouts-10/annurev-katz-00.pdf#page=7) discuss the strain-based closure. The chosen coefficient, stencil and patch sizes are Bardo approximations.
