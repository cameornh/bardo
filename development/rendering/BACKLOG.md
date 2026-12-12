# Rendering and optics backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Compare progressive Gaussian cuts during camera motion with wind physics running. Extend the 48-pixel crown checks to more viewing distances, especially broadside panicgrass and the gaps between oak branches. Profile GPU color patch union at full resolution during travel. Check patch stability across the color tolerance and brush-stroke stability on moving animals and layered transparency. Check highlight clipping at the 3× bounce default and 50× maximum. Compare moving silhouettes through waves as animals surface.

Compare full and reduced silhouettes, area and color at identical poses and distances. Extend the checks across seasons, viewing angles, props and wildlife. Measure cold streaming after rapid camera jumps, especially the time until the remote canopy covers the terrain. Check bay-side speckling at high altitude. Keep optical volumes and swept curves on their specialized paths until measured.

## Evidence

- [Visual comparisons and optical experiments](HISTORY.md)

## Frosted glass

Queued December 9 for live studio materials. Preserve the rough glass in snapshot 08 as a comparison. Give the two interfaces independent roughness and keep tint and absorption separate. Sample a distribution of surface normals for both reflected and transmitted rays. A printed shape touching the glass should stay legible and soften as its distance behind the pane increases. Compare the same pane at grazing angles, in mirrors and in its projected pool of light. Check the clear limit, total internal reflection, energy balance and temporal stability.

## Spectral rendering study

The December 9 references suggest an isolated comparison before any live renderer change. [Video and papers](SOURCES.md#2026-12-09). Keep the Gaussian surface strokes. Use the same closed boundaries and material response for rays from the light and camera. Snapshot 09 already separates these passes with three RGB indices and an irradiance atlas. The studio uses a scalar index and bounded focus estimates. Leave both snapshots intact.

1. Start with a white beam, rotating glass prism, floor and mirror. Compare the current RGB approximation, sampled wavelengths and a dense CPU reference. Check order, angle, total flux, beam width and the reflected image of the same floor deposit. A narrow spectral line should stay a single line. Add scattering in the air separately.
2. Stress with faceted crystals, then a thin glass stem, liquid and dyed vase. Track the medium on each side, absorption over distance, internal reflections and occlusion. Deposit finite light footprints on actual receivers with surface normals and depth to prevent leaks. Reuse that lighting when a mirror ray sees the receiver.
3. Test the butterfly with a baked directional spectral response attached to the local wing frame. Test the carved object with oriented diffraction at 1.6 and 0.8 µm groove spacing. Compare rotation under fixed light with moving light under fixed view. Neither requires resolving individual grooves as geometry.
4. Keep the extra light pass idle for ordinary scenes. Budget rays by intercepted power and visible contribution. Validate camera motion, moving emitters, offscreen contributors, stale history and flicker. Report GPU time, full-scene FPS, physics speed and memory on both machine profiles with and without the experiment. Separate raw, accumulated and reconstructed images.

Related requests include [rainbows and lightning](../environment/BACKLOG.md#rainbows) and [fire lighting](../physics/BACKLOG.md#fire).
