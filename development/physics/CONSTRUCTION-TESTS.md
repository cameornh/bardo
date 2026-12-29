# First construction experiments

[Construction priorities](CONSTRUCTION.md) · [Physics backlog](BACKLOG.md)

December 17, 2026. The isolated benches use supplied stock. Local preview on macOS, Intel Core i9-8950HK, Chrome at 1280 × 930. The solvers run on the CPU independently of the view.

## Threading a cord

Open [Cord contact](../../tests/studio-construction.html). Compare **Thread & pull**, **Miss the loop** and **Thread & back out** at friction 0.58. Use **Zoom to middle** after release. Take over during a run or start with a straight cord. Click to grip a single strand and click again to drop. Move horizontally with the pointer and vertically with the wheel. Tap Left Shift to switch hands. Hold it while moving or scrolling to translate both grips. Right-drag to orbit. Save and restore are in-page pose checkpoints. Restoring pauses both hands for manual control.

![Overhand knot after releasing both grips](cord-contact.png)

The [replay](../../src/experiments/construction/threading.js) starts with one loose crossing on a table. It only selects material points and moves finite-force grips. No node is pinned and no attachment is added. A strand can leave the loop at its free end. The [contact solver](../../src/experiments/construction/strand-contact.js) projects swept capsule pairs, with tangential corrections limited by normal contact and friction. The colored ends and helical lay follow the material frames.

| Hand motion | Separation under pull | Separation 0.64 s after release |
| --- | ---: | ---: |
| Exit below the lifted strand | 1.715 m | 1.671 m |
| Return above it | 1.978 m | 1.954 m |
| Pass through, then withdraw before tightening | 1.980 m | 1.954 m |

The first discrete-contact trial let the middle of the cord pass through itself under load. End separation alone could also hide a badly tangled cord. The [tests](../../tests/construction-cord.test.js) now check ordered over/under crossings in the reference projection, reloading under a second pull, a fast crossing, friction, selection and exact continuation from a serialized mid-pass pose. Browser checks exercised both hands, wheel lift, release, restore and taking over a replay.

The 68-segment, 1.955 m cord runs at 240 Hz with a 3 N limit per grip. Peak local stretch in the threaded replay reached 5.5% despite the extension projection. The 1.8% projection target is not a hard bound under contact. The WebGPU strain check covered 19,924 segment samples with maximum absolute difference 1.75 × 10⁻⁷ against the CPU reference. **Check strain** can also run on CPU alone. This check measures samples and does not accelerate dynamics.

**Next.** Measure force versus extension at finer discretizations. Test high sliding speeds, multiple wraps and sustained loading. The withdrawal control undoes a loose pass. Loosening a fully cinched knot and lifting a body by a stopper still need dedicated tests.

## Retired winding experiment

