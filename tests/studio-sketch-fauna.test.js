import {stepBipedIK} from '../src/asset-studio/coastal-kinematics.js';
import {skipperSkin,starSkin,blendDistance} from '../src/asset-studio/sketch-fauna/skin.js';
import {drawSketch} from '../src/asset-studio/sketch-fauna/forms.js';
import {connectPose} from '../src/asset-studio/fauna-joins.js';
import {shellFit,shellGrowth,shellSurface} from '../src/asset-studio/sketch-fauna/shell.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {establishCrescents,moveGatheredStones,noseGrip} from '../src/asset-studio/sketch-fauna/shingle.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {stepSketch,lookoutSeat,timberFloor} from '../src/asset-studio/sketch-fauna/behavior.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {CoastalGroundContact} from '../src/asset-studio/coastal-ground-contact.js';
import {faunaContact} from '../src/asset-studio/island-shore/support.js';
import {collectHand} from '../src/asset-studio/island-shore/animal-contact.js';
import {startEscape} from '../src/asset-studio/island-shore/release-response.js';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';
import {CoastalFaunaSim,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {sketches,sketchById} from '../src/asset-studio/sketch-fauna/residents.js';

function beach(on=true){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({sketchWildlife:on,barrierWildlife:true});
 eco.reset(2187,land.climate);
 const props=Object.assign(Object.create(CoastalPropsView.prototype),{tiles:new Map(),view:{spectralOptics:true,islandShore:true}});
 sim.assignSupport=(...args)=>props.assignSupport(...args);
 sim.sketchWildlife=on;sim.spectralWildlife=true;
 sim.ecology=eco;sim.spawn(land);
 const animals=()=>sim.agents.filter(a=>sketchById.has(a.speciesId));
 const tick=(dt=.05)=>{
  const wind={speed:2,x:1,z:1};
  eco.advanceRealSeconds(dt,land.climate,wind);
  sim.step(dt,land,wind,null,eco);
 };
 return {sim,land,eco,animals,tick};
}

test('only live opt-in sectors gain imagined fauna, four shell outlines and guide portraits',()=>{
 const base=beach(false),{sim,land,animals}=beach();
 assert.equal(base.animals().length,0);
 assert.equal(sim.agents.length-base.sim.agents.length,animals().length);
 const subjects=animals();
 assert.deepEqual(new Set(subjects.map(a=>a.speciesId)),new Set(sketchById.keys()));
 assert.deepEqual(new Set(subjects.filter(a=>a.speciesId==='hobbleshell').map(a=>a.shellForm)),new Set([0,1,2,3]));
 for(let i=0;i<4;i++){
  const shot=smallWildlifeView(sim,land,'hobbleshell',{x:0,z:0},null,i);
  assert.equal(shot.shellForm,i);
 }
 const ground=new CoastalGroundContact();ground.update(land,{x:0,z:0});
 const contact=faunaContact(ground);
 for(const {id,swims} of sketches){
  assert.ok(inventory.some(r=>r.id===id&&r.latin==='Imagined species'&&r.status==='Beach'));
  const vp=smallWildlifeView(sim,land,id,{x:0,z:0},contact);
  assert.ok(vp&&[...vp.target,...vp.position].every(Number.isFinite),id);
  assert.deepEqual([ground.ex,ground.ez],[0,0]);
  const a=subjects.find(b=>b.x===vp.target[0]&&b.z===vp.target[2]);
  assert.equal(a.speciesId,id);
  if(swims)assert.ok(a.y<land.climate.seaLevelOffset&&a.y>land.height(a.x,a.z));
  const pose=[a.x,a.y,a.z,a.gait,a.yaw];
  const hand=[];
  collectHand(sim,a,.002,hand);
  assert.ok(hand.some(h=>h.animal===a&&h.mass>0));
  for(const h of hand)h.animal.carried=false;
  const single={...sim,agents:[a],sectorRecords:new Map(),carcasses:[]};
  const rows=collectFaunaEllipsoids(single,a);
  assert.ok(rows.length>4,id);
  if(id==='pink-thread'||id==='blue-veilfin'){
   const coat=rows.filter(e=>e.skin&&e.soft>=.42);
   assert.ok(coat.length>1000&&coat.length<4096);
   for(const e of coat){
    assert.ok(Math.abs(Math.hypot(e.ax,e.ay,e.az)-Math.hypot(e.sx,e.sy,e.sz))<1e-8);
    assert.equal(e.thirdRatio,1);
    assert.ok(e.density<.5);
   }
  }
  for(const e of rows)assert.ok(Number.isFinite(e.cx+e.cy+e.cz+e.ax+e.ay+e.az+e.sx+e.sy+e.sz+e.thirdRatio));
  collectFaunaEllipsoids(single,{x:a.x+45,y:a.y,z:a.z},68,[],null,null,1,470);
  assert.deepEqual([a.x,a.y,a.z,a.gait,a.yaw],pose);
 }
});

test('perched shingle skippers track a distant observer, jump, land, flee, and return after feeding',()=>{
 const {land,sim,animals,eco}=beach();
 const a=animals().find(b=>b.speciesId==='violet-lookout'&&b.onPerch);
 const p=lookoutSeat(a);
 assert.ok(Math.abs(a.y-a.height*.5-p.y)<1e-7);
 const ctx={land,seaLevel:0,stimuli:sim.stimuli,ecology:eco,time:0};
 const run=(n,player)=>{
  for(let i=0;i<n;i++){
   ctx.time+=.025;
   sim.stimuli.setPlayer(player,.025);
   a.feedTimer=Math.max(0,a.feedTimer-.025);
   stepSketch(a,.025,ctx,false,consumePrey);
  }
 };
 a.satiation=.75;
 run(36,{x:p.x+4,y:p.y+1.6,z:p.z});
 assert.ok(a.onPerch&&a.stateLabel==='watching you'&&Math.cos(a.yaw)>.995);
 run(1,{x:p.x+1,y:p.y+1.6,z:p.z});
 assert.ok(!a.onPerch&&a.jumping&&a.vy>0&&a.vx<0);
 run(25,null);
 assert.ok(!a.jumping&&a.x<p.x-.35&&a.fear>0);
 assert.ok(Math.abs(a.y-land.height(a.x,a.z)-.5*a.height)<1e-7);
 a.satiation=.15;
 run(620,null);
 assert.ok(a.lastMeal&&a.onPerch);
 startEscape(a,0);
 assert.ok(a.releaseAlarm&&!a.onPerch&&!a.jumping);
});

test('grazing and predation draw from the local food ledger and cannot consume held prey',()=>{
 const {land,eco,animals}=beach();
 const get=id=>animals().find(b=>b.speciesId===id);
 const mite=get('petal-mite'),hunter=get('violet-lookout'),sector=mite.sectorKey;
 const ctx={land,seaLevel:0,ecology:eco,time:4,nearList:key=>key==='sketchPrey'?[mite]:[]};
 Object.assign(mite,{satiation:.1,feedTimer:0});
 const food=eco.foodAt('wrack',sector);
 stepSketch(mite,.02,ctx,false,consumePrey);
 assert.ok(mite.satiation>.1&&eco.foodAt('wrack',sector)<food);
 Object.assign(hunter,{x:mite.x,y:mite.y,z:mite.z,perch:null,onPerch:false,feedTimer:0,satiation:.1});
 const prey=eco.foodAt(mite.guild,sector);
 mite.carried=true;
 assert.equal(consumePrey(hunter,mite,.115,ctx),false);
 mite.carried=false;
 stepSketch(hunter,.02,ctx,false,consumePrey);
 assert.equal(mite.deathCause,'predation');
 assert.equal(hunter.captures,1);
 assert.ok(eco.foodAt(mite.guild,sector)<prey);
 assert.equal(consumePrey(hunter,mite,.115,ctx),false);
});

test('worker and local decisions agree through feeding, movement and a population round trip',()=>{
 const {sim,land,eco,animals,tick}=beach();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},{speed:2,x:1,z:1});
 for(let i=0;i<12;i++){
  tick();worker.step({...input,dt:.05,tick:i+1});
 }
 const poses=agents=>agents.filter(a=>sketchById.has(a.speciesId)).map(a=>[a.speciesId,a.x,a.y,a.z,a.satiation,a.state]);
 assert.deepEqual(poses(worker.root.sim.agents),poses(sim.agents));
 const ids=()=>animals().map(a=>a.speciesId).sort(),before=ids();
 sim.restorePopulation(sim.populationSnapshot(),land,eco);
 assert.deepEqual(ids(),before);
 tick();
 for(const a of animals())assert.ok(Number.isFinite(a.x+a.y+a.z+a.energy+a.satiation));
});

