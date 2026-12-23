# Shelter on Shell Island

December 20, 2026 · [Ecology backlog](BACKLOG.md) · [Guide](../../tests/results/shell-island-field-guide/index.html)

## Try it on the beach

Press **Play** and choose **Transect view → Occupied shelters**. **Find wildlife** cycles through existing residents in the active area. The camera does not add an animal or force an encounter.

- **Occupied rock** frames a sheltered animal. Lift the stone from above. A broad grip on the roof leaves the resident on the ground. [Before](../../tests/results/shell-island-shelter/covered.webp) · [Raised](../../tests/results/shell-island-shelter/lifted.webp) · [After 0.6 seconds](../../tests/results/shell-island-shelter/escaped.webp)
- **Occupied hobbleshell** looks through the mouth of a dead animal's shell. Lift the case by the rim. The resident travels inside until it has a route out. A living hobbleshell with its legs withdrawn still occupies its own shell. [Beach hopper in a shell](../../tests/results/shell-island-shelter/shell.webp)
- **Occupied sponge** looks down an inhabited canal. The headlamp helps when looking for tiny invertebrates. The gallery images use it. [Grass isopod in a sponge](../../tests/results/shell-island-shelter/sponge.webp)

Bridge two supports near a forager with driftwood or a low slab. Leave a route in along the sand. A 5–8 cm gap above dry ground can shelter a Fork crab, petal mite or driftwood worm. Try a smaller gap for the worm. Underwater, try a submerged ledge near grass shrimp or small fish. Animals have to find the structure, reach it and fit under it. They can also be busy escaping, feeding or returning to a burrow.

## Who can use cover

The [movement and size profiles](../../src/asset-studio/shelter-traits.js) cover 37 animal types. Twenty-four can consider a cavity as well as a roof. Actual entry depends on individual size, including a carried shell, depth of water, occupancy and the available passage. A large adult may never fit an opening that admits a juvenile.

- On the strand and dunes, beach hoppers, three kinds of walking crab including the Fork crab, thin-striped and bead hermits, tiger beetles, petal mites, driftwood worms, hobbleshells, shingle skippers, racerunners, beach mice, wolf spiders, coachwhips, field crickets and coneheads can use cover.
- In the shallows and estuary, periwinkles, terrapins, blue and speckled swimming crabs, grass shrimp, small schooling fish, pinfish, sheepshead minnows, flounder, milk stars, tide nautiluses and blue veilfins can use cover.
- On the bottom, amphipods, isopods, grass ceriths, dwarf brittle stars, ribbon worms, clam worms, urchins and sea cucumbers can use cover.
- The shared search is for animals able to approach and stay at a solid surface. Dedicated sediment dwellers retain their digging behavior. A filter feeder attached to the bottom, a passive drifter, a flying adult or a passing offshore hunter has no new instruction to crawl beneath a slab. Specialized responses such as a mouse retreating to its own burrow take priority.

## How openings and attacks work

The [search](../../src/asset-studio/animal-shelter.js) checks [clearance](../../src/asset-studio/shelter-geometry.js) against stone undersides, timber, rigid bodies and sand arches. A short detour can go around a buried heel or support. Removal, displacement and flooding can make a resident bolt. The nearby animal's identity, hunger and handling history persist through the move.

