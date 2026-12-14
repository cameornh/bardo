import {Quaternion, Vector3} from 'three';

// A sheet supplies indexed triangles. A strand supplies ordered centerline points,
// a physical width and mass per length. Either can be added to an existing world.
// NeDO has no rod element. A transported two-rail ribbon is an experimental
// approximation, with a preferred bending direction and no circular cross-section.
export function nedoSurface(body) {
  const {positions, pins = [], material = {}, initialPositions, initialVelocities} = body;
  if ((initialPositions && initialPositions.length !== positions.length) ||
      (initialVelocities && initialVelocities.length !== positions.length))
    throw new Error('Rest pose, current pose and velocities must use the same nodes.');
  if (body.triangles) return {positions, triangles:body.triangles, pinnedVertices:pins, material,
    initialPositions,initialVelocities,preserveRestCurvature:true};
  const count = positions.length / 3;
  if (!Number.isInteger(count) || count < 2 || !Number.isFinite(body.width) || body.width<=0 ||
      !Number.isFinite(body.lineDensity) || body.lineDensity<=0)
    throw new Error('A strand needs at least two points, positive width and positive mass per length.');
  const triangles=[];
  for (let i=0;i<count-1;i++) {
    const a=2*i;
    triangles.push(a,a+1,a+2, a+2,a+1,a+3);
  }
  return {positions:strandRails(positions,body.width), triangles:Uint32Array.from(triangles),
    initialPositions:initialPositions && strandRails(initialPositions,body.width),
    initialVelocities:initialVelocities && Float32Array.from({length:6*count},(_,i)=>initialVelocities[3*Math.floor(i/6)+i%3]),
    pinnedVertices:Array.from(pins).flatMap(i=>[i*2,i*2+1]),
    material:{...material, density:body.lineDensity/body.width}, preserveRestCurvature:true};
}

function strandRails(positions,width) {
  const count=positions.length/3;
  const points = Array.from({length:count}, (_, i) => new Vector3().fromArray(positions, 3*i));
  const directions = points.slice(1).map((p, i) => {
    const delta = p.clone().sub(points[i]);
    if (!Number.isFinite(delta.lengthSq()) || delta.lengthSq()<=1e-16) throw new Error('Adjacent strand points must be finite and distinct.');
    return delta.normalize();
  });
  const rails = new Float32Array(6*count);
  let previous = directions[0];
  const normal = Math.abs(previous.y) < .9 ? new Vector3(0,1,0) : new Vector3(1,0,0);
  normal.cross(previous).normalize();
  for (let i=0; i<count; i++) {
    const tangent = i && i<count-1 ? directions[i-1].clone().add(directions[i]) : directions[i ? i-1 : 0];
    if (tangent.lengthSq() < 1e-12) throw new Error('A folded-back strand needs a resolved bend.');
    tangent.normalize();
    normal.applyQuaternion(new Quaternion().setFromUnitVectors(previous, tangent));
    points[i].clone().addScaledVector(normal, -width/2).toArray(rails, 6*i);
    points[i].clone().addScaledVector(normal, width/2).toArray(rails, 6*i+3);
    previous = tangent;
  }
  return rails;
}

export function nedoNodes(body, surfacePositions) {
  if (body.triangles) return surfacePositions;
  return Float32Array.from({length:body.positions.length}, (_, i) => {
    const a = 6*Math.floor(i/3) + i%3;
    return (surfacePositions[a] + surfacePositions[a+3]) * .5;
  });
}
