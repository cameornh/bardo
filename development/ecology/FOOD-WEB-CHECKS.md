# Food web checks

These are controlled CPU experiments in Shell Island Beach. Stocks are the simulation’s normalized nutrient equivalents. The timings and rates are model predictions. See [sources and limits](SOURCES.md#meadow-grazers-and-nursery-feeding).

## Bloom timing

In `tests/studio-ecology-pulses.test.js`, two copies of seed 2187 begin at midnight with the same food web, seasonal air temperature and 4 m/s wind. One gets two external nutrient units once. Track hourly differences from its unfed twin over three days. The first four columns after the season give hours to the largest positive difference in each population. Both fish and jellies feed on zooplankton.

| Start | Phytoplankton | Zooplankton | Schooling fish | Adult moon jellies | Largest oxygen deficit | Largest clarity gain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Day 170 | 11 | 12 | 15 | 17 | 0.01674 at hour 20 | 0.00804 |
| Day 15 | 15 | 16 | 20 | 20 | 0.00520 at hour 31 | 0.00517 |

One dose stays below the plankton pigment threshold in both seasons. Repeating it hourly for a day, capped at the stock limit, raises peak pigment relative to control by 1.000 in summer and 0.00373 in winter. These are inputs to the water optics. Final colors also depend on depth, light and sediment.

## Meadow grazers

Redistribute the same total edible urchin stock over one, two or all eight of eight 48 m Gulf stretches. After 24 hours the canopy index at the shared site is 0.6813, 0.7083 or 0.7412 respectively. A site outside the concentrated group retains 0.7565. Local cropping intensifies but total consumption falls as food runs short. By day ten the concentrated and even treatments have converged to 0.7448 and 0.7458. Restoring at hour twelve reproduces the uninterrupted samples. Removing edible blades or grazers eliminates consumption.

This short experiment alone missed an important failure. In all 100 previous regional samples, urchins, grass ceriths and grass isopods had less than 6 × 10⁻¹⁴ edible stock each. Partial oxygen limitation during feeding also imposed continual mortality. Now temperature sets maintenance demand, and only unmet resting demand adds oxygen stress. Grazers encounter film per unit blade area. Sparse prey are harder to find and the canopy shelters blade residents from probes. No rule adds survivors or repopulates an empty save. See `tests/studio-meadow-community.test.js` for oxygen, temperature, search, shelter and mature population checks.

Replaying 15 years of history and sampling every 15 days around the next year gave the following ranges across four regional weather histories. They exclude the solver reserve of 0.02.

| Grazer | Minimum | Maximum |
| --- | ---: | ---: |
| Variegated urchin | 0.00692 | 0.05457 |
| Grass cerith | 0.00827 | 0.04686 |
| Grass flat isopod | 0.00556 | 0.03150 |

The 96 consecutive checkpoint replays agreed with the uninterrupted states to within 3 × 10⁻¹¹. These samples describe regional populations, so a local stretch can still be empty. A vacancy in a meadow no longer changes the random traits assigned to other residents of the flat. The June horseshoe crab pair still resumes its pause after a save.

## Eggs and fry

Schooling fish can intercept drifting anchovy eggs and the smallest fry in their own stretch. Plankton gets first use of feeding time. The remaining encounter rate depends on oxygen, local abundance and how much of the mouth width is clear after allowing for prey depth. Regional schools use 64 mm body length. An observed fish uses its own length and credits its actual egg meal against subsequent regional demand.

The assumptions are a gape of 4% of length, 1 mm eggs, fry depth of 24% of length and an incidental encounter weight of 0.01. In the quarter-hour trial in `tests/studio-school-feeding.test.js`, the school takes 0.00000661 egg and 0.00000591 small fry units from equal 0.01 supplies, leaving 13 mm fry alone. Ingestion is split between growth, respiration and waste. Background losses apply to cohorts. They cannot select a visible fish for death. Controls vary size, oxygen, prey, hunger and the presence of a school. A restored meal must settle only once.

## Dune light

A stretch of dune can have open flowers and little nectar. The live succession model now shares light between three layers over 48 m. At unit green biomass the estimated optical depth per unit of rooted cover is 1.2 for scrub, 0.8 for the grass layer and 0.5 for low pioneers. Each layer receives what the layer above transmits. For optical depth `d`, the transmitted fraction is `exp(-d)`. Dividing intercepted light by `d` gives the average exposure of leaves in that layer. With no leaves all light passes. The [numerical tests](../../tests/studio-dune-light.test.js) sum all interceptions and the light reaching the ground, including at zero irradiance.

The model uses that exposure as the effective sunlit share of a stand. Seedling establishment depends on light at the sand. Runner spread, grass displacement and grain filling depend on light in the grass layer. Woody expansion uses the upper layer. Flower production of nectar depends on daylight and the exposure of its own layer. Shade leaves the flowers accessible to insects. Only successful seedlings draw down seed stores. Nectar and grain draw from existing live tissue, and displaced vegetation returns to litter. Regional growth and nutrient uptake still use the original common budgets.

This is a [stand estimate](SOURCES.md#dune-light-local-losses-and-fish-schools). It cannot resolve individual leaf shadows or species differences within a layer. It uses the same live biomass and cover during historical generation, travel and play. The [seasonal comparison](DUNE-SEASONS.md#local-loss-and-recruitment) records the sensitivity of pollinators to these estimates.

## Predator passes

[Run the comparison](../../tools/asset-studio/school-pass.mjs) with `node tools/asset-studio/school-pass.mjs`. The trial moves a predator at 1.8 m/s along a 1 in 10 slope. Each of the four regional seeds supplies a school of 12 baitfish. Only the predator follows a prescribed path. Each pass uses the same starting fish as its own quiet control. The CPU trial uses the live threat, neighbour and steering calculations for 12 seconds at 30 steps per second. The predator cannot take a meal in this trial.

| Path relative to school origin | Tightest spacing | Widest spacing | Peak radius | Greatest move to shallower water | Late radius |
| --- | ---: | ---: | ---: | ---: | ---: |
| 6 m offshore | 1.00 | 1.00 | 1.00 | 0 cm | 1.00 |
| 95 cm offshore | 0.67 | 1.21 | 1.18 | 11.3 cm | 0.94 |
| Through the origin | 0.60 | 1.75 | 1.57 | 3.6 cm | 0.83 |
| 95 cm inshore | 0.60 | 1.34 | 1.14 | 0.1 cm | 0.91 |

Spacing is mean nearest-neighbour distance in three dimensions. Radius is root mean square distance from the school centre. Both are ratios to the matching control. Compare each frame before taking extremes over the first six seconds, then average the four trials. Late radius compares means over the last two seconds. Depth is water column height at the fish positions. On a flat bottom the alarm still spreads but the depth advantage disappears.

A central pass broke sensory contact between groups in two trials. All four central passes ended with one connected school and no fish still fleeing. Two quiet controls also separated briefly, so a split by itself is weak evidence. The [checks](../../tests/studio-school-pass.test.js) also compare spacing and recovery. There were no breaches. The current depth solver constrains the fish below the surface, so it cannot predict a breach rate.
