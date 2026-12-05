import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim,GUILD_KEYS} from '../src/asset-studio/coastal-ecology.js';
import {meadowAt} from '../src/asset-studio/coastal-meadow.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {duneTrial,meadowTrial,site,residuals,advance,census,compareYears,contrasts,endurance,recovery,residency,shoreTrial,world} from '../tools/coastal-recovery.mjs';

function balanced(run){
 for(const [key,error] of Object.entries(run.errors))assert.ok(error<1e-7,key+' residual '+error);
}

test('recovery requires a full week after the last excursion, with no credit for a nonresponse',()=>{
 const base=Array.from({length:65},()=>({x:1})),trial=structuredClone(base);
 const measure=end=>recovery(base,trial,'x',0,end).recoveryHours;
 assert.equal(measure(65),null);
 trial[0].x=.5;
 assert.equal(measure(29),null);
 assert.equal(measure(30),12);
 trial[34].x=.8;
 assert.equal(measure(63),null);
 assert.equal(measure(64),216);
});

test('wrack landing, consumer exclusion and shortage have distinct effects',t=>{
 const base=shoreTrial(),landing=shoreTrial({pulse:.05}),shortage=shoreTrial({shortage:true});
 const low=shoreTrial({exclude:true}),lowLanding=shoreTrial({exclude:true,pulse:.05});
 for(const arm of [base,landing,shortage,low,lowLanding])balanced(arm);
 const pulse=contrasts(base,landing),excluded=contrasts(low,lowLanding),scarcity=contrasts(base,shortage);
 assert.ok(low.removed>0 && shortage.exported>0);
 assert.ok(pulse.hoppers.peak>0 && pulse.hoppers.peakHour>0);
 // Local foraging potential tracks nearby prey immediately. Compare the
 // timing of regional intake against the regional prey peak separately.
 assert.ok(pulse.localHoppers.peak>pulse.hoppers.peak && pulse.localHoppers.peakHour>0);
 assert.ok(pulse.birdForaging.peak>excluded.birdForaging.peak && pulse.birdForaging.peakHour>=pulse.localHoppers.peakHour);
 assert.ok(pulse.birdIntake.peakHour>pulse.hoppers.peakHour);
 assert.ok(pulse.crabIntake.peak>0 && pulse.birdIntake.peak>excluded.birdIntake.peak);
 assert.ok(pulse.localCrabs.peak>0 && pulse.localCrabs.peakHour>pulse.localHoppers.peakHour);
 assert.equal(excluded.crabHoppers.max,0);
 assert.ok(scarcity.crabHoppers.peak<0 && scarcity.crabMoleCrabs.peak>0 && scarcity.crabIntake.peak<0);
 assert.ok(pulse.guano.peak>excluded.guano.peak && pulse.crabForaging.peak>0);
 assert.ok(pulse.nutrients.peak>0 && pulse.vigor.peak>0);
 assert.ok(scarcity.hoppers.peak<0 && scarcity.birdForaging.peak<0);
 t.diagnostic(JSON.stringify({pulse,excluded,scarcity}));
});

test('a concentrated landing and its delayed plant response survive travel in either order',()=>{
 for(const seed of [2187,1,3,8527]){
  const {first,last}=residency(seed);
  for(const arm of [first,last]){
   balanced(arm);
   assert.ok(arm.before.wrack>6.4 && arm.after.wrack<arm.before.wrack);
   assert.ok(arm.after.vigor>arm.before.vigor);
  }
  // Same simultaneous landings must drive the same local food chain.
  for(const time of ['before','after']){
   assert.ok(Math.abs(first[time].regionalWrack-last[time].regionalWrack)<1e-10);
   for(const k of ['wrack','nutrients','vigor','crabForaging','localHoppers','localCrabs'])
    assert.ok(Math.abs(first[time][k]-last[time][k])<1e-10,seed+' '+time+' '+k);
  }
 }
});