test('the shy grazer hides its feet and the tiny shell pauses between bursts',()=>{
 const {land,animals,sim}=beach();
 const shell=animals().find(a=>a.speciesId==='hobbleshell');
 const star=animals().find(a=>a.speciesId==='milk-star');
 const ctx={land,seaLevel:0,stimuli:sim.stimuli,time:1};
 const x=shell.x,z=shell.z;
 sim.stimuli.setPlayer({x:x-1,y:shell.y+1.6,z},.025);
 stepSketch(shell,.025,ctx,false,consumePrey);
 assert.ok(shell.retracted&&shell.x===x&&shell.z===z);
 sim.stimuli.setPlayer(null,.025);
 const steps=[];
 for(let i=0;i<44;i++){
  ctx.time+=.025;
  stepSketch(shell,.025,ctx,false,consumePrey);
  stepSketch(star,.025,ctx,false,consumePrey);
  steps.push(star.speed);
 }
 assert.ok(!shell.retracted&&Math.hypot(shell.x-x,shell.z-z)>.01);
 assert.ok(steps.includes(0)&&Math.max(...steps)>.055);
});

test('petal mites follow a moving log, lose submerged support and cannot teleport back after handling',()=>{
 const {land,animals}=beach();
 const a=animals().find(b=>b.speciesId==='petal-mite'&&b.onPerch);
 assert.equal(a.perch.material,'driftwood');
 const p=a.perch.read(),y=a.y;
 assert.ok(Math.abs(y-p.height(a.x,a.z)-.48*a.height)<1e-6);
 const start=[a.x,a.z];
 const ctx={land,seaLevel:0,time:0};
 for(let i=0;i<15;i++)stepSketch(a,.05,ctx,false,consumePrey);
 assert.ok(Math.hypot(a.x-start[0],a.z-start[1])>.00005);
 a.perch.read=()=>({...p,y:p.y+.04,height:(x,z)=>p.height(x,z)+.04});
 stepSketch(a,.05,ctx,false,consumePrey);
 assert.ok(Math.abs(a.y-p.height(a.x,a.z)-.04-.48*a.height)<1e-6);
 ctx.seaLevel=a.y+.2;
 stepSketch(a,.05,ctx,false,consumePrey);
 assert.ok(!a.onPerch);
 a.x+=1;
 ctx.seaLevel=0;
 stepSketch(a,.05,ctx,false,consumePrey);
 assert.ok(!a.onPerch&&Math.abs(a.x-start[0])>.8);
});

