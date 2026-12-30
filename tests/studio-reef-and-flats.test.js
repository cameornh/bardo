import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {consumePrey,preyExposure} from '../src/asset-studio/coastal-ai.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,beginBird,finishBird} from '../src/asset-studio/shorebird-motion.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {birdYield,guanoShare} from '../src/asset-studio/coastal-seabirds.js';
import {waders,flatAccess,waderRation,feedWaders} from '../src/asset-studio/coastal-waders.js';
import {egret,huntShallows,inWadingRange} from '../src/asset-studio/snowy-egret.js';
import {advanceGaze} from '../src/asset-studio/animal-attention.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {drillId,recruitDrill,forageDrill,drillTip,boreSite} from '../src/asset-studio/oyster-drill.js';
import {drillPose} from '../src/asset-studio/drill-form.js';
import {settleOyster,assimilate} from '../src/asset-studio/eastern-oyster.js';
import {seedEncrusters,stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

const options={barrierWildlife:true,naturalOrigins:true};
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const save=a=>JSON.parse(JSON.stringify(a));
const level={height:()=>0,climate:{...DEFAULT_COASTAL_CLIMATE,solarHour:12}};
function flats(){
 const ecology=new CoastalEcologySim(options);
 ecology.reset(2187,level.climate);
 ecology.tide.effectiveDatumM=.02;
 const a={x:0,y:.256,z:0,yaw:0,len:.61,height:.128,width:.12,wingSpan:1,bedY:0,sizeScale:1,
  guild:egret.guild,speciesId:egret.id,id:7,energy:.6,satiation:.15,phase:0,homeX:0,homeZ:0,foodSector:'bay:0'};
 createBipedRig(a,level);initBird(a);
 const p={x:.76,y:.054,z:.16,visibility:1,emerged:true,alive:true,id:4,bedY:0,bedCanopy:0,
  guild:'seagrassShrimp',width:.008,len:.032,foodSector:'bay:0'};
 const ctx={land:level,ecology,seaLevel:.11,shrimp:[p],time:0};
 function step(){
  ctx.time+=1/60;
  beginBird(a);
  huntShallows(a,1/60,ctx,false,consumePrey,preyExposure);
  finishBird(a,1/60,ctx);
  advanceGaze(a,1/60,ctx.time);
 }
 return {a,p,ctx,step};
}

test('a wader needs submerged prey, a foothold, and actual bill contact to debit a shrimp',()=>{
 const {a,p,step,ctx}=flats(),e=ctx.ecology;
 const before=e.foodAt(p.guild,p.foodSector),bank=e.foodAt(p.guild,'bay:1');
 assert.equal(consumePrey(a,p,.16,ctx),false);
 assert.ok(inWadingRange(a,p,ctx));
 const suspended=save(a);
 for(const f of suspended.bipedRig.motion.feet)f.plant=false;
 assert.ok(!inWadingRange(suspended,p,ctx));
 assert.ok(!inWadingRange({...a,sizeScale:.5},p,ctx));
 const profile=waders[a.guild];
 assert.equal(flatAccess(profile,{effectiveDatumM:-.4}),0);
 assert.equal(flatAccess(profile,{effectiveDatumM:.4}),0);
 assert.ok(flatAccess(profile,e.tide)>.5);
 let smallest=Infinity,turn=0;
 for(let i=0;i<135&&p.alive;i++){
  const {tip}=billLandmarks(a),yaw=a.yaw;
  smallest=Math.min(smallest,Math.hypot(p.x-tip.x,p.y-tip.y,p.z-tip.z));
  step();
  turn=Math.max(turn,Math.abs(a.yaw-yaw));
  if(i===17){
   assert.ok(a.attention&&a.x>0&&p.alive);
   const saved=save(checkpointPose(a)),copy={...a};
   restoreCheckpointPose({land:level},copy,saved);
   assert.deepEqual(billLandmarks(a),billLandmarks(copy));
  }
 }
 assert.ok(!p.alive&&smallest<.009&&turn<.15);
 assert.ok(e.foodAt(p.guild,p.foodSector)<before);
 close(e.foodAt(p.guild,'bay:1'),bank);
 close(e.shrimpBalance());close(e.seabirdBalance(a.guild).adults);
 assert.equal(consumePrey(a,p,.16,ctx),false);
});

test('the shallow-water window closes on either side of the tide or when the prey is removed',()=>{
 for(const change of [{seaLevel:.01},{seaLevel:.33},{shrimp:[]}]){
  const {p,ctx,step}=flats();
  Object.assign(ctx,change);
  for(let i=0;i<140;i++)step();
  assert.ok(p.alive);
 }
});

test('visible shrimp catches offset the same stretch of background feeding across restore',()=>{
 const {a,p,ctx}=flats(),e=ctx.ecology,k=a.guild,key=p.foodSector,source=p.guild;
 const hourly=waderRation(e,k,source,key),opening=e.guilds[source];
 const ledger=e.seabirdBudgets[k].observed,prior=ledger[source]??0;
 for(let i=0;i<8;i++)assert.ok(e.feedLocal(k,source,key,.01,.125)>0);
 const taken=ledger[source]-prior;
 assert.ok(taken>0&&taken<=hourly+1e-12);
 close(opening-e.guilds[source],taken);
 const loaded=new CoastalEcologySim(options);
 loaded.restore(save(e.snapshot()));
 const local=loaded.foodAt(source,key);
 feedWaders(loaded,k,.5,{tide:loaded.tide,daylight:1},birdYield,guanoShare(1));
 close(loaded.foodAt(source,key),local);
 assert.ok(loaded.guilds[source]<e.guilds[source]);
 close(loaded.shrimpBalance());
 close(loaded.seabirdBalance(k).adults);
});

function pair(){
 const base={seed:3,id:'r',diameter:.088,x:0,y:0,z:0,nx:0,ny:1,nz:0,cohort:0};
 const d={speciesId:drillId,x:-.089,y:.0096,z:0,yaw:.2,nx:0,ny:1,nz:0,bedY:0,len:.030,width:.017,height:.0192,
  rank:.3,massStock:.0000007,age:0,life:3000,feel:0,phase:0,pitch:0,alarm:0,extension:0,sweep:0,alive:true};
 const o=settleOyster(base);
 o.massStock=.055*.048**3;o.wet=1;assimilate(o,0,0,false);o.openness=1;
 return {d,o};
}

test('a drill walks to the valve, leaves its hole behind and can finish a single meal after a break',()=>{
 const {d,o}=pair(),total=d.massStock+o.massStock;
 let waste=0;
 const step=(count,sea=.15,land=level)=>{
  for(let i=0;i<count;i++)waste+=forageDrill(d,[o],.5,1,sea,land);
 };
 step(8);
 assert.ok(!o.bore&&d.x>-.089&&d.yaw<.2);
 step(52);
 const depth=o.bore.depth;
 assert.ok(depth>0&&depth<o.bore.thickness);
 close(drillTip(d).distanceTo(boreSite(d,o).point));
 close(drillPose(d).tip.distanceTo(drillTip(d)));
 step(10,-.1);
 step(10,.1,{...level,environment:()=>({salinity:.12})});
 d.carried=true;step(10);
 assert.equal(o.bore.depth,depth);
 d.carried=false;o.carried=true;
 const point=boreSite(d,o).point;
 o.yaw+=Math.PI;
 assert.ok(point.distanceTo(boreSite(d,o).point)>.02);
 step(3);assert.equal(o.bore.depth,depth);
 o.carried=false;o.yaw-=Math.PI;
 const copy=save({d,o});
 step(130);
 assert.ok(!o.alive&&o.massStock===0&&d.massStock>7e-7);
 for(let i=0;i<130;i++)forageDrill(copy.d,[copy.o],.5,1,.15,level);
 close(copy.d.massStock,d.massStock);
 close(waste+o.massStock+d.massStock,total);
 const spent=o.bore.depth;
 step(30);assert.equal(o.bore.depth,spent);close(waste+d.massStock,total);
});

test('a change in salinity interrupts arrivals and thicker valves take longer to bore',()=>{
 const rim={seed:11,x:0,y:0,z:0,openReef:true,diameter:.1,entryThreshold:1};
 const tide=salinity=>recruitDrill(rim,1,.1,{environment:()=>({salinity})});
 tide(.95);
 const exposure=rim.exposure;
 assert.ok(exposure>0);
 tide(.08);
 close(rim.exposure,exposure);
 tide(.95);
 close(rim.exposure,2*exposure);
 const {d,o}=pair();
 for(let i=0;i<60;i++)forageDrill(d,[o],.5,1,.1,level);
 const thick=save({d,o});
 thick.o.bore.thickness*=2;
 for(let i=0;i<100;i++){
  forageDrill(d,[o],.5,1,.1,level);
  forageDrill(thick.d,[thick.o],.5,1,.1,level);
 }
 assert.ok(!o.alive&&thick.o.alive&&thick.o.bore.depth>o.bore.depth);
});

function beach(){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim(options);
 eco.reset(2187,land.climate);
 return {land,eco};
}
const drills=rec=>rec.encrusters.filter(a=>a.speciesId===drillId);

test('a live reef inherits ongoing predation and balances arrivals, tissue, filtration and sediment',()=>{
 const {land,eco}=beach(),key='gulf:4';
 const rec=seedEncrusters(land,4,worldAtShore,null,eco,true);
 assert.ok(drills(rec).some(a=>a.age>0));
 assert.ok(rec.encrusters.some(a=>a.bore?.depth>0));
 // Include the benthic prey withdrawn by gobies in the closed patch.
 const total=()=>eco.resources.plankton+eco.resources.phytoplankton+eco.resources.meiofauna+eco.resources.sedimentFood+
  (rec.biodeposits??0)+rec.encrusters.reduce((s,a)=>s+a.massStock,0)-rec.bases.reduce((s,b)=>s+(b.drillIn??0),0);
 const opening=total();
 const ctx={land,ecology:eco,seaLevel:.4,elapsedHours:1};
 for(let i=0;i<1300;i++)stepEncrusters(rec,key,.125,ctx);
 assert.ok(rec.bases.some(b=>b.drillIn>0));
 close(total(),opening);close(eco.marineBalance());
 const copy=seedEncrusters(land,4,worldAtShore,save(rec),eco,true);
 assert.deepEqual(save(copy.encrusters),save(rec.encrusters.map(a=>({...a,carried:false}))));
});

test('released reef and flat animals keep their identity and solved pose across a save',()=>{
 const {land,eco}=beach();
 const sim=Object.assign(new CoastalFaunaSim(2187),{articulatedBirds:true,habitatTravel:true,
  sketchWildlife:true,smallBedWildlife:true,spectralWildlife:true,ecology:eco});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const load=along=>{sim.ensureSectorsAround(...worldAtShore(land,152,along),land);sim.syncCalendar(land);};
 load(152);
 const reef=sim.sectorRecords.get('gulf:3'),d=drills(reef)[0];
 assert.ok(d&&smallWildlifeView(sim,land,drillId,d));
 const site=new Vector3().copy(d);
 assert.equal(view.beginGrab(site,.001),1);
 const [x,z]=worldAtShore(land,-4,108);
 view.moveGrab(new Vector3(x,.6,z));
 assert.ok(d.carried&&d.falling&&d.alarm>0);
 view.endGrab();
 const moved=()=>drills(sim.sectorRecords.get('gulf:2')).find(q=>q.id===d.id);
 assert.equal(moved(),d);assert.ok(!d.carried);
 const ctx={land,ecology:eco,seaLevel:.5,elapsedHours:.002};
 const settle=n=>{for(let i=0;i<n;i++)stepEncrusters(sim.sectorRecords.get('gulf:2'),'gulf:2',.025,ctx);};
 settle(1);assert.ok(d.y<.6&&d.y>.5&&d.falling);
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 const after=moved();
 close(after.y,d.y);assert.ok(after.falling);
 settle(600);
 assert.ok(!after.falling&&after.feel>0&&after.alive);
 const a=sim.agents.find(q=>q.speciesId===egret.id&&q.emerged);
 assert.ok(a);
 const p=new Vector3().copy(a);
 assert.equal(view.beginGrab(p,.002),1);
 const grip={mass:view.hand[0].mass},release=struggle(grip,view.hand);
 p.y+=.28;
 for(let i=0;i<12;i++){
  grip.struggle(new Vector3(0,9.81,0),{position:p,velocity:new Vector3()},1/60);
  view.moveGrab(p);
 }
 assert.ok(a.carried&&a.bipedRig.supportCount===0);
 release();view.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm?.fly);
 const here=a.sectorKey,pose=billLandmarks(a);
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 const back=sim.agents.find(q=>q.speciesId===egret.id&&q.sectorKey===here);
 assert.deepEqual(billLandmarks(back),pose);
 load(1500);load(152);
 assert.equal(drills(sim.sectorRecords.get('gulf:2')).filter(q=>q.id===d.id).length,1);
});
