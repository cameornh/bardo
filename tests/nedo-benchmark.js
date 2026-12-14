import {createWorld, ClothPresets} from 'nedo-web-sim';
import {countTriangleIntersections} from 'nedo-web-sim/testing';
import {Triangle, Vector3} from 'three';
import {createFabricBody,fabricTopology} from '../src/fabric-mesh.js';
import {FabricContactWorld} from '../src/fabric-contact.js';
import {Deformable} from '../src/deformable.js';
import {nedoSurface, nedoNodes} from '../src/experiments/nedo-deformables.js';

export const cases = ['Layered fabric','String','Hair guides'];
const sphere = [0,.085,0,.07], skin = .002;
export const budgets = {
  reference:{substeps:5,iterations:5},
  reduced:{substeps:1,iterations:2},
};
const gravity = frame => [0,-9.81,2.5*Math.sin(frame*Math.PI/12)];
const distance = (p,i,j) => Math.hypot(p[3*i]-p[3*j], p[3*i+1]-p[3*j+1], p[3*i+2]-p[3*j+2]);

function sheet(upper) {
  const positions = [], triangles = [], divisions = 4, n = divisions+1;
  const size = upper ? .26 : .40;
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const x = size*(i/divisions-.5), z = size*(j/divisions-.5);
    positions.push(x + (upper ? .018 : 0), upper ? .255+.12*x : .195, z);
    const a = j*n+i;
    if (i<divisions && j<divisions) triangles.push(a,a+n,a+1, a+1,a+n,a+n+1);
  }
  return {positions:Float32Array.from(positions),triangles:Uint32Array.from(triangles),
    pins:upper ? [] : [0,n-1,n*(n-1),n*n-1],material:ClothPresets.cotton};
}

function strand(z,width) {
  const positions = [];
  for (let i=0;i<=12;i++) positions.push(-.18+.03*i,.20,z+.012*Math.sin(i*Math.PI/12));
  return {positions:Float32Array.from(positions),pins:[0,1],width,
    lineDensity:width*ClothPresets.cotton.density,material:ClothPresets.cotton};
}

export function fixtures(name) {
  if (name===cases[0]) return [sheet(false),sheet(true)];
  if (name===cases[1]) return [strand(0,.012)];
  if (name===cases[2]) return [-.012,-.004,.004,.012].map(z=>strand(z,.0015));
  throw new Error('Unknown benchmark fixture');
}

function topology(body) {
  if (body.triangles) return fabricTopology(body.positions,body.triangles,body.material.density);
  const edges = new Map(), masses = new Float64Array(body.positions.length/3);
  for (let i=1;i<masses.length;i++) {
    const mass = distance(body.positions,i-1,i)*body.lineDensity/2;
    masses[i-1]+=mass; masses[i]+=mass;
    edges.set(i,{a:i-1,b:i});
  }
  return {masses,edges:[...edges.values()]};
}

function xpbdBody(body) {
  const {masses,edges}=topology(body), solver=new Deformable(masses.length);
  masses.forEach((m,i)=>solver.node(i,body.positions.subarray(3*i,3*i+3),m,body.pins.includes(i)));
  // XPBD uses discrete compliances. These settings do not calibrate the
  // port's continuum cloth model; compare contacts and cost, not material fit.
  for (const {a,b,opposite,other} of edges) {
    solver.link(a,b,1e-5);
    if (other!==undefined) solver.link(opposite,other,.04);
  }
  // Use the same length-normalized rod constraint as Bardo's long-hair groom.
  if (!body.triangles) for (let i=2;i<solver.count;i++) solver.rod(i-2,i-1,i,6.65);
  return solver;
}

