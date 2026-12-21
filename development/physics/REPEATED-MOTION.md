# Repeated motion and material tests

[Physics backlog](BACKLOG.md) · [Run the comparisons](../../tests/studio-repeated-motion.html) · December 21, 2026

## When a whole turn can be reused

The [observer](../../src/experiments/construction/recurrence.js) receives a directed return event and a numerical state after each physics step. The caller must supply every value that can affect future motion. Only additive integer accounts with a known range of identical dynamics can be treated separately. New forcing or geometry invalidates the observation. A return starts a candidate. Two more complete periods must match every interior sample and cumulative transfer exactly. A missing horizon for external input or contact permits zero skipped steps.

A skip advances time and adds only the verified net transfers. The observer checks the largest excursion of each account inside the period as well as the final increment. The step touching a limit runs normally. The same applies to a measured change in pressure, motion, load or contact. A slowly running tail therefore disqualifies a wrap even when the drive returns exactly.

[The conveyor](../../src/experiments/construction/transport.js) has a prescribed shaft, moving pockets and stationary inlet and outlet ports. A pocket keeps any load that does not fit in the receiving bin. Shaft work pays for the change in stored energy, gravitational potential delivered at the outlet, bearing and brake losses, inelastic pickup and stopping the discharge. The discrete ledger uses mg and µJ. Rounding is applied to the physical amounts before adding them to the accounts. The brake and drive schedule give the only possible external disturbances in this apparatus.

At 60 rpm with 30 kg initially available, 10 g per pocket and the brake on from 155 to 339 s, the 20 kg hopper filled at 500.5 s. All 129 readings, the events and the terminal state were identical. Mass and energy residuals were zero in the discrete units. All 32 combinations of the browser controls passed. A damped pendulum and a freely tumbling pair of links rejected 11 and 8 return intervals respectively. Neither skipped a step.

### Cost

Run `node tests/studio-cycle-cost.mjs`. These are median elapsed times for 640 simulated seconds, after three warmups, across 15 runs with rotating order on an Intel i9-8950HK using Node 22.22.2. The observation column records every step without taking shortcuts.

| Receiving capacity | Full steps | Observation | Verified turns | Steps solved out of 81,920 |
| --- | ---: | ---: | ---: | ---: |
| 20 kg | 12.75 ms | 67.18 ms | 9.23 ms | 19,456 |
| 36 kg | 12.51 ms | 77.86 ms | 3.24 ms | 1,536 |

The fuller bin ends the interval eligible for acceleration. Recording every step of a cheap, irregular mechanism is expensive. The beach does **not** run this observer or skip physics. The next integration needs a conservative bound on incoming collisions, field changes and user interventions for a connected assembly. Preserve external event delivery, wear, absolute travel and persistent constraint state. [Tests](../../tests/construction-recurrence.test.js) vary readout times, including sub-turn observations, and check partial transfers, changed drives and internal excursions. A camera travel and save/reload comparison on a constructed machine is still open.

## Reed cord under load

The live beach now projects swept contact between two independent lengths as well as self-contact. Both lengths receive the correction at the closest material points. Surface friction mixes the dry finishes and uses the existing wet lubricant coverage. Bare water alone has no new friction multiplier. A restored line takes its reach from the surviving spans even before particle radii are prepared. [Tests](../../tests/studio-loaded-strands.test.js) check normal and sliding momentum exchange, reversed insertion order, a high-speed passage, a missed end, a severed span, wet and dried films and the initial bounds.

[The rig](../../src/experiments/construction/load-study.js) starts with a slipped reed hitch around two parallel sticks over a groove. Only one stick has a prescribed position. The other weighs 280 g and moves under contact and gravity. The comparison uses a loose U of the same gauge and nominal rest length. The shock imparts 2.5 m/s downwards at the first crest. Bed return means that the lower end of the loose stick is within 5 mm of the bed. The free tip is sampled at equal drive phases. Strain is the absolute change in length divided by rest length, sampled at 24 Hz on segments involved in a strand contact that frame. Shorter peaks can be missed.

| Local Chrome run | Peak lift | Peak strain at crossings | Return after oscillation began |
| --- | ---: | ---: | ---: |
| Bare | 26.9 cm | 15.2% | 0.92 s |
| Uncrossed | 0 cm | 0.7% | No lift |
| Wet green lubricant | 0 cm | 3.8% | No lift |
| Shock | 26.9 cm | 73.0% | 0.67 s |
| Bare, extra passes | 29.7 cm | 13.3% | Clear through 5 s |
| Shock, extra passes | 29.7 cm | 12.7% | 0.83 s |

**Release time and peak strain are not converged.** With the same micrometre-rounded initial shape and drive, the bare line stayed up through five cycles in Node. A shock produced a sampled local strain over 100% there. Treat this as a solver error. More passes reduced some peaks but changed the existing hand-driven lift and untying checks. The experiment can add six more passes when the stretch residual exceeds 1% of the rest length. The beach keeps its original iteration budget. Investigate the coupled normal, friction and length solve before using strain to predict failure or release. Keep the hand tests and compare convergence under both timestep and iteration changes.

Physics runs on the CPU. A worker compares the results with a parallel WebGPU strain calculation when available. In the six browser runs, 84,942 measurements matched the CPU reference within 2.2 × 10⁻⁷. This validates the strain arithmetic only.

## Repeated rinses

[Wash study](../../tests/studio-bond-wash.js) uses the existing [fibre treatment](CONSTRUCTION-TESTS.md#surface-coatings). Two treated fibres dry for 30 minutes before each shear measurement across 1 cm². Each 15 s rinse uses fresh water. Only dissolved material and the changing cure and moisture state affect the shear limit. The undisturbed pair continues to cure for the same time.

The initial 17.12 N dry limit fell below 10 N on rinse five for both fibres washed, and rinse eight for one washed. The control remained above 10 N. After eight rinses the fully washed pair had lost 2.61 g of binder and retained about 4 N of capacity. The baths account for the lost binder. These are recontact tests after drying. They do not model progressive mechanical fatigue under continuous shear.
