import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,collectFaunaEllipsoids,shellBedAt,resolveEffectiveLand} from '../src/asset-studio/coastal-fauna.js';
import {stepShellBeds,settlement,giantClam} from '../src/asset-studio/giant-clam.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {smallWildlifeView,imaginedById} from '../src/asset-studio/wildlife-camera.js';
import {gulfSector} from '../src/asset-studio/wildlife-presence.js';
import {mantleProperties,pearlProperties} from '../src/asset-studio/organism-materials.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';
import {pushAnimal} from '../src/asset-studio/wildlife-recoil.js';

const beach=(seed=2187)=>new Wetland(seed,{dayOfYear:155,solarHour:12},null,1,initialRunup);
const mean=v=>v.reduce((s,x)=>s+x,0)/v.length;
const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(b-a)<eps,a+' vs '+b);
const shelf=(land,i=0)=>shellBedAt(land,i);
const pair=bed=>{
 const p=bed.find(q=>q.loose),a=bed.find(b=>b.hinge&&b.x===p.x&&b.z===p.z);
 return [a,p];
};
function advance(land,shellBed,seconds,ctx={},dt=1/30){
 for(let i=0;i<Math.round(seconds/dt);i++)
  stepShellBeds([{shellBed}],dt,{land,seaLevel:0,...ctx});
}

test('offshore survey samples mature mineral inventories on illuminated stable marine bottoms',t=>{
 const land=beach(),adults=[],pearls=[],bearing=[];
 assert.deepEqual(shelf(land),shelf(land));
 assert.notDeepEqual(shelf(land),shelf(beach(917)));
 for(let i=-80;i<=80;i++){
  const bed=shelf(land,i);
  for(const a of bed){
   assert.equal(gulfSector(a),'gulf:'+i);
   if(a.loose){pearls.push(a);continue;}
   assert.ok(land.shoreDistance(a.x,a.z)<-150);
   assert.ok(land.height(a.x,a.z)<-6.5);
   close(a.y-a.height/2,land.height(a.x,a.z));
   assert.ok(a.len>.7&&a.len<1.25);
   const p=bed.find(b=>b.loose&&a.x===b.x&&a.z===b.z);
   const volume=Math.PI/6*a.len*a.width*a.height;
   close(animalMass(a)+(p?animalMass(p):0),volume*(.68*mantleProperties.density+.32*2650));
   if(p)bearing.push(a);
   adults.push(a);
  }
 }
 assert.equal(new Set([...adults,...pearls].map(a=>a.id)).size,adults.length+pearls.length);
 assert.equal(bearing.length,pearls.length);
 assert.ok(pearls.length>.07*adults.length&&pearls.length<.23*adults.length);
 assert.ok(mean(bearing.map(a=>a.len))>mean(adults.map(a=>a.len))+.03);
 assert.ok(mean(pearls.map(p=>p.len))>.12);
 const good={elevation:-9,salinity:1,slope:.03,sandMobility:0};
 assert.ok(settlement(good,0)>.9);
 for(const change of [{elevation:-3},{elevation:-33},{slope:.2},{salinity:.27},{sandMobility:1}])
  assert.equal(settlement({...good,...change},0),0);
 t.diagnostic(adults.length+' adults, '+pearls.length+' pearls, mean diameter '+mean(pearls.map(p=>p.len)).toFixed(3)+' m');
});

test('a settled survey stays seated through repeated light cycles at different sizes and orientations',()=>{
 const land=beach(),bed=Array.from({length:9},(_,i)=>shelf(land,i-4)).flat();
 const previous=structuredClone(bed);
 assert.ok(bed.some(b=>b.loose)&&bed.some(b=>b.hinge?.ribs===6));
 for(let i=0;i<3;i++){
  land.climate.solarHour=0;
  advance(land,bed,1);
  assert.ok(bed.every(b=>!b.hinge||b.hinge.angle<.002));
  land.climate.solarHour=12;
  advance(land,bed,5);
 }
 for(const [i,a] of bed.entries()){
  const b=previous[i];
  close(a.x,b.x,.001);close(a.y,b.y,.001);close(a.z,b.z,.001);
  if(a.hinge)close(a.hinge.angle,b.hinge.angle,.001);
 }
 const [clam,pearl]=pair(shelf(land));
 advance(land,[clam,pearl],2,{seaLevel:-30});
 assert.ok(clam.hinge.angle<.01);
 // The physical bed, including deposits, changes support for both objects.
 const base=resolveEffectiveLand(land,{sandTerrain:{version:1,offset:()=>.17}});
 const changed=shelf(base);
 for(const [i,a] of shelf(land).entries())close(a.y+.17,changed[i].y,.0001);
});

