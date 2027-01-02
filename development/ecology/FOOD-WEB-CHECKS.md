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

The model uses that exposure as the effective sunlit share of a stand. Seedling establishment depends on light at the sand. Runner spread, grass displacement and grain filling depend on light in the grass layer. Woody expansion uses the upper layer. Flower production of nectar depends on daylight and the exposure of its own layer. Shade leaves the flowers accessible to insects. Only successful seedlings draw down seed stores. Nectar and grain draw from existing live tissue, and displaced vegetation returns to litter. This comparison predates the [local competition for minerals](#dune-roots).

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

A central pass broke sensory contact between groups in two trials. All four central passes ended with one connected school and no fish still fleeing. Two quiet controls also separated briefly, so a split by itself is weak evidence. The [checks](../../tests/studio-school-pass.test.js) also compare spacing and recovery. This original comparison retains the old submerged depth limit.

## Surface escapes

On the live beach a fish can break the surface when the escape bearing points upward. Proximity and apparent approach determine urgency. The school can pass on the direction of a fast start. A swimmer divides its available speed between climbing and horizontal travel. The preferred depth guides routine swimming. It no longer stops a rising fish.

The [column calculation](../../src/asset-studio/island-shore/surface-swimming.js) assumes a neutrally buoyant ellipsoid. Height, length and pitch set the radius normal to the local water plane. Displaced volume sets buoyancy and scales propulsion, drag and turning. Gravity acts throughout and a fully airborne fish carries its horizontal velocity. Feeding on plankton and spawn requires immersion. Strong alarms and active saves retain the stroke, pitch and velocity. Away populations still use the existing travel census, which does not resolve individual escapes.

Run `node tools/asset-studio/school-pass.mjs --surface` for paired quiet and central passes through each of the same four schools. Each row counts distinct fish out of 48. A crossing means the body centre rose through the waterline. Clearance means the entire displacement ellipsoid left the water. These are sampled at the indicated simulation rates. The CPU comparison uses the same 1.8 m/s hunter and 12-second interval as the original study.

| Water depth at centre | Bottom | Hunter depth | Crossings at 30 Hz | Crossings at 60 Hz | Clear at 30 / 60 Hz |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 m | 1 in 10 slope | 0.10 m | 0 | 0 | 0 / 0 |
| 1 m | 1 in 10 slope | 0.75 m | 22 | 23 | 0 / 0 |
| 0.75 m | Flat | 0.68 m | 28 | 29 | 1 / 1 |
| 2 m | Flat | 1.90 m | 0 | 0 | 0 / 0 |

All quiet runs had zero crossings. At the end of every pass the fish were submerged in one connected group with no alarm. In a separate [close encounter](../../tests/studio-surface-swimming.test.js), a 64 mm fish started 30 cm down with the hunter 12 cm behind and 28 cm below. Its centre peaked 3.94, 4.37 and 4.55 cm above water at 30, 60 and 120 Hz respectively. It re-entered moving downward. A hunter overhead and a deeper escape both prevented clearance.

The CPU solver samples the local surface once per movement step and integrates vertical motion in steps of at most 1/120 second. The ambient water takes the reaction. The model does not return individual impulses to the waves, resolve displaced spray, or include air drag. [Silverside observations](SOURCES.md#coachwhip-prey-and-school-escapes) motivate the comparison. These controlled passes do not establish a natural Gulf breach rate.

## Seasonal shorebirds

Wilson’s plovers now leave in autumn and return in spring. American oystercatchers stay through the year, with additional arrivals as the summer ends. The [regional observations](SOURCES.md#shorebird-passage) motivate the difference. The dates, rates and relative abundance are provisional.

On the live beach the [flyway](../../src/asset-studio/coastal-seabirds.js) divides surviving biomass between the island and a distant reserve. The calendar changes the preferred share. Only existing birds can move between the two, and losses continue while away. A plover’s preferred local share ranges from zero to one. An oystercatcher’s ranges from 0.55 to one. Local food and mortality can change total biomass, so peak abundance need not coincide with the highest local share. A survey slot represents one member of that population. Seasonal vacancies preserve the pair’s identities in the survey, and a scrape needs both partners to open a clutch.

[Feeding](../../src/asset-studio/coastal-waders.js) uses daylight, water level relative to the feeding flat, bird size and remaining prey. Gulf sand offers beach hoppers and coquinas. Bay flats also offer fiddler crabs and scallops. The regional remainder blends the habitats. Visible strikes offset the same consumer’s next demand for that prey in the same 48 m stretch. Checks cover repeated strikes, inaccessible prey, high water, a lost adult, travel, a depleted flyway and save continuity. Food assimilation, maintenance, crowding losses, litter, guano and export enter the balance. The CPU model tracks aggregate travel and attrition. Individual flight routes, distant feeding grounds and separate regional cohorts for the two species’ eggs and chicks remain unresolved.

### Calendar comparison

Four uninterrupted [history runs](../../tools/asset-studio/build-coastal-history.mjs) used seeds 733, 3191, 842 and 4253 for 15 years before the survey year. Compare these with fresh live starts at midnight on the same calendar days, using seeds 733, 3191, 4253 and 2187 to sample all four regional histories. The live starts replay local weather from the preceding checkpoint. Entries are mean local biomass above the reserve ± population standard deviation across four coasts.

| Day | Plover, generated | Plover, continued | Oystercatcher, generated | Oystercatcher, continued |
| --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 0.122 ± 0.006 | 0.117 ± 0.007 |
| 105 | 0.199 ± 0.010 | 0.209 ± 0.008 | 0.149 ± 0.005 | 0.145 ± 0.006 |
| 166 | 0.182 ± 0.010 | 0.183 ± 0.015 | 0.128 ± 0.002 | 0.124 ± 0.003 |
| 228 | 0.137 ± 0.011 | 0.141 ± 0.005 | 0.096 ± 0.004 | 0.093 ± 0.002 |
| 310 | 0 | 0 | 0.115 ± 0.005 | 0.112 ± 0.003 |

Across the 20 matched observations, correlations between local and distant stock were −0.945 and −0.941 for generated and continued plovers, respectively. Oystercatchers gave +0.365 and +0.385. Total food-supported biomass changes across the year even as the share away changes. The sample is small. In particular, fresh starts had less spread in June, and the comparison does not establish an invariant distribution.

The four coasts supplied 100 refreshed checkpoints. Replaying all 96 successive intervals with `node tools/asset-studio/dune-years.mjs --checkpoints` gave a maximum absolute state difference of 3.33 × 10⁻¹¹ or less. Across the long runs the largest sampled bird balance error was below 4.2 × 10⁻⁹, and all four prey transfer errors stayed below 10⁻⁹. Run [the passage tests](../../tests/studio-wader-passage.test.js) for the seasonal handoff and disturbance controls.

## Seeing a nest

A hungry ghost crab or grounded laughing gull now checks the view from its eyes to three points across each remaining egg or vulnerable chick. Projected area, sight distance and atmospheric contrast limit detection. Parents, flooding, approach and final contact still matter. The [plant check](../../src/asset-studio/plant-sight.js) uses the authored stems and four curved-blade segments at rest, including crown size, season and cut supports. It ignores momentary wind deflection and treats blade widths as round sections. Terrain uses three intermediate heights plus the solid obstacle query. These are local CPU checks, independent of camera detail. Unresolved regional losses still use aggregate habitat.

In the [original comparison](https://github.com/cameornh/bardo/blob/8f725b4/tools/asset-studio/nest-visibility.mjs), 45 generated gull and tern scrapes supplied 1,242 clutch days. Hold each clutch intact and unguarded. Try 12 bearings and distances per day at noon during its egg phase, skipping submerged approaches. Repeat the same sampling pattern with the scrape resurveyed 18 m inland. The dune-edge comparison changes only the experiment. Live birds keep their chosen sites.

| Location | Searcher | Dry approaches | Terrain alone | With vegetation | With vegetation and weather |
| --- | --- | ---: | ---: | ---: | ---: |
| Generated scrape | Ghost crab | 14,844 | 14,684 | 14,684 | 14,655 |
| Generated scrape | Laughing gull | 14,844 | 14,817 | 14,817 | 14,777 |
| 18 m inland | Ghost crab | 14,904 | 14,369 | 13,972 | 13,930 |
| 18 m inland | Laughing gull | 14,904 | 14,878 | 14,165 | 14,123 |

Vegetation blocked no additional searches at the open scrapes. Inland it blocked 397 crab searches and 713 gull searches. These are possible discoveries, with no egg consumption. The [sightline tests](../../tests/studio-nest-sight.test.js) isolate low and tall cover, stem removal, a moved obstacle, parental attendance, weather, chick exposure and a rotated sea oat across a tile seam.

## Nest placement

The old pair inherited a point near a roost. Now the [survey](../../src/asset-studio/shorebird-sites.js) checks 36 locations across a 48 m stretch and nearby gaps at up to four promising patches. A scrape needs an unblocked centre, at least 10 cm of clearance above the sea level offset and a grade below 35% across the footprint. Sixteen vertical probes in a 1 m radius count vegetation 2 cm to 1 m high and taller cover up to 4 m. Both birds favor open approaches. Relative preference for low cover peaks at 65% for gulls and zero for terns. Those are estimated weights. A pair can accept a less favorable plot or find no usable site. [Saved territories](../../tests/studio-shorebird-sites.test.js) retain their positions after a cut, reload or return visit.

Run `node tools/asset-studio/nest-sites.mjs` on day 136, seven stretches each on coasts 733, 3191, 842 and 4253. The control hides vegetation during selection only. Measure both sets of sites with the plants present. Bare means no hits. Sparse includes bare through less than 25% total cover. Low cover is mean ± population standard deviation across scrapes.

| Search | Bird | Sites | Bare | Bare or sparse | Over 50% low cover | Low cover | Mean inland distance |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Terrain alone | Laughing gull | 19 | 15 | 16 | 0 | 4.9 ± 10.8% | 31.0 m |
| Terrain alone | Royal tern | 28 | 21 | 22 | 1 | 7.4 ± 14.9% | 32.6 m |
| With plants | Laughing gull | 19 | 1 | 1 | 1 | 33.6 ± 12.2% | 54.8 m |
| With plants | Royal tern | 28 | 23 | 27 | 0 | 1.6 ± 3.6% | 32.2 m |

Terns usually found the open ground described in the [Gulf references](SOURCES.md#nest-placement-and-seed-survival). Gulls used more low vegetation, though only one plot exceeded the preferred half cover. Available vegetation, probe resolution and the limited search all constrain this comparison. This earlier survey tests one territory per breeding species per stretch. The [later comparison](#neighbouring-nests) lets neighbours search together.

Repeat `node tools/asset-studio/nest-visibility.mjs` with those 47 scrapes and canopy samples every 15 days. Over 1,296 clutch days, 15,536 approaches were dry. A ghost crab saw the clutch 14,103 times with terrain alone, 10,342 with plants and 10,319 with plants and weather. The corresponding gull counts were 14,877, 10,210 and 10,185. Nest counts, placement and the regional canopy changed since the original comparison. Compare columns within a run to isolate screening.

## Seed survival

Each 48 m stretch tracks three fruit stocks. Grass grain fills during the sea oat season. The share of bee visits attributed to railroad vine follows its share of open flowers. Other fruit and grain from earlier saves retain the mixed response. [Seed lots](../../src/asset-studio/dune-seed-bank.js) retain their origin and dormancy while loose, carried by mice or buried. The same appetite draws from the local mixture. Moving or releasing seed transfers its existing mass. Loss feeds litter and establishment pays for new tissue. Seedlings, stolons, rhizomes and expanding crowns compete for the same openings. Vegetative spread redistributes cover at the existing biomass.

The [regional evidence](SOURCES.md#nest-placement-and-seed-survival) supports a chilling requirement in Panhandle sea oats and a hard coat in railroad vine. Cool, damp and relatively fresh sand releases a fraction of remaining dormant grain at each step. Moving sediment can abrade a coat, with less wear in a cache. A permeable seed decays faster in moist soil. The rates, burial protection and temperature response are estimates. A bed holds a distribution of requirements by mass. It cannot locate individual seeds.

Run `node --test tests/studio-seed-dormancy.test.js`. In initially bare sand after 30 days at 5 °C with rain, 92.2% of the oat seed survived. Of the survivors 88.8% had left dormancy. None germinated in the cold. Seven warm days established 2.60% of the original mass in the grass layer. Without rain 99.6% survived and none left dormancy. Continuous warmth alone released none. Intact vine seed did not respond to chilling followed by warmth. In warm moving sand for 30 days, 23.44% of the original vine seed mass established in the pioneer layer. The tests also compare downwind and upwind stores, mouse collection, save and worker transfers and a bed without any seed or survivors.

In the first trial, oat seed stopped supplying unrelated plants. Only grass could spread across gaps and by the last January the mean pioneer fraction had fallen to 0.0066. Giving creeping stems a faster spread rate than grass raised the mean to 0.2292 and overgrew the reference coast in the [arrival test](../../tests/studio-ecology-history.test.js). In that run, scrub retained only 0.07–0.11% of rooting space. A year on coast 733 showed that overwash dominated the loss of established scrub.

Grass and low runners now start at the same estimated daily rate of 0.022 before light, salt and the local bed affect them. In the [ridge test](../../tests/studio-seed-dormancy.test.js), keep total plant cover fixed and replace exposed low plants with rooted foredune. The model estimates that fraction of the shore has a protective crest. Water passes through gaps. Among crests, the estimated fraction overtopped increases linearly with normalized wash. The resulting shelter reduces direct losses of scrub in a moderate surge. It makes no difference in calm weather or complete inundation. This approximates exposure within a stretch, without moving water or changing terrain. Burial and seed bed moisture still use the shared surface. Removing all plants and all seed still leaves bare sand.

The [history builder](../../tools/asset-studio/build-coastal-history.mjs) integrates automatic weather on four coasts for 15 years before the sample year. In its daily callback compare days −245 and −65 with days 120 and 300. Sum each type across loose, carried and buried seed. Fractions report the ready share of survivors. Stocks are regional indices. Spread is the population standard deviation across the four coasts.

| Calendar day | Year | Sea oats ready | Vine ready | Total seed | Beach mice | Seed and mouse correlation |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 121 | Prior | 65.71 ± 0.47% | 42.76 ± 0.45% | 0.1020 ± 0.0060 | 0.0811 ± 0.0058 | 0.985 |
| 121 | Sample | 64.36 ± 0.68% | 42.20 ± 0.98% | 0.1026 ± 0.0043 | 0.0787 ± 0.0020 | 0.444 |
| 301 | Prior | 1.42 ± 0.04% | 43.05 ± 0.31% | 0.6523 ± 0.0104 | 0.0725 ± 0.0019 | −0.536 |
| 301 | Sample | 1.37 ± 0.16% | 43.89 ± 0.26% | 0.6769 ± 0.0131 | 0.0719 ± 0.0022 | 0.834 |

The seasonal contrast repeats. With only four coasts even the sign of the autumn correlation changes. In the last two January samples, mean pioneer cover was 16.18% and 16.09%. Scrub occupies 0.15–0.26% of rooting area in the final January, up from the second trial but below the previous archive’s 0.39–0.55%. Woody recruitment still depends on mixed seed and the exposed seed bed. Neither scrub abundance nor the joint distribution is established as stationary.

All 100 regional checkpoints contain the evolved lots. Run `node tools/asset-studio/dune-years.mjs --checkpoints` to replay the 96 adjacent transitions. The largest absolute state difference was 3.70 × 10⁻¹¹. Across daily checks of fruit, seed, caches, litter and the marine balance, the largest absolute residual was 1.06 × 10⁻⁷.

## Ray diets

The [northern Gulf observations](SOURCES.md#rays-and-oysters) motivated adding burrowing sand amphipods to the diet of [visiting cownose rays](../../tests/results/shell-island-field-guide/cownose-ray.webp). At each 48 m stretch, accessible scallops and amphipods contribute to a single encounter rate. Grass screens the scallops. More encounters attract more searching effort, with one limit on intake. A visible catch withdraws local prey immediately and replaces part of the school's next meals. Tissue leaves with the school and waste returns to the bed.

The [feeding tests](../../tests/studio-ray-diets.test.js) compare a dive with a strike too high above the bed, removal of either prey, depletion in one stretch, a cold departure, a full feeding allowance and a saved passage. Resident Atlantic stingrays search more for worms and shrimp when swimming crabs are scarce.

The [regional history run](../../tools/asset-studio/build-coastal-history.mjs) advanced four climates for 15 years before the comparison year. These are CPU stocks and meals from the first to last midnight of that year. Counts include all 365 midnight surveys. Diet shares are simulated mass fractions. The search weights and rates are provisional.

| Seed | Midnights with cownose rays | Amphipods eaten | Scallops eaten | Amphipod share | Worm share for resident stingrays |
| --- | ---: | ---: | ---: | ---: | ---: |
| 733 | 142 | 0.08108 | 0.03040 | 72.73% | 58.29% |
| 3191 | 140 | 0.08413 | 0.03070 | 73.27% | 60.29% |
| 842 | 137 | 0.08150 | 0.03055 | 72.73% | 58.03% |
| 4253 | 139 | 0.08131 | 0.03050 | 72.72% | 58.87% |

The four runs included both kinds of bivalve, swimming crabs, worms and shrimp in resident meals. Visiting rays represent adults at barrier islands. The model omits estuary nursery diets. The largest discrepancy across all 96 saved intervals was 3.26 × 10⁻¹¹. Replaying each first checkpoint to year end reproduced the daily stocks of both rays, amphipods and scallops within 10⁻¹³ of continuous operation. The largest meal transfer error was below 3.1 × 10⁻¹² and the cumulative marine balance error stayed below 1.1 × 10⁻⁷.

## Eastern oysters

[Living oysters](../../tests/results/shell-island-field-guide/eastern-oyster.webp) need an exposed, sufficiently flat patch of tidal rock clear of existing settlements. Larval encounters accumulate over immersed area and time. The plankton pool supplies the founding tissue. Feeding draws from the local phytoplankton supply as the valves open. Low oxygen limits clearance. Burial and exposure stop it. Unassimilated food, maintenance losses and dead tissue return to sediment.

The [oyster tests](../../tests/studio-eastern-oyster.test.js) census seed 2187 from stretch −12 through 11. Starting populations replay five years of shared tides at four-hour intervals using the current food, oxygen, wind and rock surface as boundary conditions. The fast valve response follows the opening tide. This is a finite approximation. It excludes historical changes in the substrate, past blooms and storm sequences.

| History | Occupied sites out of 145 | Stretches occupied out of 24 | Mean length | Standard deviation | Mean age |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5 years | 138 | 9 | 65.5 mm | 19.4 mm | 1.51 years |
| 20 years | 134 | 9 | 67.1 mm | 17.5 mm | 1.41 years |

The same stretches held live oysters. The largest difference was three animals in one stretch. Older cohorts tended to be larger in both runs. Without larval supply the test stretch stayed empty. The live tests cover finite food and sediment, vacant sites after death, resettlement, loss of the rock, handling, sinking, resumed feeding, travel and restore.

Two hinged ellipsoids approximate the shell for contact. Small surface flutes affect appearance only. A 9 mm amphipod found a route under a valve with 4.05 mm of clearance. A body scaled sixfold could not fit. Lifting the shell exposed the occupant. This measures the shelter available in a live cluster. The model does not yet accumulate a reef from dead shell or track oyster larvae separately from other plankton.

## Returning Gulf visitors

On the live beach, a [passage](../../src/asset-studio/coastal-migration.js) draws from the animals still on that route. A school leaving after feeding returns its surviving tissue to the same offshore population. Cold water, the seasonal window and inadequate food can still prevent a visit. This lets the beach recover from a local absence while a route that has lost all of its animals stays empty.

The [offshore calculation](../../src/asset-studio/island-shore/passage-shelf.js) treats the survey as one of four feeding grounds. Local attraction is the feeding response relative to that at typical prey density. The share arriving equals this attraction divided by the sum over all four grounds. The other three have unit attraction. A school stays longer on a rich feeding ground. Timing and area are estimates. [Northern Gulf surveys and the mackerel assessment](SOURCES.md#returning-gulf-visitors) support seasonal exchange, with different movements for different species.

Each offshore ground receives a flow of prey equivalent to one typical stock per 90 days. Separate flows represent bottom prey, fish and small fry outside the beach food web. Let F denote the combined daily supply for a route, M its offshore biomass and r the daily ration per unit biomass. Predators take FrM/(F + rM). Of this, 24% enters visitor biomass and the balance leaves as waste. Maintenance and mortality consume biomass in proportion to time offshore. The regional history starts at the positive equilibrium for an isolated offshore population. Older saves retain existing local animals, catches and payments and subtract the local stock from this estimate when opening the offshore account.

### Winter and return

In the [isolation trials](../../tests/studio-gulf-passage.test.js), send the three schools offshore, simulate 90 days of winter in quarter-hour steps and restore from a save halfway through. Compare the next arrival on day 155 in 26 °C water with the same local prey. Values are normalized biomass.

| Visitor | Offshore food available | Offshore food withheld | No surviving donors |
| --- | ---: | ---: | ---: |
| Cownose ray | 0.07026 | 0.04127 | 0 |
| Spanish mackerel | 0.04283 | 0.02077 | 0 |
| Atlantic brief squid | 0.01169 | 0.00191 | 0 |

All three empty routes stayed empty for a further 90 warm days. In 100 equally spaced encounter ranks on a submerged stretch, withholding food reduced the number eligible to appear from 100 to 63 for rays, 95 to 46 for mackerel and 73 to 12 for squid. These are occupancy checks on the same potential sightings. They do not measure animals per stretch.

After a 50% loss and 30 days with food, each school recovered partially. Halving the quarter-hour step changed the returning mass by less than 0.01%. The assumed offshore turnover times are 900, 365 and 90 days respectively. These comparisons measure sensitivity to those assumptions. Individual travel, recruitment and local survival rates need field evidence.

### Twenty years on four coasts

Run the [regional generator](../../tools/asset-studio/build-coastal-history.mjs) on the CPU with automatic weather, no local observer and seeds 733, 3191, 842 and 4253. Continue to day 1825 after the 15-year history. The first column samples January 1 and every 15 days through day 331 in the archive year. The second uses the same dates in the following four years. The 92 and 368 observations include days without a school. The table gives mean nearshore biomass and population standard deviation in regional units.

| Visitor | Archive year | Next four years |
| --- | ---: | ---: |
| Cownose ray | 0.02464 ± 0.03378 | 0.02472 ± 0.03369 |
| Spanish mackerel | 0.02059 ± 0.03124 | 0.02053 ± 0.03116 |
| Atlantic brief squid | 0.00911 ± 0.00800 | 0.00881 ± 0.00804 |

Mackerel and squid were both present on 21.7% of archive dates and 20.7% of later dates. Their biomass correlation was 0.197 and 0.180 respectively. Four weather histories provide a limited check on seasonal consistency. The comparison leaves long-term invariance unproven.

On the Intel MacBook Pro with Node 22.22.2, `node tools/asset-studio/dune-years.mjs --checkpoints` reproduced all 96 adjacent intervals to within 3.30 × 10⁻¹¹ across the saved fields. The maximum daily visitor balance error in the 20-year runs was 3.44 × 10⁻¹². The largest error across the [wider accounts](../../tools/coastal-recovery.mjs) on the 15-day surveys of the last ten years was 1.16 × 10⁻⁷.

### Squid catches

Mackerel and squid now have to overlap within a 48 m stretch for a background catch. Up to 64 stretches resolve individually and the rest share a pooled estimate. A visible strike takes squid from the stretch containing the prey and credits the same feeding ground with the meal. Neighbouring schools exchange through movement. The unobserved search subtracts local payments for up to half an hour. Mackerel growth, material recycled to sediment and overflow account for the loss. A separate entry covers squid removed by other predators.

The tests separate two well-fed schools, then bring them together. Only the second arrangement produces a catch. A strike across a boundary stays spent through restore and leaves distant feeding unchanged. Removing animals from 132 successive stretches keeps the represented schools and the pooled remainder in balance. The [transfer check](../../tools/coastal-recovery.mjs) also catches deliberate discrepancies in predator intake, exported waste and the offshore inventory.

## Feeding before settlement

On the live coast, Florida pompano and southern flounder now pass through three [feeding sizes](../../src/asset-studio/coastal-fish-nursery.js). Their eggs mix offshore. Each stretch receives a share of that hatch according to local oxygen. In each quarter hour, larvae and anchovy fry compete for the protists, zooplankton and oxygen present at the start of feeding. Larger mouths shift effort toward larger prey. A shortage slows development and increases mortality. Waste and dead larvae enter the sediment up to its capacity and excess leaves the system. Survivors of the final stage join the mobile fish stock.

The [feeding studies](SOURCES.md#feeding-before-settlement) inform the order of prey sizes. The 28 and 36 days are reference times at full ration and reference temperature. Intake allows about half a unit of growth per unit entering a stage over its nominal duration. Rates and sizes are approximations. The coast resolves 48 m stretches, up to 64 individually out of 128. It pools the rest. This represents drifting cohorts and local feeding, with no individual larval trajectories. Saves keep their stocks. A legacy pool with unknown ages divides equally among stages of equal mean duration. Known flounder sizes carry through.

The [nursery tests](../../tests/studio-shelf-nursery.test.js) deplete each limiting resource, force three cohorts to divide one small ration, fill the sediment, restore an older coast and continue another through a save. No young fish advance on empty prey pools or at the oxygen reserve. Each cohort advances at most one stage per step.

### Finding fish in the trough

All 100 checkpoints on 376f108 had less than 1.5 × 10⁻¹⁵ units of pompano above the solver reserve. Predators could spend their full search effort on a scattered remnant. For [unobserved encounters](../../src/asset-studio/coastal-diets.js), the probability of finding an occupied stretch is now 1 − exp(−λ), with λ the local edible stock relative to a reference stretch times its survey count. The counts are four pompano or 24 schooling fish. This assumes independent encounters. A visible fish is already located. At zero stock the expected catch vanishes. There is no minimum population or compensating restock.

### Recovery after local removal

The [older test](../../tests/studio-pompano-recovery.test.js#L112) stops at day 65. Extending the same setup gave the first settler on day 68 on both 376f108 and this revision with the historical rules. On day 65 the accumulated settlement credit was 0.001920, just below the 0.001960 needed for one small fish. The test and its cutoff are unchanged.

Using the live feeding rules from a fresh experimental start gave day 337. To check established populations, hold the day 170 terrain and survey sites fixed at seed 2187. Initialize the ecology with the normal history and steady arrival weather for seeds 2187, 9031, 1 and 6. All four surveys began with four pompano and feeding larvae offshore. Remove the pompano from Gulf stretch 0, leave no neighboring residents, unload the stretch and advance the ecology and trough daily with the calendar wrapping at 365. Restore on day 20. The first new settlers arrived on days 341, 338, 343 and 343 respectively. These are model delays after a deliberate loss. Field timing and immigration under ordinary neighbor access still need comparison.

### Matching seasons

On the Intel i9-8950HK with Node 22.22.2, the [regional generator](../../tools/asset-studio/build-coastal-history.mjs) ran on the CPU for 20 years with automatic weather on seeds 733, 3191, 842 and 4253. After 15 years, sample days 0 through 330 every 15 days, then the same dates in the following four years. The table gives mean ± population standard deviation in nutrient equivalents above the reserves. It compares 92 starting observations with 368 later ones.

| Stock | Starting year | Following four years |
| --- | ---: | ---: |
| Pompano inshore | 0.19762 ± 0.04493 | 0.19586 ± 0.04336 |
| Pompano larvae | 0.000425 ± 0.000597 | 0.000418 ± 0.000582 |
| Flounder inshore | 0.58832 ± 0.13473 | 0.59106 ± 0.14100 |
| Flounder larvae | 0.02946 ± 0.04023 | 0.02968 ± 0.04078 |
| Grass ceriths | 0.02990 ± 0.00849 | 0.03037 ± 0.00856 |
| Grass flat isopods | 0.02059 ± 0.00585 | 0.02091 ± 0.00592 |
| Variegated urchins | 0.03620 ± 0.01112 | 0.03762 ± 0.01084 |

Pompano and royal tern stocks had correlations of −0.750 and −0.737. Correlations of ceriths with blade film were 0.713 and 0.661. For urchins with living grass they were 0.731 and 0.677. These include shared seasonality. Across the 100 archived dates inshore pompano ranged from 0.119 to 0.273. The largest sampled imbalance in either fish account was below 6.4 × 10⁻¹¹. The largest across the broader food web checks was below 1.04 × 10⁻⁷. Running `node tools/asset-studio/dune-years.mjs --checkpoints` reproduced all 96 transitions to within 3.80 × 10⁻¹¹. The comparison covers four regional histories without local disturbances or individual hunters.

## Movement across a meadow

The [local trial](../../tests/studio-meadow-foraging.test.js) gives grass ceriths and grass flat isopods access to the film per unit of blade area. Urchins eat the blades themselves. Each animal slows while handling food. Available oxygen limits both feeding and travel. For unresolved animals, half the departing stock goes to each neighboring stretch. All departures use the opening distribution so arrivals cannot move again in the same step. The rate is an effective exchange between stretches, with no knowledge of food at the destination. Individual animals use the same division of active time on their own paths. [Habitat choice observations](https://pubmed.ncbi.nlm.nih.gov/28308048/) motivate separating food and cover. The travel rates are provisional.

Start seed 2187 on day 170. Add 0.02 units of marine nutrients each hour for four days at Gulf stretch 0 and follow four more days with no input. Values are differences from stretch 1. The control resolves the same sites without enrichment.

| Hour | Blade film | Living grass | Ceriths | Isopods | Urchins |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 48 | +0.05389 | +0.05790 | +0.00529 | +0.00347 | +0.00107 |
| 96 | +0.03421 | −0.02501 | +0.00793 | +0.00551 | +0.00121 |
| 192 | −0.00369 | −0.02043 | +0.00041 | +0.00046 | −0.00117 |

The extra film persisted as living grass fell behind its neighbor. Urchin stock lagged the loss of blades. A reload at hour 76 preserved the differences to within 10⁻⁹. Isolated movement checks hold growth and losses at zero. Adding only film retains the two film grazers and leaves urchin movement unchanged. Spreading the same film over more grass reverses that response. Without blades, none of these grazers can feed.

## Neighbouring nests

A second pair can find a gap near an established nest. The [survey](../../src/asset-studio/shorebird-sites.js) starts from the [existing habitat search](#nest-placement). A 48 m stretch supplies at most one pair per species. They keep their original census and food accounts wherever they nest. The two resident gulls keep their independent 42% chances of prospecting, now drawn from a repeatable stream so the next stretch can reconstruct the same decision. Both members of a breeding pair share one clutch.

To limit the search on a long shore, give each stretch a seeded priority. Stretches that see the same highest priority in their immediate neighbourhood search together, in priority order. This partitions the coast into groups of one to three stretches. A pair can check its own beach and investigate an immediate neighbour’s occupied area within the group. For each earlier nest of the same species it tries twelve gaps at different bearings out to two defended widths beyond contact. The same tests for dry ground, grade, landing space and cover apply throughout. A near neighbour at distance d multiplies the habitat weight by 1 + 8 exp(−d / (2D)), using the nearest conspecific and defended distance D. No visitor guarantees settlement.

| Assumed distance | Laughing gull | Royal tern |
| --- | ---: | ---: |
| Radius occupied by a seated adult | 23 cm | 14 cm |
| Defended distance to a visible conspecific | 1.25 m | 32 cm |

The footprints cannot overlap, even between species. A stem blocking the line between two sitting adults at 16 cm lets them nest inside the defended distance. At the outside of a search area the model leaves half that distance clear. A saved nest reserves space even if its owner comes later in the reconstructed search. It attracts neighbours only after its turn. [Checks](../../tests/studio-colony-spacing.test.js) remove the screening stems, inundate the entire beach, reverse the loading order, preserve two adult identities and revisit an archived stretch after the available space changes.

Run `node tools/asset-studio/colony-spacing.mjs`. On calendar day 136, survey 24 stretches on each of four shores, with 36 primary plots per stretch. Count dense low cover where more than half the 16 probes in a one-metre radius intersect growth under 1 m tall and clear the taller layer. Compare the same applicants on identical geometry, first withholding prospective neighbours and then including them. Distances are from the inner 20 stretches per shore to the nearest surveyed pair of the same species. The remaining stretches provide a buffer.

Of 3,456 primary plots, 50 had dense low cover. Of the 3,138 usable by gulls, just 34 had that cover, spread across 29 of the 96 stretches. Gulls used gaps in vegetation much more often than terns did. In the table, sparse means under 25% total cover. The cover and site counts include all stretches. The last four columns use the interior sample and count each focal pair once, so two mutual neighbours both count.

| Bird and search | Nests | Mean low cover | Dense | Sparse | Under 1 m | Under 3 m | Minimum (m) | Nearest, mean ± SD (m) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gull, independent | 55 | 41.8% | 8 | 4 | 0/44 | 0/44 | 14.27 | 51.21 ± 30.81 |
| Gull, shared | 55 | 40.9% | 10 | 6 | 3/44 | 17/44 | 0.72 | 39.67 ± 40.77 |
| Tern, independent | 96 | 2.6% | 0 | 94 | 0/80 | 0/80 | 6.34 | 40.87 ± 11.02 |
| Tern, shared | 96 | 1.9% | 0 | 95 | 44/80 | 44/80 | 0.32 | 24.18 ± 28.70 |

The [field observations](SOURCES.md#neighbouring-nests-and-dune-roots) inform the ordering of distances and the effect of a screen. The small groups represent a few neighbours on a long beach. The model cannot reproduce a rookery of thousands or estimate population density from the spacing of these scrapes. It surveys established territories at arrival and preserves them through later seasons.

## Dune roots

Previously, the regional growth equation could supply foliage without a rooted patch, and the nutrient equation could remove minerals independently of that growth. In the live beach, each 48 m bed now takes up minerals after guano, decay, leaching and redistribution. The calculation uses the same local stocks as seed, litter and feeding. There are 128 stretches in the regional budget. Up to 64 have distinct balances and the rest share the remainder. The CPU updates them alongside the existing succession step. No camera input enters the calculation.

The [shared calculation](../../src/asset-studio/coastal-succession.js) estimates active root surface from vigor times cover, weighted by 1 for low plants, 1.35 for the grass layer and 1.1 for scrub. Write R for their sum and N for minerals above the 0.08 reserve. The available fraction N / (N + 0.4 + 0.4R) decreases as neighbouring roots draw from the same soil. Seasonal activity, the freshwater lens and moderate burial set the uptake capacity. Positive burial contributes at twice its former rate before limitation, giving the earlier stimulus at half availability. Deep burial can still destroy tissue. The reference root surface is 0.9 per unit vigor, roughly 0.15 low cover and 0.55 grass cover with little scrub.

At every step each group receives the same fraction of its demand when soil or space for tissue limits total production. No group takes first pick. Growth costs 0.8 normalized soil units per unit of the existing vigor index. This conversion links two simulation indices whose scales were originally set independently. The optical area of each layer includes its own share of new growth. Older tissue remains mixed within the stretch, so the model carries the resulting cover and stock differences forward without retaining separate mineral reserves for each species. Existing stems can still spread into gaps, and a seedling pays for its initial growth from the seed.

The [numerical controls](../../tests/studio-root-competition.test.js) vary root cover, mineral availability, production capacity and space. In a mixed patch with 20% cover in each group, unit vigor, 0.6 accessible minerals and 0.1 capacity, low plants take up 0.01045 compared with 0.01235 alone. A depleted bed gains no new tissue from the soil. Adding 0.6 local units to one stretch increases growth there while the next stretch retains its balance. Restoring mid-experiment gives the same debit. The combined change in soil, vegetation and litter closes within 10⁻¹¹ in this isolated test. The full weather step charges the soil once.

In a closed dune experiment the soil and weather step is absent. There is no external production in that case. Giving the food web a second source of growth based on warmth alone broke five [conservation checks](../../tests/studio-dune-seasons.test.js). They now cover that boundary independently of the coupled test.

### Dune cover over twenty years

Use the [regional generator](../../tools/asset-studio/build-coastal-history.mjs) on seeds 733, 3191, 842 and 4253 with automatic weather and 15-minute ecology steps. Continue each coast uninterrupted through year 20. After 15 years compare days 0 through 330 every 15 days with the same dates over the next four years. Values are means ± population standard deviations. Cover is a fraction of the stretch. Soil and vigor include the reserves. Uptake is the amount in the final 15 minutes before each sample. Animal stocks are normalized adult units.

| Quantity | Starting year, 92 observations | Following four years, 368 observations |
| --- | ---: | ---: |
| Pioneer cover | 0.13014 ± 0.00672 | 0.13722 ± 0.00732 |
| Foredune grass cover | 0.57318 ± 0.02337 | 0.57667 ± 0.01781 |
| Scrub cover | 0.00103 ± 0.00022 | 0.00072 ± 0.00012 |
| Soil minerals | 0.75675 ± 0.13822 | 0.77001 ± 0.13467 |
| Vigor | 0.75971 ± 0.17848 | 0.77195 ± 0.16953 |
| Pioneer uptake | 0.006397 ± 0.002179 | 0.006907 ± 0.002249 |
| Grass uptake | 0.038363 ± 0.013832 | 0.039398 ± 0.013314 |
| Scrub uptake | 0.000056 ± 0.000024 | 0.000040 ± 0.000015 |
| Leafcutter bees | 0.04382 ± 0.01118 | 0.04522 ± 0.01128 |
| Coachwhips | 0.58924 ± 0.06305 | 0.63411 ± 0.06188 |

The correlation between soil and vigor went from 0.650 to 0.641. Soil and grass uptake went from 0.766 to 0.753. Grass cover and uptake went from 0.439 to 0.465. The weaker relationship between pioneer cover and uptake changed sign, from −0.074 to 0.068. Each observation is taken at midnight, so these uptake measurements describe one time of day.

Two earlier trials showed how strongly the result depends on the production law. Applying the mineral limit again to spread from stored tissue pushed pioneer cover below 1% on all four coasts by year nine. Removing that second penalty while using equal numerical units for soil and vigor and a reference root surface of 0.8 still left bees declining from 0.00141 to 0.00071 in the matched samples. The current conversion and root coefficients are estimates. No bee or vegetation stock is reset during the run.

The largest sampled [food web imbalance](../../tools/coastal-recovery.mjs) was 1.09 × 10⁻⁷. Run `node tools/asset-studio/dune-years.mjs --checkpoints` to replay each interval between the 100 archived states. All 96 comparisons agreed within 3.72 × 10⁻¹¹. That verifies continuity at the saved dates. The older woody stands still thin out, with mean scrub cover falling from 0.103% in the starting year to 0.064% in the final year. Pioneer cover and coachwhip stock also trend upward. Four coasts and five matched years leave long-term equilibrium unproven.

## Grass and buried prey

The [feeding and movement tests](../../tests/studio-grass-and-buried-prey.test.js) cover two links in the [natural roster](DIVERSITY.md). See the [species evidence and limits](SOURCES.md#grass-and-buried-prey).

**Seaside grasshopper (19).** Eggs overwinter, nymphs graze and adults supply the next eggs. The foredune share of rooted cover limits the accessible fraction of foliage above the 0.15 reserve. Removing grass cover or exhausting the local leaf stock stops intake. Litter cannot substitute. Racerunners can take both mobile stages and tiger beetles take nymphs. The live survey samples the time already paid for by grazing, so loading a stretch or watching an insect feed never bills the same plant stock twice. Grasshoppers feed at the base of a tuft. The foliage budget tracks loss across the patch. The hind legs need support to transmit a push. Lowering the bed under the same startled insect removes its launch.

On seed 2187, day 205, the broad dry backshore placed most grass well inland of the former survey strip. In five Gulf sectors from −2 through 2, none of the 33 insects in the first placement trial found a tuft in 30 seconds. Using the local backshore width, grass establishment and clonal cover gave 30 active insects. In the undisturbed opening survey, 23 had a reachable tuft and 22 were grazing. With a 1 m/s wind, 24 grazed at least once in 30 seconds at 30 steps per second. The same 24 found food when started at their search sites. The initial pose uses the resting distance at the end of a short unobstructed approach. After disturbance the feet have to cover the distance. The comparison holds plant sites and regional supply fixed during the walk.

**Atlantic croaker (20, 21).** A seasonal school draws on a finite shelf population and returns its surviving mass. The fish share a time budget between clam worms and sand amphipods. Only prey above the 0.02 reserve contribute. At regional resolution the reachable fraction is 1 − exp(−reach / mean burial depth), with mean depths of 18 and 7 mm respectively and reach of 5.8% of body length. A visible catch uses the moving lip, local bed and nearest accessible prey surface. A worm beyond reach, a turned head and an empty feeding ground each prevent a catch. Tail effort reacts against water, and a current displaces the fish. On day 170 of the same seed, nine croakers searched among ten prey held at their surveyed locations for three minutes. One croaker reached and ate a prey animal. This checks encounter geometry only. The model represents adults on passage. It does not resolve offshore spawning or a juvenile nursery.

**Ongoing world.** Rebuilt four joint CPU histories with [the regional generator](../../tools/asset-studio/build-coastal-history.mjs) and continued each through year 20. Compare the 23 dates spaced 15 days apart from calendar days 1–331 of year 16 with those dates in years 17–20. Entries are means ± population standard deviations across 92 and 368 observations. The first three rows are stage stocks and the last two are nutrient equivalents.

| Stock | Archived year | Following four years |
| --- | ---: | ---: |
| Grasshopper eggs | 0.40736 ± 0.19996 | 0.47894 ± 0.22859 |
| Nymphs | 0.13219 ± 0.11047 | 0.16333 ± 0.13443 |
| Adults | 0.05429 ± 0.05991 | 0.07150 ± 0.07890 |
| Croaker inshore | 0.003265 ± 0.003070 | 0.003287 ± 0.003058 |
| Croaker offshore | 0.022865 ± 0.003020 | 0.022821 ± 0.003026 |

The adult–foredune correlation was 0.801 then 0.806, nymph–adult 0.608 then 0.640, and inshore–shelf −0.879 then −0.880. Grasshopper abundance was lower in the archived year. Averaging all 25 surveys per coast per year gave adult stocks of 0.0900 in year 6, 0.0436 in year 14, 0.0500 in year 16 and 0.0780 in year 20. The finite sample captures variation but cannot establish statistical invariance. No croakers were inshore on sampled days 1–61. They occupied 72.2% then 73.6% of samples from days 151–271. The maximum grasshopper transfer error was below 3.4 × 10⁻¹³. Replaying all 96 adjacent checkpoint intervals with [dune-years](../../tools/asset-studio/dune-years.mjs) gave a largest absolute difference below 3.1 × 10⁻¹¹.

## Shallows and oyster beds

[Species sources](SOURCES.md#shallows-and-oyster-beds) · [Feeding, handling and restore checks](../../tests/studio-reef-and-flats.test.js) · [Travel census](../../tests/studio-wildlife-travel.test.js)

**Snowy egret (21).** A seasonal visitor divides its population between the island and distant feeding grounds. The hourly feeding budget integrates the accessible fraction of a flat within 16 cm of its preferred elevation. On the beach a bird searches the actual flat, rests on the bank after dark and can leave a flooded site. Water must be at least 12 mm deep and within standing reach (32% of length, about 19.5 cm for a 61 cm bird). Vegetation limits detection. The bird must plant a foot and bring its bill to the shrimp. A visible capture counts against the same local feeding allowance after restore.

A 61 cm bird reached a shrimp in 11 cm of water. The same prey survived at 1 and 33 cm. Halving the bird’s size took the 11 cm flat out of reach. The checks also remove support and prey separately. The water window, search rate and seasonal shares are model parameters. Only grass shrimp are on this visitor’s menu so far. There is no local egret nest cycle.

The [regional histories](../../tools/asset-studio/build-coastal-history.mjs) used 733, 3191, 842 and 4253. Sample every 15 days from day 0 through 330 after 15 prior years and repeat those phases over the next four years. The table gives mean ± population standard deviation in regional stock units, excluding the 0.02 local reserve.

| Stock | Opening year, 92 samples | Following four years, 368 samples |
| --- | ---: | ---: |
| Egrets on the island | 0.06785 ± 0.02338 | 0.07621 ± 0.02540 |
| Egrets away | 0.01649 ± 0.01811 | 0.01782 ± 0.01917 |
| Grass shrimp | 0.06852 ± 0.02449 | 0.06875 ± 0.02254 |

The correlations of local egret stock with distant stock and shrimp were −0.349 and 0.612 initially, then −0.501 and 0.677. Later mean local egret stock was about 12% higher. The comparison leaves room for interannual variability and drift. Absolute sampled stock balance errors stayed below 1.7 × 10⁻¹² for adults and 2.6 × 10⁻¹¹ for shrimp. Replaying all 96 intervals between adjacent archived checkpoints differed by less than 3.7 × 10⁻¹¹.

**Atlantic oyster drill (16).** The model draws on the Atlantic side of the island’s references, including coastal Georgia. Immersed reef edges admit adults from neighbouring bottom habitat at a rate proportional to wet time, patch diameter and salinity. Their incoming tissue is counted separately. The foot creeps along connected support in the high-drag limit. Each snail searches within five lengths, turns, approaches and extends its feeding organ to a site on the upper valve. At full immersion the assumed rate for a 30 mm snail is 17 micrometres per ecological hour. A single hole records removed depth and bearing on each valve. Rotation carries it with the shell. A pause leaves the work in place. On penetration, tissue transfers once to the snail and sediment. The test doubles the thickness of the remaining target and checks that the meal takes longer. Egg capsules, hatchlings, other prey, shell mineral and lasting deposits remain open.

For seeds 2187, 733, 842 and 3191, compare Gulf sectors −12 through 11 after five and twenty years ending at the same tide. Run the oyster and drill steps together at four-hour tidal midpoints with each sector’s present food supply as a fixed boundary. The 96 stretches had 539 candidate oyster sites in both runs. This samples local history without billing the live plankton supply for old meals.

| Observation | Five years at load | Twenty-year comparison |
| --- | ---: | ---: |
| Living oysters | 462 | 439 |
| Drills | 51 | 59 |
| Oysters with unfinished holes | 64 | 77 |
| Drills per stretch | 0.53 ± 1.18 | 0.61 ± 1.40 |
| Shell length, mm | 29.34 ± 2.70 | 29.99 ± 2.57 |
| Time since arrival, days | 24.74 ± 21.61 | 32.45 ± 21.75 |
| Fraction of thickness bored, unfinished holes | 0.339 ± 0.312 | 0.446 ± 0.358 |

Correlation between drill count and available sites was 0.773 then 0.827. Both histories contain clustered predators, interrupted meals and vacant sites. Residence time and bore depth differ appreciably. Four-hour sampling misses short wet intervals and these limited samples do not establish a stationary distribution. The live test advances another 1,300 ecological hours under sustained flooding and balances living tissue, plankton, sediment, pending deposits and incoming adults. Handling checks carry a snail across a sector boundary, save it while sinking and follow its recovery on the bottom.

## Brackish banks and night raids

The [marsh and woodland checks](../../tests/studio-marsh-and-woodland.test.js) cover two additions to the [field guide](../../tests/results/shell-island-field-guide/index.html). The [source notes](SOURCES.md#brackish-banks-and-night-raids) distinguish observations from local tuning.

### Saltmarsh bulrush

[Bulrush](../../tests/results/shell-island-field-guide/saltmarsh-bulrush.webp) recruits into gaps on moist, stable banks. Every daughter shoot competes for space and has to pass its own soil and flooding check. The [marsh survey](../../tests/studio-salt-marsh.test.js) samples 1,095 tidal heights over a representative year. A site has to flood between 7.5% and 51% of the time. The salt response rises above 0.10 of seawater salinity and falls to zero by 0.73. At 12 cm above the datum, moving from 0.36 to 0.95 cuts suitability from 0.98 to zero while perennial glasswort remains suitable. Raising the bank and datum together by 20 cm retains the original score.

Sampling every 12 m along the same 290 m transect, 198–310 m inland, gives the following results. Each crossed tile counts once. Salinity and flood frequency are means over all bulrush shoots.

| Seed | Occupied tiles | Founders | Total shoots | Salinity | Flood frequency | Glasswort salinity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2187 | 9 / 121 | 10 | 53 | 0.616 | 0.166 | 0.713 |
| 733 | 20 / 120 | 35 | 159 | 0.556 | 0.279 | 0.706 |
| 842 | 13 / 121 | 24 | 91 | 0.514 | 0.232 | 0.728 |

These are established patches sampled from the local seed bank. The annual organs follow the plant calendar. Individual underground stems and multi-year replacement of the patch are unresolved. Reversing travel and regenerating the worker survey preserves each shoot. Earlier plant surveys retain their positions.

The live wind sample now needs 243 parts across 39 plant models. The previous limit of 240 dropped myrtle oak. With the shared limit at 256, all 39 models had a reference in the test. All six bulrush stems and nine oak parts remained attached and moved in a 6 m/s wind. Two needle palm basal offsets separated within 45 steps at 120 Hz, including in still air. The same two parts also separated in the older 237-part roster with bulrush omitted.

### Raccoons

Each 48 m Gulf stretch has a 24% chance of meeting a visitor's range. A usable bank and dry refuge are also required. An [adult raccoon](../../tests/results/shell-island-field-guide/raccoon.webp) searches along the strand as the sun sets, lowering its head to feed. An actual meal requires support and muzzle contact. The nest owner can block access or intercept the visitor. A small downy chick escapes this search once it passes the first quarter of growth. Flooded nests, daylight, handling, and empty clutches stop a meal.

For seed 2187 on day 153, the controlled night survey kept the generated starting positions and removed parental attendance. Eleven stretches from Gulf sectors −43 through 43 had visitors and egg clutches. Over 132 simulation seconds from 19:00, three visitors reached and ate an egg. One other visitor approached a nest without eating. This comparison used the regional cover estimate, stationary water at datum, and only the searchers stepping. The live test separately exercises a tern's defense. On flat ground, a newly sampled visitor and a continuous walk stayed within 0.5 m in distance from home at all twelve two-hour checks over a day. Starting at the nocturnal search centre would have skipped most of the outbound walk.

The visitor prior follows the last one to two solar cycles, including the commute and digestion. Half-second steps approximate open travel, with foot and tail contacts resolved over the final half second. Older absences use mean local night duration. Exact active poses survive saves. The woodland supplies other food at the refuge and receives the biomass taken from the beach. The model omits raccoon breeding, individual offscreen hunts and turtle nests.

Regional search integrates night, exposure and range access at a rate of 0.12 per day for eggs and one quarter of that for chicks. A live withdrawal offsets only the corresponding local parent, stage and consumer. Digestion follows the same meal within the visitor. The largest discrepancy between nest withdrawals and all predator receipts was 3.33 × 10⁻¹⁴ normalized units over 2,000 samples on four 20-year runs. All 96 successive checkpoint comparisons agreed to within 3.29 × 10⁻¹¹.

The [regional history builder](../../tools/asset-studio/build-coastal-history.mjs) ran seeds 733, 3191, 842 and 4253 from 15 years before the sampled year. The table compares the sampled year with four subsequent years at matching calendar phases (days 0 through 330 every 15 days, 92 measurements per year). Stocks combine the two bird species. Values are means ± population standard deviations.

| Annual sample | Eggs | Chicks | Egg–chick correlation |
| --- | ---: | ---: | ---: |
| Starting year | 0.00584 ± 0.01321 | 0.00756 ± 0.01095 | 0.671 |
| Year +1 | 0.00589 ± 0.01329 | 0.00768 ± 0.01115 | 0.671 |
| Year +2 | 0.00589 ± 0.01330 | 0.00766 ± 0.01112 | 0.672 |
| Year +3 | 0.00583 ± 0.01316 | 0.00759 ± 0.01099 | 0.671 |
| Year +4 | 0.00587 ± 0.01327 | 0.00762 ± 0.01103 | 0.674 |

Both bird species continued to contribute egg and chick meals on all four coasts. This checks for a large initialization transient in the coupled stocks. Four weather histories give limited evidence about rare events.

## Egret and raccoon poses

The [snowy egret](../../tests/results/shell-island-field-guide/snowy-egret.webp) bends its neck between the breast and the nape. Its two bends share a cubic centreline. The lower loop takes more of the bend as the head draws down. As the wings open, the curve can double back along the shoulder-to-nape chord. The exposed arc measures 43.2% of nominal length over 12 straight spans. That proportion and the bend distribution are estimates from the three reference poses. The end of the upper mandible determines contact with shrimp. The eyes straddle the sight origin. Grabs and impacts use rounded spans along the neck and separate volumes for breast, crop and tail.

The foot planner projects the available reach of the leg onto the bed. A nearly extended leg must start its step early enough for the other foot to keep supporting the bird. Toes close with clearance and reopen as the sole approaches the bed. In flight the free legs swing back with the ratio of squared forward airspeed to the product of gravity and leg length. This estimates the angle of a trailing limb. The body still supplies the mass and receives the loads through the two feet. The individual digits and claws have no independent contact solver and can cross an uneven bed.

Folded wings wrap the flanks in overlapping rows. Extended wings carry a rounded leading edge and long primaries spreading from the hand. The shoulder, wrist and tip follow the existing stroke and supply the wing contact envelope. Flight still uses an area estimate and the reaction of the air at the whole-wing scale. The bird uses the shared feather, bill, scales and eye materials. Eye reflections come from the lighting. Plume length follows the annual cycle with an estimated peak on day 138. Changing view or reloading does not start a molt.

The [feather coat](../../src/asset-studio/feather-coat.js) lays overlapping fans of barbs along the tapered surfaces and the curved neck. Short down clears the eyes, lores and bill. Four soft sections follow each loose plume on the crown, breast and back. They share the 6,144-instance allowance for down. The CPU computes the roots from the final pose, including hand rotation. The GPU projects the covariances and shades the fans using their orientation and filtered barb relief. The tufts share their parent’s terrain seating and screen grid shift. They have no separate mass, collision, shadow pass or flutter.

[Coverage and motion checks](../../tests/studio-feather-coverage.test.js) sampled 672 surface points per tract in the central portion of one bird at close range. At least two fans contributed above the test threshold at 630 neck points, 461 breast points and 458 folded wing points. These are samples of the unfiltered density profile. The same tests check four birds sharing the budget, 150 simulation ticks at 60 Hz both forward and backward at 0.25 m/s with at least one supporting foot, and flight at two speeds. [Pose and detail checks](../../tests/studio-feather-coat.test.js) also cover turning in the hand, scale, edited material and a distant control with no tufts. Check crowded takeoffs in motion for loss of coverage. Frame times remain unmeasured.

In the 816 × 612 guide preview on an AMD Radeon Pro 560X through ANGLE Metal, the walking pose drew 5,766 short fans and 216 loose plume sections. At 2.45 times the distance with the 280-row grid it drew 4,286 short fans. One flight pose drew 5,623 short fans. The [walking view](../../tests/results/shell-island-field-guide/snowy-egret.webp) uses the live foot planner on sand.

WebGL2 transform feedback on an Intel UHD Graphics 630 through ANGLE Metal compared 3,792 lateral rays with the CPU neck intersection across four wing spreads, three gaze angles and four strike depths. The largest depth difference was 0.000141 body lengths, below the 0.00016 intersection tolerance. At 61 cm that difference is 0.086 mm.

The earlier coat on seed 2187 drew 5,920 fans in the portrait, 2,245 at distance and 5,468 at takeoff. WebGL2 transform feedback ran the tuft projection step over the 5,920 portrait centres at full wobble on 280 rows, half on 60 rows and off. The maximum difference from the CPU reference for the parent’s shift was 1.22 × 10⁻⁷ in normalized device coordinates. With the grid off it was zero. All three preserved depth.

The [raccoon](../../tests/results/shell-island-field-guide/raccoon.webp) has 0.214 body lengths between eye centres, up from 0.150. Each pupil tracks from its own socket. The midpoint supplies the sight origin. The tip of the muzzle still determines whether a nest is in reach.

[Pose checks](../../tests/studio-wader-form.test.js) cover different sizes, gaze, bill contact, the space beneath the bill, leg joints during takeoff, summer and winter plumage and changes of detail. A separate local comparison traced 384 × 384 side rays each through a standing neck, a strike and a flight tuck on a 0.61 m bird. The CPU picker and WebGL2 surface on Intel UHD Graphics 630 through ANGLE Metal agreed on all 442,368 hit or miss decisions. Of 77,516 hits, the largest depth difference was 0.087 mm rounded up. The CPU still solves the pose. The two 816 × 612 guide captures use the live renderer with vertex wobble disabled.

## Open strand and reef crevices

[Survey and handling checks](../../tests/studio-strand-and-reef.test.js) · [Regional references](SOURCES.md#open-strand-and-reef-crevices) · Live Shell Island, seed 2187

[Beach bean](../../tests/results/shell-island-field-guide/beach-bean.webp) sends out four runners carrying three leaflets at each node. Flowers share sites with the resulting pods. The same seasonal window controls blossoms and the flower sites available to bees. Leaf litter uses the existing pioneer material.

The [strand survey](../../src/asset-studio/drift-seed.js) samples unoccupied sand along the present and previous debris lines. Flooding, moisture, salt, slope, sand movement, storm deposits and scrub inhibition limit the chance of establishment. At fixed conditions the occupied share is arrival rate divided by the sum of arrival and loss rates. Surviving crown ages follow the loss hazard. The simulation treats offshore seed supply as an open boundary. Crown ages and sizes describe a standing survey. The model does not yet track individual pods at sea or every subsequent crown replacement.

Across 432 distinct 18 m tiles from 1,300 m either side of the origin, 186 contained at least one bean and 332 crowns established. A separate comparison used 15,200 independent gaps at each of two stranding intensities. Occupied share agreed with 40 years of explicit arrival and loss events within 2.2 percentage points. Mean and standard deviation of ages agreed within 0.18 and 0.23 years respectively. No stranding, persistent inundation or 16 cm of burial excluded recruitment. The canopy worker, repeated visits and the main survey retained the same stands.

[Green porcelain crabs](../../tests/results/shell-island-field-guide/green-porcelain-crab.webp) can enter on flooded rock even before a live oyster occupies it. Plankton supplies arriving tissue. When the feeding fans open, oysters and crabs share the local phytoplankton withdrawal. Rejected food, upkeep and tissue lost at the end of residence pass to sediment. The [reef ledger](../../tests/studio-reef-and-flats.test.js) checks 1,300 steps with new arrivals and a changing population.

The [reef model](../../src/asset-studio/porcelain-crab.js) uses four-hour historical tides, the present patch food boundary and a maximum local residence of 60 days. It represents the local benthic stage with a pooled larval source. Individual breeding, molts and a lifetime offshore remain unresolved. At opening, survivors have up to eight seconds of foot placement and approach to the current valves. Earlier visitors use their landing elevation for tidal exposure. Archived reef sites retain local poses and do not replay every absent footfall.

Gulf sectors −2, 1, 3, 4, 5 and 6 had 2, 9, 24, 15, 2 and 3 crabs respectively. Five- and eight-year oyster histories share the final crab arrival window, so both had the same ages (mean 482.5 hours, standard deviation 321.4 hours). The different valve histories sheltered 42 and 33 of those 55 crabs. The first count rose to 44 after three seconds of live stepping. A lifted shell, an oversized body and removal of footing each interrupt shelter. Picking up one animal, dropping it across a sector boundary, restoring it in free fall and revisiting the location preserved its identity.

The CPU solves foot forces and buoyancy at 60 Hz or finer. Within two body lengths it samples sand as a local plane and retains the cut rock hulls. The passage check uses a folded body footprint and the two valve ellipsoids. Claw and antenna clearance is approximate. The field guide uses the live Gaussian renderer. In a separate WebGL 2 check on ANGLE Metal, three overhead grids of 320 × 320 rays tested the contact ellipsoids at different sizes, angles and fan openings. Of 307,200 rays, two differed from CPU picking at the silhouette. Both lay within one micrometre per axis of an edge. The largest depth difference among 41,210 common hits was 4.04 micrometres with one-micrometre depth encoding.

## Foredune pollination and shallow grazing

[Field observations behind the models](SOURCES.md#foredune-pollination-and-shallow-grazing) informed the appearance, habitats and diets. Sizes, rates, seasonal gates and encounter densities are simulation assumptions.

The [sweat bee](../../tests/results/shell-island-field-guide/sweat-bee.webp) represents a 7–9 mm green ground nester. Leafcutters and sweat bees draw nectar and pollen from the same 48 m stretch. The two populations have separate meal records and brood stocks. Open sand limits new cells. In the first trial, surface moisture alone could eliminate a winter brood. Existing provisioned cells now survive a damp surface, while flooding and deep burial still remove brood. Feeding can fund young and affect fruit set. Provisioned larvae, pupae and adults move through the regional census. Only the adult foragers have individual bodies.

[Flight](../../src/asset-studio/sweat-bee.js) uses wingbeat-averaged thrust, gravity, drag, wind and fatigue. The atmosphere supplies an external momentum boundary. The model resolves a landing on the local ground plane and feeding at the base of an authored flower mark. A broken parent stem, inactive flower or flooded crown rules out that visit. It uses the plant's rest shape and omits individual petal deflection. A sector survey samples the recent flight circuit without an extra meal.

[Striped mullet](../../tests/results/shell-island-field-guide/striped-mullet.webp) arrive in loose schools from a finite offshore stock. Individuals span about 24–42 cm. The regional model allows visits from days 43–321 in water at least 14 °C, with gaps between visits. They share the [swimming model](../../src/asset-studio/bottom-swimming.js) with Atlantic croakers. A moving tail supplies thrust against water and pectoral control trims the approach. The CPU resolves fin dynamics at 120 Hz or finer. Water acts as a flow boundary. At a grazing stroke the pitched mouth must reach wet sediment within about 2% of body length. Diatoms and organic sediment share one search budget. Visible bites offset later regional demand. The model treats the lower food layer as a local mixture. Offshore reproduction and mortality act on the cohort, with no individual offshore tracks.

### Generated coast and sustained operation

The [regional generator](../../tools/asset-studio/build-coastal-history.mjs) ran on the CPU with automatic weather for seeds 733, 3191, 842 and 4253. All four histories ran for 20 years. The beach takes 25 joint observations per coast at 15-day intervals starting 30 days before the end of the 15-year warmup. Compare days 0 through 330 every 15 days in the sampled year with the same dates over the next four years. Values are regional stock units, expressed as mean ± population standard deviation.

| Stock | Sampled year, 92 observations | Following years, 368 observations |
| --- | ---: | ---: |
| Sweat bees including brood | 0.01874 ± 0.00464 | 0.01957 ± 0.00466 |
| Leafcutters including brood | 0.04224 ± 0.01078 | 0.04330 ± 0.01079 |
| Nectar | 0.02225 ± 0.02057 | 0.02310 ± 0.02184 |
| Inshore mullet | 0.13120 ± 0.08155 | 0.12812 ± 0.08248 |
| Bottom diatoms | 0.26215 ± 0.05355 | 0.26050 ± 0.04990 |
| Sediment food | 2.32675 ± 0.21707 | 2.32743 ± 0.22016 |

Adult sweat bee stock and nectar correlated at −0.38 in both windows. Inshore mullet and diatoms correlated at 0.41 and 0.45. Mullet were present in 67 of 92 and 263 of 368 observations. Both bee populations persisted in every run. The older brood and adult stocks still vary across seasons and years. In particular, the correlation of adult sweat bees with provisioned cells moved from −0.17 to −0.47. Four coasts give a finite approximation to long-running conditions. An older beach with no ground census borrows the existing bee stage mix at the observed relative abundance on its first import. Surveys preserve saved animals and previously consumed food.

The [contact and accounting checks](../../tests/studio-flowers-and-grazing.test.js) cover depletion, a dry mouth, cut flowers, bad weather, flooding, wind and current, storage, movement and camera independence. On seed 2187 at noon on day 159, five Gulf sectors held 11 foragers with an open flower in range and 31 individual mullet. The first three seconds paid for four flower visits and 0.00000673 units of bottom food. Day 155 was between schools. The [live hand checks](../../tests/studio-animal-grab.test.js) include both animals through pickup, restraint, carrying and escape. The largest sampled balance residual over the four long runs was below 1.13 × 10⁻⁷.

The [checkpoint replay](../../tools/asset-studio/dune-years.mjs) (`node tools/asset-studio/dune-years.mjs --checkpoints`) advanced each saved state by 15 days and compared it with the next checkpoint. Across all 96 transitions on the four coasts, the largest absolute difference was 4.01 × 10⁻¹⁰.

## Fresh swales and exposed flats

The [swale and flat checks](../../tests/studio-swale-flats.test.js) use seed 2187. [Pickerelweed](../../tests/results/shell-island-field-guide/pickerelweed.webp) shares the established marsh patch survey. Each founder and each daughter shoot needs an open spot, a saturated root zone and little salt. The root can sit up to 4.5 cm above the local water table or 32 cm below it. A salinity index of 0.18 excludes establishment. These are model thresholds. The [habitat and form references](SOURCES.md#fresh-swales-and-exposed-flats) inform the depth range, leaves and flower spikes.

At noon on day 155, sampling across 960 m of shoreline at cross-shore distances of 38 to 98 m gave 234 distinct 18 m tiles. The regular survey found 271 founders and 989 daughter shoots in 82 tiles. Only 25 shoots were below mean sea level. Lowering annual precipitation to 0.2 m reduced the inland freshwater head from 31 to 14 cm. The survey then found 141 founders and 438 daughters in 63 tiles. Mean and standard deviation of shoot count per tile fell from 5.38 ± 9.62 to 2.47 ± 5.35. Raising the sea datum by 50 cm from the regular survey excluded all shoots in this sample. Repeating the original survey reproduced the same locations, parentage and traits. The worker also reproduced the same patches in reverse order. The bank represents established cover at fixed conditions. Flowering and seed display follow the calendar. The model has no separate pickerelweed seed inventory or turnover of individual rhizomes.

[Willets](../../tests/results/shell-island-field-guide/willet.webp) survey the same bay terraces as the crabs, even when the burrows are unoccupied. The bird needs footing, sight of an exposed crab and contact with its moving bill. At 6.5 cm above the datum in bay sector 6, a bird closed from 55 cm away and took a moving fiddler in 77 steps of 1/30 s. At 46 cm the usual bank flooded. The bird settled on a dry patch 10 m away and took no food. In a separate 30 s test, switching the water level between those same limits let a single bird fly out, land, catch a crab and fly back to dry ground as the water rose. Snowy egrets share the dry ground search. The two birds hunt at different depths. A local catch offsets the same predator’s background consumption in that stretch. Tests cover a closed burrow, deep water, missing prey, points on the drawn bill, restraint, escape, sector travel and saved poses.

The [regional history](../../tools/asset-studio/build-coastal-history.mjs) integrates four coasts through 15 preceding years. The table compares stock above the tracking floor at 23 matching calendar phases per coast with four subsequent years in the same runs. Values are means ± population standard deviations. Willets move between the bay and a finite population away from the island. The seasonal fractions and rates are estimates. Local nesting, buried prey and other foods are outside this model.

| Stock | Sampled year, 92 observations | Following years, 368 observations |
| --- | ---: | ---: |
| Local willets | 0.18527 ± 0.03628 | 0.19600 ± 0.04263 |
| Willets away | 0.06020 ± 0.05935 | 0.06267 ± 0.06161 |
| Fiddler crabs | 0.69491 ± 0.04313 | 0.70307 ± 0.03646 |
| Wilson’s plovers | 0.09022 ± 0.08092 | 0.09002 ± 0.08039 |

The same 92 samples [before willets](https://github.com/cameornh/bardo/tree/6cb19c1) averaged 0.72392 for fiddlers and 0.09422 for plovers. The additional feeding pressure reduced both means by about 4%. Across the new runs the correlation between willets and plovers was 0.51 in the first window and 0.46 in the second. Willet and fiddler stocks correlated at −0.09 and −0.27, so the small archive captures that relationship less closely. Largest absolute accounting residual across the samples was 1.01 × 10⁻⁷ or less. [Replaying all 96 checkpoint intervals](../../tools/asset-studio/dune-years.mjs) produced a maximum absolute difference of 4.34 × 10⁻¹⁰ or less.

## Giant clams on the Gulf shelf

### Living bivalves in Shell Island Beach

New beds use the adult residence, settlement and pearl onset model below. A five-metre margin keeps shell outlines inside each survey cell, putting centres 159–449 m offshore. The invented length range is 6.2–9.09 m. Paired valves and wet tissue occupy 0.045 and 0.022 times length cubed respectively, excluding water in the chamber. The pearl draws on that same mineral mass, with deposition limited by secreting area. Existing beds keep their saved dimensions.

On day 155 at noon, seed 2187, Gulf sectors −80 through 80 yielded 1,119 adults and 158 pearls. Shells measured 6.31–9.07 m, averaging 7.79 m. The 1.69 m standing capsule fit at the centre of every closed chamber with at least 27 cm to spare. The first 40 residents and their pearls stayed within a millimetre of their initial heights for 20 seconds of still daylight. Unoccupied adults start at the local relaxed gape with full reserves, the undisturbed limit under repeated daylight. This does not reconstruct earlier encounters, births or deaths.

The adductor contracts once projected area inside the chamber reaches 0.003 times length squared. A body bridging the lips can stop the stroke. Working against the ligament and maintaining tension consume a reserve of 3 J/kg of wet tissue, including 0.24 W/kg to hold. This gives about 12 seconds from full charge. Exhaustion lets the ligament reopen even in darkness. Light reaching the open mantle restores energy and a 70% reserve permits another contraction. These are invented parameters. Distant beds use still water and light at return for the unsampled interval.

The CPU sweeps the chamber profile for swimmers and samples the closing stroke at intervals of at most 0.018 radians. Handling and impact queries sample 30 or 36 sections with ten spans per valve. A sufficiently energetic impact on exposed tissue can rupture the joint. The two mineral bodies retain their individual identities, and the soft mass enters marine carrion. Each inherits the original linear velocity. Detached valves translate at their last orientation, with no independent spin. The [chamber checks](../../tests/studio-clam-vault.test.js) cover entry, obstruction, escape, light and time step controls, impact location, mass, momentum, handling, travel and restore.

### Earlier metre-scale survey

This [imagined species](SOURCES.md#giant-clams-on-the-gulf-shelf) occupies stable, clear marine bottoms in the surveyed band 155–453 m out from the Gulf shore. Each 48 m stretch gets ten independently jittered sampling locations. Depth limits shallow settlement and attenuates the light available to the mantle. Steep slopes, fresh water and mobile sediment reduce occupancy. An independent random stream leaves other surveys intact.

The adult population enters at mature size. Constant recruitment and loss before observation give exponentially distributed residence times (17 model years on average). Length tends to increase with residence. The first irritation arrives independently with a mean wait of 96 years. Time since irritation determines what share of a finite mineral inventory has become a pearl. Under this prior the chance of a pearl is 17 / (96 + 17), about 15%. Its mass comes out of the shell budget. These parameters describe an invented population. During a visit, mature sizes and mineral inventories are fixed. There is no simulated juvenile stage, feeding budget, mortality or replacement growth.

Survey at noon on day 155, Gulf sectors −80 through 80. Sizes are means ± population standard deviation in metres.

| Seed | Adults | Pearls | All shells | Shells with pearls | Pearl diameter |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2187 | 1,119 | 158 | 0.984 ± 0.107 | 1.074 ± 0.075 | 0.156 ± 0.035 |
| 917 | 1,127 | 169 | 0.984 ± 0.107 | 1.061 ± 0.081 | 0.152 ± 0.038 |

The initial daylight gape solves the damped hinge at rest. In the central nine sectors of each survey, ten cycles of a second of darkness followed by five seconds of midday light in still water retained all 25 pearls. At 15 decisions per second, final opening differed from the initial angle by less than 0.00012 radians and all centres returned within a micrometre. This checks mechanical settling at matching light. It cannot establish a long-run distribution for recruitment or persistent removal.

[Numerical checks](../../tests/studio-giant-clam.test.js) cover an unoccupied saddle, a different pearl, altered terrain, water momentum, handling, impacts and travel through cache eviction and restore. The CPU integrates translation, weight, buoyancy, drag against a water column and bed friction. The valves share a single hinge angle. Contacts use a central tangent plane and 20 or 24 sections per valve with six spans per section. The GPU evaluates the fluted surface continuously. The whole shell stays upright. Away from loaded sectors, the model allows up to 12 seconds of settling in still water and relaxes the hinge under the returning light. It cannot reconstruct distant storm transport.

## Marsh roots and surface schools

[Field references](SOURCES.md#marsh-roots-and-surface-schools) informed the choice of habitat and feeding mode. For a live example, try seed 2187, day 159 at noon under steady weather. Both Natural origins views found animals there. The survey at the beach four days earlier had no menhaden in view.

### Gulf ribbed mussels

The [marsh survey](../../src/asset-studio/ribbed-mussel.js) samples six quadrats per bay sector. It checks living, rooted stems, flooding, salinity, spacing and ground height. Both smooth cordgrass and black needlerush held clusters. Each stem offers two to four spaces. Suspended larvae can settle in empty spaces. The oyster model integrates filtration, growth and mortality at four-hour intervals through the preceding tides, holding local food and oxygen at the opening boundary. Closed, exposed or buried animals stop filtering. The tissue budget covers feeding and waste. Mineral shell mass and a species-specific larval supply remain outside it.

On seed 2187, day 155 at noon, sectors −5 through 6 had the same 176 candidate spaces in both runs. Spread is the population standard deviation among occupied spaces.

| History | Occupied | Stems with shells | Length (mm) | Mean age (hours) | Age–length covariance (m·h) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Five years, live opening | 160 | 57 | 75.64 ± 23.43 | 13,681 | 131.53 |
| Thirteen years, control | 165 | 58 | 76.55 ± 21.73 | 12,792 | 111.52 |

The shorter history left five more vacancies and retained a positive age–length relationship. This is a finite approximation under fixed resources. The stem sampling rate limits visible density. Travel and restore retain individual shells and damage. Individual growth pauses outside the active area. A bundle of byssal threads acts as one joint with 12% of the equivalent cement contact area. Pulling hard enough, removing support or breaking the stem releases the shell. It can reopen and feed elsewhere. Individual thread regrowth is unresolved.

### Gulf menhaden

The [swimmers](../../src/asset-studio/gulf-menhaden.js) enter from the seasonal shelf population. A candidate group has seven to thirteen fish along a bar 13–45 m offshore, subject to depth and passage availability. The school starts at the current passage age. Each swimmer steers, drives its tail and filters water through its immersed mouth. Forward speed relative to the water, gape and mouth area set the volume sampled. The local plankton and phytoplankton taken by the fish count toward the regional passage ration. The shelf represents mobile stock and does not resolve individual spawning or nursery stages.

Two adjacent annual windows around the opening date gave the following results at matching four-day phases across seeds 733, 3191, 842 and 4253. Each window has 364 samples. Stocks are normalized simulation units.

| Measure | Earlier year | Later year |
| --- | ---: | ---: |
| Nearshore presence | 59.07% | 60.44% |
| Nearshore mass | 0.04516 ± 0.03802 | 0.04689 ± 0.03845 |
| Shelf mass | 0.23824 ± 0.04040 | 0.23706 ± 0.04074 |
| Nearshore–shelf covariance | −0.001283 | −0.001284 |
| Phytoplankton | 0.24005 ± 0.01638 | 0.23970 ± 0.01638 |
| Plankton | 0.40788 ± 0.01945 | 0.40903 ± 0.01853 |

Maximum absolute passage and marine balance errors were 2.50 × 10⁻¹² and 1.08 × 10⁻⁷. Replaying all 96 intervals of the rebuilt coastal history with `node tools/asset-studio/dune-years.mjs --checkpoints` reached the next stored state within 6.67 × 10⁻¹⁰. These checks address handoff and drift over the sampled years. They do not establish an invariant distribution.

[Numerical tests](../../tests/studio-suspension-feeders.test.js) cover cold and depleted water, flow matching the fish, doubling swim speed, halving length, loss of stem support, handling, travel and restore. The CPU steps the animals and food balances. The existing GPU renderer projects and lights the resulting poses.

## Groundcherry and beach darklings

[Coastal groundcherry](../../tests/results/shell-island-field-guide/coastal-groundcherry.webp) and [beach darklings](../../tests/results/shell-island-field-guide/beach-darkling-beetle.webp) occupy different parts of the strand. The [reference notes](SOURCES.md#groundcherry-and-beach-darklings) cover their appearance and habitat. The rates below are simulation assumptions.

### Dry gaps

A seed can establish where pioneer cover supplies seeds and the bed permits rooting. The beach bean and groundcherry share losses to burial, flooding and mobile sand. Groundcherry has a narrower salt tolerance and loses open habitat as organic matter accumulates. A surveyed root owns up to four potential runners. Travel time and loss since the bud reached its destination determine which younger shoots survive. This resolves one generation within a tile under fixed site conditions. It does not follow individual seeds, runner damage or underground tissue between tiles. Nectar and seed budgets remain shared with other pioneers.

The [numerical checks](../../tests/studio-dune-herbs-and-darklings.test.js) compare 10,000 widely separated gaps per seed supply with 40 years of alternating arrival and loss. Each number pair gives the direct survey followed by the continuous control.

| Pioneer cover | Occupied gaps | Mean root age in years | Surviving shoots per founder |
| --- | --- | --- | --- |
| 0.16 | 22.90% / 23.53% | 2.65 / 2.72 | 1.240 / 1.246 |
| 0.80 | 59.53% / 59.76% | 2.66 / 2.63 | 1.234 / 1.239 |

The same test compares age spread and the joint age and shoot count. Deep burial, flooding, high salinity or no seed supply stop recruitment. In the June survey at seed 2187, the main thread and canopy worker agreed on 15 founders and seven younger shoots. All 22 offered a flower contact, with none open in January. Detached stems lose their flower contact through the existing plant attachment checks.

### Damp wrack

The regional model tracks eggs, a combined immature stage through pupation and adults. Both feeding stages consume the local mix of stranded seagrass and seaweed. Flooding interrupts feeding and adds losses. Adults redistribute between neighbouring stretches. Racerunners take adults and young, while tiger beetles take young. Removing all edible wrack on one stretch stopped feeding there while the neighbouring stretch continued to support it. After six simulated hours, adult abundance was 0.0823 and 0.0961 respectively in regional units. The test checks local catches, remaining wrack, predator receipts and recycled waste across restore.

Only adults have independent visible bodies. Up to 12 potential encounters per 48 m of shore sample the same stranding events as the visible blades. Age and moisture favour damp cover. The six feet drive motion, the head tracks nearby food and feeding requires the mouth to reach the grounded end of the strand. The regional stock pays once per stretch. A beetle samples that ration at its current location, without eating it twice. Individual fragments do not have separate grazing histories. The [handling checks](../../tests/studio-animal-grab.test.js) include restraint, free feet during carrying and escape after release.

The four CPU histories include 15 preceding years and a further year of observation. Adult abundance sampled every four days during that final year ranged from 0.011 to 0.353 across all four coasts. Annual means were 0.130, 0.131, 0.137 and 0.146 for weather seeds 733, 3191, 842 and 4253. Maximum sampled insect and wrack budget error was below 2.2 × 10⁻⁹. All 96 seasonal checkpoint transitions replayed with a maximum absolute difference below 3.4 × 10⁻¹⁰ in the compared variables. These are finite seasonal histories and normalized food stocks. Field densities and local development times remain uncalibrated.

## Sweat bee shell and flight

These are three direct renders of the same forager. The pose, camera and shell are fixed. Moving the sun changes the light reflected toward the observer. Switching the finish to **Uncoated** in a separate late-morning exposure left dark brown plates and removed the green, while keeping the eyes and wings.

| Morning | Late morning | Afternoon |
| --- | --- | --- |
| ![Blue-green reflected light](sweat-bee-morning.webp) | ![Green reflected light](../../tests/results/shell-island-field-guide/sweat-bee.webp) | ![Yellow-green reflected light](sweat-bee-afternoon.webp) |

The 7–9 mm forager takes its form from female *Agapostemon*. The six abdominal plates overlap darker flexible joins. The compound eyes and three smaller eyes have their own glossy material. The wing membranes and veins turn together about the wing span. The same foot endpoints constrain the knees, ankles and the hind legs’ pollen brushes. The contact model follows those links and retains a coarse body envelope. Hairs, veins and individual plates are visual detail. The flower probe, flight effort, nest and nectar stores still follow the [foraging survey](#foredune-pollination-and-shallow-grazing).

The editable **Layered green shell** finish models alternating transparent layers over a dark backing. Direct lighting uses the incidence angle on each reflecting facet. The wider reflection samples the spherical harmonic environment. Small depressions change the local normal and fade below pixel resolution. The [optics checks](../rendering/BACKLOG.md#spectral-rendering-study) compare the shader with a separate matrix calculation. The [bee and material tests](../../tests/studio-layered-cuticle.test.js) also change the wing stroke, head direction, size and camera detail and reload an edited finish.

The [sweat bee study](SOURCES.md#sweat-bee-form-and-colour) found reversible colour changes in preserved specimens with humidity. The fine structure responsible is still uncertain. Layer spacing here is a design estimate, fixed for each part. Air humidity does not change it.

## Lagoon meadows

[Widgeon grass](../../tests/results/shell-island-field-guide/widgeon-grass.webp) and [Gulf pipefish](../../tests/results/shell-island-field-guide/gulf-pipefish.webp) have separate **Transect** views. See the [habitat and feeding sources](SOURCES.md#lagoon-meadows), [lagoon checks](../../tests/studio-lagoon-meadows.test.js) and [regional history checks](../../tests/studio-ecology-history.test.js).

Widgeon grass shares the existing fine-leaved runner community and canopy budget. In shallow, diluted water it takes a larger share of the available space. The same exposure affects the distant cover, individual shoots and recolonization. For seed 2187, 200 stations spaced 2 m apart along each of three transects gave the following canopy-weighted expected share of shoots.

| Location | Cross-shore coordinate | Widgeon grass |
| --- | ---: | ---: |
| Inner lagoon | 246 m | 27.53% |
| Outer bay | 275 m | 6.11% |
| Gulf | −31 m | 0% |

High salinity, insufficient light and steep beds reduce establishment. The response widths are habitat estimates. Only the short creeping form is represented. A picked leaf tears, leaves the other blades rooted and drifts in the current. Flowering and a separate seed bank remain open.

A suitable 48 m stretch can support a visible pipefish about 10 cm long. The snout must reach small prey in submerged vegetation. Oxygen and daylight through the water limit intake. The regional budget allows for worm consumption first. Pipefish retain 40% of the nutrient intake and the rest returns to the sediment. Across 100 seasonal checkpoints from four 15-year histories, excess pipefish and prey stocks ranged from 0.01926 to 0.03953 and 0.00726 to 0.06391 respectively, in normalized nutrient units above the 0.02 floor. The checks restore all checkpoints and advance one for 15 days to compare with its successor.

At first survey, each fish samples a recent day of meals and digestion with local prey, water temperature, swimming effort and cover held fixed. This conditions its reserves without debiting the recorded history again. A local control followed six fish per seed for 2187, 9031, 1 and 6 from 2 pm through one full light cycle on day 181. Fish moved and ate at 20 steps/s in still water with regional climate and stocks held at the sampled date. All 24 survived. Values below are means ± one standard deviation across individuals.

| Quantity | First census | One light cycle later |
| --- | ---: | ---: |
| Height above bed | 9.02 ± 1.65 cm | 9.02 ± 1.64 cm |
| Swimming speed | 2.36 ± 0.45 cm/s | 2.46 ± 0.43 cm/s |
| Fraction of full fin excursion | 0.408 ± 0.079 | 0.420 ± 0.074 |
| Stomach fullness | 0.29 ± 0.71% | 0.15 ± 0.46% |
| Energy reserve | 99.36 ± 1.58% | 99.75 ± 0.16% |

The opening energy distribution is wider. Its correlation with available ration at the snout fell from 0.40 to 0.03 as the fish moved and approached full reserves. The fixed-site estimate misses earlier movement among patches. Recruitment uses the regional stock. Brooding and the shift to larger prey with age remain open.

The CPU simulation and its worker use the same eight dorsal fin panels, three passive tail links and steps no longer than 1/120 s for swimming. The water receives the opposite impulse. Swept points along the body test solid contact, including a tail-first collision. Contacts approximate the body contour and omit flexible fin tips. Tests cover changed current, reversed and stopped strokes, turning, restraint, escape, travel, saved poses, an empty stretch after a death and a change in visual detail.

## Autumn flowers and passing butterflies

[Seaside goldenrod](../../tests/results/shell-island-field-guide/seaside-goldenrod.webp) and [common buckeye](../../tests/results/shell-island-field-guide/common-buckeye.webp) now appear in the live beach and its transect controls. See the [field references](SOURCES.md#autumn-flowers-and-passing-butterflies) and [numerical checks](../../tests/studio-dune-passage.test.js).

### Where the flowers grow

Seed arrives from outside the region. Wet ground, salt stress, burial, shading and mobile sand limit establishment. Above the beach, each crown can send out four runners. A daughter is younger than its parent by the time needed to cover the gap. The survey resolves the parent and one generation of daughters within a vegetation tile. Individual roots do not cross tile boundaries. Established plants share the dune vegetation and mixed seed stocks.

The survey samples occupied gaps with probability arrival / (arrival + loss) and draws ages from the corresponding constant loss rate. Compare 12,000 isolated openings per cover level with 50 years of establishment and death under the same conditions. A 38 cm clearance applies to parents and siblings in both runs. The final column measures whether age and daughter count vary together.

| Dune cover | Sample | Occupied | Mean age in years | Root mean square age | Daughters per parent | Mean age × daughter count per parent |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 16% | Opening | 24.4% | 2.34 | 3.29 | 1.57 | 2.60 |
| 16% | Year 50 | 24.1% | 2.28 | 3.22 | 1.55 | 2.51 |
| 82% | Opening | 62.5% | 2.35 | 3.30 | 1.50 | 2.45 |
| 82% | Year 50 | 62.3% | 2.31 | 3.26 | 1.50 | 2.45 |

On day 265 of seed 2187, the foredune survey followed the local beach width. It found 91 flowering stems, 34 of them daughters. The same sites supplied no goldenrod flowers on day 155. The estimated flowering window spans days 214–311. The model assigns 34% of the late composite area to goldenrod and 66% to goldenaster, keeping the maximum regional crop fixed.

### Visiting adults

Adults pass through from outside the region. The seasonal curve and nectar supply determine local attendance. The autumn peak and smaller spring movement are estimates. Larval hosts, eggs, caterpillars and pupae remain outside this adult passage model. A nectar plant does not automatically support breeding.

The four working feet reach for a flower or bare sand. The other two stay folded. The ground slope sets the resting orientation. A local visit requires the mouth to reach a supported, open flower. The transaction exports nectar with the migrant and charges subsequent seed set to the plant. A separate credit reduces later regional demand for that sector and consumer. Bees retain their own credits. Wind, light, temperature and overwash limit foraging. All four regional histories were rebuilt with 15 years of turnover before the reference year.

Flight runs on the CPU with steps of at most 1/120 second. The bee and butterfly share mean wing thrust, drag against prescribed air, and a muscle reserve. The model resolves the reaction on the body. Wind and rooted supports act as reservoirs, with no individual wake or loading of the flower stem. The opening survey samples 4–9.4 seconds of the same flight under local conditions. Active saves keep the solved pose. Short trips preserve the approach to the flower. Long absences resolve up to 12 seconds under the returning conditions, with the regional model already accounting for nectar intake.

In a steady patch with 60 visiting adults, mean height above ground was 22.2 cm on opening and 22.5 cm in later samples. Root mean square height was 24.0 and 24.2 cm. The fractions at the flower were 52% and 49%. The mean product of wing amplitude and height was 6.4 and 6.6 cm. These checks cover a short foraging cycle under steady conditions. They do not establish invariance across changing weather.

The [hand checks](../../tests/studio-animal-grab.test.js) exercise pickup, carry, wing effort and escape. The [travel checks](../../tests/studio-wildlife-travel.test.js) compare repeat visits from the same archive. The patch checks cover a cut stem, wind, darkness, a displaced adult feeding in its receiving patch, and the handoff from the generated population to live flight.

## Oyster reef residents

The [flatback mud crab](../../tests/results/shell-island-field-guide/flatback-mud-crab.webp) reaches into deposits with its smaller claw. The [naked goby](../../tests/results/shell-island-field-guide/naked-goby.webp) takes small bottom prey by daylight. Use the two animal views on a flooded Gulf reef to find them. The guide isolates each animal in its own pose. The field views keep the neighbours, so a shell can hide part of the body.

Each attached oyster contributes exposed rim as it grows. The two populations have independent arrival clocks, with rates set by usable rim length, depth, salinity, oxygen and plankton. A missed landing on the shelf costs an encounter. Settlers on a live reef draw their starting tissue from the patch's plankton. The regional pool represents supply from outside the reef. Local spawning, eggs and larval development are unresolved. Body sizes, residence times and rate coefficients are model assumptions. Residence ends after 23–60 ecological days at most, or sooner if reserves run out.

Food intake needs a submerged feeding tip within reach of the bed. The crab draws on sediment organics and the goby on pooled meiofauna. Both repay unused food, upkeep and lost tissue to sediment. The [reef budget check](../../tests/studio-reef-and-flats.test.js) includes those prey and follows the sum of water, bed, tissue and pending returns over 1,300 hours, accounting for arriving drills.

The two crabs and the fish share the shelf and both posed valve surfaces. A gap must fit the animal along its approach. The same valve can support an animal descending onto it. Lifting it removes that support and any shelter it provided. Four pairs of legs push against the bed for the flatback. The goby turns its paired fins and drives a chain of three tail links against the current. The body exchanges impulses with the local water cell where available. The shelf acts as a fixed boundary. Clearance approximates the two valves as ellipsoids and checks the fish along its length. It does not resolve individual fin rays against ridges in the shell. Motion runs on the CPU at steps of at most 1/60 second for the crab and 1/120 second for the fish.

### Opening and handoff

The [resident checks](../../tests/studio-reef-residents.test.js) compare 14 stretches in seeds 2187, 704, 123 and 491 at matching tide and calendar phase. Shell growth uses four-hour intervals. Only the final 60 days can contribute surviving residents. Within that window, mobile residents sample daylight and flooding together every half hour. A site and calendar day share the same incoming supply across replays. Extending the shell history can still change which arrivals survive. Earlier feeding assumes an undisturbed bed at the current patch supply. The last eight seconds resolve movement, with early termination for a resting crab with cover and all eight feet planted. Opening tissue is inherited, so the first live step pays only for new arrivals and meals.

| Population | Oyster history | Count | Mean age ± standard deviation in hours | Under cover | Mean body length |
| --- | --- | ---: | ---: | ---: | ---: |
| Flatback mud crab | 5 years | 132 | 493 ± 314 | 80 | 10.8 mm |
| Flatback mud crab | 8 years | 125 | 541 ± 316 | 83 | 10.8 mm |
| Naked goby | 5 years | 26 | 372 ± 241 | 9 | 35.7 mm |
| Naked goby | 8 years | 26 | 402 ± 198 | 10 | 36.3 mm |

After two more seconds in still water the opening counts under cover were unchanged. The fraction of gobies under cover varied from 35% to 38% between histories. The small sample leaves considerable uncertainty about the relationship between age and shelter. This compares the generator at two history lengths and its immediate handoff. It cannot establish a stationary distribution under sustained currents or a changing food supply.

In a separate turnover check before the change to half-hour sampling, Gulf stretch 3 in seed 2187 started with 24 crabs and seven gobies. Holding the water level at 0.4 m and the daylight phase fixed for 1,500 ecological hours (one hour per 0.125 seconds of motion) admitted 48 crabs and 26 gobies. All opening residents had turned over. The final 33 crabs and 22 gobies reflect the sustained feeding and settlement opportunity. The largest discrepancy across the food, tissue and sediment accounts after removing external drill imports was 2.6 × 10⁻¹⁴ regional stock units.

The same suite changes salinity, food supply, current, daylight, clearance and support. It also moves one animal of each kind to another sector, restores a save during descent and revisits the coast after travel. The [shared hand checks](../../tests/studio-animal-grab.test.js) cover restraint and release alongside the other mobile forms. See the [field references](SOURCES.md#oyster-reef-residents) for the observations behind the models.

## Freshwater swales

Look for [Gulf coast spikerush](../../tests/results/shell-island-field-guide/gulf-coast-spikerush.webp) on wet banks and [water striders](../../tests/results/shell-island-field-guide/water-strider.webp) on the open film. Both are available in the live beach viewpoints. [Field references](SOURCES.md#freshwater-swales) inform the forms and behavior. The rates below are simulation assumptions.

### Wet banks

The [swale checks](../../tests/studio-swale-surface.test.js) compare 6,000 independent gaps per condition with 50 years of alternating arrival and loss at the same fixed bank. Ages describe living founders. The rightmost column counts younger shoots in the opening survey.

| Pore salt index | Occupied at opening | Occupied after 50 years | Opening age in years | After 50 years | Daughter shoots |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.09 | 4,183 | 4,128 | 1.85 ± 1.85 | 1.84 ± 1.80 | 14,334 |
| 0.33 | 2,089 | 2,164 | 0.93 ± 0.98 | 0.86 ± 0.84 | 2,887 |

The survey draws an equilibrium gap occupancy and a conditional age from the same rates. A rhizome must have had time to reach each daughter. Moisture, depth above the roots, salinity, burial, slope and moving sand limit establishment. The survey resolves one generation of spread under stationary local conditions. It does not advance a rhizome front through later changes in the bank. Flowering and ripening share a stem tip. The [wind test](../../tests/studio-marsh-and-woodland.test.js) checks all 284 moving reference parts, including the 13 new stems.

### Surface hunters

At 96 independent sites in a 29 cm deep pond, 72 adults were present initially and 69 after 72 ecological hours. All the visit identities turned over. Generating directly at the later phase with the same food and water reproduced the residents and their poses. A separate comparison held the ecological clock fixed for 12 seconds of movement.

| Motion across occupied sites | Opening mean ± SD | After 12 seconds |
| --- | ---: | ---: |
| Speed (cm/s) | 3.19 ± 2.92 | 2.91 ± 2.41 |
| Distance from survey center (cm) | 8.80 ± 4.72 | 8.44 ± 4.61 |
| Height above water (body lengths) | 0.181 ± 0.013 | 0.181 ± 0.013 |

Adults visit from outside the patch. Each site samples a staggered 4–9 ecological hour interval, with arrival limited by local water, salinity and prey. The survey replays a 6–22 second window of recent motion, capped by visit age. On return to an occupied site it replays up to six seconds. These are finite estimates of recent motion. Eggs and juvenile growth are unresolved.

The CPU contact solve runs at steps of at most 1/240 s. It treats the film as a local plane across six feet and estimates support from wetted length, surface tension and depression over a capillary length. The midlegs sweep against water and the hindlegs resist slip. The [tests](../../tests/studio-swale-surface.test.js) balance body and water impulses after gravity, reverse a turn, change the current, remove surface tension and increase body size. A 66 mm body loses support. Both 9 and 14 mm adults recover from an 8 cm drop. The water column receives the reaction where a live water solver is present. The model omits individual vortices and capillary waves.

A foreleg can take a share of emerging insects only in contact with the film. Resolved food use offsets background demand in the same patch, with up to 28% going back to swale nutrients and the rest leaving with the open population. The checks include a saline release, stopped ecological time, exhausted food, low oxygen and loss of the freshwater lens. [Grabs](../../tests/studio-animal-grab.test.js), [travel](../../tests/studio-wildlife-travel.test.js) and the swale tests cover restraint, escape, cross-shore transfer, save and return, changing detail, and agreement between the worker and local simulation.

### Regional history

All four [regional histories](../../tools/asset-studio/build-coastal-history.mjs) include the background hunt throughout the 15 years leading into the survey year. Against the same 100 seed and date pairs before the change (commit `d140c21`), mean larval stock fell from 2.01657 ± 0.08446 to 2.01196 ± 0.08462 in regional stock units. Every pair showed a decrease. Mean swale nutrients rose from 2.48154 ± 0.57274 to 2.48535 ± 0.57110. The correlation between larvae and nutrients changed from −0.6745 to −0.6738. The salinity series was unchanged. The values describe the model under matched weather. The [history checks](../../tests/studio-ecology-history.test.js) restored all 100 checkpoints and reproduced the next checkpoint from a 15-day replay within 1e−9.

## Dune scrub

The [gopher apple](../../tests/results/shell-island-field-guide/gopher-apple.webp) and [green anole](../../tests/results/shell-island-field-guide/green-anole.webp) share the dry margin between the open dunes and low woody cover. The guide uses staged views of the live models. [Field references](SOURCES.md#dune-scrub) informed habitat, shape and behavior. The rates below are simulation estimates. [Scrub tests](../../tests/studio-scrub-edge.test.js) exercise the CPU survey, motion and feeding paths.

### Gopher apple

The survey samples 20 potential founders per 18 m tile. Arrival depends on drainage, salinity, light, mobile sand, burial and rosemary inhibition. Each gap samples occupation from arrival divided by arrival plus loss, then age from the surviving exponential distribution. A surviving rootstock can send up to five daughter shoots through 35–83 cm of sand. Their ages account for travel time. Each daughter must survive local conditions. The 29 cm spacing applies within this groundcover, allowing it to grow among taller herbs. The shoots follow the rhizomatous foredune layer for changes in cover.

At two moisture levels the test compares occupancy, mean age and age spread with 6,000 independent 85-year gap histories per treatment. It also checks parent age against distance, rejects flooded and saline plots, and verifies the same flower positions in the worker and the full plant. Cream flowers give way to fruit on the same stems. Seed rain remains regional and the survey resolves one generation of rhizomes. It does not advance a growing root front or disperse seeds from individual fruit.

### Anole visits

Adult visitors sample overlapping patches of prey habitat and dry cover. Local foredune and scrub cover affect occupation. Each plot has an independent 1.5–4 ecological hour turnover interval. A carried or recently disturbed visitor retains its body. Its home slot stays vacant after a move to a different sector until the next visit.

The survey advances each current visit from arrival at up to 1/24 s per motion step, with the shared contact solver substepping at 120 Hz or faster. A 3.8 s replay initially put animals only 10.7 cm from their starting points on average. The following comparison holds a dry patch at the same daylight and wind and checks 60 independently phased plots after 52 s, past the longest visit. Values are means and population standard deviations.

| Observation | Generated at the final phase | Continuous play |
| --- | ---: | ---: |
| Searching | 14 of 60 | 14 of 60 |
| Distance from the plot center | 35.55 ± 17.72 cm | 35.47 ± 17.76 cm |
| Speed | 3.68 ± 6.38 cm/s | 3.68 ± 6.40 cm/s |
| Feet in contact | 3.75 ± 0.62 | 3.77 ± 0.53 |

Sun and wind set an estimate of basking temperature. The lizard can turn its head, make short runs after visible prey, pause and flee when handled. Feet and tail sample the upper surfaces of inclined woody stems. A cut removes support and a different branch can catch a falling visitor. This uses the stems at rest with local growth and damage. Forces on those stems go to a fixed support. Wind bending, adhesion on vertical bark and local breeding are outside the model.

### Insect balance

The regional hunt integrates exposed dry dune habitat, available cover, daylight and warmth. The handling limit is approximately two jaw widths. Crickets and grasshopper nymphs fit a typical visitor. A visible catch requires contact with the solved snout and debits the matching local stage. Its credit offsets that visitor guild’s background loss in the same patch and stage for up to a quarter ecological hour. Insect tissue leaves with the visitor. The motion replay holds current conditions fixed and leaves past catches to the regional population model.

All four [regional histories](../../tools/asset-studio/build-coastal-history.mjs) include the hunt through 15 prior years. Across 100 matched seed and date pairs, normalized cricket nymph stock changed from 0.3958 ± 0.1085 at `db603cd` to 0.3898 ± 0.1064. Grasshopper nymph stock changed from 0.1212 ± 0.1111 to 0.1166 ± 0.1074. Their correlation changed from 0.818 to 0.812. The [history tests](../../tests/studio-ecology-history.test.js) check balance, replay and handoff. These finite comparisons cover the sampled conditions.

## Woodland edge

Look for [yaupon holly](../../tests/results/shell-island-field-guide/yaupon-holly.webp) on firm, sheltered ground behind the dunes. [Northern mockingbirds](../../tests/results/shell-island-field-guide/northern-mockingbird.webp) hunt in openings near the shrubs. Both guide portraits are staged views of the live models. The [field observations](SOURCES.md#woodland-edge) guide the form, diet and season. The distances, rates and timing below are simulation assumptions.

### Holly stands

The [root survey](../../src/asset-studio/woodland-edge.js) uses a jittered 5.4 m lattice. A cross-shore seed supply tapers over the edges of the 42–172 m habitat band. Drainage, soil organic matter, salinity, spray, mobility of the sand, slope, burial and rosemary inhibition affect establishment. At fixed conditions a gap alternates between empty and occupied. Annual arrival and loss hazards give occupancy equal to arrival divided by the sum of both hazards. Surviving ages follow an exponential distribution at the loss rate.

The [woodland checks](../../tests/studio-woodland-edge.test.js) compare the first survey with 10,000 independent gaps run for 200 years under each treatment. Ages are the mean and standard deviation in years among survivors.

| Salt spray | Initial roots | Long run | Initial age | Long run age |
| --- | ---: | ---: | ---: | ---: |
| 0.16 | 3,943 | 3,906 | 11.48 ± 11.32 | 11.86 ± 11.67 |
| 0.49 | 1,405 | 1,404 | 5.82 ± 5.68 | 5.53 ± 5.77 |

Both sexes mature at three years. Pollen from mature males falls off with distance over 15 m. The same neighbors supply a female across tile seams. White spring bloom gives way to green and then red clusters on pollinated plants. The three plant variants retain the same woody structure. Leaves can enter the existing litter system.

At the sampled crowns, pollen and crown area govern the interval between individual drops. Ripe berries from intact stems are available on exposed ground for 0.58–1.10 ecological hours. The canopy and burial or export to surrounding litter are open boundaries. The model samples encounters and tracks eaten fruit by mass. It does not track every berry in the canopy or establish a new root from a particular transported seed. The stand is a survey under fixed hazards, without live woody turnover or a canopy light budget.

### Mockingbird visits

Up to three independently phased plots per 48 m Gulf sector sample cover near the woodland margin and open insect habitat. [Visitors](../../src/asset-studio/mockingbird.js) can begin on a load-bearing branch or the ground. Occupation depends on local cover and flooding. The survey reconstructs the current 0.8–1.72 ecological hour visit and earlier opportunities to eat still-exposed fruit in time order. It holds local light, wind and support fixed during this short history. Past insect meals belong to the regional population model.

The CPU replay advances in steps of at most 1/24 s with the bird contact and wing solver running at 120 Hz or faster. A four-link trailing fan carries 2.4% of body mass. Its contact and acceleration feed back on the bird. The tests cover directed turns, bill contact, a cut branch, wing-driven return and landing, restraint and flight after release, travel, restore, camera changes and agreement with the wildlife worker.

At matched daylight on 48 flat plots, 28 had a visitor both on first survey and after 26 seconds of continuous stepping. Both paths yielded 8.33 ± 13.96 cm/s in speed and 33.79 ± 21.18 cm in distance from the plot center. In 30 winter trials both paths found the same 25 windfalls already eaten, 12 by a previous visitor. New visits ceased when both scrub and foredune cover vanished. Darkness, concealment and restraint prevented insect strikes.

A visible catch removes one share of the correct local insect stage and offsets only the corresponding background hunt. Tissue leaves with the visitor. A mature winter crop reduces regional insect demand by up to 69% under equal light and exposure. This is an open population of visiting adults. Breeding, song, direct canopy feeding and changes in the regional number of visiting birds are outside this model.

### Regional insect response

Four [regional histories](../../tools/asset-studio/build-coastal-history.mjs) used the new hunt throughout 15 prior years and the survey year. The same 100 seed and date pairs at `30e6c70` provide the control. The entries are normalized stock, reported as mean ± standard deviation.

| Insect stage | Prior food web | With mockingbird foraging |
| --- | ---: | ---: |
| Sand field cricket nymphs | 0.3898 ± 0.1064 | 0.3867 ± 0.1053 |
| Sand field cricket adults | 0.1802 ± 0.0968 | 0.1778 ± 0.0952 |
| Seaside grasshopper nymphs | 0.1166 ± 0.1074 | 0.1143 ± 0.1055 |

The correlation between the two nymph stocks moved from 0.812 to 0.810. The common seasonal signal remains much larger than the change in either mean. This comparison checks model sensitivity under the same forcing. It does not establish a field predation rate.

## Algal shallows

[Sea lettuce](../../tests/results/shell-island-field-guide/sea-lettuce.webp) and [dwarf sea hares](../../tests/results/shell-island-field-guide/dwarf-sea-hare.webp) share the rocky shallows. See the [field references](SOURCES.md#algal-shallows), [settlement, handling and food checks](../../tests/studio-algal-shallows.test.js) and [substrate comparison](../../tests/studio-seabed-contact.test.js).

### Attachment and loss

After a surface develops a wet film, light, room and shear sort a successful algal settlement among turf, upright fronds and sheets. All three appear on limestone, cut shelves and settled coquina blocks. For the same 512 algal encounters on upward faces with 16 cm of room, 188 became sheets in still water at 0.7 m depth. At 1 m/s this fell to 43. At 6 m depth in still water it fell to 15. None settled on sand, with only 2 cm of room or with 10 cm of water.

An established natural face inherits the existing exposure distribution with a 24-hour mean. The interval before the film forms and the wait for a successful settlement now contribute no growth. Under constant conditions, advancing each of 256 sampled ages at two current speeds matched quarter-hour stepping in film, settlement, dose and growth. This is a conditional comparison. It assumes the opening flow and food supply over the exposure interval, and undisturbed sites lack spontaneous old-age loss.

Each sheet has 16 connected spans. The two sides of a joint share their edge coordinates as the blade bends. In seed 2187 a pull on a single blade in tile (−3, −7) tore it free. Its neighbours remained attached and the wound persisted across reloading. Motion uses the existing submerged blade solver. Lateral folding is resolved by the changing cross section, without a full cloth mesh.

### Grazing and turnover

The shore census admits small grazers from surrounding rock through flooded, saline, algae-covered sites. The modeled residence of 48–96 ecological hours is a turnover assumption. The survey leaves egg and larval production outside its boundary. A muscular foot samples support at three points, with thrust opposed by substrate drag. Paired samples steer the head relative to the foot. Rasping slows travel and requires food beneath the mouth. Lifting, losing support, drying, fresh water or removing the food stops intake. A released hare descends, checks the new surface and extends its head again. The hand test transfers one from Gulf stretch 3 to 1, saves during descent, restores and revisits the settled animal.

The CPU simulation samples the preceding tides every half hour at the local food and salinity boundary. The four-day survival window now starts with the full solar day containing its oldest possible arrival. Starting at the exact four-day cutoff missed the earlier flooded hours that had already contributed to the first day's settlement threshold. In seed 2187, stretches −8 through 7 had 11 survivors across four occupied stretches, aged 33.9 ± 28.2 hours. A twelve-day control retained the same locations, ages, headings, lengths and tissue, including the previously missing 82.5-hour-old grazer. Both runs use the same calendar of arrivals. This checks the residence window and correlations within a cohort, without establishing equilibrium under changing regional food, salinity or storms.

Grazing draws from the patch's shared benthic algae. There are no individual bite marks or exclusive diet of sea lettuce. In a separate 240-hour run at a sustained water level of 0.46 m on Gulf stretch 3, three opening hares turned over, 21 arrived and eight remained. Empty sites also recruited barnacles. Across body stores, sediment, plankton and algae, accounting for the incoming hares closed the balance within 2 × 10⁻¹⁵ resource units. Waste, metabolic losses and end-of-residence tissue enter the sediment food budget.

## Open strand

[Beach croton](../../tests/results/shell-island-field-guide/beach-croton.webp) and [snowy plovers](../../tests/results/shell-island-field-guide/snowy-plover.webp) use different gaps on the Gulf side. Look for silver leaves behind a wrack line and a pair of plovers on the bare sand closer to the water. A thin bill, gray legs and a white gap in the breast band distinguish a snowy plover from [Wilson’s plover](../../tests/results/shell-island-field-guide/wilsons-plover.webp). See the [field references](SOURCES.md#open-strand) and [numerical checks](../../tests/studio-open-strand.test.js).

### Gaps in the dunes

The survey tests 20 potential seed arrivals per 18 m tile, leaving earlier crowns and their saved indices intact. Pioneer cover represents local seed supply. Organic matter and old wrack raise establishment. Salt spray, saline groundwater, flooding, sand movement, burial and dense vegetation limit it. Each success has one root crown. The model assumes external seed rain and fixed conditions at the site. It does not track individual seed dispersal or the nutrients in each piece of wrack.

At fixed annual arrival and loss rates, a vacant patch fills at the arrival rate and a living plant dies at the loss rate. Occupancy approaches arrival divided by the sum of the rates. The conditional plant age is exponential with the loss rate. In 10,000 widely separated gaps per treatment, a 60-year control starting bare gave the following comparison. Ages are in years.

| Sand conditions | Occupied at generation | Occupied after 60 years | Mean age at generation / control | Age standard deviation at generation / control |
| --- | ---: | ---: | ---: | ---: |
| 1 cm burial and high wrack cover | 55.10% | 54.35% | 2.57 / 2.64 | 2.53 / 2.60 |
| 7.5 cm burial and little wrack | 15.75% | 15.72% | 1.02 / 1.09 | 1.03 / 1.08 |

The seed 2187 transect sampled tiles 46 m inland over 600 m of coast. It returned 22 distinct crotons, identical in the canopy worker survey. Standing water, deep burial and closed dune cover each prevented establishment in the controls. Seasonal flowers and capsules use approximate day windows. The live wind reference now has room for the root and all 14 shoots.

### Plover passage and feeding

A territory needs a feeding flat and a bank above the wash. Snowy plovers can roost on dense ground. Only a gently sloping gap with low plant cover, shallow burial and little organic matter can hold a scrape. Both partners share the territory's occupancy threshold. A clutch costs the laying adult energy, can flood, and can fail if the pair is kept away. The nest calendar allows up to three eggs, 26 days to hatch and about 31 more to flight. Chicks peck for their own meals. A survey recorded in a save can stay vacant. Older visits without that survey keep the first new pair and its shared scrape together.

Adults approach individual beach hoppers on foot. A visible strike requires contact with the solved bill. Jump height, burial, bird size and water depth limit access. In the same test a hopper 16 mm down was accessible to Wilson’s longer bill and beyond the snowy plover's reach. Both birds debited the shared food supply exactly once when they caught an exposed hopper. The model uses hoppers as the snowy plover's main prey. The regional food web pools smaller encounters and uses representative broods. It does not follow individuals outside Shell Island or model all prey species.

The four regional runs used 15 years of prior weather and food exchange. Compare the 100 saved observations against the same dates three years earlier in each run. Values are means and standard deviations of normalized stock above the protected reserve. The last column measures the correlation of local snowy plover and hopper stocks across dates and runs.

| Sample | Snowy plovers on the beach | Away | Beach hoppers | Correlation |
| --- | ---: | ---: | ---: | ---: |
| Three years earlier | 0.0604 ± 0.0277 | 0.0105 ± 0.0115 | 0.3335 ± 0.1466 | 0.889 |
| Saved regional history | 0.0611 ± 0.0265 | 0.0109 ± 0.0117 | 0.3374 ± 0.1482 | 0.872 |

Winter observations retained local snowy plovers while Wilson’s were away. In summer, part of the snowy plover population was away but more food supported a larger local stock. These finite histories test seasonal continuity over the sampled climates. They cannot establish long-term stationarity.

## Pond margins

[Duck potato](../../tests/results/shell-island-field-guide/duck-potato.webp) and [eastern pondhawks](../../tests/results/shell-island-field-guide/eastern-pondhawk.webp) share a habitat without requiring each other. The plant needs wet soil with enough light and air above it. The dragonfly needs reachable prey, a place to land and nearby water. See the [field references](SOURCES.md#pond-margins) and [numerical checks](../../tests/studio-pond-margins.test.js). These are CPU simulations. The timing, thresholds and survey densities are model estimates.

### Wet ground and corms

The survey uses the same depth, moisture, salinity, slope, burial and sand movement limits as the spikerush model, with a separate tolerance range. Twenty possible seed arrivals per 18 m tile compete for open space. The existing crowns keep their original positions and saved indices. Each occupied gap draws its age from the local loss rate. A daughter must have had time to reach its own patch of suitable soil from the parent. Shoot size increases with age and site suitability. Seasonal flowers and seed heads share their mounts. The survey represents one generation of corm spread and external seed rain. It does not track further generations or the mass in each underground stem.

The comparison used 8,000 isolated gaps per treatment. For each gap an independent control alternated between bare ground and a living plant for 60 years under the same constant conditions. Salinity is the model's local index. Age statistics in years are conditional on occupancy.

| Salinity | Occupied at generation | After 60 years | Mean age, generated / control | Age standard deviation, generated / control |
| --- | ---: | ---: | ---: | ---: |
| 0.09 | 69.8% | 70.1% | 2.54 / 2.58 | 2.50 / 2.58 |
| 0.18 | 32.5% | 31.4% | 1.03 / 1.02 | 1.06 / 1.04 |

On seed 2187, a survey from −480 to 480 m alongshore and 38 to 98 m inland covered 221 distinct tiles. It found 141 founders and 136 daughter shoots. The complete plant library takes 343 of 352 available wind reference parts. Deep water, dry soil, heavy burial or salt above the tolerance limit shut off establishment. These checks isolate the opening distribution. They do not establish equilibrium through changing tides or long-term competition.

### Hunting over the water

Adult visits depend on the existing dragonfly population and flying insect supply. The two colour forms represent mature males and females. Each sampled midge margin has a staggered two to six hour interval. A visit requires both water and an exposed low bank within 3.4 m of the sample. At fixed daytime conditions, 512 independent visits gave the following results.

| Survey | Occupied | Male share | Mean body length ± standard deviation |
| --- | ---: | ---: | ---: |
| Fresh margin at generation | 77.3% | 48.5% | 41.04 ± 1.74 mm |
| Same margin 240 ecological hours later | 77.1% | 46.8% | 40.98 ± 1.74 mm |
| Salinity raised to 0.24 at generation | 38.9% | 48.2% | 40.98 ± 1.81 mm |

Removing flying prey, dry ground or open water prevented visits. Skipping 48 hours selected the same individuals, sizes and lookouts as hourly surveys. On arrival, up to six seconds of recent flight are reconstructed under local conditions using a snapshot of available prey. The regional budget covers this history. Returning to a saved pose keeps the current visit and recovery time. Earlier prey trajectories and species-specific eggs and larvae remain unresolved.

Adults watch the water, turn towards airborne insects and return to the bank after a catch. Flight uses the shared insect wing model, prescribed air and six ground contacts. The abdomen is a damped joint with a tip contact. The three pairs of feet span a catching basket. A live strike must reach a fly and draw from the same local food balance as seaside dragonlets. With the ecological clock stopped a strike cannot spend that balance. Under water, displacement and the immersed share of weight act together before drag. Opposite currents and two body scales check the resulting water impulse.

The checks also cover wing pickup, release on the opposite shore, visitor turnover, camera detail, travel, restore and agreement between the wildlife worker and the main simulation. The [autumn survey](../../tests/studio-dune-passage.test.js) found a separate foraging problem in the shared flying insect work. The six visiting buckeyes on seed 2187 had only finished flowers in their old search patches. Checking stems within a short 6 m flight let one reach an open flower and make a paid visit in six seconds. Contact still requires a living, attached flower.

## Living shells and lagoon hunters

[Hooked mussels](../../tests/results/shell-island-field-guide/hooked-mussel.webp) use a moving surface on a living oyster. [Lined seahorses](../../tests/results/shell-island-field-guide/lined-seahorse.webp) forage upright in dense seagrass on either side of the island. See the [field references](SOURCES.md#living-shells-and-lagoon-hunters) and [numerical checks](../../tests/studio-living-shells.test.js). The values below are simulation measurements on seed 2187. The existing CPU wildlife simulation handles both animals. The guide portraits use the live Gaussian renderer.

### An oyster as a settlement surface

An attached oyster at least 12 mm wide offers one exposed patch on the upper valve. Both shell dimensions limit the area available to larvae. Its height, orientation and usable area change as the oyster opens and grows. Each patch integrates contact with suspended larvae while flooded. A successful settlement costs the local plankton pool the tissue of a 4 mm recruit. Filter feeders divide the phytoplankton actually removed from the water. Uneaten material and maintenance losses enter the bed budget. Mineral shell lies outside this balance.

The opening survey runs the reef together in four-hour intervals with prescribed external food and oxygen. A mussel can outlive its host and continue filtering on the bottom if still submerged and unburied. The table compares identical tidal phases at 24 trial sites 15 cm below datum. The full sites span 62–90 mm. Length and age describe attached mussels. Spread is one standard deviation.

| Reef history | Attached | Loose and living | Length in mm | Mean age in years | Length–age covariance in m·h |
| --- | ---: | ---: | ---: | ---: | ---: |
| Five years | 18 | 7 | 40.44 ± 11.07 | 0.56 | 28.41 |
| Twelve years | 18 | 4 | 40.33 ± 14.63 | 0.65 | 32.25 |
| Five years at 56% site diameter | 11 | 3 | 26.21 ± 4.75 | 0.45 | 7.82 |

Raising all sites above the tide or removing the larval supply prevented settlement. In a live test an oyster could be lost to a drill before a new mussel arrived. Lowering the salinity index to 0.38 kept drills from arriving and let the test isolate the cost of larval settlement. The checks cover closure, feeding, breakage under tension, loss of the supporting valve, independent pickup, release, travel and save recovery. A tuft of threads uses an effective contact area of 12% of the footprint. Individual threads, reattachment and settlement on dead shells remain unresolved. Saved reefs retain their residents and get new arrivals through live settlement.

### Watching and feeding between blades

The seahorse survey samples dense stands with cover of at least 0.5 in water shallower than 2.6 m. It shares the regional pipefish stock, microscopic prey and oxygen limits. A bite draws on prey within the lit blade layer at the moving snout. The eyes turn independently. Fourteen damped links form the curled tail. Its shape changes under drag and its tip can hit a solid. There is no active grip on individual leaves. Eight panels on the dorsal fin transmit a travelling wave to the water. Both fish resolve strokes at 120 Hz or faster, shortening the step under high relative flow. The water column receives the opposite impulse. Cross-current checks cover both fish at two sizes in flows of −1, 0.32 and 1 m/s. In a Gulf meadow the two fish can share a food supply while the loss of either one persists separately across a save.

At first survey the model reconstructs a few seconds of swimming and up to a solar day of feeding at local conditions. Sixteen lined seahorses in adjacent lagoon sectors on day 181 then went through 6,000 live 50 ms intervals, one ecological day. The control varies light, holds the regional background fixed, charges individual bites and uses still water. Values are means ± one standard deviation.

| Measure | First survey | One day later |
| --- | ---: | ---: |
| Height above bed in cm | 7.44 ± 0.67 | 7.44 ± 0.67 |
| Speed in mm/s | 1.46 ± 0.68 | 1.79 ± 0.87 |
| Fin amplitude | 0.288 ± 0.048 | 0.300 ± 0.051 |
| Energy reserve | 0.936 ± 0.027 | 0.900 ± 0.030 |

Speed and fin amplitude covaried positively at both observations (0.017 and 0.033 mm/s). The drop in reserves and change in speed show the limits of the local history. This short comparison cannot establish long-term equilibrium. Recruitment uses the shared stock without separate broods. Unloaded travel samples the available habitat. Active saves preserve the individual pose. The tests also compare the main simulation and worker, change visual detail and attention, remove the canopy and light, obstruct the tail and follow a handled fish through release.

## Foredune flowers and fly hunters

[Blanketflowers](../../tests/results/shell-island-field-guide/blanketflower.webp) share open sand with [American sand wasps](../../tests/results/shell-island-field-guide/american-sand-wasp.webp). Try their two transects in the live beach. The [checks](../../tests/studio-foredune-foraging.test.js) use seed 2187 and the [field references](SOURCES.md#foredune-flowers-and-fly-hunters) describe appearance and feeding. Rates, search distances and abundance are simulation assumptions.

### Establishment and nectar

Regional seed rain can reach a sunny gap without a parent runner. Salinity, burial, moisture, cover and mobile sand limit establishment. The survey draws occupancy from arrival divided by arrival plus loss, then draws age from the surviving lifetime distribution. Each row compares 5,000 independent gaps with 5,000 runs of the same two-state process from bare sand for 40 years under fixed conditions. The experiment isolates seed and loss rates before crowding by nearby plants.

| Sand conditions | Occupied at survey / 40 years | Mean age in years | Age standard deviation in years |
| --- | ---: | ---: | ---: |
| Open, 0.03 organic fraction | 20.20% / 20.46% | 0.588 / 0.566 | 0.588 / 0.572 |
| Less light, 0.39 organic fraction | 9.70% / 9.32% | 0.483 / 0.497 | 0.468 / 0.501 |

The flower heads open during days 72–281 and dry seed heads persist into late autumn. Blanketflowers occupy 24% of the existing dune sunflower allocation on the live barrier island. That changes the seasonal supply while preserving the peak nectar budget. Visits withdraw local sugar, export it with the visitor and contribute to fruit set. Seed rain, fruit and renewal are regional. The survey does not track individual seeds through to the next generation or replace each established stem as it ages.

### Flights from bare sand

Three potential nest sites per 48 m of Gulf shore sample independent visits lasting 1.42–2.36 ecology hours. Sand stability and drainage limit nesting. Local adult fly and nectar stocks limit visits. A female searches for flies over wrack and can refuel on visible flowering stems within 32 m. The flower survey samples three positions using half the local terrace extension and keeps up to 24 nearby stems per nest. Across nine stretches of seed 2187, visits reached blanketflower, beach croton and coastal groundcherry. Cutting a flowering stem removes its support and stops feeding.

The CPU integrates flight in steps no longer than 1/60 s. Feet, head, abdomen and wing effort share the pondhawk solver. A catch requires an airborne adult within the legs and enough lift for both animals. The captured fly contributes mass and momentum, leaves the local adult inventory once and travels under the wasp. Only a landing at a still suitable site completes delivery. Flooding blocks it. The model records delivered mass at the entrance. Excavation and individual larvae are outside this visiting population.

For a moving target the wings steer to match its velocity at short range. The capture test uses the last two observed relative foot positions for the same fly, with interpolation at intervals no larger than the combined contact radius. A forecast alone cannot produce a catch. Tests cover a crossing between frames, two directions of flight, a near miss and a different animal passing through the same place. In a separate 60-second trial on three stretches around the origin of seed 2187, wasps and wrack flies moved at 30 steps per second in a 2 m/s wind with fixed regional forcing. Three flies were captured. The adult fly balance closed within 1e-12 normalized units.

A first visit replays its elapsed flight against current weather, stems and a stationary snapshot of nearby prey. Return travel within that visit replays the time away, bounded by one visit. Reconstruction spends no present food. With a fixed supply and one nearby flower, 294 candidate sites produced the following samples. The later sample spans new arrivals under the same conditions.

| Sample | Occupied | Mean height above sand | Height standard deviation | Mean height times wing amplitude | Mean nectar reserve |
| --- | ---: | ---: | ---: | ---: | ---: |
| First survey | 53.7% | 0.219 m | 0.075 m | 0.139 m | 0.698 |
| 240 ecology hours later | 46.9% | 0.215 m | 0.065 m | 0.137 m | 0.704 |

An independent 30-site control advanced continuously for 60 seconds at 30 steps per second with steady weather and no flower or prey contacts. At the same phase, every occupied site and visitor identity matched a fresh survey. Maximum position error was 0.56 mm both at handoff and one step later. Changing weather and moving prey can produce different histories. Additional checks cover payload and nectar accounting, changes in size and current, capture by a wing, cross-island release, save and restore, and wildlife worker agreement.

## Saltwater reefs and schools of spot

Look for a [crested oyster](../../tests/results/shell-island-field-guide/crested-oyster.webp) on the same tide-washed rock as the longer [eastern oyster](../../tests/results/shell-island-field-guide/eastern-oyster.webp). A little farther out, [spot](../../tests/results/shell-island-field-guide/spot.webp) pass above the sand and along seagrass beds. Both close-up views select existing animals.

### A shared reef

One vacant surface accumulates larval encounters while submerged. One successful settlement spends one spat's worth of local plankton. For each arrival a separate draw uses the site's salinity and the incoming mix. The Gulf supplies 0.45 crested larvae per eastern larva at full suitability. Relative suitability for crested larvae rises linearly between 0.52 and 0.92 on the island's salinity scale. These are model parameters. A change in salinity affects future recruitment. It leaves established animals in place. Earlier single-source experiments still receive eastern larvae alone.

The rounder shell stops growing at the smaller of 50 mm and the available diameter. It has a deeper cup, a thinner hinged lid and short folds around the margin. The same valve frames carry the mussel settlement surface, shelter contacts and drill holes. Drilling cost scales with lid thickness. The two species share filtration, burial, food accounting and cement failure. The food budget measures tissue equivalents and excludes shell carbonate.

The [tidal comparison](../../tests/studio-saltwater-shoals.test.js) starts with 64 potential seats and uses the same four-hour tide samples and food boundary for each history.

| History | Occupied seats | Crested oysters | Mean age | Mean length | Length standard deviation |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5 years | 61 | 14 | 1.21 years | 66.3 mm | 16.5 mm |
| 12 years | 59 | 24 | 1.32 years | 61.0 mm | 18.0 mm |

Length covaries positively with the available growth limit in both surveys. Species shares vary substantially in these small patches. The brackish control at 0.36 admits only eastern oysters. Removing larvae leaves both species absent. The five-year history uses an external food boundary until local filtration starts. These checks cannot establish an exact equilibrium.

### Schools feeding on the bottom

Spot use the finite offshore stock and the same turnover, migration and ration accounting as other Gulf visitors. Their entry window spans days 96–310 with a 17 °C threshold. A school samples one size class, a common search route and four to eight candidates, subject to water depth and funded presence. Each member steers and beats its own tail. Nearby headings and separation affect the search direction. A shallow target can draw a fish away. The pitched lip must reach the prey before an observed meal can replace background consumption. Clam worms and sand amphipods share the available feeding time.

A ten-second approach resolves the fins and steering with the regional meal budget already paid. In 12 schools on a flat bed, 75 fish started with mean speed 4.83 cm/s and standard deviation 1.04 cm/s. After a full circuit at the same phase the comparison gave 4.64 and 1.05 cm/s. Mean distance to the search point changed from 16.75 to 16.68 cm. Mean nearest-neighbour spacing stayed at 34 cm. Swim speed covaried positively with search speed in both samples. This control omits waves, obstacles and local prey.

The [interaction checks](../../tests/studio-saltwater-shoals.test.js) cover a deep worm, an exposed worm, a turned or raised snout, loss of prey, winter departure, opposite water impulses, a fall through air and changes in viewing detail. Live grabs exercise a single fish and the edge of a cemented shell. Active saves keep the poses and the broken bond. Unloaded schools retain identity and advance the route clock. Offshore reproduction and survival remain population estimates. The movement and food web run on the CPU. The renderer resolves the shell relief and fish pigment on the GPU.

[Species references](SOURCES.md#saltwater-reefs-and-schools-of-spot)

## Spring pollination in dune scrub

On seed 2187, use day 78 in daylight and the **Dune blueberry** or **Southeastern blueberry bee** views. Try day 165 on the same ridge for ripe berries.

| Spring flowers | Summer berries | Visiting female |
| --- | --- | --- |
| ![Pink-white bells on low scrub](dune-blueberry-spring.webp) | ![Dusty blue fruit on the same stems](../../tests/results/shell-island-field-guide/dune-blueberry.webp) | ![Yellow-backed bee with pollen brushes on the hind legs](../../tests/results/shell-island-field-guide/southeastern-blueberry-bee.webp) |

### Shrubs

The [Darrow’s blueberry survey](../../src/asset-studio/drift-seed.js) samples a gap alternating between seed arrival and shrub loss. The probability of occupancy is the arrival rate divided by the sum of both rates. Age given occupancy is exponential at the loss rate. Canes grow with age and site quality. Waterlogging, mobile sand and exposure to salt limit establishment. The model uses organic matter and drainage as habitat cues. It has no soil pH field, individual bird seed deliveries or continuing census of every root. Season changes the organs on a shoot. The patch food budget accounts for fruit set separately from the appearance of individual berries.

In 6,000 widely spaced trials per soil, the independent control started on bare sand and followed those two hazards for 100 years with the same seed supply. The table reports mean age and standard deviation in years among occupied sites.

| Organic matter index | Occupied at generation | After 100 years | Age at generation | Age after 100 years |
| ---: | ---: | ---: | ---: | ---: |
| 0.250 | 65.0% | 63.8% | 7.48 ± 7.25 | 7.67 ± 7.61 |
| 0.146 | 45.4% | 45.5% | 7.84 ± 7.65 | 7.63 ± 7.46 |

### Bee visits

The [spring survey](../../src/asset-studio/blueberry-bee.js) compares three possible nest sites in each of four strips per 48 m Gulf sector. Each entrance samples up to 18 nearby flowering crowns within 10 m. Arrival depends on dry, stable sand, live pore-bearing flowers and available nectar. The survey covers adult females visiting from an external population. The nest entrance is the boundary for pollen delivery. There are no underground tunnels, larvae or local brood survival estimates.

At a flower, planted feet and mouth contact allow collection. Vibration releases pore pollen. A trace on the body can fertilize a different shrub of the same species. Carrying pollen changes the mass and displacement of the bee. A full load is about 18% of unloaded mass. The model uses relative food units, with nectar and pollen leaving the plant budget once, and fruit drawing separately on plant reserves. When two species flower together, an identified recipient retains its own seed type. The CPU integrates flight and contact at up to 1/60 second per step and averages the force of individual wingbeats and the intensity of vibration.

Fresh visits replay the elapsed fraction of a staggered trip under the current weather and flower conditions. This estimates position and load without charging the present food budget again. It cannot reconstruct a previous storm or an earlier cut to a stem. In a three-shrub trial with a fixed food supply and 40 possible visitors, the 68-second continuous run and the fresh survey both held 34 bees. Mean distance from home was 1.18 ± 0.58 m in the continuous run and 1.19 ± 0.59 m in the survey. Mean pollen load was 8.27% and 8.23% of loaded mass respectively. The [checks](../../tests/studio-scrub-pollination.test.js) compare the spread and covariance of distance and load, wing effort and the next step. They also cover wet sand, cut stems, a single donor, still flowers, changing detail, a grab by the wing, travel, release, save and worker replay.

[Species references](SOURCES.md#spring-pollination-in-dune-scrub)

## Cattails and green treefrogs

[Species references](SOURCES.md#cattails-and-green-treefrogs) · [CPU checks](../../tests/studio-cattail-treefrog.test.js) · [Hand test](../../tests/studio-animal-grab.test.js)

### Wet banks

Southern cattail uses the shared gap survey. The rate of seed arrival falls as the water table recedes or rises over the shoots. Salt, burial, mobile sand and steep slopes reduce establishment. Each seedling needs an open site. A rhizome can reach a neighbouring gap only within its parent's lifetime. The daughter must survive at its own location. These are conditional ages under fixed local conditions. The survey resolves one generation of spread within a tile. The pollen tip ends above the thicker spike, which matures in place.

At each salt index we compared 6,000 free gaps with independent simulations of seed arrival and loss over 80 years. The comparison excludes daughter shoots. The second age column in each pair measures standard deviation.

| Salt index | Sampled occupancy | Evolved occupancy | Sampled age in years | Evolved age in years |
| --- | ---: | ---: | ---: | ---: |
| 0.09 | 81.65% | 81.55% | 3.45 ± 3.56 | 3.44 ± 3.37 |
| 0.32 | 45.23% | 45.03% | 1.15 ± 1.15 | 1.16 ± 1.14 |

Dry, deeply submerged, buried and saline controls produced zero establishment. Removing older crowns makes room for new plants. Adding cattails left the original seed 2187 stand intact.

### Frog visits

The visible census starts at metamorphosis. An open regional population supplies adult visitors and froglets. The pond must have sustained freshwater, oxygen and low salinity from a spring or summer laying date through a sampled 52–75 days of development. We track the current uninterrupted interval, capped at 75 days, in the shared ecological history. All 100 regional checkpoints had suitable conditions on the sampling date. The rebuilt histories show that 17 had an interruption within the previous 75 days. The shortest continuous interval was 205 hours. An older save without this record assumes its opening conditions persisted. A salt pulse cut the interval to zero. After 51 fresh days the survey still had no froglets. Restoring the saved interval and continuing through 75 days recovered the eligible cohort. Egg masses and tadpoles are outside the local survey.

A suitable nearby basin, flying prey and a reachable stand determine admission. Each visit starts on an intact stalk and replays its own elapsed time under the current boundary. The history uses the flight census as a sample, leaving live prey and the food ledger untouched. On a warm night, tongue reach and direction decide whether a frog can take a small flying insect. A confirmed live catch removes one representative, transfers its momentum and charges the local flying stock once. Food carried away by visitors leaves the regional inventory.

At the same phase of 28 staggered visits, a fresh survey and one advanced through a complete renewal both held 26 frogs, 18 swimming. Body length standard deviation was 10.7 mm. Mean height was 0.183 m with a 0.301 m standard deviation in both. The height and length product, effort reserve and next tick also agreed within the test tolerances. This is a check under fixed forcing. It does not establish invariance under every weather sequence.

Feet hold the root-relative rest cylinders shared with plant sight. Grip depends on pad area, available force and limb reach. The stalk and sand are fixed supports during a step. We do not resolve wind bending under the feet or feed frog weight back into the shoot. A cut stalk, displaced planting or excessive load breaks purchase. A kick exchanges momentum with its local water cell. Tests cover both flow directions, a passive control, an unsupported leap, a carried frog crossing to the bay, a midair save, archived visitors, camera detail and agreement with the wildlife worker. The body uses CPU substeps of at most 1/120 second. Visit rates, pad strength, salinity thresholds, drag and stroke coefficients are simulation assumptions.

## Marsh burrows and pond margins

[Guide portraits](../../tests/results/shell-island-field-guide/index.html) · [Habitat references](SOURCES.md#marsh-burrows-and-pond-margins) · [Population and movement checks](../../tests/studio-marsh-birds-and-crabs.test.js)

### Two fiddlers on one bank

Each burrow on a live bay flat gets one species assignment. We infer fine sediment from retained organic matter, saturation, shelter and low sand mobility. The likelihood of a Gulf marsh fiddler drops on dry, exposed, fresh or highly mobile ground. Grain size, sorting and the fitted salinity response remain approximations. Old saves retain their sand fiddlers. On the spring survey of seed 2187, eight marsh and two sand fiddlers shared ten burrows. Reloading and leaving the bank preserved that census.

The two species share deposit food, predators and one edible stock. Flooded burrows close to immigrants. Neighbors can fill vacancies of their own species and local recruitment needs two compatible adults. At the modeled bank resolution one migrant carries its fraction of the donor stock by estimated body volume. In the two-species test a crab with half the other resident’s volume carried a third of that stock. Removing a compatible parent prevented recruitment.

A marsh crab steers by loading its planted legs. At touchdown the new target has zero slip. A stale displacement here could lift the same foot again before it bore weight. The opening survey integrates 24 seconds at 24 Hz, long enough to cover the roughly 18-second feeding circuit and a display cycle, under the current sheltered tide. Flooded animals start under cover. The replay does not spend food a second time. It holds weather and exposure fixed and omits past disturbances and encounters with individual predators.

On a level exposed bank with 48 well-fed adult males, first-load distance from the burrow averaged 18.6 cm with a standard deviation of 5.7 cm. After another 30 seconds of prior activity under the same conditions, the matched control averaged 17.8 cm with a standard deviation of 5.3 cm. Waving fractions were 60% and 52%. Mean ranges changed less than a millimeter on the first live step. The test also checks covariance between waving and distance. The sample measures the fast gait and display cycles, not population equilibrium across years.

### Seasonal teal

An open flyway supplies single adults and occasional pairs in fall, winter and spring. Each Gulf stretch surveys one pond basin where available. A candidate searches eight directions at 54 cm intervals out to 14 m for shallow, gently sloping, low-salinity margins. It can walk, paddle, flush and land. The lowered bill has to reach wet sediment for a feeding contact. Dry, deep, salty, depleted and summer controls admitted no visitors. The current model omits breeding away from the island, seeds and other foods.

The CPU replays the elapsed part of each visit at 24 Hz, starting with the fractional arrival step. With the boundary held constant a fresh census and one advanced through a full renewal matched on 12 birds, including five dabbling, through the first live tick. Checks cover identity, length, position, heading, neck angle and paddling. A carry across the island leaves the original visit vacant and carries its own movement and alarm through a save.

Surface hunters and dabblers draw from the same finite larval stock. A resolved feeding bout replaces up to a tenth of an ecological hour of its own regional demand on the reached patch. Up to 28% returns as pond nutrients and the rest leaves the system with the visitors. Seasonal demand and recycling are modeling choices. The regional solver estimates shallow habitat from the freshwater lens and salinity, without simulating every bill or pond contour.

The four regional histories each ran through 15 prior years and the sampled year. The 100 stored checkpoints retain a mean swale larval stock of 2.0101 ± 0.0848 units, compared with 2.0118 ± 0.0846 before this change. Mean fiddler stock remains 0.7148 ± 0.0416. Rebuilding the histories also replaced the assumption that every fresh pond had been continuously suitable for the previous 75 days. The [frog survey checks](../../tests/studio-cattail-treefrog.test.js) cover the intervening interruptions.

## Open beach plants and grazers

[Seaside spurge](../../tests/results/shell-island-field-guide/seaside-spurge.webp) · [Wrack isopod](../../tests/results/shell-island-field-guide/wrack-isopod.webp) · [Habitat references](SOURCES.md#open-beach-plants-and-grazers) · [Numerical checks](../../tests/studio-beach-plants-and-grazers.test.js) · [Hand and release](../../tests/studio-animal-grab.test.js)

### Open gaps above the wash

A perennial can arrive from the regional seed supply or lose an established crown. Each tile tests 20 possible sites, leaving a 23 cm gap to other plants. As for beach croton, the strand supplies nutrients and the local water level, moisture, salt exposure and sand movement limit survival. Low shoots are sensitive to shade and shallow burial. Seaside spurge has no runner recruitment. The crown size depends on site quality and age. Opposite fleshy leaves stay in place as axillary flowers give way to three-lobed capsules. The dune nectar survey found 13 accessible flowering crowns on day 155 and none on day 302 in the same seed 2187 sample. The canopy worker reproduced positions and ages without moving the older species. One shared wind exposure per plant now covers 390 parts.

[American sand wasps](../../src/asset-studio/sand-wasp.js) compare open flower radius divided by distance to the actual bloom. This approximates angular width inside their existing forage radius. Ranking sites by distance to the root had diverted both former blanketflower visitors to spurge. In the [nine-sector survey](../../tests/studio-foredune-foraging.test.js), the same individuals reached blanketflowers again. Wasps also reached spurge, beach croton and railroad vine. Moving a wasp close to the smaller bloom reversed its choice even when we reversed the order of the flowers. Closing both flowers removed the target.

Under a fixed environment the occupied fraction is arrival divided by arrival plus loss. The age of an occupied site is exponential at the loss rate. We compared 12,000 isolated gaps per condition with independent 50-year histories that began empty. Each pair below gives the generated sample followed by the running control.

| Strand enrichment | Occupied | Mean age in years | Root mean square age in years |
| --- | --- | --- | --- |
| 0 | 41.5% / 40.6% | 2.59 / 2.62 | 3.66 / 3.70 |
| 0.9 | 57.5% / 57.9% | 2.64 / 2.71 | 3.73 / 3.84 |

Nine centimetres of burial, continuous dune cover, flooding or loss of seed supply each stopped establishment. This is a conditional survey with an open regional seed source. It does not track the dispersal of every capsule or reconstruct a changing shoreline over those 50 years.

### Small crustaceans on the wrack line

The beach survey samples up to 22 exposed ends per 48 m Gulf stretch. It shares the beach darkling’s landing geometry and the wrack inventory’s local remaining fraction. An isopod can surface where a damp strand is softening and the sand is above water. In the first Gulf stretch of seed 2187 on day 200, four were out at midnight and none at noon. Dry sand, submersion, exhausted wrack or removal of local small crustaceans each yielded no visits. The light response allows some daytime activity.

Each 9–14 mm animal has its own identity, attention and 14 feet. Contact between the mouth and a reachable strand draws from local wrack and replaces part of the shared background grazing demand. A ghost crab must reach the animal to take it. The wrack and small crustacean budgets balanced after feeding and predation. The live hand carried the entire pose. The animal fell after release, found purchase and pushed away. Travel and restore kept a single identity on the receiving stretch. A visitor carried to the bay left after its visit without seeding another survey there. Five wildlife worker steps matched the local CPU path in position, heading, support and attention.

The CPU reconstructs only the elapsed part of a surface visit, in steps of at most 1/30 s. Prior grazing is covered by the regional history. On a flat shore with the same starting food, tide and light, 55 of 80 independent visits were active both at first load and after eight seconds of running through renewals. Mean displacement was 7.88 versus 7.81 cm, root mean square displacement 7.91 versus 7.84 cm, and 85% of active animals were feeding in both. After the next step 57 versus 56 were active. This checks a fixed boundary over short visits. Below-sand residency and reproduction remain part of the shared small-crustacean population. The survey follows the standing windrow supply and does not follow individual scraps carried away by hand.

## Mockingbird and buckeye wings

The [northern mockingbird](../../tests/results/shell-island-field-guide/northern-mockingbird.webp) carries pale tips on two rows of coverts. The white bases of the primaries show as the wrist opens. Six pairs of tail feathers follow four bending links. A distant view groups the feathers into wider vanes. The hand uses the full fan width along those links at every viewing distance. Fine barbs use the existing shared feather budget and add no mass.

The [common buckeye](../../tests/results/shell-island-field-guide/common-buckeye.webp) has four moving wing surfaces. Each projected Gaussian bounds one thin panel. The contour clips the visible surface, its shadow and the pointer ray. The color transitions soften as the scales become too small to resolve. Contact uses overlapping thin ellipsoids along eight chords of each forewing and six of each hindwing. This approximates the perimeter and leaves the folding motion with the existing wing joints.

[Wing checks](../../tests/studio-wing-surfaces.test.js) cover both faces of open and folded wings, rays just outside the outline, contact along the curved margins, changes in scale and detail, restored poses and the difference between reaching a spread tail and missing a folded one. A sweep through 100 intervals in each of three wing postures checks for sudden feather rotations. Flight forces, body mass and saved state are unchanged.

## Dwarf sea hare surface

The [new field portrait](../../tests/results/shell-island-field-guide/dwarf-sea-hare.webp) shows one continuous animal from the foot to the rolled feelers. The two lobes curl inwards along their upper margins. Rust mottling, cream flecks and the eye spots travel with the tissue. The pigment at a withdrawing tip covers less of the animal as the head closes around it. The older [grazing and turnover checks](#grazing-and-turnover) still apply. This change introduces no new life history, food or movement state.

One projected covariance encloses the smooth union. The viewer and pointer use matching fields in body lengths. Sunlight uses the same field and the [shared wall optics](../rendering/BACKLOG.md#translucent-materials). For the grazing animal on Gulf shelf tile 9,−10, a nearly tangent view used to exhaust 72 steps between folds. The solver now takes a minimum step of 0.004 lengths (76–148 μm) and interpolates back to the entrance. A new [surface check](../../tests/studio-sea-hare-surface.test.js) covers that view, both directions of neck rotation, head withdrawal, contact centres, scale, restore and the gap beside the head. Mechanical contacts still use a coarser envelope of 30 ellipsoids. The rolled grooves have no separate physical interior.

The wet surface uses moving reflections of the environment, sun and lamp. Refractive index 1.435, extinction 1,260 m⁻¹, peak scattering albedo 0.965 and asymmetry 0.24 are appearance estimates. They describe the combined surface and tissue without simulating a separate mucus fluid. The optical calculation does not change the mass or energy stores. At 28 mm long the central back passes less than 0.01% of an unscattered vertical beam. A 1 mm path passes about 28% before surface losses.

In the local Chrome preview on a Radeon Pro 560X, 81 straight WebGL 2 rays at 19, 28 and 37 mm and neck angles −0.81, 0 and 0.81 radians agreed with 8,000 CPU samples per ray to within 0.00187 in opacity on an 8-bit target. These used equal indices to isolate tissue thickness, including empty water. The [16 folded tissue controls](../../tests/studio-sea-transmission.js) and [72 transport bands](../../tests/studio-volume-transport.js) stayed within 0.00370 and 0.00196 respectively.

## Lined seahorse surface

In the [field portrait](../../tests/results/shell-island-field-guide/lined-seahorse.webp), pale lines fan out from the eye and follow the curve of the neck. The [Florida Museum account](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/lined-seahorse/) informed the low coronet, the larger first, third, fifth, seventh and eleventh trunk rings, the lighter belly and the pale spots on the tail. The warm brown and gold palette represents part of the species’ color range.

The body follows the same stations as the contact envelope. The cheek, brow, crest and tubular jaw turn with the head. Each pupil follows its own direction of gaze relative to the horizon, even as the head nods. The dorsal membrane follows the existing eight-panel propulsion model. The tail bends through fourteen joints. Its thirty-six surface rings share those joints, with the edges of each section meeting on the bisector of the bend. Fine ridges, markings and transparent fin rays contribute no additional mass, collision parts or thrust. The tail still responds to contact and water drag without gripping individual leaves.

[Surface checks](../../tests/studio-seahorse-form.test.js) cover bent joints at three scales, a change in head angle, a stopped stroke, rotation, detail changes, restore and picking through open water. The [live meadow checks](../../tests/studio-living-shells.test.js) exercise feeding, flow, carrying, release, travel and continued motion after reload. The remodel adds no persistent state or settling period.

In the local WebGL 2 preview, the surface and the pointer agreed within 0.000012 standing heights over 1,160 distance samples. This compared 29 local points per volume at 0.46× and 1.7× scale, with a tighter curl in the larger pose. Distances were read back in 16 bits. The check measures the surface field before pixel filtering. Cast shadows still use the enclosing splats.

## Double crab

The [Double crab](../../tests/results/shell-island-field-guide/double-crab.webp) is an imagined oyster reef animal. The reference is the [hooked mussel portrait](../../tests/results/shell-island-field-guide/hooked-mussel.webp). Its four visible eyes suggested placing the centres of two flatback shields 0.38 shell lengths apart. The larger claws face out. The smaller pair share the feeding budget in proportion to how many touch the flooded bed. The walking legs alternate in length around the outside edge. The trunk is rigid. Its displaced volume uses the union of two equal ellipsoids, with the overlapping lens counted once. Clearance and drag use the outside dimensions. As for the flatback, the leg links have no independent mass.

With imagined wildlife enabled, arrivals use the existing oyster rim encounters and a separate seed. The provisional rate is 0.012 per flooded metre per ecological hour before habitat and supply limits, compared with 0.032 for the flatback. The historical solve follows the last 1,440 hours of larval encounters, food and tidal exposure with the local nutrient boundary held fixed. It resolves the final approach to shelter over up to eight seconds. Earlier feeding assumes a quiet bed.

For seed 2187 at the default tide with mixed oysters, Gulf sectors 3, 1, 2, 4, 5, 6, 0 and −2 held 11, 4, 0, 5, 1, 1, 0 and 4 Double crabs after five years of reef history. Eight years gave 12, 3, 0, 4, 1, 0, 0 and 6. Mean ages were 552 and 542 hours with standard deviations of 300 and 284 hours. Mean shell lengths were 11.19 and 11.16 mm. The correlation of age with shelter occupancy was 0.10 and 0.06. Of 26 crabs in each sample, 15 and 17 started under cover and 14 and 17 were under cover after two seconds of movement. This small comparison checks the handoff at one tide only.

[Interaction checks](../../tests/studio-double-crab.test.js) cover the wildlife switch, loss of living shell or water, live settlement and nutrient accounting, separate feeding contacts on a slope, sight lines at two sizes, turning and stopping, and carrying one animal across sectors by either shell. The original flatback keeps its own arrival clock and eight feet.

## Seagrass and sediment pockets

[Star grass](https://www.floridamuseum.ufl.edu/southflorida/habitats/seagrasses/species/) (*Halophila engelmannii*) grows on creeping runners. Each short stalk has two pairs of scales and a whorl of four to eight leaves. In live barrier meadows the short grasses divide the same available space. After brackish recruitment, higher salinity and lower scour favour star grass. Its share increases with depth within the meadow’s light limit. New growth uses the same split. The runner survey uses the seed of the actual patch, regardless of draw distance. The coarse meadow still carries shared biomass.

[Tube-building amphipods](https://invasions.si.edu/nemesis/species_summary/93329) (*Ampelisca abdita*) use the existing filtering amphipod food supply and turnover. An individual has five walking pairs, two feeding pairs, a jointed abdomen and a head that turns towards flow. Its mouth must be submerged to filter phytoplankton. Nearby leaves reduce exposure. Footing, body size and position relative to the mouth of the pocket affect shelter. The support and cover calculation resolves the millimetre-scale rim. The model keeps its walking stance at the rim. It omits the inverted feeding posture, buried shaft, individual silk fibres and transport of individual grains.

A patch partitions the same sediment between loose and bound fractions. Work depends on oxygen, food in the deposit and canopy cover. Loosening increases with squared local current speed. New occupied patches use the steady balance under background still water with local conditions held fixed. Feet settle on the [excavated ground](#shared-excavation) over one second. The animal starts with up to a day of feeding and digestion using the same reserve calculations as the pipefish. Previous meals belong to the regional history. This approximates a maintained bed and omits the recent sequence of wave crests. Saves preserve the banks independently of the animal, including empty surveys. During travel, untended banks relax and occupied ones approach their local balance in background flow.

[Meadow checks](../../tests/studio-seagrass-pockets.test.js) on seed 2187 exercised 1,650 blades and all five whorl sizes. Removing one blade left its neighbours attached and a free fragment drifting in current. Starting from loose sediment and stepping for 100 seconds gave a bound fraction of 0.903554, against 0.903555 at survey. In 0.32 m/s flow for ten seconds the fraction fell to 0.533 under cover and 0.045 with the canopy gone. Across 128 initial feeding phases at a constant 85% ration, mean fullness was 0.819 after a day and 0.808 after another day, with standard deviations of 0.047 and 0.048. Fuller animals tended to have a longer delay until the next meal in both samples. With no food the gut emptied in all trials. With an 8 cm displacement the animal found its original pocket. At 16 cm it settled elsewhere while the old rim eroded. Checks cover finite food exchange, head turns, hand release, travel, reload and matching worker decisions.

## Early morning on the foredune

Look on open Gulf dunes in April. [Beach evening primrose](../../tests/results/shell-island-field-guide/beach-evening-primrose.webp) spreads close to the sand. Its flowers open around sunset and fade after sunrise. [Mining bees](../../tests/results/shell-island-field-guide/mining-bee.webp) can reach them during warm morning flights. A spring survey on seed 2187, day 115 at 08:12 and 24 °C found an active bee in Gulf sector 1. This is a possible encounter between two independently distributed forms. The project makes no claim of a documented local pollinator pairing.

The [plant description](https://ask.ifas.ufl.edu/publication/sg177) and [flowering record](https://www.efloras.org/florataxon.aspx?flora_id=1&taxon_id=250130370) inform the spreading shoots, four yellow petals, capsule and capacity to self-pollinate. Each representative crown has five shoots. Days 91–305, a 17:30–19:00 opening and an 08:30–10:30 decline with a local phase offset approximate flowering. Individual flowers are not tracked from bud to capsule. Picking, visible flowers, shadows and insects share the solar clock. A hardware WebGPU check of 2,016 organ, hour, day and position combinations agreed with the CPU reference within 0.0000013 on a zero to one scale.

At patch scale the model assigns 14% of the existing low vine area to the primrose, holding the total area constant. Both self-pollination and cross-pollination spend vegetation reserves. Self-pollination uses the grain filling rate scaled by open flower cover and canopy light. Dry capsules feed the mixed seed supply. Only the remaining vine area supplies floating vine seeds. Visible crowns sample a regional seed supply under fixed substrate conditions. A local crop does not determine its own future crown count. The flowering hours, cover share, growth and loss rates are estimates.

For [5,000 isolated seed sites per treatment](../../tests/studio-primrose-and-miners.test.js), the arrival and loss balance gave 69.56% occupancy at 12 mm burial versus 69.38% after 30 years from bare sand. Plant age averaged 1.21 versus 1.19 years with standard deviations of 1.20 and 1.17 years. At 74 mm, occupancy dropped to 11.58% versus 10.10%. The tests compare age and size covariance too. Flooding, dense cover, high salt and deeper burial shut recruitment down. These checks isolate turnover from crowding and storm history.

The [spring miner](https://www.flawildflowers.org/know-your-native-pollinators-mining-bees/) represents a female *Andrena* visiting from a ground nest. Nest exposure, drainage, sand stability, the local open crop and nectar all limit visits. Four possible entrances per Gulf sector sample a 10 m search radius. The CPU simulates flight, leg support, head movement and mouth contact. The hind legs carry exposed pollen, which adds inertia. These bees can visit blanketflowers and primroses. They cannot shake pollen out of blueberry pores. Plant and nectar withdrawals leave the food budget as exports to an open population. The burrow interior and immature bees remain outside this model.

A fixed morning control ran through complete visits before resampling the same 24 sites. Both runs found the same 22 active individuals. Initial mean distance from the entrance was 1.09 m against 1.11 m in the control, with standard deviations of 0.72 and 0.71 m. Mean pollen mass fractions were 5.34% and 5.35%. The checks include distance and load covariance, wing effort and the following step. Reconstructing an elapsed visit uses current conditions without a second withdrawal. It cannot reconstruct a recent change in weather outside the loaded area. Additional checks cover cutting, nectar accounting, release after a carry across the island, a pebble strike, save and restore, streaming and agreement with the wildlife worker.

## Maidencane and backswimmers

On seed 2187, use the **Maidencane** and **Backswimmer** views to find live residents of freshwater swales. Compare the [field guide](../../tests/results/shell-island-field-guide/index.html) with the [source notes](SOURCES.md#maidencane-and-backswimmers).

[Maidencane](../../tests/results/shell-island-field-guide/maidencane.webp) grows on saturated sand and in shallow water. Salinity, burial, slope, sand movement and water depth limit establishment. The [pond survey](../../src/asset-studio/salt-marsh.js) samples the balance of arrivals and losses for each gap. The age of a surviving founder limits how far its rhizomes could have reached. Daughter shoots also need wet ground and room among the other canes. Slender culms can pass through mixed vegetation. Their alternating blades, summer panicles and ripening grain move with the stems. Dry banks can receive grass litter.

The [bank tests](../../tests/studio-maidencane-and-backswimmers.test.js) compare 6,000 independent gaps per treatment with 60 years of continuous arrival and loss from bare sand. The salinity scale runs from fresh to full seawater. The rates are model estimates. The census resolves a single generation of lateral spread per tile. It does not integrate decades of individual root competition or reconstruct historical storms.

| Salinity | Survey occupancy | Running occupancy | Mean founder age in years, survey / running | Age standard deviation, survey / running |
| --- | ---: | ---: | ---: | ---: |
| 0.04 | 80.7% | 80.0% | 2.84 / 2.81 | 2.82 / 2.74 |
| 0.15 | 29.7% | 28.7% | 0.89 / 0.91 | 0.90 / 0.92 |

[Backswimmers](../../tests/results/shell-island-field-guide/backswimmer.webp) arrive as individual adults from the wider pond population. Each 11–15 mm insect carries air on its belly. Its rear legs spread their fringes on the power stroke, fold them on recovery and sweep unequally to steer. [The CPU solver](../../src/asset-studio/backswimmer-body.js) samples both blades before applying drag in steps of at most 1/120 second. The water column receives opposing impulses and the buoyant load. A reduced air reserve weakens diving. Residual gas can lift the abdomen to the surface to breathe. The model approximates the air store as one volume, uses a local water plane and treats dry landings as passive. It omits overland flight, eggs and nymphs.

Only the four shorter legs encounter emerging midges. The model estimates the volume their tips sweep relative to prey rising through the upper 9.5 cm. It draws from the same local emergence allowance as water striders, with one debit per paid feeding interval. A recorded meal displaces background hunting. Up to 28% returns to pond nutrients and the balance leaves with the visitors. The encounter density, stroke rate and gas exchange rates are estimates. Individual ascending midges remain unresolved.

Across 64 sites, 27 seconds of live turnover at 30 decisions per second and a fresh survey at that same time agreed on identities, positions and air reserves under fixed conditions. Mean depth was 5.25 cm with a standard deviation of 2.72 cm. Mean remaining air was 47% and the air–depth correlation was 0.20 in both runs. The survey replays elapsed time since each arrival using the available water and food conditions. Returning to an archived encounter retains the original body and advances only the absence, capped at one visit for prolonged confinement. Replaying a visit never spends food or adds a second wake. Handling, stone impacts, unequal strokes, oxygen depletion, current, transfer to the bay, save restoration and agreement with the decision worker have separate checks.

## Life above the wash

Use the **Seabeach amaranth** and **Beach earwig** views on the live beach. On the established island, seed 2187 had a feeding earwig in `gulf:4` at midnight on days 200 and 219. The shorter four-day test history on day 200 had two at midnight and none at noon. The field guide shows a night visitor under daylight for identification. See the [habitat references](SOURCES.md#life-above-the-wash) and [numerical checks](../../tests/studio-amaranth-and-earwigs.test.js).

[Seabeach amaranth](../../tests/results/shell-island-field-guide/seabeach-amaranth.webp) comes from the Atlantic portion of the regional model. Salt spray, flooding, burial, sand movement and crowding limit the gaps where it can establish. Strand deposits contribute to the organic matter and seed supply. Each tile samples 20 possible sites, excluding points within 32 cm of an existing crown. The founder age measures persistence of a seed patch. Each year fresh leaves, axillary flowers and dry seed appear on the same framework, with the stems remaining as stubble in winter. The model does not follow individual seeds or rebuild every stem each spring.

At fixed conditions the occupied fraction is the arrival rate divided by the sum of the arrival and loss rates. Established patches have exponentially distributed ages at the local loss rate. The comparison below uses 40,000 isolated gaps per treatment and an independent 35-year sequence of arrivals and losses starting from bare sand. Across 51 mapped tiles the main thread and canopy worker found the same 21 patches without displacing earlier species.

| Strand supply index | Generated cover of available sites | Running cover | Mean patch age in years, generated / running | Age standard deviation, generated / running |
| --- | ---: | ---: | ---: | ---: |
| 0.06 | 18.81% | 19.17% | 1.13 / 1.13 | 1.11 / 1.11 |
| 0.74 | 70.80% | 70.54% | 1.11 / 1.12 | 1.12 / 1.11 |

[Beach earwigs](../../tests/results/shell-island-field-guide/beach-earwig.webp) visit exposed ends of damp, aging wrack from the surrounding shore. Each 16–26 mm adult turns its head toward a nearby tip. Six feet push against the surface, and a chain of six weighted segments carries the rear forceps through turns and falls. New visits sample a staggered phase and replay that part of the visit at up to 1/30 second per decision with the current local boundary held fixed. They do not charge the nursery again for past feeding. Eggs, nests and movement outside a visit remain unresolved.

The prey proxy is the local stock of kelp fly eggs and larvae. The diet share and feeding rate are model assumptions. Background loss uses darkness, wrack cover and prey availability across 128 food patches, including unvisited areas. It averages the moisture and exposure of individual fragments. A visible jaw touching a suitable edge can bring forward up to six minutes of that patch's demand. Nearby hunters share the credit. Intake leaves the local food web with the visiting predator. In a matched six-minute check both paths ended with 0.0324294 units of young, down from 0.0324902. The adult stock stayed unchanged during the hunt. The fly, meal and wrack budgets balanced to within 10⁻¹⁰ through three day cycles and a restore.

The [regional generator](../../tools/asset-studio/build-coastal-history.mjs) ran the new food web for 15 years on each of four coasts before the survey year. Replaying all 96 adjacent 15-day intervals between the 100 saved states gave a maximum absolute difference below 6.5 × 10⁻¹⁰. In the new samples, immature kelp fly biomass peaked on day 226 at 0.0144–0.0161 regional units. The previous archive peaked on day 196 at 0.0258–0.0267. These are simulated seasonal responses to compare across model revisions. The feeding coefficients have no field calibration.

For 160 independent surveys at a fixed night boundary, ten seconds of live turnover and fresh generation agreed on all 27 active identities. Both runs had 21 feeding, a mean distance from home of 8.57 cm and a standard deviation of 1.40 cm. They also agreed on distance versus visit phase, foot contact and the next step. Further tests cover flooding, drying, food and cover removal, head turns, lost footing, restraint, carrying by the abdomen, travel between shores and restoration. Wildlife decisions run on the CPU. The worker and local paths agree on positions, abdominal links, attention and prey balance.

## Shells in the shallows

Use **Southern quahog** and **Lightning whelk** in the live beach's wildlife views. Both occur in the shallow Gulf bed near seagrass. At seed 2187, the [handling test](../../tests/studio-sand-mollusks.test.js) carries each from `gulf:3` into `gulf:2`, restores the falling body and checks its return to the bottom. The same test checks an empty shell, a trip 1.35 km alongshore and a 7.3 cm difference between the physical bed and its visible surface. Framing, drawing and the pointer account for that difference without moving the animal.

- A [southern quahog](../../tests/results/shell-island-field-guide/southern-quahog.webp) works its way into yielding sediment. A layer of shells can stop its progress. Its siphons need to clear the bed and reach oxygenated water. Digging costs energy. Pumping draws from the same finite phytoplankton ration as the nearby reef filters.
- A [lightning whelk](../../tests/results/shell-island-field-guide/lightning-whelk.webp) turns its head toward an exposed feeding edge, then advances as its foot finds purchase. A narrow lip can enter an open gap. The ratio of foot area to closing muscle area sets how far it can force the valves apart. The proboscis must reach the gap to take tissue. Lifting the whelk unloads the seam. Closed or oversized prey resisted the same approach.
- Dead residents leave a loose shell. In 220 hours of turnover, the test tracked incoming and departing tissue, both animals' reserves, phytoplankton, sediment food and pending deposits. The balance closed to within 10⁻⁹ food units. The CPU treats the bed as a support and the foot as strongly damped. It resolves three patches of contact, without moving individual grains or modelling shell fracture. The [species references](SOURCES.md#shells-in-the-shallows) guide form, habitat and diet. The sizes, loads and rates below are simulation assumptions.

Each stretch samples up to three circles of radius 55 cm near seagrass. The surrounding bed supplies 53–107 mm clams and 98–182 mm whelks. The model tracks 72–144 hours of residence in the visible layer and up to 72 hours of shell persistence after death. It leaves regional breeding and mineral recycling outside the survey. A shared 15-day tidal history at half-hour intervals establishes arrival clocks, burial, feeding, deaths and empty shells. The replay holds sediment, salinity and food supply fixed and includes only the local sand residents. Once loaded, they share food and prey with nearby reef residents. Saved patches keep their residents and arrival clocks.

The [survey comparison](../../tests/studio-sand-mollusks.test.js) uses a flat bed at −0.85 m. Independent controls ran for 30 days at 15-minute intervals to the same tidal phase. The columns show fresh generation followed by the longer run. Residence time measures hours since arrival.

| Water and sample size | Live animals per patch, mean ± SD | Live whelks per patch | Empty shells per patch | Mean clam residence | Mean fraction of clam height buried |
| --- | ---: | ---: | ---: | ---: | ---: |
| Marine, 168 patches | 5.78 ± 2.36 / 5.70 ± 2.31 | 1.14 / 1.30 | 0.97 / 1.15 | 55.1 / 52.0 h | 68% / 70% |
| 55% salinity, 72 patches | 1.97 ± 1.48 / 2.11 ± 1.20 | 0.38 / 0.56 | 0.22 / 0.46 | 52.9 / 47.4 h | 64% / 66% |

Larger clams buried a greater fraction of their height. The covariance with shell length was 1.89 / 1.83 mm in marine water and 2.00 / 1.87 mm in diluted water. Fresh water admitted neither species. These checks cover selected statistics under fixed conditions. Rare empty shells in diluted water showed the largest relative difference.

On seed 2187 the six Gulf sectors from 0 through 5 yielded 56 quahogs, 20 whelks and 20 empty shells. The survey targets favourable patches, so those counts cannot estimate density across the entire bed. Repeating just the shell history three times per sector on the same cached terrain took 22–93 ms per sector, median 55 ms, on an Intel Core i9-8950HK Mac with Node 22.22.2 while other tests ran. This measures CPU generation only. The guide uses 816 × 612 in-engine images with supersampling.

The wider survey exposed four assumptions on the preceding revision. The [pond check](../../tests/studio-maidencane-and-backswimmers.test.js) now restores the sampled water height even at a vacant site. The [strand check](../../tests/studio-strand-and-reef.test.js) keeps its prior plant roster as a control and verifies that removing a bean runner opens space for amaranth only within the recruitment gap. The [impact survey](../../tests/studio-wildlife-impact.test.js) visits the banks before going offshore and includes spring and night visits. The [travel check](../../tests/studio-wildlife-travel.test.js) includes imagined reef residents and checks the builder's saved contact with its sediment pocket separately from free travel.

## Grass and burs on the foredune

[Dune sandspur](../../tests/results/shell-island-field-guide/dune-sandspur.webp) grows from seed in open patches above the wash. In the [foredune checks](../../tests/studio-sandspur-and-grasshoppers.test.js), 48 distinct tiles on seed 2187 held 43 patches along a 900 m transect, 23 m inland plus the local backshore extension. Flooding, burial, heavy salt exposure, closed cover or the absence of a nearby dune seed source stopped recruitment. The same seeds and terrain gave the same crowns in the canopy worker.

Patch age measures how long viable seed has persisted at a site. Leaves, flowers and burs have an annual cycle, with dry stems remaining over winter. Under fixed conditions, generation samples the equilibrium of seed arrival and loss. Each row compares 26,000 potential sites with a 35-year simulation of those transitions. Values show generation followed by the longer run.

| Dune cover | Occupied sites | Mean patch age in years | Age SD in years |
| --- | ---: | ---: | ---: |
| 45% | 50.88% / 50.93% | 1.037 / 1.057 | 1.040 / 1.043 |
| 84% | 16.42% / 16.74% | 0.580 / 0.580 | 0.569 / 0.583 |

The regional model assigns annual grasses a share of foredune grain production equal to 24% of the open fraction. Their seed fills later than sea oats. Both draw on the same plants and feed a shared grass seed stock. Starting with empty stocks, 24 six-hour intervals under fixed day 238 conditions supplied loose seed, mouse meals and caches with balanced transfers. Day 317 produced no new grain. Individual burs have no separate trajectories.

[American bird grasshoppers](../../tests/results/shell-island-field-guide/american-bird-grasshopper.webp) graze grasses and low herbs. Flooded or depleted sectors supplied no leaves. Eggs, nymphs and adults exchange tissue with the dune food web. Two warm laying windows and winter survival of adults produced two egg peaks on all four regional histories. Timing, site density and grass shares are simulation estimates. Each 48 m sector samples up to nine individual encounters from the stages present. Maturation occurs in the regional population. A particular visible nymph keeps its identity and stage.

The CPU archive contains 100 observations from four 15-year histories. Replaying days 211–240 at two-hour intervals reproduced the next observation of eggs, nymphs, adults, dune foliage and grass fruit within 9 × 10⁻¹⁵. The largest insect balance or transfer discrepancy was below 9 × 10⁻¹⁷. With air 8 °C cooler over those 30 days, mean adult stock fell from 0.188 ± 0.025 to 0.129 ± 0.019 and nymph stock from 0.307 ± 0.031 to 0.211 ± 0.027 in model units. The adult–nymph correlation across the four regions was 0.997 in both the archive and replay. This checks continuity over one interval. Older saves missing this species sample the closest regional season and retain any existing populations.

At 240 Hz the six feet load and release against the ground. Adult escape flight uses averaged 24 Hz wing effort and accounts for the opposing impulse in the prescribed air. In 13 frames at 60 Hz, an adult moved 26.4 cm along the escape axis and a nymph moved 19.1 cm. A 7 m/s crosswind added 1.25 cm of drift. Removing support prevented launch. The solve covers short escapes and omits sustained migration and resolved wakes. Saving in flight preserved the next eight frames exactly. Changing viewing distance left the pose intact. The [handling checks](../../tests/studio-animal-grab.test.js) also exercise pickup, transport and release. See the [species references](SOURCES.md#grass-and-burs-on-the-foredune).

## Two hunters in the shallows

The [Gulf flounder](../../tests/results/shell-island-field-guide/gulf-flounder.webp) and [great blue heron](../../tests/results/shell-island-field-guide/great-blue-heron.webp) draw from the same local baitfish supply. A catch at the snout or bill reduces the prey stock and counts toward the predator’s ration. Distant feeding accounts for the remaining demand. The [field references](SOURCES.md#two-hunters-in-the-shallows) inform shape, habitat and hunting style. The dimensions, rates, dates and temperature boundaries below are simulation choices.

- **Gulf flounder.** The regional population moves between the shelf and inshore water as food, season and temperature permit. New sites sample low slopes in about 0.3–2.6 m of water, with room for the individual body. A resting fish lies on its side, both eyes up. A small fish within 2.9 body lengths can draw a strike. The four spine points bend in the plane of the bed. The tail pushes against water. The swimming model combines fin forces for braking and steering. Gape limits prey length to 36% of the hunter’s length. The snout has to reach the prey even though the mouth line is omitted. A missed strike can continue briefly from memory.
- **Great blue heron.** A bank and nearby tidal flat form a feeding territory on either shore. Wading depth scales with body length. A 1.16 m bird can hunt in 31 cm of water where a 61 cm snowy egret cannot. The heron needs foot support, a clear sight line and a submerged fish. Its neck unfolds toward the fish as it approaches. It can fly out of deep water and roosts after dark.

[Shape and pose checks](../../tests/studio-shallows-form.test.js) cover the changes from the supplied photos and sketch. The Gulf flounder is deliberately stylized. The outline, eyes and fin fringes mirror across the resting spine. The mottling and ring positions retain their asymmetry. A single upright pectoral follows the tangent at midbody, with a short attachment and eleven rays branching toward a rounded rim. Swimming still uses the combined fin forces, without computing flow across individual rays. The southern flounder keeps its offset fins. The heron has a straighter resting stance and a level bill. The cap and cinnamon at the wing bend are pigment on feathers. The tests follow the bill through a strike and compare the folded and extended wings through takeoff. The thin vanes share the wing pose without adding separate collision bodies.

[Contact and history checks](../../tests/studio-shallow-hunters.test.js) use 60 Hz encounters and 120 Hz fish strokes on the CPU. In still water both predators took one fish and left the adjacent patch unchanged. A sand obstruction, a larger target and a target leaving before contact each prevented a catch. During the first 37 steps of a released fish’s turn, body and water impulses balanced on all three axes to within 1e-10 kg m/s. The bed can carry vertical load on landing. The fish returned to its resting height and moved downstream when flow resumed. The same bent pose drove near and distant views and the contact envelope.

The four regional histories each ran for 15 years before the observation year. In each region, continuing from calendar day 211 to 241 reproduced the next dated sample used for generation. The largest absolute difference across the five stocks was 3.1e-14 or less. Transfer and stock errors stayed below 1.7e-12. These values are means ± population standard deviations in normalized stock units. The changed run reduced air temperature by 16 °C over the same interval.

| Stock | Archived day 241 | Continued 30 days | Colder air |
| --- | ---: | ---: | ---: |
| Local herons | 0.09731 ± 0.00075 | 0.09731 ± 0.00075 | 0.09677 ± 0.00075 |
| Herons away | 0.01700 ± 0.00017 | 0.01700 ± 0.00017 | 0.01689 ± 0.00018 |
| Inshore Gulf flounder | 0.17667 ± 0.00676 | 0.17667 ± 0.00676 | 0.17655 ± 0.00658 |
| Shelf Gulf flounder | 0.39533 ± 0.00196 | 0.39533 ± 0.00196 | 0.39545 ± 0.00185 |
| Baitfish | 0.69126 ± 0.04209 | 0.69126 ± 0.04209 | 0.70972 ± 0.04647 |

Local and away heron stocks correlated at 0.906 in both ordinary runs and 0.883 in the colder run. Four regional paths test continuity only. A separate 9 °C water test ended the visit, and warm water outside the season could not restart it. Older saves draw just the missing populations from their nearest regional observation. Historic catches are included in the opening balance. Active rosters from before habitat travel retain their existing individuals.

Only adult encounters and regional exchange are represented. The regional history supplies stocks. The local survey approximates the common waiting pose for a flounder over quiet sand. It does not reconstruct an ongoing chase, deform sediment for burial, simulate flounder larvae or place heron nests. Both diets currently cover baitfish only.

## Pond banks and tidal mud

[Bank tests](../../tests/studio-dune-and-marsh-banks.test.js) · [Field references](SOURCES.md#pond-banks-and-tidal-mud) · [Field guide](../../tests/results/shell-island-field-guide/index.html)

The working list called for “beach cordgrass”. Smooth and saltmeadow cordgrass already grow in the tidal marsh. Sand cordgrass (*Spartina bakeri*) fills damp, sandy ground behind the dunes. In the seed 2187 transect, 50 tufts appeared 70–110 m inland. About a quarter came from nearby rhizomes. The root zone dries out on the crest and stays too deeply flooded in open water.

For each salt exposure, compare 6,000 sparse sites drawn from the balance of establishment and loss with 80 years of independent alternating vacant and occupied periods. Ages are in years, with one standard deviation. The counts cover parent tufts.

| Relative salinity | Generated | After 80 years | Generated ages | Older run ages |
| ---: | ---: | ---: | ---: | ---: |
| 0.080 | 4,110 | 4,049 | 2.91 ± 2.91 | 2.95 ± 2.94 |
| 0.362 | 1,606 | 1,559 | 1.07 ± 1.08 | 1.09 ± 1.09 |

Larger tufts tend to be older. A daughter shoot is younger by the time its rhizome took to reach the site. Local generation resolves one generation of spread under the sampled conditions. It does not track successive generations of individual propagules. Drying, deep burial, salt or mobile sand can prevent establishment.

Fine leaves and brown spikes share the shoot’s bending frame. The spring crop starts before sea oats, then enters the same grain, seed and mouse cache budgets. Grazing and litter use the existing grass pathways. In the regional calculation, damp margins take up to a tenth of perennial grass area, weighted by moisture, salt and burial. This is an area estimate. Individual crowns do not add another crop. The spring test produced grain and cached seed under recharge. With dry sand or outside the season, the early crop vanished. Fruit, seed and cache balances closed.

After rebuilding the four 15-year histories, [checkpoint replay](../../tools/asset-studio/dune-years.mjs) reproduced all 96 successive 15-day intervals. The maximum absolute difference in archived values was 4.55 × 10⁻¹⁰ or less.

On the bay side, a flooded ribbed mussel offers a settlement margin. Shell length, oxygen, salinity, tide, available larvae, slope and space between residents constrain arrivals. A marsh mud crab (*Panopeus obesus*) can walk away. Cover requires actual room under a valve. Removing the shelter invalidates that refuge. The smaller claw needs submerged contact with the bed to take prey. Incoming tissue draws from local plankton, meals draw from small bottom animals and waste returns to sediment. Tests balance the live exchange through death.

| Same tide across 15 stretches | Five years of history | Twelve years of history |
| --- | ---: | ---: |
| Crabs | 77 | 77 |
| Age in hours | 584 ± 360 | 574 ± 345 |
| Standard deviation of count per stretch | 2.06 | 1.93 |
| Correlation of count with attached shell length per stretch | 0.46 | 0.29 |
| Sheltered | 23% | 27% |

The survey uses four-hour shell growth intervals and half-hour arrivals over the last 60 days. The 60-day limit describes a visit to the survey area. The model leaves total lifespan open. Historical feeding assumes quiet contact and ambient food. Only survivors solve individual steps during the last eight seconds. The largest horizontal shift on the first live frame was below 0.000008 body lengths. These comparisons check the model’s continuity. They do not estimate field densities or reconstruct foraging paths, burrow excavation, attacks on bivalves or a full reproductive cycle.

The live tests check attention, planted steps, retreat, loss of support, a carry to another sector, release, restore during descent and travel back to the same animal. Moving the displayed sediment by ±4 cm shifts the entire visible crab, the view target and the pointer hit together. Its physical pose and rock contacts stay fixed.

## Dry scrub and grass flats

[New checks](../../tests/studio-sand-holly-and-bay-hermit.test.js) · [Field observations](SOURCES.md#sand-holly-and-bay-hermits) · [Sand holly](../../tests/results/shell-island-field-guide/sand-holly.webp) · [Bay hermit crab](../../tests/results/shell-island-field-guide/bay-hermit-crab.webp)

Sand heath is already present as Florida rosemary. The checklist counts it once. Sand holly (*Ilex ambigua*) shares yaupon's establishment and fruit model. The drier shrub needs deeper groundwater and more shelter from spray. Each 6.2 m cell has one potential root. With constant local establishment and death rates, the occupied fraction is establishment divided by the sum of both rates. Ages among survivors are exponential. The comparison uses 10,000 cells per treatment and independently alternates vacant and occupied spans over 200 years.

| Relative spray | Occupied cells at entry | Long run | Generated age in years | Long run age in years |
| ---: | ---: | ---: | ---: | ---: |
| 0.11 | 39.14% | 39.77% | 12.71 ± 12.85 | 12.96 ± 12.75 |
| 0.32 | 12.04% | 12.12% | 5.65 ± 5.43 | 5.46 ± 5.21 |

A mature female needs a mature male of that species within 15 m. Pollen delivery declines with distance. The same neighbor search works across tile edges. The deciduous form flowers in spring and drops berries before yaupon. Mockingbirds can eat each exposed drop once. The regional alternative to hunting insects weights those fruit seasons by estimated area, three parts yaupon to one part sand holly. Pollination is a neighborhood estimate and seeds leave the local litter sample. The survey conditions on the present terrain without reconstructing each prior storm.

McLaughlin’s hermit (*Pagurus maclaughlinae*) is the small bay hermit. A 48 m bay stretch samples up to 16 places in grass at mean tide. Local snail abundance estimates the long-term supply of small empty shells. Each sampled shell starts vacant or with one occupant. The estimate treats shell supply as an open boundary and uses grass cerith abundance as a proxy for multiple shell producers. It never debits a living snail. Once surveyed, a settler needs a free shell of suitable aperture. In matched 540-hour runs a pair settled one juvenile in a shell fitting a 5.3 mm crab and left the 1 mm shell vacant. The active crab can stall at a molt, seek a larger shell and leave the old one behind. Growth uses water temperature and oxygen.

An extended crab with planted feet grazes blade algae where the smaller claw reaches a submerged patch. Contact uses local meadow cover. Individual blades are below that resolution. Removing the canopy cuts off grazing. The regional solver allots 6% of the existing hermit search effort to blades. A local bite pays down the corresponding regional meal. Both crab and marine budgets closed to within 10⁻⁹ after feeding, restore and a further hour.

A periodic settlement rate has broad peaks in June and December. The prior samples past arrivals up to each animal's lifespan assuming steady breeding opportunity and survival until that age. In a check with a fixed 490-day lifespan, 10,000 draws per date were compared with daily arrivals across five years. Ages show mean and standard deviation.

| Day | Under 40 days at entry | Daily reference | Age in days at entry | Daily reference age |
| ---: | ---: | ---: | ---: | ---: |
| 179 | 15.23% | 14.30% | 227.8 ± 140.4 | 229.6 ± 139.5 |
| 257 | 3.25% | 3.29% | 260.4 ± 146.2 | 257.2 ± 145.3 |
| 8 | 13.63% | 13.96% | 231.6 ± 142.5 | 230.4 ± 142.8 |

Under fixed conditions 1,442 of 2,500 crabs rested on arrival and 1,432 after four minutes. Save checks retain the eyes, support points and shell through reload. A separate travel check changes water level and confirms that the same houses return and an emptied survey stays empty. The live population can diverge from the age reference through predation, emigration, lost habitat or limited shell exchange.

The CPU food web was run for 15 years on four coasts. [Replay](../../tools/asset-studio/dune-years.mjs) of the resulting 100 checkpoints agreed over all 96 adjacent intervals to within 6.34 × 10⁻¹⁰. This checks the regional handoff. It does not establish stationarity for the whole coast.

## Chapman oak and arrow shrimp

[Checks](../../tests/studio-chapman-oak-and-arrow-shrimp.test.js) · [Field observations](SOURCES.md#chapman-oak-and-arrow-shrimp) · [Chapman oak](../../tests/results/shell-island-field-guide/chapman-oak.webp) · [Arrow shrimp](../../tests/results/shell-island-field-guide/arrow-shrimp.webp)

**Dry scrub.** Each 6 m patch of sand can support a rootstock. Drainage, salt exposure, sand movement and inhibition by rosemary affect establishment and loss. The initial census draws occupancy from the balance of those two rates and age from the survival curve. Six possible root tips have their own histories, starting when the spreading root reaches them at an assumed 38 cm per year. Shoots inherit the parent’s colour. The same plot divided into 12 m or 18 m tiles produced identical families.

A control started 10,000 empty patches and ran 500 years of arrivals and losses on each soil. Age is in years, with one standard deviation. No sprouts occurred on roots aged three years or less. Saline soil, flooding, active sand and strong inhibition each excluded the oak in separate checks.

| Salt spray | Roots at entry | Roots after 500 years | Age at entry | Control age | Sprouts per root over 12 years old at entry |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0.110 | 5,002 | 5,160 | 22.70 ± 22.87 | 23.02 ± 23.02 | 4.07 |
| 0.405 | 2,769 | 2,772 | 12.31 ± 12.46 | 12.28 ± 11.82 | 3.25 |

Only mature shoots bear spring flowers and paired acorns. The autumn crop uses the same ripening window in the stand and the regional food web. Light, canopy reserves and seed storage limit production. Ripe acorns join the existing mixed seed lot available to mice. The stand samples root histories under steady site conditions. Regional succession tracks combined scrub, with an assumed 16% contribution to seed production at reference cover. Individual roots do not advance through decades of succession or track the fate of individual cached acorns.

**Bay grass flats.** A 48 m stretch samples up to nine places among living shoots. The hand, plants and animals share the same 12.5 cm runner survey. Each shrimp seeks a reachable blade. Six walking feet can brace against it while the shorter front limbs graze its algae. Cover and alignment reduce exposure to predators. A cut or strong flow breaks contact and feeding stops until the animal finds purchase again. A test current of 0.008 m/s held the animal in place on its blade. Flow of 0.45 m/s across and 0.25 m/s along the other horizontal axis dislodged it. The shrimp returned after the current subsided.

The CPU solves the tail and swimming strokes in steps of at most 1/180 s. A released animal curls its abdomen and pushes back against the water. Tests balance momentum on all three axes, change the attention target, restore a mid-stroke checkpoint, vary drawing detail and revisit a new perch. The model assumes neutral buoyancy when submerged. The fixed bed absorbs foot loads. Blade positions include seasonal growth, wave shear and cutting, with local bending around obstacles below the contact model’s resolution.

A connected meadow with steady settlement starts with more long-lived animals. Females and males have mean lifetimes of 180 and 150 days. A 15,000-animal sample gave ages of 84.68 ± 50.65 days, 54.47% female and 14.77% juvenile. Five years of daily arrivals and survival gave 83.75 ± 50.30 days, 54.32% female and 15.06% juvenile. At normalized shrimp stocks of 0.09 and 0.32, predicted occupancy was 39.78% and 59.73%. Starting empty with a continuous supply of mates, five years of daily settlement and losses on 3,000 sites gave 40.07% and 60.57%.

This balance assumes one settlement opportunity per site every 12 days, limited by vacancies, attached algae, oxygen and grass cover. It approximates a connected bed. Finite groups can lose their last breeding pair. Local recruits require two adults of the same species and consume parental reserves. Neighbouring populations can supply migrants. Both shrimp species share the regional shrimp inventory. The model resolves successful settlers and omits the planktonic larval journey. Restoring an older active save preserves its exact roster. Previously missing meadow surveys wait for the next visit, and surveyed vacancies persist.

Both meadow surveys draw occupied sites from local resources once. In a live bay on seed 2187 all five arrow shrimp and five small hermits stayed active after the first decision. Depleting just the shrimp pool retired all five shrimp at the next exchange while the hermits remained.

The [regional CPU history](../../tools/asset-studio/dune-years.mjs) was regenerated for four coasts over 15 years each. Replay of all 96 intervals between 100 checkpoints agreed within 3.59 × 10⁻¹⁰. This checks the regional handoff. The controls above measure local distributions under fixed conditions.

## Woody goldenrod and rove beetles

The live beach has **Woody goldenrod** and **Rove beetle** views. Look for yellow clusters in an opening behind the dunes in autumn. Check damp seagrass on the beach after dark in summer. The rove beetle has short chestnut wing cases and a pointed, flexible abdomen. The larger earwig has forceps at the tip.

[Woody goldenrod](../../tests/results/shell-island-field-guide/woody-goldenrod.webp) shares the dry, stable seedbed of gopher apple. Its establishment falls with salt spray, high water, burial, organic cover and inhibition by rosemary. Occupation and age come from alternating seed arrival and loss at fixed site conditions. Across 10,000 well-separated sites per treatment the [numerical checks](../../tests/studio-woody-goldenrod-and-rove-beetles.test.js) compare the initial survey with 100 years of turnover from bare sand.

| Relative spray | Occupied at generation | After 100 years | Initial age, mean ± SD | Control age, mean ± SD |
| --- | ---: | ---: | ---: | ---: |
| 0.13 | 53.92% | 54.05% | 4.69 ± 4.65 years | 4.82 ± 4.85 years |
| 0.51 | 23.02% | 21.71% | 2.40 ± 2.42 years | 2.45 ± 2.57 years |

The plant retains leaves through winter. Its flower heads open around days 250–339 with a small spatial offset and ripen into winter seed. At the food-patch scale the autumn contribution needs both scrub cover and open ground. It draws on the patch's existing plant production and nectar balance. Local visitors need a living, attached flowering shoot. The bee survey keeps separate lists for exposed and pore-bearing anthers so dormant stems cannot displace the only available kind of pollen. Individual roots sample established conditions. Seed dispersal between individual shrubs and year-by-year replacement of each stem remain unresolved.

[Rove beetles](../../tests/results/shell-island-field-guide/rove-beetle.webp) and beach earwigs use the same exposed ends of stranded weed. In a summer midnight survey on seed 2187, Gulf sector 4 had a feeding beetle. Dry sand, immersion, noon, removal of the wrack or an empty local fly nursery each eliminated arrivals. A bite by the beetle advanced the shared nursery loss by about 4.80 × 10⁻⁷ regional biomass units. An earwig in the same six-minute interval could not debit it again, even across a save. Both share the background hunting budget. Adults visit from outside the survey and carry their intake away. The model groups fly eggs and larvae and does not track beetle reproduction. The activity curve, moisture response and visit durations are simulation assumptions. See the [field references](SOURCES.md#woody-goldenrod-and-rove-beetles).

The six feet use alternating support. Seven abdominal links follow the thorax and react to the ground. Under steady night conditions, 23 of 144 sampled visits were active, including 20 feeding. A continuous run and a fresh survey agreed on identities, feeding, foot contact, distance distribution and its covariance with visit phase through the first step. The hand check holds a beetle by the abdomen, carries it to another sector and follows release, landing, a saved pose and a repeat visit. Worker and local CPU stepping agree on prey, attention, feet and abdominal motion.

Four [regional histories](../../tools/asset-studio/build-coastal-history.mjs) start 15 years before the sampled year. Replaying the 96 intervals between their 100 checkpoints gave a maximum absolute difference of 3.45 × 10⁻¹⁰ or less. This checks seasonal continuity within the finite histories. It does not establish that slow succession has reached equilibrium.

## Purple marsh crabs and bluefish

[Field observations](SOURCES.md#purple-marsh-crabs-and-bluefish) inform the animals’ appearance, food and habitat. The distances, timing and stock shares below are simulation parameters. [Bank and pursuit tests](../../tests/studio-bank-and-pursuit.test.js) exercise both animals in the CPU simulation and its decision worker. [Handling checks](../../tests/studio-animal-grab.test.js) cover picking up, carrying and releasing the live animals.

[Purple marsh crabs](../../tests/results/shell-island-field-guide/purple-marsh-crab.webp) share the finite supply of tidal bank burrows with fiddlers. A new grazer needs a rooted smooth cordgrass stem within 44 cm of its opening. Its claws develop together and the legs need support to turn and advance. The crab approaches one side of the stem. A closing pincer must overlap the exposed stem at the height of its tip. Removing support, breaking the base or flooding the bank interrupts feeding. A flooded burrow mouth sends the crab back to shelter. A blue crab can reach it on the way in.

The two feeding modes draw from one regional crab stock. The estimate allocates 8.5% of the feeding effort to grass and the rest to mud algae and wrack. Each bite draws from the local swale vegetation index above a reserve of 0.15. The next background meal deducts the prepaid amount. Individual blades retain their geometry. The bank uses the rooted stem axis and the state of its base joint, so a detached stem cannot feed a crab. Field counts of animals per burrow and the share of tissue lost to grazing remain uncalibrated.

On day 78 of seed 2187, 15 of 50 bank crabs in bay stretches 0–5 were grazers. They fed an average of 25.4 cm from their openings with a standard deviation of 8.3 cm. Both measures held over another 24 seconds at the same low water. The test raises water 20 cm above the burrow, checks that grazing stops, then drains the bank and checks that the animal can feed again. The shared stance solver continues settling feet under load even at rest, so a cached pose and a worker handoff agree on claw position.

[Bluefish](../../tests/results/shell-island-field-guide/bluefish.webp) visit the shallow Gulf in schools of similar size. The regional passage exchanges biomass with the shelf. Four to seven individual swimmers can represent a school where there is room above the bar. Each uses a driven three-link tail and fins to steer against current. Higher turbidity shortens the search. A fish leads moving prey and follows its last sighting for up to 0.32 seconds. Bluefish and [Gulf flounder](../../tests/results/shell-island-field-guide/gulf-flounder.webp) share the same visibility, gape and jaw-contact checks. The flounder’s reach above the bottom limits which baitfish it can ambush. The bluefish can follow them up the water column.

The school survey starts nine seconds earlier along the bar, then advances the local swimming model without billing prior meals. In still water with no prey, all six swimmers returned within half a body length of their original positions after a full circuit. The depth range was 0.211 m at both samples. Mean speed changed from 0.211 to 0.232 m/s and end-to-end spacing from 3.314 to 3.318 m. The simulation pools the offshore population. It reconstructs open-water movement between visits without replaying individual offshore hunts.

The four [regional histories](../../tools/asset-studio/build-coastal-history.mjs) include both new feeding paths and begin 15 years before the sampled year. All 96 checkpoint intervals replayed within 4.27 × 10⁻¹⁰. These finite histories check the handoff to live stepping. They cannot establish equilibrium for every possible coast. A legacy save takes only missing visitor stocks from its dated history and retains past baitfish losses, burrow occupancy and existing species assignments.

## Frostweed and ruddy turnstones

[Frostweed](../../tests/results/shell-island-field-guide/frostweed.webp) occupies sheltered openings where scrub meets moist, drained sand. It shares the root survey and crowding model with woody goldenrod. Moisture, the water table, salt, burial and exposure affect establishment. Once the site is occupied, the same annual loss rate determines the age distribution and age determines size. Leaves, flower heads and seeds follow separate calendars. The insect survey and the renderer use the same flowering stems.

The [clearing comparison](../../tests/studio-frostweed-and-turnstones.test.js) sampled 10,000 widely spaced sites at each of two moisture levels. The control started empty and alternated arrival and loss for 100 years under fixed conditions.

| Soil moisture index | Occupied at generation | Occupied after 100 years | Generated age, mean ± SD in years | Control age in years |
| ---: | ---: | ---: | ---: | ---: |
| 0.24 | 62.18% | 61.36% | 2.53 ± 2.51 | 2.50 ± 2.50 |
| 0.08 | 18.08% | 18.62% | 0.94 ± 0.94 | 0.92 ± 0.92 |

The model allocates up to 13% of the reference scrub flowering area to frostweed in late summer and fall. Local moisture, salt and remaining open area limit the contribution. A wasp visit draws from the existing local sugar stock. Population turnover is resolved statistically at the root survey and in aggregate in the scrub. Individual seed pedigrees and frost ribbons are outside this model.

[Ruddy turnstones](../../tests/results/shell-island-field-guide/ruddy-turnstone.webp) visit Gulf wash and wrack lines. Each surveys the coast independently of visible prey. A feeding bird must have a planted foot, see an exposed crustacean and bring its articulated bill into contact. Flooding restricts its reach. Hopper and isopod meals reduce the same finite prey supply that plovers use. A local catch pays down the next background meal even across a save.

In the same [checks](../../tests/studio-frostweed-and-turnstones.test.js), the bill reached a moving hopper on flat sand and a wild visitor caught a wrack isopod on seed 2187 in Gulf sector 10. A second bird lost foot support when lifted, flew on release and retained its bill pose and trailing tail through restore. Leaving and returning preserved one identity. The [field sources](SOURCES.md#frostweed-and-ruddy-turnstones) inform appearance and habitat. The model resolves exposed prey only. It does not simulate turning over cover. Distant breeding grounds contribute through seasonal population exchange.

The four [regional histories](../../tools/asset-studio/build-coastal-history.mjs) sample the whole food web after 15 simulated years. Across the 24 samples from days 1–89 the local turnstone index averaged 0.0479 ± 0.0025 SD. Across 12 samples from days 146–187 it averaged 0.0318 ± 0.0008, with 0.0830 ± 0.0062 away. These indices include a local reserve of 0.02. The corresponding correlations between the local bird and hopper indices were 0.37 and −0.06. These are descriptive samples from four trajectories, with seasonal forcing shared across populations.

All 96 intervals [replayed](../../tools/asset-studio/dune-years.mjs) from their preceding checkpoints on the CPU with a maximum absolute difference of 5.35 × 10⁻¹⁰. This checks continuity across the sampled dates. Equilibrium on every coast remains unproven. Older islands take the missing visitor from the nearest seasonal sample and retain their saved prey stock.

## Marsh tree crabs and red bay

[Field observations](SOURCES.md#marsh-tree-crabs-and-red-bay) informed the habitat and seasonal choices. The [numerical checks](../../tests/studio-tree-crabs-and-red-bay.test.js) exercise both residents in the live Shell Island coast. The densities, strength and foraging rates are model assumptions.

[Marsh tree crabs](../../tests/results/shell-island-field-guide/marsh-tree-crab.webp) use the existing survey of bay bank crabs. At a site without a mud burrow, an intact smooth cordgrass stem within 44 cm provides a climbing refuge. Stem grazers share the existing 8.5% grass allowance. A bite needs claw contact. A resting crab still occupies its site when daily activity falls, so a lost foothold matters even at rest.

Opposing planted feet carry the load. At 18 mm carapace width a pair provides up to 6.9 m/s² of acceleration, reduced by fatigue. Feet can brake a descent at their walking pace of four carapace widths per second. Uphill travel is limited to 55% of that pace. A shorter stem can leave the crab within reach of a blue crab. Removing the base or moving the crab out of reach interrupts the climb. The rooted stem and water take the reaction. The model resolves the inclined lower stem as rigid and omits bending under the crab's weight.

A new survey advances the gait and grip at 24 Hz for up to one minute at the local water level. Return visits resume the saved pose with at most the elapsed time. The regional history already accounts for earlier meals. At water depths of 6, 18 and 31 cm the adult in seed 2187 settled 3.66 cm above water. Continued stepping at 60 Hz matched all three elevations within 1 mm. This approximates a slowly changing tide. It cannot reconstruct an intervening surge. The CPU worker and local simulation also agreed through a stem break. In the [willet check](../../tests/studio-swale-flats.test.js), a returning hunter could take an exposed grazer on the ebb and moved to dry ground on the flood.

[Red bay](../../tests/results/shell-island-field-guide/red-bay.webp) roots occupy sheltered soil on an 8 m grid with jitter. Arrival and loss at fixed site conditions give occupancy λ/(λ+μ) and an exponential age distribution with rate μ. Independent 400-year alternating vacancy and growth histories on 10,000 sites gave the following comparison.

| Salt spray index | Generated occupancy | Control occupancy | Generated age, mean ± SD in years | Control age in years |
| ---: | ---: | ---: | ---: | ---: |
| 0.07 | 72.75% | 72.92% | 38.45 ± 38.36 | 38.88 ± 39.03 |
| 0.31 | 17.16% | 18.00% | 6.28 ± 6.17 | 6.19 ± 6.23 |

Taller crowns reduce fruit production on nearby red bay and holly, including across tile edges. The model uses stand shade and flowering crown area as estimates of light and pollen. It omits individual pollen flights and decades of canopy change. At the regional scale red bay occupies 15% of the existing fruiting area. Locally a surviving branch can drop ripe fruit into the autumn litter. Two mockingbirds competing for one fruit consumed its mass once. Seeds enter from the surrounding woodland and uneaten drops leave the foraging surface with litter.

After the fruit season changed, all four [regional histories](../../tools/asset-studio/build-coastal-history.mjs) were regenerated after 15 years of food web turnover. [Replaying](../../tools/asset-studio/dune-years.mjs) the 96 intervals on the CPU gave a maximum absolute difference of 4.73 × 10⁻¹⁰. Both field guide portraits were captured and inspected in the local preview.

## Pink shrimp and lesser scaup

[Pink shrimp](../../tests/results/shell-island-field-guide/pink-shrimp.webp) use sheltered seagrass at 41–91 mm and Gulf sand at 109–171 mm. The two size ranges sample visits from an open population. Individual molts, the journey offshore and excavation of daytime burrows remain outside this model. Daylight shrimp brace on the bed. After dark the legs release, the paddles row toward fresh sediment and the front pairs rake within reach. The feet approximate the bed by its tangent over a third of a body length. Flow can break contact. In a grip or after a threat, the abdominal hinges and tail fan drive an escape. The local shrimp stock funds predator catches. The predator's gape and the cover over a braced shrimp limit access.

[Lesser scaup](../../tests/results/shell-island-field-guide/lesser-scaup.webp) arrive in winter groups of two to four on the bay side. Birds steer around neighbours and dive independently. The same web strokes that move a floating duck forward can push water up on the power stroke. At depth, positive buoyancy opposes the dive. A bird with little air stops driving down and rises. Air endurance of 6–10 seconds, displaced volume equivalent to a bulk density of 800 kg/m³ and a return speed estimate of 0.22 m/s are model settings. The open flyway leaves breeding outside Shell Island.

The two groups compete for [sand amphipods](../../src/asset-studio/bottom-forage.js) in 48 m stretches. This is one representative invertebrate diet. A live meal requires submerged contact and advances the matching local feeding budget by at most 0.1 ecological hour. Other hunters still pay their own costs. Up to 30% of each meal returns to sediment and the rest leaves with visitors. Background feeding continues between visits, with half the represented coast sheltered. Food density, season and light govern the regional rates. Individual water depth and grip affect observed meals. These rates approximate the wider population and have no field calibration.

The [CPU checks](../../tests/studio-shallows-visitors.test.js) found the following.

- The bill reached 0.752 m below the surface over a 0.76 m bed. The same bird made no catch over a 6 m bed. Summer, drainage and local prey exhaustion prevented winter arrivals.
- Removing meadow cover blocked juvenile visits. A current of 0.91 m/s broke purchase. A spotted seatrout took one shrimp and the prey stock fell once.
- At fixed tide, 23 individuals in six states matched an uninterrupted run through the first live step. That comparison used a 12 second visit and the same weather. When a sector opens, each active visit replays at 24 Hz under the current tide without past hand, wake or meal effects. Earlier changes in current or predator traffic can produce a different pose.
- A live transfer to another stretch preserved each identity. A half second away matched twelve live steps. Changing viewing distance left both poses unchanged. The [hand test](../../tests/studio-animal-grab.test.js) also checked escape after release.

Scaup start afloat at the draft that balances their weight, with both feet clear of the bed. The shallow dive also reached prey at 30 and 60 steps per second.

The [regional histories](../../tools/asset-studio/build-coastal-history.mjs) now include both feeding pathways. Each of four coastlines ran for 15 years before the sampling year. [Replaying all 96 intervals](../../tools/asset-studio/dune-years.mjs) on the CPU reproduced the saved states with a maximum absolute difference of 4.66 × 10⁻¹⁰ or less. Both guide portraits were recaptured in the live renderer.

## Sparkleberry and yellow-rumped warblers

[Sparkleberry](../../tests/results/shell-island-field-guide/sparkleberry.webp) uses the [woodland root survey](../../src/asset-studio/woodland-edge.js). One potential site occupies each 6.4 m square. Occupancy and age follow the limiting distribution of seed arrival and tree loss at fixed soil conditions. Waterlogging, salt, mobile sand and exposure reduce establishment. A five-year-old tree can flower in spring. Fruit set depends on other mature crowns within 15 m, including across tile boundaries. Overhead red bay limits light. A severed stem can no longer supply new windfalls.

[Yellow-rumped warblers](../../tests/results/shell-island-field-guide/yellow-rumped-warbler.webp) visit from an open flyway. The winter form uses the eastern white throat and a 125–151 mm body length. The local survey and [regional insect budget](../../src/asset-studio/scrub-foraging.js) share the same seasonal window. A bird searches from its landing place. Warblers and mockingbirds can see the same windfall, and the first bill to reach it takes the berry. An insect catch debits its local life stage and counts toward background predation. Elapsed visits replay at 24 Hz in order of exposure to fallen fruit. Earlier insect losses belong to regional history.

The [CPU checks](../../tests/studio-sparkleberry-warblers.test.js) compare the following cases.

- On 10,000 sheltered sites, 6,048 initial trees averaged 22.59 years with a standard deviation of 22.20. A 400-year control starting empty had 5,964 trees averaging 22.57 years with a standard deviation of 22.41. Under stronger spray the counts fell to 1,337 and 1,433. Mature trees made up 41% of both exposed samples. Submerged sites stayed empty.
- A single 144 m square and sixty-four 18 m tiles gave identical roots, shade and pollen. An isolated mature plant flowered without producing berries. Darkness, cover and oversized prey prevented a strike.
- After 26 seconds on a level patch, the direct and continuous winter surveys had the same 40 birds in 56 plots. Mean displacement was 0.182 m with a standard deviation of 0.099 m. Speed averaged 0.048 m/s with a standard deviation of 0.078 m/s. Summer and absent cover each prevented arrivals.
- An intact perch supported the bird while a cut released both feet. Changing view distance preserved the pose. Local and worker decisions agreed. A transfer between sectors and a save during escape preserved one bird and its state.

The site pitch, flowering age, pollen range, 15% share of regional fruiting area and 46% extra winter effort on small insects are model assumptions. Leaf sprays represent groups of leaves. Windfalls sample a small area of litter. Fruit eaten there leaves with the visitor. Breeding and travel outside Shell Island, and individual seeds growing into the next generation, are outside this survey. The [source notes](SOURCES.md#sparkleberry-and-yellow-rumped-warblers) distinguish field observations from the proposed local feeding link.

The [regional histories](../../tools/asset-studio/build-coastal-history.mjs) now include the fruit partition and winter hunting effort. Each of four coastlines ran for 15 years before the sampling year. The [CPU replay](../../tools/asset-studio/dune-years.mjs) reproduced 96 consecutive checkpoint intervals with a maximum absolute difference of 3.16 × 10⁻¹⁰ or less. This checks the handoff between dates. It does not establish an invariant distribution for the entire island.

## Shore flies and semipalmated plovers

[Shore flies](../../tests/results/shell-island-field-guide/shore-fly.webp) share the same 12 potential survey positions per Gulf sector, nursery and adult emergence budget as [kelp flies](../../tests/results/shell-island-field-guide/kelp-fly.webp). The share of smaller Scatella increases with exposed, damp, partially decayed wrack. A sector retains its sampled mixture on return, including vacancies and the original all-kelp survey in old saves. Seed 2187 yielded nine shore fly sites and 63 kelp fly sites in Gulf sectors 0 through 5 at 10 am on day 21. Six shore fly sites fell in sector 4. These are survey positions. Local stock and rank determine how many adults are present.

The [fly](../../src/asset-studio/shore-fly.js) searches two points on one shrinking blade. Its head follows the target. Only contact by the mouth with feet planted on an exposed patch can spend local wrack. The search interval depends on body length. The motor resolves mean wing thrust, drag in prescribed air, six foot contacts and a trailing abdomen at up to 1/60 s per step. A grounded fragment has no clearance underneath it. Loss of support or an approaching wave can interrupt the meal. Moisture and age approximate edible film. There is no separate algal biomass or family-specific larval history. The interval and the site weights are model choices.

[Semipalmated plovers](../../tests/results/shell-island-field-guide/semipalmated-plover.webp) use the [seasonal wader budget](../../src/asset-studio/coastal-waders.js) and the wet lower margin of either shore. The 16–19 cm bird can hunt exposed beach hoppers. Short legs limit foraging depth, and capture requires the moving bill to reach the prey. Northern breeding and other prey are outside this model. Adults away from the island remain in the flyway budget.

[CPU checks](../../tests/studio-shore-flies-and-plovers.test.js) cover the following cases.

- With regional history enabled, seed 2187 on day 256 at 10 am and a level sea yielded two visible shore flies and two visible semipalmated plovers across Gulf sectors −5 through 5 on the first simulation step. Both occurred in sector 4.
- At 60 phases on a level, damp blade with constant food and no wind, a 1.2 s reconstruction and a 10 s continuous run agreed on all 12 flying and 48 grounded states. Mean height was 3.54 mm in both, with standard deviations of 5.48 and 5.46 mm. Mean absolute speed difference was 0.10 mm/s. This tests the approach under steady forcing. A wave or a recent disturbance can change an individual landing.
- Drying and flooding stopped grazing. An empty patch could supply no new adults. One emergence credit filled one vacancy even with the same slot number in both families. Older occupied sites kept their ages and energy.
- A moving hopper drew the bird’s attention before capture. Burial, deep water and an inaccessible dry margin prevented strikes. The local stock changed only at contact and the neighbouring shore kept its food.
- Both animals retained their solved poses across detail changes. The hand carried them, released them into powered flight and left them mobile after a save and a sector return.
- Four weather histories ran for 15 years before recording the sample year. At day offset 30 the plovers’ local stock above the reserve ranged from 0.02176 to 0.02366. At offset 180 it was zero, with 0.05156 to 0.05844 away. All 96 consecutive 15-day intervals replayed within 4.01 × 10⁻¹⁰ of the continuous regional state. These are normalized stocks from four histories. They give a finite seasonal prior.

## Scaled sardines and redheads

[Scaled sardines](../../tests/results/shell-island-field-guide/scaled-sardine.webp) and [redheads](../../tests/results/shell-island-field-guide/redhead.webp) are [open visitors](../../src/asset-studio/meadow-visitors.js). Recruitment and breeding occur outside the survey. A group shares its arrival time and habitat. Each member has a separate body, attention, effort and position. Travel moves the animal and leaves the next survey opportunity at its source. An active save retains both.

- Small sardines gain more shelter in tall seagrass. Large sardines favor open water near reefs. The reef survey shares the limestone placement field and describes habitat at metre scale. It cannot resolve shelter behind an individual rock. A forward search through the water samples encounters at a maximum mean density of one per 45 mL. A sighting triggers a 0.13–0.24 s pursuit. Only forward flow through open, immersed jaws supplies plankton. The model resolves individual strikes and represents the prey as a concentration.
- Winter redheads dive on their own breath reserve. A submerged bill within reach of the bed can take shoal grass in proportion to its share of the meadow. A bird's initial salt burden reflects the flock's prior exposure and local salinity. Probing in salt water can prompt a flight to a fresh swale. Drinking requires bill contact with water. The salt burden is a dimensionless proxy and the pool is a reservoir. The model omits the displacement of a billful of water.
- The [food budget](../../src/asset-studio/bottom-forage.js) shares a stock between roots and shoots. Feeding debits the 48 m patch and offsets the matching regional withdrawal. Up to 30% goes to sediment, subject to capacity. The rest leaves with the visitors. These are estimated rates in normalized nutrient units.

[CPU checks](../../tests/studio-meadow-visitors.test.js) exercise both animals and the shared food supply.

- At seed 2187 and 1 am with regional history and a level sea, the first active step across sectors −1 through 2 on both shores had 29 sardines and 15 redheads on day 21. Three ducks were flying inland and three were returning. Day 180 had 40 sardines and no redheads. Both handoffs preserved every occupied identity.
- Five sardines after 8 s and five ducks after 36 s matched continuous 24 Hz visits in position and velocity within 0.0001, including the next live step. Reconstruction uses the local water level and food supply over a finite visit. It does not debit earlier meals twice. Changing weather during the visit can give a different trajectory.
- At seed 2187 on day 21 a diver starting at 0.77 salt burden traveled 181.8 m from the grass and resumed feeding there after 50.08 s. Salting or drying the swales prevented drinking. Summer or depleted grass removed the winter raft. Water moving with the fish, closed jaws and loss of immersion each stopped plankton capture.
- The same poses survived detail changes, carrying, release, a save and travel. Local meal credits survived a save. The combined nutrient balance matched the regional control.
- Four weather sequences ran for 15 years before the sample year. At day offset 30 plankton ranged from 0.35456 to 0.41941 and seagrass from 0.28013 to 0.59466. At offset 180 the ranges were 0.37843–0.43338 and 0.34863–0.66971. All 96 consecutive 15-day intervals replayed within 3.37 × 10⁻¹⁰ of the continuous state. These four histories provide a finite seasonal prior.

## Tidal bank invertebrates

[Coffee bean snails](../../tests/results/shell-island-field-guide/coffee-bean-snail.webp) and [saltmarsh isopods](../../tests/results/shell-island-field-guide/saltmarsh-isopod.webp) share damp, organic sediment on the brackish side of Shell Island. The [habitat and diet sources](SOURCES.md#tidal-bank-invertebrates) describe *Melampus bidentatus* and *Cyathura polita*. Sizes, activity rates, loads and survey densities here are simulation estimates.

- Each [48 m survey](../../src/asset-studio/bank-visitors.js) samples 20 positions across the 220–264 m bank and follows up to five visitors of each kind. Moisture, salinity, slope, organic matter, burial, marsh growth and the local litter supply limit arrivals. The snail also needs intact rooted cordgrass. The survey resolves staggered visits of 0.62–1.03 ecological hours. Reproduction and recruitment outside the survey remain open boundaries.
- A snail moves on a travelling pressure wave. Its [sole](../../src/asset-studio/ground-stride.js) can turn onto a nearby stem if aligned and within reach. Contact width and an estimated 205 Pa shear limit bound how much weight, drag and slip it can resist. The rooted axis takes the reaction as a fixed support. During flooding the animal tries to reach air. On the ebb it descends to feed, with greater range at night.
- An isopod steps out on seven pairs of legs. Exposure or strong current shortens the trip. Feet near the entrance bind local grains into a [low rim](../../src/asset-studio/sediment-pocket.js) that supports feet and shelters part of the body from drag. Current loosens the same grains. The rim stays on the bank if the builder leaves. Only the entrance is resolved, with no underground shaft.
- [Feeding](../../src/asset-studio/bank-litter.js) requires foot support and mouth contact with suitable sediment. Rasping and shredding draw on one finite litter stock. The two six-minute local allowances offset their respective regional demand. Thirty percent stays as fine waste and the rest leaves with the visitors. Units are normalized nutrients.
- Initial poses integrate the elapsed visit at up to 1/24 s per step, with 120 Hz sole and 180 Hz leg solvers or finer. Prior meals are already in the regional history. Earlier tides use one-second harmonic samples with the present surge. The entrance integrates up to six erosion time constants at 2 Hz, using expected reach during past visits and the current food, flow and sediment conditions. Live work requires actual foot contact. Changes in earlier conditions can leave different rims.

[CPU checks](../../tests/studio-bank-visitors.test.js) cover both animals and their food supply.

- On day 21 at 1 am, seed 2187, the same four bay sectors (−1 through 2) held 13 snails and 13 isopods. At a −0.12 m water level all 13 snails fed and four isopods sheltered. At +0.28 m ten snails gripped stems, two fed and two isopods sheltered. The first live step kept each occupied identity.
- Across 21 joint encounters after four full visits on a level flooded bed, fresh and continuous snail heights averaged 15.652 and 15.654 mm with standard deviations of 5.650 and 5.648 mm. Isopod excursions averaged 10.961 and 10.962 mm with spreads of 6.110 and 6.109 mm. Mean bound sediment fractions were 0.795 and 0.809 with spreads of 0.034 and 0.027. Excursion and bound fraction covaried negatively in both runs (−0.065 and −0.042 mm). This comparison tests a steady boundary and a finite history.
- Tenfold load or a distant stem prevented ascent. Cutting the support released a climbing snail. Faster current eroded an abandoned rim. Travel across a vacant visit preserved erosion and a bed change removed the old rim. Loss of marsh cover or edible litter stopped new visits. Saved feeding allowances reconciled with the regional control to within 10⁻⁹.
- Both bodies take momentum from a crossing stone. Picking, carrying, release, nearby and distant drawing, travel between shores and save recovery use the same identity and articulated pose. The original site can accept another visitor when the next visit is due.
- Four regional weather sequences ran for 15 years before the sample year. At day offset 30 the litter stock ranged from 2.585 to 3.179 and marsh growth from 0.606 to 0.615. At offset 180 those ranges were 2.321–3.153 and 0.532–0.933. All 96 consecutive 15-day intervals replayed within 3.53 × 10⁻¹⁰ of the continuous state.

### Saltmarsh isopod form

The [dorsal view](../../tests/results/shell-island-field-guide/saltmarsh-isopod.webp) and [profile](saltmarsh-isopod-profile.webp) show the same *Cyathura polita*. [Specimen photographs and the Gulf key](SOURCES.md#tidal-bank-invertebrates) informed the almost parallel flanks, unequal feelers and short fused abdomen. At 12–20 mm long, the body spans about 8.6 times the width of the broadest thoracic shield. The first shield is about 1.6 times as long as the last. These ratios are estimates from photographs. Colors and optical coefficients are visual approximations.

Each of the seven [thoracic segments](../../src/asset-studio/marsh-isopod.js) defines its shield and a pair of sockets for the CPU leg solver. Three pairs reach forward and four sweep back. The enlarged front claws fold onto the actual foot contacts. The eyes and feeding point turn with the head. Fine setae and tail blades follow their supports without separate thrust or grasping forces. The hand and impacts use the articulated ellipsoid envelopes, which approximate the corners of the shell.

The [shell surface](../../src/asset-studio/isopod-surface.js) arches across the body and rolls down at each end. The pigment follows the local surface without adding collision geometry. The GPU traces thickness through each shield and the thin cuticle of the limbs and fan. On Intel UHD 630 via ANGLE Metal, 48 rays through a pitched shield agreed with CPU picking within 0.000004 of its vertical radius. Direct transmission through 48 central chords at equal refractive indices differed from exponential attenuation by less than 0.000001.

[Shape checks](../../tests/studio-cyathura.test.js) cover scale, taper, transmission, shield corners and detail changes. [Movement checks](../../tests/studio-saltmarsh-isopod.test.js) cover bank pitch, head turns, joint support and all 14 feet. Both front feet lift and carry load during a turn. All feet settle on stopping. [Tidal bank checks](../../tests/studio-bank-visitors.test.js) cover feeding, shelter, handling, travel, restore and impact.

## Dune scrub flowers

Look in sunny, well drained openings behind the crest. [Adam’s needle](../../tests/results/shell-island-field-guide/adams-needle.webp) has a basal rosette with curling leaf threads. Younger offsets surround some established rosettes. The mature form carries hanging ivory flowers in early summer. [Coastalplain honeycombhead](../../tests/results/shell-island-field-guide/coastalplain-honeycombhead.webp) branches into narrow leaves and yellow flower heads. Its rays fall before the disk finishes flowering, leaving the [pitted head](honeycombhead-winter.webp) through early winter.

### Habitat and exchange

- The [stand survey](../../src/asset-studio/drift-seed.js) samples 20 possible founders per species in each 18 m square. Salt spray, root salinity, drainage, burial, rosemary, sand movement, slope and light under nearby red bays affect establishment. The same neighbouring trees contribute shade across tile boundaries. Honeycombhead needs more light and tolerates less burial than yucca.
- Under fixed conditions a gap is occupied for a fraction of time equal to arrival divided by arrival plus loss. Established ages follow the corresponding exponential survival curve. Yucca starts sending out rhizomes at 1.6 years in the model. Reaching a new site takes additional time and the offset must survive its own ground conditions. The survey uses the mature plant from 3.2 years. Honeycombhead age measures how long successive short-lived plants have occupied the patch. The rates are working assumptions.
- [Flowering](../../src/asset-studio/coastal-phenology.js) uses days 121–194 for yucca and 209–313 for honeycombhead, with local phase offsets. [Honeycombhead nectar](../../src/asset-studio/coastal-dunes.js) draws on the existing scrub production and nectar budget. Regional supply uses cover, space, seedbed moisture, salt and burial. Insects in the active area also need an open, attached flower above water. The plant survey provides seed rain as a boundary condition. The region tracks cover and stores in aggregate. It does not advance individual plant ages or track the parent of each new seed. Stems persist between seasons.
- [Yucca moths](https://www.floralgenome.org/taxa/taxa_action_view_org_id_657/) are absent. Yucca supplies no generalist nectar and sets no local fruit. The dried honeycombhead models the structure of the spent disk, without a count of fertile seeds. See [plant sources](SOURCES.md#dune-scrub-flowers) and the [UF/IFAS honeycombhead guide](https://ask.ifas.ufl.edu/publication/sg163).

### Checks

- [CPU tests](../../tests/studio-scrub-flowers.test.js) compared 12,000 independent potential sites per condition with bare sand followed for 250 years for yucca and 40 years for honeycombhead. In full sun, generated and advanced occupancy was 57.7% and 56.8% for yucca and 61.8% and 61.6% for honeycombhead. At 72% light the pairs were 26.6% and 26.7%, then 22.9% and 22.7%. In full sun the yucca age distributions had means of 14.01 and 13.72 years and standard deviations of 13.98 and 13.45. Honeycombhead patch ages averaged 1.40 and 1.41 years with standard deviations of 1.41 and 1.40.
- In five 5 × 5 tile surveys centered on the scrub viewpoint (2187, 733, 3191, 842, 4253), 77 yucca rosettes included 15 offsets. Honeycombhead occupied 82 sites. Omitting red bays produced 83 and 91 plants respectively. Flooding, deep shade and salt each prevented establishment on otherwise suitable ground.
- The same flower positions survive the worker round trip. A sweat bee consumed local nectar at a live flower and stopped after the root broke. A separate visit check matched the nectar loss to the mass taken and recovered the remaining supply after restore. The two new species leave previous survey results and saved variant indices intact.
- The [close view](../../src/asset-studio/wetland.js) aims at the scaled live plant and accommodates tall flower stalks. The guide uses a full-size specimen. The current regional model scales all wild scrub crowns by the square root of relative cover. In the four sampled coasts at day offset 255 the scrub fraction was 0.00188–0.00222 compared with the nominal 0.20. Wild plants can therefore be about one tenth the guide size. The survey counts above describe potential sites. The scarcity of scrub and how much of it reflects survival versus size remain unresolved.
- The [fine geometry check](../../tests/studio-scrub-flowers.test.js) uses the same three plant forms at three distances. Each dried floret wall now uses one Gaussian, reducing the close honeycombhead from 53,156 to 22,148 vertices at seed 2187. The physical plant stays unchanged across views.
- Four weather histories ran for 15 years before the sample year. Dune nectar stock at offsets 180, 255 and 300 ranged over 0.02499–0.03791, 0.01731–0.02249 and 0.00429–0.00522 respectively. It was below 3 × 10⁻³⁴ at offset 30. Replaying all 96 adjacent 15-day intervals from the [regional archive](../../src/asset-studio/island-shore/coastal-history.json) with `node tools/asset-studio/dune-years.mjs --checkpoints` gave a largest absolute state difference of 5.35 × 10⁻¹⁰ or less. These finite histories check continuity on restore. They do not establish long-term stationarity.

## Maritime woodland

[Southern live oak](../../tests/results/shell-island-field-guide/southern-live-oak.webp) and [southern magnolia](../../tests/results/shell-island-field-guide/southern-magnolia.webp) occupy sheltered, stable sand with an organic surface. This is a regional Gulf species list. The [Panhandle habitat account](SOURCES.md#maritime-woodland) places sand live oak in the canopy west of Gulf County. Across five 90 m square scrub surveys (seeds 2187, 733, 3191, 842 and 4253) the simulation produced 154 sand live oaks, 15 southern live oaks and 21 magnolias. These counts describe model behavior. They provide no evidence of a southern live oak population on Shell Island.

- [Recruitment](../../src/asset-studio/woodland-edge.js) samples one potential site per 14 m oak or 12 m magnolia cell. Fixed local arrival and loss hazards give occupancy b/(b+d) and an exponential survivor age with mean 1/d. Drainage, spray, salt, soil, dune cover and sand movement affect both. Partial cover can reduce early drying for magnolia. Darkness prevents establishment in both trees.
- [Checks](../../tests/studio-hammock-trees.test.js) against 10,000 independent sites per condition after 1,200 years of alternating arrival and loss gave 70.23% oak occupancy in full light versus 70.08% in the control. Magnolia gave 46.55% versus 46.34% in full light and 58.55% versus 58.33% in 62% light. The comparisons also cover mean age, spread, maturity, size with age, and intact versus tiled surveys.
- Overlapping crown heights and radii attenuate daylight for shrubs, other crowns and open-ground recruits. Optical depths add. Broken primary limbs release a share of the shade over the next fruit drops. Each shrub keeps a common clock, so a gap cannot replace a picked berry. Active and parked limbs agree. Oak catkins and acorns, and magnolia flowers and seed cones, use the local growing season. Neither species adds to the regional berry or nectar supply. [Yaupon holly](../../tests/results/shell-island-field-guide/yaupon-holly.webp) flowers are accessible to visiting insects again, using existing nectar stocks.
- [Loose litter](../../src/asset-studio/coastal-detritus.js) samples retained leaves by lit crown area, wind and available dry ground. Halving crown scale leaves about a quarter as many. Each fragment carries the source leaf material. Sharing the tile budget by projected area gave 121 loose oak leaves and 28 loose magnolia leaves in the five surveys. Ground litter is a bounded sample of prior fall. It does not respawn when a limb breaks.
- The [wind model](../../src/asset-studio/hammock-trees.js) resolves a trunk, main limbs and oak forks. Each flexible shoot moves groups of leaves together. Habitat, season and damage use the same plant identities at every view distance. The 672 live reference parts fill the 672-part budget. Older scenes retain their plant lists.

The site histories assume steady local soil and overstory, with red bay preceding oak and magnolia. Cell densities, loss rates, the oak's 16-year flowering threshold, coastal stature, light attenuation and litter retention are working estimates. Individual trees do not yet age or recolonize a fresh clearing during play. The crop response treats each main limb as an equal share of overhead cover. It does not trace sun angles, resolve individual twigs or simulate acorn and magnolia seed consumers.

### Southern magnolia form

Compare the [whole tree](../../tests/results/shell-island-field-guide/southern-magnolia.webp) with [the view from below](magnolia-underside.webp). Follow the same shoot from a [bud](magnolia-bud.webp) through [flowering](magnolia-flower.webp) to [autumn fruit](magnolia-fruit.webp). A [second branch](magnolia-seeds.webp) shows the red seeds. The supplied photographs and [botanical descriptions](SOURCES.md#southern-magnolia-form) informed the upright leader, dense outer sprays, contrasting leaf faces and terminal flowers.

- The [crown](../../src/asset-studio/hammock-trees.js) keeps its 8 m height and 3.15 m radius for habitat, shade and site scaling. Thirteen load-bearing limbs rise from the leader. The lower limbs reach farther out. The [six test seeds](../../tests/studio-southern-magnolia.test.js) reach 3.16–3.53 m from the trunk below 4 m and 2.38–2.64 m above 6.15 m, measured at shoot tips before placement.
- Each flexible joint carries a [shoot](../../src/asset-studio/terminal-sprays.js) with nine alternating leaves. The younger blades stand more upright. The two sides share a moving blade. Its green cuticle reflects the sun in a narrow band as the blade curves. The copper underside has a rougher surface. The near and middle views use the sun and the reflected sky. Distant crowns pool pigment and projected area. Individual veins, petals and seeds are below contact resolution.
- On mature trees the outward extension of shoots in each flush influences which tips flower. Four overlapping cohorts use the local annual clock for bud, cup, green fruit and ripe scales. The bud, petals and fruit grow from one point resolved to 2 mm per axis. Cutting the shoot removes all four stages from the crown. A winter visit starts without flowers or fruit. The schedule represents typical development, with no individual pollination, seed yield or dispersal model.
- The CPU wind check on seed 2187 uses 250 steps each at calm, 14 m/s, 22 m/s and calm again. Maximum displacement of a main branch tip from its first calm pose was 0.076, 0.255 and 0.006 m for the adult and 0.558, 1.696 and 0.047 m for the thinner young form. No joint broke. The model uses the shared bending law and resolves wind load at shoot scale.

### Southern live oak form

Compare the [mature tree](../../tests/results/shell-island-field-guide/southern-live-oak.webp), [young form](live-oak-sapling.webp) and [view under the canopy](live-oak-understory.webp). The supplied photographs and [Florida descriptions](SOURCES.md#southern-live-oak-form) informed the low fork, furrowed bark, long horizontal limbs and foliage near the ends of shoots.

- The [tree model](../../src/asset-studio/live-oak.js) retains the five main limbs and two forks per limb. A young tree retains a tall leader. The adult divides lower and each long bough has an extra load-bearing bend. The nominal coastal crown has a 9.3 m radius at 10 m height before site scaling. Young crowns use a 4.85 m radius before scaling. The same radii set the reach of shade and the area and range of loose leaf fall. The wider daylight survey catches a tall neighbour even across an intervening cell.
- The [checks](../../tests/studio-southern-live-oak.test.js) measure the larger horizontal spread of shoot tips divided by their maximum height. Ten seeds gave 1.65–1.81 for adults and 0.80–0.93 for young trees. Each model shares the same axes through viewing distance changes. Bark ridges and leaf groups resolve below the scale of the collision capsules. A flexible shoot carries several groups of leaves.
- The [wind solver](../../src/asset-studio/island-shore/plant-pull.js) uses the placed wood radius, length, density and elastic modulus. Each span approximates a circular cantilever with a rotational spring EI/L and damping estimated from the inertia of a uniform rod. In seed 2187 the largest displacement of a joint tip from its unloaded position was 0.38 m after 400 calm steps and 0.43 m after 200 steps each at 15 and 22 m/s. All joints remained intact. Storm survival in the field remains uncalibrated.
- Spanish moss is a porous material in flexible groups carried by the supporting branches. Each free interval of bark samples a steady probability of holding a colony from the rates of fragment interception and loss. Thick, nearly horizontal branches intercept more fragments. Interior shelter is a proxy for humidity. A vertical support or zero humidity gives no establishment. The model uses the shared, seeded tree form for each age class. It does not simulate individual epiphyte lifetimes, dispersal between trees, or growth following a weather change.

## Seabed green algae

[Mermaid’s wineglass](../../tests/results/shell-island-field-guide/mermaids-wineglass.webp) grows a shallow disc of joined rays on a stalk. [Green sea grapes](../../tests/results/shell-island-field-guide/green-sea-grapes.webp) grow beaded shoots along a runner. Both can settle on submerged solids. The runner can also anchor in gaps in the sediment. The [field references](SOURCES.md#seabed-green-algae) inform form and habitat. The settlement weights and accelerated times are simulation choices.

The [settlement checks](../../tests/studio-seabed-greens.test.js) compare 1,024 upward faces per condition, each 16 cm across under 1 m of water for 48 ecological hours. At 94% marine salinity with still water and no suspended food, rock supported 166 wineglass clusters and 69 runners. Sand supported 512 runners and no cups. Flow of 1.5 m/s reduced the rock counts to 10 and 24. Both species disappeared on either surface when the marine fraction dropped to 23%, the footprint shrank to 8 mm or water depth fell to 8 cm. Each condition was tested separately. The alternatives divide the existing settlement rate. Production and grazing still use the regional pools.

Each 18 m square tests up to four candidate gaps against meadow cover and scour. Natural gaps and new deposits use the same one-third-metre grid. Undisturbed sites inherit the existing exponential exposure distribution with a mean of 24 ecological hours. Across 30 Gulf tiles in seed 2187, 32 wineglass clusters and 12 runners (five on sediment) matched a quarter-hour replay at the same tide, food and flow. Locations and growth matched, revisiting the tiles added no age, and the first live interval agreed. Restoring the survey from outside those tiles kept all 857 surface records in step with the uninterrupted coast. Moving a solid before returning invalidated its archived contacts. This comparison conditions on sampled exposure and steady local forcing. It does not reconstruct past storms.

The shared stem solver keeps branches attached as a shoot bends, tears and drifts. Neighbouring shoots stay rooted and the torn one recovers over time. Eroding the support after removing a shoot released the remaining mass, preserved the gap on reload and left the newly exposed surface bare. A whole uprooted patch travels as one body. Fragments do not establish new colonies. Settlement and contacts run on the CPU. The GPU movement check covered 120 poses with a maximum difference of 0.23 micrometres from the CPU reference. Shifting the visible bed by +12 and −21 mm moved picking and drawing together while leaving physical coordinates unchanged.

## Burrow ventilation

In **Natural origins**, focus on [Burrowing mud shrimp](../../tests/results/shell-island-field-guide/burrowing-mud-shrimp.webp) or [Parchment tube worm](../../tests/results/shell-island-field-guide/parchment-tube-worm.webp). The close-up cuts away the near wall. Leaving follow view shows the intact bed. The inspection cut exposes the resident to the pointer while the animal and the water still experience the full passage.

- [Mud shrimp entrances](burrowing-mud-shrimp-entrances.webp) lead through narrow necks to a broad turning chamber with a blind branch. The shrimp works with fringed claws, stands on four pairs of legs and pumps with paddles under its tail.
- [Parchment tube openings](parchment-tube-worm-entrances.webp) rise from a lined U. The worm braces its segments against the floor and sides. Two translucent wings flank the collecting cup and [three flexible fans](parchment-tube-worm-fans.webp) sweep water through the tube.

See the [field references](SOURCES.md#burrow-ventilation). The shrimp section represents one turn and one branch of a potentially much larger system.

Both use [one flow model](../../src/asset-studio/bed-gallery.js). Stroke volume and cadence set free discharge. The two openings resist flow in series, with resistance increasing as the fourth power of inverse open radius. Cover either lip, drain it or stop pumping and advective exchange ceases. Water entering the passage replaces the same volume leaving it. The oxygen balance compares renewal with local microbial demand. Only the added oxidation consumes oxygen and sediment organics, returning nutrients and microbial biomass. Filtering transfers existing phytoplankton to the burrowing shrimp or worm stock and sends the remainder to the sediment.

The [numerical checks](../../tests/studio-bed-galleries.test.js) cover a half-size animal, reversed orientation, partial and complete burial, low oxygen, changed currents, loss of support, hand contact, travel, old saves and worker replay. At equal proportions a half-size pump moves one eighth as much water. The marine balance changed by less than 1e-10 normalized units during the feeding check. In Gulf sector 0 of seed 2187, the initial bound fractions of 0.745 and 0.875 were 0.745 and 0.875 after 30 seconds of active work. Across 96 feeding phases per animal the checks compare gut contents, their spread and their covariance with time to the next meal over an additional ecological day.

Each 48 m sector surveys a potential site for each species. The centre and both openings need enough yielding sediment. The first survey uses the local equilibrium binding fraction and works the bed through the same strokes as a newly settled animal. Away time uses mean exposure and local food supply. Active saves preserve the pose and the excavated ground. On return from travel the legs and bristles settle on the surviving floor.

The [working stroke](../../src/asset-studio/gallery-earthwork.js) sweeps sediment away from the body, packing some behind it and carrying surplus out past the openings. The size and cadence of the paddles limit the volume moved. Each submerged discharge needs a connected path to an open shaft. Capping both shafts traps the sediment. Opening just one routes the discharge through that side. A stroke estimates the distance and spread of the ejected load in units of the paddle radius. The shrimp can work its side passage after the main run reaches bearing depth. The [section](../../src/asset-studio/gallery-section.js) describes reach. The floor, probe, water path and visible boundary all sample the material left in the bed. A connected volume below the surface sets the amount of water that needs renewing. A break through the roof lets pressure escape.

The [local bed](../../src/asset-studio/sediment-volume.js) holds 64 × 36 columns, each 32 parcels deep. One parcel is a cube 1/20 of the working length across, about 3.2 mm for the reference shrimp and 5.7 mm for the worm. Loose material falls to its first support and rolls down slopes steeper than the sand’s angle of repose, within a cell of rounding. A bonded strip can span the distance at which its immersed weight per volume times the unsupported length equals its effective shear strength. The fines and lining strengths are estimates. Loss of binding changes the load a roof can carry. Removing a resident leaves the existing sediment in place.

[Hand cuts](../../src/asset-studio/sediment-hand.js) reuse these columns. A small scoop can also start a cut in undisturbed ground. Only occupied intervals contribute to a handful. Released packets return whole parcels first. Sub-parcel remainders, overflow and ground outside the refined area use the ordinary 37.5 cm height grid. The [terrain pass](../../src/asset-studio/gallery-view.js) displays up to twelve nearby volumes within 42 working lengths. The CPU runs the sediment solve. The GPU interpolates occupancy for the visible surface and shadows. A WebGL 2 check on Intel UHD 630 compared 884,736 cell centres across twelve patches with the CPU reconstruction. The largest absolute difference was 1.12 × 10⁻⁹ working lengths.

The [sediment checks](../../tests/studio-sediment-volume.test.js) compare two sizes and headings, a wider unsupported span, a cohesionless bed, a disconnected slab, an hour without a resident, a blocked run with two clear mouths, repeated scoops and the combined hand and terrain volume. The [release checks](../../tests/studio-excavated-galleries.test.js) follow both residents through renewed excavation and travel. In Gulf sector 0 of seed 2187, a scoop with a 27 mm radius removed 36.6 cm³ from the shrimp burrow. The same deficit survived saving, travel and eviction of the empty sector from the 64-sector animal census. The earlier analytical volume and bank integrals remain numerical reference cases only.

Each parcel represents many grains at fixed bulk density. The bed absorbs contact reactions and the settling approximation dissipates fall energy immediately. The model omits individual grain trajectories, mucus strands and jets. Pumping and respiration are cycle averages. The existing shrimp and worm populations account for regional turnover.

The [crowded beach check](../../tools/asset-studio/bench-beach.mjs) added 300 fish at 200% detail on a Radeon Pro 560X. With the measurement window extended, 7.1 simulated seconds took 86.98 seconds at `225bcca` and 87.96 seconds with the new residents. Both runs timed out in the wildlife decision worker and fell back to 63 local updates. These single runs document a pre-existing slowdown. They cannot isolate the cost of the new animals.

### Shared excavation

A [digging animal](../../src/asset-studio/animal-earthwork.js) supplies its position, heading, reach and available effort. Each [stroke](../../src/asset-studio/sediment-work.js) removes occupied parcels at the exposed face and places them on available ground within reach of the exit. Carrying a load underground requires connected empty space back to the surface. When the load cannot be deposited the material stays in place. The bed takes the reaction and dissipates the energy of settling. The stroke rate is an estimated swept volume. For animals with a muscle reserve, a loaded stroke spends effort in proportion to the volume moved. This is an overdamped approximation without ballistic spoil or a measured conversion to joules.

[Ghost crabs](ghost-crab-entrances.webp), [sand fiddlers](fiddler-crab-entrances.webp), Gulf marsh fiddlers, purple marsh crabs and beach mice check the opening before taking cover. The two photographs show staged adults beside entrances excavated by the same survey used on the island. Ground-nesting bees and sand wasps can clear the entrance on return. Mole crabs, beach hoppers, coquinas, rays, heart urchins and burrowing clams work the surface. Ghost shrimp, sand amphipods and clam worms rake it while foraging. Tube amphipods and saltmarsh isopods work shallow slots. The local bed supplies the height and cover of these slots. Removing an animal leaves the material where it settled.

An occupied site starts with the work of an established resident under the sampled conditions. The same stance solver settles the amphipod on its cut. Saved terrain, including a filled hole, takes precedence on return. A checkpoint stores changed columns independently of the resident. Once the bounded animal census evicts an old feeding station the ground can persist without its pump.

The grid has **no branch counter**. Each new cut can cross earlier ones. At a boundary a small tool can extend the same lattice, sampling the new site's loose depth and material. Resolution remains finite at 19 cells below the local datum and 13 above. Support and slope relaxation are local to each patch. Through passages link adjoining patches on the same lattice. Independently oriented grids do not exchange parcels across a seam. The shrimp and worm still pump between two ports at a feeding station. This limits the flow model, not the number of excavations. A turn into a wall or a second digger can extend the void. There is no separate branch growth or abandonment clock.

[Shared excavation checks](../../tests/studio-shared-burrows.test.js) found 31 usable entrances among the four crab species in Gulf and Bay sector 0 of seed 2187. Saved and restored columns matched. All 31 crabs lost cover when the hand filled the entrance and regained it after clearing space. Repeating the live stroke at steps of 10, 25 and 50 ms gave the same outcome. The exact time to enter depends on the step and the placement of the nearest grains. Marsh tree crabs retained their stem habitat on restore. The tests cut in six directions and continued underground across three patches, then opened a second outlet with the hand. The terrain deficit matched the scoop within 10⁻¹¹ m³. They also check exhausted and held diggers, blocked entrances, an inaccessible stroke beneath solid ground, a crossing shrimp stroke, and a hand scoop spanning sand and rock.

## Strand scavengers

In **Natural origins**, look for [Wrack springtail](../../tests/results/shell-island-field-guide/wrack-springtail.webp) on damp, softening weed and [Carrion beetle](../../tests/results/shell-island-field-guide/carrion-beetle.webp) on drier margins of the same strand. The Gulf stretch 192–240 m alongshore in seed 2187 has both at the opening tide. When the water covers a fragment it stops attracting these visitors.

[Shared foraging](../../src/asset-studio/wrack-hunter.js) couples a moving head, planted feet and mouth contact to two scales of food. A visible carcass and its counterpart outside the drawing budget use the same shrinking ellipsoid, oriented to the sand. A bite checks the cross-section at the jaw's height and removes tissue from that individual. Small scraps among weed use the existing four age classes of stranded carrion per 48 m stretch. Wrack cover retains scraps and softening increases their accessibility. Both animals draw on one allowance of 0.24% of accessible tissue per ecological hour. A live meal advances up to six minutes of that loss. The regional update deducts the advance and exports the balance with departing visitors. At night, beetles can also take exposed young flies from the same supply as earwigs and rove beetles.

The [checks](../../tests/studio-strand-scavengers.test.js) compare 96 possible visits per species at fixed moisture, daylight and food after ten seconds of continuous motion and on a fresh survey. Both runs found 39 springtails and 64 beetles. The feeding shares were 74% and 86% respectively. Identities, distance spread, foot support and the relation between visit phase and position agreed through the first live step. These repeated samples test the distribution across visits. A single patch holds far fewer animals. Removal of local wrack reduced the two springtails and three beetles to zero without drawing down a second patch. After 48 hours of deposition, decay and tides with no animals loaded, the same sampling conditions admitted three of each. The shore budgets closed within 10⁻⁸ normalized units.

The CPU reconstructs each visit at 30 steps per second with the current shoreline held fixed for at most 5.5 seconds. The local and worker paths agree on poses and food. The [range and habitat evidence](SOURCES.md#strand-scavengers) supports scavenging. The exposure curves, rates and beetle visits from the wooded backshore are modelling assumptions. Young wrack flies stand in for exposed larvae. This census covers surface foraging, leaving beetle flight, local reproduction and submerged springtail refuges outside the model.

The [crowded beach check](../../tools/asset-studio/bench-beach.mjs) used a Radeon Pro 560X with 300 additional fish at 200% detail. Over the extended window, 7.1 simulated seconds took 87.96 seconds on `9cb7410` and 89.90 seconds with the new visitors. Both runs produced 23 frames and timed out in the wildlife decision worker. This single pair of runs cannot isolate the visitors’ cost.

## Blade grazers

Open **Natural origins** and choose [Longnose spider crab](../../tests/results/shell-island-field-guide/longnose-spider-crab.webp) or [Skeleton shrimp](../../tests/results/shell-island-field-guide/skeleton-shrimp.webp). Both occur in the first Gulf sector of seed 2187. Follow the pale pincers to the grass. The crab braces on eight legs in the sand. The shrimp grips the blade with its three rear pairs. Cut the occupied blade and both lose their meal, but only the shrimp loses its footing.

[Foraging](../../src/asset-studio/meadow-grazers.js) uses the runner coordinates, surviving length and seasonal growth of the same grass the hand can cut. Each animal can reach a fraction of the film with its front claws. A bite moves local epiphytes into crustacean biomass and sediment food. Oxygen limits intake and a nearby blade screens part of the animal from a hunting horseshoe crab. A leaf of a given width screens more of a shrimp than of a crab. The [leg solver](../../src/asset-studio/meadow-frame.js) limits each grip by reach and available contact area. Moving water can break a grip. Water receives the drag reaction, and the rooted substrate absorbs the grip reaction. The blade has prescribed motion and does not flex under the animal’s weight.

The [new crab](../../src/asset-studio/longnose-form.js) has a [domed shell](longnose-profile.webp) that narrows into a split rostrum. Its six dorsal spines, shorter lateral teeth and bristles follow the same sections as the mottled surface. The GPU draws the shell and tapered limbs inside their projected Gaussian bounds. The CPU traces the same shapes for inspection. Physical contact uses five overlapping shell sections, paired prong segments and the articulated limbs. The hairs have no independent collision mass. The two fixed pincers still reach the feeding contacts at both detail levels. Adult length seeds the pigment and coat so a new runtime ID keeps the same markings.

In the bay portrait, translating the pose at the centre alone buried the rear feet by up to 19 mm. Planted walkers in this group now rotate as a unit between the physical and visible sand planes, sampled one body length either side of the centre. The pointer uses the same rotation. A grip on a blade, a carried animal or a foot anchored to another object excludes that rotation. A single plane cannot match every foot on a broken surface. The broad contact bound includes each leg’s reach from the hip. Across 100 poses, all 900 foot and feeding endpoints intersected their contact volumes. The gap between the two tips of the nose remained open.

The [original crab](../../src/asset-studio/longnose-original.js) and [its portrait](longnose-original.webp) are retained separately. For restoration, use `originalLongnose` in both drawing and contact dispatch in [meadow forms](../../src/asset-studio/meadow-forms.js). The archived builder emitted identical primitives to [a763300](https://github.com/cameornh/bardo/blob/a763300c81686aef3eb828ab9f90d318e5f80646/src/asset-studio/meadow-forms.js) across 32 poses at two detail levels. Neither form changes simulation state.

The [skeleton shrimp](../../tests/results/shell-island-field-guide/skeleton-shrimp.webp) uses the same bounded light transport as the parchment worm’s fans. Thickness, pigment and refraction determine transmission. Eyes remain opaque. [Model checks](../../tests/studio-meadow-forms.test.js) measured 11% direct transmission through a 14 mm shrimp’s rear segment and 46% through a gill at normal incidence. Effective extinction and refractive index are visual estimates from the [appearance references](SOURCES.md#blade-grazer-surfaces). The model resolves each segment separately and approximates overlapping layers in depth order.

In the local WebGL preview on ANGLE Metal (Intel UHD 630), 48 vertical rays across the shell at 36% of its half-width differed from the CPU intersections by at most 0.000281 body lengths (0.019 mm on a 67 mm crab). For 48 cuticle paths from 0.020 to 1.242 mm, GPU transmission before interface losses agreed with exponential attenuation at 2,410 per metre within 0.00000008. Feeding, grip, locomotion and contact remain on the CPU.

The [checks](../../tests/studio-meadow-grazers.test.js) measured the following in seed 2187.

- The first visit to bay sector 4 came after 30 simulated days. Moving the entire local film into sediment food stopped both meals. Gulf sector 0 was unaffected. The available share of a meal recovered from zero to 0.589 after one more day, close to the starting 0.588.
- Removing an unrelated blade allowed both meals. The marine inventory changed by less than 10⁻¹⁰ in each transfer. Cutting the occupied blade left eight crab feet and zero shrimp feet in contact. Removing food alone left all six hooks planted. A current of 2.4 m/s along one axis and 0.55 m/s across it dislodged the shrimp.
- Across 16 Gulf and bay sites per form, the share of claws able to touch a blade was 81% for crabs and 88% for shrimp, both at first survey and after 20 seconds in still water. Mean height above the bottom was 19.5 mm and 52.5 mm, with standard deviations of 1.9 mm and 32.4 mm. The tests also compare cover and its association with contact.
- A common cutoff for meal history synchronized the digestive cycles. The survey now integrates at most one full day of residence plus the elapsed part of the current day, with feeding strokes scaled by length. A first sample of 192 shrimp missed the tolerance for covariance between fullness and the remaining feeding interval. With 768 animals per form, this difference fell from 0.030 to 0.009. At fixed food and oxygen, mean fullness at opening and four days later was 0.769 and 0.769 for crabs, 0.599 and 0.576 for shrimp. Standard deviations went from 0.091 to 0.095 for crabs and from 0.273 to 0.286 for shrimp. This control advances digestion and feeding, keeping local conditions fixed.
- After release, both sank under buoyancy and drag before walking. The crab moved 14.6 cm after landing and the shrimp moved 3.5 cm. Carrying both to an already occupied sector, saving and returning after travel retained four individuals there and left the original two sites empty.

The CPU resolves individual contacts and short movements. At first survey, the model weights adult lifetimes by duration, samples age within that interval and allows vacancies under the same 18-hour mean immigration wait as live recruitment. The initial grip uses 16 steps at 30 Hz. The regional crustacean budget already includes browsing, so reconstructing a meal never bills that history again. [Habitat and diet sources](SOURCES.md#blade-grazers) inform the body plans. Sizes, adult lifetimes, strength and intake rates are simulation estimates. The shared grazer budget represents both forms and grass isopods. Separate larval populations, the crab’s decoration behaviour and other foods remain outside this model.

The [crowded beach check](../../tools/asset-studio/bench-beach.mjs) used seed 2187, a Radeon Pro 560X, 300 extra fish, 200% detail and 85% resolution (1632 × 918). The extended measurement window covered 7.1 simulated seconds. At `8a5a35b`, 2,065 initial residents took 89.90 seconds. With 2,076 residents including the new grazers, the run took 88.97 seconds. Both produced 23 frames, reported no WebGL errors and timed out in the wildlife decision worker. The existing slowdown limits both runs to about 0.08× real time. This single comparison cannot isolate the cost of the new animals.

## Pond hunters

Look beneath the surface of a freshwater dune pond. The [predaceous diving beetle](../../tests/results/shell-island-field-guide/diving-beetle.webp) swims through the upper water with its jaws forward. The [giant water bug](../../tests/results/shell-island-field-guide/giant-water-bug.webp) often floats head down with its hooked forelegs open. It starts rowing when it drifts away from its hunting patch. Both are family-level models. The [field references](SOURCES.md#pond-hunters) informed their shapes and feeding postures. Sizes, preferred depths and visit durations are simulation parameters.

The three [rowing insects](../../src/asset-studio/pond-hunters.js) share a [stroke and breathing model](../../src/asset-studio/backswimmer-body.js). The CPU integrates strokes in steps of at most 1/120 second. A wider sweep on one side changes heading. Drag opposes foot motion relative to local water and the pond receives the opposite impulse. Oxygen use reduces the buoyancy of the stored gas. A submerged inlet cannot renew it. The hind legs sweep together and steering changes their relative amplitude. The middle legs are passive. Dry ground gives these strokes no propulsion.

The [emergence budget](../../src/asset-studio/swale-emergence.js) covers the whole guild, including water striders. Each jaw or foreleg tip sweeps a small volume relative to rising midges in the top 9.5 cm of water. An encounter can close the grip. A meal spends the available share of the patch once and credits it against background hunting. The patch covers 48 m alongshore. Emerging prey are a flux from the local larval stock. The model does not pursue separately drawn bottom larvae or larger vertebrates.

The [pond checks](../../tests/studio-pond-hunters.test.js) exercise the following conditions.

- At 48 sites per family, 31 cm of fresh water admitted 35 beetles and 37 bugs. At 4.2 cm, only 6 beetles and 18 bugs arrived. Salty water and dry ground admitted none. Draining an occupied pond stopped feeding and stranded the swimmers. Visits expired on their existing schedules. A refilled pond reached the same later census as a fresh survey at that phase.
- In seed 2187, the first visit to Gulf sector 4 came after 30 simulated days. Exporting 0.01469 regional units of larvae exhausted the local edible share and left Gulf sector 0 unchanged. No hunters arrived. A day later the local prey availability index had recovered from zero to 0.803, compared with 0.810 before the loss. Three beetles and two bugs were present.
- Across 40 sites per family, 38 seconds of live swimming turned over every visit. With food held constant, a fresh survey at the same phase reproduced individual coordinates and gas reserves to within 10⁻⁶. With local feeding enabled, both censuses had 25 beetles and 32 water bugs. Mean depth and standard deviation were 46.1 ± 22.2 mm for beetles and 6.91 ± 1.05 mm for bugs. The checks compare speed, air reserves and the covariance of depth and air as well. Average speed was 29.1 mm/s for the beetles and 7.9 mm/s for the bugs.
- A held hind leg carried the body. Release preserved velocity and yaw. Both responded to a later approach and remained identifiable through a move to the bay and an active save. A flowing pond behind a 9.5 cm radius rim retained both during an absence. Removing the rim allowed downstream movement.

An open site samples a staggered sequence of adult visits. On arrival the model integrates the elapsed part of the visit against the local column at 30 decisions per second. Catch-up uses the current food and water boundary, with no second charge for earlier meals or impulses. Long absences of confined animals replay at most one visit. Regional immigration and departure are open boundaries. The model omits overland dispersal, breeding, juvenile stages and desiccation mortality.

The [crowded beach check](../../tools/asset-studio/bench-beach.mjs) ran seed 2187 on a Radeon Pro 560X with 300 additional fish, 200% detail and 85% resolution (1632 × 918). With the two new hunters the beach began with 2,070 residents. Seven simulated seconds took 76.73 seconds, or 0.091× real time and 5.53 FPS. The wildlife decision worker completed 52 steps and the renderer reported no WebGL errors. The preceding run at `7c3c8c5` started with 2,076 residents and took 88.97 seconds for 7.1 simulated seconds, or 0.080× real time and 0.26 FPS. The worker timed out on that run, so the comparison cannot isolate the impact of the two new hunters. The scene remains well below real time.

## Fishing in flight

[Least terns](../../tests/results/shell-island-field-guide/least-tern.webp) and [black skimmers](../../tests/results/shell-island-field-guide/black-skimmer.webp) visit shallow water beside dry resting ground on both shores. A tern follows a fish with its gaze, matches its speed and dives. A skimmer lowers its longer jaw on a straight pass. Its flight path is independent of the fish it might touch. Both use the same moving bill for the field guide, the in-world collision surface and the catch. See the [feeding and field references](SOURCES.md#fishing-in-flight).

The [flight and feeding checks](../../tests/studio-surface-fishers.test.js) cover both successful and missed passes.

- A tern caught a fish swimming at 0.35 m/s, 6.8 cm below the surface. Darkness, an intervening barrier, turbidity and depth each interrupted visual search. At midnight a skimmer caught a fish 2.6 cm deep even though the blade missed at both ends of the 1/30 second interval. A fish 14 cm down or 7 cm to one side escaped. Moving the whole school to an adjacent patch stopped feeding on contact.
- A catch debits the feeding patch once. Meal credit reduces background demand there. Checks cover prey, bird gain, waste and the neighbouring patch through restore. The regional model estimates swept area from effort and the flooded fraction of a 32 cm elevation band. Search and maintenance rates are simulation parameters. In an initial run with seed 733, the winter tern stock away from the island fell from 0.1291 to 0.0354 and then 0.0192. Visual search now drops to zero at night and uses a daylight search coefficient of 0.018 instead of 0.009. Tactile search uses 0.0045 at either hour.
- With the same bill depth, an 8 m/s following current reversed the drag. A finite water cell received the opposite impulse on all three axes. Removing the water removed the load. Drag uses submerged blade area and torso velocity, omitting angular velocity at the tip. Air and unsampled water are open boundaries. The CPU integrates flight, foot contact and the trailing tail at steps no larger than 1/120 second. Contact sweeps the blade at intervals of at most half a contact radius along its length, holding the prey centre fixed during each sweep.
- For each bird, eight opening flight phases agreed with three completed circuits of the same 14 m route on calm water to within 5 cm on each horizontal axis, 9 cm in height and 0.15 m/s in speed. The test also compares speed variance and its covariance with height. On first survey or return to an open lane the solver integrates the preceding 2.4 seconds at the current tide with 30 decisions per second, without replaying meals. This approximates a patrol between encounters. It omits the previous waves and pursuit history. A saved active pose resumes directly. This pass covers adult visitors only. Nesting and chick development remain outside the model.

The [regional run](../../tools/asset-studio/build-coastal-history.mjs) keeps the four weather histories and samples the joint food web every 15 days after the long run. Values below are local stock above the 0.02 reserve, with population standard deviation across the sampled dates and histories.

| Calendar days | Samples | Least tern | Black skimmer |
| --- | ---: | ---: | ---: |
| 1–61 | 20 | 0 | 0.05828 ± 0.00253 |
| 136–211 | 24 | 0.04612 ± 0.00434 | 0.06904 ± 0.00089 |

All 20 winter observations retained terns elsewhere on the flyway (0.03970 ± 0.00453). At day 166 the combined local and away tern stock averaged 0.05058 ± 0.00242 after 8–10 years and 0.04672 ± 0.00399 after 13–15 years. The corresponding skimmer means were 0.07067 and 0.06877. The covariance between tern stock and baitfish changed sign across those two windows. These are finite histories with some drift. They establish repeat visits under the sampled conditions and leave longer-term stability uncertain.

Replaying all 96 adjacent pairs with [the checkpoint comparison](../../tools/asset-studio/dune-years.mjs) gave a largest absolute difference of 4.23 × 10⁻¹⁰ or less. In a first survey of Gulf sectors −7 through 7, seed 2187 at noon on day 11 had three skimmers and no least terns. On day 175 it had four skimmers and three least terns. Restoring a pre-existing coast fills missing populations from its dated history while preserving its other birds and baitfish.

The [crowded beach check](../../tools/asset-studio/bench-beach.mjs) ran twice with an extended measurement window on a Radeon Pro 560X at 200% detail, 85% resolution, seed 2187, 2,088 initial residents and 300 extra fish. Both runs hit the 10 second wildlife worker timeout and continued locally (65 and 63 steps). They took 86.31 and 89.38 seconds for 7.075 and 7.1 simulated seconds, or 0.082× and 0.079× real time at 0.28 and 0.26 FPS. Both reported zero WebGL errors. The preceding run at `90f64bf` kept the worker and reached 0.091× real time. Earlier runs with the same timeout also took about 89 seconds. These measurements cannot isolate the two birds’ cost. All 15 isolated [decision](../../tests/studio-wildlife-decisions.test.js) and [worker](../../tests/studio-wildlife-worker.test.js) checks passed. The crowded scene still runs well below real time.

## Burrowing clams

[Atlantic surfclam](../../tests/results/shell-island-field-guide/atlantic-surfclam.webp) · [Atlantic jackknife clam](../../tests/results/shell-island-field-guide/atlantic-jackknife-clam.webp) · [Checks](../../tests/studio-burrowing-valves.test.js) · [Sources](SOURCES.md#burrowing-clams)

The [sand survey](../../src/asset-studio/sand-mollusks.js) splits the existing clam arrivals among southern quahogs, the smaller southern form of Atlantic surfclam and Atlantic jackknife clams. The two new species together take up to 61% of that flux in intact marine sand, declining with salinity and stripping of the sand layer. The share and the adult length ranges (55–103 and 78–151 mm) are model choices. The bed exchanges adults with its surroundings over 72–144 ecological hours. Residency measures time in the exposed patch. Larvae, individual growth and a closed local breeding population remain outside this survey.

The [foot and valves](../../src/asset-studio/burrowing-valves.js) run on the CPU. The foot extends into soft sediment. When it expands and grips, shortening pulls the shell down. Reversing the timing pushes the shell up. Valve contraction temporarily reduces drag. The model samples at least 16 intervals per cycle. At equal length a narrow shell has less tissue, displaces fewer grains and can get deeper while keeping the siphons clear. Valve rotation sets the size of the opening available to a whelk.

- Each body has one vertical degree of freedom during digging at a fixed inclination. The bed takes the reaction in the overdamped limit. The [shared bed](#shared-excavation) limits penetration and supplies the actual height of spoil beside the valves. Withdrawal leaves the depression open to loose sediment. The terrain grid does not resolve individual grains or pore water. Force, drag and work conversion (1 MJ per stock unit) are estimates.
- The [regional food budget](../../src/asset-studio/ivory-barnacle.js) divides local phytoplankton among exposed feeders. A mixed bed over 220 ecological hours conserved plankton, sediment food, tissue and waste after net migration, leaving the adjacent water supply unchanged. Only the initial survey treats food and oxygen as fixed boundary conditions.
- At 30 Hz the two shells were 65.7% and 88.9% buried after 100 seconds. With half-hour ecological steps the same trials reached 66.5% and 89.1%. Covering the animals with a layer 57% of shell height stopped intake. In loose sediment both regained contact with water. Fully scoured substrate prevented recovery. Removing oxygen stopped digging. Removing food alone stopped feeding while animals still had reserves to dig.

The first survey replays 360 ecological hours at half-hour intervals. Controls integrate 720 hours at quarter-hour intervals to the same tidal phase. These are 64 paired, fully marine plots at 0.85 m bed depth with seed 2417. Counts are mean ± population standard deviation per plot. Ages and cover refer to living residents.

| Species and run | Count | Hours present | Buried fraction | Covariance of length (m) with fraction |
| --- | ---: | ---: | ---: | ---: |
| Surfclam, first visit | 1.391 ± 1.258 | 54.58 | 0.650 | 0.0000260 |
| Surfclam, control | 1.359 ± 1.291 | 56.22 | 0.650 | 0.0000127 |
| Jackknife, first visit | 1.250 ± 1.146 | 53.78 | 0.889 | −0.0000059 |
| Jackknife, control | 1.234 ± 1.182 | 53.53 | 0.889 | −0.0000089 |

At relative salinity 0.69, 128 paired plots averaged 0.555 surfclams and 0.492 jackknives on first visit. Controls averaged 0.555 surfclams and 0.438 jackknives. Jackknives had been present for 50.4 hours on average at first visit and 45.2 in the controls. Neither established in freshwater or on completely stripped beds. These comparisons test a finite history under the same boundary assumptions. They do not measure densities in the field.

In seed 2187 both species could be picked by a siphon in Gulf sector 3. Each closed and sank after release over sector 2, survived a checkpoint during descent, reopened and dug in. Leaving the area and returning preserved both residents. The guide shows each animal partway through reburial with the nearby grass hidden for visibility.

The [crowded beach check](../../tools/asset-studio/bench-beach.mjs) used the same extended measurement window as [the preceding runs](#fishing-in-flight) on the Radeon Pro 560X with 2,088 residents and 300 added fish. At 200% detail and 85% resolution, 7.1 simulated seconds took 87.85 seconds (0.081× real time and 0.262 FPS). The wildlife decision worker again timed out and all 63 updates ran locally. The previous two runs at `3d72fc1` reached 0.082× and 0.079×. The new run had no WebGL errors. This leaves the existing performance issue open.

## Dune butterflies and moths

[Gulf fritillary](../../tests/results/shell-island-field-guide/gulf-fritillary.webp) · [Saltmarsh caterpillar moth](../../tests/results/shell-island-field-guide/saltmarsh-moth.webp) · [Checks](../../tests/studio-dune-wings.test.js) · [Sources](SOURCES.md#dune-butterflies-and-moths)

The [foredune survey](../../src/asset-studio/dune-wings.js) samples regional adult passage at up to three stands per 48 m stretch of Gulf shore. Each stand can admit one adult of each kind per visit. Individual clocks span 1.3–1.95 ecological hours. The butterfly has spring and stronger autumn passage. The moth has a broad summer peak. The rates, visit lengths, activity thresholds and local densities are assumptions. Both species depart. The simulation has no local egg or larval stages for these visitors. Gulf fritillary larvae would need a passionflower host.

- The search covers up to 18 nearby plants within 6 m. The insect rechecks the target every flight step, compares alternatives about five times a second and remembers recent visits. Wind, temperature and daylight affect flight. A moth seeks an attached leaf on a local member of a recorded host genus after dark. Finding one consumes no leaf or nectar. The model does not imply confirmed egg laying on the island.
- A fritillary needs foot support and contact between the end of the unrolled mouthpart and an open flower. Visits draw nectar and pollen from the same finite sector pools as the bees. The visitor exports both amounts. Only pollen from another plant of the same species helps the recipient set seed. The inventory resolves a sector’s crop. The amount left at an individual flower is the insect’s estimate.
- The CPU integrates flight and foot contact at up to 1/60 second per step. The head follows attention and the abdomen lags during turns. The wings supply average thrust against prescribed air. Water takes the opposite drag impulse and carries the buoyant load. Sand and attached leaves and flowers provide fixed support. The model uses contact disks on the plant’s rest shape, without branch bending from the insect’s weight. Energy is a relative flight reserve. The small pollen load has no resolved inertia.
- In seed 2187, three Gulf sectors held four fritillaries and two moths. Grabbing a wing, moving the animal into an adjacent sector and saving during its escape preserved one identity. Leaving and returning advanced the same visitor. The local simulation and the wildlife worker agreed on the moving bodies, targets and nectar total. A detached stem removed support in both the live and saved plant tests. Both wings use the same folded or extended contours for drawing and picking. Contact uses 14 chords per side.

### First arrival and ongoing flight

The first survey replays the current visit under the local light, wind, temperature, vegetation and food supply. Earlier feeding estimates the arriving adult’s reserves and pollen load without debiting the opening inventory a second time. The histories cover at most one visit. Rapid changes of weather and plant condition before first arrival remain unresolved.

Each row compares 96 survey opportunities with a 50-second control at the same phase, long enough for at least two complete renewal intervals. Sunflower stands receive exactly the nectar taken at each step to hold the boundary constant. The butterfly runs use day 208 at noon. The moth runs use day 194 at 22:00. Height is relative to the bed. The last column is the covariance of height with wing amplitude.

| Species and run | Adults | Height in mm, mean ± SD | Feet supported | Covariance in mm |
| --- | ---: | ---: | ---: | ---: |
| Fritillary, first survey | 24 | 326.36 ± 1.85 | 91.7% | −0.279 |
| Fritillary, control | 24 | 326.37 ± 1.85 | 91.7% | −0.238 |
| Moth, first survey | 68 | 186.92 ± 25.86 | 54.4% | −2.944 |
| Moth, control | 68 | 187.54 ± 25.81 | 54.4% | −2.762 |

The first live step retained the same identities in both runs. The number of moths with planted feet differed by two after that step. In a separate crowding test all 96 opportunities shared one patch with no replenishment. The patch’s nectar fell from 0.03545 to 0.00499 normalized units. Only eight fritillaries remained at the comparison phase. This is a test of competition at unusually high density.

The [crowded beach check](../../tools/asset-studio/bench-beach.mjs) used 2,088 residents with 300 added fish at 200% detail and 85% resolution on the Radeon Pro 560X. With the same extended measurement window as [the clam run](#burrowing-clams), 7.1 simulated seconds took 89.21 seconds (0.080× real time and 0.258 FPS). The preceding run at `82f42a1` reached 0.081×. In both runs the wildlife decision worker timed out, all 63 updates ran locally and WebGL reported no errors. Performance under this load remains unresolved.

## Heart and Arbacia urchins

[Arbacia sea urchin](../../tests/results/shell-island-field-guide/arbacia-urchin.webp) · [Heart urchin](../../tests/results/shell-island-field-guide/heart-urchin.webp) · [Numerical checks](../../tests/studio-urchins.test.js) · [Sources](SOURCES.md#heart-and-arbacia-urchins)

On Shell Island Beach, choose **Transect view → Natural origins → Arbacia sea urchin** or **Heart urchin**. Seed 2187 has both animals on the Gulf side in sector 0. Watch the gap between the mouth and the bottom. Lift an urchin and release it into moving water. It sinks and drifts until its feet regain purchase. The escape response persists through the descent. Arbacia can lead with any group of feet. A heart urchin turns its front groove towards its next feeding site.

### Food and sediment

- **Arbacia** scrapes exposed film with a central mouth. Covering hard ground by a quarter of the animal’s length blocks access. Removing the deposit reveals the feeding surface again. The survey uses the existing 9 m limestone field, local sediment and sand edits. It cannot distinguish every stone within a patch.
- **Heart urchins** collect detritus through a groove at the front. The mouth must enter loose sediment. Stroke rate rises with available oxygen and falls with scour. Current reduces effective digging. The target depth is the smaller of body height and loose depth multiplied by the fraction of the total rate due to excavation. An overlapping shrimp or worm bank loses some of its bound fraction in proportion to the volume disturbed. The same grains remain at the bank.
- Heart urchins and burrowing clams work the same [loose sediment](#shared-excavation). The foot span determines the width of the urchin’s cut. The material can slump into it after the animal leaves. The CPU resolves ten paired-file contact groups at steps of at most 1/72 second. The bed and prescribed water take the reaction. Fine accessory spines add visual detail to the coarser collision shape.
- Feeding uses the 48 m sector inventories. Arbacia draws on bed diatoms and the heart urchin draws on sediment food. Assimilation goes to existing grazer and deposit-feeder stocks, with residue returned to the sediment. The balance changed by less than 10⁻¹⁰ nutrient units per test meal. Removing oxygen or food stopped intake. A nearby vibration interrupted feeding and drew attention away from food. With no oxygen, a requested quarter turn produced no sustained spin or crawl. Over the nine seconds following release, Arbacia travelled up to 26.6 mm from its landing point and the heart urchin travelled up to 9.5 mm.
- Both species enter as adults. A change from bare to covered ground or back can open a vacant site without another survey. This check assumes a regional supply of adults. Abundance, residence times and digging rates are provisional. The model omits larval settlement, local reproduction and the animal portion of Arbacia’s diet.

### First survey and turnover

The first occupied site samples residence times in proportion to their length, then samples elapsed time uniformly within the stay. New arrivals draw ordinary uniform stays within 20% of the mean, 730 days for Arbacia and 540 days for heart urchins. Vacant sites wait 18 ecological hours on average when stock, oxygen, food and habitat allow arrival.

For each species, 2,048 first surveys were compared with 2,048 initially empty sites after 19–25 mean residence times. The controls advanced exchange in six-hour steps during vacancies and skipped directly to the end of each uninterrupted stay on a fixed, food-rich bottom. Age and total stay are fractions of the species mean. Occupancy describes a suitable survey point under those conditions.

| Species | Survey | Occupied | Age, mean ± SD | Covariance of age and stay |
| --- | --- | ---: | ---: | ---: |
| Arbacia | First | 99.90% | 0.499 ± 0.301 | 0.00664 |
| Arbacia | Control | 99.76% | 0.499 ± 0.300 | 0.00662 |
| Heart | First | 99.95% | 0.505 ± 0.302 | 0.00622 |
| Heart | Control | 99.95% | 0.508 ± 0.305 | 0.00639 |

The first active pose starts at the steady depth for the bed under still water and runs 1–2.6 seconds of foot motion. A meal history covering the last 24–48 ecological hours, capped at the time since arrival, estimates reserves without a second debit to the opening stock. The comparison held food, oxygen and size fixed within each of 48 matched pairs per species. Controls started at the surface and dug for 16.5 seconds. The last five seconds of intake supplied a four-day reserve calculation beginning with an empty gut. Depth is a fraction of body height. The covariance between oxygen and heart urchin depth was 0.00458 initially and 0.00447 in the controls.

| Species | Survey | Depth, mean ± SD | Gut fullness, mean ± SD | Mean loaded groups |
| --- | --- | ---: | ---: | ---: |
| Arbacia | First | 0 | 0.348 ± 0.330 | 7.40 |
| Arbacia | Control | 0 | 0.336 ± 0.328 | 7.50 |
| Heart | First | 0.563 ± 0.020 | 0.724 ± 0.218 | 7.27 |
| Heart | Control | 0.569 ± 0.020 | 0.731 ± 0.214 | 7.17 |

These comparisons cover local steady conditions. A rapidly changing current or recent disturbance can give a different history. The live simulation and the wildlife worker agreed through seven ticks, including planted feet and digging depth. Carrying an individual across a sector boundary, saving, travelling away and returning preserved its reserves alongside the original resident. Saved deaths remained empty on restore.

The [crowded beach check](../../tools/asset-studio/bench-beach.mjs) on the Radeon Pro 560X started with 2,099 residents including 300 added fish, at 200% detail and 85% resolution. It used the same extended measurement window as [the dune insects](#dune-butterflies-and-moths). The 7.1 simulated seconds took 89.39 seconds (0.079× real time, 0.257 FPS), compared with 89.21 seconds on the previous build. Both runs reported a wildlife decision worker timeout and zero graphics errors. The timing describes the fallback path. The separate numerical replay above checks worker agreement.