export async function setupTrial(name,backend,device,budget='reference') {
  const bodies=fixtures(name);
  const {substeps,iterations}=budgets[budget],dt=1/(60*substeps);
  if (backend==='xpbd-layer') {
    const solvers=bodies.map(body=>body.triangles?createFabricBody(body):xpbdBody(body)), world=new FabricContactWorld(skin);
    let frameIndex=0,clock=()=>frameIndex;
    const registrations=solvers.map(solver=>({
      begin(dt) {
        const acceleration=gravity(clock());
        solver.begin(dt,{damping:ClothPresets.cotton.dampingRate});
        for (let j=0;j<solver.count;j++) if (solver.inverseMass[j])
          solver.positions[3*j+2]+=acceleration[2]*dt*dt;
      },
      // The matched fixture has its own flat floor and supporting sphere.
      collide:dt=>solver.collide(null,dt,skin,[sphere]),
      spheres:[sphere],
    }));
    solvers.forEach((solver,i)=>world.add(solver,bodies[i].triangles,registrations[i]));
    return {bodies,backend,step(frame) {
      frameIndex=frame;
      for (let s=0;s<substeps;s++) world.step(dt,iterations);
    },attachToBeach(physics,recordCost) {
      solvers.forEach((solver,i)=>physics.addFabric(solver,bodies[i].triangles,registrations[i]));
      const start=physics.fabricSteps;
      clock=()=>physics.fabricSteps-start;
      const fabricWorld=physics.fabrics,step=fabricWorld.step;
      if(recordCost) fabricWorld.step=function(...args){
        const start=performance.now();
        step.apply(this,args);recordCost(performance.now()-start);
      };
      return {completed:clock,detach(){
        fabricWorld.step=step;
        solvers.forEach(body=>physics.removeFabric(body));
      }};
    },read:()=>solvers.map(s=>s.positions.slice()),dispose(){}};
  }
  if (backend==='xpbd') {
    const solvers=bodies.map(xpbdBody);
    return {bodies,backend,step(frame) {
      const acceleration=gravity(frame);
      for (let s=0;s<substeps;s++) for (const solver of solvers) {
        // begin() accepts per-node force; apply the shared lateral acceleration
        // to velocity after damping, matching the NeDO world's gravity vector.
        solver.begin(dt,{damping:ClothPresets.cotton.dampingRate});
        for (let i=0;i<solver.count;i++) if (solver.inverseMass[i])
          solver.positions[3*i+2]+=acceleration[2]*dt*dt;
        for (let k=0;k<iterations;k++) {solver.solve(dt);solver.collide(null,dt,skin,[sphere]);}
        solver.finish(dt);
      }
    },read:()=>solvers.map(s=>s.positions.slice()),dispose(){}};
  }
  const world=await createWorld({backend,device,fixedDt:dt,solverIterations:iterations,precision:'fp32',
    contact:{analyticSurfaceContact:true,clothContactRadius:skin,bodyContactRadius:skin,
      vtPairCapacity:2048,eePairCapacity:4096}});
  try {
    world.addCollider({type:'plane',normal:[0,1,0],offset:0});
    world.addCollider({type:'sphere',center:sphere.slice(0,3),radius:sphere[3]});
    const handles=bodies.map(b=>world.addCloth(nedoSurface(b)));
    return {bodies,backend:world.backend,step(frame){world.setGravity(gravity(frame));world.step(substeps);},
      async read(){return Promise.all(handles.map(async (h,i)=>nedoNodes(bodies[i],await h.readPositions())));},
      flush:()=>world.device?.queue.onSubmittedWorkDone(),dispose:()=>world.dispose()};
  } catch (error) {world.dispose();throw error;}
}

function measureShape(bodies, positions) {
  let maxStretch=0, penetration=0, pinError=0, indexOffset=0;
  const flattened=[], triangles=[],center=new Vector3(...sphere.slice(0,3)),closest=new Vector3();
  const recordGap=point=>{penetration=Math.max(penetration,sphere[3]-center.distanceTo(point),-point.y);};
  for (const [i,b] of bodies.entries()) {
    const p=positions[i], point=id=>new Vector3().fromArray(p,3*id);
    if (!p.every(Number.isFinite)) throw new Error('Non-finite node in '+i);
    for (const id of b.pins) pinError=Math.max(pinError,point(id).distanceTo(new Vector3().fromArray(b.positions,3*id)));
    for (const {a,b:id} of topology(b).edges) {
      maxStretch=Math.max(maxStretch,distance(p,a,id)/distance(b.positions,a,id)-1);
      if (!b.triangles) {
        const start=point(a), delta=point(id).sub(start);
        const t=Math.max(0,Math.min(1,center.clone().sub(start).dot(delta)/(delta.lengthSq()||1)));
        recordGap(start.addScaledVector(delta,t));
      }
    }
    for(let j=0;j<p.length/3;j++) recordGap(point(j));
    if (b.triangles) {
      for(let t=0;t<b.triangles.length;t+=3) {
        const ids=b.triangles.subarray(t,t+3);
        new Triangle(...Array.from(ids,point)).closestPointToPoint(center,closest);
        recordGap(closest);
      }
      triangles.push(...b.triangles.map(v=>v+indexOffset));
    }
    flattened.push(...p); indexOffset+=p.length/3;
  }
  return {maxStretch,penetration,pinError,intersections:triangles.length ?
    countTriangleIntersections(Float32Array.from(flattened),Uint32Array.from(triangles)) : null};
}

export async function runTrial(name,backend,{device,frames=36,onFrame,budget='reference'}={}) {
  const trial=await setupTrial(name,backend,device,budget);
  const times=[], peaks={maxStretch:0,penetration:0,pinError:0,intersections:null};
  let first, last;
  try {
    for(let i=0;i<frames;i++) {
      const start=performance.now();
      trial.step(i);
      await trial.flush?.();
      if (i>=3) times.push(performance.now()-start);
      const positions=await trial.read();
      const shape=measureShape(trial.bodies,positions);
      for(const [key,value] of Object.entries(shape)) if(value!==null) peaks[key]=Math.max(peaks[key]??0,value);
      if(i===0) first=positions;
      last=positions;
      await onFrame?.(i,positions);
    }
    const sorted=times.toSorted((a,b)=>a-b);
    const q=p=>sorted[Math.ceil(p*sorted.length)-1];
    return {name,backend:trial.backend,budget,frames,p50:q(.5),p95:q(.95),...peaks,first,last};
  } finally {trial.dispose();}
}
