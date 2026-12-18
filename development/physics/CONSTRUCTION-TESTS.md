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
