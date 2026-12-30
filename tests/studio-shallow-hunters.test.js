import assert from 'node:assert/strict';
import test from 'node:test';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {consumePrey,preyExposure} from '../src/asset-studio/coastal-ai.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,beginBird,finishBird} from '../src/asset-studio/shorebird-motion.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {heron,egret,huntShallows,inWadingRange} from '../src/asset-studio/snowy-egret.js';
import {advanceGaze} from '../src/asset-studio/animal-attention.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';
import {baitTransferError,baitfishBalance} from '../src/asset-studio/coastal-baitfish.js';
import {advanceMigration,passageError} from '../src/asset-studio/coastal-migration.js';
import {seedFlatfish,restOnBed} from '../src/asset-studio/gulf-flounder.js';
import {syncVisitorPresence,stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {fishHead,drawCoastalFish} from '../src/asset-studio/fish-form.js';
import {visitorPresent,gulfSector} from '../src/asset-studio/wildlife-presence.js';
import {dimensions,animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {response} from '../src/asset-studio/wildlife-defence.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {establishEcology,regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {randomSequence} from '../src/asset-studio/family.js';

const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const save=a=>JSON.parse(JSON.stringify(a));
const level={height:()=>0,climate:{...DEFAULT_COASTAL_CLIMATE,solarHour:11,dayOfYear:200,seaLevelOffset:1}};
const live={barrierWildlife:true,naturalOrigins:true,briefSquid:true};
const dt=1/60,flat='gulf-flounder';
function trial(bird){
 const ecology=new CoastalEcologySim(live);
 ecology.reset(2187,level.climate);
 ecology.tide.effectiveDatumM=.02;
 advanceMigration(ecology,2,{season:{day:200},waterTempC:27});
 const a=bird?{x:1,y:(.38+.38*.233)*1.16,z:1,yaw:0,len:1.16,height:.233*1.16,width:.22*1.16,wingSpan:1.9,bedY:0,sizeScale:1,
  guild:heron.guild,speciesId:heron.id,id:7,energy:.6,satiation:.15,phase:0,homeX:1,homeZ:1,foodSector:'gulf:0'}:
  seedFlatfish(level,(land,x,z)=>[x,z],24,randomSequence(9))[0];
 if(bird){
  createBipedRig(a,level);initBird(a);
 }else{
  Object.assign(a,{x:1,z:1,homeX:1,homeZ:1,yaw:0,rank:0,id:8,size:.16});
  restOnBed(a,level,1);syncVisitorPresence(a,ecology,0);
 }
 const p={x:bird?2.33:1.41,y:bird?.13:.088,z:bird?1.17:1.025,visibility:1,emerged:true,alive:true,id:4,bedY:0,bedCanopy:0,
  guild:'baitfish',speciesId:'baitfish',width:.011,len:.065,sizeScale:1,foodSector:gulfSector(a)};
 const ctx={land:level,ecology,seaLevel:bird?.31:1,forageFish:[p],time:0,habitatTravel:true};
 function step(){
  ctx.time+=dt;
  if(!bird)return stepGulfHunters([a],dt,ctx);
  beginBird(a);
  huntShallows(a,dt,ctx,false,consumePrey,preyExposure);
  finishBird(a,dt,ctx);
  advanceGaze(a,dt,ctx.time);
 }
 return {a,p,ctx,step,e:ecology};
}

function balances(e){
 close(baitTransferError(e));close(passageError(e));
 for(const n of Object.values(baitfishBalance(e)))close(n);
 for(const n of Object.values(e.seabirdBalance(heron.guild)))close(n);
}

for(const bird of [true,false])test((bird?heron.commonName:'Gulf flounder')+' must close the gap before taking a single local ration',()=>{
 const {a,p,e,ctx,step}=trial(bird);
 const before=e.foodAt(p.guild,p.foodSector),bank=e.foodAt(p.guild,'gulf:1');
 assert.equal(consumePrey(a,p,.2,ctx),false);
 let min=Infinity;
 function check(){
  const {tip,lip,radius}=bird?billLandmarks(a):fishHead(a);
  const point=tip??lip;
  min=Math.min(min,Math.hypot(point.x-p.x,point.y-p.y,point.z-p.z)-radius-p.width/2);
 }
 for(let i=0;i<200&&p.alive;i++){
  const yaw=a.yaw;check();step();check();
  assert.ok(Math.abs(a.yaw-yaw)<.15);
  if(i===20){
   assert.ok(a.attention?.kind==='prey'&&p.alive);
   close(e.foodAt(p.guild,p.foodSector),before);
   const copy=save(a);
   if(bird){
    restoreCheckpointPose({land:level},copy,save(checkpointPose(a)));
    assert.deepEqual(billLandmarks(a),billLandmarks(copy));
   }else assert.deepEqual(fishHead(a),fishHead(copy));
  }
 }
 assert.ok(!p.alive&&min<=0);
 assert.equal(a.captures,1);
 assert.ok(e.foodAt(p.guild,p.foodSector)<before);
 close(e.foodAt(p.guild,'gulf:1'),bank);
 assert.equal(consumePrey(a,p,.2,ctx),false);
 balances(e);
 const copy=new CoastalEcologySim(live);
 copy.restore(save(e.snapshot()));balances(copy);
 close(copy.foodAt(p.guild,p.foodSector),e.foodAt(p.guild,p.foodSector));
});

test('a great blue heron can reach beyond the egret flat only with a planted foot and submerged prey',()=>{
 const {a,p,ctx,step,e}=trial(true);
 assert.ok(inWadingRange(a,p,ctx));
 assert.ok(!inWadingRange({...a,len:.61,guild:egret.guild},p,ctx));
 assert.ok(!inWadingRange({...a,sizeScale:.6},p,ctx));
 assert.ok(!inWadingRange(a,{...p,y:.36},ctx));
 const loose=save(a);
 for(const f of loose.bipedRig.motion.feet)f.plant=false;
 assert.ok(!inWadingRange(loose,p,ctx));
 const before=e.foodAt(p.guild,p.foodSector);
 ctx.seaLevel=.56;
 for(let i=0;i<140;i++)step();
 assert.ok(a.airborne&&p.alive);
 close(e.foodAt(p.guild,p.foodSector),before);
});

test('no bed strike through a barrier, at oversized prey or after a target leaves',()=>{
 const {a,p,ctx,step,e}=trial(false);
 const before=e.foodAt(p.guild,p.foodSector);
 p.sizeScale=2;
 for(let i=0;i<40;i++)step();
 assert.equal(a.state,'ambushing');close(a.x,1);
 p.sizeScale=1;
 ctx.land={...level};
 const sand={version:1,islands:[{packets:[{radius:.09,position:{x:1.26,y:.06,z:1}}]}]};
 setBarriers(ctx.land,null,sand);
 for(let i=0;i<40;i++)step();
 assert.equal(a.state,'ambushing');close(a.x,1);
 ctx.land=level;
 for(let i=0;i<24;i++)step();
 assert.equal(a.state,'striking');
 p.emerged=false;
 for(let i=0;i<300;i++)step();
 assert.equal(a.state,'ambushing');
 close(a.y,a.bed+dimensions(a).h/2);
 assert.ok(p.alive);close(e.foodAt(p.guild,p.foodSector),before);balances(e);
});

test('a released flounder turns, pushes against water and descends to the bed after the threat passes',()=>{
 const {a,ctx,step}=trial(false);
 ctx.forageFish=[];
 const water={mass:50,u:0,v:0,w:0,jx:0,jy:0,jz:0};
 ctx.exchange={at:()=>water};
 const mass=animalMass(a);
 response(a,Math.PI/2);
 for(let i=0;i<37;i++){
  const yaw=a.yaw;step();
  assert.ok(Math.abs(a.yaw-yaw)<.14);
  close(mass*a.vx+water.jx);close(mass*a.vy+water.jy);close(mass*a.vz+water.jz);
 }
 assert.ok(a.yaw>1&&a.y>.12&&a.speed>.1&&a.stamina<1);
 assert.equal(a.state,'evading');
 const prior=save(a),render=d=>{
  const parts=[];
  drawCoastalFish(parts,a,2*a.size,1,d,(out,x,y,z)=>{const part={x,y,z};out.push(part);return part;});
  return parts;
 };
 const fine=render(.7),far=render(20);
 const eyes=fine.filter(p=>p.fish.name==='eye');
 assert.equal(eyes.length,2);assert.ok(eyes.every(p=>p.y>a.y));
 assert.ok(Math.hypot(eyes[0].x-eyes[1].x,eyes[0].z-eyes[1].z)>.01);
 assert.deepEqual(fine[0],far[0]);
 const tail=envelope(a,dimensions(a),level).at(-1);
 close(tail.x.dot(tail.z));close(tail.z.length(),1);
 assert.deepEqual(save(a),prior);
 for(let i=0;i<590;i++)step();
 assert.equal(a.state,'ambushing');
 close(a.y,dimensions(a).h/2);assert.ok(a.speed<.01);
 const x=a.x;
 delete ctx.exchange;ctx.sea={flow:()=>({x:.14,z:0})};
 for(let i=0;i<150;i++)step();
 assert.ok(a.x>x+.1);
});

test('warm entry needs a flooded bed and a funded Gulf visit that can end',()=>{
 const {a,ctx,step,e}=trial(false);
 assert.ok(visitorPresent(a,e));
 for(const elevation of [1,-3]){
  assert.equal(seedFlatfish({...level,height:()=>elevation},(land,x,z)=>[x,z],24,randomSequence(9)).length,0);
 }
 const route=e.migration[flat];
 advanceMigration(e,2,{season:{day:200},waterTempC:9});
 assert.equal(route.mass,0);assert.ok(!visitorPresent(a,e));
 const departed=save(a);
 step();
 // Presentation can fade after departure. The animal stops interacting immediately.
 assert.ok(a.presence<departed.presence);
 assert.deepEqual({...save(a),presence:departed.presence},departed);
 assert.ok(!visitorPresent(a,e));
 advanceMigration(e,96,{season:{day:350},waterTempC:25});
 assert.equal(route.mass,0);
 balances(e);
 const old=new CoastalEcologySim({barrierWildlife:true});
 assert.equal(old.migration[flat],undefined);assert.equal(old.guilds.greatBlueHerons,undefined);
});

test('old beaches pick up only the missing stocks without charging past catches to saved baitfish',()=>{
 const seed=2187,sky=new CoastalWeatherSim(seed),e=new CoastalEcologySim({...live,sketchWildlife:true,shoreGels:true});
 const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:211,solarHour:0};
 sky.reset(seed,'steady',climate);
 establishEcology(e,seed,climate,null,sky);
 const legacy=save(e.snapshot()),prior=regionalSample(seed,241).state;
 legacy.season.day=211;
 delete legacy.guilds.greatBlueHerons;
 delete legacy.seabirdBudgets.greatBlueHerons;
 delete legacy.baitfishBudget.audit.opening.greatBlueHerons;
 legacy.baitfishBudget.audit.visitor-=legacy.migration[flat].meals;
 delete legacy.migration[flat];
 e.restore(legacy);
 assert.ok(prior.migration[flat].mass>0&&prior.migration[flat].meals>0);
 assert.deepEqual(e.migration[flat],prior.migration[flat]);
 close(e.guilds.greatBlueHerons,prior.guilds.greatBlueHerons);
 close(e.seabirdBudgets.greatBlueHerons.away,prior.seabirdBudgets.greatBlueHerons.away);
 close(e.guilds.baitfish,legacy.guilds.baitfish);close(e.guilds.snowyEgrets,legacy.guilds.snowyEgrets);
 balances(e);
 advanceMigration(e,2,{season:{day:211},waterTempC:10});
 const later=save(e.snapshot());
 e.restore(later);
 assert.equal(e.migration[flat].mass,0);
 assert.deepEqual(e.seabirdBudgets.greatBlueHerons,later.seabirdBudgets.greatBlueHerons);
 close(e.guilds.baitfish,later.guilds.baitfish);balances(e);
});
