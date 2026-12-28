# Materials in living bodies

[Physics and materials](BACKLOG.md#material-and-interaction-goals) · [Ecology](../ecology/BACKLOG.md) · [Animal movement](../generality/ANIMAL-MOTION.md)

The goal is to build a living thing from the same materials and joints available to someone building an object in the studio. Keep the inside simple. We need load paths, a source of control and a way for a part to lose that control. We can leave out organs and viscera.

## Working in Shell Island Beach

The [material records](../../src/asset-studio/organism-materials.js) go into the ordinary studio library. In the live beach, hover over a visible part to see its material. Change its color, roughness or metalness in **Material library / paint material**. The change applies across individuals. Color variations are relative to a reference sample in linear light, preserving individual markings, season and the effect of immersion on gold.

| Sample | Where to look |
| --- | --- |
| Feather | Sanderling, Wilson’s plover, royal tern, laughing gull and American oystercatcher. The bill, eye and bare leg retain their own colors. |
| Midnight hide | The body and limbs of the Giltjaw. |
| Turquoise | The mosaic, including the raised features of the mask. |
| Burgundy lining | Both sockets and the thin gum line. The picker sees the whole mask, so it names both surfaces. The renderer resolves the boundary within the mask. |
| Gold | Pupils and teeth share the same finish. The plating has no resolved thickness yet. |
| Sargassum tissue | Living floating fronds. Gas volume varies independently of tissue density. |

The [drift solver](../../src/asset-studio/pelagic-drift.js) uses the tissue density during the four days of local history and after arrival. Replacing the material at fixed tissue volume changes the mass an editor supplies. Existing fronds keep their gas, depth, orientation and horizontal positions at the edit. The next step solves their motion. In the local Chrome preview on an Intel Mac, seed 2187 had 0.0975 volumes of gas per tissue volume in the first tracer. For that tracer, changing 1,060 to 1,200 kg/m³ reversed fully submerged terminal slip from 5.4 cm/s upward to 5.8 cm/s downward. Undo restored the original value. The samples represent a regional stock. Editing their density changes flotation and contact weighting, without adding biomass to that stock.

The [checks](../../tests/studio-organism-materials.test.js) cover existing saves, capacity, historical scenes, live anatomy, hover and flotation. The first preview checks exposed a missing library in two standalone bird scenes. Those scenes keep their original colors. All 180 targeted checks and the production build passed. In the preview, changing Burgundy lining to green affected both sockets and gums. Changing Feather to blue preserved the plovers’ breast bands and dark bills. These were temporary edits. Mechanical and thermal values describe bulk studio samples. Live animals still have body-level mass and strength. No part of their behavior depends on the chosen pigment. The old sculpted specimens still reference legacy color swatches, some of which also occur on unrelated objects.

## Next work

1. **Inventory the remaining materials.** Start with the unassigned bird parts and the plant that becomes wrack. Follow every visible surface and structural part, including procedural details, loose matter, nonliving objects and remains. Give each substance a stable ID and property record. Keep a pigment or finish variation on the part when the underlying material is the same. Convert the old sculpt swatches using their actual use on the part. Preserve unrelated uses, edited values and old files. Track unassigned parts automatically.
2. **Give each component a physical extent.** Start from the existing [joints](../../src/asset-studio/physics-data.js), [hinges](../../src/asset-studio/painted-hinges.js) and [joint loads](../../src/asset-studio/joint-load.js). Store occupied volumes, material proportions, anchors and contacts in simulation state. Count overlapping material once. Derive mass, inertia, displacement and failure from those volumes. Use the same parts for picking, damage, rendering, growth, shedding and decay. Try a heavy inlay and the same shape in light tissue. Visual detail and camera movement must leave the result unchanged.
3. **Spirit provides motion.** Put translucent white fibers between internal anchors across a joint. Vary their rest lengths to contract or extend along the fiber axis. Load depends on strain, shortening speed, cross section and surviving connections. Apply equal and opposite forces at the two anchors. Charge work to available energy and account for dissipation. Compare a free joint, a restrained joint, an anchor on the pivot and an off-axis anchor. A free body can change pose. Net thrust needs an external reaction from contact, water or air.
4. **Soul provides life and intent.** The proposed core is a small white sphere scaled to the organism, typically in the chest or root crown. Try a protected growing region for plants without a central root. Let the core own vitality, perception and commands to connected Spirit. A rooted plant can remain alive with no motor fibers. Let existing animal decisions request effort. A right-click inspector could show vitality, connected fibers and requested effort. Darken the sphere toward black as vitality fails. Its color reports the same state that governs death and decay.
5. **Make injury local.** Recompute connected paths after a cut or failed bond. A damaged fiber loses capacity according to the section that remains. Losing the last path to a core stops active effort in that part. A detached limb keeps its mass, linear and angular momentum, passive hinges, collisions and buoyancy. Test the other limb, partial cuts, reattachment and core loss. Transfer material into remains exactly once. Decide how multiple cores, grafts, dormancy and plant cuttings work before enabling them.
6. **Prove the same rules apply to constructed objects.** First compare a two-link assembly with an intact core and fiber against the same assembly missing either, or with the fiber cut. Repeat with a living limb and a rooted plant. Preserve the state through grabs, travel, save and restore. Sample initial ages, wear, vitality, stored energy and prior injuries together from ongoing histories. Compare new and advanced worlds at matching seasons and conditions.

Soul and Spirit are proposed names. Their mechanics, inspection and rendering remain open.
