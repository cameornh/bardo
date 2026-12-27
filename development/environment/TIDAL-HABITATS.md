# Shell Island tidal habitats

Open Shell Island Beach with seed 2187. **Barrier island from above** looks straight down with the Gulf on the right. **Tidal flats** faces upstream into a fork. **Tidal inlet** shows the through-channel and shoals. Follow the **Turtle grass meadow** transect for a view at blade height.

The reference photographs suggest a useful test at three scales. From the air, a belt of vegetation should enclose low ponds, with broken dark beds in shallow water on both shores. On the bank, those belts should separate by inundation and exposure. At arm’s length there should be rooted plants to lift. Depth, sediment, algae and hard bottom can also appear dark in aerial photographs. A dark patch alone does not identify a grass species.

## Sapelo Island, Georgia

Use [Sapelo Island](https://coast.noaa.gov/nerrs/reserves/sapelo-island.html) as a second barrier island reference within the southeastern US coast. Keep the Florida Panhandle comparisons and the existing Gulf seed. Compare processes across the two coasts with their own tide ranges, sediment and exposure.

Follow the [UGA Marine Institute habitat descriptions](https://ugami.uga.edu/sapelo-island/island-habitats/) from the open beach to the sound.

- Look for dunes parallel to the strand, with gaps where sand washes inland. Compare wind and salt exposure on the crest with the more sheltered shrub thickets behind it.
- Follow a high oak hammock or pine stand out to an eroding margin. Check how much root support is left and where a fallen tree could travel on a spring tide. Keep track of trees washed in from outside the catchment separately.
- Cross a tidal creek bank into the marsh interior. Compare flooding, pore-water exchange, drainage and cordgrass stature. Look for tall dense banks, shorter interiors and gaps under accumulated wrack. Check another bank at similar elevation with less flushing.

These comparisons guide the habitat model. They do not select a new map or change the current tide settings.

## Land and water

The [barrier profile](../../src/asset-studio/barrier-geology.js) and [tidal catchments](../../src/asset-studio/tidal-landforms.js) share survey coordinates. Each inlet has a deep throat and asymmetric flanking sand deposits on the ebb and flood sides. Cores include those deposits. Away from the through-channel, old dune troughs can hold elongated ponds behind a sill. Across the divide, low tributaries merge and widen into a cove. A gently sloping marsh surface cuts across older relief, leaving shallow flats, low islands and exposed banks.

Tidal current follows the local channel tangent. Flood enters from the Gulf at an inlet and from the bay at the mouth of a creek. Flow reverses on ebb and the tidal component vanishes at slack water. Marine influence follows the low backshore and inlet. Reed establishment persists on the fresher side of the divide. This is an initial landform and flow approximation. Sediment budgets, migrating channels, independent pond storage and salinity transport would need a time-dependent basin model.

## Plant establishment

- The [land survey](../../src/asset-studio/wetland.js) keeps existing founders and tests 100 jittered clonal sites per 18 m square. Species share a rooting-space constraint and compete in proportion to suitability and capacity for vegetative spread. Elevation relative to 1,095 tide samples over a year, salinity, moisture, slope and burial separate wetland reed, smooth cordgrass, the two foredune grasses and saw palmetto. An unsuitable daughter site can leave a gap in a stand. These are initial conditions for an established island.
- The [submerged survey](../../src/asset-studio/submerged-cover.js) uses mean depth, bottom slope, light, exposure, salinity, scour and substrate continuity at 5.5 and 14 m. Shoal grass has more opportunity at disturbed edges, turtle grass on stable bright bottom and manatee grass in deeper patches. They compete for shared space. Bare channels and breaks in the source bed persist.
- A [12.5 cm sampling cell](../../src/asset-studio/island-shore/rhizomes.js) can support a 38–64 cm run of rhizome. The existing spacing of nodes along a runner gives 4–6 shoots for turtle or manatee grass and 7–12 for shoal grass. Complete occupancy averages about 320 or 590 shoots per square metre respectively before losses to local depth. The whole-runner estimate of 120 g per metre includes adhering sediment. The live hand instead loads one leaf, with mass estimated from its length and cross section. This is a scale estimate informed by [Florida Bay measurements](https://www.vcrlter.virginia.edu/thesis/Hansen_Jennifer_2013.pdf#page=91). No local shoot census is assumed.
- The CPU resolves rooted shoots on demand from stable world positions. A hand can reach a plant regardless of its display detail. A pinch follows one material line. Only a tear records a gap in the shoot and a separate loose strand in the disturbance history. Rendering thins complete shoots with distance out to 4.8 m. The GPU estimates leaf screening from the same occupancy and regional plant condition. Individual harvested gaps smaller than that distant approximation are visible up close. Distant marsh and scrub use projected groups and estimated cover.

## Survey checks

For seed 2187 and an initial runup of 1.65 m, sample alongshore from −130 to below 130 m in 15 m steps and inland from 32 to 320 m in 14 m steps. Count each of the 250 intersected 18 m tiles once. The table counts generated crowns, including daughter shoots. Both habitat area and establishment changed since commit `8b43cc9`.

| Survey | Before | After |
| --- | ---: | ---: |
| Coastal wetland reed | 1,200 | 5,278 |
| Smooth cordgrass | 3,524 | 10,724 |
| All land and emergent crowns | 35,668 | 53,971 |

On two 378 m alongshore lines sampled every 0.5 m, the longest continuous runs above 48% modeled occupancy measured 79.5 m on the Gulf side and 33.5 m on the bay side. Both lines also cross bare gaps. These lengths describe a seeded example, not a target width.

[Habitat tests](../../tests/studio-tidal-habitats.test.js) cover connectivity, the tide reversal, exclusion controls, salinity sorting, retrieval and persistence. The [WebGL comparison](../../tests/studio-tidal-habitats-gpu.html) checked 15,480 locations across three seeds. Maximum absolute discrepancies were 0.39 mm of elevation and 0.116 percentage points of submerged cover.

## Potential quicksand sites

The most promising places to investigate are low margins of young sandy shoals and overwash sheets where a falling tide can leave groundwater above the outside water level. `Wetland.seepSite` estimates the upward hydraulic gradient from head difference and a drainage length based on deposit thickness. It discounts steep banks, deep water and scoured beds. Dry sand, an absent deposit or no upward head gives zero potential. A muddy marsh by itself is insufficient.

The transect uses this estimate to find a place to look. [Sand bearing strength](../physics/QUICKSAND.md) follows the actual layer thickness, pore pressure, root cover and load at each contact. A site can support weight again as water levels change. See the [environment references](SOURCES.md) and [ecology references](../ecology/SOURCES.md).
