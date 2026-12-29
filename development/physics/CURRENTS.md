# Vortices and local currents

[Physics backlog](BACKLOG.md) · [Water sections](../../tools/asset-studio/wake-section.html) · [Flow past a cylinder](../../tools/asset-studio/current-section.html)

In the cylinder comparison, leave Reynolds number at **100**. A single small transverse disturbance passes the cylinder. With steady inflow, the two shear layers behind it roll up and shed alternating vortices. The white marker measures transverse velocity two diameters downstream of the centre. Switch to **20** to increase viscosity fivefold or remove the cylinder to see the disturbance decay. The colours show the signed curl of the computed velocity. Neither the side nor the frequency of the next vortex is supplied to the simulation.

## What each fluid resolves

| Domain | Momentum and coupling | Resolution and limits |
| --- | --- | --- |
| [Air](../../src/asset-studio/air-current.js) | Hot gas rises, colder gas sinks and pressure redirects flow around terrain and fixed solid samples. The carrier moves heat, moisture, smoke, vapour and oxygen deficit. It also affects fire spread, glowing fragments, ash, spray and aerodynamic loads. | Up to two 8 × 12 × 8 volumes chosen from thermal activity and fixed obstructions in wind. Grid spacing is 25, 50 or 100 cm according to wind speed. The surrounding air updates at 8 Hz on 1 m cells. A burning beach resolves the strongest plume on a 7 × 11 × 7 grid at 40 Hz with adaptive substeps. |
| [Sealed chambers](../../src/asset-studio/chamber-flow.js) | Gas carries heat, air, steam, fuel, oxygen and combustion products. A separate [liquid roll](../../src/asset-studio/bath-flow.js) exchanges heat with the walls and the adjacent gas. The local mixture controls oxidation, condensation and discharge. | Up to 8 cells along the longest dimension, minimum 3 mm spacing. One thermodynamic pressure and one liquid level per compartment. |
| [Shore and submerged contacts](WAKES.md) | Both horizontal discharge components persist and move across wet faces. Overlapping divergence-free modes carry vertical circulation and get swept by waves, discharge and each other. Immersed contacts return impulse. Foam, wrack, stones, driftwood and grains sample the changed velocity. | 12.5 cm columns and 6.25 cm wake spacing at shoreline cadence. A single free surface remains. Thin films have no vertical rolls. |
| [Mobile deposits](../../src/asset-studio/shallow-current.js) | Both horizontal momentum components travel with the same volume transfers that move mass and enthalpy. Falling parcels bring horizontal momentum. Immersed solids can stir neighbouring cells and receive the reaction torque. Gravity, bed drag, air shear and viscosity change the flow. | 20 cm columns at 20 Hz. One mean velocity per material and column. Bound film and frozen material resist flow. At overlapping beds, the locally deepest layer receives the drag impulse. |
| [Loose parcels](../../src/asset-studio/loose-matter.js) and [gels](../../src/asset-studio/island-shore/gel-cohesion.js) | Central pressure and viscous impulses between nearby liquid parcels conserve pair linear and angular momentum. In a cohesive gel the viscous contribution acts through strain in the surviving elastic links. | Motion depends on parcel spacing, neighbouring parcels in the same group and remaining connections. Intact gels can turn and deform while resisting internal circulation. |

All of these updates run on the CPU alongside existing contact and material state. The small simulation volumes require pressure exchanges between substeps and immediate point samples. The GPU continues drawing the plume and performing the existing beach surface work. Physics detail is independent of the camera.

### Pressure, mixing and boundaries

The [air grid](../../src/asset-studio/current-grid.js) stores velocities on faces and pressure impulses in cells. Each pair of neighbouring momentum volumes shares a flux. A red-black pressure solve corrects the tentative velocities toward zero divergence. A moving eddy can reverse flow through an exit. Incoming fluid then takes its momentum from the exterior. Extrapolating the reversed jet upstream repeatedly amplified it during a gust over a sloping dune. A [regression test](../../tests/studio-currents.test.js) exercises that geometry.

