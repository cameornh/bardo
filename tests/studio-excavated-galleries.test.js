import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {StudioView} from '../src/asset-studio/view.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {ventilators} from '../src/asset-studio/coastal-bed-stocks.js';
import {findGallery,gallery,vent,suitableBottom} from '../src/asset-studio/bed-gallery.js';
import {apron,bank,bore,capacity,galleryProbe,invert,localBed,reach,section} from '../src/asset-studio/gallery-section.js';
import {galleryUniforms,surveyGalleries} from '../src/asset-studio/gallery-view.js';

const flat={height:()=>-1};
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
const point=a=>new Vector3(a.x,a.y,a.z);

test('shaft, bend, chamber and blind branch share a floor with the swept void',()=>{
 for(const s of ventilators)for(const yaw of [0,.92,Math.PI])for(const scale of [1,.5]){
  const a={x:.17,z:-.41,yaw,len:s.span,sizeScale:scale,speciesId:s.id};
  const p=gallery(a,flat),L=p.length;
  assert.equal(vent(p,flat,0,1,1,1).flow,0);
  assert.equal(capacity(section(p)),0);
  p.bound=1;
  const q=section(p),bed=localBed(p,q,flat,true);
  const probe=galleryProbe(p),inspect=galleryProbe(p,{x:p.x,z:p.z-1});
  close(invert(q,0,0),-q.depth);
  assert.equal(probe(p.x,-1.00001,p.z,-1),false);
  assert.ok(inspect(p.x,-1.00001,p.z,-1));
  assert.ok(probe(p.x,-1+L*(q.r-q.depth),p.z,-1));
  for(const b of p.ports){
   assert.ok(probe(b.x,-1-.02*L,b.z,-1));
   assert.ok(!probe(b.x,-1+.18*L,b.z,-1+.2*L));
  }
  for(const u of [0,.4,.52,.62,.714,reach,.82])for(const v of [0,.04,-.04]){
   const y=invert(q,u,v);
   close(bore(q,u,y,v),0);
   const x=p.x+L*(u*Math.cos(yaw)-v*Math.sin(yaw));
   const z=p.z+L*(u*Math.sin(yaw)+v*Math.cos(yaw));
   close(bed.floor(x,z),-1+L*y);
  }
  if(s.duct.flare){
   const floor=invert(q,.14,.61);
   assert.ok(floor < -q.depth);
   close(bore(q,.14,floor,.61),0);
   assert.ok(bore(q,.14,-q.depth,.86)>0);
   close(invert(q,.14,-.61),0);
  }else{
   close(invert(q,.14,.61),0);
   close(invert(q,.14,.19),0);
  }
  p.bound=q.r/p.cut;
  assert.ok(galleryProbe(p)(p.x,-1.00001,p.z,-1));
  assert.equal(vent(p,flat,0,1,1,1).flow,0);
 }
});

test('no cut through hardground, and both asymmetric aprons return the excavated bulk volume',()=>{
 const rock={...flat,sedimentAt:()=>({cut:1,sheet:0})};
 for(const s of ventilators){
  const a={x:0,z:0,yaw:0,len:s.span,sizeScale:1,speciesId:s.id};
  assert.ok(!suitableBottom(s,rock,0,0,-1));
  const empty=section({...gallery(a,rock),bound:1});
  close(invert(empty,0,0),0);
  close(capacity(empty),0);
  const p=gallery(a,flat);
  for(const bound of [.09,.37,.74,1]){
   p.bound=bound;
   const q=section(p);
   Object.assign(q,apron(p,q));
   let bulk=0;
   const step=.005;
   for(let x=.5*step;x<4;x+=step)for(let z=.5*step;z<2;z+=step)bulk+=bank(q,x,z);
   const spoil=4*bulk*step**2;
   close(spoil/capacity(q),1,.004);
   // Independently count submerged voxels. A shallow trench contains
   // only a fraction of each elbow, and intact roof is still sediment.
   let voids=0;
   const cell=.007;
   for(let x=-.94+cell/2;x<.94;x+=cell)
    for(let v=-.31+cell/2;v<.79;v+=cell)
     for(let y=-cell/2;y>-.70;y-=cell)if(bore(q,x,y,v)<0)voids++;
   close(spoil/(voids*cell**3),1,.025);
   assert.ok(bank(q,reach+q.r+.025,0)>bank(q,reach-q.r-.025,0));
  }
 }
});

