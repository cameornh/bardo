import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSand,SAND_METRES,SAND_SIDE} from '../src/asset-studio/wind-sand.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {Wetland,waterSurfaceHeight,REED_TILE} from '../src/asset-studio/wetland.js';
import {coastalDatum,gulfTideState} from '../src/asset-studio/coastal-climate.js';
import {AeolianBed,prepareAeolianBed} from '../src/asset-studio/island-shore/aeolian.js';
import {driftOffsetX,driftOffsetZ} from '../src/asset-studio/coastal-drift.js';
import {StudioActivity} from '../src/asset-studio/sound-activity.js';
import {windAt} from '../src/asset-studio/wind.js';

const close=(x,y,e=1e-9)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
const sand={density:1600,moisture:.01,friction:.65,cohesion:0,adhesion:0};
const strong={speed:22,heading:65};
const sum=a=>a.reduce((x,y)=>x+y,0);
const mean=a=>sum(a)/a.length;
const air=bed=>sum(bed.grains.map(g=>g.load));
const mass=bed=>(sum(bed.bed)+air(bed))*sand.density*(SAND_METRES/SAND_SIDE)**2;
function plot(seed,wind=strong,height=2){
 const climate={prevailingWindSpeed:wind.speed,prevailingWindHeading:wind.heading};
 const land=new Wetland(seed,climate,sand,1,1.65);
 land.height=()=>height;
 land.shoreDistance=()=>50;
 return new WindSand(land);
}
function moments(bed){
 const g=bed.grains;
 return [g.length,air(bed),mean(g.map(p=>p.y)),mean(g.map(p=>p.y**2)),mean(g.map(p=>p.vy)),
  mean(g.map(p=>p.vy**2)),mean(g.map(p=>p.vx)),mean(g.map(p=>p.vz)),mean(g.map(p=>p.vz*p.vy)),bed.credit];
}

test('airborne mass, height, speed, spread and flight phase across 16 dry plots match ongoing wind',()=>{
 const opening=[],handoff=[],later=[];
 for(let seed=2187;seed<2203;seed++){
  const bed=plot(seed),initial=mass(bed);
  bed.prepareCoast(sand);
  bed.prepareAirborne(sand,strong);
  close(mass(bed),initial,1e-7);
  assert.ok(air(bed)>0&&bed.bed.every(v=>v>=0));
  const first=structuredClone(bed.grains);
  bed.prepareAirborne(sand,strong);
  assert.deepEqual(bed.grains,first);
  opening.push(moments(bed));
  for(let i=1;i<=1200;i++){
   bed.advance(1/120,strong,sand);
   if(i<=120&&i%8===0)handoff.push(moments(bed));
   if(i>600&&i%30===0)later.push(moments(bed));
  }
  close(mass(bed),initial,1e-7);
  const calm={speed:0,heading:0};
  for(let i=0;i<240;i++)bed.advance(1/120,calm,sand);
  assert.equal(bed.grains.length,0);
  close(mass(bed),initial,1e-7);
 }
 const allowances=[3,.009,.02,.006,.15,.18,.09,.16,.17,.13];
 for(const rows of [opening,handoff]){
  for(const [i,e] of allowances.entries())close(mean(rows.map(r=>r[i])),mean(later.map(r=>r[i])),e);
  assert.ok(new Set(rows.map(r=>r[0])).size>3);
 }
});