Each [interior](../../src/asset-studio/refuge-interiors.js) uses two opposite rim patches and a recessed floor. A moving shell carries its entrance and interior axis with it. The two sponge growth forms have one or two separate canals. Both share a continuous outer wall in the [live view](../rendering/HISTORY.md#2026-12-18--animal-surfaces-and-sponge-canals). Separate contact samples still control clearance and entry. Their fine surface stippling serves only as texture. Residents compete for one place per opening. An existing animal may already occupy a suitable chamber when a habitat first loads. On the seed 2187 survey, seven beach hoppers occupied shells and five small seabed animals occupied sponge openings. Neither count is a population target.

The [entry checks](../../src/asset-studio/shelter-access.js) use a swept approach and a short path over the rim. If a new obstruction stops a climb, the animal retraces the completed part of its route. A startled tenant withdraws deeper if space permits. A plugged entrance can trap it. Sponge entry requires submersion and sufficient local marine oxygen. Falling oxygen can prompt an exit. Predators have to line up with the entrance, clear the rim and reach the prey. A blocked strike cannot kill that individual or settle the meal. Regional background feeding continues on its own clock.

The habitat worker and local fallback use the same CPU decisions. Occupied openings follow host changes even outside visual detail range. Loaded saves retain the resident's approach, shelter or escape. When a region unloads, free animals still use the regional model.

## Feeding reach

Open the [sanderling comparison](../../tests/studio-refuge-reach.html) in the local preview. With an 8 mm opening and prey 12 mm inside, the adult can feed. Try 4 mm and 2 mm respectively. Only the juvenile can now get its narrower bill through. Rotate the bird or insert a divider. Both columns use the live CPU check, once for rock faces and once for separate placed solids.

The [feeding model](../../src/asset-studio/feeding-anatomy.js) uses the growing [bill and neck](../../src/asset-studio/shorebird-form.js), [claw landmarks](../../src/asset-studio/crab-form.js) on each distinct side, or the [skipper’s nose](../../src/asset-studio/sketch-fauna/residents.js). Animals without a separate feeding rig have a tapered front half based on their body dimensions. A new rig can supply lengths, radii and joint limits directly. Habitat preferences and diet still govern where an animal searches and what it hunts.

During pursuit the [solver](../../src/asset-studio/feeding-path.js) tries up to three stances along the approach. A meal requires a new check from the current position and heading. For each tested angle it works back from the prey to the hinge, checking extension, bend and clearance of the whole chain. [Rounded segments](../../src/asset-studio/shelter-clearance.js) sweep against timber, rock faces, rigid barriers, sand and the chamber lip. An opening that admits the tip can stop the palm, head or wider base. A failed strike leaves both the individual and the food supply alone.

- [Numerical comparison](../../tests/studio-refuge-reach.test.js) · All 2,200 pairs agreed across five rotations, five widths, four heights and 22 depths. Of these, 760 allowed a strike and 1,440 blocked it. The test also changes growth at fixed body size, locks a joint, shortens the stroke, moves an obstacle and checks a seabed meal against the marine balance.
- [Seed 2187](../../tests/studio-refuge-bench.mjs) · A copy of a generated Wilson’s plover tried 40 distances at each of seven occupied shells. Of 280 positions, 46 allowed contact facing the entrance and zero facing away. The previous check accepted 100 in each direction. This control isolates geometric access. It does not measure feeding rates. In the separate unprompted run, none of 209 repeated pursuit checks found a clear approach. Distant dune candidates now fail the range check before any pose search.
- Run `node tests/studio-refuge-bench.mjs` for CPU timing. Three runs per version, 895 eligible residents, 15 warmup steps and 160 measured 50 ms updates each. The median of the per-run shelter medians changed from 1.56 to 1.42 ms against [0631265](https://github.com/cameornh/bardo/tree/0631265). The median of the 95th percentiles changed from 2.89 to 2.48 ms. This covers shelter setup, decisions and access. Rendering, worker transfer and other physics are excluded.
- The model samples a short approach and a bounded set of bends in a vertical plane. It can miss a route around a corner or a very shallow grazing fit. The lip uses four conservative slices, ground height uses at most 100 intervals per segment and timber uses bounds around each ellipsoid. Joint limits and the projected stroke are estimates. A successful check establishes access at that instant. It does not animate a continuous strike.

## Evidence and limits

- [Clearance tests](../../tests/studio-shelter-clearance.test.js) measure four hobbleshell forms and an angled cobble. The adult Fork crab is too wide for the measured mouths. After the December shell remodel, the four seed 2187 mouths measure 62.7–68.1 mm. All four exceed the mite's 26.1 mm width. The earlier assertion that at least one excludes it fails on [the prior revision](https://github.com/cameornh/bardo/tree/4b8d006) as well. Keep the distinction between measured mouth clearance and a clear path to the back of the shell. A 19 mm space under the cobble allows a worm through, while a ridge across the approach blocks it.
- [Shelter tests](../../tests/studio-animal-shelter.test.js) cover player construction, two occupants under one roof, flooding, worker agreement, saving and restoring. [Interior tests](../../tests/studio-shelter-interiors.test.js) cover entry speed, competition, transport, obstruction, oxygen loss, predator reach and a catch charged to the local food supply.
- The [in-engine check](../../tests/studio-shelter.html) on seed 2187 measured a petal mite running 11.4 cm after a lift and a beach hopper rising 31.8 cm with a shell lifted 32 cm. The displayed openings were within 4 mm of both camera targets.
- [Field observations and refuge studies](SOURCES.md#2026-12-18) inform the choice of habitat and predator-dependent access. Host pairings, geometry, oxygen thresholds, search distances and speeds are simulation choices.

## Further work

Model winding or connected canals, body flexion, individual water exchange and prolonged entrapment. Test sediment accumulating inside moving cases, competition with hermits for shells and persistence inside sealed mobile shelters during regional travel. Extend short approach paths to more complex entrances. Compare whole-beach performance at 200% detail.
