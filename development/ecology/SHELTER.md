# Shelter on Shell Island

December 18, 2026 · [Ecology backlog](BACKLOG.md) · [Guide](../../tests/results/shell-island-field-guide/index.html)

## Try it on the beach

Press **Play** and choose **Transect view → Occupied shelters**. **Find wildlife** cycles through existing residents in the active area. The camera does not add an animal or force an encounter.

- **Occupied rock** frames a sheltered animal. Lift the stone from above. A broad grip on the roof leaves the resident on the ground. [Before](../../tests/results/shell-island-shelter/covered.webp) · [Raised](../../tests/results/shell-island-shelter/lifted.webp) · [After 0.6 seconds](../../tests/results/shell-island-shelter/escaped.webp)
- **Occupied hobbleshell** looks through the mouth of a dead animal's shell. Lift the case by the rim. The resident travels inside until it has a route out. A living hobbleshell with its legs withdrawn still occupies its own shell. [Beach hopper in a shell](../../tests/results/shell-island-shelter/shell.webp)
- **Occupied sponge** looks down an inhabited canal. The headlamp helps when looking for tiny invertebrates. The gallery images use it. [Grass isopod in a sponge](../../tests/results/shell-island-shelter/sponge.webp)

Bridge two supports near a forager with driftwood or a low slab. Leave a route in along the sand. A 5–8 cm gap above dry ground can shelter a Fork crab, petal mite or driftwood worm. Try a smaller gap for the worm. Underwater, try a submerged ledge near grass shrimp or small fish. Animals have to find the structure, reach it and fit under it. They can also be busy escaping, feeding or returning to a burrow.

## Who can use cover

The [movement and size profiles](../../src/asset-studio/shelter-traits.js) cover 36 animal types. Twenty-three can consider a cavity as well as a roof. Actual entry depends on individual size, including a carried shell, depth of water, occupancy and the available passage. A large adult may never fit an opening that admits a juvenile.

- On the strand and dunes, beach hoppers, three kinds of walking crab including the Fork crab, hermits, tiger beetles, petal mites, driftwood worms, hobbleshells, shingle skippers, racerunners, beach mice, wolf spiders, coachwhips, field crickets and coneheads can use cover.
- In the shallows and estuary, periwinkles, terrapins, blue and speckled swimming crabs, grass shrimp, small schooling fish, pinfish, sheepshead minnows, flounder, milk stars, tide nautiluses and blue veilfins can use cover.
- On the bottom, amphipods, isopods, grass ceriths, dwarf brittle stars, ribbon worms, clam worms, urchins and sea cucumbers can use cover.
- The shared search is for animals able to approach and stay at a solid surface. Dedicated sediment dwellers retain their digging behavior. A filter feeder attached to the bottom, a passive drifter, a flying adult or a passing offshore hunter has no new instruction to crawl beneath a slab. Specialized responses such as a mouse retreating to its own burrow take priority.

## How openings and attacks work

The [search](../../src/asset-studio/animal-shelter.js) checks [clearance](../../src/asset-studio/shelter-geometry.js) against stone undersides, timber, rigid bodies and sand arches. A short detour can go around a buried heel or support. Removal, displacement and flooding can make a resident bolt. The nearby animal's identity, hunger and handling history persist through the move.

Each [interior](../../src/asset-studio/refuge-interiors.js) uses two opposite rim patches and a recessed floor. A moving shell carries its entrance and interior axis with it. The two sponge growth forms have one or two separate canals. Both share a continuous outer wall in the [live view](../rendering/HISTORY.md#2026-12-18--animal-surfaces-and-sponge-canals). Separate contact samples still control clearance and entry. Their fine surface stippling serves only as texture. Residents compete for one place per opening. An existing animal may already occupy a suitable chamber when a habitat first loads. On the seed 2187 survey, seven beach hoppers occupied shells and five small seabed animals occupied sponge openings. Neither count is a population target.

The [entry and attack checks](../../src/asset-studio/shelter-access.js) use a swept approach and a short path over the rim. A startled tenant withdraws deeper if space permits. A plugged entrance can trap it. Sponge entry requires submersion and sufficient local marine oxygen. Falling oxygen can prompt an exit. Predators have to line up with the entrance, clear the rim and reach the prey. The simulation approximates bills, snouts and claws with different probe widths and lengths. A blocked strike cannot kill that individual or settle the meal. Regional background feeding continues on its own clock.

The habitat worker and local fallback use the same CPU decisions. Occupied openings follow host changes even outside visual detail range. Loaded saves retain the resident's approach, shelter or escape. When a region unloads, free animals still use the regional model.

## Evidence and limits

- [Clearance tests](../../tests/studio-shelter-clearance.test.js) measure four hobbleshell forms and an angled cobble. The adult Fork crab is too wide for the measured mouths. A petal mite can fit some. A 19 mm space under the cobble allows a worm through, while a ridge across the approach blocks it.
- [Shelter tests](../../tests/studio-animal-shelter.test.js) cover player construction, two occupants under one roof, flooding, worker agreement, saving and restoring. [Interior tests](../../tests/studio-shelter-interiors.test.js) cover entry speed, competition, transport, obstruction, oxygen loss, predator reach and a catch charged to the local food supply.
- The [in-engine check](../../tests/studio-shelter.html) on seed 2187 measured a petal mite running 11.4 cm after a lift and a beach hopper rising 32.1 cm with a shell lifted 32 cm. The displayed openings were within 2 mm of both camera targets.
- A CPU probe sampled shelter setup and decisions over 160 updates of 50 ms each after 15 warmup steps on seed 2187. With 897–910 eligible residents it took 3.55 ms median and 7.42 ms at the 95th percentile. That measurement excludes rendering, geometry transmission and the rest of physics. It does not establish whole-beach speed at 200% detail.
- [Field observations and refuge studies](SOURCES.md#2026-12-18) inform the choice of habitat and predator-dependent access. Host pairings, geometry, oxygen thresholds, search distances and speeds are simulation choices.

## Further work

Model winding or connected canals, body flexion, individual water exchange and prolonged entrapment. Test sediment accumulating inside moving cases, competition with hermits for shells and persistence inside sealed mobile shelters during regional travel. Extend short approach paths to more complex entrances. Compare whole-beach performance at 200% detail.
