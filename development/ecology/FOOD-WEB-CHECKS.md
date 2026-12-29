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
