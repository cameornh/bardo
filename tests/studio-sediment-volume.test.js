import test from 'node:test';
import assert from 'node:assert/strict';
import {DataUtils,Ray,Vector3} from 'three';
import {gallery,stepGalleries,vent} from '../src/asset-studio/bed-gallery.js';
import {galleryProbe,localBed,section} from '../src/asset-studio/gallery-section.js';
import {establishedBed,excavate,circuit} from '../src/asset-studio/gallery-earthwork.js';
import {ventilators} from '../src/asset-studio/coastal-bed-stocks.js';
import {galleryUniforms,surveyGalleries} from '../src/asset-studio/gallery-view.js';
import {sphereScoop,dampPackets} from '../src/asset-studio/sphere-scoop.js';
import {groundHit,depositVolume} from '../src/asset-studio/sediment-hand.js';
import {NX,NZ,level,column,take,put,parcel,refine,excess,relax,grade,surface,solid,width} from '../src/asset-studio/sediment-volume.js';
import {TerrainSurvey,side,sedimentStart,sedimentStride} from '../src/asset-studio/island-shore/terrain-survey.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CELL} from '../src/asset-studio/ground-tools.js';

const flat={height:()=>-1,shoreDistance:()=>0};
const ecology={canopyAt:()=>1,foodAt:()=>1};
const key='gulf:0';
const close=(a,b,t=1e-12)=>assert.ok(Math.abs(a-b)<t,`${a} vs ${b}`);
const origin=new Vector3(.1,-1,.1);
function animal(s,yaw=0,scale=1){
 return gallery({speciesId:s.id,len:s.span,sizeScale:scale,x:origin.x,z:origin.z,yaw},flat);
}
function bed(p){
 const record={galleries:p?[p]:[]};
 const sim={articulatedWorms:true,sectorRecords:new Map([[key,record]]),ecology,land:flat,
  beforeWorldEdit(){this.fences=(this.fences??0)+1;}};
 const sandTerrain={net:0,change(i,j,dh){this.net+=dh*CELL**2;}};
 const physics={sandTerrain,shore:{props:{view:{garden:{fauna:{sim}}}}},matter:{groundHeight:flat.height}};
 return {sim,physics,record};
}

test('the active strokes conserve every parcel and extend the blind run independently',()=>{
 for(const s of ventilators)for(const [yaw,scale] of [[.94,1],[-.5,.5]]){
  const p=animal(s,yaw,scale);
  p.bound=.8;
  excavate(p,flat,50,0,1);
  const original=structuredClone(p.soil.cells);
  assert.equal(p.soil.revision,0);
  let depth,fork=0,side=false;
  for(let i=0;i<500;i++){
   excavate(p,flat,.05,.8,1);
   assert.equal(excess(p),0);
   if(p.dig.depth===depth&&p.dig.fork>fork)side=true;
   depth=p.dig.depth;fork=p.dig.fork;
  }
  assert.equal(side,!!s.duct.flare);
  const prior=animal(s,yaw,scale);
  prior.bound=p.bound;
  establishedBed(prior,flat,1);
  assert.deepEqual(prior.soil,p.soil,'uninterrupted and newly generated sites agree');
  excavate(prior,flat,.05,.8,1);
  assert.deepEqual(prior.soil,p.soil,'the first frame adds no stored work');
  assert.ok(p.soil.cells.some((v,i)=>v>original[i]));
  assert.ok(circuit(p).ends.every(n=>n>0));
  assert.ok(vent(p,flat,0,1,1,.1).flow>0);
  const before=structuredClone(p.soil.cells);
  const {record}=bed(p);
  stepGalleries(record,key,{land:flat,ecology},3600);
  assert.deepEqual(p.soil.cells,before,'stable roof survives absence');
  assert.equal(excess(p),0);
  assert.ok(vent(p,flat,0,1,1,.1).flow>0);
 }
});

test('support depends on load, span and connected faces, even with no animal',()=>{
 function bridge(length,cohesion){
  const p={length},s=refine(p,{cohesion});
  // A three-cell cantilever from both sides. Leave a thick roof.
  for(let i=0;i<NX*NZ;i++){
   const x=i%NX-NX/2,z=Math.floor(i/NX)-NZ/2;
   if(Math.max(Math.abs(x),Math.abs(z))<=2){
    for(let k=level-5;k<level-2;k++)take(s,i,k);
   }
  }
  const net=excess(p),i=column(0,0);
  assert.equal(solid(p,i,-4*width(p)),false);
  relax(p);
  close(excess(p),net);
  return solid(p,i,-4*width(p));
 }
 assert.equal(bridge(.06,100),false);
 assert.equal(bridge(.24,100),true);
 assert.equal(bridge(.06,0),true);
 const p={length:.08},s=refine(p,{cohesion:10000});
 const i=column(0,0);
 take(s,i,level-1);
 put(s,i,level+2,true);
 relax(p);
 assert.equal(surface(p,i),0,'a floating bonded grain has no connection');
 assert.equal(excess(p),0);
});

