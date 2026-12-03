import assert from 'node:assert/strict';
import test from 'node:test';
import {PerspectiveCamera,Vector3} from 'three';
import {activityExamples} from './studio-activity-fixture.js';
import {StudioActivity} from '../src/asset-studio/sound-activity.js';
import {reactionSounds,workSound} from '../src/asset-studio/sound-work.js';
import {StudioWalk} from '../src/asset-studio/walk.js';
import {material} from '../src/asset-studio/model.js';
import {MaterialBed} from '../src/asset-studio/material-bed.js';
import {fillRain,activityKinds,synthesize} from '../src/asset-studio/sound-synthesis.js';

test('animated joints, chemical reactions, circuit transients and flowing deposits excite the mixer from real physics',async()=>{
 const events=await activityExamples();
 assert.deepEqual(events.map(e=>e.kind),['creak','crackle','hiss','electric','flow','scrape']);
 for(const e of events)assert.ok(e.energy>0&&e.level>.008&&e.material&&Number.isFinite(e.point.y),e.kind);
});
test('steady current and quiet material states stop emitting, and combustion follows fuel rate',()=>{
 const s={material:{fuelEnergy:12e6},area:.25,burning:0,watts:0,position:new Vector3()},events=[];
 const sample=(v=0)=>reactionSounds(s,v,.125,e=>events.push(e));
 sample();assert.equal(events.length,0);
 s.watts=5;sample();sample();assert.deepEqual(events.map(e=>e.kind),['electric']);
 s.burning=.02;sample();s.burning=.1;sample(.02);
 assert.ok(events[2].level>events[1].level);assert.equal(events.at(-1).kind,'hiss');
 assert.equal(workSound('flow',{x:0,y:NaN,z:0},{},{},1,8,2),null);
});
test('moving native and placed wildlife couple to air, water and ground and stay quiet when still',()=>{
 const activity=new StudioActivity(),ground={id:'sand'},water={id:'water'},ear=new Vector3(),sea={height:()=>0};
 const shapes=[{y:-.2,bedY:-1},{y:0,bedY:.1},{y:2,bedY:0,wingSpan:.7}];
 const agents=shapes.map(a=>({...a,x:0,z:0,len:.36})),placedLinks=agents.map(a=>({...a,z:.6}));
 const sim={agents,placedLinks,time:0},events=[];
 const sample=()=>{activity.animals(sim,ear,sea,ground,water,e=>events.push(e));sim.time+=.25;};
 sample();ear.z+=.1;sample();assert.equal(events.length,0);
 for(const a of [...agents,...placedLinks])a.x+=.2;
 sample();assert.deepEqual(events.map(e=>e.kind),['swim-wake','scrape','flutter','swim-wake','scrape','flutter']);
 sample();agents[0].x+=6;sample();assert.equal(events.length,6);
});
test('a stable granular deposit and a frozen film are quiet',()=>{
 const sand=material('granular','Grains','#888888'),ice=material('ice','Ice','#cccccc');
 for(const [m,liquid,depth] of [[sand,false,.001],[ice,true,.3]]){
  const bed=new MaterialBed(m,liquid);const c=bed.node(0,0);c.h=depth;if(liquid)c.thermal={melt:0};
  const events=[];for(let t=0;t<12;t++)bed.advance(.04,{speed:0,heading:0},()=>0,undefined,e=>events.push(e),m);
  assert.equal(events.length,0);assert.equal(c.h,depth);
 }
});
test('landing after a jump emits once from the ground with the measured downward speed',()=>{
 const view={camera:new PerspectiveCamera(),controls:{target:new Vector3()}};
 const contacts=[],walk=new StudioWalk(view,(p,v,wet)=>contacts.push({p,v,wet}));
 walk.enter();const idle=new Set();
 walk.step(1/120,new Set(['Space']));for(let i=0;i<200;i++)walk.step(1/120,idle);
 assert.equal(contacts.length,1);assert.ok(contacts[0].v>4);assert.equal(contacts[0].wet,false);
});
test('procedural activity signals have finite samples, quiet boundaries and depend on the driving speed',()=>{
 for(const kind of activityKinds){
  const render=speed=>synthesize(kind,{density:700,youngModulus:8e9},.45,543,16000,undefined,0,speed);
  const a=render(.45),b=render(3);
  assert.ok(a.some(v=>Math.abs(v)>.01)&&a.every(Number.isFinite),kind);
  assert.ok(Math.abs(a[0])===0&&Math.abs(a.at(-1))===0,kind);
  assert.notDeepEqual(a,b,kind);
 }
});

