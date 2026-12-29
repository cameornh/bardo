import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3,Quaternion} from 'three';
import {boxFaces,clip,hullShape} from '../src/asset-studio/fracture-cells.js';
import {obliqueAxes,obliqueBox} from '../src/asset-studio/chamber-overlap.js';
import {overlaps} from '../src/asset-studio/vessel-geometry.js';
import {heat} from '../src/asset-studio/material-reactions.js';
import {vesselRig} from './studio-cavity-fixture.js';

const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const frame=(handle,q=new Quaternion())=>({anchor:{handle},
 axes:[0,1,2].map(i=>new Vector3().setComponent(i,1).applyQuaternion(q))});

test('oblique pressure and flow volumes agree with independent solid clipping',()=>{
 let seed=33773;
 const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
 const point=()=>new Vector3(rand()-.5,rand()-.5,rand()-.5);
 const target=frame(2);
 for(let i=0;i<500;i++){
  const axis=i%2===0?point().normalize():new Vector3().setComponent(i%3,1);
  const q=new Quaternion().setFromAxisAngle(axis,rand()*2*Math.PI);
  const old=frame(1,q),half=point().toArray().map(v=>.24+.31*v),p=point().multiplyScalar(.3);
  const box=obliqueBox(p,half,obliqueAxes(old,target));
  let sum=0;
  for(let j=0;j<8;j++){
   const center=[.5*(j&1?1:-1),.5*(j&2?1:-1),.5*(j&4?1:-1)],size=[.5,.5,.5];
   let faces=boxFaces({center,half:size});
   for(let a=0;a<3;a++)for(const sign of [-1,1]){
    const n=old.axes[a].clone().multiplyScalar(sign);
    faces=clip(faces,n,n.dot(p)+half[a]);
   }
   const v=box.overlap(center,size);
   near(v,faces.length?hullShape(faces).volume:0,1e-12);
   sum+=v;
  }
  near(sum,8*half[0]*half[1]*half[2],1e-12);
  // A rigidly carried grid keeps its local coordinates.
  assert.equal(obliqueAxes(old,frame(1)),undefined);
 }
});

test('a replacement floor and diagonal divider covering the old centroid preserve sealed gas',async t=>{
 for(const yaw of [-Math.PI/4,Math.PI/4]){
  const {w,solver,liquids,sim,point,box,walls,connect}=await vesselRig();
  t.after(()=>sim.world.free());
  walls(.16);
  const lid=box(0,.17,0,.1,.01,.1);
  const rec=[...liquids.vessels.values()][2];
  for(const s of rec.field.sites)heat(s,s.mass*s.material.heatCapacity*20);
  connect();
  const centre=point(0,.08,0),p=solver.at(centre),g=p.g;
  p.receive(.00001,.00003,225,380,2e6,point(-.053,.09,-.01),w.palette.get('oil'));
  const energy=p.energy,keys=['air','oxygen','other','steam','fuel','chemical','waterRef','otherRef'];
  const inventory=keys.map(name=>p[name]);
  const floor=g.grid.anchor.parent();
  box(0,-.01,0,.1,.01,.1);
  box(0,.08,0,.004,.08,.08);
  liquids.vessels.delete(floor.handle);
  sim.world.removeRigidBody(floor);
  const rotation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw);
  for(const {body} of liquids.vessels.values()){
   const u=new Vector3().copy(body.translation()).sub(centre).applyQuaternion(rotation).add(centre);
   body.setTranslation(u,true);body.setRotation(rotation,true);
  }
  connect();
  const grid=solver.grids[0],parts=overlaps(g,grid),pockets=[...solver.pockets];
  assert.equal(grid.at(centre),undefined);
  assert.equal(parts.size,2);
  // Two overlapping squares at 45 degrees form an octagon. Subtract
  // the central 8 mm strip across a 160 mm chamber before halving.
  for(const v of parts.values())near(v/g.volume,Math.SQRT2-1-.025,1e-6);
  assert.equal(pockets.length,2);
  const sum=f=>pockets.reduce((a,b)=>a+f(b),0);
  for(const [i,key] of keys.entries())near(sum(b=>b[key]),inventory[i]);
  const budget=solver.budget;
  near(budget.exhaustAirKg,0);near(budget.intakeAirKg,0);
  assert.ok(budget.workJ<0);
  near(sum(b=>b.energy)+budget.workJ,energy,1e-8);
  for(const b of pockets){
   const f=b.flow;
   near(b.other,b.g.center.x<0?.00003:0);
   near(f.grid.cells.reduce((v,k)=>v+f.other[k],0),b.other);
   for(const k of f.grid.cells)assert.ok(f.capacity(k)>0&&Number.isFinite(f.temperature(k)));
  }
  // Actually removing the lid should release the trapped inventory.
  lid.setTranslation(point(0,.8,0),true);
  connect();
  near(solver.budget.exhaustAirKg,inventory[0]);
  assert.equal(solver.pockets.size,0);
 }
});
