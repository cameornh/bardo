# Vortices and local currents

[Physics backlog](BACKLOG.md) · [Water sections](../../tools/asset-studio/wake-section.html) · [Flow past a cylinder](../../tools/asset-studio/current-section.html)

In the cylinder comparison, leave Reynolds number at **100**. A single small transverse disturbance passes the cylinder. With steady inflow, the two shear layers behind it roll up and shed alternating vortices. The white marker measures transverse velocity two diameters downstream of the centre. Switch to **20** to increase viscosity fivefold or remove the cylinder to see the disturbance decay. The colours show the signed curl of the computed velocity. Neither the side nor the frequency of the next vortex is supplied to the simulation.

## What each fluid resolves

| Domain | Momentum and coupling | Resolution and limits |
| --- | --- | --- |
| [Air](../../src/asset-studio/air-current.js) | Hot gas rises, colder gas sinks and pressure redirects flow around terrain and fixed solid samples. The carrier moves heat, moisture, smoke, vapour and oxygen deficit. It also affects fire spread, glowing fragments, ash, spray and aerodynamic loads. | Up to two 8 × 12 × 8 volumes chosen from thermal activity and fixed obstructions in wind. Grid spacing is 25, 50 or 100 cm according to wind speed. The gas inventories remain on 1 m cells at 8 Hz. |
| [Shore and submerged contacts](WAKES.md) | Both horizontal discharge components persist and move across wet faces. Overlapping divergence-free modes carry vertical circulation and get swept by waves, discharge and each other. Immersed contacts return impulse. Foam, wrack, stones, driftwood and grains sample the changed velocity. | 12.5 cm columns and 6.25 cm wake spacing at shoreline cadence. A single free surface remains. Thin films have no vertical rolls. |
| [Mobile deposits](../../src/asset-studio/shallow-current.js) | Both horizontal momentum components travel with the same volume transfers that move mass and enthalpy. Falling parcels bring horizontal momentum. Immersed solids can stir neighbouring cells and receive the reaction torque. Gravity, bed drag, air shear and viscosity change the flow. | 20 cm columns at 20 Hz. One mean velocity per material and column. Bound film and frozen material resist flow. At overlapping beds, the locally deepest layer receives the drag impulse. |
| [Loose parcels](../../src/asset-studio/loose-matter.js) and [gels](../../src/asset-studio/island-shore/gel-cohesion.js) | Central pressure and viscous impulses between nearby liquid parcels conserve pair linear and angular momentum. In a cohesive gel the viscous contribution acts through strain in the surviving elastic links. | Motion depends on parcel spacing, neighbouring parcels in the same group and remaining connections. Intact gels can turn and deform while resisting internal circulation. |

All of these updates run on the CPU alongside existing contact and material state. The small simulation volumes require pressure exchanges between substeps and immediate point samples. The GPU continues drawing the plume and performing the existing beach surface work. Physics detail is independent of the camera.

### Pressure, mixing and boundaries

The [air grid](../../src/asset-studio/current-grid.js) stores velocities on faces and pressure impulses in cells. Each pair of neighbouring momentum volumes shares a flux. A red-black pressure solve corrects the tentative velocities toward zero divergence. A moving eddy can reverse flow through an exit. Incoming fluid then takes its momentum from the exterior. Extrapolating the reversed jet upstream repeatedly amplified it during a gust over a sloping dune. A [regression test](../../tests/studio-currents.test.js) exercises that geometry.

The [shared stress law](../../src/asset-studio/flow-stress.js) adds kinematic viscosity equal to (0.12 × spacing)² times the magnitude of local strain. Each discretization uses the derivatives it can resolve. Rigid rotation contributes no strain in the full tensor. This is an estimate of mixing below the grid scale. The coarse velocity transport also dissipates energy numerically. Unresolved kinetic energy leaves the mechanical model without being converted to a measurable temperature change.

The surrounding atmosphere and offshore spectrum supply boundary velocity. Small volumes fade back into that reservoir and can lose history when replaced. Freely moving solids receive air drag. Only resolved fixed obstacles and surface heights supply the air boundary. The 1 m gas transport and near-field heat exchange cannot resolve narrow barriers or airtight seals. Sealed pressure chambers track thermodynamic inventories without an internal velocity field. A flame has a finite reaction lifetime and source rise velocity. Smoke persists in the same air after the flame cools.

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
