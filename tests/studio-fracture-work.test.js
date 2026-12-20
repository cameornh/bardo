import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import {section} from '../src/asset-studio/island-shore/section-mechanics.js';
import {edgeFailure,contactFailure} from '../src/asset-studio/island-shore/edge-load.js';
import {mineralEdges} from '../src/asset-studio/island-shore/cutting.js';
import {solidVolume,axes,piece} from '../src/asset-studio/island-shore/rock-shape.js';
import {sectionFailure} from '../src/asset-studio/island-shore/hull-stress.js';
import {excavate,solidFaces} from '../src/asset-studio/island-shore/hull-section.js';
import {cutRod} from '../src/asset-studio/island-shore/cut-span.js';
import {XpbdRod} from '../src/xpbd-rod.js';
import {frontFlux,FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {surfaceState} from '../src/asset-studio/material-reactions.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {curveSurface} from '../src/asset-studio/curve-stroke.js';

const V=(...a)=>new Vector3(...a);
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const rot=new Quaternion(),origin=V();
function wedge(slope){
 return {ax:.03,ay:0,az:0,bx:0,by:.03,bz:0,nx:0,ny:0,nz:.02,
 planes:[[-1,0,0,1],[slope,1,0,slope,1],[slope,-1,0,slope],[0,0,1,1],[0,0,-1,1]]};
}
const material={tensileStrength:2.5e6,crackOpening:.00004};

test('stress integrates the surviving material, including holes, in the load frame',()=>{
 const q=new Quaternion().setFromAxisAngle(V(.6,.8,0),1.43);
 const rect=(lo,hi)=>[[lo,-.1],[hi,-.1],[hi,.1],[lo,.1]].map(([x,y])=>V(x,y,0).applyQuaternion(q).add(V(.4,2,1)));
 const normal=V(0,0,1).applyQuaternion(q),moment=V(13,0,0).applyQuaternion(q);
 const intact=section([rect(-.05,.05)],normal);
 const gap=section([rect(-.05,-.025),rect(.025,.05)],normal);
 close(intact.area,.02);
 close(intact.tension(V(),moment),6*13/(.1*.2**2));
 close(gap.tension(V(),moment),2*intact.tension(V(),moment));
 close(gap.tension(normal.clone().multiplyScalar(-500),V()),0);
});

test('a transverse load can detach a real thin lip while the same load leaves a thick lip intact',()=>{
 const row=wedge(.18),edge=mineralEdges(row,rot,origin).find(e=>e.normal.x>.99);
 const p=edge.a.clone().lerp(edge.b,.5),load=V(0,20,0);
 const hit=(r,work)=>contactFailure(r,rot,origin,p,load,work,material);
 assert.equal(hit(wedge(.8),.06),undefined);
 assert.equal(hit(row,.00001),undefined);
 const {partition}=hit(row,.06);
 const [retained,flake]=[partition.a,partition.b].map(c=>piece(row,c,axes(row),origin));
 close(solidVolume(retained)+solidVolume(flake),solidVolume(row),1e-12);
 assert.ok(solidVolume(flake)>0&&solidVolume(retained)<solidVolume(row));
 assert.ok(!mineralEdges(retained,rot,origin).some(e=>e.normal.x>.99));
 const sweep={e:edge,stroke:V(.008,0,0),spent:.16};
 assert.equal(edgeFailure(row,rot,origin,sweep,material),undefined);
 sweep.stroke.y=.006;
 assert.ok(edgeFailure(row,rot,origin,sweep,material));
 sweep.spent=0;
 assert.equal(edgeFailure(row,rot,origin,sweep,material),undefined);
});

test('off-centre cuts preserve both ends, mass, momentum, pins and grip coordinates',()=>{
 const rod=new XpbdRod({points:[[0,0,0],[1,0,0],[2,0,0]],pins:[0],clampFrames:[0],endMass:.4,extensionLimit:.01});
 rod.handGrip={index:0,t:.7};rod.otherHandGrip={index:2};
 rod.vel[0].y=-2;rod.vel[1].y=4;
 const totals=()=>[rod.mass.reduce((a,b)=>a+b),rod.mass.reduce((s,m,i)=>s+m*rod.vel[i].y,0)];
 const [kg,py]=totals();
 cutRod(rod,0,.3);
 const [mass,momentum]=totals();
 close(kg,mass);close(py,momentum);close(rod.w[0],0);close(rod.edges[0].iw,0);
 const segment=rod.edges[0];
 close(segment.unclampedInertia,1/(segment.mass*(.3**2/12+segment.r**2/2)));
 assert.ok(!rod.edges[1].unclampedInertia&&rod.edges[2].iw>0);
 close(rod.handGrip.t,4/7);close(rod.handGrip.index,2);close(rod.otherHandGrip.index,4);
 close(rod.p[1].x,.3);close(rod.p[2].x,.3);
 rod.p.slice(2).forEach(p=>p.x+=10);
 const mesh=curveSurface({segments:rod.edges,section:'tube',radius:.01,taper:.2,twist:0,flatten:0,
  points:rod.p.map(p=>[...p.toArray(),1])});
 assert.ok(mesh.positions.every(Number.isFinite));
 for(let k=0;k<mesh.indices.length;k+=3){
  const xs=mesh.indices.slice(k,k+3).map(i=>mesh.positions[3*i]);
  assert.ok(Math.max(...xs)-Math.min(...xs)<1);
 }
 assert.ok(rod.maxStrain()<1e-8);
});

test('dry porous fuel mass flux at 50 kW/m², with insulation by accumulated char',()=>{
 const lib=seedLibrary();installCoastalMaterials(lib,true);
 const world=new MaterialWorld(lib.materials),fire=new FireDynamics(world);
 const m=world.palette.get('driftwood'),s=surfaceState(m,'sample',V(),.01,.096);
 assert.ok(frontFlux(m,50000,.1)<frontFlux(m,50000,0));
 assert.ok(frontFlux(m,50000,0)>frontFlux(m,25000,0));
 s.water=0;
 // Prescribed hot surface and refreshed air. Terzi et al., Table 2,
 // untreated control, central 80% of a measured ultimate loss of 84%.
 let start;
 for(let i=0;i<14000;i++){
  s.t=m.initialTemperature+500;
  fire.react(s,{oxygenUsed:0,smoke:0,vapour:0},.125,0,293);
  fire.flux.length=0;
  if(start==null&&s.fuel<.916)start=i;
  if(s.fuel<.244){
   const rate=1000*.8*.84*s.mass/(s.area*(i-start)*.125);
   close(rate,9.9,1);
   return;
  }
 }
 assert.fail('The heated sample never reached the comparison interval');
});

test('the same tension exceeds the remaining section only after material is removed',()=>{
 const scale=V(1,1,1);
 const bar={type:'box',materialId:'sample',center:[0,0,0],half:[.05,.5,.05]};
 bar.faces=solidFaces(bar);
 // Two 30 mm slots leave a centred, 40 mm wide ligament.
 const slot=(shapes,k)=>excavate(shapes,[
  {n:V(0,1,0),d:.01},{n:V(0,-1,0),d:.01},{n:V(k,0,0),d:-.02}
 ],scale).halves[0];
 const sim={world:{gravity:V(0,-9.81,0)},materialWorld:{palette:new Map([['sample',{...material,density:2300}]])}};
 const body={rotation:()=>rot,angvel:()=>V(),translation:()=>origin,isFixed:()=>false,localCom:()=>V()};
 function load(shapes,force){
  const forceSamples=[-1,1].map(k=>({point:V(0,.5*k,0),force:V(0,force*k,0)}));
  return sectionFailure(sim,{mass:23,field:{shapes},cutAnchor:V(0,-.5,0),body,priorSpin:V(),
   scale,forceSamples,weakSections:[{n:V(0,1,0),d:0}]},1/120);
 }
 const shapes=slot(slot([bar],-1),1);
 assert.equal(load([bar],11000),undefined);
 assert.equal(load(shapes,9000),undefined);
 assert.ok(load(shapes,11000));
});
