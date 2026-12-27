import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {TimberWeather,settledTimberProfile} from '../src/asset-studio/island-shore/timber-weather.js';
import {strandHistory,timberAir} from '../src/asset-studio/island-shore/strand-history.js';

function shore(){
 return {
  props:{tiles:new Map(),dynamicGroups:new Map()},
  sea:{seaLevel:0,height(){return this.seaLevel;}},
  sim:{wind:{speed:12},materialWorld:{air:{humidity:.25,temperature:303.15},lightning:{weather:{rainRateMmHr:0}}}}
 };
}
function stick(y){
 return {cx:0,cy:y,cz:0,ax:.25,ay:0,az:0,bx:0,by:.05,bz:0,nx:0,ny:0,nz:.05};
}
function attach(model,ellipsoids){
 const g={timber:true,id:0,x:0,z:0,indices:ellipsoids.map((_,i)=>i)};
 model.track('a',g,{ellipsoids,groups:[g]});
}
function close(x,y,tolerance=1e-5){
 assert.ok(Math.abs(x-y)<tolerance,x+' vs '+y);
}

test('periodic solution agrees with fresh physical wood aged through repeated tides and showers',()=>{
 // Compare to the actual 5 Hz contact, solute and evaporation path,
 // including angle-dependent end grain. No feedback from the distant profile.
 const coast=shore(),live=new TimberWeather(coast),pieces=[-.8,0,.8].map(stick);
 attach(live,pieces);
 const period=[];
 for(const [level,mm] of [[.35,12],[-.35,0]]){
  const env=timberAir(.25,303.15,12,mm);
  for(let i=0;i<750;i++)period.push({dt:.2,level,wave:0,env});
 }
 const prior=new TimberWeather(shore());
 prior.column=settledTimberProfile(period);
 const old=pieces.map(e=>prior.sample(e));
 // Always below water, exposed by each tide, rain-facing and sheltered faces.
 assert.deepEqual([...old[0].data.slice(0,3)],[1,1,0]);
 assert.equal(old[1].data[2],1);
 assert.equal(old[2].data[2],1);
 assert.deepEqual([...old[2].data.slice(6,9)],[0,0,0]);
 const dry=period.map(s=>({...s,env:{...s.env,rain:0}}));
 prior.column=settledTimberProfile(dry);
 assert.ok(prior.sample(pieces[2]).data.every(v=>v===0));
 const humid=period.map(s=>({...s,env:{...s.env,loss:0}}));
 prior.column=settledTimberProfile(humid);
 assert.deepEqual([...prior.sample(pieces[1]).data.slice(0,3)],[1,1,0]);
 for(let pass=0;pass<10;pass++)for(const s of period){
  coast.sea.seaLevel=s.level;
  coast.sim.materialWorld.lightning.weather.rainRateMmHr=s.env.rain*3600;
  live.step(s.dt);
 }
 for(let j=0;j<pieces.length;j++){
  const actual=pieces[j].patina.data;
  for(const [i,value] of actual.entries())close(value,old[j].data[i],.0002);
 }
 assert.ok(live.budget.uptake>0&&live.budget.vapor>0&&live.budget.rain>0);
});

