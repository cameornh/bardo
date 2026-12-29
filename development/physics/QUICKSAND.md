# Quicksand on Shell Island Beach

[Physics and materials](BACKLOG.md) · [Tidal habitats](../environment/TIDAL-HABITATS.md#potential-quicksand-sites) · [References](SOURCES.md#2026-12-23)

Open the [low-tide flood shoal](http://127.0.0.1:5207/?scene=asset-studio&test=wetland&transect=quicksand&seed=2187&solarHour=16&dayOfYear=165) and enable **First person**. Stand still, then walk across the shallows. The lower-left readout shows the thickness of the loose layer, how much of the submerged grain weight the water supports, and how far you have sunk. In the live check the walker settled 20 cm and reached a 7 cm layer about four metres away. Try dropping a stone, then pulling it back out.

**Quicksand · flood shoal** in the transect list searches the generated inlet for exposed deposits. It can come up empty. The link sets the seed and starting time. The tide, groundwater and plant cover determine conditions during play.

## When sand gives way

1. The coast supplies a thickness of young shoal and overwash deposits after scour. Digging subtracts from this layer and loose fill adds to it. A firm base limits penetration.
2. The inland water table, outside water level and bed elevation set the upward pressure difference. Divide by drainage length to compare the seepage force per volume with submerged grain weight. At the critical gradient, the grains lose effective weight. A high outside water level can restore support even in fully saturated sand.
3. Loading or shearing loose, saturated grains raises local pore pressure. Dense grains can dilate and reduce it. The CPU distributes changes in load over the contact area on a sparse 12.5 cm world grid shared by contacts. Pressure decays exponentially with the first vertical drainage time, L²/(π²D), where D depends on permeability, water viscosity and compressibility. A steady load supplies no repeated pulse.
4. The [contact law](../../src/asset-studio/island-shore/pore-stress.js) balances weight, buoyancy, frictional bearing capacity, side shear and drag. Nearby rooted plants reinforce the upper layer, with an estimated 14 cm decay length. Pulling out requires pore water to refill the space. Lower permeability increases resistance. At rest, changing support can wake timber and let one end settle.
5. [Displaced volume](../../src/asset-studio/island-shore/sand-bearing.js) raises an annular surface around each immersed footprint. The integral of the rim equals the immersed volume. Removal allows the bed to refill. On the 37.5 cm terrain grid, unstable edited slopes also transfer sand downhill, conserving the sum of the height changes. This can refill a cut or spread a mound.

## Packing after drainage

The [local pressure and packing history](../../src/asset-studio/island-shore/sand-packing.js) stays with the deposit for the visit. Start from the site's existing porosity for the thickness of young sediment. The additional compaction is the response to resolved mechanical work. In the absence of new loading, zero excess pressure and unchanged packing are a stationary solution for every tide. A find already sitting on the beach starts with its weight borne. Activating its contacts supplies no impact. History survives releasing a grip, revisiting the site and rebuilding the bearing solver on the same terrain. There is no reconstruction of prehistoric foot traffic or separate archive of past player loads.

Use the upper 12.5 cm or the available layer if thinner. If this thickness is A and its initial porosity is n, solid thickness is A(1 − n). Reducing thickness by d changes surface porosity to 1 − A(1 − n)/(A − d). The full column uses the same solid-volume balance over its own depth. This changes density, the hydraulic gradient needed to lose support, the response to another load and the [wet surface film](SHORELINE.md#wet-sand-and-skipping). The bearing surface drops by d and the base stays put. Only penetration below the settled surface contributes to the reversible rim.

For a positive pulse, take the pressure that drains above half the unloaded effective stress along the drainage path, an estimate of mean preloading. A column already fluidised by the background gradient has no supporting skeleton to compress. The remaining shortening capacity D − d decays exponentially with this pressure increment times A × 0.000022 Pa⁻¹ / D. D is the shortening that would take the surface to porosity 0.415. A denser deposit has no available shortening. Bulk grain volume stays fixed, and the lost void volume of a saturated layer drains to the open groundwater boundary. Irreversible rearrangement dissipates work.

Excavation removes the corresponding fraction of the worked layer at each pressure sample using the terrain triangle weights. Loose fill mixes into the exposed layer. Replacing a cut before the next water tick cannot restore its old pressure or packing. Regional changes in loose thickness are sampled on a barrier revision. These corrections are below the resolution of the drawn terrain. They leave the wind and excavation grids in loose-volume units.

## Resolution and limits

First person uses a single equivalent footprint of radius 11.8 cm, mass 73 kg and body volume 74 L. Drag and the work of lifting the foot limit travel. Compact rolling solids use an equivalent section. Logs and [wide fitted shells](SHORELINE.md#wide-shell-supports-and-stone-motion) distribute loads across their supports. Individual animal feet and arbitrary rigid bodies outside the shoreline contact solvers still use their existing support. The GPU draws up to 16 nearby rims within 24 m. This display limit does not affect pressure or support.

Groundwater and the tide supply boundary pressures. The solid base absorbs reaction impulses. Drag and yielding dissipate mechanical energy without a heat calculation. This is a CPU approximation with vertical drainage, one mixed working layer and one pressure time per sample. It does not solve a finite groundwater reservoir, individual grain paths, deep cyclic consolidation or dry compaction. Coefficients are estimates for the sandbox.

## Checks

- [Packing tests](../../tests/studio-sand-packing.test.js) on a 40 cm saturated deposit under a 73 kg equivalent footprint measured 2.72 mm of settlement after one drained load and 9.44 mm after twenty. Grain volume and base elevation held. A constant load gave one pulse. Changing permeability changed drainage time. Spreading the weight over three times the radius, drying the site, starting dense or removing effective stress eliminated the lasting change. Further checks cover divided time steps, a rebuilt solver, excavation, refilling and changes to the regional deposit.
- [Stack tests](../../tests/studio-stack-bearing.test.js) compare contact order, pressure, energy and settlement through multiple layers under [still water and breaking waves](SHORELINE.md#spinning-shells-and-supported-loads).
- [Beach bearing tests](../../tests/studio-quicksand.test.js) compare dry, high-water and upward-flow controls, permeability, packing, surviving roots, load sharing, different densities, impact, withdrawal, grip release, walking at different timesteps and conservation during slope failure. The survey runs on three seeds.
- [Mixed contacts](../../tests/studio-mixed-contact.test.js) compare the same log on even and uneven support and check that falling water can wake a sleeping log.
- [GPU surface comparison](../../tests/studio-quicksand-gpu.html) evaluated 6,561 samples against the CPU reference. Maximum differences were below 0.000002 m in height and 0.000013 in slope.