test('a hand can sample water, remove a roof and scoop the actual spoil, with no duplicate stock',()=>{
 for(const s of ventilators){
  const p=animal(s,.69);
  p.bound=.85;
  excavate(p,flat,75,.82,1);
  const {record,sim,physics}=bed(p);
  const h=width(p),probe=galleryProbe(p);
  const inside=origin.clone();
  inside.y+=localBed(p,section(p),flat,true).floor(p.x,p.z)-p.bed+p.r;
  const before=JSON.stringify(p);
  assert.equal(sphereScoop(physics,inside,.48*p.r),null);
  assert.equal(JSON.stringify(p),before);
  const ray=new Ray(origin.clone().add(new Vector3(0,.06,0)),new Vector3(0,-1,0));
  close(groundHit(sim,ray,origin,flat.height).y,p.bed,h);
  assert.equal(probe(p.x,p.bed-h,p.z,p.bed),false);
  const cut=sphereScoop(physics,origin,.027);
  assert.ok(cut?.volume>0);
  assert.equal(physics.sandTerrain.net,0);
  close(cut.volume,-excess(p));
  close(dampPackets(cut,{},8).reduce((n,e)=>n+e.volume,0),cut.volume);
  assert.equal(probe(p.x,p.bed-h,p.z,p.bed),true);
  assert.ok(groundHit(sim,ray,origin,flat.height).y<p.bed-p.r);
  assert.equal(vent(p,flat,0,1,1,.1).flow,0);
  const offsets=p.soil.cells.map((_,i)=>surface(p,i));
  const crest=offsets.indexOf(Math.max(...offsets));
  assert.ok(offsets[crest]>0);
  const dx=(crest%NX+.5-NX/2)*h,dz=(Math.floor(crest/NX)+.5-NZ/2)*h;
  const pos=origin.clone().add(new Vector3(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw),
   offsets[crest]-.5*h,dz*Math.cos(p.yaw)+dx*Math.sin(p.yaw)));
  const sample=sphereScoop(physics,pos,.48*h);
  close(sample.volume,parcel(p));
  close(-excess(p),cut.volume+sample.volume);
  assert.ok(sim.fences>=3);
  const restored=JSON.parse(JSON.stringify(record.galleries))[0];
  close(excess(restored),excess(p));
  assert.deepEqual(circuit(restored),circuit(p));
 }
});

test('bare hand cuts, re-entry, released grains and larger scoops use one terrain budget',()=>{
 const {sim,physics,record}=bed();
 const cut=sphereScoop(physics,origin,.027);
 const p=record.sediment[0];
 close(cut.volume,-excess(p));
 assert.equal(sphereScoop(physics,origin,.027),null);
 const i=column(0,0),floor=surface(p,i);
 const supplied=parcel(p)*3.35;
 const rest=depositVolume(physics,p.x,p.z,supplied);
 close(rest,.35*parcel(p));
 close(-excess(p)+supplied-rest,cut.volume);
 assert.ok(surface(p,i)>floor);
 const broad=sphereScoop(physics,origin,.146);
 close(physics.sandTerrain.net+excess(p)+broad.volume+cut.volume-supplied+rest,0);
 const previous=excess(p);
 grade(p,-4*width(p));
 close(excess(p),previous);
 grade(p,2*width(p));
 close(excess(p),previous);
 const uniforms=galleryUniforms(),before=JSON.stringify(p);
 surveyGalleries(uniforms,sim,origin);
 assert.equal(uniforms.burrowCount.value,1);
 assert.equal(JSON.stringify(p),before);
 const survey=new TerrainSurvey(null,uniforms,{image:{data:new Uint16Array(0)}});
 survey.update(flat,origin);
 const data=survey.texture.image.data;
 for(let j=0;j<NX*NZ;j++){
  const offset=sedimentStart+side*Math.floor(j/sedimentStride)+j%sedimentStride;
  let bits=0;
  for(let k=0;k<4;k++)bits|=DataUtils.fromHalfFloat(data[4*offset+k])<<(8*k);
  assert.equal(bits,p.soil.cells[j]);
 }
 survey.dispose();uniforms.sedimentGrid.value.dispose();
});

