# Physics and materials backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Design a camera-independent simulation LOD experiment for repeating machinery and transported material.

Keep the original interaction geometry. Changing the view must preserve world evolution. Verify contact, conservation and wake-up behavior before adopting any shortcut.

## Evidence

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

Queued December 9. Upgrade the existing combustion and plume system. Couple flame shape and flicker to fuel release, oxygen, moisture, buoyancy and gusts. Sample luminous regions across the changing flame volume to cast moving soft shadows through nearby branches and smoke. Match emitted light, reflections and glow to the same evolving fire. Keep heat and fuel independent of rendering quality.

Track hot embers from detachment through wind transport, cooling, landing and possible secondary ignition. Debit fuel and heat once. Compare calm and windy burns, wet and dry fuel, extinction and [lightning ignition](../environment/BACKLOG.md#lightning). Use [measured heat release, video and ember distributions](SOURCES.md#2026-12-09) to check timing, flame height, flicker and transport. Record fuel differences before applying laboratory data to dune vegetation. Measure shadow stability and cost in the full beach scene.
