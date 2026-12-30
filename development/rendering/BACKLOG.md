# Rendering and optics backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

[Distant vegetation in wind](HISTORY.md#distant-vegetation-in-wind) now preserves the ground area of spreading plants across three sampling scales. The [before](../../tests/results/gaussian-lod/canopy-before.png) and [after](../../tests/results/gaussian-lod/canopy-after.png) views isolate the streaks over the beach. From 45 m above the coast, check horizontal banding where water and marsh meet during travel. Compare terrain and water with the distant stands hidden to separate their contributions.

[Screen-space vertex wobble](HISTORY.md#screen-space-vertex-wobble) passed the projection, stationary view, reset and picking checks. The live default is 100% at 280 rows. The [flat floor check](../../tests/studio-floor-projection.js) passed at all four tested grid heights. The field guide explicitly selects zero for reference captures. At 60–120 rows, compare fine foliage and overlapping edges in a fast pan on the Windows GPU against the same view at 280 rows. Watch for gaps wider than one grid cell.

[Carved turquoise pillars](HISTORY.md#carved-turquoise-pillars) share one stone surface across relief, shadow, picking and mass. The first offshore group now streams in the background. Check forced immediate contact while work is pending and compare fine feather edges across distance changes. Keep the physical sections independent of display detail.

[Diffuse bounce](HISTORY.md#diffuse-bounce) spread light from the cowl slug onto the sand without repeating the face in the feeding test. Check grazing light at high gain as a source crosses the edge of the view, and compare partial occlusion to the full blocker control.

[Coquina and algal turf](HISTORY.md#coquina-and-algal-turf) include nearly buried beds, taller seaward shelves and pluckable wine-red and olive tufts. Keep the sparse placement and check small pan edges at grazing angles, including the transition to distant shelves.

[Surf, spray and edge smoothing](HISTORY.md#surf-spray-and-edge-smoothing) records the matched beach views, wet grain check and costs of three optional filters. Check fine branch motion and storm spray at the target display resolution before picking a default.

[Driftwood joints](HISTORY.md#2026-12-18--driftwood-joints) now blend within each piece. Check dense root forks viewed end-on and their shadows as the log rolls. The surface uses up to eight neighbors per ray and the shadow still follows the individual sections.

[Animal surfaces and sponge canals](HISTORY.md#2026-12-18--animal-surfaces-and-sponge-canals) now preserve openings and blend compatible parts at the displayed detail. Check multi-way joints, grazing views inside adjacent canals, and the match to the contact and shadow shapes when tilted.

[Placed sand and loose finds](HISTORY.md#2026-12-18--sand-and-strandline-contact) now use the live sediment shader and local display contacts. Compare wet and dry faces of a single connected pile as it erodes. Current wetness is one volume-weighted value per pile. Check grounding at oblique angles when a large mat drapes across an edited ledge.

The [coquina check](HISTORY.md#2026-12-18--coquina-at-distance) now includes the color pass and the transition beyond nearby prop tiles. Check partly buried beds at grazing angles on other seeds, especially where the terrain simplifies under them. Compare long trunks at the last visible distance before extending the range of moving objects.

The [72 fixed views](../../tests/studio-lod-silhouette.test.js) now check four sizes and three angles. [Compare the silhouettes](../../tests/results/gaussian-lod/comparison.png). Next check remaining clumps in palmetto fans, thin sea oat tips and seasonal layers during wind and camera motion. Profile GPU color patch union at full resolution during travel. Check patch stability across the color tolerance and brush-stroke stability on moving animals and layered transparency. Check highlight clipping at the 3× bounce default and 50× maximum. Compare moving silhouettes through waves as animals surface.

Extend the CPU mask comparison to GPU color and alpha at matching poses. Check seasonal growth, steep downward views, moving props and wildlife, including the final handoff to one Gaussian. Measure cold streaming after rapid camera jumps, especially the time until the remote canopy covers the terrain. Check bay-side speckling at high altitude. Keep optical volumes and swept curves on their specialized paths until measured.

## Evidence

- [Sand ridge seams, before and after views and GPU coverage checks](HISTORY.md#sand-ridge-seams)

- [Connected Gaussian silhouettes, fixed-view scores and live playback](HISTORY.md#2026-12-18--connected-gaussian-silhouettes)
- [Beach transect captures of shoal grass, turtle grass, sea whip and the Gulf tiger beetle](../../tests/results/coastal-species/shell-island.webp). Check unresolved blades and the legibility of fully extended sea whip polyps across additional lighting conditions.
- [Visual comparisons and optical experiments](HISTORY.md)

## Translucent materials

The [shared transport model](../../src/asset-studio/volume-transport.js) runs in WebGL 2 on folded tissue and analytic translucent solids in the live studio. The CPU reference evaluates one wavelength band at a time. Both solve opposite diffuse fluxes through the occupied path, using half the reduced scattering coefficient for direction reversal. They separate unscattered light, account for repeated interface returns and leave absorbed energy out of the image. This is a rendering calculation, with no heat or propulsion feedback. The studio derives neutral loss from one-metre opacity in addition to material absorption, scattering and tint. Historical bench sessions keep their earlier material path.

The [fold tracer](../../src/asset-studio/night-life/sea-surface.js) bends the ray at each crossing and follows total internal reflections. It stops at the first opaque depth along the original view, at seven optical depths or after 80 adaptive steps. The two-stream calculation treats all occupied intervals as one uniform slab, using the first pigment, accumulated interface losses and lighting at both ends. [Background sampling](../../src/asset-studio/night-life/wall-light.js) uses three depth lookups in a copy of the opaque view. When no reliable sample exists it retains the unshifted scene. Overlapping transparent layers, hidden or offscreen objects, lateral diffusion and precise paths inside rough solids remain approximations. Thin pigment patches without a closed volume, such as the brief squid's mantle, retain their previous surface model.

The [dwarf sea hare](../ecology/FOOD-WEB-CHECKS.md#dwarf-sea-hare-surface) uses a wet surface with a narrow reflection lobe for direct sun and the camera lamp. The shared [shadow pass](../../src/asset-studio/night-life/wall-shadow.js) traces the posed volumes of the hare, dusk cup and mourning bell in the orthographic sunlight maps. Each depth texel records the first surface when the tissue attenuates at least half the direct beam. The filter softens the contour. This approximation omits colored transmission and scattered light in the cast shadow.

On December 27, [numerical checks](../../tests/studio-volume-transport.test.js) covered conservation, index matching, a tilted interface, thickness and total reflection. Run `import('/tests/studio-volume-transport.js').then(m=>m.checkVolumeTransport())` in the local preview. Across 72 cases on Chrome WebGL 2 the maximum absolute difference from the CPU was 0.00196 or less in an 8-bit target. The same test checks a stopped ray, stronger deflection in air than water and repeated normals within individual mosaic pieces. Changing scattering from 0.004 to 6 m⁻¹ or index from 1.52 to 1.01 on the live bench changed the lens image. Restoring the original settings reproduced it within three byte levels per channel.

## Frosted glass

Queued December 9 for live studio materials. Preserve the rough glass in snapshot 08 as a comparison. Give the two interfaces independent roughness and keep tint and absorption separate. Sample a distribution of surface normals for both reflected and transmitted rays. A printed shape touching the glass should stay legible and soften as its distance behind the pane increases. Compare the same pane at grazing angles, in mirrors and in its projected pool of light. Check the clear limit, total internal reflection, energy balance and temporal stability.

## Spectral rendering study

The [sweat bee comparison](../ecology/FOOD-WEB-CHECKS.md#sweat-bee-shell-and-flight) uses a new editable finish. Six pairs of transparent quarter-wave layers have estimated indices 1.50 and 1.74, about 93 and 80 nm thick at the nominal 555 nm peak. The CPU multiplies transfer matrices for both polarizations. The fragment shader evaluates the same periodic stack with a trace recurrence at 20 wavelengths. The air interface adds incoherent reflection. GGX weights the direct sources and a roughness blend of spherical harmonic samples approximates the environment. This models local reflection, with no full spectral reconstruction of scene lights or lateral transport between pores.

For 287 combinations of incidence cosine (0 to 1) and thickness (0.85 to 1.15×), WebGL2 on Intel UHD 630 via ANGLE Metal differed from the CPU by at most 0.00044 in linear RGB using a floating-point target. The [numerical controls](../../tests/studio-layered-cuticle.test.js) cover a 1 nm reference, disappearance of interference at matched indices or zero thickness, and a peak shift from 555 nm at normal incidence to 468 nm at 60°. These are predictions of the model. Measurements for the bee would be needed to calibrate the refractive indices and spacing.

The live beach and editable studio now use the bench finishes. The preview check covered two soap-film viewing angles, film over water, mixed-material smooth joins, tiger beetle cuticle, pen shell nacre and squid mantle reflectors. The bench GPU check differed from its CPU reference by at most 0.0029 in linear RGB. Biological reflectance and its variation within a population still need quantitative comparison against measured spectra.

The [spectral optics bench](../../tests/studio-spectral-optics.html) compares three RGB rays, 20 and 64 wavelengths, and a dense 340-wavelength CPU prism reference. The floor and its mirror image share the same world-space deposit. The live studio uses three representative wavelengths for dispersive polished glass and its ground caustic. Structural finishes use 20 wavelengths for films, multilayers and oriented grooves. The beach tiger beetle uses the same material response. [Optical references](SOURCES.md#2026-12-12).

The local WebGL2 check compared 24 angle/material samples with the CPU and found a maximum linear RGB difference of 0.00192. Four prism receiver comparisons differed by at most 0.00294. The numerical suite checks Abbe dispersion, spectral ordering, finite receiver power and a monochromatic line. The controlled thin-film and multilayer parameters represent classes of materials. Species-specific calibration and a measured response for each specimen remain open.

The bench has independent orbit, zoom and fixed lighting. Its pāua specimen uses a photo-derived outline, substrate and relative layer-spacing map. The coating recomputes colour by wavelength as the view changes. A single photograph cannot uniquely recover physical thickness. Use the measured angular spectra in the source list for quantitative calibration. The studio uses the same multilayer response with a procedural growth pattern for arbitrary surfaces.

1. Extend the prism and mirror check to complex faceted crystals, thin stems and nested dyed liquids. Track the medium at each boundary, wavelength-dependent absorption, repeated internal reflections and offscreen receiver occlusion. Check finite footprints on arbitrary receiving surfaces.
2. Compare the wing and grating against measured angular spectra under rotated specimens and moving lights. Verify structural response in offscreen reflection and transmitted views of other coated surfaces.
3. Measure the cost of coated surfaces and dispersive glass on both machine profiles, with and without moving emitters, including full-scene FPS, physics speed and GPU time. Check stale deposits and the texture-unit warning seen on the local beach preview.

Related requests include [rainbows and lightning](../environment/BACKLOG.md#rainbows) and [fire lighting](../physics/BACKLOG.md#fire).
