# Bardo

## First principle for every change

Bardo is a simulation sandbox. Start upstream. Identify the state, interactions, constraints and conservation laws that could produce the requested observation. Implement the smallest reusable physical or biological model that explains when the outcome happens, when it fails and what else it implies. Use the requested example as a test case. Never encode a desired outcome as a recipe, item check, use counter, scripted success, hidden attachment or one-off force. A stone edge can lose material under load, stay sharp or expose a keener edge. Sharpness should come from the surviving geometry.

Before coding, trace the existing causal path and look for another system with the same underlying need. Let intrinsic properties, anatomy, environment, initial conditions and boundary conditions vary. Keep the law shared. Check a changed material, scale, orientation or arrangement and a control where the effect should disappear. Account for displaced mass, momentum and energy, and state the resolution and assumptions of approximations. Resolve shortcuts in new work at their source before shipping. If the underlying mechanism is still missing, state the limitation plainly and leave that behavior out.

The [generality backlog](development/generality/BACKLOG.md) is a finite cleanup of the original audit. A new entry must point to a pre-existing issue missed in that audit. Never use it to defer a shortcut in a new feature. Retire resolved entries with evidence.

## An ongoing world

Apply this to every simulation system, at first load and whenever a previously unseen region is generated. Sample the joint state that sustained operation of its own laws would produce at this place, season, time and phase. Preserve shared forcing, correlations, age structure, material histories, flows and conserved inventories. Use a consistent prior history, a measured conditional distribution or a justified limiting solution. A common arbitrary age or independent cosmetic variation can still cause a world-wide settling transient.

Compare generated populations and spatial patterns with long-running controls at matching phases. Check spread and correlations as well as means, the handoff to live stepping, a changed boundary and a case where the effect should vanish. Viewing, streaming, resolution and restore must not start or repeat that history. Preserve saved state. Actual births, disturbances, deliberate test starts and new player actions can have genuine transients. State the limits when a process lacks turnover or a stable distribution. See the [original systems to recheck](development/generality/WORLD-HISTORY.md).

## Development

Previous tests are development snapshots. Do not change their behavior or implementation unless the user explicitly requests it. New experiments belong in isolated modules; shared changes must not silently alter previous tests.

This is a local engine experiment. Keep the interface limited to functional test controls and diagnostics; avoid branding, promotional copy, and decorative UI.

Use actual covariance-projected Gaussian primitives, with spherical harmonics for directional environment response. Model eye reflections and other highlights through the interaction of light with surface geometry and materials. Never bake shine, reflected light or shadows into color, decals or extra geometry. Keep simulation independent of camera motion and visual LOD. Preserve the user's saved clay and terrain edits when adding isolated test scenes.

For each animal model, study reference images on the first pass and compare the in-engine silhouette, pose, proportions and finish with them. Look for soft joins, translucent tissue, iridescent surfaces and fur or fine bristles where the animal shows them. Put color variation into the material on the moving surface. Reserve raised geometry for real structures that change the contour. Check the result close up and at a normal viewing distance.

Use available GPU compute for suitable parallel workloads in new tests, not only for drawing. Keep an explicit CPU reference/fallback, report the active backend, and validate GPU results numerically. Be clear about simulations that still run on the CPU. Camera coarsening must stay proportional to speed, with an early, gentle onset and gradual completion.

Run the relevant numerical tests and `npm run build`, and visually inspect new rendering work in the existing local preview.

The user has authorized pushing completed, verified changes to `https://github.com/cameornh/bardo`. Commit and push future changes there as part of completing the work. Preserve remote history; do not force-push.

Keep `main` and `codex/rtx-5070-ti-gpu` in feature parity. Live scene features and controls share one implementation; machine-specific differences belong in hardware/execution policy. Deliver feature changes to both branches. Historical snapshot URLs remain isolated.

Keep presentation capped at 60 FPS. Use spare capacity to maintain physics speed and handle harder rendering workloads, rather than raising presentation FPS or automatically increasing image resolution.

Read `DEVELOPMENT_BACKLOG.md` at the start of development work. Maintain its priorities, evidence and unfinished user intentions when completing a task; remove obsolete leads. The backlog is working memory, not authorization to implement unrelated features.

Whenever a Shell Island Beach plant or animal is added or updated, refresh its field guide entry and recapture its in-engine screenshot in the same change. Keep the checked-in guide, portable HTML and ecology backlog aligned. See `tools/asset-studio/field-guide.mjs` for selective capture. Verify the guide tests and inspect the new images. Microscopic life can be represented by aggregate effects. Treat placed-only plants and shore finds as unfinished until their natural origins are simulated.

Every new visible Shell Island animal needs an independent simulation identity, habitat-appropriate movement, and live grab, carry and release behavior. Exercise those paths in tests, including reaction after release, travel and save/restore. A population pool can support animals but cannot substitute for them. Only microscopic life may use aggregate effects alone.

## Animal movement and attention

Apply this to every animal in every environment, including future additions and alternate life stages. Give the animal an intention and a persistent articulated body. Let it look at what it perceives or remembers, with independent eyes, head and neck where anatomy permits. Steering, propulsion and contact determine how the rest of the body follows through space. Allow sideways travel, backing up, gliding and drifting. Never pivot or snap the entire model onto a new heading.

Use planted contacts and inverse kinematics for legs. Reaching, pushing, slipping and losing support must affect motion. Simulate tails and other trailing parts with mass, joint limits, damping, drag and collision. Where a tail, fin, wing or body wave supplies thrust, model its effort and the reaction of the medium. A passive part can lag, catch and pull back on the body. Keep the solved pose independent of the camera and share it across drawing, sensing, feeding, grabbing and collision.

Test turns, stops, restraint and release, a change in attention and a change in support or flow appropriate to the animal. Check continuity between simulation ticks, across detail changes and on restore. See [movement checks and the existing animals](development/generality/ANIMAL-MOTION.md). The cleanup list covers earlier work only.
