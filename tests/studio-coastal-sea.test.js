import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {bloomConcentration,fillFoamDetail,visitFloatingWrack,WRACK_CAPACITY} from '../src/asset-studio/coastal-sea.js';

const coast={land:{seed:2187,windDirX:.6,windDirZ:.8,shoreDistance:()=>-9}};
test('foam detail carries sparse flash points and bubble walls without touching the foam history',()=>{
 const bytes=new Uint8Array(4*32*32).fill(73);
 fillFoamDetail(bytes,32);
 const walls=[],flashes=[];
 for(let i=0;i<bytes.length;i+=4){
  assert.equal(bytes[i],73);assert.equal(bytes[i+1],73);
  walls.push(bytes[i+2]);flashes.push(bytes[i+3]);
 }
 assert.ok(Math.max(...walls)>240&&Math.min(...walls)<10);
 const bright=flashes.filter(x=>x>180).length;
 assert.ok(bright>0&&bright<flashes.length*.08);
});
test('coastal crests gain bound harmonics while conserving level and matching vertical flow',()=>{
 const sea=new WindSea(7,60),open=new WindSea(7,60);
 sea.coastal=coast;sea.sampleTime(.411);open.sampleTime(.411);
 const field=sea.bands[1].frames[0],base=open.bands[1].frames[0];
 let sum=0,square=0,cube=0;
 for(let i=0;i<field.length;i++){
  const h=field[i]-base[i];sum+=h;square+=h*h;cube+=h**3;
 }
 assert.ok(Math.abs(sum/field.length)<1e-6);
 assert.ok(Math.sqrt(square/field.length)>.12);
 assert.ok(cube/field.length/(square/field.length)**1.5>.18);
 const prior=sea.height(4,3),vy=sea.flow(4,3).y;sea.sampleTime(.41101);
 assert.ok(Math.abs((sea.height(4,3)-prior)/.00001-vy)<1e-7);
 sea.coastal=null;open.sampleTime(.41101);
 assert.equal(sea.height(4,3),open.height(4,3));
 sea.coastal=coast;sea.setWind(0,60);sea.seaLevel=.21;
 assert.equal(sea.height(4,3),.21);
});
test('trailing foam is bounded, survives the crest and drains after a calm spell',()=>{
 const sea=new WindSea(9,60);sea.coastal=coast;sea.organicLoad=.6;
 for(let i=0;i<90;i++)sea.sampleTime(i/12);
 const field=sea.foamHistory,peak=()=>Math.max(...field.current);
 assert.ok(peak()>.1&&peak()<=1);sea.setWind(0,60);
 const start=peak();sea.sampleTime(7.5);
 assert.ok(peak()>0&&peak()<start);
 for(let i=46;i<210;i++)sea.sampleTime(i/6);
 assert.ok(peak()<start*.01);
 sea.organicLoad=0;sea.sampleTime(36);assert.equal(peak(),0);
});
test('blooms are brief, intermittent and ceiling-bounded across procedural survey years',()=>{
 let possible=0,empty=0;
 for(let seed=0;seed<1024;seed++){
  let active=0;
  for(let d=1;d<=366;d++){
   const c=bloomConcentration(seed,d,22);assert.ok(c>=0&&c<=1);
   if(c>.15)active++;
  }
  if(!active)empty++;possible+=active;
 }
 const fraction=possible/(1024*366);
 assert.ok(fraction>.002&&fraction<.014&&empty>480);
 assert.ok(bloomConcentration(2187,58,22)>.95);
 assert.equal(bloomConcentration(2187,155,22),0);
});
test('a skipped update advects existing foam and retains the previous breaking frame',()=>{
 const sea=new WindSea(9,60);sea.coastal=coast;sea.organicLoad=.7;
 for(let tick=0;tick<=18;tick++)sea.sampleTime(tick/6);
 const field=sea.foamHistory,foam=field.current.slice(),breaking=field.breaking.slice();
 assert.ok(Math.max(...foam)>.1);
 sea.sampleTime(20/6);
 assert.deepEqual(field.previous,foam);
 for(let i=0;i<breaking.length;i+=4){
  assert.equal(field.breaking[i],breaking[i+2]);assert.equal(field.breaking[i+1],breaking[i+3]);
 }
 sea.organicLoad=0;sea.sampleTime(21/6);
 assert.equal(Math.max(...field.current),0);
 assert.ok(Math.max(...field.breaking)>128,'clean breaking water still mechanically excites a bloom');
 sea.setWind(0,60);sea.sampleTime(4);
 assert.equal(Math.max(...field.breaking),0);
});
test('floating wrack preserves world positions across camera motion, drifts and excludes ponds',()=>{
 const sea=new WindSea(8,60);sea.coastal=coast;
 function positions(x){const hits=[];visitFloatingWrack(sea,{x,z:0},1,(px,pz)=>hits.push([px,pz].join('/')));return hits;}
 const a=positions(0),b=positions(1);
 assert.ok(a.length>2&&a.length<=WRACK_CAPACITY&&a.filter(p=>b.includes(p)).length>=a.length-4);
 sea.sampleTime(1);assert.notDeepEqual(positions(0),a);
 sea.coastal={land:{...coast.land,shoreDistance:()=>52}};
 assert.equal(positions(0).length,0);
});

test('an organic coast opens with a wake of preceding crests without changing live wave heights',()=>{
 const sea=new WindSea(8,65),clean=new WindSea(8,65);
 sea.coastal=clean.coastal=coast;sea.organicLoad=.65;
 sea.sampleTime(0);clean.sampleTime(0);
 for(const frame of [sea.foamHistory.current,sea.foamHistory.previous])assert.ok(Math.max(...frame)>.15);
 assert.equal(Math.max(...clean.foamHistory.current),0);
 for(const [x,z] of [[0,0],[3,-7],[-13,44]])assert.equal(sea.height(x,z),clean.height(x,z));
});