test('live residents descend, work below the roof, and keep their support through travel',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),key='gulf:0';
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,ecology});
 sim.spawnSector(0,land,'gulf');
 const pair=()=>sim.agents.filter(a=>a.sectorKey===key&&a.pumping!=null);
 sim.agents=pair();
 const view={islandShore:{}};
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view});
 const sites=()=>sim.sectorRecords.get(key).galleries;
 const wind={speed:2,x:1,z:1};
 const tick=()=>{
  ecology.advanceRealSeconds(.05,land.climate,wind);
  sim.step(.05,land,wind,null,ecology);
 };
 assert.equal(pair().length,2);
 const uniforms=galleryUniforms();
 for(const a of pair()){
  const eye=point(a);eye.y+=2*a.len;
  const ray=new Ray(eye,new Vector3(0,-1,0));
  const before=JSON.stringify([sites(),a.stride,a.spine]);
  const scene={...view,ray:()=>ray,groups:new Map(),garden:{fauna,reeds:{pick:()=>null},props:{pick:()=>null}},
   waterHit:()=>new Vector3(a.x,a.bedY,a.z)};
  const pick=()=>StudioView.prototype.pick.call(scene,{}, {grab:true,ignoreFluids:true});
  assert.ok(!fauna.pickGrab(ray,null,1));
  assert.ok(pick().ground);
  view.followAnimal={subject:a};
  assert.equal(fauna.pickGrab(ray,null,1)?.animal,a);
  assert.equal(pick().animal,a);
  view.followAnimal=null;
  surveyGalleries(uniforms,sim,eye,a);
  assert.ok(uniforms.burrowCount.value>0&&Math.abs(uniforms.burrowLips.value[2])===1);
  const rows=collectFaunaEllipsoids(sim,eye,2,[],null,null,1,1200);
  if(a.worm){
   const blades=rows.filter(e=>e.seaForm?.tag[3]===-21);
   assert.ok(blades.length>=5);
   assert.ok(blades.every(e=>e.seaForm.optics[1]>0&&e.seaForm.frame[1]>0));
  }
  surveyGalleries(uniforms,sim,new Vector3(0,10,0),a);
  assert.equal(uniforms.burrowCount.value,0);
  assert.equal(JSON.stringify([sites(),a.stride,a.spine]),before);
  const start=point(a);
  assert.equal(fauna.beginGrab(start,.003),1);
  fauna.moveGrab(start.add(new Vector3(.43,.08,0)));
  for(let j=0;j<5;j++)tick();
  fauna.endGrab();
  tick();
  assert.equal(a.pumping,0);
 }
 const history=[[],[]];
 for(let i=0;i<410;i++){
  tick();
  for(const [j,a] of pair().entries())history[j].push((a.y-a.bedY)/a.len);
 }
 for(const [j,a] of pair().entries()){
  const track=history[j];
  assert.ok(track.slice(0,65).some(y=>y>0));
  assert.ok(track.slice(-60).every(y=>y<-.15));
  assert.ok(a.pumping>.4);
  const p=findGallery(sites(),a);
  assert.ok(vent(p,land,0,1,1,1).flow>0);
  t.diagnostic(JSON.stringify({id:a.speciesId,buried:track.at(-1),depth:section(p).depth,pumping:a.pumping}));
 }
 const visit=x=>sim.ensureSectorsAround(...worldAtShore(land,-12,x),land);
 visit(864);
 sim.time+=18;
 visit(12);
 assert.equal(pair().length,2);
 for(const a of pair()){
  const p=findGallery(sites(),a);
  assert.ok(a.y<a.bedY);
  close(a.bed,localBed(p,section(p),land,true).floor(a.x,a.z));
  if(a.worm)close(a.y,a.spine.body.nodes[a.spine.root].y);
 }
});