The [shared stress law](../../src/asset-studio/flow-stress.js) adds kinematic viscosity equal to (0.12 × spacing)² times the magnitude of local strain. Each discretization uses the derivatives it can resolve. Rigid rotation contributes no strain in the full tensor. This is an estimate of mixing below the grid scale. The coarse velocity transport also dissipates energy numerically. Unresolved kinetic energy leaves the mechanical model without being converted to a measurable temperature change.

The surrounding atmosphere and offshore spectrum supply boundary velocity. Small air volumes fade back into that reservoir at the edges and retain motion in the overlap when they move. Freely moving solids receive air drag. Only resolved fixed obstacles and surface heights supply the air boundary. The 1 m gas transport and near-field heat exchange cannot resolve narrow barriers or airtight seals. The open beach flame has a finite reaction lifetime and source rise velocity. Smoke persists in the same air after the flame cools.

### Moving air and fire

December 27, 2026 · [Grid transfer](../../src/asset-studio/current-remap.js) · [Numerical checks](../../tests/studio-current-handoff.test.js) · [Measurement script](../../tools/asset-studio/bench-air-currents.mjs)

Run `node tools/asset-studio/bench-air-currents.mjs` to reproduce the CPU checks below. The optional argument sets the number of seconds for each fire run. The small pressure grids exchange state with the material simulation between steps. These measurements exclude drawing, beach generation, weather and other physics.

**Moving a grid.** The two outdoor air volumes first keep their existing sources, then match replacements to unused volumes by shared space. Each old grid supplies at most one replacement. For each velocity component, intersect the old and new staggered volumes in world space, including half cells at open exits. Mix the velocity relative to the surrounding wind by volume at constant reference density. Newly exposed space starts with the wind deflected by the new obstacles. Inlets prescribe inflow and fixed walls take the blocked normal impulse. Solve pressure again before sampling. A closed roll moved by two whole cells retains its kinetic energy. Fractional shifts and changes of spacing smooth it. Circulation leaving the local grids returns to the prescribed atmosphere with no regional momentum or heat recovery.

At 6 m/s, a passive tracer selected a 50 cm grid beside a fixed 90 cm diameter cylinder. After two seconds the grid moved 2 m downstream. Across 812 shared internal faces, the RMS change was **0.69 m/s** against **1.98 m/s** for a fresh solve with the same boundaries. RMS speed relative to the wind fell from 1.87 to 1.51 m/s. The earlier implementation at `31817fb` restarted the flow and went from 1.54 to 0.82 m/s. The changed outlet condition also affects the wake before the move.

**Moving a fire.** Each old cell hands off its joules and kilograms of soot in proportion to the volume covered by new fluid cells. Uncovered and blocked shares return to the metre air grid at the donor location. Gas that cannot enter a full outer grid leaves the resolved system. Partly emitted sources keep their original surface location, area, remaining amount and release time. If they no longer fit, the balance goes to the outer air. In the refinement control, a new edge excludes a quarter of an 800 J cell and a solid excludes another eighth. The new fine grid keeps 500 J and 50 mg of soot. The surrounding air gets 300 J and 30 mg. Moving to a separate fire or dousing returns the rest once.

**Sustained cost.** Three 1.2 kg wood samples started at 800 K in 1.35 m/s wind beside a fixed bank. In the moving run the largest travelled 1.4 m either side of centre every four seconds. All three burned for the full 120 s. The strongest plume changed grids 448 times. Across all updates, the maximum discrepancy between fine inputs and stored, pending, transferred and exported quantities stayed below 0.1 µJ and 10⁻¹⁵ kg. This checks the local transfer budget before regional ventilation. There is still only one fine fire grid.

| Wood sources | Previous median / p95, ms | Current median / p95, ms |
| --- | ---: | ---: |
| One stationary | 3.78 / 4.74 | 4.42 / 5.85 |
| Three stationary | 3.80 / 4.92 | 4.61 / 5.63 |
| Three with one moving | 5.46 / 7.13 | 5.66 / 6.97 |

