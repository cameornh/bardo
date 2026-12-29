# Bees and coachwhips across seasons

For the latest comparison across the four coasts, see [dune roots](FOOD-WEB-CHECKS.md#dune-roots). It follows bee and coachwhip stocks through five matching seasons after the first 15 years.

The [local recovery trials](#local-loss-and-recruitment), arrival comparison and temperature trials below use the [canopy model](FOOD-WEB-CHECKS.md#dune-light) before the [seed bank changes](FOOD-WEB-CHECKS.md#seed-survival). The earlier depleted-coast and paired-start results, diet estimate and chart describe the model before canopy light competition.

The old regional coast was running out of both species. With the same four depleted coasts and the same next year of weather, both stocks now grow in all four. A new coast draws the whole food web from a longer history. Loading an existing coast retains its own losses.

## What changed

**Leafcutter bees.** The old model could lose occupied cavities when the leaves died back. Rooted foredune and scrub cover now stand in for hollow stems. A plant can lose its leaves while its stems still shelter young. Short days slow development before pupation, so a warm winter afternoon need not empty the nest. Burial reduces capacity. Overwash damages the flooded fraction and direct sand disturbance still affects the nest.

A successful flower visit takes nectar and a limited pollen load. Pollen draws from the flowering plants' tissue above their reserve. Adult growth, provisioning, respiration and litter divide the intake. Fruit set draws separately from the remaining plant tissue. The model estimates pollen dry mass from nectar collected, with no separate pollen inventory. The choice of stems and winter stage follows [UC IPM's account of leafcutting bees](https://ipm.ucanr.edu/home-and-landscape/leafcutting-bees/). Local development rates and day length response are estimates.

**Eastern coachwhips.** Previously, the only prey were mice, active mostly while snakes rested. The [Florida Museum](https://www.floridamuseum.ufl.edu/florida-snake-id/snake/eastern-coachwhip/) describes a daytime hunter that eats lizards and small mammals. A hunting coachwhip can now encounter exposed racerunners during warm daylight. Air temperature, hot sand and activity limit that opportunity. Mice still overlap the hunt at dawn and dusk. Rooted dry ground offers nearby burrows, and vegetation screens prey. Egg survival depends on shelter and disturbance.

A snake has one search budget. A visible catch requires perception, a clear approach and a strike within reach. A racerunner can see the snake and flee. A catch debits the local prey once and offsets further background demand for up to 48 hours. The first seasonal comparison put the racerunner share of prey mass at 93.8%. The [matched comparison](#prey-choice) uses the later seed and canopy history.

## Prey choice

An exposed mouse can be worth a longer chase than a racerunner. The snake compares clear pursuit distance per unit of assimilated tissue. An initial estimate puts a lizard meal at half the mass of a mouse meal with equal assimilation and pursuit speed. A lizard 35 cm away wins against a mouse at 90 cm. At 65 cm the lizard loses to that same mouse. Cover can rule out either candidate. [Florida scrub observations](SOURCES.md#coachwhip-prey-and-school-escapes) support both prey groups. They give us no local target for their mass ratio.

Previously, the regional estimate gave the lizard first claim on each search, while a visible snake chased the nearest accessible prey. Now the region estimates the same contest that the snake faces. In the absence of coordinates, model one sighting of each kind as two independent uniform points in the visible disc. Squared distance is uniform, so the chance of the lizard being less than half as far away is one eighth. Only simultaneous sightings compete. The two chances of an encounter still depend on local activity, available prey and refuge. The [tests](../../tests/studio-coachwhip-choice.test.js) check 10,000 distance pairs, a mixed interval, shelter and a save after a meal.

For a warm quarter hour centred at 06:30 on day 170, adding lizards reduced mouse intake from 2.831 to 2.589 millionths of a regional tissue unit. Adding mice reduced lizard intake from 1.465 to 0.620. At noon the mice were unavailable and the full lizard intake returned. Neither contributed at 23:00.

### Five years on four coasts

Use the [regional generator](../../tools/asset-studio/build-coastal-history.mjs) on the CPU with automatic weather and no local observer. Compare each coast with [the preceding build](https://github.com/cameornh/bardo/tree/6d6e8a7) at identical calendar and tidal phases. Each build uses its own 15-year history. Subtract the day-zero `duneBudgets.snakes.background` from day 1825 in [dune-years](../../tools/asset-studio/dune-years.mjs). For the preceding build we resumed its archived day zero with the same weather sequence. The table reports mass shares over the five years, pooled by mass in the last row.

| Seed | Previous lizard share | Revised lizard share | Lizard tissue | Mouse tissue |
| --- | ---: | ---: | ---: | ---: |
| 733 | 91.815% | 91.797% | 0.053590 | 0.004789 |
| 3191 | 92.247% | 92.229% | 0.055586 | 0.004684 |
| 842 | 91.488% | 91.470% | 0.053427 | 0.004982 |
| 4253 | 91.732% | 91.713% | 0.056309 | 0.005088 |
| Combined | 91.823% | 91.804% | 0.218913 | 0.019543 |

Prey choice has little effect on annual diet here. The mouse window overlaps only two of thirteen warm hunting hours, and the lizard must also be active for a contest. The two-prey diet, shelter rates and relative meal size still need local field data.

The 96 adjacent 15-day archive replays agreed to within 3.65 × 10⁻¹¹. The largest sampled accounting residual over 20 years was 1.08 × 10⁻⁷ or less. January coachwhip stock averaged 0.549 ± 0.027 at year 15 and 0.640 ± 0.013 at year 20 (population standard deviations across four coasts). The correlation with mouse stock shifted from 0.79 to −0.98, nearly identical to the previous build at both dates. Four coasts give a noisy estimate. The later years still show drift, so the exact handoff does not establish a stationary population.

## Does a depleted coast recover?

Each row starts at the same January checkpoint from the [old seven-year archive](https://github.com/cameornh/bardo/tree/b8d7195/src/asset-studio/island-shore). The endpoints use that run's eighth year of weather and tides. Values are normalized stocks including young in adult equivalents. They describe relative biomass within a species. A small positive value represents a surviving regional population at this resolution.

| Seed | Bees at start | Old end | Revised end | Coachwhips at start | Old end | Revised end |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 733 | 0.00004654 | 0.00001524 | 0.00012114 | 0.006015 | 0.003624 | 0.009495 |
| 3191 | 0.00007137 | 0.00002066 | 0.00016369 | 0.006108 | 0.003471 | 0.008878 |
| 842 | 0.00008857 | 0.00002736 | 0.00021288 | 0.006994 | 0.004108 | 0.011253 |
| 4253 | 0.00003521 | 0.00001024 | 0.00007576 | 0.005403 | 0.003102 | 0.007831 |

The improvement starts from survivors. In the [empty population control](../../tests/studio-dune-seasons.test.js), flowers and prey alone produce neither bees nor snakes. There is no automatic restocking. The model cannot predict the fate of a last individual or immigration from outside the region.

## How long does the starting population matter?

![January stocks over 20 years and differences between paired starts under identical weather and tides](dune-seasons.png)

The left panel tracks uninterrupted runs. For each seed, the right panel compares that run to a second start with the established January food web from the next seed in the table, wrapping at the end. Each pair shares its calendar, tide and weather. The right panel measures the absolute difference within each pair before averaging. The shaded ranges at left cover four seeds and give no confidence bounds.

| Mean absolute difference on January 1 | After 7 years | After 15 years |
| --- | ---: | ---: |
| Bees | 0.0230 | 0.000614 |
| Coachwhips | 0.0336 | 0.00244 |
| Mice | 0.00679 | 0.000293 |
| Wolf spiders | 0.00282 | 0.0000452 |
| Scrub cover, fraction | 0.00669 | 0.000102 |

Across all 100 saved dates the average gaps were 0.000618 for bees and 0.00221 for coachwhips. The live sample now uses 15 years of offline regional history. This substantially reduces sensitivity to the two starting conditions tested. The continuous runs still vary. January means rose from 0.321 to 0.382 for bees and 0.513 to 0.607 for snakes between years 15 and 20. In every one of those five years all four runs produced new adults of both species. Annual emergence ranged from 0.746 to 0.942 for bees and 0.0318 to 0.0407 for coachwhips in the same units as stock. The largest sampled cumulative balance error in the continuous runs was below 10⁻⁷.

## Does a newly loaded coast agree with a longer local history?

The [arrival comparison](../generality/WORLD-HISTORY.md#2-succession-and-food-supply) brings each coast to the same date under matching conditions, with the reference following 30 extra days of local weather. These are means across four seeds per date.

| Day | Bees on load | Longer history | Coachwhips on load | Longer history |
| ---: | ---: | ---: | ---: | ---: |
| 31 | 0.093 | 0.093 | 0.457 | 0.458 |
| 155 | 0.134 | 0.132 | 0.397 | 0.396 |
| 295 | 0.142 | 0.135 | 0.519 | 0.503 |

Across all 12 arrivals, the bee mean and standard deviation were 0.123 ± 0.026 on load and 0.120 ± 0.024 with the longer history. The corresponding figures for snakes were 0.458 ± 0.056 and 0.452 ± 0.051. Autumn shows the largest differences in means. The mean absolute discrepancies in pioneer, grass and scrub cover were 0.00107, 0.00154 and 0.00015 respectively.

Relationships between populations can differ even where their means agree. For example, the day 155 correlation of coachwhips with racerunners was 0.19 on load and 0.02 with longer local history. Four observations per date give very uncertain correlations. These checks measure specific discrepancies and sensitivity to initial conditions. They cannot establish [invariance or ergodicity](../generality/WORLD-HISTORY.md#what-should-a-seed-guarantee).

The separate [checkpoint test](../../tools/asset-studio/dune-years.mjs) replays all 96 intervals under the original regional forcing. It found a lost meal between a gull raid and the next step's brood calculation. After preserving that information and [pending shell transfers](../../tests/studio-coastal-continuity.test.js), the largest absolute difference from any stored field was 2.90 × 10⁻¹¹ or less. That comparison tests continuity within the four histories. It cannot determine how representative those four histories are.

## Air temperature and survival

Starting at January in each of four mature regional histories, replay one year with the air temperature supplied to the food web shifted by −4 °C, unchanged or shifted by +4 °C. Sample weather before making the change, so each trio receives the same winds, rain, sunlight and tides. The unchanged run also checks the first 15 days against the saved populations.

| Air temperature | Bee mean | Bee year end | New bees | Coachwhip mean | Coachwhip year end | New coachwhips |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| −4 °C | 0.102 | 0.089 | 0.146 | 0.408 | 0.357 | 0.0122 |
| Unchanged | 0.123 | 0.107 | 0.230 | 0.467 | 0.488 | 0.0281 |
| +4 °C | 0.136 | 0.109 | 0.283 | 0.538 | 0.646 | 0.0432 |

Values average four regions in normalized adult equivalents. The means use daily samples. New animals are the total that emerged over the year. Both populations persisted and reproduced in all twelve trials. Cooling reduced annual coachwhip recruitment by 56%. Warming increased annual bee emergence by 23% but the following January stock by only 2%. The largest sampled budget discrepancy was below 4.2 × 10⁻¹⁰.

This experiment varies one input for one year. It cannot establish persistence through repeated cold years or capture how a different climate would also change rain and storms.

## Local loss and recruitment

Four 15-year histories supplied the starting populations on day 121. For each coast, [five 90-day trials](../../tools/asset-studio/dune-recruitment.mjs) shared tides, weather and the same five resolved 48 m stretches. Removal exported tissue before opening the trial budgets. Food, plants and shelter remained in place. The centre stretch recorded adult movement across its boundaries and the young that matured there separately. Local emergence can include offspring of newcomers.

| Loss | Bee adults after 90 days | Bee emergence | Coachwhip adults after 90 days | Coachwhip maturation |
| --- | ---: | ---: | ---: | ---: |
| None | 100% | 0.11466 | 100% | 0.00647 |
| Adults only, centre | 72.1% | 0.07985 | 80.1% | 0.00648 |
| All stages, centre | 50.4% | 0.02169 | 79.6% | 0 |
| All stages, centre and both neighbours | 10.8% | 0.00286 | 40.0% | 0 |
| All stages, whole region | 0% | 0 | 0% | 0 |

Percentages average each centre's ratio to its own undisturbed adult stock at day 90. Emergence and maturation are cumulative local adult equivalents. Adults also feed, grow and die. After complete local loss, adult coachwhips returned from adjoining habitat before any new clutch could mature. Surviving nests made a larger difference to bees. No animals moved in from outside the region. The maximum budget, movement or maturation discrepancy across the 20 trials was below 5.3 × 10⁻¹¹.

The light response needs field calibration. Under unchanged temperature, the annual mean bee stock fell from 0.405 in the previous revision to 0.123 with shading. Continuing the four histories to year 21 gave January means of 0.138 bees and 0.560 coachwhips, compared with 0.103 and 0.467 at year 15. Those dates share a season but differ in weather and tidal phase. The model represents fractional populations, so it cannot estimate the fate of a last individual.

## Reproduction

Run from the project root. The chronological CPU runs use a 365-day year with a continuous lunar clock, two-hour atmosphere updates and quarter-hour ecology steps. The long experiments accept an optional regional seed to run separately. Checkpoint comparisons test the 24 successive 15-day intervals per seed with the original forcing. The recorded paired sensitivity run predates the correction that retains a gull's last meal across an opening checkpoint.

```sh
node --test tests/studio-dune-seasons.test.js tests/studio-coastal-continuity.test.js tests/studio-ecology-history.test.js
node tools/asset-studio/dune-years.mjs
node tools/asset-studio/dune-years.mjs --mature
node tools/asset-studio/dune-years.mjs --checkpoints
node tools/asset-studio/dune-recruitment.mjs
node tools/asset-studio/dune-temperature.mjs
node tools/asset-studio/established-coast.mjs
```

For the depleted control, use the seven-year [generator](https://github.com/cameornh/bardo/blob/b8d7195/tools/asset-studio/build-coastal-history.mjs) with each revision's ecology. Decode the third sample in each old archive row from base64 and gzip. Supply the resulting state to `run(seed, visit, {state, from: 0, until: 365})` with an empty visitor. This retains the original weather sequence and the old cohort sizes. Changing the number of years in that comparison would advance the weather stream to a different year.
