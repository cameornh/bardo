# Audio backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Shell Island Beach starts silent on every visit. Use **Enable studio sound** to listen in the current tab. Opening or refreshing the beach leaves the other studio tests’ audio preference alone.

December 28. [Sound around obstacles and inside sculpts](HISTORY.md#sound-around-obstacles-and-inside-sculpts) passed the five-clip comparison and moving listener check. The live path uses the edited ground, wood and rock volumes, and a single dominant detour. Enclosed air volumes derive late decay from the surrounding surfaces. See the [listening test](../../tests/studio-live-acoustics.html) and [numerical checks](../../tests/studio-live-acoustics.test.js).

December 29. [Sound through openings](HISTORY.md#sound-through-openings) covers staggered barriers, thin plates and pierced or split stone. The [five-clap comparison](../../tests/studio-sound-openings.html) isolates edge travel from transmission. The [live mix profile](../../tools/asset-studio/bench-acoustics.mjs) found separate spikes in call synthesis on the beach and geometry refresh at the offshore columns.

December 29. [Moving listener tests](HISTORY.md#preparing-sound-during-play) now cover background preparation of bird calls and nearby stone. The [worker checks](../../tests/studio-sound-preparation.test.js) cover waveform identity, cancellation, immediate playback without a reply, cuts and rotation. First use can still reach unprepared stone. Measure the cost of starting wind and surf, then repeat beside newly split columns. Compare isolated sources and the full beach mix at several distances on both sides of the waterline. Check repeated contact noise when wet piles settle. Keep synthesis local to the studio.

Check narrow diagonal gaps, clusters of more than four obstructions and visibility outside the physical shore survey. Underwater late decay and interference between multiple edge paths remain open.

## Evidence

- [Listening studies and measurements](HISTORY.md)

## Calling birds

December 15. Laughing gulls, royal terns and sanderlings now move their bills on the Web Audio source clock. The view caches a 10 ms amplitude envelope for each played buffer, including variable gull phrases, alarms, returns and begging calls. Only allocated voices drive a jaw. Propagation delay and echoes stay on the listener side. Placed birds use a temporary extra ribbon at their existing bill hinge. The renderer keeps this pose out of worker, asset and collision state.

In the live beach with seed 2187 a loafing gull opened its bill eleven times during one 4.38 s call. Full pause held the opening across a long suspension, then the gull finished its phrase and closed its bill. [Regression checks](../../tests/studio-bird-gape.test.js) cover timing, voice replacement, placement and head turns. In the [cadence check](HISTORY.md#preparing-sound-during-play), 30 Hz resolved every tested sanderling note. At 15 Hz frames could miss the rests between notes. Preserve playback timing. Extend the voice library before expecting more species to call.

## Fire

December 15. The [live combustion model](../physics/BACKLOG.md#fire) groups nearby sources by heat output and drives one spatial voice. A continuous noise signal follows the flame, porous solids add irregular crackles and rapid vaporization adds a decaying hiss. The Web Audio worklet and the scheduled-buffer fallback share the same stateful generator. See [references](SOURCES.md#2026-12-15) and [tests](../../tests/studio-fire-sound.test.js).

For a steady 12.6 kW flame at one metre, 16 seconds at 24 kHz gave 0.0133 RMS versus 0.0446 from the three repeating crackle variants, before room effects, master gain and compression. At the old 125 and 375 ms repeat periods the 5 ms amplitude-envelope correlations fell from 0.83 and 0.98 to 0.028 and 0.005. In the beach preview a 48 kHz worklet drove the fire voice and disconnected after dousing. Check the full mix by ear with surf and multiple separated fires. Only the strongest nearby group currently gets a voice.