test('a tide nautilus alternates rest, arm walking, swimming and a short trip ashore',()=>{
 const {land,animals}=beach();
 const a=animals().find(a=>a.speciesId==='checker-curl');
 const states=new Set(),ctx={land,seaLevel:0,time:0};
 let back=false;
 for(let i=0;i<3450;i++){
  ctx.time+=.05;
  stepSketch(a,.05,ctx,false,consumePrey);
  states.add(a.state);
  const floor=land.height(a.x,a.z)+a.height*.5;
  assert.ok(a.y>=floor-1e-7);
  if(a.grounded)assert.ok(Math.abs(a.y-floor)<1e-6);
  if(a.ashore)assert.ok(a.grounded&&a.bedY<.09);
  if(states.has('crawling on shore')&&a.state==='swimming')back=true;
 }
 for(const state of ['resting','walking on the seabed','crawling on shore','swimming'])assert.ok(states.has(state),state);
 assert.ok(back);
});

test('individual shells grow repeatably across detail levels and skip in alternating bursts',()=>{
 for(let form=0;form<4;form++){
  const growth=shellGrowth(form,2187);
  assert.deepEqual(growth,shellGrowth(form,2187));
  assert.notDeepEqual(growth.paths,shellGrowth(form,2190).paths);
  for(const lod of [0,1,2]){
   const rows=shellSurface(form,2187,lod);
   assert.ok(rows.length>12&&rows.length<1000);
   for(const row of rows)assert.ok([...row.a,...row.b,...row.p,...row.color,...row.normal,...row.bend,row.thickness].every(Number.isFinite));
  }
 }
 const {land,animals}=beach();
 const a=animals().find(a=>a.speciesId==='hobbleshell'&&a.shellSeed%5!==2);
 const ctx={land,seaLevel:0,time:0};
 let low=0,high=0,peak=0,pauses=0;
 for(let i=0;i<800;i++){
  const yaw=a.yaw;
  ctx.time+=.025;
  stepSketch(a,.025,ctx,false,consumePrey);
  if(a.speed===0){pauses++;assert.equal(a.yaw,yaw);}
  low=Math.min(low,a.shellRoll);high=Math.max(high,a.shellRoll);
  peak=Math.max(peak,a.y-a.bedY-a.height*.5);
 }
 assert.ok(low<-.15&&high>.15&&peak>.028&&pauses>640);
});