test('overflow landings retain the same stretches in reverse order across a mid-batch save',()=>{
 for(const [length,stride] of [[86,1],[36,4]]){
  const keys=Array.from({length},(_,i)=>'gulf:'+i*stride);
  function run(order){
   let e=world(8527,155);
   for(const [i,key] of order.entries()){
    if(i===72){
     const saved=JSON.parse(JSON.stringify(e.snapshot()));
     e=world(8527,155);
     e.restore(saved);
    }
    const amount=key===site ? .05 : .0001;
    assert.equal(e.depositFood('wrack',key,amount),amount);
   }
   const f=e.foodPatches.wrack;
   assert.equal(f.keys.length,Math.min(length,PATCH_COUNT/2));
   assert.ok(Math.abs(f.sum-f.keys.reduce((s,k)=>s+f.cells[k].weight,0))<1e-10);
   advance(e,155,6,6);
   const retained=f.keys.slice().sort();
   balanced({errors:residuals(e)});
   return {retained,stocks:keys.flatMap(k=>['wrack','beachHoppers','duneNutrients','duneFloraVigor'].map(source=>e.foodAt(source,k)))};
  }
  const a=run(keys),b=run(keys.slice().reverse());
  assert.deepEqual(a.retained,b.retained);
  assert.ok(a.retained.includes(site));
  for(const [i,x] of a.stocks.entries())assert.ok(Math.abs(x-b.stocks[i])<1e-10);
 }
});

test('revisiting a bank cannot replenish a meal or replay deposits across a save',()=>{
 const e=world(2187,155);
 e.depositFood('wrack',site,.05);
 const travel=(eco,n)=>{
  const before=eco.foodAt('wrack',site);
  for(let j=0;j<100;j++)eco.depositFood('wrack','bay:'+(100*n+j),.0001);
  assert.ok(Math.abs(eco.foodAt('wrack',site)-before)<1e-10);
  for(const f of Object.values(eco.foodPatches)){
   assert.ok(f.keys.length<=PATCH_COUNT/2);
   assert.equal(Object.keys(f.cells).length,f.keys.length);
   assert.ok(Math.abs(f.sum-f.keys.reduce((sum,k)=>sum+f.cells[k].weight,0))<1e-9);
  }
  balanced({errors:residuals(eco)});
 };
 travel(e,0);
 const before=e.foodAt('wrack',site);
 advance(e,155,6,1);
 assert.ok(e.foodAt('wrack',site)<before);
 travel(e,1);
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const eco of [e,copy]){
  assert.ok(eco.transfer('wrack','beachHoppers',1,.28,undefined,site)>0);
  travel(eco,2);
  assert.equal(eco.transfer('wrack','beachHoppers',1,.28,undefined,site),0);
  advance(eco,155,7,.25);
  assert.ok(eco.foodAt('wrack',site)>.02);
  balanced({errors:residuals(eco)});
 }
 assert.deepEqual(copy.snapshot(),e.snapshot());
});

test('a storm damages the meadow and its shrimp and increases turbidity',()=>{
 const run=storm=>{
  const e=world(2187,245);
  for(let h=0;h<12;h+=6)advance(e,245,h,6,storm);
  return census(e);
 };
 const a=run(false),b=run(true);
 assert.ok(b.grass<a.grass && b.shrimp<a.shrimp && b.turbidity>a.turbidity && b.cover<a.cover);
});

if(process.env.BARDO_COASTAL_ENDURANCE==='1')test('paired twenty-year hurricane history',t=>{
 const result=compareYears(endurance(false),endurance(true));
 for(const arm of [result.control,result.storm]){
  balanced(arm);
  for(const k of GUILD_KEYS){
   const [min,max]=arm.ranges[k];
   assert.ok(min>.02 && max<3,k+' '+[min,max]);
  }
  assert.ok(arm.ranges.diversity[1]<=GUILD_KEYS.length && arm.ranges.turnover[1]<=1);
 }
 assert.equal(result.events.length,4);
 for(const event of result.events){
  assert.ok(event.grass.peak<0 && event.shrimp.peak<0 && event.cover.peak<0);
  assert.ok(event.grass.recoveryHours>event.grass.peakHour && event.shrimp.recoveryHours>event.shrimp.peakHour);
 }
 t.diagnostic(JSON.stringify(result));
});


