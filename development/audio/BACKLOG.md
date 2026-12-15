# Audio backlog

[All tracks](../../DEVELOPMENT_BACKLOG.md) · [Sources](SOURCES.md)

## Resume here

Check diffraction around corners and occlusion by terrain and coastal props, then late reverberation in arbitrary enclosed sculpts.

Compare isolated sources and the full beach mix at several distances on both sides of the waterline. Check repeated contact noise when wet piles settle. Keep synthesis local to the studio.

## Evidence

- [Listening studies and measurements](HISTORY.md)

## Fire

December 15. The [live combustion model](../physics/BACKLOG.md#fire) groups nearby sources by heat output and drives one spatial voice. A continuous noise signal follows the flame, porous solids add irregular crackles and rapid vaporization adds a decaying hiss. The Web Audio worklet and the scheduled-buffer fallback share the same stateful generator. See [references](SOURCES.md#2026-12-15) and [tests](../../tests/studio-fire-sound.test.js).

For a steady 12.6 kW flame at one metre, 16 seconds at 24 kHz gave 0.0133 RMS versus 0.0446 from the three repeating crackle variants, before room effects, master gain and compression. At the old 125 and 375 ms repeat periods the 5 ms amplitude-envelope correlations fell from 0.83 and 0.98 to 0.028 and 0.005. In the beach preview a 48 kHz worklet drove the fire voice and disconnected after dousing. Check the full mix by ear with surf and multiple separated fires. Only the strongest nearby group currently gets a voice.
