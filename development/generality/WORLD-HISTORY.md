# An ongoing world

[Finding 17](BACKLOG.md#an-ongoing-world) · [Project rule](../../AGENTS.md#an-ongoing-world) · [Probe](../../tools/asset-studio/history-audit.mjs)

A viewer arriving at the same time of year, tide and weather should see a plausible sample of the same world whether the area just loaded or has been running for days. A dry start makes sense at the onset of a shower. It needs an explanation in a long-standing storm. Compare loads, ages, fluxes and relationships between systems, including live entities and dormant regions. An average can be right even if every animal has the same age or every wave breaks together.

### What should a seed guarantee?

Suppose a generated state has an earlier seed that reaches it after one step with the same laws, outside inputs and random stream. That proves one step of reachability. A predecessor for every predecessor would give arbitrarily long histories. It still leaves the sampling weights open. Imagine a coast alternating between A and B. Both have predecessors. If nine seeds open at A and one opens at B, one step swaps the 90% and 10% shares.

For a natural world, sample the **joint distribution** of states at a given phase. Starting a collection of coasts earlier and advancing them normally should recover that distribution at arrival, including spread, correlations and the rate of change. Compare the same place, season, tide and weather history. A coast recovering from a storm can legitimately change. For an exact replay, retain a seed, time and enough state to reconstruct the same history, including random draws. No finite seed has to name every physically possible state.

**Invariance and ergodicity.** Write μₜ for the joint law at phase t and P for the transition to phase t + h, including the appropriate weather stream. Generation should satisfy μₜ P = μₜ₊ₕ. One can include the evolving calendar and forcing in the state to talk about an invariant law. January alone need not look like June. When conditioning on a storm at arrival, the earlier weather histories must be consistent with that storm.

[Ergodicity](https://www.math.utah.edu/~chaika/Section%202-Ergodicity.pdf#page=2) is a further property of an invariant law. Every invariant event has probability zero or one. Equivalently, for each integrable observation, its long-run average along almost every trajectory agrees with its ensemble average. A mixture of two permanent, isolated habitats can keep its initial proportions forever. One world confined to either habitat cannot sample the mixture. When comparing a particular season, compare observations at the same phase. A finite replay can expose a mismatch and measure its size. It cannot establish either property for all natural states.

## Reproduction

The original [probe](../../tools/asset-studio/history-audit.mjs) used seed 2187 on [the audit revision](https://github.com/cameornh/bardo/tree/c887efd) and `90b3383`. It imports the checkout in the working directory. It still creates dry weather, bare wind and empty wave experiments directly. Those starts are useful controls. Only live beach generation supplies prior conditions.

Run from the repository root. The CPU tests compare arrival, the first live steps, longer runs and deliberate changes. The seasonal survey prints a separate table for each end date.

```sh
node tools/asset-studio/history-audit.mjs
node --test tests/studio-world-history.test.js tests/studio-wind-history.test.js
node tools/asset-studio/seasonal-history.mjs
node --test tests/studio-ecology-history.test.js
node tools/asset-studio/established-coast.mjs
```

## 1. Ecological tide phase

Both original revisions gave the same results in metres. The first live step is 0.001 ecological hours.

| Clock | After generation | First step | Gulf boundary at requested phase |
| --- | ---: | ---: | ---: |
| Date and solar hour | 0.0847 | 0.3708 | 0.3708 |
| Explicit lunar hour | 0.0864 | 0.3708 | 0.3708 |

**Resolved.** The [original warm-up](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/coastal-ecology.js#L223-L231) dated the past and also added elapsed hours. [The regional solver](../../src/asset-studio/coastal-ecology.js) now evaluates sunrise, feeding and exposure at the start and middle of each dated step. The short control rewinds both clocks by 96 hours. Live generation uses the longer history below. The lunar clock continues across New Year. A late survey of the original deposits still uses the water table at formation, even under a different live tide. The Gulf, ecosystem and exposed sand use the same local range of −0.65 to 1.85 m. The storm record retains the full prediction.

Both rows now read **0.3708 m** in all three columns. [Checks](../../tests/studio-world-history.test.js) cover all 769 samples including the initial jelly stock, high and low slack, pressure and wind setup, year rollover, a separate moon clock, independent hourly replay, mass balances and restore. In the live swash view the sea, sand and ecology agreed at 0.3708 m and again at 0.9836 m after raising onshore wind to 22 m/s.

## 2. Succession and food supply

The [starting plant cover and marine stocks](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/coastal-ecology.js#L115-L171) already get four days of history. Repeat the preceding 24 hours under the same weather, ending each cycle at the requested solar and lunar phase. Compare the initial value with the range over days 31–60, using the engine's cover fractions and normalized stocks.

| Quantity | Audit start | Audit later | `90b3383` start | `90b3383` later |
| --- | ---: | ---: | ---: | ---: |
| Pioneer cover | 0.2181 | 0.1826–0.1980 | 0.2181 | 0.1819–0.1977 |
| Scrub cover | 0.2006 | 0.1964–0.1984 | 0.2006 | 0.1963–0.1984 |
| Bed worms | 1.0386 | 1.1142–1.1158 | 1.0439 | 1.1337–1.1412 |
| Hermit crab guild | 0.9293 | 0.9189–0.9200 | 0.9341 | 0.9255–0.9265 |
| Freshwater lens | 0.8570 | 0.8569 | 0.8570 | 0.8569 |

**Before the succession change.** After the clock correction, the repeating-day control still gave 0.2181 pioneer cover and 1.0474 bed worms initially, versus 0.1819–0.1977 and 1.1337–1.1412 over days 31–60. The lens was 0.8569 throughout. At 0.30 m annual precipitation the lens opened at 0.4783 and settled at 0.4784.

The [continuous seasonal comparison](../../tools/asset-studio/seasonal-history.mjs) advances dates and lunar hours together. Each row compares the same seed, end date and final four days of air temperature and wind. The third observation includes a day of 25 m/s onshore wind seven days earlier. The script also checks 34 days of history and a disturbance 30 days earlier. Each cell gives the four-day, 64-day and disturbed 64-day values in that order.

| Day / seed | Pioneer cover | Scrub cover | Bed worms | Hermit crab guild |
| --- | --- | --- | --- | --- |
| 12 / 2187 | .2184 / .1931 / .1630 | .2000 / .1979 / .1175 | .5220 / .6871 / .7428 | .8182 / .8102 / .8172 |
| 155 / 9031 | .2181 / .1842 / .1497 | .2006 / .1966 / .1069 | 1.0433 / 1.1354 / 1.1864 | .9386 / .9282 / .9307 |
| 295 / 504 | .2185 / .1817 / .1495 | .2005 / .1976 / .1108 | .8745 / .9817 / 1.0333 | .8634 / .8559 / .8591 |

**Resolved for the original regional initialization.** [Live beach generation](../../src/asset-studio/island-shore/ecology-history.js) samples a whole food web. Four independent weather histories run from 15 years before January 1 through the following year. The [long-run check](../ecology/DUNE-SEASONS.md) continues the same runs for five years past that January. Each supplies 25 checkpoints spaced 15 days apart, starting in the preceding December. The simulation carries competition, burial, mulch, stored seeds, nests, migration, nursery stages, mortality, decaying tissue, food, oxygen and nutrients through those years together. Each checkpoint reopens the accounts on a copy. The reference keeps advancing uninterrupted.

The world seed selects a trajectory independently of local weather. The nearest checkpoint at least 30 days earlier leaves 30–44 full days plus the arrival hour to run under local conditions. Driftwood and the food web use the [same prior weather](../../src/asset-studio/island-shore/strand-history.js), independent of future weather draws. The final full day samples that weather every quarter hour. The selected conditions apply from midnight to arrival. Older ordinary intervals use at most one hour, with quarter hours or finer for winds of at least 15 m/s and the last four days. Offshore biomass evolves throughout. The local floating fronds sample that biomass over the last four days without carrying separate stock.

The [tests](../../tests/studio-ecology-history.test.js) check material balances before and after reopening the accounts, a dry winter dawn, a separate lunar clock, retained storm damage and a save made after disturbance. All 100 regional checkpoints restored at the expected age and date and passed the balance checks. Seed 2187 at 09:30 plus a quarter hour agreed with direct generation at 09:45 within 10⁻¹² for the tested ecological state. The [full replay](../../tools/asset-studio/dune-years.mjs) starts each of 96 successive 15-day intervals from its saved predecessor. The original replay differed by at most 2.90 × 10⁻¹¹ across archived fields. The [latest four-coast comparison](../ecology/FOOD-WEB-CHECKS.md#seed-survival) includes seed origin and dormancy across all 100 checkpoints, with the remaining uncertainty in scrub cover and seed supply. [Pending transfers](../../tests/studio-coastal-continuity.test.js) survive the gap between a ray meal and shell drift, and between a gull raid and provisioning its young. Losing the former caused a 0.00000450 difference in loose scallop valves after a quarter hour. Losing the latter changed the gull chick stock by up to 3.46 × 10⁻⁸ after 15 days. The [barnacle checks](../../src/asset-studio/ivory-barnacle.js) now book the actual plankton withdrawn for settlement and feeding and the waste accepted by the seabed. The live marine balance differed from zero by less than 7 × 10⁻¹⁴ normalized units in the preview.

The [comparison](../../tools/asset-studio/established-coast.mjs) ends at 09:48 on days 31, 155 and 295 for seeds 2187, 9031, 1 and 6. Each longer run starts two checkpoints earlier on the same trajectory, follows 30 extra days of local weather, and uses quarter-hour steps or finer. The January control starts in the preceding December. The short control uses the original four-day start at the same arrival conditions.

| Absolute difference from the longer replay | Previous mean | Live mean | Live maximum |
| --- | ---: | ---: | ---: |
| Pioneer cover, percentage points | 6.001 | 0.154 | 0.664 |
| Foredune cover, percentage points | 11.418 | 0.143 | 0.422 |
| Scrub cover, percentage points | 19.282 | 0.025 | 0.098 |
| Bed worms, stock | 0.15692 | 0.00825 | 0.01530 |
| Hermit crab guild, stock | 0.02043 | 0.00325 | 0.00457 |
| Leafcutters including brood | 0.07806 | 0.00982 | 0.03227 |
| Coachwhips including young | 0.27338 | 0.00696 | 0.02937 |

Across these 12 pairs, bed worm stock averaged 0.949 on load and 0.957 after the longer replay, with standard deviations of 0.203 and 0.207. Hermits averaged 0.861 and 0.858, with standard deviations of 0.036 and 0.036. The pooled correlations were 0.919 and 0.918. Within dates the respective correlations were 0.44 and 0.43 in winter, −0.20 and −0.14 in summer, and −0.74 and −0.68 in autumn. Four samples per date describe these runs only. The longer control shares the earlier regional history, so this measures the handoff to local weather. It cannot validate the regional model against a real coast.

On day 155, seed 2187 had 60.10% foredune cover. A day of 25 m/s onshore wind seven days earlier left 49.79% cover. Moving that wind to 30 days earlier left 58.79%. The arriving tide, weather and freshwater lens matched. The two storms also encounter different tidal phases. The age comparison includes that difference.

**Limits.** Four regional trajectories under automatic weather give a finite sample. Recent weather is local, earlier weather assumes the default climate. First visits draw on the established regional background. The replay covers the regional food web. It does not reconstruct each animal’s lifetime or every individual stretch of beach. Reconstructing an arbitrary date can select a different checkpoint, and replay across all weather and date changes is approximate. The model has no demonstrated invariant distribution. The earlier bee and coachwhip declines and the evidence for current survival are recorded in the [seasonal comparison](../ecology/DUNE-SEASONS.md). The annual means still change as weather, tides and cover evolve. Keep checking joint distributions under [ecology items 14 and 19](../ecology/BACKLOG.md).

Rebuild the [regional sample](../../src/asset-studio/island-shore/coastal-history.json) after changes to the upstream laws with `node tools/asset-studio/build-coastal-history.mjs`. The [generator](../../tools/asset-studio/build-coastal-history.mjs) runs the chronological CPU model with a two-hour atmospheric interval and quarter-hour ecological steps. Only the live island module imports the compressed data.

## 3. Surface and fuel water

**Resolved for imposed steady weather.** [Weather](../../src/asset-studio/coastal-weather.js) uses the sign of rainfall less evaporation and drainage to find the limiting surface store. Fine fuels converge to it. At zero net flux the dry state is retained. Changing the controls keeps the existing water and takes effect through the live rates. The drying tail continues after the surface drains. Explicit storm onsets retain their own clock.

At 12 °C, 2 m/s wind and sustained 30 mm/h rain, both stores open full and agree with 400 seconds of continuous rain. A fresh shower from dry gives (0.0011, 0) at 0.1 s and (0.6657, 0.5776) at 60 s. After clearing, wet fuel retains 1/e of its residual water 45 s after surface drainage. [Controls](../../tests/studio-world-history.test.js) include warmer air, faster wind, a dry start and equal heat pulses. Only the dry wood ignites. This models sustained forcing and actual subsequent changes. It cannot infer an unknown past shower from clear skies alone.

## 4. Windblown sand

**Resolved.** The old [bed preparation](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/wind-sand.js#L29-L51) opened with zero airborne grains under a steady 22 m/s wind. [WindSand](../../src/asset-studio/wind-sand.js) now runs 1.5 seconds of gusts and ballistic transport at 120 Hz once per new coast. The representative strip is 12 m wide and runs from the survey origin toward the Gulf. Flooded and sheltered sites limit launch. The same sheared periodic bed pays for each launch and receives each landing. The strip samples the regional load. It does not resolve separate flights on every repeated tile.

| Dry level plots, 16 seeds at 22 m/s | Arrival | First second | Seconds 5–10 |
| --- | ---: | ---: | ---: |
| Mean airborne count | 75.1 | 75.7 | 75.9 |
| Count range | 71–80 | 67–83 | 68–83 |

[Tests](../../tests/studio-wind-history.test.js) compare heights, speeds, spread, correlated velocities, airborne load and launch timing. The periodic bed and air together conserve mass within 10⁻⁷ kg through launch and settling. A flooded swale can coexist with exposed sand. Flooding part of the strip or adding plant shelter reduces load. In the test material 16 m/s lifts dry sand while saturated sand stays put. A 22 m/s gust can lift some wet grains.

## 5. Wind sea

**Resolved.** The old open-boundary test started with zero tracked crests and particles at 22 m/s. [WindSea](../../src/asset-studio/ocean.js) now surveys a fixed 64 m square on the exposed side of the coast. At breaking wind speeds it runs the same crest, spray and whitewater equations through arrival. The replay covers the longer of bubble and foam lifetimes plus two seconds for emission and flight. Each wind event has its own scatter sequence. An isolated spectrum protects shoreline deposits, existing foam history, user splashes and the running clock. Sea level, organic load and bed are held fixed over this short interval.

[Comparisons](../../tests/studio-wind-history.test.js) with 24 seconds at 120 Hz match individual crests, drops, particle ages and the following second of emissions across three seeds, different wind speeds and organic loads, including generated beach terrain. A dry bank produces no breakers. Wind switched on after a calm start builds waves from its actual onset.

## Preparation cost

Regional ecological preparation alone took 1.14–2.18 seconds on the local CPU in four isolated calls with different dates. The archive adds about 1.3 MiB to the island module. The work runs when the live coast is created. Looking around, changing detail and restoring the stored ecology do not reapply it.

One local CPU check used seed 2187, regional terrain, plant and obstacle shelter, and organic load 0.24. Over three runs, preparing airborne sand and wind breakers together took 0.19–0.32 s at 6.8 m/s and 0.50–0.71 s at 22 m/s. This times those two calls in isolation. The work runs once at generation, outside the frame loop. It includes terrain lookups that populate caches also used during live simulation.

## Scope

Only the five reproduced omissions above belong to this audit. The later [driftwood case](../ecology/HISTORY.md#driftwood-weathering) illustrates the rule. A newly felled tree, a player edit, an intentionally empty experiment or a tide that just changed can all be far from equilibrium. Preserve that history as well.
