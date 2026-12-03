import test from 'node:test';
import assert from 'node:assert/strict';
import {StimulusField,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {advanceGaze,attentionProfile,findMeal,rememberMeal} from '../src/asset-studio/animal-attention.js';
import {CoastalFaunaSim,FAUNA_SPECIES} from '../src/asset-studio/coastal-fauna.js';
import {CoastalPropsView,coastalPropsForTile,perchSurface} from '../src/asset-studio/coastal-props.js';
import {grainTravel} from '../src/asset-studio/shore-bedload.js';
import {Wetland} from '../src/asset-studio/wetland.js';

test('all residents have a sensory profile; eyes, immersion and substrate motion matter',()=>{
 for(const s of FAUNA_SPECIES)assert.ok(attentionProfile(s.id),s.id);
 const field=new StimulusField(),a={x:0,y:.13,z:0,yaw:0,speciesId:'laughing-gull'};
 const stand=(x,z,y=1.63)=>field.setPlayer({x,y,z},1/30);
 stand(0,4);field.step(.1);
 assert.equal(field.senseThreat(a,null,0).threat,0);
 for(let i=0;i<15;i++){field.step(1/30);field.senseThreat(a,null,0);advanceGaze(a,1/30,field.time);}
 assert.ok(a.gazeYaw>.9&&a.gazePitch>.25&&a.gazeWeight>.85);
 const first=a.attention.until;
 field.land={height:()=>4};field.step(.3);field.senseThreat(a,null,0);
 assert.equal(a.attention.until,first,'a dune interrupts sight');
 field.setPlayer(null);field.step(4);advanceGaze(a,1,field.time);assert.equal(a.attention,null);
 field.land=null;stand(0,.4);assert.ok(field.senseThreat(a,null,0).threat>.4);
 const fish={...a,speciesId:'pinfish',y:-.3,attention:null};stand(0,.4,2.6);
 assert.equal(field.senseThreat(fish,null,0).threat,0);assert.equal(fish.attention,null);
 stand(0,.4,.18);field.senseThreat(fish,null,0);assert.equal(fish.attention.kind,'player');
 const clam={...a,speciesId:'coquina-clam',y:0,attention:null};
 stand(0,.2);stand(0,.2);field.senseThreat(clam,null,0);assert.equal(clam.attention,null);
 stand(.05,.14);assert.ok(field.senseThreat(clam,null,0).threat>.25);
});

test('gull keeps the interrupted meal location and gives up after checking an empty site',()=>{
 const food={x:0,z:0,nutrition:.8},other={x:5,z:0,nutrition:.8},a={x:.2,z:0};
 rememberMeal(a,food,1);a.x=5;
 let target=findMeal(a,[other,food],6,.1,true);
 assert.equal(target,a.mealMemory);assert.equal(target.x,0);
 food.x=9;assert.equal(findMeal(a,[food],7,0,true).x,0);
 a.x=.1;food.x=.05;assert.equal(findMeal(a,[food],8,.1,true),food);
 food.nutrition=0;
 for(let i=0;i<20;i++)findMeal(a,[other],9,1/30,false);
 assert.equal(a.mealMemory.search,0);
 for(let i=0;i<48;i++)target=findMeal(a,[other],10+i/30,1/30,true);
 assert.equal(a.mealMemory,null);assert.equal(target,other);
});

test('a feeding gull looks up, flushes from the approach and returns to finish the meal',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);sim.spawn(land);
 const a=sim.agents.find(a=>a.speciesId==='laughing-gull'&&!a.natalSite),field=new StimulusField();
 const bank=Object.create(land);bank.height=()=>0;
 const food={x:.2,y:.01,z:0,nutrition:2},ctx={land:bank,seaLevel:0,stimuli:field,windSpd:0,windX:0,windZ:0,
  alongWorldFn:()=>0,waterHeightAtFn:()=>-.4,worldAtShoreFn:()=>[2,2],time:0,carcasses:[food]};
 Object.assign(a,{x:0,y:.12,z:0,yaw:0,airborne:false,fear:0,energy:.17,satiation:.2,stamina:.9,fatigue:.1,brood:null,perch:null,hasNest:false});
 const step=()=>{ctx.time+=1/30;field.step(1/30,ctx.time);updateAgentAI(a,1/30,ctx);};
 for(let i=0;i<30&&!a.mealMemory;i++)step();
 assert.equal(a.mealMemory?.food,food);
 field.setPlayer({x:a.x,y:1.62,z:a.z+2.9},1/30);
 const before=food.nutrition;for(let i=0;i<12;i++)step();
 assert.equal(a.state,'watching');assert.equal(food.nutrition,before);assert.ok(a.gazeYaw>.6);
 field.setPlayer({x:a.x,y:1.62,z:a.z+.4},1/30);
 for(let i=0;i<8;i++)step();
 assert.ok(a.airborne);assert.equal(a.mealMemory.food,food);
 field.setPlayer(null);
 for(let i=0;i<750&&food.nutrition===before;i++)step();
 assert.ok(food.nutrition<before,'actual intake resumes after the disturbance');
});