test('bird flight only excites a loaded downstroke; translation, folded dives and missing wing poses stay quiet',()=>{
 const activity=new StudioActivity(),ear=new Vector3(),bird={x:0,y:.8,z:0,len:.36,wingSpan:.9,airborne:true,bipedRig:{wingFlap:0}};
 const unrigged={...bird,bipedRig:undefined,speciesId:'royal-tern'};
 const fauna={agents:[bird],placedLinks:[unrigged],time:0},events=[];
 const sample=()=>{activity.animals(fauna,ear,null,{},null,e=>events.push(e));fauna.time+=.05;};
 sample();bird.x+=.4;sample();assert.equal(events.length,0);
 const pose=angle=>{bird.bipedRig.wingFlap=angle;unrigged.x+=.2;sample();};
 pose(.55);pose(.15);assert.equal(events.length,0);
 pose(-.18);pose(-.48);assert.deepEqual(events.map(e=>e.kind),['wingbeat']);
 pose(.15);bird.y+=.10;pose(-.18);assert.ok(events[1].level>2*events[0].level);
 bird.divePhase='diving';pose(.2);pose(-.2);assert.equal(events.length,2);
 bird.divePhase=null;bird.state='soaring';pose(.1);pose(-.1);assert.equal(events.length,2);
});

test('wind in real crowns, windborne grains and rain on the exposed surface have independent sources',()=>{
 const activity=new StudioActivity(),ear=new Vector3(),events=[];
 const sand={id:'sand',density:1600},water={id:'water',phase:'liquid',density:1000},leaf={id:'leaf'};
 const crown={variant:0,x:1,y:2,z:0,size:1.5},garden={
  land:{crowns:()=>[],height:()=>2},reeds:{assets:[{parts:[{marks:[{materialId:'leaf'},{materialId:'leaf'}]}]}],placed:[crown]},
  weather:{rainRateMmHr:20}
 };
 const view={garden,library:{materials:[leaf]},groundSurface:sand,waterMaterial:water,sea:{height:x=>x<.5?3:-1},
  sand:{height:()=>2,grains:[{x:1,y:.4,z:1,load:.001,vx:2,vy:.5,vz:1}]}};
 activity.sample(view,null,ear,8,e=>events.push(e));
 assert.deepEqual(events.map(e=>[e.kind,e.material.id]),[['foliage','leaf'],['saltation','sand'],['patter','water']]);
 assert.ok(events[2].point.y>3&&events[2].other===water);
 view.sea=null;activity.sample(view,null,ear,0,e=>events.push(e));
 assert.equal(events.at(-1).other,sand);
 garden.weather.rainRateMmHr=0;view.sand.grains=[];events.length=0;
 activity.sample(view,null,ear,0,e=>events.push(e));assert.equal(events.length,0);
});

test('loose material directly grabbed or pushed has a mass-dependent response before it lands',async()=>{
 const {studioTests}=await import('../src/asset-studio/workbenches.js');
 const {StudioPhysics}=await import('../src/asset-studio/physics.js');
 const {heldMass}=await import('../src/asset-studio/sound-work.js');
 const sim=await StudioPhysics.create(studioTests.find(t=>t.id==='runoff').create(),'world',null),events=[];
 try{
  sim.setImpactListener(e=>events.push(e));
  const group=[...sim.matter.parts.values()].find(g=>g.material.id==='brine');
  const point=group.packets[0].position.clone();
  sim.setDrag(group.key,point,new Vector3(140,0,0),true);sim.step();
  assert.ok(events.some(e=>e.kind==='flow'&&e.material===group.material));
  sim.clearDrag();sim.sphereGrip={items:group.packets.map(p=>({body:p.body})),packets:[]};
  const mass=heldMass(sim,null,null,1000);
  assert.ok(Math.abs(mass-group.packets.reduce((a,p)=>a+p.volume*group.material.density,0))<.001);
 }finally{sim.dispose();}
});