test('a pair moves existing beach pebbles into a crescent and relinquishes them on interruption',()=>{
 const {land,sim,animals}=beach();
 const sea={seaLevel:0,flow:()=>({x:0,z:0}),height:()=>0};
 const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
 const pair=animals().filter(a=>a.pebbleSite&&a.sectorIdx===0);
 assert.equal(pair.length,2);
 const site=pair[0].pebbleSite;
 const grainIds=new Set(site.finds.map(f=>f.stoneId));
 const ctx={land,seaLevel:0,time:0};
 let interrupted=false,handled=false,carried=false,bent=false,uncurled=false;
 for(let i=0;i<3400;i++){
  // Use new read-only snapshots, as the decision worker does.
  ctx.sea={stones:RollingStones.fromSnapshot(stones.snapshot())};
  ctx.time+=.05;
  for(const a of pair)stepSketch(a,.05,ctx,false,consumePrey);
  moveGatheredStones(sim,stones);
  stones.advance(.05,false);
  for(const a of pair){
   if(a.probe){
    assert.equal(a.speed,0);
    if(a.probe.bow>.99&&a.probe.curl<.5&&!a.haulId){
     if(a.probe.setting)uncurled=true;
     else bent=true;
    }
   }
   const body=stones.local.get(a.haulId);
   if(!body?.skipper)continue;
   assert.ok(grainIds.has(body.id));
   const [x,y,z]=noseGrip(a),L=a.len*a.sizeScale;
   assert.ok(Math.hypot(a.x-body.px,a.z-body.pz)<.65*L);
   assert.ok(Math.abs(body.px-a.x-L*(x*Math.cos(a.yaw)-z*Math.sin(a.yaw)))<1e-6);
   assert.ok(Math.abs(body.pz-a.z-L*(x*Math.sin(a.yaw)+z*Math.cos(a.yaw)))<1e-6);
   if(body.lift>.001)assert.ok(Math.abs(body.floor+body.lift+.5*body.thickness-a.y-y*L)<1e-6);
   if(!interrupted){
    a.carried=true;
    moveGatheredStones(sim,stones);
    assert.ok(!body.skipper&&body.dropped);
    a.carried=false;startEscape(a,0);a.releaseAlarm=null;
    interrupted=true;
   }else if(!handled){
    body.held=true;
    moveGatheredStones(sim,stones);
    assert.ok(!body.skipper&&body.held);
    stepSketch(a,.05,{...ctx,sea},false,consumePrey);
    assert.ok(!a.haulId);
    body.held=false;handled=true;
   }else if(body.lift>.027)carried=true;
  }
 }
 assert.ok(interrupted&&handled&&carried&&bent&&uncurled);
 assert.ok([...stones.local.keys()].every(id=>grainIds.has(id)));
 const built=[...stones.local.values()].filter(b=>!b.skipper&&Math.abs(Math.hypot(b.px-site.x,b.pz-site.z)-.103)<.005);
 assert.ok(built.length>=5);
 assert.ok(built.every(s=>s.lift<.001&&Math.hypot(s.birthX-s.px,s.birthZ-s.pz)>.09));
 assert.ok(built.every(s=>(s.px-site.x)*Math.cos(site.normal)+(s.pz-site.z)*Math.sin(site.normal)>0));
});

test('a driftwood worm shelters at sand level and stays behind when the log is lifted',()=>{
 const {land,animals}=beach();
 const a=animals().find(b=>b.speciesId==='pink-thread'&&b.underTimber);
 const p=a.perch.read();
 const floor=()=>land.height(a.x,a.z)+a.height*a.sizeScale*.5;
 assert.ok(!a.onPerch&&Math.abs(a.y-floor())<1e-6&&Number.isFinite(a.shelterYaw));
 a.perch.read=()=>({...p,y:p.y+.4,height:(...args)=>p.height(...args)+.4});
 stepSketch(a,.05,{land,seaLevel:0,time:.05},false,consumePrey);
 assert.ok(!a.onPerch&&!a.underTimber&&Math.abs(a.y-floor())<1e-6);
});

