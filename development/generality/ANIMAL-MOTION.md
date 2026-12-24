# How animals move and look around

[Generality 16](BACKLOG.md#animal-movement-and-attention) · [Standing rule](../../AGENTS.md#animal-movement-and-attention) · [Field guide](../../tests/results/shell-island-field-guide/index.html)

A mouse can look over its shoulder, turn on its hind feet and catch its tail under a stick. Each action should affect what it can do next. If the mouse keeps pulling, the tail should load the body and the stick. If the stick slides, the mouse should feel the change. The same principle applies to a ray turning under a ledge or a bird balancing on a branch.

## First comparison

Run `node tools/asset-studio/animal-motion-audit.mjs`. The [diagnostic](../../tools/asset-studio/animal-motion-audit.mjs) samples the CPU simulation and the anatomical landmarks sent to the renderer on a level bed. It writes no world state. The [audit baseline](https://github.com/cameornh/bardo/tree/c887efd) and [pre-change comparison](https://github.com/cameornh/bardo/tree/e62e894) were identical. The repeat uses the same level sand with a zero-time pose initialization, before any displacement. Travel is measured at segment centres.

| First mouse step | Body travel before → now | Turn before → now | Last tail segment before → now | Current load | Current accumulated slip |
| --- | ---: | ---: | ---: | ---: | ---: |
| Straight, 1/15 s | 16 → 9.94 mm | 0° → 0° | 16.38 → 11.27 mm | 0.665 N | 0 mm |
| Goal 90° to the side, 1/15 s | 16 → 0.77 mm | 72° → 18.79° | 96.86 → 6.43 mm | 0.665 N | 0 mm |
| Straight, 1/60 s | 4 → 1.24 mm | 0° → 0° | 4.18 → 1.71 mm | 0.666 N | 0 mm |

The [walking solver](../../src/asset-studio/ground-stride.js) uses up to 1/120 s per substep. Four planted contacts apply friction-limited forces and moments, with two-link limb reach and new steps as contacts fail. The first step includes acceleration. Cover routes request movement through the same system. Each paw records load, slip and its location relative to a moving support. [Support impulses](../../src/asset-studio/animal-support.js) return to the matching rigid body at the contact point. The worker sees a snapshot of each support for the duration of a wildlife tick. Static sand takes load as a fixed boundary. The [tail](../../src/asset-studio/passive-chain.js) has seven tapering links over 57 mm, with an estimated 1.2% of body mass. Finite projection iterations and contact samples approximate bending and collision. A trapped tail can load the obstacle and slow the trunk.

The two stationary food observations still turn the gaze to −61.52° and +61.52° in 0.5 s. The nose positions now separate by 35.37 mm, previously zero. The sanderling control remains at ±59.66°. The [mouse checks](../../tests/studio-ground-stride.test.js) also change the path of a hidden cricket, remove a support, rotate a branch, vary grip, restrain a tail, grab mid-turn, release, restore and publish a worker tick. The [feeding checks](../../tests/studio-tidal-spawn.test.js) compare covered, obstructed and reachable food with the shorebirds’ rendered eye and bill. These two bipeds still use their existing leg controller. Check full load transfer and perch motion separately.

[Watch the fixed-camera turn](mouse-turn.mp4). The specimen starts at rest, sees a target 32 cm to one side, turns toward it, walks and stops. One second of the simulation is shown over three seconds. Targets and intended speed are inputs to this comparison. The simulation supplies the pose, trajectory and stopping distance. The [shorebird check](../../tests/studio-tidal-spawn.test.js) also exercises a 12% slope in both directions at 15 and 30 Hz. The bill has to reach food above or below the level of the feet.

The [sustained beach test](../../tests/studio-sustained-beach.html) ran three passes of four views, including a pass with rigid cages, at 200% detail and 85% resolution on a Radeon Pro 560X. With the 60 FPS cap, the median was 15.0 FPS, 0.99× physics and 0.99× wildlife. The slowest window ran at 0.82× physics. These are whole-beach timings during development, before the final feeding reach adjustments. They do not isolate the cost of nocturnal mouse movement. Body and clutch updates run on the CPU. Existing spatial queries used the WebGPU worker.

## Racerunner and terrapin

The [walking solver](../../src/asset-studio/ground-stride.js) now accepts [different limb proportions, tail lengths and trunk flexibility](../../src/asset-studio/reptile-anatomy.js). Both reptiles plant diagonal pairs of feet. The racerunner bends through its shoulders and hips and trails nine tail links. The terrapin has a rigid shell and three tail links. Tail mass fractions of 7.2% and 0.3% respectively are estimates. The same CPU pose supplies the head for gaze and prey reach, joints for grabbing, and the drawing at every detail setting.

In the [turn and restraint checks](../../tests/studio-reptile-motion.test.js), a 90° change of intention leaves a loaded foot in place on the first tick at both 15 and 60 Hz. With zero friction, each animal travels less than 5 mm forward in a second. Catching the racerunner’s tail against a stick loads the stick and limits travel to under 3 cm in a third of a second. Moving the stick away frees the tail. A hand can catch the tail or head, but carrying still moves the whole animal. Check opposing grasps separately.

[Buoyancy and web drag](../../src/asset-studio/limb-water.js) use one water column at the body centre and the velocity of each reachable foot relative to local flow. In 3.5 cm of water the 17 cm terrapin still loads its feet. In 38 cm it floats and paddles, then regains four contacts when the bed is exposed. Reversing the current reverses passive drift. Water supplies an external momentum boundary here. The strokes do not yet send a wake back into the water simulation.

Select either reptile in the beach transect to inspect its movement. The [camera checks](../../tests/studio-wildlife-follow.test.js) cover a crossing, manual movement, a school departure and the handoff from survey to live seabed. The reptile tests also check a worker update, save and restore, and unchanged joints across three viewing distances.

## Coachwhip

The [CPU solver](../../src/asset-studio/axial-motion.js) drives preferred bends through overlapping groups of eight links. Each group fits its own translation and rotation. The head and tail both have inertia. Ground reaction and directional friction supply the external impulse. Each of 25 points samples the bed once per wildlife tick. Moving surfaces carry local contact anchors. Short substeps at 120 Hz or faster resolve lengths, bend limits and contacts with the actual barrier hulls. A middle grip loads one point and returns its reaction to the hand. The sight line, mouth, hand and visible head share the neck turn.

In the [flat-ground comparison](../../tests/studio-axial-motion.test.js), a 1.1 m animal at the same effort for four seconds advanced 1.58 m at grip 0.74 and 0.44 m at 0.04. At zero grip the centre of mass moved less than a micrometre horizontally. An obstacle at the middle gave the otherwise slipping animal purchase. The controls include a perpendicular course, a wall that is removed, a moving platform, opposite gaze targets, restraint, release, interpolation, [worker agreement and restoration](../../tests/studio-ivory-barnacle.test.js). The [old track solver](../../tests/studio-snake-spine.test.js) remains a development comparison.

The model approximates muscle action with preferred curvature and finite compliance. It has no separate muscle energy budget, lateral skin deformation, self-contact or concertina gait. The local support frame stays fixed within a decision tick. The [friction experiment](SOURCES.md#2026-12-23) motivates the directional difference, without calibrating travel speed on loose beach sand.

## Worms and swale larvae

In this [fixed camera turn and stop](worm-turn.mp4), the clam worm receives a change of heading of about 85° at 1.45 s and stops driving at 4.95 s. The camera stays put for all 5.5 seconds. Watch the sensory end turn first and the bend travel to the tail.

The [four gaits](../../src/asset-studio/vermiform.js) use the same [body solver](../../src/asset-studio/axial-motion.js) as the coachwhip. Steering and attention change preferred joint angles. Shortening a segment increases its cross section at constant volume. Friction limits the impulse each contact can transmit. Immersed links resist motion relative to the current more strongly across the body than along it. A hand loads the grasped segment and both sides can hang from it. The live swale population now supplies individual larvae to that solver, the transect and the hand.

| Animal | Source of purchase | Forward travel in four seconds at nominal effort |
| --- | --- | ---: |
| Driftwood worm | Short segments swell and grip while neighbours extend | 1.93 body lengths |
| Hunting ribbon worm | Cilia sweep against the supporting surface | 1.29 |
| Clam worm | Paired paddles press and lift in sequence | 0.89 |
| Swale insect larvae | End hooks alternate as the body curls, with faster undulation in suspension | 0.44 |

The flat bed has friction 0.74 and still water covers all but the driftwood worm. The [contact and replay tests](../../tests/studio-worm-motion.test.js) compare centre of mass travel at 15 and 60 wildlife ticks per second. The difference stays below 0.035 body lengths. On a dry surface with zero friction, all four displace less than a millionth of a body length. A sudden 27 cm lift at the middle keeps peak link length error below 5.5%. Other checks reverse the current, block the trunk, move attention, obstruct a strike and compare the active pose after restore.

A separate comparison uses the normal stranded animal controller at 30 Hz for four seconds. Before this change the ribbon worm moved 6.44 mm and the clam worm 10.01 mm on both ordinary and frictionless ground. With the new bodies the corresponding distances are 7.82 and 2.74 mm on ordinary ground and below 0.00001 mm without grip.

These are [biologically inspired](SOURCES.md#2026-12-23) approximations. Each CPU body has 12 links, or 16 for the clam worm, stepping at least 120 Hz and 240 Hz when hanging. The [wall and water checks](#wet-walls-self-contact-and-water) extend these controls to climbing and water feedback. Muscle energy use is uncalibrated. Deliberate concertina motion remains untested.

For a CPU cost comparison, run two copies of the 19 active worms at seed 2187 on the same terrain, alternating which copy steps first. At 15 wildlife ticks per second, after 60 warmup ticks, median time over 160 ticks fell from 3.32 to 2.23 ms for the whole group. Precomputing mass ratios and bend bounds and using one layout for the local joint buffers kept the maximum horizontal joint coordinate difference below 6 × 10⁻¹² m across the run. Neither the number of links nor the solver rate changed.

The [sustained beach route](../../tests/studio-sustained-beach.html) at seed 2187 used 200% detail, 85% resolution, a Radeon Pro 560X, an 807 × 498 buffer and the WebGPU wildlife worker. Body dynamics ran on the CPU. Three passes over four views included rigid enclosures in the second pass. Across the twelve samples the final median was 15.0 FPS and 0.67× physics, with a low of 0.38× in the initial wildlife view. The unchanged be1c27a beach measured 14.9 FPS and 0.97× earlier and 14.6 FPS and 0.63× in the repeat control. This much variation prevents attributing the full difference to the movement change. The new beach also simulates extra swale residents. It did not sustain real time on this machine.

## Shorebirds

[Watch a sanderling turn, stop and probe](shorebird-turn.mp4). The guide camera stays fixed. The recording supplies a heading change and a foraging intention to the live solver. In the beach simulation the foraging, family and escape controllers supply these intentions.

The [bird body](../../src/asset-studio/shorebird-motion.js) keeps its own position, velocity, yaw momentum, wing stroke and two feet. Each loaded foot retains its point on the ground or moving object until the leg slips, reaches its limit or lifts. [Ground traction](../../src/asset-studio/ground-stride.js) and leverage determine the resulting acceleration and turn. The knee solution, eye and bill follow that body. Animal contact, the hand, feeding and rendering evaluate the same landmarks. The guide uses the same anatomy and settles the stance before capture.

The CPU solver takes steps of at most 1/72 s. Wing area, feather growth, air density and the speed of the stroke and advancing body bound the force available to turn, climb and brake. The distal feathers lag the shoulder. The atmosphere is an external momentum reservoir. This [estimate](SOURCES.md#2026-12-23) averages lift across the stroke and tests clearance at two wing angles. It does not resolve feather collisions, wake vortices or individual flight muscle costs.

The [bird checks](../../tests/studio-shorebird-motion.test.js) cover all five species. With no friction the same walking order slips without turning. A moving support receives the opposing impulse. Removing it during transfer loses support. A grounded bird under a low roof cannot lift straight through it. Growing feathers and air density affect lift. The tests also check returning to a loaded stance, reversing currents, gaze, probing, carrying, alarm after release, checkpoint continuity, interpolation and worker replay.

## Wet walls, self-contact and water

A [wet contact](../../src/asset-studio/wall-traction.js) can carry limited tension and shear. Several segments must support the submerged weight while the others advance. Turning at a lip requires pitching the anterior links. The same constraints apply to a rigid surface and the inner and outer walls of an upright canal. The navigation check models a rounded annular sponge rim. It does not find routes through arbitrary branching tunnels.

The [fold test](../../tests/studio-fluid-contact.test.js) projects pairs of thick nonadjacent segments at their closest points. Both segments receive mass-weighted corrections. A straight chain can skip this work. These are discrete contacts and very fast crossings between substeps can still escape detection. The tests compare submerged and dry approaches, zero friction, removing a support and a ribbon worm reaching the inside of a 5 cm sponge rim. Occupancy follows physical entry.

A [shared water column](../../src/asset-studio/animal-water.js) under each immersed link, body or paddle receives the opposite impulse. Later strokes sample the changed flow. Pending loads bridge the wildlife worker’s publication delay. [Shallow water](../../src/asset-studio/island-shore/pools.js) transfers horizontal momentum through face fluxes. Vertical loads produce a temporary pressure head and a reaction at the bed. Tests account for exchanged momentum, kinetic energy lost to drag and changes in water volume. The 12.5 cm cells own the water volume and net discharge. [Local circulation](../physics/WAKES.md) now distinguishes submerged contacts by depth, including upward return flow beside a downstroke. The [wake checks](../../tests/studio-wakes.test.js) exercise a nautilus jet, a second contact, surface foam and cancellation at equal depth. Surface elevation and ground samples are held over a wildlife tick. The offshore spectrum remains prescribed. [Local currents](../physics/CURRENTS.md) carry the wake vertically and exchange motion between length scales. Below the 6.25 cm grid the model represents turbulent mixing as dissipation.

## Shorebird performance comparison

[Passive links](../../src/asset-studio/passive-chain.js) now compute endpoint mass shares once per substep. An alternating CPU comparison with [60fcbb8](https://github.com/cameornh/bardo/tree/60fcbb8) measured 3.95 ms before and 1.57 ms after for 80 seven-link chains, eight 1/120 s steps and ten constraint sweeps. These are medians of 160 updates after 50 warmup updates. Final horizontal tip positions differed by less than 10⁻¹⁵ m along the measured axis. This isolates link work.

The [full beach route](../../tests/studio-sustained-beach.html) used the same seed, hardware and four views as the worm comparison. Each row reports medians across the three passes. The worker used WebGPU for its existing parallel work. Articulation and impulse exchange ran on the CPU.

| Run in order | FPS | Physics speed | Wildlife solve |
| --- | ---: | ---: | ---: |
| Unchanged beach | 14.93 | 0.985× | 57 ms |
| First coupled run | 13.53 | 0.486× | 123 ms |
| Unchanged beach repeated | 14.57 | 0.480× | 123 ms |
| Separate paddle contacts and cached load sums | 14.85 | 0.579× | 102 ms |
| Final build with bounded reach and submerged tails | 15.03 | 0.955× | 62 ms |

The final build ranged from 0.58× in the first wildlife view to 0.99× in the final swale. The pass with rigid enclosures reached 0.94–0.98×. The variation between control runs exceeds the difference between builds. Sustained real time remains unresolved. Detail and simulation rates stayed fixed for the comparison.

## Hobbleshell and shingle skipper

[Watch two fixed-camera checks](paired-legs.mp4). At 0.25 s the hobbleshell gets a walking order, at 1.13 s the heading changes by 93°, and at 2.09 s the effort stops. At 2.75 s the camera cuts to a skipper on driftwood. A simulated observer moves around the branch and approaches at 5.27 s. Each frame spans three 1/60 s steps at 20 frames per second. Both checks use the live solver on isolated guide specimens.

Both animals use the [shared foot contacts and inverse kinematics](../../src/asset-studio/stance-foot.js). Their [leg forces](../../src/asset-studio/sketch-fauna/biped.js) depend on support, cross section and stance geometry. Ground friction limits translation and turning together. A moving rigid support receives the reaction at the sole. Without purchase the legs slip. Without contact the animal follows its existing momentum and gravity. The shell rocks under unequal loads and settles onto its rim after the feet withdraw. A resting shell still checks its support each tick.

[Controlled checks](../../tests/studio-paired-legs.test.js) against revision `2942993` used the same flat ground and food supply. The pebble masses are test loads on the same 26 × 16 mm shape. The density sweep changes only the load on the legs.

| Peak rise | Before | With load-dependent contact |
| --- | ---: | ---: |
| 285 mm hobbleshell, 1,000 kg/m³, 1.2 s at 40 Hz | 56.0 mm | 56.9 mm |
| Same burst, 6,000 kg/m³ | 56.0 mm | 5.1 mm |
| 40 g pebble, 1.3 s at 60 Hz | 52.5 mm | 49.3 mm |
| 550 g pebble | 52.5 mm | 0 mm |

With a constant 0.14 m/s forward request the animal alternated push-off sides and travelled 132 mm in 1.2 s at both 40 and 80 Hz. With friction zero neither animal made progress or turned from rest. A 2 mm support shift carried the stance with it. The net horizontal and vertical impulse errors on the subsequent launch were below 10⁻⁸ N·s after gravity. Removing the perch before takeoff caused a fall. Deep water changed the choice of foothold without cancelling a jump already in progress. In a glancing collision the [shared contact calculation](../../src/asset-studio/animal-support.js) transferred the normal impulse to the wall and preserved velocity along it. The tests also cover eye direction, reaching a mite, interrupted grips, delayed publication of a moved pebble, handling during a turn, both detail settings, and continuing one tick past a population reload against the uninterrupted worker.

These are reduced models. The CPU integrates the body in steps no longer than 1/144 s. Two rigid links locate each knee. The [nose](../../src/asset-studio/sketch-fauna/shingle.js) uses a compliant tip, a limited pull and a reaction on the trunk. It can lose purchase through weight, extension or tracking error. The grip follows the stone centre and omits independent rolling within a curl. The model treats muscles as active force sources and dissipates energy in slip, damping and impact. It does not measure metabolic work.

The [sustained beach route](../../tests/studio-sustained-beach.html) used seed 2187, 200% detail, 85% resolution, the 60 FPS cap and a Radeon Pro 560X. The worker used WebGPU for its existing parallel work. These are medians over three passes through four views, including one pass with enclosures.

| Run in order | FPS | Physics speed | Wildlife solve |
| --- | ---: | ---: | ---: |
| Unchanged beach | 14.98 | 0.548× | 109.2 ms |
| New stance and grip | 14.92 | 0.543× | 109.7 ms |
| Contact feeding and saved cadence | 14.93 | 0.544× | 110.9 ms |
| Final build including wall impacts | 14.89 | 0.487× | 124.1 ms |
| Unchanged beach repeated | 14.81 | 0.492× | 123.0 ms |

The final build and the adjacent control were closer than the two controls were to each other. Sustained real-time physics remains unresolved. In isolation the additional work is measurable. One hobbleshell running its normal burst and rest cycle on level ground plus one skipper on a stationary perch took 65.8 µs per pair per tick against 0.73 µs before. This CPU measurement used 1/15 s steps, one warm-up and seven alternating runs of 15,000 steps per revision. It excludes beach sensing, terrain generation and rendering.

## Work in order

1. **Sight and reach.** Start with a stationary mouse. Choose a target from sensed cues, confidence, competing needs and memory. Bound eye rotation, neck bend and turning speed by anatomy. Let the trunk turn or the animal take a step when it needs more reach. Share the resulting eye and mouth positions with vision, [feeding](../../src/asset-studio/feeding-path.js) and contact. Move a target behind cover, change its hidden path and check that the observer searches the last plausible location until it senses new evidence. A blind or headless animal should use its own senses.
2. **Support and propulsion.** Track a planted foot in the support's local coordinates. Solve limb reach with inverse kinematics and transfer the load through the joints. Friction limits a push. Loss of purchase should lead to a slip, a new step or a fall. Compare the same intended turn on sand, loose wood and a moving rigid support. Retain the [bird and crab leg rigs](../../src/asset-studio/coastal-kinematics.js) and test whether contact changes the resulting body motion. Use the same principle for opposed strokes against water and air. A held animal can expend effort without gaining ground.
3. **Body and tail.** Use the [coachwhip](#coachwhip) to compare free bends and loaded links. For a free tail or arm, integrate motion with finite mass, joint limits, elasticity, damping and medium drag. Distinguish actively driven joints from passive tissue. Pin a tip, reverse direction and release it. Check tension, reaction on the support, settling, penetration and energy added by the solver. A rigid shell turns with its own inertia. A sideways walker need not face its velocity.
4. **One pose across systems.** Drive the body from perception and motor effort on simulation ticks. Interpolate solved joints between ticks. Share landmarks with the [hand and pointer](../../src/asset-studio/island-shore/animal-contact.js), [contact envelope](../../src/asset-studio/wildlife-envelope.js), shelter clearance, strikes and drawing. Check an actual mid-turn grab, opposing hands, release, immediate save and restore, and a worker handoff. Check the same paths at two step sizes and camera detail settings. Only an active or constrained body needs detailed history. Preserve the existing [distant population policy](../../src/asset-studio/wildlife-travel.js).

## Existing animals

These 70 animal entries occur in the field guide at both the original audit and December 21. Each appears once under its main comparison. The comparison above records the first mouse pass. The table identifies what still needs testing across gaits and life stages, including controls that may already pass. Keep microscopic aggregates at their represented scale.

| Animals | What to exercise |
| --- | --- |
| Choctawhatchee beach mouse, Six-Lined Racerunner, Diamondback terrapin | All three now use planted contacts and trailing links. Check opposing grasps, steep eroding slopes and a terrapin straddling two ledges. Keep the racerunner’s trunk flexion and the terrapin’s walking and paddling tests as controls. |
| Eastern coachwhip | Keep the [contact tests](../../tests/studio-axial-motion.test.js) as controls for grip, a blocked bend and a middle grasp. Check tight reversals and concertina motion between two walls. |
| Driftwood worm, Hunting ribbon worm, Clam worm, Swale insect larvae | The [four gaits](#worms-and-swale-larvae) respond to grip, flow, restraint and obstructions. Keep the narrow gap and slipping controls. Keep the [fold and canal controls](#wet-walls-self-contact-and-water). |
| Sanderling, Wilson’s plover, American oystercatcher, Laughing Gull, Royal Tern | [Five birds](#shorebirds) use leg loading, head motion, bill reach, wing clearance, growth and paddling. Keep the support removal and roof checks. Check fine feather contact and crosswinds during landing. |
| Hobbleshell, Shingle skipper | [Shared stance and reach](#hobbleshell-and-shingle-skipper) cover alternating loads, retraction, slipping, gaze before takeoff, support loss, and successful and failed lifts. |
| Atlantic Ghost Crab, Sand Fiddler Crab, Atlantic Blue Crab, Speckled Swimming Crab, Thin-Striped Hermit Crab, Fork crab | Preserve sideways walking. Check eye or stalk tracking separately from travel. Vary claw and shell loads, pull one foot off moving wood, and compare wading with paddle thrust. Include the fork crab’s long arms. |
| Eastern Beach Tiger Beetle, Dune wolf spider, Petal mite, Sand field cricket, Marsh conehead, Atlantic Beach Hopper | Pin stance contacts to bark or sand. Compare turning in place, liftoff and landing with and without purchase. Test losing a rear contact during a jump and striking an antenna against a stem. |
| Leafcutter bee, Saltmarsh Sand Gnat, Wrack Kelp Fly, Seaside Dragonlet | Follow a moving flower or landing site. Test hovering and banking in a gust, then transfer weight from wings to legs. A missed landing should change the flight path. |
| Bay Anchovy & Silverside, Red Drum, Spotted Seatrout, Juvenile Florida Pompano, Gulf Pinfish, Sheepshead Minnow, Spanish mackerel, Juvenile Bonnethead Shark | Keep schooling and startle behavior. Compare a powered turn and a coast through reversing flow. The caudal stroke must displace water and an impeded tail must change thrust and turning. Check juveniles and the separate visitor path. |
| Southern Flounder, Atlantic Stingray, Cownose ray | Compare bottom contact with free swimming. Test asymmetric fin load and the ray’s trailing tail against a ledge. A flounder should retain its own fin and body mechanics. |
| Atlantic brief squid, Tide nautilus, Blue veilfin | The [tide nautilus](../../tests/studio-nautilus.test.js) can look at a threat and direct its jet before the shell finishes turning. Its arms trail with a single damped bending mode. Check individual tip snags, transmitted load, shell tilt and crawling traction. Separate gaze, steering and jet direction on the other two swimmers and test reverse travel. |
| Moon jelly, Sea nettle, Portuguese man o’ war | Reverse the current while the bell or float is pinned. Tentacles should continue drifting and transmit tension. Compare active bell pulses with a wind-driven sail. Check prey contact along the actual strands. |
| Daggerblade Grass Shrimp, Burrowing ghost shrimp, Atlantic Mole Crab, Burrowing sand amphipod, Grass flat isopod, Zooplankton | Compare appendage strokes, burrowing resistance and a free tail flick as applicable. Test sand removal under one side and a cross-current during a stroke. At plankton scale check net displacement and drag at the represented resolution. |
| Saltmarsh Periwinkle, Grass cerith, Variable Coquina Clam, Bay Scallop | Test traction along an inclined wet surface, an anchored digging foot, and valve-driven escape separately. Vary shell mass and available substrate or water. |
| Gray sea star, Dwarf brittle star, Live sand dollar, Variegated sea urchin, Florida sea cucumber, Milk star | Distribute traction across the contacting arms, feet or underside. Test partial purchase on a ledge and unilateral obstruction. A coarse contact patch can represent many tiny feet. |
| Salmon crown coral, Sea whip, Gulf reef sponge, Porous mound sponge, Stiff pen shell, Spionid worm | Check only the parts that move. Compare anchored and dislodged responses to surge, bending, withdrawal or local feeding where present. A fixed colony can stay fixed. A tube worm’s palps can reach while its tube remains anchored. |

## Evidence to close the finding

For each shared mechanism, record the inputs, before and after measurements, a control with a changed load or support, and a fixed-camera turn or stop. Track stance slip, joint stretch, turn rate, target error, contact impulse and body speed where applicable. Check ordinary movement against the same animal under restraint. Compare CPU and worker results, verify any GPU path against the CPU reference, and measure full-beach cost at 200% detail with the 60 FPS cap. Reuse [snake continuity](../../tests/studio-snake-spine.test.js), [attention](../../tests/studio-animal-attention.test.js), [contact](../../tests/studio-wildlife-contact.test.js) and [release](../../tests/studio-wildlife-defence.test.js) tests. Refresh affected guide portraits with each implementation.