test('walking feet have different contact spectra, envelopes and energies on the same sand',async()=>{
 const {walkingExamples}=await import('./studio-footstep-fixture.js');
 const metrics=walkingExamples().map(({steps})=>{
  assert.ok(steps.length>=3&&steps.every(e=>e.kind==='footfall'));
  const e=steps[0],samples=synthesize(e.kind,e.material,e.size,287,24000,undefined,0,e.speed,e.foot);
  let energy=0,change=0;
  for(let i=1;i<samples.length;i++){
   energy+=samples[i]**2;change+=(samples[i]-samples[i-1])**2;
  }
  assert.ok(samples[0]===0&&samples.at(-1)===0);
  const steel=synthesize(e.kind,{density:7800,metallic:1,youngModulus:2e11},e.size,287,24000,undefined,0,e.speed,e.foot);
  assert.notDeepEqual(samples,steel);
  return {energy:energy*e.level**2,bright:change/energy,duration:samples.length};
 });
 const [gull,crab,player]=metrics;
 assert.ok(player.energy>gull.energy*4&&gull.energy>crab.energy*4);
 assert.ok(player.duration>gull.duration&&gull.duration>crab.duration);
 assert.ok(crab.bright>gull.bright&&gull.bright>player.bright);
});

test('sea oats respond to exposure, touching neighbours and blade moisture; submerged and still plants are silent',async()=>{
 const {growCoastalSpecies,installCoastalMaterials}=await import('../src/asset-studio/coastal-flora.js');
 const lib={materials:[]};installCoastalMaterials(lib);
 const activity=new StudioActivity(),oats=growCoastalSpecies('sea-oats',2187);
 const crown={variant:0,x:0,y:0,z:0,size:1};
 const garden={land:{crowns:()=>[],windExposure:()=>1},reeds:{assets:[oats],placed:[crown]}};
 const sample=(wind,sea=null)=>{
  const records=[];activity.foliage(garden,new Vector3(0,1,0),wind,lib.materials,sea,e=>records.push(e));
  return records[0];
 };
 const lone=sample(8);
 assert.ok(lone.level>0&&lone.level<.065);
 garden.reeds.placed.push({...crown,x:.26});const stand=sample(8);
 assert.ok(stand.level>lone.level&&stand.level>sample(2).level);
 for(const mat of lib.materials)mat.moisture=.99;
 const wet=sample(8);assert.ok(wet.level<stand.level&&wet.frequency<stand.frequency);
 assert.equal(sample(0),undefined);assert.equal(sample(8,{height:()=>10}),undefined);
 garden.land.windExposure=()=>0;
 assert.equal(sample(8),undefined);
});

test('turning, jumping and spawning cannot generate a walking stride',()=>{
 const view={camera:new PerspectiveCamera(),controls:{target:new Vector3()}};
 const contacts=[],walk=new StudioWalk(view,(point,speed,wet)=>contacts.push({point,speed,wet}));
 walk.enter();const idle=new Set();
 for(let i=0;i<120;i++){walk.look(5,0);walk.step(1/120,idle);}
 assert.equal(contacts.length,0);
 walk.step(1/120,new Set(['Space','KeyW']));
 for(let i=0;i<30;i++)walk.step(1/120,new Set(['KeyW']));
 assert.equal(contacts.length,0);
});

test('rigged feet produce no spurious attacks from a translating body or old touchdowns',()=>{
 const activity=new StudioActivity(),ear=new Vector3(),leg={footX:0,footY:.02,footZ:0,swingLift:.03,swingDur:.1,touchdownTime:0};
 const bird={x:0,y:.12,z:0,len:.4,width:.13,height:.13,bipedRig:{legs:[leg],wingFlap:0}};
 const sim={agents:[bird],placedLinks:[],time:0},events=[];
 const take=time=>{sim.time=time;activity.animals(sim,ear,null,{id:'sand'},null,e=>events.push(e));};
 take(0);bird.x=.2;take(.1);assert.equal(events.length,0);
 leg.touchdownTime=.13;take(.16);take(.22);assert.equal(events.length,1);
 leg.touchdownTime=.29;take(2);assert.equal(events.length,1);
});

