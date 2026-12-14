# Environment, ocean and sky backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Compare simulated low-cloud bases and post-storm ice persistence with Panhandle observations. Check distant cloud frequency across seeds, accelerated storm cost and whether distant rain shafts agree with local weather. Check thin upper decks at grazing angles and compare shaft contrast across seeds against IMG_9448. Compare the twilight cloud transition while crossing an upper deck in a fast-moving front. Recheck the underwater fade during storms and blooms. Check spray visibility as the wind turns through a hurricane eyewall.

Keep sky, tidal phase, wet sand, water lighting and atmospheric extinction consistent. Compare calm and storm conditions from shore, underwater and at altitude. Coordinate shoreline transport with [physics](../physics/BACKLOG.md) and habitat effects with [ecology](../ecology/BACKLOG.md).

## Regional beach terrain

The two December 13 references guide new live beach surveys. The existing profile already contained one submerged bar, a foreshore, foredune blowouts, interdune ponds, interior ridges and an open back bay. The wrack generator already stranded a fresh line and a higher line. New surveys give the berm a local crest and a broad dry terrace. Two submerged ridges, intervening troughs and finite inner lagoons now have relief on the collision bed. Low sills and marsh flats separate the lagoon ends from the open bay. The seeded profile travels with exported worlds and wildlife workers.

The berm crest lies roughly 6–13 m from the mean shoreline. The dry terrace gains roughly 12–42 m depending on seed and position. Dune relief varies independently. Lagoon lengths are finite in the alongshore direction, with a designed depression footprint of roughly 115–610 m before local ridges and sea level determine which part floods. These are design ranges for this scene. For seed 2187 at the opening transect, the foredune crest moved from 33.5 to 65 m inland. Two earlier waterlines run about 24 and 46 m inland there. Sand relief and mineral/organic streaks follow them. The loose debris can be picked up, and pioneer establishment is patchiest on the exposed terrace.

The [before and after beach frames](beach-profile-comparison.webp) use seed 2187, one world-space camera relative to the mean shoreline, solar hour 13.5, cloud cover 0.18 and 160% LOD. Across 2,688 regional points on three seeds, WebGL 2 and CPU elevation differed by at most 0.32 mm on the Radeon Pro 560X. The largest absolute difference in the eight sampled coastal fields was 0.00092. Of 62 focused tests, 61 passed. The existing deposits test also fails on the parent commit because it counts only unanchored ledges. Both checkouts produced the same 40 wrack mats, 62 hardbottom items and identical primitive centers over its 54 legacy tiles.

