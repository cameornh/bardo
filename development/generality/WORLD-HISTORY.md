# An ongoing world

[Finding 17](BACKLOG.md#an-ongoing-world) · [Project rule](../../AGENTS.md#an-ongoing-world) · [Probe](../../tools/asset-studio/history-audit.mjs)

A viewer arriving at the same time of year, tide and weather should see a plausible sample of the same world whether the area just loaded or has been running for days. A dry start makes sense at the onset of a shower. It needs an explanation in a long-standing storm. Compare loads, ages, fluxes and relationships between systems, including live entities and dormant regions. An average can be right even if every animal has the same age or every wave breaks together.

## Reproduction

The original [probe](../../tools/asset-studio/history-audit.mjs) used seed 2187 on [the audit revision](https://github.com/cameornh/bardo/tree/c887efd) and `90b3383`. It imports the checkout in the working directory. It still creates dry weather, bare wind and empty wave experiments directly. Those starts are useful controls. Only live beach generation supplies prior conditions.

Run from the repository root. The CPU tests compare arrival, the first live steps, longer runs and deliberate changes. The seasonal survey prints a separate table for each end date.

```sh
node tools/asset-studio/history-audit.mjs
node --test tests/studio-world-history.test.js tests/studio-wind-history.test.js
node tools/asset-studio/seasonal-history.mjs
```

## 1. Ecological tide phase

Both original revisions gave the same results in metres. The first live step is 0.001 ecological hours.

| Clock | After generation | First step | Gulf boundary at requested phase |
| --- | ---: | ---: | ---: |
| Date and solar hour | 0.0847 | 0.3708 | 0.3708 |
| Explicit lunar hour | 0.0864 | 0.3708 | 0.3708 |

**Resolved.** The [original warm-up](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/coastal-ecology.js#L223-L231) dated the past and also added elapsed hours. [The live food web](../../src/asset-studio/coastal-ecology.js) now rewinds both clocks by 96 hours and evaluates sunlight, feeding and exposure at the start and middle of each quarter hour. The lunar clock continues across New Year. A late survey of the original deposits still uses the water table at formation, even under a different live tide. The Gulf, ecosystem and exposed sand use the same local range of −0.65 to 1.85 m. The storm record retains the full prediction.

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

**Open.** After the clock correction, the repeating-day control still gave 0.2181 pioneer cover and 1.0474 bed worms initially, versus 0.1819–0.1977 and 1.1337–1.1412 over days 31–60. The lens was 0.8569 throughout. At 0.30 m annual precipitation the lens opened at 0.4783 and settled at 0.4784.

The [continuous seasonal comparison](../../tools/asset-studio/seasonal-history.mjs) advances dates and lunar hours together. Each row compares the same seed, end date and final four days of air temperature and wind. The third observation includes a day of 25 m/s onshore wind seven days earlier. The script also checks 34 days of history and a disturbance 30 days earlier. Each cell gives the four-day, 64-day and disturbed 64-day values in that order.

| Day / seed | Pioneer cover | Scrub cover | Bed worms | Hermit crab guild |
| --- | --- | --- | --- | --- |
| 12 / 2187 | .2184 / .1931 / .1630 | .2000 / .1979 / .1175 | .5220 / .6871 / .7428 | .8182 / .8102 / .8172 |
| 155 / 9031 | .2181 / .1842 / .1497 | .2006 / .1966 / .1069 | 1.0433 / 1.1354 / 1.1864 | .9386 / .9282 / .9307 |
| 295 / 504 | .2185 / .1817 / .1495 | .2005 / .1976 / .1108 | .8745 / .9817 / 1.0333 | .8634 / .8559 / .8591 |

Pioneer cover still starts high and worm stock low. A storm changes both along with scrub, attached algae and consumers. Recover the shared history of litter, grazing, births, mortality and nutrient transfers before sampling these together. The 64-day comparison alone cannot establish a stationary distribution.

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

One local CPU check used seed 2187, regional terrain, plant and obstacle shelter, and organic load 0.24. Over three runs, preparing airborne sand and wind breakers together took 0.19–0.32 s at 6.8 m/s and 0.50–0.71 s at 22 m/s. This times those two calls in isolation. The work runs once at generation, outside the frame loop. It includes terrain lookups that populate caches also used during live simulation.

## Scope

Only the five reproduced omissions above belong to this audit. The later [driftwood case](../ecology/HISTORY.md#driftwood-weathering) illustrates the rule. A newly felled tree, a player edit, an intentionally empty experiment or a tide that just changed can all be far from equilibrium. Preserve that history as well.