Each row measures 944 material updates of 125 ms after two seconds of warm-up on x86-64, Node 22.22.2. The same script ran against the three solver files from `31817fb`. Timings include air, surface reactions and plume particles. The paths evolve differently. For example the two outdoor volumes overlapped for 33.38 s in the moving run and 16.25 s previously. These timings do not isolate the cost of a single transfer.

In the [live dune fire](../../tests/studio-dune-fire.html) at 200% LOD, the light wind trial reached 29.25 kW and the crosswind trial reached 28.76 kW. Both dropped to zero flame power after dousing. The light wind run still had trace smoke and a fine grid four seconds later. In crosswind the grid had retired by six seconds after dousing.

### Gusts through gaps

On the live outdoor grids the open edges now advect normal velocity by the distance travelled during each step. Incoming flow samples the exterior. Tangential transport uses both adjacent normal faces. The time step bounds the larger of total incoming and outgoing volume per cell. Exact quarter turns keep zero crosswind components so a rounding error cannot turn an open boundary into a prescribed inlet.

Two 50 cm thick walls span the 3 m height of a 25 cm grid. A three-second gust ramps from 1 to 3 m/s and back. The table gives the peak area-averaged speed and signed flow through the centre plane. The measurement window stays 50 cm wide when walls are removed.

| Opening | Mean speed at peak, m/s | Volume flow, m³/s |
| --- | ---: | ---: |
| 1 m | 3.22 | 9.67 |
| 50 cm | 3.57 | 5.36 |
| 50 cm, one wall removed | 3.14 | 4.71 |
| Both removed | 3.00 | 4.50 |
| 50 cm, reversed wind | −3.58 | −5.37 |
| 50 cm, still air | 0 | 0 |

Narrowing the opening accelerates the air passing through it while more air escapes elsewhere. No flow crossed the solid cells. A quarter turn preserved the peak to within 0.001 m/s. Splitting each 125 ms update into eight equal intervals changed the peak from 3.572 to 3.569 m/s. The earlier grid gave 7.169 and 7.932 m/s respectively. This checks response to time subdivision. The two-cell gap remains a coarse spatial approximation.

### Plume entrainment

In still air over a floor, release 20 mg/s of tracer with either 3 kW or zero heating on the same 10 cm fire grid. Measure the last two of four seconds. At each height sum incoming side flux from the floor up and measure upward flow across the horizontal section. Concentration is weighted by upward volume flux. The oxygen column uses the concentration available in the surrounding air at each inlet.

| Height | Side inflow, L/s | Upward flow, L/s | Tracer, mg/m³ | Available oxygen, g/s |
| ---: | ---: | ---: | ---: | ---: |
| 20 cm | 38.1 | 44.9 | 441 | 10.5 |
| 50 cm | 75.9 | 77.5 | 256 | 20.9 |
| 80 cm | 106.2 | 107.2 | 193 | 29.2 |

Some air also descends through each section. Including that return flow and side outflow, the volume imbalance stayed below 0.00005 L/s. The unheated control had no updraft or side intake. Halving ambient oxygen halved the available supply at unchanged heat input. This diagnostic measures oxygen available across the boundary. The outdoor surface reaction still spends oxygen from metre cells. The fine grid carries heat and soot and cannot predict local oxygen starvation.

## Fire and sealed vessels

[Burner](../../tests/studio-fire-flow.html) · [Sealed vessel](../../tests/studio-fire-flow.html?mode=vessel) · [Transport](../../src/asset-studio/gas-transport.js)

The two views share face velocities from the pressure projection. Each substep moves the same bounded donor volume for all species and sensible energy. Every internal transfer is subtracted upstream and added downstream. Diffusion uses the resolved viscosity and strain closure with a common effective Prandtl and Schmidt number of 0.72. This dissipates small-scale detail. The flow is low Mach and the mass and heat ledgers do not include the energy of the velocity fluctuations.

### Burner comparison

The isolated [burner](../../src/fire-flow/model.js) has 26 × 26 × 6 cells at 5 cm spacing. Transparent front and back walls are impermeable. Side vents admit wind and the roof can exhaust or entrain air. Closing the vents shuts the faces without deleting their inventories. Choose the shelf, two baffles or no obstacle before a run. Change the fuel rate or wind during a run. The arrows sample the middle layer. The temperature and oxygen views show the same section. The fire view integrates through the whole depth.

