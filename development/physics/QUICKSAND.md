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

## Resolution and limits

First person uses a single equivalent footprint of radius 11.8 cm, mass 73 kg and body volume 74 L. Drag and the work of lifting the foot limit travel. Rolling shoreline solids use an equivalent section and logs use distributed contacts. Individual animal feet and arbitrary rigid bodies outside the shoreline contact solvers still use their existing support. The GPU draws up to 16 nearby rims within 24 m. This display limit does not affect pressure or support.

Groundwater and the tide supply boundary pressures. The solid base absorbs reaction impulses. Drag and yielding dissipate mechanical energy without a heat calculation. The model approximates local vertical drainage and reversible displacement. It does not solve a finite groundwater reservoir, track individual grains or retain permanent consolidation from past foot traffic. Coefficients are estimates for the sandbox.

## Checks

- [Beach bearing tests](../../tests/studio-quicksand.test.js) compare dry, high-water and upward-flow controls, permeability, packing, surviving roots, load sharing, different densities, impact, withdrawal, grip release, walking at different timesteps and conservation during slope failure. The survey runs on three seeds.
- [Mixed contacts](../../tests/studio-mixed-contact.test.js) compare the same log on even and uneven support and check that falling water can wake a sleeping log.
- [GPU surface comparison](../../tests/studio-quicksand-gpu.html) evaluated 6,561 samples against the CPU reference. Maximum differences were below 0.000002 m in height and 0.000013 in slope.
