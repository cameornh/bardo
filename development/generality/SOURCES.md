# Simulation generality evidence

[Backlog](BACKLOG.md) · [All sources](../SOURCES.md)

## 2026-12-20

- [Point loads and support controls](../../tests/studio-hold-reaction.test.js) close item 4. Compare the [former grip correction](https://github.com/cameornh/bardo/blob/9729ca1/src/asset-studio/island-shore/held-pose.js) and [pull estimates](https://github.com/cameornh/bardo/blob/9729ca1/src/asset-studio/island-shore/strand-pull.js) with the [new point reactions](../../src/asset-studio/island-shore/grip-reaction.js). [Measurements and limits](../physics/SHORELINE.md#grip-reactions) cover force, work, rope slip and the different physics step sizes.

- [Mixed contact checks](../../tests/studio-mixed-contact.test.js) close item 3. Compare the [original pair selection](https://github.com/cameornh/bardo/blob/1f5eade/src/asset-studio/island-shore/stock-contact.js) with the [current surface and wake rules](../../src/asset-studio/island-shore/mixed-contact.js). The [measurements](../physics/SHORELINE.md#mixed-contacts) include the offset inertia control, a loaded stack, slip, release and contact work. [Knot reuse](../../tests/studio-crown-coral.test.js) and [span failure](../../tests/studio-edge-contact.test.js) check that compression still carries load.

- [Section tests](../../tests/studio-residual-section.test.js), [grab and release](../../tests/studio-shore-contacts.test.js) and the [heated span](../../tests/studio-edge-contact.test.js) cover finding 2. [Measurements and assumptions](../physics/SHORELINE.md#residual-strength) include beam orientation, different ways of loading the beam, heat, contact work and CPU timing.
- The USDA Forest Products Laboratory [Wood Handbook, chapter 5](https://www.fpl.fs.usda.gov/documnts/fplgtr/fplgtr190/chapter_05.pdf#page=29) describes the dependence of strength on grain angle. The section calculation uses Hankinson interpolation with exponent two and the existing bond model’s transverse strength estimate. [FPL-GTR-299](https://www.fpl.fs.usda.gov/documnts/fplgtr/fpl_gtr299.pdf#page=43) informs the distinction between char, heated wood and the remaining sound cross section. Neither reference calibrates these beach materials or the temperature curve used here.
- [Impact, energy and momentum controls](../../tests/studio-fracture-balance.test.js) close finding 1. [Contact measurements](../physics/SHORELINE.md#contact-work-and-fracture) give the two step sizes, the comparison under three drives and the beach timings.

- [Pressure and transfer controls](../../tests/studio-boiling.test.js) and [bulk melting](../../tests/studio-bulk-melt.test.js) close original finding 11. [Contact work](../../tests/studio-contact-work.test.js), [timber sweeps](../../tests/studio-edge-contact.test.js) and [mineral impacts](../../tests/studio-rocks.test.js) establish the earlier controls for finding 1. See [the original list](https://github.com/cameornh/bardo/blob/c887efd/development/generality/BACKLOG.md).

- The project owner's simulation-first instruction and edge wear counterexample motivated this track. [Baseline source](https://github.com/cameornh/bardo/tree/c4e47e4d4d726b82cf5472cd4f540de0ac1db41f/src/asset-studio) fixes the pre-audit state for comparison. Each backlog item links the live implementation. The findings identify plausible failure modes from code review. Their frequency during ordinary play is unmeasured.
- [Physics and materials references](../physics/SOURCES.md) hold measurements for contact, fracture, combustion and flow. Keep future subject-specific research in its owning track and link its tests here.
