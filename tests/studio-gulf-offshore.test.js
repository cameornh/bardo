import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {seasonalRegime} from '../src/asset-studio/coastal-climate.js';
import {advanceDrifters} from '../src/asset-studio/gulf-recruitment.js';
import {advanceShelf,drifterSpecies,initialOffshore} from '../src/asset-studio/gulf-offshore.js';

const sail='portuguese-man-o-war';
const weather=(day,wind=5)=>({season:seasonalRegime(day),onshoreWindMs:wind,daylight:1});
const balance=s=>s.larvae+s.polyps+s.young+s.adult+s.loss+s.landward-s.seaward-s.foodGain;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);

test('adults must fund larvae before new drifters can reach the beach',()=>{
 for(const id of drifterSpecies){
  const s=initialOffshore(155)[id];
  s.larvae=s.young=s.polyps=0;
  const step=()=>advanceShelf(s,id,.25,weather(155),.5);
  assert.equal(step().young,0);
  assert.ok(s.larvae>0);
  assert.equal(s.polyps,0);
  step();
  if(id===sail)assert.ok(s.young>0 && s.polyps===0);
  else assert.ok(s.young===0 && s.polyps>0);
  assert.ok(step().young>0);
 }
});

test('onshore winds bring colonies in, starvation suppresses reproduction and wind cannot create stock',()=>{
 const a=new CoastalEcologySim(),b=new CoastalEcologySim(),empty=new CoastalEcologySim();
 for(const id of drifterSpecies){
  const s=empty.offshore[id];
  s.larvae=s.young=s.adult=s.polyps=0;
  empty.drifters[id]={young:0,adult:0};
  for(let day=1;day<=365;day++)advanceShelf(a.offshore[id],id,1,weather(day),.02);
  assert.equal(a.offshore[id].spawned,0);
  assert.ok(a.offshore[id].adult<.00001);
 }
 for(let day=1;day<=365;day++)advanceDrifters(empty,12,weather(day,20));
 assert.equal(empty.energyFlow.drifterArrivals,0);
 const calm=new CoastalEcologySim();
 advanceDrifters(b,1,weather(155,10));
 advanceDrifters(calm,1,weather(155,-5));
 assert.ok(b.offshore[sail].landward>5*calm.offshore[sail].landward);
});

test('ten years of shelf exchange conserve biomass and sustain distinct seasonal peaks',()=>{
 const e=new CoastalEcologySim(),start=structuredClone(e.offshore);
 const peaks={};
 for(let year=0;year<10;year++)for(let day=1;day<=365;day++){
  for(const daylight of [0,1]){
   e.resources.plankton=.21;
   e.guilds.baitfish=.32;
   advanceDrifters(e,12,{...weather(day),daylight});
  }
  for(const id of drifterSpecies){
   const s=e.offshore[id];
   for(const n of [s.young,s.adult,s.larvae,s.polyps])assert.ok(n>=0 && n<.1);
   close(balance(s),balance(start[id]));
   const adult=e.drifters[id].adult;
   if(year===9 && adult>(peaks[id]?.adult??0))peaks[id]={day,adult};
  }
 }
 for(const id of drifterSpecies){
  assert.ok(peaks[id].adult>.04);
  const s=e.offshore[id];
  assert.ok(s.spawned>0 && s.released>0 && s.landward>0 && s.seaward>0);
 }
 assert.ok(peaks['sea-nettle'].day>=145 && peaks['sea-nettle'].day<=220);
 assert.ok(peaks['moon-jelly'].day>=255 && peaks['moon-jelly'].day<=340);
 close(Object.values(e.offshore).reduce((a,s)=>a+s.landward,0),e.energyFlow.drifterArrivals);
});

test('save and restore retain shelf history and older worlds start in their saved season',()=>{
 const e=new CoastalEcologySim(),copy=new CoastalEcologySim();
 e.step(6,{dayOfYear:305,solarHour:16});
 const save=JSON.parse(JSON.stringify(e.snapshot()));
 copy.restore(save);
 for(const sim of [e,copy])sim.step(3,{dayOfYear:305,solarHour:19});
 assert.deepEqual(copy.offshore,e.offshore);
 assert.deepEqual(copy.drifters,e.drifters);
 delete save.offshore;
 copy.restore(save);
 assert.deepEqual(copy.offshore,initialOffshore(305));
});
