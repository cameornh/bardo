# Shelter on Shell Island

December 18, 2026 · [Ecology backlog](BACKLOG.md) · [Geometry checks](../../tests/studio-shelter-clearance.test.js)

## Try it on the beach

Press **Play** in Shell Island Beach. In **Transect view**, choose **Imagined animals → Occupied rock**. Lift the stone from above. **Find wildlife** cycles through the other occupied rocks in the active area. The camera finds existing residents. Lifting a stone never creates an animal.

To make cover, bridge two supports with a low slab or a piece of driftwood near a foraging animal. Leave a route in along the sand. A gap of about 5–8 cm above dry ground works for all three at their usual sizes. A lower slit may admit only the worm. Try closing the entrance, raising the roof a few centimetres or opening a passage under a sand arch. Fork crabs tolerate shallow flooding. Petal mites and driftwood worms seek higher ground sooner.

[Occupied](../../tests/results/shell-island-shelter/covered.webp) · [Lifted](../../tests/results/shell-island-shelter/lifted.webp) · [After 0.6 seconds](../../tests/results/shell-island-shelter/escaped.webp) · [Preview test](../../tests/studio-shelter.html)

## Live behavior

- Some coquina slabs rest at an angle. On first opening a sector, the simulation places a share of its existing residents under reachable stone rims. Feeding, escape and local competition can change occupancy. A broad grip above a hidden animal leaves it on the ground. A direct grab still works through an opening.
- The [search](../../src/asset-studio/animal-shelter.js) covers 68 cm for a worm, 1.1 m for a mite and 1.8 m for a crab. A direct approach or a short detour must pass [floor, body and ceiling checks](../../src/asset-studio/shelter-geometry.js). These are tuned values for imagined species. The test uses the underside of the clipped rock, timber surfaces, solid colliders or the volume of deposited sand. A cover object needs no special designation.
- The resident checks the gap as the roof shifts or the tide rises. It runs out on foot, trying alternate headings if obstructed. The animal keeps its identity. Loaded saves include the resident's shelter, approach or escape. Free animals still use regional estimates when away.
- [Eight numerical checks](../../tests/studio-animal-shelter.test.js) include a 4 cm lift, two animals sharing a roof, a blocked path, a moving stone with no display tile, and the same escape in the wildlife worker and local simulation. On seed 2187 a CPU probe with 18 eligible residents took about 0.34 ms median and 0.54 ms at the 95th percentile for shelter setup and decisions over 160 updates after warmup. This excludes rendering, transmitting geometry and the rest of physics.

## Clearance experiments

These earlier measurements use generated shapes at full detail. They describe fit at a particular opening, with no estimate of the abundance of natural shelters.

- **Rock.** On seed 2187, tile (−4, −2), the largest loose coquina cobble was about 28 cm long. Its underside crossed the original sand surface. With a flat test floor 19 mm below the centre of the underside, a driftwood worm could pass and a Fork crab could not. A 43 mm gap admitted both. Adding a sand ridge across the 19 mm approach blocked the worm even though the centre was still clear. The test sweeps a resting body along one route. A mobile animal could seek another route around a partial obstruction.
- **Empty hobbleshell.** Across four forms at adult reference length, the projected inner openings span roughly 19–50 mm. The recess from the lip to the back surface is only 7–17 mm. A petal mite fits through some openings. A 26 mm worm fits across all four but would have to bend or remain partly outside. The adult Fork crab is too wide. First build an actual hollow chamber with a continuous mouth, then check how much space remains after the case rolls or fills with sediment. A resting hobbleshell already has an occupant.
- **Sponge.** The current surface pores are shading. [Florida Sea Grant](SOURCES.md#2026-12-18) describes small crustaceans and worms in sponge canals. Model a few connected passages in sufficiently large living lobes. Test a submerged isopod or small worm against the narrowest passage, water exchange and oxygen demand. A dark surface spot provides no interior volume.

## Further work

- Test narrower bends, longer routes and predator reach from several directions. Currently the skipper skips sheltered prey when choosing a meal. Evaluate visibility through the opening and how far inside the predator can reach. Include turning clearance and body flexion.
- Test prolonged entrapment after burial and the effects of oxygen, moisture, food, stress and changing tides. Retain confined individuals relative to moving interiors. Track attachment separately from standing on the floor.
- Once there are real chambers, test a rolling hobbleshell, sediment filling the mouth, competition with hermits and water exchange in sponge canals. Compare wildlife time and whole-beach physics at 200% detail before expanding to more species.
