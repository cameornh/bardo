# Development backlog

Start with the requested track. Each has its own next step, evidence and chronological source list. A switch of topic leaves the other queues in place. The [research index](development/SOURCES.md) covers all seven tracks.

| Track | Where to resume | Research |
| --- | --- | --- |
| [Ecology](development/ecology/BACKLOG.md) | **Item 14 is active.** Trace sand field crickets through egg and nymph survival, feeding on dune vegetation, predator withdrawals and nutrient returns. Check shelter, flooding, local food exhaustion, calling and saved colonies. The squid transect can jump to a natural passage for live observation. | [Sources](development/ecology/SOURCES.md) |
| [Rendering and optics](development/rendering/BACKLOG.md) | Compare progressive Gaussian cuts during camera motion with wind physics running. Extend the 48-pixel crown checks to more viewing distances, especially broadside panicgrass and the gaps between oak branches. Profile GPU color patch union at full resolution during travel. Check patch stability across the color tolerance and brush-stroke stability on moving animals and layered transparency. Check highlight clipping at the 3× bounce default and 50× maximum. Compare moving silhouettes through waves as animals surface. Use the orbitable spectral bench and photographic gallery for angular checks. Compare the live studio finishes with beetle cuticle, pen shell nacre and squid mantle patches under moving light. Check the visibility of fine shoal grass and sea whip polyps across lighting conditions. Extend the prism to nested media and offscreen receivers. | [Sources](development/rendering/SOURCES.md) |
| [Physics and materials](development/physics/BACKLOG.md) | Design a camera-independent simulation LOD experiment for repeating machinery and transported material. | [Sources](development/physics/SOURCES.md) |
| [Environment, ocean and sky](development/environment/BACKLOG.md) | Compare simulated low-cloud bases and post-storm ice persistence with Panhandle observations. Use the standing-wave cloud study to check stratified silhouettes and edge erosion. Check distant cloud frequency across seeds, accelerated storm cost and whether distant rain shafts agree with local weather. Check thin upper decks at grazing angles and compare shaft contrast across seeds against IMG_9448. Compare the twilight cloud transition while crossing an upper deck in a fast-moving front. Recheck the underwater fade during storms and blooms. Check spray visibility as the wind turns through a hurricane eyewall. Use the 17 beach views across 15 photometeors to check angular radii and contrast. Compare the solar and offshore land mirages across sea temperatures. Check partial rainbows while crossing broken showers. | [Sources](development/environment/SOURCES.md) |
| [Audio](development/audio/BACKLOG.md) | Check diffraction around corners and occlusion by terrain and coastal props, then late reverberation in arbitrary enclosed sculpts. | [Sources](development/audio/SOURCES.md) |
| [Studio and authoring](development/studio/BACKLOG.md) | Test editable sculpt histories beyond 512 marks with per-brick checkpoints and an editable tail. | [Sources](development/studio/SOURCES.md) |
| [Performance and native migration](development/performance/BACKLOG.md) | Wildlife decisions, feeding, half-hour recruitment and sector changes share a worker. At 200% LOD, track both the slowest frame intervals and half-second physics speed across the four views. Reduce wildlife tick and publication costs and dense vegetation rendering to reach 15–20 FPS with real-time physics. | [Sources](development/performance/SOURCES.md) |

## Switching tracks

- Read [project rules](AGENTS.md), then the selected backlog and only the evidence needed for the task. The table summarizes each handoff. The track owns the detailed queue.
- When stopping, update that handoff and its table row. Record the last verified result, remaining uncertainty and next check. Keep measurements and failed trials in the linked evidence files. Link cross-track work to one owner.
- Add references to the track’s source list when first used. Follow the [source guide](development/SOURCES.md) for chronology and duplicate checks. Keep historical scenes, tests and saved reports intact.
- The numbered [ecology shortlist](development/ecology/BACKLOG.md#shell-island-ecology-shortlist--active-in-order) and [migration sequence](development/performance/MIGRATION.md) have independent numbering. Earlier requests remain regression checks. Reopen them only when relevant.
- Record the machine, settings, measurements and report link. Retire superseded leads and retain useful negative results. Keep microbenchmarks distinct from full-scene FPS and simulation speed.

## Priority 0 — correctness and stability

- **Field/boundary invariants** — retain as release gates. Resting water and shore edges must stay stable; deposition/projection and surface corrections must not inject energy at walls. Track volume, divergence, momentum and CPU/GPU differences. Recheck carved contacts, oriented cups, player contacts and fallback after reset when changing transfer/topology.
- **Rendering regression pack** — extend existing fixtures with frozen-state image comparisons at silhouettes, glass over sand, underwater black glass/bubbles/condensation, lamps near the horizon, and camera motion. Test optical-layer order and scattering, not just “no shader error.” New particle culling must never use water/glass as opaque blockers or remove off-screen reflection contributors.

## Constraints and preferences to preserve

- Stability first: bounded workloads, sequential first-use compilation, one outstanding compute/frame job, finite timeouts, explicit CPU fallback. Do not ask the user to restart the machine or repeatedly run diagnostics we can run ourselves.
- Keep `main` and `codex/rtx-5070-ti-gpu` in feature parity. Machine policy may differ; experience and controls must not. Leave historical test implementations isolated and preserve saved terrain/clay.
- Cap presentation at 60 FPS; spend capacity on simulation speed and difficult views. At simulation speed 1, do not exceed 1.00× realtime.
- Use real covariance-projected Gaussians and SH environment response. Physics must not depend on the camera. World resolution is relative to the constant-size player; enlarging the beach adds cells, not larger cells. Boulders keep their size and spacing.
- The user likes sparse, noisy rendering and tolerates localized flicker. Avoid full-screen flicker, exposure flashes, abrupt LOD bands, or camera-driven simulation changes. Preserve the cohesive visual appearance.
- Generate natural environments at a plausible point in their ongoing cycles. A newly visited patch should already carry the history of its tide, waves and wind. Loading, watching and changing detail level must not drive physical settling.
- Keep controls functional. Let the user lead feature selection; suggestions below are optional, not authorization for unrelated feature work.