function visit(){
 const land=beach();
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,smallBedWildlife:true,sketchWildlife:true,ecology:eco});
 sim.spawnSector(0,land,'gulf');
 const site=sim.sectorRecords.get('gulf:0'),[a,p]=pair(site.shellBed);
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const pick=q=>view.pickGrab(new Ray(new Vector3(q.x,q.y+1,q.z),new Vector3(0,-1,0)),null,10);
 return {land,sim,eco,site,a,p,view,pick};
}

test('posed valves screen the pearl, extend in daylight and respond to handling and external impacts',()=>{
 const {land,sim,eco,site,a,p,view,pick}=visit();
 assert.equal(imaginedById.get(a.speciesId),giantClam);
 const before=structuredClone(site.shellBed);
 const framing=smallWildlifeView(sim,land,giantClam.id,a);
 assert.equal(framing.subject,a);
 const camera=new Vector3(...framing.position);
 const hover=new WildlifeHover({surfacePicking:true});
 const parts=collectFaunaEllipsoids(sim,camera,3,[],null,hover.record);
 const pointer=new Ray(new Vector3(a.x,a.y+1,a.z),new Vector3(0,-1,0));
 const focus=hover.pick(pointer,parts,null);
 assert.equal(focus?.animal?.id,p.id);
 assert.equal(focus?.materialId,'porcelain-pearl');
 assert.deepEqual(parts.filter(e=>e.clam).map(e=>e.materialId),['shell-calc','clam-mantle']);
 assert.ok(parts.some(e=>e.materialId===p.materialId));
 collectFaunaEllipsoids(sim,camera,1,[],null,null,.1,200);
 assert.deepEqual(site.shellBed,before);
 assert.equal(pick(a)?.animal?.id,p.id);
 land.climate.solarHour=0;
 advance(land,site.shellBed,1);
 assert.equal(pick(a)?.animal?.id,a.id);
 hover.reset();
 const closed=collectFaunaEllipsoids(sim,camera,3,[],null,hover.record);
 assert.equal(hover.pick(pointer,closed,null)?.animal?.id,a.id);
 land.climate.solarHour=12;
 advance(land,site.shellBed,5);
 const grab=pick(a);
 assert.equal(grab.animal,p);
 assert.equal(view.beginGrab(grab.point,.04,p),1);
 assert.ok(!a.carried&&p.carried);
 const y0=p.y;
 view.moveGrab(grab.point.clone().add(new Vector3(1,1,0)),new Vector3(.2,.1,0));
 view.endGrab();
 close(p.y,y0+1);close(p.vx,.2);
 assert.ok(!p.carried);
 const x0=p.x;
 advance(land,site.shellBed,.1);
 assert.ok(p.y>y0+.7&&p.vy<0&&p.x>x0);
 advance(land,site.shellBed,2);
 close(p.y,land.height(p.x,p.z)+p.len/2);
 const hit=pick(a);
 assert.equal(hit.animal,a);
 assert.equal(view.beginGrab(hit.point,.04,a),1);
 view.moveGrab(hit.point.clone().add(new Vector3(0,1,0)),new Vector3());
 const held=a.y;
 sim.step(.05,land,{speed:1,x:1,z:0},null,eco);
 assert.ok(a.hinge.angle<.6);
 advance(land,site.shellBed,.8);
 assert.ok(a.hinge.angle<.001);
 close(a.y,held);
 view.endGrab();
 assert.ok(!a.carried);
 advance(land,site.shellBed,.1);
 assert.ok(a.y>held-.2&&a.vy<0);
 advance(land,site.shellBed,9);
 assert.ok(a.hinge.angle>.60);
 close(a.y,land.height(a.x,a.z)+a.height/2);
 const x=a.x;
 pushAnimal(a,1,.35,0);
 advance(land,site.shellBed,.4);
 assert.ok(a.x>x+.03&&a.hinge.angle<.05);
});