test('an incoming gull flies past a flooded perch and reacquires the exposed support',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);sim.spawn(land);
 const a=sim.agents.find(a=>a.speciesId==='laughing-gull'&&!a.natalSite);
 const rock={cx:0,cy:.31,cz:0,ax:.22,ay:0,az:0,bx:0,by:0,bz:.12,nx:0,ny:.09,nz:0};
 const bank=Object.create(land);bank.height=()=>0;
 let water=.5;
 const ctx={land:bank,seaLevel:0,windSpd:0,windX:0,windZ:0,alongWorldFn:()=>0,
  waterHeightAtFn:()=>water,worldAtShoreFn:()=>[0,0],time:0};
 Object.assign(a,{x:.4,y:.65,z:0,bedY:0,roostX:0,roostZ:0,perch:{read:()=>perchSurface(rock),material:'rock'},
  energy:.98,fatigue:.96,fear:0,airborne:true,state:'landing',waterRestX:undefined,brood:null,hasNest:false});
 const step=()=>{ctx.time+=1/30;updateAgentAI(a,1/30,ctx);};
 step();assert.equal(a.state,'circling');assert.ok(a.airborne&&!a.onPerch);
 rock.cx+=.14;water=-.2;for(let i=0;i<10;i++)step();assert.equal(a.state,'circling');
 for(let i=0;i<360&&!a.onPerch;i++)step();
 assert.ok(a.onPerch,a.stateLabel);assert.ok(Math.abs(a.x-rock.cx)<.2);
});

test('fish see a real moving shell across an undrawn tile, then lose interest in still grains',()=>{
 const land=new Wetland(2187);let g,tile;
 for(let z=-4;z<=4&&!g;z++)for(let x=-4;x<=4&&!g;x++){
  tile=coastalPropsForTile(land,x,z);
  g=tile.groups.find(p=>p.grain&&p.indices.length===2&&p.itemIndices.length&&p.baseH>=0&&p.baseH<.18);
 }
 assert.ok(g);
 const props=Object.assign(Object.create(CoastalPropsView.prototype),{tiles:new Map(),view:{},dynamicGroups:new Map(),settledEdits:new Map()});
 let level=g.baseH+.014;
 const sea={seaLevel:0,height:()=>level};
 const fish={x:g.x+.18,y:g.baseH+.09,z:g.z,bedY:g.baseH};
 assert.equal(props.movingGrainNear(fish,land,sea,0),null);
 level+=.085;const cue=props.movingGrainNear(fish,land,sea,.25);
 assert.ok(cue?.speed>.025);assert.equal(props.tiles.size,0);
 const [key,id]=cue.id.split(':'),[tx,tz]=key.split(',').map(Number);
 const actual=coastalPropsForTile(land,tx,tz).groups[Number(id)],travel=grainTravel(actual,sea,land,null,null);
 assert.ok(Math.abs(actual.x+travel*actual.grain.ux-cue.x)<1e-8&&Math.abs(actual.z+travel*actual.grain.uz-cue.z)<1e-8);
 assert.equal(props.movingGrainNear(fish,land,sea,.50),null);
 const sim=new CoastalFaunaSim(2187);sim.spawn(land);
 const a=sim.agents.find(a=>a.speciesId==='pinfish');
 const spot={x:a.x+.4,y:a.y-.06,z:a.z+.24,id:'shell',speed:.25};
 sim.agents=[a];sim.movingGrainNear=()=>spot;
 for(let i=0;i<12;i++)sim.step(1/30,land,{speed:1},{seaLevel:0,height:()=>0});
 assert.equal(a.state,'investigating');assert.equal(a.attention.id,'shell');
 sim.emitStimulus(a.x,a.y,a.z,'splash',1.9,3,0,0,0,.5,'splash');
 sim.step(1/30,land,{speed:1},{seaLevel:0,height:()=>0});assert.equal(a.state,'evading');
});

test('a feeding kelp fly leaves food untouched while flushing and revisits it after the danger passes',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);sim.spawn(land);
 const a=sim.agents.find(a=>a.speciesId==='kelp-fly');
 sim.agents=[a];
 Object.assign(a,{energy:.32,satiation:.32,stamina:.93,fatigue:.05,fear:0});
 const food={x:a.x,y:a.y,z:a.z,nutrition:1,ttl:45},field=new StimulusField();
 const ctx={land,seaLevel:0,stimuli:field,windSpd:0,windX:0,windZ:0,wrackDAt:()=>2,
  alongWorldFn:()=>0,worldAtShoreFn:()=>[food.x,food.z],time:0,carcasses:[food]};
 const step=()=>{ctx.time+=1/30;field.step(1/30,ctx.time);updateAgentAI(a,1/30,ctx);};
 step();assert.equal(a.mealMemory?.food,food);
 const before=food.nutrition;
 field.emit(a.x+.1,a.y,a.z,'looming',1.4,2,0,0,0,.35,'moving object');
 for(let i=0;i<12;i++)step();
 assert.equal(a.state,'evading');assert.equal(food.nutrition,before);
 for(let i=0;i<220&&food.nutrition===before;i++)step();
 assert.ok(food.nutrition<before);
});
