// Offline geometry measurement for development/physics/SHORELINE.md.
// No physics ticks, rendering, camera, saved worlds or terrain edits.
import {Vector3} from 'three';
import {handSizes} from '../../src/asset-studio/grab-gesture.js';
import {CELL} from '../../src/asset-studio/ground-tools.js';
import {SandTerrain} from '../../src/asset-studio/sand-terrain.js';
import {sphereScoop} from '../../src/asset-studio/sphere-scoop.js';

const flat = () => 0;
const material = {density:1600, friction:.6, moisture:0, cohesion:0};
const phases = 24;

function measure(radius, pitch) {
  // On a flat bed the scoop and triangular basis are scale invariant. Scale
  // positions into the live grid, then convert depths and volumes back.
  const scale = CELL / pitch;
  const depths = [];
  let maxError = 0, litres;
  for (let i = 0; i < phases; i++) for (let j = 0; j < phases; j++) {
    const bed = new SandTerrain({height:flat}, material);
    const point = new Vector3(i * CELL / phases, 0, j * CELL / phases);
    const cut = sphereScoop({sandTerrain:bed}, point, radius * scale, flat);
    let removed = 0;
    for (const tile of bed.tiles.values()) {
      for (const h of tile.heights) removed -= h * CELL * CELL;
    }
    maxError = Math.max(maxError, Math.abs(removed - cut.volume) / cut.volume);
    litres = 1000 * cut.volume / scale ** 3;
    depths.push(-100 * bed.height(point.x, point.z) / scale);
  }
  depths.sort((a, b) => a - b);
  const mid = depths.length / 2;
  return {
    pitchCm:pitch * 100, radiusCm:radius * 100, litres,
    minCm:depths[0], medianCm:(depths[mid-1] + depths[mid]) / 2, maxCm:depths.at(-1),
    maxRelativeVolumeError:maxError
  };
}

for (const pitch of [CELL, .08, .04, .02]) {
  for (const radius of handSizes) console.log(JSON.stringify(measure(radius, pitch)));
}
