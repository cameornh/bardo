# An ongoing world

[Finding 17](BACKLOG.md#an-ongoing-world) · [Project rule](../../AGENTS.md#an-ongoing-world) · [Probe](../../tools/asset-studio/history-audit.mjs)

A viewer arriving at the same time of year, tide and weather should see a plausible sample of the same world whether the area just loaded or has been running for days. A dry start makes sense at the onset of a shower. It needs an explanation in a long-standing storm. Compare loads, ages, fluxes and relationships between systems, including live entities and dormant regions. An average can be right even if every animal has the same age or every wave breaks together.

## Reproduction

Run `node tools/asset-studio/history-audit.mjs` from the repository root. For an earlier checkout, run the same script by absolute path with that checkout as the working directory and dependencies available. The script imports from the working directory. It measures differences without making the old values passing requirements.

The comparisons below used seed 2187 on the [audit baseline](https://github.com/cameornh/bardo/tree/c887efd) and on the live branch at `90b3383` with the timber changes. These are isolated subsystem probes with prescribed boundaries, independent of rendering. They screen for missing histories. A final check should sample several seeds in the coupled beach, compare the full distributions and measure the first seconds after handoff. Keep a separate control for a real change of boundary conditions.

## 1. Ecological tide phase

Both revisions gave the same results in metres. The first live step is 0.001 ecological hours.

| Clock | After generation | First step | Gulf boundary at requested phase |
| --- | ---: | ---: | ---: |
| Date and solar hour | 0.0847 | 0.3708 | 0.3708 |
| Explicit lunar hour | 0.0864 | 0.3708 | 0.3708 |

The [four-day initialization](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/coastal-ecology.js#L223-L231) dates each past hour but [also applies elapsed time](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/coastal-ecology.js#L742-L750) and then resets the elapsed counter. An explicit lunar time also needs to be rewound with the solar date. Check the entire forcing path, including exposure and feeding during initialization, against a continuous dated run at high tide, low tide and year rollover. Recheck the populations below after this clock correction.

## 2. Succession and food supply

The [starting plant cover and marine stocks](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/coastal-ecology.js#L115-L171) already get four days of history. Repeat the preceding 24 hours under the same weather, ending each cycle at the requested solar and lunar phase. Compare the initial value with the range over days 31–60, using the engine's cover fractions and normalized stocks.

| Quantity | Audit start | Audit later | Current start | Current later |
| --- | ---: | ---: | ---: | ---: |
| Pioneer cover | 0.2181 | 0.1826–0.1980 | 0.2181 | 0.1819–0.1977 |
| Scrub cover | 0.2006 | 0.1964–0.1984 | 0.2006 | 0.1963–0.1984 |
| Bed worms | 1.0386 | 1.1142–1.1158 | 1.0439 | 1.1337–1.1412 |
| Hermit crab guild | 0.9293 | 0.9189–0.9200 | 0.9341 | 0.9255–0.9265 |
| Freshwater lens | 0.8570 | 0.8569 | 0.8570 | 0.8569 |

The lens and salinity already agree closely. Cutting annual precipitation from 1.55 to 0.30 m changes the lens to 0.4784 at both times. Pioneer cover still starts high and worms low. Compare several seasons and disturbance ages before choosing a remedy. Track litter, grazing, births, deaths and nutrient transfers together. A repeated day isolates drift but cannot establish the seasonal population distribution.

## 3. Surface and fuel water

At 12 °C, 2 m/s wind and sustained 30 mm/h rain, both versions yielded surface and fuel fractions of (0.0011, 0) after 0.1 s, (0.6657, 0.5776) after 60 s and (1, 0.9979) after 120 s. The dry control stayed at (0, 0). [Weather reset](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/coastal-weather.js#L190-L196) clears both stores before [fuel exchange](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/coastal-weather.js#L389-L390) begins. Compare rain onset, mature rain and clearing with the same recent storm history as soil and fuels. Check drainage, evaporation, ignition and budgets through the first live step.

## 4. Windblown sand

The [bed preparation](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/wind-sand.js#L29-L51) accounts for transport but leaves the airborne population empty. On a dry level plot at 22 m/s, both versions opened at zero and carried 71–84 grains during seconds 5–10. At zero wind they stayed at zero. Match heights, velocities, load and launch timing to the wind history. Debit the same [entrained material](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/wind-sand.js#L109-L122) from the bed. Include a wet control, shelter and a gust starting from calm.

## 5. Wind sea

The [sea starts with empty crest and spray lists](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/ocean.js#L119-L125). At the open boundary 100 m offshore and 22 m/s, both versions opened with zero tracked breakers and zero whitewater particles. Seconds 5–10 produced 0–5 breakers and 2–131 particles. At zero wind all stayed zero. An instant without a breaker is possible. Check the joint distribution of ages, suspended spray, foam and the [next emissions](https://github.com/cameornh/bardo/blob/c887efd/src/asset-studio/ocean.js#L425-L432) against the same preceding wave phases. Keep the existing spectral waves, shoreline break history and foam reconstruction separate from this missing population.

## Scope

Only the five reproduced omissions above belong to this audit. The later [driftwood case](../ecology/HISTORY.md#driftwood-weathering) illustrates the rule. A newly felled tree, a player edit, an intentionally empty experiment or a tide that just changed can all be far from equilibrium. Preserve that history as well.