test('the exposed face of the same hand cut slumps in dry, unbound sand',()=>{
 const {physics,record,sim}=bed();
 sim.land={...flat,height:()=>1};
 physics.matter.groundHeight=()=>1;
 const cut=sphereScoop(physics,new Vector3(.1,1,.1),.027);
 const p=record.sediment[0];
 close(excess(p),-cut.volume);
 assert.ok(p.soil.loose.some(layer=>layer!==0));
 assert.ok(surface(p,column(0,0))>-.027);
});

test('a mid-run plug severs the water path without changing either outlet',()=>{
 const p=animal(ventilators[1]);
 p.bound=.9;
 excavate(p,flat,60,.8,1);
 assert.ok(vent(p,flat,0,1,1,1).flow>0);
 const x=NX/2+6;
 const before=structuredClone(p.soil.cells);
 for(let i=x;i<p.soil.cells.length;i+=NX)for(let k=0;k<level;k++)put(p.soil,i,k,true);
 assert.equal(vent(p,flat,0,1,1,1).flow,0);
 for(let i=x;i<p.soil.cells.length;i+=NX)for(let k=0;k<level;k++)if(!(before[i]&(1<<k)))take(p.soil,i,k);
 assert.ok(vent(p,flat,0,1,1,1).flow>0);
});

test('a stroke can only export a buried parcel through an open outlet',()=>{
 const p=animal(ventilators[1]);
 p.bound=.9;
 establishedBed(p,flat,1);
 const s=p.soil,mid=column(0,0),bottom=level-p.dig.depth;
 assert.ok(put(s,mid,bottom,true));
 // A cohesive cap over both openings. Leave the cavity and its
 // original shafts intact. A paddle cannot carry spoil through a cap.
 const left=[];
 for(let i=0;i<s.cells.length;i++){
  if(put(s,i,level,true)&&i%NX<NX/2)left.push(i);
 }
 const before=excess(p);
 excavate(p,flat,5,.8,1);
 close(excess(p),before);
 assert.ok(s.cells[mid]&(1<<bottom));
 assert.deepEqual(circuit(p).ends,[0,0]);
 for(const i of left)take(s,i,level);
 const net=excess(p),right=s.cells.filter((_,i)=>i%NX>=NX/2&&i!==mid);
 excavate(p,flat,5,.8,1);
 assert.equal(s.cells[mid]&(1<<bottom),0);
 close(excess(p),net);
 assert.deepEqual(s.cells.filter((_,i)=>i%NX>=NX/2&&i!==mid),right);
});

test('player excavation survives a live population save, eviction and return',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{
  smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,ecology:eco
 });
 sim.spawnSector(0,land,'gulf');
 const local=()=>sim.sectorRecords.get(key);
 const p=local().galleries[0],pos=new Vector3(p.x,p.bed,p.z);
 const physics={shore:{props:{view:{garden:{fauna:{sim}}}}},
  sandTerrain:{change(){assert.fail('fine cuts should stay local');}},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)}};
 const roof=sphereScoop(physics,pos,.027);
 const second=sphereScoop(physics,new Vector3(p.x+1,land.height(p.x+1,p.z),p.z),.027);
 const check=()=>{
  const rec=local();
  close(excess(rec.galleries[0]),-roof.volume);
  close(excess(rec.sediment[0]),-second.volume);
  assert.ok(circuit(rec.galleries[0]).leak>0);
 };
 check();
 const snapshot=sim.populationSnapshot();
 sphereScoop(physics,new Vector3(p.x,p.bed,p.z+.017),.012);
 sim.restorePopulation(JSON.parse(JSON.stringify(snapshot)),land,eco);
 check();
 const visit=x=>sim.ensureSectorsAround(...worldAtShore(land,-12,x),land);
 visit(864);
 assert.ok(!local());
 visit(12);
 check();

 // Age the empty sector out of the 64-entry animal census. Neither
 // the hand hole nor the breached roof belongs to an animal's save.
 visit(864);
 const old=sim.archive.get(key);
 old.rows=[];
 sim.archive=new Map([[key,old],...sim.archive]);
 while(sim.archive.size<64)sim.archive.set('empty:'+sim.archive.size,{rows:[]});
 visit(1296);
 assert.ok(!sim.archive.has(key));
 assert.equal(sim.shellArchive.get(key).galleries.length,1);
 visit(12);
 check();
});