test('generated timber is stationary at the same phase of its coastal weather history',()=>{
 const seed=2187,land=new Wetland(seed,undefined,null,1,1.65);
 land.regionalPalms=true;land.varyPlantTraits=true;
 const assets=reedFamily(exampleWorlds.find(t=>t.id==='wetland').create(null,seed,{live:true}),true);
 const model=new TimberWeather(shore(),land),history=strandHistory(land);
 close(history.reduce((t,s)=>t+s.dt,0),365*360);
 const groups=[];
 for(let i=-10;i<=10;i++)for(let j=-12;j<=7;j++){
  if(Math.abs(land.shoreDistance(i*18+9,j*18+9)-4)>22)continue;
  const tile=coastalPropsForTile(land,i,j,(a,b)=>land.crowns(a,b,assets),true,true,true);
  for(const g of tile.groups)if(g.timber&&g.indices.length)groups.push({g,tile,key:i+','+j});
 }
 const opening=model.column.slice();
 // Delay physical discovery of half the survey until after another
 // cycle. The world, not the camera or the order of loading, ages them.
 for(let i=0;i<groups.length;i+=2){
  const {key,g,tile}=groups[i];
  model.track(key,g,tile);
 }
 for(const {level,env,dt,wave} of history)model.background(level,env,dt,wave);
 for(const [i,value] of model.column.entries()){
  close(value,opening[i],.0001);
  assert.ok(value>=0&&value<=1);
  if(i%3===2)assert.ok(model.column[i-1]+value<=1.000001);
 }
 const stains=[];
 for(const {key,g,tile} of groups){
  model.track(key,g,tile);
  let area=0,total=0;
  for(const e of model.logs.get(key+':'+g.id)){
   const {data,area:patch}=e.patina;
   const late=model.sample(e).data;
   for(let k=2;k<data.length;k+=3){
    close(data[k],late[k]);total+=data[k]*patch;area+=patch;
   }
  }
  stains.push(total/area);
 }
 stains.sort((a,b)=>a-b);
 const [p10,median,p90]=[.1,.5,.9].map(q=>stains[Math.floor(stains.length*q)]);
 const mean=stains.reduce((a,b)=>a+b,0)/stains.length;
 console.log({groups:groups.length,stained:stains.filter(x=>x>1e-5).length,mean,p10,median,p90});
 // Exposure can exhaust the available pigment. A storm year should
 // leave a mixture of fully stained timber and less exposed pieces.
 assert.ok(stains.length>75&&p10>0&&p10<.75&&p90>.9&&p90-p10>.2);
 // Change the weather stream while keeping the coast and swell seed.
 // Check the material on the same pieces after another full year.
 const climate={...land.climate,lunarHours:(land.climate.dayOfYear-1+365)*24+land.climate.solarHour};
 const next=strandHistory({seed:seed+1,climate},model.waves);
 for(const {level,env,dt,wave} of next)model.background(level,env,dt,wave);
 let later=0;
 for(const pieces of model.logs.values()){
  let total=0,area=0;
  for(const e of pieces){
   const p=model.sample(e);
   for(let k=2;k<p.data.length;k+=3){
    assert.ok(p.data[k]+1e-6>=e.patina.data[k]);
    total+=p.data[k]*p.area;area+=p.area;
   }
  }
  later+=total/area;
 }
 close(later/groups.length,mean,.01);
 assert.deepEqual(model.budget,{uptake:0,rain:0,vapor:0,heat:0});
});

test('weather, orientation and coastal shelter condition the prior without changing the live clock or saved wood',()=>{
 const c=shore(),land={seed:2187,climate:{solarHour:14,showerMmHr:25},shoreDistance:x=>x};
 const before=JSON.stringify(land),model=new TimberWeather(c,land);
 assert.deepEqual(model.column,new TimberWeather(c,land).column);
 assert.notDeepEqual(model.column,new TimberWeather(c,{...land,seed:1234}).column);
 assert.equal(JSON.stringify(land),before);
 assert.equal(model.time,0);
 const top=stick(2),rotated={...top,by:-.05};
 const wet=model.sample(top).data;
 assert.ok(wet[0]>.9&&wet[6]===0);
 assert.equal(model.sample(rotated).data[6],wet[0]);
 const open=stick(1.5),sheltered={...open,cx:60};
 assert.ok(model.sample(open).data[8]>model.sample(sheltered).data[8]);
 attach(model,[top]);
 model.step(.8);
 const saved=model.snapshot(),restored=new TimberWeather(c,land);
 restored.restore(JSON.parse(JSON.stringify(saved)));
 assert.deepEqual(restored.snapshot(),saved);
 // Checkpoint from the old one-dimensional regional profile.
 const single=new Float32Array(161*3);
 for(let i=0;i<single.length;i+=3)single[i+2]=i/(single.length-3);
 restored.restore({...saved,column:Buffer.from(single.buffer).toString('base64')});
 // All original elevations must survive even where the tide attenuates.
 for(const e of [top,sheltered,open]){
  const data=restored.sample(e).data;
  close(data[5],(e.cy+1.5)/4);
  close(data[8],(e.cy-Math.sqrt(1.71-.8*.8)*.05+1.5)/4);
 }
 assert.deepEqual(restored.snapshot().logs,saved.logs);
});