test('meadow damage survives a reload and changes a live crab’s catch',()=>{
 for(const [seed,start] of [[2187,245],[8527,283]]){
  const land=new Wetland(seed);
  for(const storm of [false,true]){
   const e=world(seed,start);
   for(let day=0;day<14;day++){
    for(let hour=0;hour<24;hour+=6)advance(e,start+day,hour,6,storm&&day===0&&hour<12);
   }
   const save=e.snapshot();
   const copy=new CoastalEcologySim();
   copy.restore(save);
   assert.equal(copy.meadowCover,e.meadowCover);
   assert.deepEqual(copy.meadowBeds,e.meadowBeds);
   delete save.meadowBeds;
   copy.restore(save);
   assert.ok(copy.meadowBeds.every(value=>value===e.meadowCover));
   delete save.meadowCover;
   copy.restore(save);
   assert.equal(copy.meadowCover,1);

   // Same near-bottom choice in both arms. Let the ordinary AI select,
   // strike and debit the catch before either prey can move.
   for(const band of ['bay','gulf'])for(const distance of [.15,.16]){
    const trial=new CoastalEcologySim();
    trial.restore(e.snapshot());
    const sim=new CoastalFaunaSim(seed);
    sim.spawnSector(0,land,band);
    const [crab,shrimp,scallop]=['blue-crab','grass-shrimp','bay-scallop']
     .map(id=>sim.agents.find(a=>a.speciesId===id));
    sim.agents=[crab,shrimp,scallop];
    for(const [i,a] of sim.agents.entries()){
     Object.assign(a,{x:crab.x+[0,distance,.215][i],y:crab.y,z:crab.z,bedY:crab.bedY,
      visibility:1,rank:0,fear:0,energy:.6,satiation:.1,fatigue:0});
    }
    const exposed=storm && (distance===.15||band==='gulf');
    const meal=exposed?shrimp:scallop;
    const before=e.foodAt(meal.guild,band+':0');
    sim.step(.05,land,null,null,trial);
    assert.equal(crab.captures,1);
    assert.equal(meal.deathCause,'predation',JSON.stringify({seed,storm,band,distance,canopy:shrimp.bedCanopy}));
    assert.ok((exposed?scallop:shrimp).alive);
    assert.ok(trial.foodAt(meal.guild,band+':0')<before);
    balanced({errors:residuals(trial)});
   }
   balanced({errors:residuals(e)});
  }
 }
});

if(process.env.BARDO_COASTAL_SEASONS==='1'){
 for(const [seed,day] of [[2187,245],[8527,283]]){
  test('storm intensity and seasonal meadow recovery '+seed,t=>{
   const runs=[0,24,36].map(speed=>meadowTrial(seed,day,speed));
   for(const run of runs)balanced(run);
   const [control,moderate,severe]=runs.map(run=>run.samples);
   for(const [i,row] of severe.entries()){
    assert.ok(row.meadow<moderate[i].meadow && moderate[i].meadow<control[i].meadow);
    if(i)assert.ok(row.meadow>severe[i-1].meadow);
   }
   assert.ok(severe[1].turbidity-control[1].turbidity < .2*(severe[0].turbidity-control[0].turbidity));
   assert.ok(severe[2].meadow>.55 && severe[2].meadow<.7);
   assert.ok(severe.at(-1).meadow>.85 && severe.at(-1).meadow<.98);
   t.diagnostic(JSON.stringify(runs));
  });

  test('six seasonal cover surveys under repeated wrack treatments '+seed,t=>{
   const runs=['added','control','removed'].map(name=>duneTrial(seed,name));
   for(const run of runs)balanced(run);
   const [added,control,removed]=runs.map(run=>run.samples);
   for(const [i,row] of control.entries()){
    for(const key of ['foredune','total']){
     assert.ok(added[i][key]>row[key] && row[key]>removed[i][key],key+' day '+row.day);
    }
   }
   t.diagnostic(JSON.stringify(runs));
  });
 }
}

