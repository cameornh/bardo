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

The open face supported the strongest flame but lost more heat. The wet trial released no combustion heat. [Numerical checks](../../tests/construction-chamber.test.js) cover overlapping panels, neutral height, closure and reopening, oxygen balance, finite fuel and water, partial freezing and thawing. The independent 1 kg fresh water check from 20 °C removed 417.68 kJ to reach ice at 0 °C and required 2,594.72 kJ from the same starting temperature to reach steam at 100 °C.

**Limits.** The chamber assumes one mixed cubic metre, constant-density transport and atmospheric boiling. Fuel, wall, radiation and draft coefficients are experimental. Gas stratification, pressure work, condensation of released steam, snow formation and salt rejection remain open. Next derive openings and air volumes from built walls and compare against these controls before integrating with the live air field. This experiment does not demonstrate a working kiln or a steam engine.

## Open vessels and heated fibers

December 18, 2026. In the live studio or Shell Island Beach, put water in a hollow, supported sculpture above a fire. The liquid must actually contact the vessel for conduction. Flame radiation and hot air can also supply heat. Under **Material interactions**, use **Probe** on the liquid to see its temperature, local boiling point, pressure, vapor rate and remaining mass. Blank **Surface pressure** follows local weather. Enter an absolute pressure in kPa to compare the same vessel at different pressures. **Heat material volume** supplies a measured pulse for a faster comparison.

- [Vessel tests](../../tests/studio-boiling.test.js) drop a 40 g parcel onto a 24 mm stone floor between four walls over burning wood. On the CPU reference run it first boiled after 40.50 simulated seconds at 99.97 °C with 27.49 g still in the parcel. The stone is porous. Water can enter the stone and evaporate before boiling. A separate hot-floor test compares a scooped drop touching stone and a drop across an air gap. The drop on the stone boils and the other stays below 37 °C.
- Pure water boils at about 93.5 °C at 80 kPa and 120.2 °C at 200 kPa. A hot batch can flash when pressure falls. The heat budget limits how much leaves. The [pressure model](../../src/asset-studio/boiling.js) uses the local atmospheric pressure, elevation and water above submerged samples. Boiling brine concentrates the remaining liquid and leaves salt behind. A 500 g batch of the 4% preset leaves 20 g. Non-aqueous vapor enters the separate vapor field.
- The [shore gels](../../src/asset-studio/island-shore/gels.js) start near 100.6 °C for blue, 101.0 °C for green and 101.9 °C for amber at sea level. These estimates rise with concentration. Blue loses bounce, green becomes less slippery and amber loses adhesive strength with prolonged heating. Each section loses mass and thickness as water leaves.
- Hold loose seagrass in near-boiling slime, then take it out and let it dry. All three gels gradually bleach the blade ivory white. Hot water alone fades it toward straw. Amber shell glue deposits the strongest binder. The blue and green coatings give much less grip. Rewetting weakens the bond and immersion leaches the coating. [Pull tests](../../tests/studio-strand-pull.test.js) compare lift under the same hand motion and verify that a hard pull still parts the strands.

In the live beach preview at seed 2187, repeated small heat pulses kept a generated seagrass strand in contact with amber glue for about 125 simulated seconds. The blade reached 99.5 °C, picked up 8.17 g of coating and reached over 99% whitening. Its bond fraction rose from zero while wet to 0.566 after 675 s of drying. This check advanced the material clock with contact positions held fixed. The whitening and bond strengths are invented material properties. Twisting, interlocking fibers and carrying a rope load remain separate problems.

## Trapped steam

Use **Material interactions → Probe** on a heated liquid to read its local absolute pressure, gauge pressure, gas volume and total opening area. A [local gas pocket](../../src/asset-studio/vessel-pressure.js) mixes air and vapor, raises the boiling point, limits flash evaporation and returns heat as vapor condenses on cold walls. Pressure difference times exposed area loads each wall at its patch centroid. The ordinary rigid body and fracture solvers determine what moves or fails. Gaps discharge gas at a rate limited by the opening area and the speed of sound. Steam wisps mark the outlet.

The [vessel tests](../../tests/studio-boiling.test.js) lift a free lid, vent through a 0.4 mm rim gap, put two parcels under a shared lid with a central slit and drive a guided piston against gravity with 0.1 mm side clearance. A weak hollow sculpt fractures and vents under the same heating that a stronger copy survives. A controlled live preview at seed 2187 heated a covered vessel and measured 155.95 kPa absolute before discharge. After 28 rigid steps at 120 Hz, about 0.261 g of steam had escaped through a 96 mm² opening and pressure was 101.31 kPa.

The sparse CPU solver looks for local enclosures around hot finite liquids using six directions in the floor frame with a 1.6 m search range per ray. Simple panels give the most reliable seams. Oblique and curved faces use samples. A wide opening vents to the environment. One loose batch has one temperature and the sea remains a reservoir. Connected pipe networks, terrain-only enclosures, resolved bubbles and a self-sustaining engine cycle remain open. The estimates do not establish real vessel pressure ratings.

## Coral lamps

[Salmon crown coral](../../src/asset-studio/island-shore/crown-coral.js) has fictional resinous arms. Grab a tip with a small grip and pull firmly, then bring it out of the water and let it dry. Polyps retract on contact and eventually shed as the arm dries or burns.

In the beach transect select **Coral lamp**. Seven independent cuttings use the same arm generator as the living colony. A reed strand makes four turns, returns to its starting point and has a spliced closure. The [CPU contact solver](../../src/asset-studio/island-shore/stock-contact.js) uses XPBD distance and tension constraints, self-contact, ground support, friction and angular motion. Only strand ends join each other. In the seed 2187 [handling tests](../../tests/studio-crown-coral.test.js), lifting by the winding alone carries all seven arms, a narrow pull extracts one and the released pieces can fall sideways. A splice is simpler than a contact-resolved knot. Contact between shafts uses capsules and can miss broad tips. Fast loads can stretch or slip through a turn. Test arbitrary rigid shapes and hand-tied closures next.

Use **Material interactions → Heat material volume** at intensity 1.2 on the broad part of a dry fork. Its six thermal sections follow the stem, neck, palm and three tines. Each wrap also has a fuel budget. The preview below shows a single burning section at 4.5 seconds with 98.6% of its fuel left and 2.48 kW of flame power. Solid conduction and nearby heat spread the fire. Fuel loss reduces mass and cross-section, leaves glowing char, opens burned cord spans and separates surviving branches when a joint is gone. Shape updates run in one-percent fuel increments. [Burn checks](../../tests/studio-crown-coral.test.js) follow ignition, local thinning, extinguishing and broken pieces through tile reload.

![Unlit bundle on the beach](coral-lamp.webp)
![The same bundle after ignition](coral-lamp-lit.webp)