test('calm and submergence prevent lift, wet sand needs a stronger gust',()=>{
 const calm={speed:0,heading:0};
 const dry=plot(30,calm),flooded=plot(30,strong,-.2),wet=plot(30);
 wet.landscape.surfaceWetness=1;
 for(const bed of [dry,flooded,wet]){
  const before=mass(bed);
  const wind=bed===dry?calm:bed===wet?{...strong,speed:16}:strong;
  bed.prepareAirborne(sand,wind);
  assert.equal(bed.grains.length,0);
  close(mass(bed),before,1e-7);
 }
 // In this material the threshold rises from 4.62 to 18.06 m/s.
 // Higher shear can still lift wet grains, at a much lower rate.
 const exposed=plot(30),storm=plot(30);
 storm.landscape.surfaceWetness=1;
 exposed.prepareAirborne(sand,{...strong,speed:16});
 storm.prepareAirborne(sand,strong);
 assert.ok(storm.grains.length>0&&storm.grains.length<exposed.grains.length);
 dry.prepareAirborne(sand,strong);
 assert.equal(dry.grains.length,0);
 dry.advance(1/120,strong,sand);
 assert.ok(dry.grains.length>0&&dry.grains.length<=2);
 for(let i=0;i<120;i++)dry.advance(1/120,strong,sand);
 assert.ok(dry.grains.length>50);
});

test('reducing the exposed area and adding plant shelter each reduce the airborne load',()=>{
 function exposed(cover,flood){
  const land={seed:7,height:x=>flood&&x<0?-1:2,shoreDistance:()=>12,setClimate(){},
   hydrology:{lensHeight:0,capillaryFringe:.4}};
  const bed=new WindSand(land),start=mass(bed);
  const climate={prevailingWindHeading:65,prevailingWindSpeed:22,seaLevelOffset:0};
  bed.aeolian=new AeolianBed(land,climate,4.62,(i,j)=>{
   const roots=[];
   if(cover)for(let x=.5;x<REED_TILE;x++)for(let z=.5;z<REED_TILE;z++)
    roots.push({x:i*REED_TILE+x,z:j*REED_TILE+z,speciesId:'sea-oats',size:1.6});
   return roots;
  });
  bed.prepareAirborne(sand,strong);
  close(mass(bed),start,1e-7);
  return air(bed);
 }
 const open=exposed(false,false);
 for(const load of [exposed(true,false),exposed(false,true)])assert.ok(load>0&&load<.7*open);
});

test('formation and first-visit survey keep their original water table when the tide changes',()=>{
 const land=new Wetland(19,{seaLevelOffset:-.12},sand,1,1.65);
 const before=waterSurfaceHeight(land,0,0);
 const first=new WindSand(land);
 prepareAeolianBed(first,land,{assets:[]});
 const formation=structuredClone(first.aeolian.formation);
 land.waterDatum=.85;
 assert.ok(waterSurfaceHeight(land,0,0)>before+.5);
 close(waterSurfaceHeight(land.depositionHabitat,0,0),before);
 const other=new Wetland(19,{seaLevelOffset:.43},sand,1,1.65);
 other.waterDatum=land.waterDatum;
 const late=new WindSand(other);
 prepareAeolianBed(late,other,{formation});
 close(waterSurfaceHeight(late.aeolian.habitat,0,0),before);
 assert.deepEqual(late.aeolian.page(-1,-1),first.aeolian.page(-1,-1));
});

test('the flooded swale does not starve the actual beach, and landings use the same sheared bed as launches',()=>{
 const wind={...strong,turbulence:.72};
 const land=new Wetland(2187,{prevailingWindSpeed:wind.speed},sand,1,1.65);
 land.waterDatum=coastalDatum(gulfTideState(land.climate));
 assert.ok(land.height(6,6)<waterSurfaceHeight(land,6,6,wind.speed));
 const bed=new WindSand(land),initial=mass(bed);
 prepareAeolianBed(bed,land,{assets:[]});
 bed.prepareAirborne(sand,wind);
 assert.ok(bed.grains.length>0);
 for(const g of bed.grains){
  const x=g.worldX+driftOffsetX(g.worldZ),z=g.worldZ+driftOffsetZ(x);
  close((x-g.x)/SAND_METRES,Math.round((x-g.x)/SAND_METRES));
  close((z-g.z)/SAND_METRES,Math.round((z-g.z)/SAND_METRES));
  close(g.worldY,g.y+land.height(g.worldX,g.worldZ));
  assert.ok(g.worldY>waterSurfaceHeight(land,g.worldX,g.worldZ,bed.lastWindSpeed));
 }
 // Listener and camera address the same physical grain off the origin.
 const g=bed.grains.find(g=>g.worldZ<-12);
 let point;
 new StudioActivity().sample({sand:bed,groundSurface:sand},null,
  {x:g.worldX,z:g.worldZ},bed.lastWindSpeed,event=>point=event.point);
 close(point.x,g.worldX);
 close(point.z,g.worldZ);
 close(point.y,g.worldY);
 for(let t=0;t<120;t++)bed.advance(1/120,windAt(wind,t/120),sand);
 close(mass(bed),initial,1e-7);
});