December 18, 2026. The [lift](cord-lift.png) and [wrap](cord-wrap.png) from the December 17 prototype used a command to convert vegetation into a line and another to prescribe turns around wood. The 4.2 kg lift demonstrated load transfer under those assumptions. It provided no evidence that the fibers would hold together or stay wrapped on their own. Those actions and the prescribed attachments have been removed from Shell Island. The [strand experiment](#threading-a-cord) remains a separate test with supplied material.

## Ventilation and phase changes

Open [Fire & water](../../tests/studio-ventilation.html). Vary the upper and lower gaps during a burn. The low opening uses their combined area at ground level. Select **Wet wood** for a matched trial with 120 g of extra water. Choose **Cold air** to disable ignition and run at −15 °C, then raise the outside temperature without resetting the sample.

![Four chamber histories during the same dry burn](chamber-draft.png)

The [chamber](../../src/experiments/construction/chamber.js) subtracts the union of rectangular panels from a vertical face. It integrates buoyant flow above and below a neutral height, using a simplified [opening-flow model](https://windows.lbl.gov/sites/default/files/engineeringreference.pdf#page=552). Only this exchange replaces consumed oxygen. The existing studio combustion and phase-change functions run at 8 Hz. Each chamber starts with 400 g of wood and 250 g of fresh water. A single 120 kJ pulse heats the wood in both ignition trials. Heat transfer, inventories and airflow continue after the pulse.

| Dry trial after 60 s at 20 °C outside | Inflow | Fresh-air oxygen remaining | Flame power | Air temperature | Water boiled off |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fully open face | 320.22 L/s | 95.2% | 48.05 kW | 111 °C | 2.97 g |
| Sealed | 0 | 47.3% | 1.82 kW | 254 °C | 5.23 g |
| One 4 cm low gap | 3.52 L/s | 50.6% | 6.36 kW | 271 °C | 6.79 g |
| Two 2 cm gaps at opposite heights | 27.09 L/s | 66.0% | 27.42 kW | 308 °C | 12.47 g |

These are historical measurements. On a rerun at revision `df36879` and with the new live chamber enabled, the two gaps produced 26.73 kW and the low gap produced 8.95 kW after 60 s. Both runs gave a ratio of 2.988. The historical assertion requiring more than 3× still fails. The fixture and threshold are unchanged.

The open face supported the strongest flame but lost more heat. The wet trial released no combustion heat. [Numerical checks](../../tests/construction-chamber.test.js) cover overlapping panels, neutral height, closure and reopening, oxygen balance, finite fuel and water, partial freezing and thawing. The independent 1 kg fresh water check from 20 °C removed 417.68 kJ to reach ice at 0 °C and required 2,594.72 kJ from the same starting temperature to reach steam at 100 °C.

**Limits.** The chamber assumes one mixed cubic metre, constant-density transport and atmospheric boiling. Fuel, wall, radiation and draft coefficients are experimental. Gas stratification, pressure work, condensation of released steam, snow formation and salt rejection remain open. Next derive openings and air volumes from built walls and compare against these controls before integrating with the live air field. This experiment does not demonstrate a working kiln or a steam engine.

## Open vessels and heated fibers

December 18, 2026. In the live studio or Shell Island Beach, put water in a hollow, supported sculpture above a fire. The liquid must actually contact the vessel for conduction. Flame radiation and hot air can also supply heat. Under **Material interactions**, use **Probe** on the liquid to see its temperature, local boiling point, pressure, vapor rate and remaining mass. Blank **Surface pressure** follows local weather. Enter an absolute pressure in kPa to compare the same vessel at different pressures. **Heat material volume** supplies a measured pulse for a faster comparison.

- [Vessel tests](../../tests/studio-boiling.test.js) drop a 40 g parcel onto a 24 mm stone floor between four walls over burning wood. On the CPU reference run it first boiled after 40.50 simulated seconds at 99.97 °C with 27.49 g still in the parcel. The stone is porous. Water can enter the stone and evaporate before boiling. A separate hot-floor test compares a scooped drop touching stone and a drop across an air gap. The drop on the stone boils and the other stays below 37 °C.
- Pure water boils at about 93.5 °C at 80 kPa and 120.2 °C at 200 kPa. A hot batch can flash when pressure falls. The heat budget limits how much leaves. The [pressure model](../../src/asset-studio/boiling.js) uses the local atmospheric pressure, elevation and water above submerged samples. Boiling brine concentrates the remaining liquid and leaves salt behind. A 500 g batch of the 4% preset leaves 20 g. Non-aqueous vapor enters the separate vapor field.
- The [shore gels](../../src/asset-studio/island-shore/gels.js) start near 100.6 °C for blue, 101.0 °C for green and 101.9 °C for amber at sea level. These estimates rise with concentration. Blue loses bounce, green becomes less slippery and amber loses adhesive strength with prolonged heating. Each section loses mass and thickness as water leaves.
- Hold loose seagrass in near-boiling slime, then take it out and let it dry. All three gels gradually bleach the blade ivory white. Hot water alone fades it toward straw. Amber shell glue deposits the strongest binder. The blue and green coatings give much less grip. Rewetting weakens the bond and immersion leaches the coating. [Pull tests](../../tests/studio-strand-pull.test.js) compare lift under the same hand motion and verify that a hard pull still parts the strands.

### Surface coatings

[Compare contact areas, dilution and rinsing](../../tests/studio-coatings.html) · [Numerical checks](../../tests/studio-coatings.test.js) · [References](SOURCES.md#coating-transfer-and-slip)

A fresh gel contact transfers a thin layer of the donor mixture. Its water can evaporate or return from the sea. Hydrated lubricant reduces friction, and flowing water removes mobile solids faster than set polymer. The [contact calculation](../../src/asset-studio/island-shore/gels.js) sums distinct facets, limits the combined footprint to the available donor area and applies opposite impulses at the material points. A finite circular patch can also resist relative rotation between rolling pieces.

| Wet amber contact | Maximum force in pure shear |
| --- | ---: |
| 5 cm² | 87.5 N |
| 10 cm² | 175 N |
| 10 cm² divided into 24 facets | 175 N |

The same prescribed motion gave the same shear reaction before and after subdivision. Twelve receivers could share one dab. Overloading it still broke the connection. The green coating gave 9% of bare grip on first contact and full grip after eight seconds in room air. Saturation suppressed evaporation. Rewetting restored some slip until flow removed the remaining lubricant.

[Steeping](../../src/asset-studio/fibre-coating.js) uses porosity, grain and water affinity. Heat fades pigment, and a dissolved extracting agent can remove the remaining colour independently of binder uptake. The simulation tracks the resulting trace pigment states on the substrate. A detached blade kept the same water, pigment, binder and strength as a matching attached sample. A cut divides extensive quantities between pieces. Fresh water receives the polymer it removes. Open-sea rinsing records the material exported.

The test uses a 15 g fibre sample with 60 cm² of exposed area. Half that area contacts a 350 g amber bath near 97 °C for 50 seconds. After 30 minutes of drying, a 1 cm² crossing of matching coated fibres supports about 17 N in shear. Adding 700 g of water to the original bath reduces uptake from about 1.53 g to 0.51 g and the limit to about 11.5 N. Rinsing the undiluted sample for 45 seconds and drying it for another 30 minutes leaves about 0.75 g and a limit near 12 N. The existing strand solver still handles mechanical tangling separately.

These are illustrative material coefficients. Each receiving body or thermal sample has a uniform coating over its estimated patch. This cannot localize separate wet streaks on one face. The model treats the sea and air as reservoirs and books export to them. A native collider retains its base inertia for trace films. The sparse contact calculation stays on the CPU. In 40 batches of 100 settled steps each, median times per step were 0.042 ms for 12 independent patches and 0.170 ms for 48. These timings exclude rendering and the rest of the beach.

## Trapped steam

Use **Material interactions → Probe** on a heated liquid to read its local absolute pressure, gauge pressure, gas volume and total opening area. A [local gas pocket](../../src/asset-studio/vessel-pressure.js) mixes air and vapor, raises the boiling point, limits flash evaporation and returns heat as vapor condenses on cold walls. Pressure difference times exposed area loads each wall at its patch centroid. The ordinary rigid body and fracture solvers determine what moves or fails. Gaps discharge gas at a rate limited by the opening area and the speed of sound. Steam wisps mark the outlet.

The [vessel tests](../../tests/studio-boiling.test.js) lift a free lid, vent through a 0.4 mm rim gap, put two parcels under a shared lid with a central slit and drive a guided piston against gravity with 0.1 mm side clearance. A weak hollow sculpt fractures and vents under the same heating that a stronger copy survives. A controlled live preview at seed 2187 heated a covered vessel and measured 155.95 kPa absolute before discharge. After 28 rigid steps at 120 Hz, about 0.261 g of steam had escaped through a 96 mm² opening and pressure was 101.31 kPa.

[Transfers](../../src/asset-studio/material-transfer.js) carry mass, specific enthalpy, water, surface moisture and fuel into the receiving volume. Update both inventories before recomputing the gas space. Then [assign each portion its local pressure](../../src/asset-studio/vessel-pressure.js) and solve for phase. The hot water test deposits a whole batch, lifts part of it and moves half the remaining deposit past the seal. It checks the phase immediately, before the next heat step. Water outside starts flashing while water inside stays liquid. Opening the cover lets the rest flash. The test balances the energy carried away by vapor. Two unequal brine parcels also mix over four cells. Each cell's boiling point follows its resulting water fraction. A [melt test](../../tests/studio-bulk-melt.test.js) releases molten wax 1 K above its standard boiling point into 200 kPa air and checks that no gas appears.

### Connected chambers

In the [two-chamber preview](../../tests/studio-cavities.html), choose the upper outlet and run one second. Each run starts with the same hot water and adds 1.5 kJ. Three staggered openings connect the two levels. Blocking the middle opening isolates the lower chamber even with the lid vent open.

| Outlet and passage | Upper gauge pressure | Lower gauge pressure | Vapor escaped |
| --- | ---: | ---: | ---: |
| Open | 0.000 kPa | −0.073 kPa | 11.75 mg |
| Porous | 9.511 kPa | 9.511 kPa | 0.02 mg |
| Sealed | 9.554 kPa | 9.553 kPa | 0.00 mg |
| Open with blocked passage | 0.000 kPa | 13.463 kPa | 0.00 mg |

The [CPU geometry solver](../../src/asset-studio/vessel-geometry.js) samples the union of solid colliders in a local wall frame. It preserves aligned panel edges, ranks free cells by the largest empty cube covering them and floods wide spaces toward narrow passages. A neck narrower than about one quarter of the smaller chamber diameter can sustain a pressure difference. Shared faces give opening areas. Solid layers along a face normal add their resistance in series. The permeability multiplier rises quadratically from zero at 20% porosity to one at full porosity. These thresholds are modeling choices. The original [choked discharge law](SOURCES.md#trapped-steam-and-vent-flow) caps gas flow.

[Air and vapor](../../src/asset-studio/vessel-pressure.js) carry mass, sensible energy, phase energy and flow work. When geometry changes, overlap sets the share of free volume. [Local gas composition and energy](CURRENTS.md#chamber-splits-and-reunion) determine the inventories in those shares. Closed expansion does work on the boundary. The ledger reports that work and ambient displacement separately. A pressure load acts at the area centroid of each oriented collider face. [Water](../../src/asset-studio/vessel-water.js) occupies a separate level in each chamber, computed by filling its cells bottom up in world gravity. A submerged opening can transfer mobile water parcels or exchange with a finite outdoor pool. Each transfer carries its source heat and preserves pool ownership. The ordinary sea remains a reservoir outside the local pool.

[Regression tests](../../tests/studio-cavities.test.js) compare a tilted stepped flask, a blocked diagonal passage, a backed permeable layer, two water levels below the outdoor surface, head-driven exchange, gas escaping against water pressure and unequal liquid loads either side of a moving partition. The heating test checks the energy in water, walls, gas and exhaust to 0.00001 J and water mass to 10⁻¹² kg. In a local CPU run with two chambers and an 11 × 9 × 11 grid, median pressure step time was 0.04 ms with fixed walls. With a moving lid, reusing unchanged connectivity reduced the median from 4.38 to 0.89 ms including the rigid step over 240 steps after warm-up. These measurements apply to the fixture.

The neighborhood extends 1.6 m in each direction from a finite bath, hot fuel, existing chamber, thermally active wall or wall touching an active pool. The solver skips searches reaching 512 candidate colliders or exceeding 36 intervals on an axis. It samples curved and skew faces and reserves at least 2% of each cavity as gas space. Each compartment has one thermodynamic pressure. [Internal circulation](CURRENTS.md#live-chamber-circulation) resolves heat below and above the waterline. The [section test](../../tests/studio-vessel-section.html) allows switching the heated face. The [dry wood control](../../tests/studio-vessel-section.html?mode=fuel) compares fresh and oxygen-depleted fills. Heat from vapour and char oxidation contributes to the same pressure and wall loads. The open shoreline still uses a surface grid. The [bubble model](CURRENTS.md#boiling-slosh-and-ignition) tracks up to 96 packets per pocket. Bubble breakup, liquid jets inside a neck, terrain-only enclosures, long pipe networks and full engine cycles remain unresolved. The results cannot establish real pressure ratings.

### Condensation and return strokes

The [cycle tests](../../tests/studio-chamber-cycle.test.js) use two different arrangements. Run `node --test tests/studio-chamber-cycle.test.js` to reproduce the measurements. These are controlled starts on the CPU with Node 22.22.2 on an Intel i9-8950HK Mac. Neither the camera nor the detail setting participates.

**Reusing water.** An earlier trial left 22.3 mg of condensate on walls even after warming them to 350 K. Sharing one wetness value across a wall then let steam from a plume evaporate immediately into dry air farther along it. [Wall films](../../src/asset-studio/chamber-film.js) now follow individual gas contacts in material coordinates. Local water partial pressure sets the dew point. Transfer in either direction uses the existing 90 W/(m² K) approximation, limited by available water, heat and saturation. A wet face reserves part of its site's water until it evaporates or the enclosure opens. The site holds all the deposited energy. The film keeps the vapor energy reference for the return trip. A solid divider exposed to 90 mg of vapor returned the charge to the wet side while the opposite chamber stayed dry. A loose grain kept its moisture on leaving a fixed enclosure and could dry outdoors.

**Work on the load.** One flash produced 85.14 mg of steam in air. A 12 mm square passage connects the lower chamber to a guided 6.4 kg piston above. After two seconds of cooling, the test heats the walls and liquid to 321 K for the start of each one-second warm interval and cools them to 283 K for the start of each two-second cold interval. It records each energy input and withdrawal. Neither gas pressure nor piston motion is prescribed. No water is added between strokes.

| Rigid steps per second | Lift at end of each warm interval | Net water returned to gas | Latent part at 2.26 MJ/kg | Net work during initial charge and cooling | Net work over both later cycles |
| --- | --- | --- | --- | --- | --- |
| 120 | 2.069, 2.765 mm | 36.33, 36.01 mg | 82.11, 81.38 J | 15.93 mJ | 7.64 mJ |
| 240 | 2.077, 2.774 mm | 36.38, 36.12 mg | 82.21, 81.63 J | 18.75 mJ | 8.23 mJ |

The piston returned to its seat twice at both rates. Water and air closed within 10⁻¹² kg. Gas, walls, liquid and absolute pressure work balanced against the imposed heat within 10⁻⁶ J. After subtracting ambient displacement, the gas work agreed with the sum of rigid force times travel within 10⁻⁶ J. Total net work changed from 23.57 to 26.98 mJ on halving the step, mostly during startup. The difference matters for any estimate of useful output.

The first rigid trial applied a pressure impulse before gravity acted. A light piston could cross most of its travel in one step. [Live loads](../../src/asset-studio/chamber-load.js) now estimate pressure midway through the step using gas stiffness, wall mass and rotational inertia. Up to eight passes couple chambers with shared moving walls. The rigid solver integrates the load alongside gravity. The gas pays for the actual swept volume at that load, even below the geometry refresh threshold. The adiabatic volume integral accounts for the remaining change during edits and transfers. Standalone pressure steps without a rigid force accumulator retain impulse loading.

**Passive valve.** In the other arrangement a guided plate covers a 16 mm square port between two chambers. At 120 Hz two heat pulses lifted a 35 g plate by 2.00 and 1.94 mm. The opening lasted four and five steps. The measured area followed the exposed perimeter times the lift. Gravity reseated the plate after each pulse. A 350 g plate stayed closed and passed no vapor under the same heating.

These tests use flat seals, one pressure per chamber and thermally thin films at the gas grid resolution. The model does not resolve runoff or separate liquid heat capacity in the film. Valve timing is quantized to the rigid step. The loaded piston and the valve still need to run together. A crank, shaft losses, curved seal leakage and continuous operation under sustained heating remain open.

## Coral lamps

[Salmon crown coral](../../src/asset-studio/island-shore/crown-growth.js) grows a continuous resinous skeleton. Each bend and fork carries the load from its downstream fan. A small grip near a tip breaks off a short piece. Grab lower or use a wider grip to take a larger fork. The break lies at a sampled cross-section, spaced about 4.5 cm or closer along the straight span. The broken material retains its mass and temperature history. On contact the tentacles fold in and the polyp heads remain visible. Each tip [loses its tissue](SHORELINE.md#particle-heating-and-bond-loss) when the pull of drying exceeds the remaining strength of the attachment.

Select **Coral lamp** or **Coral lamp on inlet bank** in the transect menu. The starter arrangement uses seven loose cuttings from the same growth law. On the regional coast the nominal size is 1.04 m, up from 0.298 m. Each piece has enough straight stock for the two turns below its first fork. The visible stem radius accounts for the overlap of neighbouring Gaussians. A single [reed cord](../../src/asset-studio/island-shore/reed-binding.js) makes two turns with a tucked loop and two free tails. The [CPU solver](../../src/asset-studio/island-shore/stock-contact.js) steps active cord at 240 Hz and increases to 360 Hz during handling. It checks swept segment crossings, finite grip force, tension, friction and contact with the ground and loose wood. Only adjacent nodes have length constraints. The knot has no attachment to its contents.

Lamps start cold. Each eligible stretch of upper beach or inlet bank has a tenth of the previous chance of holding a bundle. Nearby sites compete using their seeded draw, leaving at least 80 m between stands. A census of the same 4.608 km square centred on the origin in seed 2187 went from 66 bundles to five, three on the open beach and two at inlets. The five stand about 1.01–1.24 m tall. The offshore colony survey keeps its original distribution.

![Large unlit bundle on the upper beach](coral-lamp-large.jpg)

Each cut end rests on its own flat footprint on the wind-deposited bed. The two turns compress the shanks and friction resists sliding. In seed 2187 the open beach and inlet bundles each kept seven cuttings upright through three nearby sand excavations, including a tile reload in the numerical test. Removing the supporting sand itself can still topple the bundle.

The cuttings slow the flow of loose sand in the same transport calculation as plants. The open-beach test measures about 4.7 cm of buildup at the thickest point and a matching volume lost nearby. When a cutting clears its footprint the old deposit remains and responds to subsequent wind. The grains clinging to the cut end are a surface effect in local coordinates. Waterlogged banks supply little windblown sand.

![Sand coating and relief at the cut ends](coral-lamp-sand.jpg)
![Larger bundle on the inlet bank](coral-lamp-inlet.jpg)

### Reusing the beach winding

In seed 2187, brace the upper forks with the second largest grip. Tap Left Shift to change hands. Pinch the short tail with the smallest grip and pull outwards to draw the fold through the crossing. Lift the cuttings clear, then take the other end and draw the strand straight. If the turn tightens, feed slack back before pulling again.

Lay the cord across a shallow groove and rest two short curved pieces of driftwood across it. Bring the two ends up around the pair. Cross the ends five times, draw them tight in opposite directions and let go of both ends. Pick up one stick clear of the turns.

The [two-hand regression](../../tests/studio-crown-coral.test.js) drives the simulated hands at 24 Hz with a 450 N grip limit. It uses the regional upper-beach bundle, 4.44 m of cord measured along the loaded path and 4.107 m at rest. The ends reached 3.85 m separation, with no remaining loop. The test prepares a groove and positions two intact curved pieces from the adjacent beach across the same strand. It lifts one end of one piece 1.44 m. The lowest measured end of the other piece stayed at least 0.617 m above the undisturbed datum over the next four seconds. The uncrossed control settled against the ground. The test drives hand positions directly and runs on dry land. Freehand input, lateral swinging and arbitrary loads can change the result.

### Shorter reference winding

The following captures and measurements use the earlier, smaller bundles. The [large-stand checks](../../tests/studio-crown-coral.test.js) also measure cord clearance, independent extraction of a cutting, sand transport, footing after digging and the burn response.

![Inlet bank after three nearby excavations](coral-lamp-bank.webp)

1. In seed 2187 use the middle hand size to brace the upper forks. Tap Left Shift to switch hands. Use the smallest grip on the short free tail sticking out to the right, then pull it outward to draw the fold through the crossing.
2. Lift the cuttings clear of the loose turns, then pinch the other end and draw the cord straight. Leave some slack while feeding the end through a loop.
3. Lay the cord under two short parallel sticks. Raise the ends together, pass them around one another several times, pull them apart and release. Lift one stick away from the winding to test the hold.

The [two-hand comparison](../../tests/studio-crown-coral.test.js) draws the ends of the same 1.39 m strand more than 1.25 m apart. Two loose 280 g wooden cylinders bridge a groove. The test crosses the free ends five times and pulls them apart. After releasing both ends, it lifts just one stick 48 cm. The control repeats the handling with uncrossed ends. Both ends of the second stick stayed at least 30 cm above the bed for four seconds after the first reached height. In the control the second stick stayed down. These checks drive the hand positions directly. They do not measure mouse accuracy. Fast tugs can stretch the line locally, and loose turns can still slide off a tapered branch. Contact uses capsules for logs and stalks, so very irregular tips and hollow or concave objects need further work.

Use **Material interactions → Heat material volume** at intensity 1.2 on a dry fork. The burning preview shows the bundle after about 40 seconds. Each sampled section and each short span of cord has a fuel budget. Solid conduction and nearby heat spread the fire. Fuel loss reduces mass and cross-section, leaves glowing char, opens burned cord spans and separates surviving branches when a joint is gone. Shape updates run in one-percent fuel increments. The burn checks follow ignition, local thinning, extinguishing and broken pieces through tile reload.

![Unlit bundle on the beach](coral-lamp.webp)
![The same bundle after ignition](coral-lamp-lit.webp)

In the live inlet preview, after the lamp settled, the two hands drew the ends of the 1.47 m cord 1.35 m apart. On the upper beach the same pull sometimes tightened a crossing and left part of the cord looped. Feed some slack back into the hitch before trying again.

![Reed strand drawn clear of the released cuttings](coral-lamp-untied.webp)
