import test from 'node:test';
import assert from 'node:assert/strict';
import {randomSequence} from '../src/asset-studio/family.js';
import {sparkleberry,redBay,sparkleberryRates,recruitWoodland,windfallSource,exposeFruit} from '../src/asset-studio/woodland-edge.js';
import {plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {stepSongbirds,standSongbird} from '../src/asset-studio/mockingbird.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {localStock} from '../src/asset-studio/coastal-food.js';
import {insectTransferError} from '../src/asset-studio/coastal-insect-audit.js';
import {smallPrey,searchScrub,warblerPassage} from '../src/asset-studio/scrub-foraging.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {Wetland,plantedCrowns} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {Vector3} from 'three';

const seed=2187,kind='yellow-rumped-warbler',key='gulf:0';
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:320,solarHour:12};
const land=new Wetland(seed,climate,null,1,initialRunup);
const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
ecology.reset(seed,land.climate);
const library=exampleWorlds.find(w=>w.id==='wetland').create(null,seed,{live:true});
const assets=reedFamily(validateLibrary(library),true);
const plots=new Map();
function crowns(x,z){
 const tile=x+'/'+z;
 if(!plots.has(tile))plots.set(tile,plantedCrowns(land,x,z,assets,[]));
 return plots.get(tile);
}
const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,articulatedBirds:true,
 smallBedWildlife:true,marshAssets:assets,marshCrowns:crowns});