test('a swept skipper foot clears a branch and can walk beneath lifted timber',()=>{
 const part=[0,.048,0,.04,.0009,0,.04*.0009,0,0,.04];
 const a={x:0,z:-.085,y:.065,height:.13,len:.1,sizeScale:1,perch:{readWood:()=>[part]}};
 assert.ok(timberFloor(a,0,.085,0)>.09);
 part[1]=.31;
 assert.equal(timberFloor(a,0,.085,0),0);
});

test('shell sockets follow the lowest tube and soft joins leave eyes alone',()=>{
 for(let form=0;form<4;form++)for(let seed=0;seed<50;seed++){
  const {sole,pivot:[x,y,z,r],tubes}=shellFit(form,seed);
  assert.equal(y-r,sole);
  assert.ok(tubes.flat().some(([u,h,v,w])=>x===u&&y===h&&z===v&&r===w));
  for(const side of [-1,1])assert.ok(Math.hypot(.48*r,side*.42*r)<r);
 }
 assert.ok(blendDistance(0,0,.08)<0);
 assert.equal(blendDistance(.2,0,.08),0);
 const part={ax:.14,ay:0,az:0,sx:0,sy:0,sz:.08,thirdRatio:1,rough:.3,soft:.1,r:.22,g:.18,b:.13,cy:0,cz:0};
 const rows=[{...part,cx:0},{...part,cx:.25},{...part,cx:.26,r:0,g:0,b:0}];
 connectPose(rows,0,1);
 assert.equal(rows[0].mate,rows[1]);
 assert.equal(rows[2].mate,undefined);
});

test('established crescents use existing local stones and never reset a disturbed site',()=>{
 const {sim,land,animals}=beach();
 const stones=new RollingStones({seaLevel:0},(x,z)=>land.height(x,z),0,0);
 const [a,b]=animals().filter(a=>a.pebbleSite&&a.sectorIdx===0);
 const site=a.pebbleSite;
 assert.deepEqual(site,b.pebbleSite);
 establishCrescents(sim,stones);
 const placed=site.finds.map(f=>stones.body(f)).filter(Boolean);
 assert.equal(placed.length,8);
 for(const p of placed)assert.ok(Math.abs(Math.hypot(p.px-site.x,p.pz-site.z)-.103)<1e-6);
 placed[0].px+=.6;
 const moved=placed[0].px;
 sim._lastStreamKey='revisit';establishCrescents(sim,stones);
 assert.equal(placed[0].px,moved);
 assert.equal(site.finds.filter(f=>stones.body(f)).length,8);
});

test('distant Gulf and bay habitat loads locally and supports a paused survey',()=>{
 const {sim,land,animals}=beach();
 for(const [along,d] of [[2400,1],[-4800,1],[540,252],[-950,252],[0,1]]){
  const [x,z]=worldAtShore(land,d,along);
  sim.ensureSectorsAround(x,z,land);
  const local=animals().filter(a=>a.emerged&&a.visibility>.1&&Math.hypot(a.x-x,a.z-z)<160);
  assert.ok(new Set(local.map(a=>a.speciesId)).size>=(d===1?8:6));
  const vp=smallWildlifeView(sim,land,'hobbleshell',{x,z});
  assert.ok(vp&&Math.hypot(vp.target[0]-x,vp.target[2]-z)<170);
  assert.equal(sim.time,0);
 }
});

test('skipper eyes stay on their stalks when leaning and the nose hangs clear of the chest',()=>{
 for(const detail of [false,true]){
  const skin=skipperSkin(detail);
  assert.ok(skin.some(({p:[x,y]})=>x>.23&&y<.09));
  assert.ok(!skin.some(({p:[x,y]})=>x>.13&&x<.18&&y>.04&&y<.12));
  for(const jumping of [false,true]){
   const eyes=[],tips=[];
   const a={speciesId:'violet-lookout',x:0,y:0,z:0,yaw:.7,gait:.4,speed:.1,jumping};
   drawSketch(a,1,1,detail,true,[],(_,x,y,z,ax,ay,az,sx,sy,sz,ratio,r)=>{
    if(r<.02)eyes.push({x,y,z,radius:Math.hypot(ax,ay,az)});
   },(_,x0,y0,z0,x,y,z)=>tips.push([x,y,z]));
   assert.equal(eyes.length,2);
   for(const {x,y,z,radius} of eyes){
    assert.ok(radius>0&&radius<.02);
    assert.ok(tips.some(([u,v,w])=>Math.hypot(x-u,y-v,z-w)<1e-6));
   }
  }
 }
});