A 450 g reservoir supplies fuel vapour. Ignition adds measured heat to the exposed port cells. The [one-step reaction](../../src/fire-flow/reaction.js) requires fuel, heat and oxygen. The fraction reacting grows through a 475–720 K transition with a 70 ms hot time constant. A 4.3% soot residue leaves the remaining fuel to release 17 MJ/kg, spending oxygen at the existing 13.1 MJ/kg of oxygen. These are experiment parameters. Wall transfer and estimated radiation remove heat. Suspended soot survives a cold reaction zone. The projected Gaussian samples subdivide each cell’s optical weight and follow its velocity. Their count has no effect on combustion. This experiment assumes constant reference heat capacity per volume, ignores combustion expansion and uses ambient cooling surfaces. Shell Island uses the same flow and scalar transport with its own fuel sources. The isolated burner has fixed walls.

In the [numerical checks](../../tests/studio-fire-flow.test.js) at 1.33 s with no wind, 55.7% of the airborne soot was above 60 cm without the shelf and 0.86% with it. A ±0.75 m/s crosswind reversed the horizontal displacement of the smoke. A cold chamber sealed on all sides remained stationary in wind.

Run `node tools/asset-studio/bench-fire-flow.mjs` for the matched 36 s comparison at 4 g/s and 0.10 m/s wind. On the Intel i9-8950HK with Node 22.22.2, the largest absolute balance residuals were below 10⁻¹⁵ kg for the tracked species together and 8 × 10⁻⁸ J for heat, including exchanges at the openings.

| Opening | Final heat release | Oxygen relative to fresh fill | Suspended soot | CPU ms per 48 Hz tick, median / p95 |
| --- | ---: | ---: | ---: | ---: |
| Closed | 0 kW | 6.0% | 4.31 g | 12.0 / 15.0 |
| Two thirds | 63.5 kW | 76.7% | 1.06 g | 12.6 / 15.2 |

Flow and pressure run on the CPU. The page checks WebGPU reaction and heat loss against the CPU over a range of conditions, times both including readback and selects the faster path. A failed readback completes the same tick on the CPU. Local muted Chrome on the Radeon Pro 560X returned maximum cell differences of 3.46 × 10⁻¹² kg and 4.42 × 10⁻⁵ J. In the 1120 × 860 preview, the automatic CPU path showed 24 FPS at 0.94× physics in the default burner. A later manual WebGPU check read 16 FPS at 0.69×. These are individual preview samples during different flows. They are separate from the CPU timing table and do not measure beach performance.

### Live chamber circulation

The [pressure solver](../../src/asset-studio/vessel-pressure.js) can also discover a dry chamber from a wall more than 1 K above or below ambient. A local grid occupies the gas above the free surface, following the collider frame with gravity expressed in its axes. A thin divider crossed between centres blocks the coarse connection. The original geometric partition still controls exact gas volume, pressure work and throat area. Local heat exchange uses samples across each wall. Vapour released above the liquid enters beside its source. Submerged boiling supplies the gas at the point where a bubble reaches the surface. Cold faces collect locally available vapour and its phase energy. An opening draws from its upstream cell first, entraining the remaining mixture for withdrawals exceeding half that cell’s mass in a step. Incoming gas enters beside the opening.

In the [chamber checks](../../tests/studio-chamber-flow.test.js), heating one side of a closed 16 cm cube drives a return flow along the opposite wall. A rotated copy circulates too. Removing gravity removes the roll. Other cases check steam travel, condensation, local discharge, a 2 mm fin across a 20 mm grid and conservation at impermeable walls. The interactive view uses this same solver with five walls held at 20 °C and one adjustable thermal reservoir.