test('storm refuges persist through travel and recover without a loaded sector',t=>{
 const e=world(2187,245);
 const sample=eco=>['gulf','bay'].flatMap(band=>[-.5,-4].map(y=>meadowAt(eco,band+':0',y,24)));
 advance(e,245,0,6,true);
 advance(e,245,6,6,true);
 const damaged=sample(e);
 const [shoal,deep,lagoon,channel]=damaged;
 assert.ok(shoal<deep && shoal<lagoon && lagoon<channel);
 assert.ok(meadowAt(e,'bay:0',-.5,24,.8)>shoal && meadowAt(e,'bay:0',-.5,24,.8)<lagoon);
 const beds=e.meadowBeds;
 assert.ok(beds[0]<beds[1] && beds[4]<beds[5]);
 assert.ok(Math.abs(beds.reduce((a,b)=>a+b)/beds.length-e.meadowCover)<1e-12);
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(let i=-100;i<100;i++)copy.depositFood('sedimentFood','gulf:'+i,.00001);
 assert.deepEqual(sample(copy),damaged);
 balanced({errors:residuals(copy)});
 const before=e.snapshot();
 for(let i=-500;i<500;i++)e.canopyAt('bay:'+i,-1);
 assert.deepEqual(e.snapshot(),before);
 for(let hour=12;hour<24*30;hour+=6)advance(e,245+Math.floor(hour/24),hour%24,6);
 const recovered=sample(e);
 assert.ok(recovered.every((v,i)=>v>damaged[i] && v<1));
 assert.ok(recovered[0]<recovered[2]);
 balanced({errors:residuals(e)});
 t.diagnostic(JSON.stringify({damaged,recovered}));
});

if(process.env.BARDO_COASTAL_FORAGING==='1')test('free crab hunts in matched Gulf and bay sectors after a storm',t=>{
 for(const seed of [2187,8527])for(const storm of [false,true]){
  const base=world(seed,245);
  const shelter={};
  for(let h=0;h<336;h+=6)advance(base,245+Math.floor(h/24),h%24,6,storm && h<12);
  for(const band of ['bay','gulf']){
   const e=new CoastalEcologySim();
   e.restore(base.snapshot());
   const land=new Wetland(seed),sim=new CoastalFaunaSim(seed);
   for(let i=-2;i<=2;i++)sim.spawnSector(i,land,band);
   // Keep natural positions, hunger, prey motion and population limits.
   // Isolate swimming crabs and their prey from competing predators.
   sim.agents=sim.agents.filter(a=>['swimmingCrabs','seagrassShrimp','bayScallops','coquinaClams','marshPeriwinkles','moleCrabs'].includes(a.guild));
   const residents=sim.agents.slice();
   sim.bioHours=e.ecoHours;
   for(let frame=0;frame<600;frame++)sim.step(.075,land,null,null,e);
   const prey=residents.filter(a=>a.deathCause==='predation');
   const captures=residents.reduce((sum,a)=>sum+(a.captures||0),0);
   assert.equal(captures,prey.length);
   const shrimp=residents.filter(a=>a.guild==='seagrassShrimp' && a.bedCanopy!==undefined);
   const canopy=shrimp.reduce((sum,a)=>sum+a.bedCanopy,0)/shrimp.length;
   shelter[band]=canopy;
   assert.ok(canopy>0 && residents.some(a=>a.state==='prowling'||a.captures));
   balanced({errors:residuals(e)});
   t.diagnostic(JSON.stringify({seed,storm,band,canopy,captures,shrimpTaken:prey.filter(a=>a.guild==='seagrassShrimp').length}));
  }
  if(storm)assert.ok(shelter.bay>shelter.gulf);
  else assert.ok(Math.abs(shelter.bay-shelter.gulf)<1e-10);
 }
});