test('a removed pearl keeps its own position across travel, a full census cache and save/restore',()=>{
 const {land,sim,eco,a,p,view,pick}=visit();
 sim.spawnSector(1,land,'gulf');
 const hit=pick(p);
 assert.equal(hit.animal,p);
 assert.equal(view.beginGrab(hit.point,.04,p),1);
 const [x,z]=worldAtShore(land,-212,72);
 const y=land.height(x,z)+1;
 view.moveGrab(hit.point.clone().add(new Vector3(x-p.x,y-p.y,z-p.z)),new Vector3(.5,0,0));
 view.endGrab();
 const bed=i=>sim.sectorRecords.get('gulf:'+i).shellBed;
 assert.ok(!bed(0).includes(p)&&bed(1).includes(p));
 const expected=JSON.parse(JSON.stringify([a,p]));
 const find=(i,id)=>bed(i).find(q=>q.id===id);
 const save=()=>JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(save(),land,eco);
 assert.deepEqual([find(0,a.id),find(1,p.id)],expected);
 const travel=along=>sim.ensureSectorsAround(...worldAtShore(land,-212,along),land);
 travel(1250);
 assert.ok(sim.archive.has('gulf:0')&&sim.archive.has('gulf:1'));
 // Isolate shell eviction. Tide pool residents would otherwise have
 // priority in the general cache, so use empty fish censuses here.
 for(const record of sim.archive.values())record.rows=[];
 for(let i=100;sim.archive.size<64;i++)sim.archive.set('gulf:'+i,{rows:[]});
 travel(2250);
 assert.ok(sim.shellArchive.has('gulf:0')&&sim.shellArchive.has('gulf:1'));
 sim.time+=30;
 sim.restorePopulation(save(),land,eco);
 land.climate.solarHour=0;
 travel(24);
 assert.equal([...bed(0),...bed(1)].filter(b=>b.id===p.id).length,1);
 const dropped=find(1,p.id),empty=find(0,a.id);
 assert.ok(dropped.x>x&&dropped.y<y-.5&&empty.hinge.angle<.002);
 close(dropped.y,land.height(dropped.x,dropped.z)+dropped.len/2,.0001);
 assert.equal(pick(empty).animal,empty);
 land.climate.solarHour=12;
 advance(land,bed(0),5);
 assert.equal(pick(empty).animal,empty);
});

test('a foreign pearl settles in an empty valve, sinks without support and exchanges momentum with water',()=>{
 const land=beach(),[a,p]=pair(shelf(land));
 const free=structuredClone(p);
 p.id='foreign';p.y+=.32;
 advance(land,[a,p],2);
 close(p.y,free.y,.001);
 advance(land,[free],2);
 assert.ok(free.y<p.y-.1);
 close(free.y,land.height(free.x,free.z)+free.height/2);
 const cell={mass:30,u:1,v:0,w:0,jx:0,jy:0,jz:0};
 const drifting={...free,y:free.y+2};
 const still={...drifting};
 advance(land,[drifting],.2,{exchange:{at:()=>cell}});
 advance(land,[still],.2);
 assert.ok(drifting.x>still.x+.001&&drifting.vx>0&&cell.u<1);
 close(cell.jx+animalMass(drifting)*drifting.vx,0);
 close(animalMass(free),pearlProperties.density*Math.PI/6*free.len**3);
});

test('seated valves resist ordinary tidal drag, lose support on scour and move in a strong flow',()=>{
 const land=beach(),[adult,pearl]=pair(shelf(land)),bed=[adult,pearl];
 const initial=structuredClone(adult);
 const current=x=>({sea:{flow:()=>({x,z:0})}});
 advance(land,bed,15,current(.3),1/15);
 close(adult.x,initial.x,.001);
 close(adult.y,initial.y,.001);
 assert.ok(Math.hypot(adult.x-pearl.x,adult.z-pearl.z)<.015);
 const scour=resolveEffectiveLand(land,{sandTerrain:{version:1,offset:()=>-.6}});
 advance(scour,bed,.15);
 assert.ok(adult.y<initial.y&&adult.y>initial.y-.1&&adult.vy<0);
 advance(scour,bed,2);
 close(adult.y,initial.y-.6,.001);
 advance(scour,bed,1,current(5));
 assert.ok(adult.x>initial.x+.1);
});

test('the outer shelf leaves bay surveys, real-species mode and the older fauna scene alone',()=>{
 const land=beach();
 for(const [sketchWildlife,habitatTravel,band] of [[true,true,'bay'],[false,true,'gulf'],[true,false,'gulf']]){
  const sim=Object.assign(new CoastalFaunaSim(2187),{habitatTravel,smallBedWildlife:true,sketchWildlife});
  sim.spawnSector(0,land,band);
  assert.equal(sim.sectorRecords.get(band+':0').shellBed,undefined);
  assert.equal(smallWildlifeView(sim,land,giantClam.id,{x:0,z:0}),null);
 }
});