[Heat the water](../../tests/studio-vessel-section.html) in a 16 cm chamber and switch which wall is held hot. The 2 cm cells share the wall frame. Above and below the level they have separate velocities, with no through-flow. At each wetted wall the bath exchanges heat through half a liquid cell. Adjacent gas and liquid exchange equal and opposite heat across the projected surface area. Thermal expansion drives buoyancy against gravity. The liquid uses an effective thermal diffusivity, expansion and viscosity for one miscible fill. Nearly frozen and highly viscous fills conduct without a resolved roll. Parcels retain their mass, position, enthalpy and phase plateaus. Grid temperatures retain internal deviations around parcel means. A change of partition [remaps those deviations](#chamber-splits-and-reunion) onto the new liquid cells. The moving surface determines which cells carry gas or liquid. The bath still assumes one miscible fill.

[Heat enclosed fuel](../../tests/studio-vessel-section.html?mode=fuel) and repeat with [the initial oxygen spent](../../tests/studio-vessel-section.html?mode=fuel&air=spent). Char takes oxygen from the cells touching the solid. Released vapour can travel before igniting. Fuel energy and ignition threshold come from the source material, including a boiling combustible liquid. [Oxidation](../../src/asset-studio/gas-combustion.js) uses the burner's thermal activation law, oxygen cost and soot fraction. Soot cools radiatively to adjacent walls. Oxygen and fuel are tracked fractions of the existing inventories. Products retain their parent gas constants and heat capacities. Chemical energy remaining on soot and unburned exhaust is accounted separately. Outside the chamber, escaped vapour joins the ambient tracer and cannot reignite as a resolved mixture. A solid site also exposed to outdoor air uses exterior combustion. Heat can still cross that wall.

[Conservation and control tests](../../tests/studio-chamber-reactions.test.js) check side heating after rotation, heat exchange with gravity removed, flammable and inert vapours, boiling oil, enclosed wood with and without oxygen, an outside wall, a hot block and loose grain, split and reunited reacting volumes and reversed flow through a 6 mm square opening. They check heat, fuel, oxygen and mass, including transfers to the walls, residual soot energy and flow through openings.

#### Boiling, slosh and ignition

[Move and heat a chamber](../../tests/studio-vessel-motion.html) · [Ignite the gas](../../tests/studio-vessel-motion.html?mode=gas&size=3) · [Numerical checks](../../tests/studio-vessel-motion.test.js)

* [Submerged boiling](../../src/asset-studio/boiling-bubbles.js) spends parcel mass and enthalpy. Entrained gas displaces liquid and contributes to compression. A bubble moves with the local current plus buoyant slip against viscous and inertial drag. Its radius responds to pressure and depth. The path must stay within the cavity. Upon surfacing its inventory enters the gas. Cold water can recover condensed steam and heat in compatible free drops. Each pocket admits up to 96 individual packets before pooling fresh vapour with the nearest packet of the same material. At capacity a new substance without a compatible packet goes directly to the gas. This approximation omits bubble breakup and interactions between bubbles.
* [Free surface](../../src/asset-studio/vessel-surface.js) motion uses two damped gravity modes driven by the acceleration of the confining walls. Width, depth, gravity and viscosity set the response. Fitting a plane through the clipped voids preserves the displaced volume while changing which ports flood and how much pressure acts on each wall. The fitted slope stops at 45°. Breaking waves, overturning and immiscible layers are unresolved. Constant velocity after initialization and zero gravity are controls.
* [Reactive transport](../../src/asset-studio/combustion-front.js) subdivides active gas cells two to four times per axis. Momentum and pressure stay on the circulation grid. Interpolated face speeds carry mass, oxygen, fuel, soot and heat once on the finer grid. The 16 cm chamber normally uses 20 mm flow cells and 10 mm reactive cells. Ignition beside a hot wall propagates across the gas. Cold and oxygen-free controls extinguish that mechanism. The live CPU solver chooses refinement around a target of 5,000 active cells and returns to the coarse grid below 0.05 K of available heat.
* The [partition test](../../tests/studio-vessel-motion.test.js) inserts a divider across the old centroid, then removes it. Each bubble stays accounted for once and the energy difference matches pressure work. Opening a chamber before a volatile bubble rises carries its unspent chemical energy into the exhaust ledger. The [remap](#chamber-splits-and-reunion) carries local gradients and circulation between grids. Coarsening or changing the fill mask can still blur them. Unresolved slivers use lumped exchange. Gas pressure remains uniform for wall loads. Narrow jets, microscopic reaction sheets and compressible flame fronts remain unresolved. Outdoor fire retains its separate flow grid.

### Chamber splits and reunion

December 26, 2026 · [Layer transfer](../../src/asset-studio/chamber-remap.js) · [Numerical controls](../../tests/studio-chamber-remap.test.js) · [Live beach measurements](../performance/HISTORY.md#heated-vessel-comparison)

A partition used to split every gas constituent and sensible heat in the same proportion as the available volume. That instantly mixed even a vapour patch far from the new wall. The exact overlap and parcel displacement still determine how much free volume each side receives. Circulation cells now fill those shares in order of distance to the receiving space relative to its nearest competitor. Cells at a cut can contribute fractions. The same fractions carry air, steam, other vapours, oxygen, fuel, soot and energy. Phase energy follows its carrier. Bubble packets retain their own positions.

On reunion or a change in grid dimensions, the solver distributes each old cell over overlapping fluid cells in wall coordinates. Displaced samples go to the nearest receiving cell. A newly uncovered gap borrows a fraction of the closest old sample. The gas ledger accounts for compression work once and the liquid temperature field is centred on the actual parcel enthalpies. Relative velocities transfer through the same volumes, followed by projection onto the new open faces. Interpolation and projection can dissipate motion. Transferred kinetic energy is bounded using the circulation model’s constant density. The flow is still a local low-speed approximation with uniform compartment pressure. It does not apply resolved eddy stresses to rigid walls or turn numerical damping into heat.

In a 16 cm chamber with one warm wall, a 30 mg release of combustible vapour on the left used to divide 15 mg to each side. The source side now retains the full 30 mg when the centre divider goes in. Repeated openings allow transport again. Tests cover two orientations, a three-way split of uniform gas, wet compartments, finite positive heat capacity, no flow through closed faces, and a 0.4 mm lid movement that changes the circulation grid from eight rows to seven without changing the pressure partition. Moving an edited wall before the rigid step now updates the collider before caching its pressure geometry. A 6 mm stroke in a 16 cm square bore displaced 153.6 mL in that same pressure step.

The handoff resolves circulation cells, up to eight along the longest side with a 3 mm minimum. Fine reaction cells are gathered before a partition change. Detail below the circulation scale, thin moving fill masks and large simultaneous wall changes can still mix. A replacement wall frame reprojects centres and velocities and [clips oblique cells](#moving-liquid-and-angled-partitions). Fully unresolved compartments use their bulk inventory.

### Moving liquid and angled partitions

December 29, 2026 · [Fill tests](../../tests/studio-chamber-sweep.test.js) · [Partition tests](../../tests/studio-chamber-overlap.test.js) · [CPU comparison](../../tools/asset-studio/bench-chamber-transfer.mjs)

When liquid covered a gas cell, the old solver filled newly exposed cells from the chamber mean and scaled the remaining quantities independently. A warm patch could cross the vessel in one step, leaving gas colder than either fluid. The [displacement calculation](../../src/asset-studio/chamber-sweep.js) now finds the smallest sum of squared volume transfers along faces open before or after the change. Each connected part keeps its own inventory. If an entire part appears or vanishes below grid resolution, it exchanges with the nearest sample inside the same pressure compartment. A completely unresolved phase retains its bulk state.

The same fractions carry the gas constituents, reaction inventories, sensible heat and each half of a velocity face. Liquid samples carry their temperatures, reconciled with the actual parcel enthalpies. A change in fill updates both fields before another port samples them. The pressure solver accounts for compression work once. Closing faces and projecting velocities can remove motion. The transfer caps kinetic energy at constant density when the occupied cells change. It adds no second impulse to the walls and does not recover numerical losses as heat.

* In a 16 cm cube with 2 cm cells, add 10 mg of steam and 30 mg of oil vapour at 380 K near the left wall. Alternate the surface slope between −0.31 and level without stepping heat or flow. Previously the whole 30 mg appeared on the right at the first tilt and the minimum temperature fell to 246.42 K. Now none crosses on the first tilt or return and the minimum stays at 293.15 K. The peak falls from 367.28 to 361.24 K on the first tilt. After 24 abrupt changes 1.44 mg has crossed through numerical mixing. Total oil error remained below 2 × 10⁻²⁰ kg over 288 changes. A −0.04 slope leaves the occupied cells and the patch unchanged.
* With both fluids initially at 293.15 K, brake and reverse the vessel over 96 steps at 120 Hz. The old minimum was 231.94 K. The new range was 293.149869–293.150021 K and the largest imbalance across gas, fuel, liquid, walls and pressure work was 4.66 × 10⁻⁹ J. Separate checks mirror and rotate the patch, change the amount of liquid, remove and restore the headspace, and isolate two gas volumes above one bath.
* Replace the floor, turn the chamber ±45° and insert an 8 mm divider through the old centre. Assigning the entire old box by its centre previously exhausted 4.93 g of trapped air. [Clipping the boxes](../../src/asset-studio/chamber-overlap.js) gives each side 38.921% geometric overlap with the old cube. The closed vessel keeps all its gas, with the 30 mg patch on its original side. Removing the lid vents it. A separate solid clipping calculation agreed within 10⁻¹² m³ on 4,000 intersections across 500 rotations. These volumes describe the pressure boxes and circulation cells. Liquid parcels still choose a compartment by position.

Run `node tools/asset-studio/bench-chamber-transfer.mjs`. Three paired runs against `2f77fb7` on a MacBook Pro, Intel i9-8950HK, Node 22.22.2. Times are the middle of three medians and of three 95th percentiles in ms per step. Transfers exclude 48 warm-up changes. Driving includes startup. No rendering or beach simulation.

| CPU work | Steps per run | Previous median / p95 | Revised median / p95 |
| --- | ---: | ---: | ---: |
| Change occupied cells | 240 | 0.856 / 1.969 | 1.666 / 3.146 |
| Keep occupied cells | 240 | 0.482 / 1.360 | 0.426 / 0.948 |
| Drive the vessel | 96 | 14.916 / 27.804 | 13.378 / 29.418 |

An early version took 21.2 ms per driven step. The solver now reuses the list of connected faces within a displacement solve and skips pressure iterations when pressure and every divergence are already zero on a fresh grid. Drive times overlap between versions and exceed the 8.33 ms real-time budget on this machine. The added cost of changing both fluid grids and mixing below the circulation scale remain open.

### Shell Island fire

[Run the paired dune fire](../../tests/studio-dune-fire.html?fire=flow&hour=17.6&wind=1.35) · [Crosswind](../../tests/studio-dune-fire.html?fire=flow&hour=14&wind=6&heading=90) · [Numerical controls](../../tests/studio-fire-current.test.js)

Start the fire and use the link at the top to repeat it with the other solver. The comparison uses seed 2187, the same sea oat, a 900 kJ/kg pulse, the same camera and 200% LOD. Use **Douse patch** to compare decay. On the live beach the new path is the default. Append `&fire=legacy` to the beach URL to compare the previous plume.

**Decision.** Use the burner's bounded gas transport and pressure projection near the strongest plume. Keep the existing surface reactions, fuel consumption, char, spectral emission, ember transport and ash. The isolated burner costs about 600 ms of CPU time per simulated second at 48 Hz before any beach work. Its fixed reservoir and wall conditions also differ from an outdoor fuel bed.

The [local volume](../../src/asset-studio/fire-current.js) receives the convective heat and smoke already produced by the surface reaction. Buoyancy drives the air, the surrounding wind sets its boundary velocity and pressure redirects motion around solid samples. Air near a cooler surface transfers heat to it. A blocked path cuts off direct radiation. Smoke and luminous tracers follow the local flow, with a residual launch velocity for the unresolved jet. They spend no additional fuel. Exiting heat and smoke pass to the surrounding air, including pending material when the volume moves or retires. The outer air's active-cell limit still applies. Its unallocated outflow leaves the simulated domain.

The CPU steps 7 × 11 × 7 cells at 40 Hz with shorter steps when needed. Spacing follows source area and wind speed with a 5.5 cm minimum. Terrain, water and fixed colliders define the blocked cells. Moving obstacles, thin leaves and gaps smaller than one cell can be missed. Other fires and oxygen availability use the existing coarser air system. The GPU draws the Gaussian samples. The camera cannot choose the fire receiving the volume.

The shelf control blocks the rising heat, cuts off direct sight and keeps a tracer from crossing the slab. A cool probe above the slab receives convective heat only after the slab is removed. Reversing the wind reverses soot drift. Clearing visible particles leaves the physical fuel and heat totals unchanged.

**CPU measurements.** Run `node tools/asset-studio/bench-dune-fire.mjs` for one wood source with surrounding currents and plume particles, without rendering. These are median and 95th percentile milliseconds per 125 ms of simulation after 20 warm-up updates and 80 measured updates on the same Intel machine. At 1.35 m/s an earlier 9 × 13 × 9 volume took 11.81 ms per update. The smaller volume and grouped transfers to the outside air reduced that cost. The table is the final run. At 1.35 and 6 m/s a separate run measured 4.08 and 4.90 ms with the previous fire and 7.36 and 9.73 ms with local flow.

| Wind in m/s | Previous ms, median / p95 | Local flow ms, median / p95 | Mean release in kW, previous / local |
| ---: | ---: | ---: | ---: |
| 0 | 3.56 / 6.19 | 7.90 / 9.84 | 27.38 / 27.37 |
| 1.35 | 4.98 / 6.31 | 8.76 / 11.37 | 27.44 / 27.44 |
| 6 | 5.87 / 6.99 | 11.44 / 12.92 | 27.52 / 27.52 |
| 20 | 7.58 / 8.93 | 10.51 / 12.14 | 27.61 / 27.61 |

**Whole scene.** In muted Chrome at 960 × 706, the running average starts after 0.5 simulated seconds and ends just before dousing at about 5.2 seconds. Each row is a fresh pair of beach loads. The second and third crosswind pairs reverse the order of the preceding pair. Gusts continue through each run. Screenshots and scene warm-up affect timings.

| Conditions | First run in pair | Previous FPS / physics | Local flow FPS / physics |
| --- | --- | ---: | ---: |
| Dusk, 1.35 m/s | Previous | 13.7 / 0.35× | 13.8 / 0.35× |
| Dusk, 1.35 m/s | Local flow | 13.9 / 0.36× | 13.9 / 0.35× |
| Crosswind, 6 m/s | Local flow | 10.8 / 0.26× | 12.2 / 0.30× |
| Crosswind, 6 m/s | Previous | 11.7 / 0.30× | 11.6 / 0.22× |
| Crosswind, 6 m/s | Local flow | 10.8 / 0.22× | 12.0 / 0.29× |

Both paths measured about 29.25 kW at dusk and 28.74 kW in crosswind just before dousing. About 1.5 simulated seconds later both were down to 0.02 kW or less within rounding. Run-to-run spread is larger than the apparent whole-scene speed difference. Physics is well below real time in this view. The measured extra CPU cost justifies bounding the refinement to one volume.

**Visual comparison.** Captures include the live readings. Times differ by a few frames and the wind fluctuates during each run.

| Dusk in light wind, previous | Dusk in light wind, local flow |
| --- | --- |
| ![A broad flame and diffuse smoke among stems](fire-dusk-previous.png) | ![Separated flame tips and visible leaves behind the smoke](fire-dusk-local.png) |
| **Afternoon crosswind, previous** | **Afternoon crosswind, local flow** |
| ![A thick cloud obscures the left side of the grass](fire-wind-previous.png) | ![A thinner tongue and low band of smoke bend to the left](fire-wind-local.png) |

In light wind the bright core stays concentrated at the base and the tips are easier to distinguish. More of the background is visible through the smoke. In crosswind the new flame bends farther downwind with a distinct dark band underneath. The old version has a softer and fuller plume. The new one can look too thin in a gust, and the bright base still loses some detail behind the stems.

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
