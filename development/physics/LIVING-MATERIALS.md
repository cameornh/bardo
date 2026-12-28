# Materials in living bodies

[Physics and materials](BACKLOG.md#material-and-interaction-goals) · [Ecology](../ecology/BACKLOG.md) · [Animal movement](../generality/ANIMAL-MOTION.md)

The goal is to build a living thing from the same materials and joints available to someone building an object in the studio. Keep the inside simple. We need load paths, a source of control and a way for a part to lose that control. We can leave out organs and viscera.

## Working in Shell Island Beach

The [material records](../../src/asset-studio/organism-materials.js) go into the ordinary studio library. In the live beach, hover over a visible part to see its material. Change its color, roughness or metalness in **Material library / paint material**. The change applies across individuals. Color variations are relative to a reference sample in linear light, preserving individual markings, season and the effect of immersion on gold.

| Sample | Where to look |
| --- | --- |
| Feather | Body, down, wings, tail and head markings on sanderlings, Wilson’s plovers, royal terns, laughing gulls and American oystercatchers. |
| Bill | Both jaws, from the plover’s black bill to the oystercatcher’s orange one. |
| Glossy animal eye | Each bird’s eyes use the existing eye sample. |
| Scales | Exposed legs, ankles, toes and webbing. |
| Midnight hide | The body, limbs and nose cord of the Giltjaw. |
| Turquoise | The mosaic, raised features, pale and blue-green beads and tapered nose pendant. |
| Cinnabar | Both sockets, the thin gum line and the two red beads. The picker sees the whole mask, so it names both surfaces. The renderer resolves the boundary within the mask. |
| Gold | Pupils and teeth share the same finish. The plating has no resolved thickness yet. |
| Sargassum tissue | Living floating fronds. Gas volume varies independently of tissue density. |
| Sargassum seaweed wrack | Windrows, loose branches and fine fronds retain the parent pigment under a dry finish. |
| Seagrass wrack | Loose ribbons have a separate dry pigment and finish. The meadow still supplies a mixture of species. |

The [drift solver](../../src/asset-studio/pelagic-drift.js) uses the tissue density during the four days of local history and after arrival. Replacing the material at fixed tissue volume changes the mass an editor supplies. Existing fronds keep their gas, depth, orientation and horizontal positions at the edit. The next step solves their motion. In the local Chrome preview on an Intel Mac, seed 2187 had 0.0975 volumes of gas per tissue volume in the first tracer. For that tracer, changing 1,060 to 1,200 kg/m³ reversed fully submerged terminal slip from 5.4 cm/s upward to 5.8 cm/s downward. Undo restored the original value. The samples represent a regional stock. Editing their density changes flotation and contact weighting, without adding biomass to that stock.

The [checks](../../tests/studio-organism-materials.test.js) cover existing saves, capacity, historical scenes, live anatomy, hover and flotation. The first preview checks exposed a missing library in two standalone bird scenes. Those scenes keep their original colors. All 180 targeted checks and the production build passed. In the preview, changing the Giltjaw’s red lining to green affected both sockets and gums. Changing Feather to blue preserved the plovers’ breast bands and dark bills. These were temporary edits. Mechanical and thermal values describe bulk studio samples. Live animals still have body-level mass and strength. No part of their behavior depends on the chosen pigment.

## Shorebird surfaces

All five [shorebirds](../../tests/results/shell-island-field-guide/index.html) share the same four materials in the wild and in the editor. The [sculpt upgrade](../../src/asset-studio/shorebird-sculpts.js) compares the saved volumes, brush marks and finishes to the original templates. It skips modified strokes and finishes, and leaves the old bindings in place if the new materials do not fit. The old swatches stay available for earlier files and other species. Use plain names for visible materials. Bill retains the earlier tern bill properties. Scales represents the flexible outer layer of legs and feet. [Name checks](../../tests/studio-material-names.test.js) cover older files, edited finishes and custom names. Live birds retain their existing mass and movement.

Each colored stroke stores three linear reflectance fractions relative to the shared material. Painting a lighter breast and a dark hood can now use one substance. [Pigment checks](../../tests/studio-stroke-pigment.test.js) cover direct, cached and planar surface extraction, color edits, wear and part unions. [Bird checks](../../tests/studio-shorebird-materials.test.js) compare every default stroke to its old color, exercise undo and import conflicts, and check both jaws during a call.

The first hover trial reported Feather on exposed bills. Sorting by center depth let the head hide a nearer surface. The live picker now follows the pointer ray into the projected Gaussian and resolves the shaped head, bill and other bird parts on the CPU. Checks cover oblique views from both sides of adults and chicks, including a closer obstruction. Fine bristles, blended seams, subpixel parts and screen wobble can still shift the visible edge relative to the pick.

In Chrome on an Intel Mac, seed 551 at 0.05 m studio spacing, WebGPU and the CPU reference agreed on the winning stroke at all 157,072 grid points. The largest distance difference was about 2.4 × 10⁻⁷ m. CPU surface extraction yielded the same material and linear color at all 7,823 samples. In the preview a temporary change to Bill affected only the bills of both oystercatchers. Undoing a Feather edit on an imported plover restored its original palette. All five guide portraits were recaptured. All 255 targeted checks and the production build passed.

## Stranded plant material

Compare [floating Sargassum](../../tests/results/shell-island-field-guide/floating-sargassum.webp) with [the strandline](../../tests/results/shell-island-field-guide/sargassum-wrack.webp). The live renderer multiplies the tissue and dry color changes in linear light. The dry sample controls metalness and shifts each lobe's roughness relative to its original finish. This preserves differences between the matted center, exposed leaves and fine branches. In the local Chrome preview, changing the tissue to blue changed the bank and its fronds. The seagrass kept its own tint and the set of branches stayed fixed.

The [two bulk materials](../../src/asset-studio/wrack-materials.js) retain separate density, moisture, energy and burn rate values. Their reference densities are 420 kg/m³ for stranded Sargassum and 360 kg/m³ for seagrass. The existing fire solver handles heat, oxygen, gases and char. The [shore account](../ecology/TRANSFERS.md#wrack-on-the-beach) removes the fuel mass that leaves the solid at the current location. A cut divides the remaining parcel, and cooling, submerging or rereading a charred piece cannot spend the same loss twice.

The [checks](../../tests/studio-wrack-sources.test.js) use a generated bank, fine branches and a loose grass blade. They exercise pickup, delivery, food depletion, heat, immersion, local color changes and missing library records. The drift field and strandline sample the same regional supply. They do not identify an individual floating branch with a particular dry one. Drying is a change of bulk material at stranding. Water, salt and occupied volume through that transition still need a physical model. The food budget does not yet distinguish char digestibility.

## Next work

1. **Inventory the remaining materials.** Trace each seagrass species through torn blades and dry ribbons. Follow every visible surface and structural part, including procedural details, loose matter, nonliving objects and remains. Give each substance a stable ID and property record. Keep a pigment or finish variation on the part when the underlying material is the same. Convert the old sculpt swatches using their actual use on the part. Preserve unrelated uses, edited values and old files. Track unassigned parts automatically.
2. **Give each component a physical extent.** Start from the existing [joints](../../src/asset-studio/physics-data.js), [hinges](../../src/asset-studio/painted-hinges.js) and [joint loads](../../src/asset-studio/joint-load.js). Store occupied volumes, material proportions, anchors and contacts in simulation state. Count overlapping material once. Derive mass, inertia, displacement and failure from those volumes. Use the same parts for picking, damage, rendering, growth, shedding and decay. Try a heavy inlay and the same shape in light tissue. Visual detail and camera movement must leave the result unchanged.
3. **Spirit provides motion.** Put translucent white fibers between internal anchors across a joint. Vary their rest lengths to contract or extend along the fiber axis. Load depends on strain, shortening speed, cross section and surviving connections. Apply equal and opposite forces at the two anchors. Charge work to available energy and account for dissipation. Compare a free joint, a restrained joint, an anchor on the pivot and an off-axis anchor. A free body can change pose. Net thrust needs an external reaction from contact, water or air.
4. **Soul provides life and intent.** The proposed core is a small white sphere scaled to the organism, typically in the chest or root crown. Try a protected growing region for plants without a central root. Let the core own vitality, perception and commands to connected Spirit. A rooted plant can remain alive with no motor fibers. Let existing animal decisions request effort. A right-click inspector could show vitality, connected fibers and requested effort. Darken the sphere toward black as vitality fails. Its color reports the same state that governs death and decay.
5. **Make injury local.** Recompute connected paths after a cut or failed bond. A damaged fiber loses capacity according to the section that remains. Losing the last path to a core stops active effort in that part. A detached limb keeps its mass, linear and angular momentum, passive hinges, collisions and buoyancy. Test the other limb, partial cuts, reattachment and core loss. Transfer material into remains exactly once. Decide how multiple cores, grafts, dormancy and plant cuttings work before enabling them.
6. **Prove the same rules apply to constructed objects.** First compare a two-link assembly with an intact core and fiber against the same assembly missing either, or with the fiber cut. Repeat with a living limb and a rooted plant. Preserve the state through grabs, travel, save and restore. Sample initial ages, wear, vitality, stored energy and prior injuries together from ongoing histories. Compare new and advanced worlds at matching seasons and conditions.

Soul and Spirit are proposed names. Their mechanics, inspection and rendering remain open.