test('a swimming turn excites a low wake, while a wave washing across a resident does not sound like a plunge',()=>{
 const sample=(len,turn)=>{
  const a={id:'swimmer',len,x:0,y:-.1,z:0,bedY:-2},sim={agents:[a],placedLinks:[],time:0};
  const events=[],activity=new StudioActivity(),sea={height:()=>0};
  for(let i=0;i<25;i++){
   sim.time=.05*i;
   if(turn&&i>12)a.z+=.05;else a.x+=.05;
   activity.animals(sim,new Vector3(),sea,{}, {phase:'liquid'},e=>events.push(e));
  }
  sea.height=()=>-.2;sim.time+=.1;a.x+=.15;
  activity.animals(sim,new Vector3(),sea,{}, {phase:'liquid'},e=>events.push(e));
  assert.ok(events.length>0&&!events.some(e=>e.kind==='splash'));
  return events.filter(e=>e.kind==='swim-wake');
 };
 const cruise=sample(.6,false),turn=sample(.6,true),small=sample(.12,false);
 const peak=events=>Math.max(...events.map(e=>e.level));
 assert.ok(peak(turn)>peak(cruise)*4&&peak(small)<peak(cruise)/20);
 const power=data=>data.reduce((p,x)=>p+x*x,0);
 const highFraction=data=>{
  let previous=0;
  const high=data.map(x=>{previous+=.07*(x-previous);return x-previous;}); // ~275 Hz at 24 kHz
  return power(high)/power(data);
 };
 const render=(kind,drive)=>synthesize(kind,{phase:'liquid'},.6,334,24000,undefined,0,drive);
 assert.ok(highFraction(render('swim-wake',.2))<.002);
 assert.ok(highFraction(render('swim-wake',5))<highFraction(render('surface-stroke',2))/2);
});

test('small footfalls couple more weakly to loose sand than to a supporting rock',()=>{
 const a={id:'test',x:0,y:.03,z:0,len:.05,width:.05,height:.02},leg={footX:0,footY:0,footZ:0,swingLift:.023,swingDur:.08};
 a.crabRig={legs:[leg]};const rock={id:'coquina-rock',phase:'solid'},sand={id:'sand',phase:'granular'};
 const activity=new StudioActivity(),events=[],sim={agents:[a],placedLinks:[],time:0};
 const sample=t=>{sim.time=t;leg.touchdownTime=t;activity.animals(sim,new Vector3(),null,sand,null,e=>events.push(e),[rock,sand]);};
 sample(0);sample(.1);
 a.perch={material:rock.id,radius:.3,read:()=>({x:0,y:0,z:0})};
 sample(.2);
 assert.equal(events.length,2);assert.equal(events[0].material,sand);assert.equal(events[1].material,rock);
 assert.ok(events[0].level<events[1].level*.6);
});

test('rain drives one continuous layer instead of replaying attacks at the acoustic tick',()=>{
 const activity=new StudioActivity(),ear=new Vector3(0,1,0),events=[],layers=[];
 const weather={rainRateMmHr:5};
 const view={garden:{land:{height:()=>0},weather},groundSurface:{porosity:.4},waterMaterial:{phase:'liquid'}};
 const tick=()=>activity.sample(view,null,ear,0,e=>events.push(e),e=>layers.push(e));
 for(let i=0;i<25;i++)tick();
 weather.rainRateMmHr=60;tick();
 weather.rainRateMmHr=0;tick();
 assert.equal(events.length,0);
 assert.equal(layers.length,26);
 assert.ok(layers.every(e=>e.kind==='patter'&&e.frequency>0));
 assert.ok(layers.at(-1).level>layers[0].level&&layers.at(-1).rate>layers[0].rate);
});

test('storm noise stays continuous and uncorrelated at the recorded rain cadence',()=>{
 const rate=24000,data=new Float32Array(rate*7);
 fillRain(data,rate);
 const levels=[];
 for(let i=0;i<data.length;i+=480){
  let energy=0;
  for(let j=i;j<i+480;j++)energy+=data[j]**2;
  levels.push(Math.sqrt(energy/480));
 }
 const mean=levels.reduce((a,b)=>a+b)/levels.length;
 assert.ok(mean>.1&&Math.min(...levels)>mean*.5);
 // The old three alternating attacks repeated every ~0.84 s at 7 FPS.
 for(const lag of [14,42]){
  let corr=0,power=0;
  for(let i=0;i<levels.length;i++){
   corr+=(levels[i]-mean)*(levels[(i+lag)%levels.length]-mean);
   power+=(levels[i]-mean)**2;
  }
  assert.ok(Math.abs(corr/power)<.2);
 }
});
