# Physics and materials backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Design a camera-independent simulation LOD experiment for repeating machinery and transported material.

Keep the original interaction geometry. Changing the view must preserve world evolution. Verify contact, conservation and wake-up behavior before adopting any shortcut.

## Evidence

- [Shell Island Beach and its trial](SHORELINE.md#shell-island-shoreline-trial) · The original island now uses the first shoreline finish. Only the trial has the new interaction water, 3D capillary support and weathering, ripple lighting, stronger grip, animal resistance and storm cache fix. A controlled span kept 32.6 cm of clearance before sustained loading. Poured water travelled into another basin 120 m away in the transport test. The trial now reuses the released sand surface in hand and exchanges disturbances with the moving sea. [Timing](../../tests/studio-shore-timing.html?test=wetland-shore) caught a shell pose that disabled the worker on excavation. That fallback is fixed in the trial. Next, reduce the remaining first-draw hitch and decision cost, time repeated freehand digs at 200% LOD and stress many distant wet areas. Check obstacle reaction forces and calibrate erosion in real storm cycles. Keep the isolated beach unchanged.

- [Shoreline trial](SHORELINE.md#play-the-isolated-test) · The [isolated beach](../../tests/beach-shoreline.html) now checks grab/drop, all five scoop radii, pool retention and drainage, foam rejoining behind a rock, sediment, compaction, tracks, coatings, burial, shell and pebble transport, and failure of packed sand spans. The startup check includes a grip read during asynchronous diagnostic transfers. Six underwater grabs read fully wet after that fix. A 15 cm grab moved 7.07 L of sand and 0.96 L of pore water in the damp test. The 8 cm cut is 7.28–7.89 cm deep at 4 cm pitch, compared with a 3.3 mm median in the old terrain probe. The [five-drop arch](../../tests/beach-shoreline.html?erosion) now exercises wet adhesion, moisture exchange, exposed-face drying, wave scour into suspension and failure under load. Next, calibrate these rates and strength, couple offshore momentum and stone reaction forces, compare driftwood and stone, and measure the grab and structure reads, rapid edits and frame-time variance before extending the alternate island’s physics. Keep existing saves intact.

- [Drawn rods, coils, soft volumes and yielding sheets](DRAWN-RODS.md). The same rod solver handles authored curves and the branch and cord on the beach. The [loose driftwood trial](DRAWN-RODS.md#loose-driftwood-and-crumpled-sheets) checks two-way rigid contact, the 18 m force-limited hand, aiming through water to the seabed, mixed grabs of objects, deposited material, sand and water, releasable hair and sheet supports, and pressure-crumpled paper and foil through release and settling. Next, test very fast swept contact, two-way forces at authored root attachments and bundles with many mutually contacting strands. Check measured material properties before using the paper, foil or slime presets for quantitative predictions.

- [Contact, sand, fluids and fracture](HISTORY.md)
- [NeDO sheet and strand comparison](NEDO.md). Use topology and material properties for authored, spawned and formed objects. The Radeon trial showed better fabric layering at a substantial cost. Thin ribbon proxies need a validated bending and twist model before representing hair. The [XPBD layer contact follow-up](FABRIC-CONTACT.md) adds a reusable mesh solver and shared beach clock. At the beach budget, both solvers had zero sampled sheet crossings and under 1 mm of solid penetration. On the 560X machine, the two registered XPBD sheets and beach physics kept pace at 200% LOD across the four matched views (18.7–34.7 FPS). Repeat on the RTX 5070 Ti. Measure densely folded stacks, oblique sliding friction and mesh-size scaling before extending the performance result to garments.


## Proposed experiment · 2026-12-09

Detect repeated motion in a connected assembly, including contraptions the player builds. Start in observation mode alongside a full simulation. A repeated pose can hide a draining tank, slipping belt or weakening joint.

1. At a repeatable event such as a crank crossing a fixed angle in one direction, compare relative poses, linear and angular velocities, contacts, joint limits, external forcing phase and loads. Track absolute displacement and all inputs and outputs separately.
2. Confirm several cycles against withheld full steps. Estimate error and per-cycle changes in stored material, energy, wear and work. Skip only whole cycles up to the earliest input change, contact, threshold or error limit. Preserve phase and transfer every debit and credit once.
3. Invalidate on edits, new collisions or changed loads. Resume exact stepping from a verified state. Test a pendulum losing energy, a conveyor feeding a hopper that fills up, and an irregular tumbling assembly that must stay detailed.
4. Compare event order, drift, conservation, cost and deterministic replay across different camera routes. Reject savings that change downstream outcomes.

For larger systems, investigate adaptive scheduling, conservative spatial fields, grain and continuum exchange, probabilistic shoreline transport, wind-driven vegetation, wave packets and animal populations. Preserve individually significant objects and use shared fluxes across regions. Include long absences and the return to detailed simulation in each comparison.

## Material and interaction goals

- **Generalized material properties:** continuous wetness-dependent cohesion, adhesion, yielding, settling, drag and particulate emission rather than dry/wet behavior tiers. Previously wet sand retains some shape memory as it dries; stress can break unsupported structures. New materials should eventually be property variations, not new hardcoded behavior trees. Existing continuous sand work is a starting point, not a finished general material system.
- **Coupled air/water fields:** pressure, velocity, water/air temperature and air humidity, with debug views. Fields and experimental GPU coupling exist; broader external effects remain future work. Evaporation, condensation from humidity, heat-driven motion and clouds require a separate user-directed scope. Currently condensation is rain-generated surface water, not atmospheric phase change.

- **Objects/player:** carved terrain and cup-to-cup contacts, natural angular response with water damping, external forces on the player at restrained strength, reliable first-person fallback and floating with the eyes above water. Keep the preferred spontaneous large bubbles, at the requested smaller size.

- **Water-test fixtures:** ornate shiny multi-basin fountain, strong adjustable jets with mist/whitewater to their apex, coherent laminar pipe stream. Preserve snapshots; port additional fixtures to the shared live renderer only as a deliberate task.

## Fire

December 15. On [Shell Island Beach](../../tests/asset-studio.html?test=wetland&seed=2187), use **Test dune fire** near the lightning controls. This moves the orbit camera to an existing sea oat and applies 900 kJ/kg once. **Douse patch** adds water within two metres. Neither control changes ambient weather. The [Crosswind fire](../../tests/asset-studio.html?test=fire) example starts on Play. The [source list](SOURCES.md#2026-12-15) records observations and modeling choices.

- The live studio runs an 8 Hz material balance on the CPU. Gas release, char oxidation and oxygen consumed share a finite fuel inventory. Steam costs latent heat. Burning sites divide released energy among retained heat, air, nearby surfaces and escaping radiation. Budgets for detached char and its subsequent oxidation are separate. Lightning, heated objects and the dune test use the same reaction path.
- At 40 Hz, up to 72 physical firebrands follow drag, gravity and plume lift. Impacts can heat a surface, cool or quench. The 310 visual tracers have a separate random stream. The GPU projects their oriented Gaussian footprints and lights smoke using the environment. Up to two samples of the strongest local fire group feed the existing lights, water shading and shadow atlas. Smoke attenuates these lamps by a bulk estimate. The 12 nearest marked crowns show scorching. The [audio implementation](../audio/BACKLOG.md#fire) follows heat release.
- [Numerical checks](../../tests/studio-fire-dynamics.test.js) cover burnout, glow, oxygen limitation, dousing, dry and wet ember beds, wind, visual sample independence and a real [coastal lightning strike](../environment/BACKLOG.md#lightning). Applying 13.1 MJ/kg oxygen to FEWC522’s measured 4.336 kg loss and 1.193 kg/kg oxygen yield gives 67.76 MJ versus 66.1 ± 4.3 MJ. This checks the conversion factor only. The crib, pilot and peak time history were not simulated.
- In local headless Chrome, seed 2187, solar hour 18.7, wind control 1.35 m/s, 200% LOD, 697 × 490 internal pixels and physics running, three 4.8 s samples of the same 12.6 kW grass fire gave 41.0, 49.3 and 41.0 FPS with the shadow pass enabled, bypassed and enabled. Physics ran at 0.998–1.002×. The 95th percentile frame interval with shadows was 29 ms. The lower sample moved at most 2.4 cm per frame at the 95th percentile. Repeated paused draws held both lamp poses, colors and shadow origins fixed. Six GPU red-channel samples of a test splat matched the CPU covariance projection within 0.41 of one 8-bit code value.

Still open. Measure sea oat and wrack mass loss, flame height, flicker and lofted fragment distributions against timed burns. Pool-fire fits, a porous char yield, simplified cooling and density-scaled Douglas-fir dimensions are approximations. Check heat shielding behind walls, several distant fires competing for the light budget, smoke self-shadowing and persistent damage when a whole crown becomes separately movable parts. The current near-field transfer uses distances and exposure, with no intervening-solid visibility solve. Natural fuel is limited to 192 active sites. This is a local simulation, unsuitable for predicting wildfire spread or safety.