sim.spawnSector(0,land,'gulf');
const rec=sim.sectorRecords.get(key);
const near=(a,b=0,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const mean=a=>a.reduce((n,x)=>n+x,0)/a.length;
const sd=a=>Math.sqrt(mean(a.map(x=>x*x))-mean(a)**2);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

const soil={depthToWater:1,elevation:1.4,salinity:.07,saltSpray:.07,moisture:.24,slope:.04,
 organicMatter:.60,shoreDistance:106,duneCover:1,sandMobility:.03,rosemaryInhibition:0,
 slopeX:0,slopeZ:0,windDirX:1,windDirZ:0,windExposure:.3};
function grove(e,edge,tiles=1,shade=false){
 const patch={seed,shoreDistance:()=>106,environment:()=>e},out=[];
 for(let i=0;i<tiles;i++)for(let j=0;j<tiles;j++){
  const local=[];
  recruitWoodland(patch,i,j,edge,local,[0,1,2],sparkleberry);
  if(shade)recruitWoodland(patch,i,j,edge,local,[],redBay);
  out.push(...local);
 }
 return out;
}

test('seeded sparkleberry matches turnover, age spread and maturity under two spray regimes',t=>{
 const rng=randomSequence(485);
 for(const saltSpray of [.07,.32]){
  const e={...soil,saltSpray},trees=grove(e,640),ages=trees.map(p=>p.age);
  const {arrival,loss}=sparkleberryRates(e),reference=[];
  // Independent exponential waiting times starting from empty cells.
  for(let i=0;i<10000;i++){
   let year=0;
   while((year-=Math.log1p(-rng())/arrival)<400){
    const born=year;
    year-=Math.log1p(-rng())/loss;
    if(year>=400)reference.push(400-born);
   }
  }
  const stats=a=>[a.length,mean(a),sd(a),a.filter(x=>x>=5).length/a.length];
  t.diagnostic(JSON.stringify({saltSpray,seeded:stats(ages),reference:stats(reference)}));
  const expected=stats(reference);
  stats(ages).forEach((x,i)=>near(x,expected[i],[200,.09/loss,.11/loss,.03][i]));
  assert.ok(mean(trees.filter(p=>p.age>16).map(p=>p.size))>mean(trees.filter(p=>!p.adult).map(p=>p.size)));
 }
 for(const change of [{moisture:.73},{salinity:.65},{sandMobility:.51},{depthToWater:.01},{duneCover:0}])
  assert.equal(grove({...soil,...change},64).length,0);
});


test('flowering neighbours cross tile boundaries and canopy shade limits fall fruit',()=>{
 const order=(a,b)=>a.id.localeCompare(b.id);
 const full=grove(soil,144,1,true).sort(order);
 assert.deepEqual(full,grove(soil,18,8,true).sort(order));
 const tree=full.find(p=>p.adult&&p.size>.7&&p.light<.85&&p.pollen>.16);
 const source=windfallSource(tree,33);
 assert.ok(source.interval>windfallSource({...tree,light:1},33).interval);
 // A solitary mature plant has flowers but no pollen from another root.
 const solo=[];
 recruitWoodland({seed,shoreDistance:()=>106,environment:(x,z)=>
  x===tree.x&&z===tree.z?soil:{...soil,duneCover:0}},0,0,144,solo,[0,1,2],sparkleberry);
 assert.ok(solo.length===1&&solo[0].adult&&solo[0].variant===1&&!windfallSource(solo[0],33));
 const field={land:{height:()=>1,climate},bioHours:0,seaLevel:0};
 const drop=()=>({...source,offset:.001});
 const candidate=drop(),berry=exposeFruit(candidate,field);
 assert.ok(berry&&berry.radius>=.003&&berry.radius<.004);
 assert.deepEqual(exposeFruit(structuredClone(candidate),field),berry);
 assert.equal(exposeFruit(drop(),{...field,seaLevel:1.3}),undefined);
 const parts=new Map([0,1,2].map(i=>['stem-'+i,{sawn:true}]));
 const parked=new Map([[tree.id,{saved:parts}]]);
 assert.equal(exposeFruit(drop(),{...field,marshStand:{parked}}),undefined);
 const spring=92;
 const growth=part=>growthOnDay(plantWindow(sparkleberry.id,part),spring,tree.x,tree.z);
 assert.ok(growth('bloom-2-1')>.9&&!growth('fruit-ripe-2-1'));
 assert.equal(exposeFruit(drop(),{...field,land:{height:()=>1,climate:{dayOfYear:spring}}}),undefined);
});

test('the live woodland survey carries pollen, maturity and fruit into the right plant variants',()=>{
 const forms=assets.filter(p=>p.speciesId===sparkleberry.id);
 assert.equal(forms.length,3);
 assert.ok(assets.reduce((total,a)=>total+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 for(const asset of forms){
  const marks=asset.parts.flatMap(p=>p.marks);
  assert.equal(marks.some(m=>m.id.startsWith('fruit-ripe-')),asset.id==='example-sparkleberry');
  assert.equal(marks.some(m=>m.id.startsWith('bloom-')),!asset.id.endsWith('-young'));
 }
 const roots=[];
 for(let x=-3;x<=0;x++)for(let z=3;z<=5;z++)
  roots.push(...crowns(x,z).filter(p=>p.speciesId===sparkleberry.id));
 assert.ok(roots.some(p=>p.pollen>0)&&roots.some(p=>!p.pollen));
 for(const root of roots){
  assert.equal(assets[root.variant].id,'example-sparkleberry'+(!root.adult?'-young':root.pollen?'':'-flowering'));
 }
});


function trial(){
 const field={land:{height:()=>0,climate:{...climate}},ecology:structuredClone(ecology),
  time:0,seaLevel:-1,bioHours:0,windSpeed:1,sector:{}};
 function start(slot,x,z,yaw){
  const a=structuredClone(slot);
  Object.assign(a,{x,z,homeX:x,homeZ:z,yaw,bed:0,bedY:0,vx:0,vy:0,vz:0,offset:0,cycle:0,
   branch:null,headYaw:0,airborne:false,gazeWeight:0,attention:null});
  standSongbird(a,field.land);
  return a;
 }
 const a=start(rec.warblers.find(p=>p.present),0,0,0);
 const b=start(rec.mockingbirds.find(p=>p.present),.57,.09,Math.PI);
 function run(frames,other=[]){
  for(let i=0;i<frames;i++){
   const prev={...a};
   field.time+=1/60;
   field.bioHours=field.time*ecologyHoursPerSecond;
   stepSongbirds(other,1/60,field,[a]);
   assert.ok(distance(a,prev)<.03&&Math.cos(a.yaw-prev.yaw)>.96);
  }
 }
 return {field,a,b,run};
}

test('two species can see one fallen berry but only the bill that reaches it first can take its mass',()=>{
 const {field,a,b,run}=trial();
 const fruit={id:'berry',x:.134,z:.063,radius:.0036,fell:-.1,until:.75};
 const plot={tree:'grove',speciesId:sparkleberry.id,cycle:0,interval:2,offset:.05,fruit};
 field.sector.windfalls=[plot];
 run(5,[b]);
 assert.ok(a.gazeYaw>0&&a.bipedRig.supportCount>0&&a.yaw>0);
 assert.equal(a.attention.id,fruit.id);
 assert.equal(b.attention.id,fruit.id);
 assert.ok(!fruit.eaten);
 for(let i=0;i<115&&!fruit.eaten;i++)run(1,[b]);
 const {tip,radius}=billLandmarks(a);
 assert.ok(fruit.eaten&&!fruit.exposed&&distance(tip,fruit)<=radius+fruit.radius);
 near(a.fruitKg,4*Math.PI/3*790*fruit.radius**3);
 run(84,[b]);
 assert.ok(!b.fruitKg);
 assert.equal(exposeFruit(structuredClone(plot),field),undefined);
});

test('a small insect leaves the shared stock once, larger prey, cover and darkness block the strike',()=>{
 const cricket='sand-field-cricket';
 const insect={kind:cricket,adult:false,foodSector:key,present:true,id:'insect',x:.166,y:.004,z:.083,voice:1};
 for(const change of ['open','large','hidden','night']){
  const {a,run,field}=trial(),p={...insect};
  if(change==='large')Object.assign(p,{kind:'american-bird-grasshopper',adult:true});
  if(change==='hidden')p.hidden=1;
  if(change==='night')field.land.climate.solarHour=1;
  field.sector.callSites=[p];
  const e=field.ecology,stock=stage=>localStock(e,cricket+'.'+stage,key);
  const start=stock('nymphs'),adult=stock('adults');
  run(120);
  assert.equal(p.present,change!=='open',change);
  near(start-stock('nymphs'),change==='open'?.012:0);
  near(stock('adults'),adult);
  near(insectTransferError(e,cricket));
  assert.equal(!!a.intake,change==='open');
 }
});


test('winter entries agree with a running survey and stop outside the flyway or without cover',t=>{
 const rng=randomSequence(666);
 const slots=Array.from({length:56},(_,i)=>({kind,site:'margin/'+i,seed:rng()*4294967296>>>0,
  offset:rng(),interval:.64+.82*rng(),homeX:0,homeZ:0}));
 const patch={scrub:.33,foredune:0};
 const field={land:{height:()=>0,climate:{...climate}},seaLevel:-1,windSpeed:2,
  ecology:{succession:{background:patch,patches:{}}}};
 const live=structuredClone(slots),fresh=structuredClone(slots);
 for(let i=0;i<=24*26;i++){
  field.time=i/24;
  field.bioHours=field.time*ecologyHoursPerSecond;
  stepSongbirds([],i?1/24:0,field,live);
 }
 stepSongbirds([],0,field,fresh);
 assert.deepEqual(fresh.map(p=>[p.id,p.len]),live.map(p=>[p.id,p.len]));
 const visits=live.filter(a=>a.present),arrivals=fresh.filter(a=>a.present);
 assert.ok(visits.length>18&&visits.length<slots.length);
 for(const measure of [a=>a.speed,a=>Math.hypot(a.x,a.z)]){
  const now=visits.map(measure),initial=arrivals.map(measure);
  t.diagnostic(JSON.stringify({visits:visits.length,seeded:[mean(initial),sd(initial)],advanced:[mean(now),sd(now)]}));
  assert.ok(sd(now)>.02);
  near(mean(initial),mean(now),.022);
  near(sd(initial),sd(now),.022);
 }
 assert.ok(warblerPassage(280)>0&&warblerPassage(280)<warblerPassage(320));
 for(const [day,cover] of [[185,.33],[24,0]]){
  field.land.climate.dayOfYear=day;
  patch.scrub=cover;
  field.bioHours+=3;
  stepSongbirds([],0,field,live);
  assert.ok(live.every(a=>!a.present));
 }
});

test('extra winter searches draw on the small prey classes only',()=>{
 const loss=(day,daylight=1)=>{
  const e=structuredClone(ecology);
  return searchScrub(e,'seaside-grasshopper',key,6,1,{season:{day},daylight,airTemperature:7,windSpeed:3},1,1,1);
 };
 // Compare late winter after fruit fall with a summer day at matched light.
 const winter=loss(82),summer=loss(184);
 assert.ok(winter.young>summer.young&&summer.young>0);
 near(winter.adults,summer.adults);
 near(winter.young/winter.adults,1.46,.002);
 near(loss(82,0).young);
});


const json=q=>JSON.parse(JSON.stringify(q));
test('a severed perch loses support, a different view leaves the same bird in place',()=>{
 const p=rec.warblers.find(a=>a.present&&a.branch);
 assert.ok(p);
 const at=new Vector3(p.x,p.y,p.z);
 assert.equal(smallWildlifeView(sim,land,kind,at).subject.id,p.id);
 const before=json(p);
 const count=position=>{
  const subset={sectorRecords:new Map([[key,{warblers:[p]}]]),land,agents:[]};
  const rows=collectFaunaEllipsoids(subset,position,68,[],null,null,1,820);
  assert.ok(rows.every(r=>Number.isFinite(r.cx+r.cy+r.cz)&&r.materialId));
  assert.ok(rows.some(r=>r.bird?.name==='rump'));
  return rows.length;
 };
 const fine=count(at.clone().addScalar(.24)),coarse=count(at.clone().addScalar(5));
 assert.ok(fine>coarse&&coarse>16);
 assert.deepEqual(json(p),before);
 // Sample a winter arrival on an actual load-bearing branch.
 const field={land,ecology,time:0,bioHours:0,seaLevel:0,plantAssets:assets};
 const sites=Array.from({length:48},(_,i)=>({...p,seed:seed+i,cycle:undefined,offset:0}));
 stepSongbirds([],0,field,sites);
 const bird=sites.find(q=>q.present&&q.y-land.height(q.x,q.z)>.25&&Math.hypot(q.x-q.homeX,q.z-q.homeZ)>9*q.len);
 assert.ok(bird);
 const control=structuredClone(bird),h=bird.y;
 const parked=new Map([[bird.branch.id,{saved:new Map([[bird.branch.part,{sawn:true}]])}]]);
 for(let i=1;i<=15;i++){
  field.time=i/60;
  stepSongbirds([],1/60,field,[control]);
  stepSongbirds([],1/60,{...field,marshStand:{parked}},[bird]);
 }
 assert.ok(Math.abs(control.y-h)<.03&&control.bipedRig.supportCount>0);
 assert.ok(bird.airborne&&bird.y<control.y-.05&&bird.bipedRig.supportCount===0);
});

test('winter visitors and windfalls continue identically in worker decisions and on the local thread',()=>{
 const state=structuredClone(new WildlifeState().encode({sim,eco:ecology}));
 const props=structuredClone(habitatPlanting({land,props:{},fauna:{sim}}));
 const world=new DecisionWorld({seed,props,climate:land.climate,state,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,climate:land.climate,
  wind:{speed:land.climate.prevailingWindSpeed,heading:land.climate.prevailingWindHeading},
  canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<3;i++){
  ecology.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,ecology,{stand:{},islandClock:{}});
  world.step(input);
  const actual=world.root.sim.sectorRecords.get(key);
  for(const group of ['warblers','mockingbirds','windfalls'])assert.deepEqual(json(actual[group]),json(rec[group]));
 }
});

test('carrying a winter visitor to a second sector preserves its one identity and escape through restore',()=>{
 sim.spawnSector(1,land,'gulf');
 const a=rec.warblers.find(p=>p.present);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(fauna.beginGrab(new Vector3(a.x,a.y,a.z),.001),1);
 const [x,z]=worldAtShore(land,87,72),height=land.height(x,z);
 fauna.moveGrab(new Vector3(x,height+.26,z));
 assert.ok(a.carried);
 fauna.endGrab();
 const destination=()=>sim.sectorRecords.get('gulf:1').warblers.find(p=>p.id===a.id);
 assert.equal(destination(),a);
 assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried&&a.y>height+.14);
 assert.ok(!rec.warblers.some(p=>p.id===a.id));
 const saved=json(a),fruit=json(rec.windfalls);
 sim.restorePopulation(json(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(json(destination()),saved);
 assert.deepEqual(json(sim.sectorRecords.get(key).windfalls),fruit);
 const q=destination();
 for(let i=1;i<=55;i++)stepSongbirds([],1/60,{land,ecology,time:sim.time+i/60,bioHours:sim.bioHours,
  seaLevel:0,plantAssets:assets},[q]);
 assert.ok(q.airborne&&q.bipedRig.spread>.9&&Math.hypot(q.x-x,q.z-z)>.08);
});
