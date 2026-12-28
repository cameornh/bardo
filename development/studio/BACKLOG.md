# Studio and authoring backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Repeat the [long sculpt checks](../../tests/studio-long-sculpt.html) and the [live vase edit](HISTORY.md#long-sculpts) on the Windows GPU. Compare the complete stroke, draw contention and memory at both spacings before changing the default for smaller sculpts. The Mac run passed through 4,096 marks per part.

Preserve recoverable authored operations, clay, terrain and saved libraries. For curves, follow up on direct handles, live attachments, torsion and fragment contacts. See the [authoring design](../../ASSET_STUDIO_PLAN.md) and [curve comparisons](../rendering/HISTORY.md).

## Evidence

- [Long sculpts, undo memory, readback, extraction and work plane visibility](HISTORY.md#long-sculpts)
- [Authoring and controls](HISTORY.md)


## Sculpting priorities

1. Measure growth on the low sides of the grid and edits that force coarser spacing. Moving the origin or changing spacing currently requires a full replay. Preserve the exact field and material ordering. Check long smears alternating between several large parts.
2. Compare both machine profiles as above. Paint now reads back only overlapping GPU blocks. Check whether transferring the assembled field to the worker becomes expensive on the larger machine. Retain the incident cells across block edges when optimizing normals.
3. Explore artist-controlled fleck scale and density across viewing distances. Compare silhouette stability, directional response and frame time against the new per-material surface flecks. Stamp, Smear, first-contact drawing plane and replicated brush previews now have live editor coverage. [Dreams sculpt tools](https://docs.indreams.me/en/create/resources/edit-mode-guide/sculpt/tools) · [Media Molecule's rendering talk](https://advances.realtimerendering.com/s2015/AlexEvans_SIGGRAPH-2015-sml.pdf)

## Material editing

The live studio offers an Iridescent materials group in the material and brush pickers and editable soap bubble, gasoline sheen and baroque pearl assets. Coatings follow placed material and smooth part joins. Library round trips retain existing swatches, objects and placements.

- The studio separates saved material coefficients from transient field state. Future beach integration should measure parity against the studio fixtures before applying the same material reactions there. Use the [construction tests](../physics/CONSTRUCTION.md) to separate what a player can make by hand from what a supplied joint, heat brush or sample enables in the editor.

## Original editor priorities

Check current coverage before reopening these design goals.

1. Validate daily sculpt/paint/keyframe workflow with the user's assets. Improve surface smoothing/coverage, small-feature resolution and selection as needed; add mirror/symmetry, pressure/strength and a smooth brush.
2. Collection export, thumbnails, categories/tags, provenance, file migration tests and repo promotion tooling. Keep browser and disk recovery transparent.
3. Refine the bounded collision proxies now used in the studio (exact primitives and greedy occupied boxes for CSG), then apply the same material definitions to the existing sandbox. Add collision visualization, smaller-feature error control and granular/wet material coupling. No replacement of working beach features without parity checks.
4. Extend the bounded sculpt history and the single active field per backend. Measure demand-loaded library caches and GPU instance transforms. Keep the original operations recoverable beyond the current 4,096 marks and 8 MiB library budget.
5. Reusable force clips, optional inverse-dynamics authoring from pose guides, joint limits/breakage, quaternion rig editing, bones/skin weights and deformation cages. Preserve local pivots and covariance transforms under deformation.
6. Native wgpu studio integration and portable renderer, using the same authoring schema and controls.
7. Resolve progressive melt fronts within one homogeneous region and solidification of load-bearing deposits. Extend spatial heat transport to ordinary scoops and grains. Calibrate material responses against measurements and profile larger connected circuits.
