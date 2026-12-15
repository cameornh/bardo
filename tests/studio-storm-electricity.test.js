import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {acousticArrival,channelTransmission,exposure,returnTrain,soundSpeed} from '../src/asset-studio/lightning-discharge.js';
import {visibleChannels,writeChannelSegments} from '../src/asset-studio/lightning-view.js';
import {strikeCircuit,dissipateSurge,waterCircuit} from '../src/asset-studio/lightning-circuit.js';
import {surfaceState,conductance} from '../src/asset-studio/material-reactions.js';
import {StimulusField} from '../src/asset-studio/coastal-ai.js';
import {material,asset,part,stamp,transform} from '../src/asset-studio/model.js';

const storm=(seed=2187)=>new CoastalWeatherSim(seed,{electricity:true,evolvingClouds:true});
const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`);

test('seeded negative CG ensemble matches Florida multiplicity and intervals and engineering current medians',()=>{
 const rng=storm(8191).storm.rng;
 let single=0,total=0,logInterval=0,interval=0,first=0,later=0;
 const n=20000;
 for(let i=0;i<n;i++){
  const s=returnTrain(rng,.05);
  total+=s.length;single+=Number(s.length===1);first+=Math.log(s[0].peak);
  for(let j=1;j<s.length;j++){
   const dt=s[j].time-s[j-1].time;
   logInterval+=Math.log(dt);interval+=dt;later+=Math.log(s[j].peak);
  }
 }
 close(single/n,.12,.012);close(total/n,4.6,.10);
 close(Math.exp(logInterval/(total-n)),.052,.002);close(interval/(total-n),.080,.004);
 close(Math.exp(first/n),30000,750);close(Math.exp(later/(total-n)),12000,300);
});

test('one connected path, dim incomplete leaders, upward attachment, forks fade before restrikes',()=>{
 const w=storm(),b=w.triggerLightning(90,-80,11),a=b.attachment;
 assert.ok(b.cloudY>3000&&b.trunk>50);
 for(let i=1;i<b.trunk;i++)assert.equal(b.segments[i-1].b,b.segments[i].a);
 assert.deepEqual(b.segments[b.trunk-1].b,{x:90,y:11,z:-80});
 const tip=b.segments[b.trunk-1],start=b.segments[0],fork=b.segments.find(s=>s.kind==='fork');
 assert.equal(tip.kind,'streamer');assert.ok(fork);
 assert.equal(exposure(b,0,a*.6,tip),0);assert.ok(exposure(b,0,a*.6,start)>0);
 assert.ok(exposure(b,a,a+.00001,tip)>exposure(b,a,a+.00001,start));
 const second=b.strokes[1].time;
 assert.ok(exposure(b,second,second+.005,tip)>100*exposure(b,second,second+.005,fork));
 assert.ok(b.segments.every(s=>Math.min(s.a.y,s.b.y)>=11));
});

test('integrated visible exposure, continuing charge, energy and acoustic taps survive 10–120 Hz',()=>{
 const samples=[];
 for(const rate of [10,15,20,30,60,120]){
  const w=storm(58),b=w.triggerLightning(20,-40);
  let joules=0,integral=0,action=0;
  const peaks=[];
  assert.ok(b.continuing.duration>.04);
  w.depositLightning=(_,energy,i2,peak)=>{joules+=energy;action+=i2;peaks.push(peak);};
  w.step(.003);assert.equal(joules,0);assert.equal(w.pendingThunder.length,0);
  while(w.bolts.length){
   w.step(1/rate);
   if(w.bolts.length)integral+=b.currentEnvelope/rate;
  }
  close(joules,b.budget);close(action,b.action);close(b.transferredC,b.charge);
  assert.deepEqual(peaks.slice(0,b.strokes.length),b.strokes.map(s=>s.peak));
  assert.equal(peaks.at(-1),b.continuing.amps);
  assert.equal(b.arrivals,b.strokes.length);assert.equal(w.pendingThunder.length,4);
  assert.equal(w.drainThunderEvents().length,1);
  samples.push(integral);
 }
 for(const s of samples)close(s,samples[0],.00003);
});

test('storm generation is seeded, depends on convection and ice and does not fire just because the sky is overcast',()=>{
 const run=mode=>{
  const w=storm(941);w.setMode(mode);
  for(let i=0;i<1800;i++)w.step(.1,{cloudCover:1});
  return w.storm.snapshot();
 };
 for(const mode of ['steady','fog','fair'])assert.equal(run(mode).flashes,0);
 const weather=run('thunderstorm');
 assert.ok(weather.flashes>=10&&weather.groundFlashes>0&&weather.groundFlashes<weather.flashes/2);
 assert.deepEqual(run('thunderstorm'),weather);
});

test('cloud discharge has no ground effects. Arrival follows individual channel ranges, temperature and moving ears',()=>{
 const w=storm();
 w.attachmentHeight=w.depositLightning=()=>assert.fail('ground path');
 const b=w._spawnSheetFlash(4300,0);
 w.step(.1);assert.equal(w.drainThunderEvents().length,0);
 assert.equal(b.budget,0);assert.equal(b.transferredC,0);
 assert.equal(w.pendingThunder.length,3);
 const a=w.pendingThunder[0],p={x:a.x,y:a.y,z:a.z+1000};
 close(acousticArrival(a,p),1000/a.speed);
 assert.ok(soundSpeed(0)<soundSpeed(30));assert.ok(acousticArrival(a,p)>2.8);
 assert.equal(acousticArrival(a,a),0);
 w.cloudCover=1;w.visibilityM=1000;
 assert.ok(channelTransmission(b,b.start,new Vector3(),w)<.00001);
});

test('flash inspection is read-only, independent of other flashes, and visibility falls with range and obscuration',()=>{
 const w=storm(),b=w.triggerLightning(0,-900,1);
 w.step(.1);
 const state=JSON.stringify(w.snapshot());
 const eye=new Vector3(0,1,0);
 const record=ms=>{
  w.storm.preview=ms;
  const frame={bolts:visibleChannels(w)},styles=new Float32Array(2048);
  const count=writeChannelSegments(frame,w,eye,new Float32Array(3072),new Float32Array(3072),styles);
  return {count,brightness:styles.filter((_,i)=>i%2).reduce((a,v)=>a+v,0)};
 };
 const first=record(b.attachment+.002);
 assert.ok(first.brightness>0);
 const early=record(.012);assert.ok(early.count<first.count);
 assert.equal(record(b.duration+.2).brightness,0);
 assert.deepEqual(record(b.attachment+.002),first);
 assert.equal(JSON.stringify(w.snapshot()),state);
 eye.z=3000;assert.ok(record(b.attachment+.002).brightness<first.brightness);
 w.visibilityM=250;w.cloudCover=1;
 assert.equal(record(b.attachment+.002).brightness,0);
});

test('surge divides through real series and parallel contacts, heats resistors and leaves DC settings untouched',()=>{
 const metal=material('c','Conductor','#aaaaaa',{electricalConductivity:1e5,waterAffinity:0});
 const make=key=>surfaceState(metal,key,new Vector3(),.5);
 const a=make('a'),b=make('b'),c=make('c'),d=make('d');
 b.electrode=0;c.electrode=48;a.volts=2;
 const edges=[{a,b,area:.02},{a,b:c,area:.001}];
 const circuit=strikeCircuit(a,edges,0);
 const g1=1/(1/conductance(a,b,.02)+1/8),g2=1/(1/conductance(a,c,.001)+1/8);
 close(circuit.v[0],1/(g1+g2+1/32));
 close(circuit.current[1]/circuit.current[2],g1/g2);
 close(circuit.returnFraction,circuit.current[1]+circuit.current[2]);
 const h=d.h,before=[a,b,c].map(s=>s.h);
 const used=dissipateSurge(circuit,15000,25000,9000,1);
 close([a,b,c].reduce((sum,s,i)=>sum+(s.h-before[i])*s.mass,0),used);
 assert.ok(used>0&&used<9000.001&&b.surge.amps>c.surge.amps);
 assert.equal(d.h,h);assert.equal(a.volts,2);assert.equal(c.electrode,48);
 const floating=strikeCircuit(a,[{a,b:d,area:.05}]);close(floating.returnFraction,0);
 d.i=0;assert.ok(strikeCircuit(a,[{a,b:d,area:.05}],1).returnFraction>strikeCircuit(a,[{a,b:d,area:.05}],0).returnFraction);
});

async function island(t,wet,rate,seed=2187){
 const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 const sim=await StudioPhysics.create(lib,'world',null);
 t.after(()=>sim.dispose());
 const world=sim.materialWorld,w=storm(seed),heat=world.lightning=new LightningHeat(w),land=sim.sand.landscape;
 w.attachmentHeight=(x,z)=>heat.survey(sim,x,z).y;
 w.depositLightning=(...args)=>heat.deposit(sim,...args);
 const p=land.crowns(-5,1,sim.stand.assets).find(p=>p.speciesId==='sea-oats'&&land.environment(p.x,p.z).moisture<.08);
 w.surfaceWetness=w.fuelWetness=wet;
 const b=w.triggerLightning(p.x,p.z);
 assert.equal(heat.sites.size,0);
 let burned=false,evaporated=false;
 for(let i=0;i<rate*2;i++){
  w.step(1/rate,land.climate,sim.wind);
  const s=heat.sites.get('crown/'+p.id),water=s?.water;
  world.step(sim,1/rate);
  burned||=!!s?.burning;evaporated||=s?.water<water;
 }
 const s=heat.sites.get('crown/'+p.id);
 assert.ok(b.airJ>0&&b.heatJ>0&&b.electricalJ>0);
 assert.ok(b.heatJ+b.electricalJ+b.airJ<=b.budget+.001);
 assert.equal(burned,!wet,`wet ${wet} @ ${rate} Hz · ${s.t} K, ${s.water} kg water, fuel ${s.fuel}`);
 if(wet)assert.ok(evaporated&&s.t<400);
 return b;
}
for(const wet of [0,1])test((wet?'soaked':'dry')+' sea oats respond consistently at 10, 20 and 60 Hz',async t=>{
 for(const rate of [10,20,60])await island(t,wet,rate);
});

test('thunder reaches animals on the expanding wavefront, including when a slot is reused',()=>{
 const field=new StimulusField();
 const gull={x:100,y:0,z:0,speciesId:'laughing-gull'};
 const s=field.emit(0,0,0,'thunder',1.55,240,0,0,0,1.35);
 s.waveSpeed=340;
 field.step(.25);assert.equal(field.senseThreat(gull,null,0).threat,0);
 field.step(.05);assert.ok(field.senseThreat(gull,null,0).threat>.1);
 field.step(2);
 assert.equal(field.emit(0,0,0,'thunder',1.55,240).waveSpeed,0);
 assert.ok(field.senseThreat(gull,null,0).threat>.1);
});

test('water strike couples through a voltage gradient across immersed material and skips dry samples',()=>{
 const m=material('trace','Trace','#806644',{electricalConductivity:20});
 const sample=(x,y)=>({...surfaceState(m,'trace',new Vector3(x,y,0),.04),record:{}});
 const sea={height:()=>0},point=new Vector3();
 const circuit=(x1,x2,y=-.1,area=.01)=>waterCircuit([{a:sample(x1,y),b:sample(x2,y),area}],point,sea);
 const near=circuit(.35,.75),far=circuit(6,6.4);
 // Same electrode geometry, so the ratio follows the difference of
 // inverse distances with 10 cm immersion and a 25 cm source radius.
 const invR=x=>1/Math.sqrt(x*x+.1**2+.25**2);
 close(near.current[0]/far.current[0],(invR(.35)-invR(.75))/(invR(6)-invR(6.4)));
 assert.deepEqual(circuit(.35,.75,-.1,0).loss,[0,0]);
 assert.equal(circuit(-.4,.4).current[0],0);
 assert.equal(circuit(.35,.75,.1).sites.length,0);
 assert.ok(dissipateSurge(near,7e4,30000,5e4,1)>0);
 assert.ok(near.sites.every(s=>s.surge.amps>0&&s.surge.joules>0));
});

test('natural attachment competes for an elevated collider and a real grounded conductor carries the pulse',async t=>{
 const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 const a=asset('Elevated target');
 a.parts=[part('Mast',[stamp('box','add',[0,0,0],[.12,1.2,.12],'bronze')])];
 a.parts[0].physics={fixed:true};
 lib.assets.push(a);
 lib.world.instances.push({id:'mast',assetId:a.id,transform:{...transform(),position:[3,12,0]}});
 const sim=await StudioPhysics.create(lib,'world',null);
 t.after(()=>sim.dispose());
 const w=storm(),world=sim.materialWorld,heat=world.lightning=new LightningHeat(w);
 const p=heat.seekAttachment(sim,0,0);
 close(p.x,3,.15);close(p.z,0,.15);
 const sites=[...sim.bodies.values()].find(r=>r.instance.id==='mast').field.sites;
 const base=sites.reduce((a,b)=>a.local.y<b.local.y?a:b);
 base.electrode=0;
 w.attachmentHeight=(x,z)=>heat.survey(sim,x,z).y;
 w.depositLightning=(...args)=>heat.deposit(sim,...args);
 const b=w.triggerLightning(p.x,p.z);
 close(b.end.y,13.2,.06);
 w.step(.1);
 assert.ok(base.surge.amps>0&&base.surge.joules>0);
 assert.ok(b.electricalJ>0&&b.electricalJ<=b.delivered*.22+.001);
 assert.equal(base.electrode,0);assert.equal(base.volts,0);
});

test('an offshore flash stirs the surface once, keeps the bed cool and does not wake again on inspection',async t=>{
 const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 const sim=await StudioPhysics.create(lib,'world',null);
 t.after(()=>sim.dispose());
 const w=storm(),world=sim.materialWorld,heat=world.lightning=new LightningHeat(w);
 let splashes=0;
 sim.pondSea.height=()=>3;
 sim.pondSea.splash=()=>splashes++;
 w.attachmentHeight=(x,z)=>heat.survey(sim,x,z).y;
 w.depositLightning=(...args)=>heat.deposit(sim,...args);
 const b=w.triggerLightning(-700,-1400);
 for(let i=0;i<16;i++)w.step(.1);
 w.storm.preview=b.attachment;visibleChannels(w);visibleChannels(w);
 assert.equal(splashes,1);assert.equal(world.tiles.size,0);assert.equal(b.heatJ,0);assert.equal(b.electricalJ,0);
 assert.ok(b.airJ>0);close(b.delivered,b.budget);
});
