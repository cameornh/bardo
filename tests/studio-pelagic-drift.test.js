import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceDrift,buoyancy,driftField,immerse,reach,separate} from '../src/asset-studio/pelagic-drift.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {originError} from '../src/asset-studio/coastal-origins.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {visitRafts,drawRafts,raftView} from '../src/asset-studio/shore-sources.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const wind=(speed,angle=0)=>({windSpeed:speed,onshoreWindMs:speed*Math.cos(angle),
 alongWind:speed*Math.sin(angle),waveEnergy:.77*(speed/6.8)**1.75});
const wrap=v=>v-reach*Math.round(v/reach);

test('displaced volume sets freeboard and a descending current separates two float loads',()=>{
 const part=gas=>({...buoyancy(gas,.00235),h:.035,depth:.2});
 const light=part(.139),heavy=part(.079),spent=part(0);
 assert.ok(heavy.rise>.044&&heavy.rise<.046&&light.rise>.068&&light.rise<.073);
 for(const p of [light,heavy,spent]){
  const submerged=immerse(p,.055,2);
  assert.equal(submerged>p.depth,p!==light);
  assert.equal(immerse(p,0,1)>p.depth,p===spent);
 }
 for(const p of [heavy,light]){
  p.depth=immerse(p,0,20);
  const t=p.depth/p.h,volume=.5*(1+t)+t*p.gas;
  assert.ok(Math.abs(volume-p.weight)<1e-10);
 }
 assert.ok(heavy.depth>light.depth);
 assert.ok(buoyancy(.11,.00235,1000).rise<buoyancy(.11,.00235,1025).rise);
});

test('contact across a parcel boundary preserves the centre of mass and allows passage at depth',()=>{
 const [a,b]=driftField(5,2).parts;
 Object.assign(a,{u:reach-.02,v:2,depth:.01});
 Object.assign(b,{u:.02,v:2,depth:.01});
 const moment=()=>a.u*a.r*a.r*a.weight+b.u*b.r*b.r*b.weight;
 const before=moment();
 separate([a,b]);
 assert.ok(Math.abs(moment()-before)<1e-12);
 assert.ok(Math.abs(wrap(a.u-b.u))>.15);
 b.depth=.7;b.u=a.u+.02;
 const control=structuredClone([a,b]);
 separate([a,b]);
 assert.deepEqual([a,b],control);
});

function survey(field){
 const parts=field.parts;
 let near=0,under=0,z=0,z2=0,low=0,high=0,largest=1;
 const parent=parts.map((_,i)=>i);
 const root=i=>parent[i]===i?i:root(parent[i]);
 for(const [i,a] of parts.entries()){
  const depth=a.depth-a.h;
  if(depth>.01){under++;if(a.gas<.109)low++;else high++;}
  z+=depth;z2+=depth*depth;
  for(let j=0;j<i;j++){
   const b=parts[j];
   if(Math.hypot(wrap(a.u-b.u),wrap(a.v-b.v),a.depth-b.depth)<a.r+b.r)parent[root(i)]=root(j);
  }
 }
 const groups=new Map();
 for(const i of parent.keys())groups.set(root(i),(groups.get(root(i))??0)+1);
 for(const size of groups.values()){
  if(size>1)near+=size;
  largest=Math.max(largest,size);
 }
 const n=parts.length;
 return {near:near/n,under:under/n,z:z/n,spread:Math.sqrt(z2/n-(z/n)**2),low,high,largest};
}

test('separate crowns gather, dive and disperse under changing circulation, calm water has no such source',()=>{
 const field=driftField(2187),still=structuredClone(field);
 const mass=()=>field.parts.reduce((m,p)=>m+p.weight*p.r*p.r,0);
 const inventory=mass();
 advanceDrift(still,1200,wind(0));
 const calm=survey(still);
 assert.ok(calm.near<.15&&calm.under===0);
 advanceDrift(field,1200,wind(6.8));
 const patch=survey(field);
 assert.ok(patch.near>calm.near+.3&&patch.largest>=5&&patch.near<1);
 assert.ok(patch.under>.03&&patch.under<.6);
 advanceDrift(field,600,wind(16,1.2));
 assert.ok(survey(field).near<patch.near);
 advanceDrift(field,40,wind(0));
 assert.equal(survey(field).under,0);
 assert.equal(mass(),inventory);
});

test('four-day open water history has a comparable spread and buoyancy bias to continued transport',()=>{
 const opening=[],later=[];
 for(const seed of [2187,9871,985,20086]){
  const field=driftField(seed);
  for(const rows of [opening,later]){
   advanceDrift(field,1200,wind(6.8));
   rows.push(survey(field));
  }
 }
 const mean=(rows,key)=>rows.reduce((s,r)=>s+r[key],0)/rows.length;
 for(const rows of [opening,later]){
  assert.ok(mean(rows,'low')>mean(rows,'high'));
  assert.ok(mean(rows,'spread')>.025&&mean(rows,'largest')>4);
 }
 for(const [key,limit] of [['near',.15],['under',.1],['z',.03],['spread',.03]]){
  assert.ok(Math.abs(mean(opening,key)-mean(later,key))<limit,key);
 }
});

test('a live mat survives viewing, changes in wave height, saving and travel, drawing never advances the field',()=>{
 const land=new Wetland(2187,undefined,null,1),eco=new CoastalEcologySim({naturalOrigins:true});
 eco.reset(land.seed,land.climate);
 const sea={seaLevel:0,height:()=>sea.seaLevel};
 const [x,z]=worldAtShore(land,-38,0),eye={x,y:0,z};
 const view=raftView(land,sea,eco,eye,60,worldAtShore);
 const sample=()=>{
  const rows=[];
  visitRafts(land,sea,eco,view,3,worldAtShore,p=>rows.push(p));
  return rows;
 };
 const before=sample(),original=structuredClone(eco.origins);
 assert.ok(before.length>=3&&before.some(p=>p.level>p.y));
 const rows=[],records=[];
 drawRafts(land,sea,eco,view,worldAtShore,rows,(out,...segment)=>out.push(segment),a=>records.push(a));
 assert.ok(records.length>=before.length&&rows.length>100);
 assert.ok(rows.flat().every(Number.isFinite));
 visitRafts(land,sea,eco,{x:x+300,y:0,z},38,worldAtShore,()=>{});
 assert.deepEqual(sample(),before);
 sea.seaLevel=.14;
 const higher=sample();
 assert.equal(higher.length,before.length);
 for(const [i,p] of higher.entries())assert.ok(Math.abs(p.y-before[i].y-.14)<1e-8);
 assert.deepEqual(eco.origins,original);
 const snapshot=JSON.parse(JSON.stringify(eco.snapshot()));
 const copy=new CoastalEcologySim({naturalOrigins:true});
 copy.restore(snapshot);
 for(const e of [eco,copy])e.advanceRealSeconds(.19,land.climate,{speed:4,heading:-45});
 assert.deepEqual(copy.origins.rafts,eco.origins.rafts);
 assert.ok(originError(eco.origins)<1e-9);
 delete snapshot.origins.rafts.field;
 copy.restore(snapshot);
 assert.ok(copy.origins.rafts.field.parts.length);
 assert.equal(copy.origins.rafts.inland,snapshot.origins.rafts.inland);
 eco.origins.rafts.offshore=eco.origins.rafts.approach=0;
 assert.equal(sample().length,0);
});
