import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {advanceDunes} from '../src/asset-studio/coastal-dunes.js';

const patch='gulf:2';
const warm={season:{day:120},airTemperature:26,windSpeed:3,marineLight:.8,overwashFlux:0,rainRecharge:.8};

// Recreate both sites every time, bypassing animation rest and the old
// mouse's vacancy. The fresh mouse is within reach on unobstructed ground.
function encounter(ecology,foodSector=patch,range=.03){
 const site=(kind,x)=>({kind,x,z:0,homeX:x,homeZ:0,bed:1,y:1,rank:0,phase:0,
  yaw:0,visits:0,rest:0,vacantUntil:0});
 const snake=site('snakes',0),mouse=site('mice',range);
 const ctx={ecology,foodSector,land:{climate:{solarHour:6.5,airTemperature:26},height:()=>1},
  seaLevel:0,bioHours:ecology.ecoHours};
 stepDuneSites([snake,mouse],.02,ctx);
 assert.ok(snake.present);
 if(snake.state==='feeding')assert.equal(mouse.vacantUntil,ctx.bioHours+6);
 else assert.ok(mouse.present);
 return snake.state;
}

test('a witnessed meal stops new pursuits locally through site recreation and save reload',()=>{
 const e=new CoastalEcologySim();
 assert.equal(encounter(e),'feeding');
 const meal=e.energyFlow.snakeMeals;
 assert.ok(meal>0);
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const model of [e,copy]){
  assert.equal(encounter(model,patch,.7),'searching');
  assert.equal(encounter(model,'gulf:3',.7),'stalking');
  for(let i=0;i<100;i++)assert.equal(encounter(model),'searching');
  assert.equal(model.energyFlow.snakeMeals,meal);
  let background=0,replaced=0;
  model.onDuneFeeding=(kind,key,share,taken,offset)=>{
   if(kind==='snakes'&&key===patch){background+=taken;replaced+=offset;}
  };
  // A partial hunting window should leave some intake still outstanding.
  advanceDunes(model,.25,warm,6.5,0);
  assert.equal(encounter(model),'searching');
  assert.equal(background,0);
  assert.ok(replaced>0&&replaced<meal);
  for(let i=0;i<12;i++)advanceDunes(model,.25,warm,6.5,0);
  assert.ok(background>0&&Math.abs(replaced-meal)<1e-14);
  assert.equal(encounter(model,patch,.7),'stalking');
  assert.equal(encounter(model),'feeding');
  assert.equal(encounter(model),'searching');
 }
 assert.deepEqual(copy.duneBudgets,e.duneBudgets);
});

test('absence through a cold spell releases hunger without banking multiple meals',()=>{
 const e=new CoastalEcologySim();
 assert.equal(encounter(e),'feeding');
 const cold={...warm,airTemperature:10};
 for(let i=0;i<100;i++)advanceDunes(e,.25,cold,6.5,0);
 assert.equal(encounter(e),'searching');
 for(let i=0;i<600;i++)advanceDunes(e,.25,cold,6.5,0);
 assert.equal(encounter(e),'feeding');
 assert.equal(encounter(e),'searching');
});