test('forkclaw arms keep their reach and pincer size throughout a wave',()=>{
 let reference;
 for(const state of ['foraging','scurrying away'])for(let gait=0;gait<12;gait++){
  const links=[];
  drawSketch({speciesId:'mudbean',x:0,y:0,z:0,yaw:0,gait,state},1,1,true,true,[],()=>{},
   (_,x,y,z,u,v,w,r)=>{if(r>.034)links.push(Math.hypot(x-u,y-v,z-w));});
  assert.equal(links.length,8);
  reference??=links;
  for(let i=0;i<links.length;i++)assert.ok(Math.abs(links[i]-reference[i])<1e-6);
  for(const i of [0,4])assert.ok(links[i]+links[i+1]>1.2);
 }
});

test('milk star mouths are open through each continuous ivory rim',()=>{
 const shell=starSkin(true);
 assert.ok(shell.length<4096);
 for(let i=0;i<3;i++){
  const x=.356*Math.cos(i*Math.PI*2/3),z=.356*Math.sin(i*Math.PI*2/3);
  const hole=shell.filter(({p})=>Math.hypot(p[0]-x,p[2]-z)<.038);
  assert.ok(hole.length&&hole.every(v=>v.p[1]<.15));
  const lip=shell.filter(({p})=>p[1]>.179&&Math.hypot(p[0]-x,p[2]-z)<.073);
  assert.ok(lip.length>=18&&lip.every(v=>v.normal[1]>.8));
 }
});

test('a bird turning on the spot shifts support, keeping one foot down',()=>{
 const bird={x:0,y:.092,z:0,width:.05,len:.16,height:.084,yaw:0,phase:0,speciesId:'sanderling'};
 const bed={height:()=>0};
 const rig=bird.bipedRig=stepBipedIK(bird,0,bed,0,0,0,false,false);
 rig.walkTurns=true;
 const feet=new Set();
 for(let j=0;j<48;j++){
  bird.yaw+=.043;
  stepBipedIK(bird,1/30,bed,0,0,0,false,false,j/30);
  assert.ok(rig.legs.filter(l=>l.inSwing).length<=1);
  for(const l of rig.legs)if(l.inSwing)feet.add(l);
 }
 assert.equal(feet.size,2);
});

test('new worker sectors publish visible residents and working perches far down the coast',()=>{
 const {sim,land,eco}=beach();
 const graph=new WildlifeState();
 const worker=new DecisionWorld({state:structuredClone(graph.encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,
  props:{assets:[],placed:[]},barrierRunup:land.barrierRunup});
 const [x,z]=worldAtShore(land,1,-960);
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x,z}}},{},{speed:2,x:1,z:1});
 worker.step({...input,liveShore:true,stream:{x,z},dt:1/15,tick:1});
 graph.apply(structuredClone(worker.graph.encode(worker.root)));
 const subjects=sim.agents.filter(a=>sketchById.has(a.speciesId)&&a.emerged&&a.visibility>.1);
 assert.equal(new Set(subjects.map(a=>a.speciesId)).size,8);
 assert.ok(subjects.some(a=>a.pebbleSite&&a.perch?.wood?.length));
 for(const id of sketchById.keys()){
  const shot=smallWildlifeView(sim,land,id,{x,z});
  const a=subjects.find(a=>a.speciesId===id&&a.x===shot.target[0]&&a.z===shot.target[2]);
  assert.ok(a&&Math.hypot(a.x-x,a.z-z)<180,id);
  const [ex,ey,ez]=shot.position;
  let count=0;
  collectFaunaEllipsoids(sim,{x:ex,y:ey,z:ez},68,[],null,(who,start,end)=>{
   if(who===a)count=end-start;
  },1,850);
  assert.ok(count>4,id);
 }
});