Use **Former strandlines and pioneer grass** or **Back-barrier lagoon** in the live transect menu. Compare same-seed elevations through the [regional survey checks](../../tests/studio-regional-coast.test.js). Historical waterlines initialize the generated bed. Active swash transport and editable sand continue to operate on top. Fresh live beaches now include sediment cores, a channel from the Gulf to the bay with shoals at both ends, and washover fans behind dune saddles. Flood and ebb reverse the channel current. The live tide, wind setup, air pressure and wave runup can set a new storm high-water mark. Its sand sheet persists when the tide falls and the world export carries that record. Hover over the ground to read its layers or excavate to expose peat and mud. Layer thicknesses and current speed are procedural estimates. [Regional sources](SOURCES.md#2026-12-14)

In the live seed 2187 storm check, the bed 22 m behind the saddle rose from 0.308 to 1.495 m. Returning to calm water left it at 1.495 m. Across 7,020 points on three seeds and two storm peaks, CPU and WebGL elevations agreed within 3.5 mm and the largest salinity difference was 0.00102 on the normalized scale (Intel UHD 630, Metal). The plant worker now receives the same surveyed profile and storm record as near plants. Horizon ground color also follows the widened vegetation belts. The same beach was inspected at 200% LOD with the camera 27, 100 and 320 m up the coast from one target. [Live scene comparisons](barrier-transects.webp) · [Numerical checks](../../tests/studio-barrier-processes.test.js)

Remaining work includes mobile inlets, cumulative sediment transport for repeated storms below the record, erosion of older peat and mud, material-specific behavior of excavated sediment, and comparison against repeated surveys and measured cores.

## Evidence

- [Coastal processes and visual checks](HISTORY.md)
- [Standing-wave cloud and clear-air control](../../tests/studio-lenticular-cloud.html) exercise the December 12 photograph. Compare the depth of the blue sky and the finest sunlit filaments. A regional wave trigger needs upper-air or local occurrence evidence.


## Retained directions

- **Rain/condensation:** beads on objects/boulders only, never sand/player/water; remove beads on submersion. Rain water may collect on those hard receivers or enter water directly, not generate rolling blobs on sand. Preserve small round beads, reduced opacity, glass/water tint, object-surface impacts, airborne lingering mist, rain-only horizontal wrapping, and prompt start/stop response.
- **Sea foam:** organic-load dependent (none in clean water), yellower with more organics, bounded persistent patches/filaments concentrated at and ahead of the shore, advected by waves and stranded on retreating water. Do not turn the surface into a uniform white carpet.

- **Sky/lighting:** independent solar and lunar controls, phase/tide behavior, star visibility through exposure without excessive moon suppression, straight Milky Way, stationary star centers with stronger subtle twinkle on smaller stars. Direct-light control affects moonlight too. Maintain underwater scattering and avoid horizon illumination artifacts/global flashes.
- Shell Island's distant dunes now shimmer with the warm air along the sightline. Sunlit sand, cooler water and local heat sources contribute to the optical effect. The live Sand Lab uses the same path integral with its air-temperature field to vary the real grazing-ray sampling budget. The Edge mirage slider still disables it at zero. The [thermal mirage check](../../tests/thermal-mirage.html) compares fixed and moved viewpoints, cold and hot air, nearby geometry and actual ray hits.

## Rainbows

Shell Island evaluates primary and reversed secondary bows in illuminated rain and marine spray, a broader fogbow in fine mist, liquid-cloud coronas and irisation, and a 22° halo in ice cloud. The [spectral optics bench](../../tests/studio-spectral-optics.html) exposes the individual conditions. Its coastal check uses the production sky shader. In a 512 × 128 view, rain changed 1,694 pixels in the primary range and 2,094 in the secondary range. With the direct beam disabled, rain changed zero pixels in that comparison. [Atmospheric optics sources](SOURCES.md#2026-12-12).

The [photometeor gallery](../../tests/studio-photometeors.html) pairs all 15 entries with actual live Shell Island Beach frames, three credited visual references each, a research paper and reproducible camera and weather settings. Liquid and ice layers can be compared under the same Moon, and a view above the cloud tops isolates the antisolar glory. The volcanic aerosol control defaults to zero. A 512-sample WebGL readback of the glory and aerosol responses agreed with a 384-wavelength CPU reference to within one 8-bit level per channel. The inferior mirage is a near-water solar image approximation. The presets demonstrate viewing conditions; the local occurrence rates and absolute brightness have not been calibrated.

The gallery now includes a later red sunset and an offshore return view for the inferior mirage. The green-flash view uses a −2.15 EV exposure at last contact. Crepuscular shafts use angular integration through the simulated cloud openings and marine haze. Check their contrast as cloud cover and sun elevation change. The live heat finish uses the air column in front of each pixel, with painterly strength up to 60%, brush width up to 10 CSS pixels and additional patch union radius up to 2.5 CSS pixels. Live sampling mirage gain is 5×. In a WebGL 2 readback, all 12 foreground, hot-column and reverse-direction samples matched the rounded CPU reference. In the ray study, the shaft pass brightened 3,198 and darkened 1,143 of 7,772 sunward samples by more than 10%, with zero change in transmission.

Next, compare discontinuous bows while crossing spatially resolved rain shafts and terrain shadows. Calibrate angular intensity and droplet-size distributions against observations, including supernumerary arcs. The current lookup approximates scattering and samples local weather and cloud illumination.

## Lightning

Queued December 9. Compare Florida measurements and high-speed footage with the existing strike model. Separate in-cloud flashes from ground strikes. Model branching leader growth, attachment, bright return strokes along connected channels, repeated strokes with measured interval and count distributions, and occasional continuing current. Document which parameters are measured and which remain approximations.

Drive cloud illumination, dynamic shadows, water reflections, air and contact heating, ignition and delayed thunder from the same timed channel history. Integrate brief pulses over the frame exposure. Preserve one energy account across repeated strokes. Test an obscured offshore storm, a nearby dry strike and a soaked target at several frame rates. Check flash timing, brightness falloff, thunder delay and [fire response](../physics/BACKLOG.md#fire) against [references](SOURCES.md#2026-12-09).