if(process.env.BARDO_DUNE_YEARS)test('dune food chain through succession and repeated storms',t=>{
 const years=Number(process.env.BARDO_DUNE_YEARS);
 assert.ok(Number.isInteger(years) && years>=1);
 for(const treatment of ['control','storm','without coachwhips']){
  const e=world(2187,245);
  if(treatment==='without coachwhips'){
   e.dunes.snakes=0;
   e.startShoreBudget();
  }
  for(let year=1;year<=years;year++){
   let minimumSeeds=Infinity;
   const before={...e.energyFlow},ripe=e.duneBudgets.fruit.ripened;
   for(let d=0;d<365;d++){
    const storm=treatment==='storm' && (year-1)%5===0 && d===0;
    for(let h=0;h<24;h+=6)advance(e,1+(244+d)%365,h,6,storm && h<12);
    minimumSeeds=Math.min(minimumSeeds,e.dunes.seeds);
    const errors=residuals(e);
    assert.ok(errors.dunes<1e-9 && errors.insects<1e-9 && errors.fliers<1e-9);
   }
   const {mice,snakes,bees}=e.dunes;
   const intake=key=>e.energyFlow[key]-before[key];
   assert.ok(minimumSeeds>=0 && mice>0 && bees>0);
   assert.ok(intake('seedMeals')>0 && intake('mouseInsects')>0 && intake('pollination')>0);
   if(treatment==='without coachwhips'){
    assert.equal(snakes,0);
    assert.equal(intake('snakeMeals'),0);
   }else assert.ok(snakes>0 && intake('snakeMeals')>0);
   t.diagnostic(JSON.stringify({treatment,year,mice,snakes,bees,minimumSeeds,
    pioneer:e.succession.cover.pioneer,ripe:e.duneBudgets.fruit.ripened-ripe,
    visits:intake('pollination'),grain:intake('seedMeals'),crickets:intake('mouseInsects'),prey:intake('snakeMeals')}));
  }
 }
});

if(process.env.BARDO_POLLINATORS==='1')test('seasonal pollination sustains seed production without recreating lost bees',t=>{
 const run=(seed,start,storm=false,exclude=false)=>{
  const e=world(seed,start),years=[];
  if(exclude){
   e.dunes.bees=0;
   e.startShoreBudget();
  }
  let visits=0,ripe=0;
  for(let d=0;d<3*365;d++){
   for(let h=0;h<24;h+=6)advance(e,1+(start-1+d)%365,h,6,storm && !d && h<12);
   const errors=residuals(e);
   assert.ok(errors.dunes<1e-9 && errors.fliers<1e-9);
   if(exclude)assert.equal(e.dunes.bees,0);
   if((d+1)%365)continue;
   years.push({bees:e.dunes.bees,visits:e.energyFlow.pollination-visits,seeds:e.duneBudgets.fruit.ripened-ripe});
   visits=e.energyFlow.pollination;
   ripe=e.duneBudgets.fruit.ripened;
  }
  t.diagnostic(JSON.stringify({seed,start,storm,exclude,years}));
  return years;
 };
 const absent=run(2187,245,false,true);
 for(const year of absent)assert.equal(year.visits,0);
 const control=run(2187,245);
 for(const [i,year] of control.entries())assert.ok(year.seeds>absent[i].seeds);
 for(const years of [control,run(511,245,true),run(788,1)]){
  for(const year of years)assert.ok(year.bees>.05 && year.visits>.001 && year.seeds>0);
 }
});

test('coachwhip catches remain stable when the weather sampling interval changes',t=>{
 const trials=[6,1,.25].map(step=>{
  const e=world(2187,150);
  for(let day=150;day<180;day++)for(let hour=0;hour<24;hour+=step)advance(e,day,hour,step);
  assert.ok(residuals(e).dunes<1e-9);
  const {mice,snakes}=e.dunes;
  const result={step,meals:e.energyFlow.snakeMeals,mice,snakes};
  t.diagnostic(JSON.stringify(result));
  return result;
 });
 for(const key of ['meals','mice','snakes']){
  const reference=trials[2][key];
  assert.ok(reference>0);
  for(const row of trials)assert.ok(Math.abs(row[key]/reference-1)<.01,key);
 }
});
