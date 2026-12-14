import {addCreases,addSoftVolume} from './xpbd-materials.js';
import {Triangle} from 'three';
import {Deformable} from './deformable.js';

// Mass is apportioned by rest area, so changing tessellation preserves mass.
// Rest positions, live pose and velocities are distinct when a surface forms
// during play or joins a different contact world.
export function fabricTopology(positions,triangles,density) {
  const count=positions.length/3,edges=new Map();
  if(!Number.isInteger(count) || !positions.every(Number.isFinite) || !Number.isFinite(density) || density<=0)
    throw Error('Fabric needs finite positions and positive mass per area');
  if (!triangles?.length || triangles.length%3) throw Error('Expected indexed fabric triangles');
  const masses=new Float64Array(count), tri=new Triangle(), points=[tri.a,tri.b,tri.c];
  for(let i=0;i<triangles.length;i+=3) {
    for(let j=0;j<3;j++) {
      const id=triangles[i+j];
      if(!Number.isInteger(id)||id<0||id>=count) throw Error('Invalid fabric triangle index');
      points[j].fromArray(positions,id*3);
    }
    const mass=tri.getArea()*density/3;
    if(!(mass>0)) throw Error('Fabric rest triangles must have area');
    for(let j=0;j<3;j++) {
      const id=triangles[i+j],next=triangles[i+(j+1)%3],opposite=triangles[i+(j+2)%3];
      masses[id]+=mass;
      const key=Math.min(id,next)+','+Math.max(id,next);
      const e=edges.get(key);
      if(e) {
        // A non-manifold seam has no unique opposite pair for this bend.
        e.other=e.other===undefined ? opposite : null;
      } else edges.set(key,{a:id,b:next,opposite});
    }
  }
  if (masses.includes(0)) throw Error('Each fabric node must belong to a triangle');
  return {masses,edges:[...edges.values()]};
}

export function createFabricBody({positions,triangles,pins=[],material,initialPositions,initialVelocities}) {
  const {masses,edges}=fabricTopology(positions,triangles,material?.density);
  const {stretchCompliance=1e-5,bendCompliance=.04}=material;
  if (![stretchCompliance,bendCompliance].every(c=>Number.isFinite(c)&&c>=0))
    throw Error('Fabric compliance must be finite and non-negative');
  const solver=new Deformable(masses.length),pinned=new Set(pins);
  for(const id of pinned) if (!Number.isInteger(id)||id<0||id>=solver.count) throw Error('Invalid fabric pin');
  masses.forEach((mass,id)=>solver.node(id,positions.slice(id*3,id*3+3),mass,pinned.has(id)));
  for (const {a,b,opposite,other} of edges) {
    solver.link(a,b,stretchCompliance);
    if (other!=null && material.yieldAngle===undefined && material.volumeCompliance===undefined) solver.link(opposite,other,bendCompliance);
  }
  for(const [target,source] of [[solver.positions,initialPositions],[solver.velocities,initialVelocities]]) {
    if(!source) continue;
    if(source.length!==target.length || !source.every(Number.isFinite)) throw Error('Invalid initial fabric state');
    target.set(source);
  }
  if(material.yieldAngle!==undefined)addCreases(solver,edges,material);
  if(material.volumeCompliance!==undefined)addSoftVolume(solver,triangles,material);
  solver.previous.set(solver.positions);
  return solver;
}