function seaAt(seed,speed,organicLoad,land={seed,shoreDistance:()=>-100}){
 const sea=new WindSea(speed,65,.72);
 sea.coastal={land};sea.seaLevel=.37;sea.organicLoad=organicLoad;
 sea.sampleTime(0);
 return sea;
}
function packet(sea){
 const {crests,drops,whitewater,breakTick}=sea;
 return {crests,drops,whitewater,breakTick};
}
test('wind sea opens at the same wave phase, spray ages and next emissions as a much longer run',()=>{
 const beach=new Wetland(2187,{prevailingWindSpeed:22},sand,1,1.65);
 for(const [seed,speed,load,land] of [[2187,22,0],[54,16,.24],[2638,22,.8],[2187,22,.24,beach]]){
  const fresh=seaAt(seed,speed,load,land),running=seaAt(seed,0,load,land);
  if(land)for(const sea of [fresh,running]){
   sea.seaLevel=coastalDatum(gulfTideState(land.climate));
   sea.bedHeight=(x,z)=>land.height(x,z);
  }
  const spectrum=fresh.bands.map(b=>b.frames.map(a=>a.slice()));
  const foam=fresh.foamHistory.current.slice(),deposits=fresh.shoreDeposits.current.slice();
  fresh.prepareWindSea();
  assert.equal(fresh.time,0);
  assert.equal(fresh.serial,0);
  assert.deepEqual(fresh.bands.map(b=>b.frames),spectrum);
  assert.deepEqual(fresh.foamHistory.current,foam);
  assert.deepEqual(fresh.shoreDeposits.current,deposits);
  assert.ok(fresh.whitewater.particles.some(p=>p.age>.1));
  assert.equal(fresh.whitewater.count.foam>0,load>0);
  for(const d of fresh.drops)if(d.crest)assert.ok(fresh.crests.includes(d.crest));
  const once=structuredClone(packet(fresh));
  fresh.prepareWindSea();
  assert.deepEqual({...packet(fresh),whitewater:{...fresh.whitewater}},once);

  // Set up the same patch while calm, then run 24 s of wind at the
  // ordinary physics rate through the moment of arrival and beyond.
  running.prepareWindSea();
  running.setWind(speed,65,.72);
  running.sampleTime(-24);
  for(let i=1-24*120;i<=0;i++)running.advance(i/120-running.time);
  assert.deepEqual(packet(fresh),packet(running));
  for(let i=0;i<120;i++){
   fresh.advance(1/120);
   running.advance(1/120);
  }
  assert.deepEqual(packet(fresh),packet(running));
 }
});

test('a new wind, a dry bank and a player splash get no invented particle history',()=>{
 const sea=seaAt(123,0,.3);
 sea.prepareWindSea();
 sea.setWind(22,65);
 sea.prepareWindSea();
 assert.equal(sea.crests.length+sea.whitewater.particles.length,0);
 for(let i=0;i<300;i++)sea.advance(1/120);
 assert.ok(sea.whitewater.particles.length);
 const bank=seaAt(123,22,.3);
 bank.bedHeight=()=>12;
 bank.prepareWindSea();
 assert.equal(bank.crests.length+bank.whitewater.particles.length,0);
 const splash=seaAt(123,22,.3);
 splash.splash(1,2,1);
 const n=splash.drops.length;
 splash.prepareWindSea();
 assert.equal(splash.drops.length,n);
 assert.equal(splash.whitewater.particles.length,0);
});
