import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals} from '../tools/coastal-recovery.mjs';
import {raidBrood,broodTarget} from '../src/asset-studio/coastal-reproduction.js';
import {openSector} from '../src/asset-studio/coastal-population.js';

const here='gulf:0',next='gulf:1',tern='royalTerns',gull='laughingGulls',crab='ghostCrabs';
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,`${x} vs ${y}`);
function balance(e){
 for(const v of Object.values(residuals(e)))close(v,0);
 close(e.ghostCrabBalance(),0);
 const flow=e.energyFlow;
 close(flow.withdrawn,flow.assimilated+flow.recycled+flow.exported+flow.carrion);
 for(const k of [tern,gull]){
  const b=e.seabirdBudgets[k];
  for(const v of Object.values(e.seabirdBalance(k)))close(v,0);
  close(b.guano+b.litter+b.overflow+b.carcasses+b.sediment,b.waste+b.mortality+b.eggLoss+b.chickLoss);
  for(const stage of ['eggs','chicks']){
   const source=k+'.'+stage;
   const received=[e.ghostCrabBudget,e.seabirdBudgets[gull]].reduce((sum,p)=>sum+(p.observed[source]??0)+(p.background[source]??0),0);
   close(b[stage+'Taken'],received);
  }
 }
}

test('a returning parent or rising water interrupts a raid and an empty nest cannot pay twice',()=>{
 const e=world(788,145);
 const site={parent:{guild:tern,x:3,z:0,sectorKey:here},remaining:2,x:0,z:0,phase:'eggs',children:[]};
 const raider={x:0,z:0,hunger:.9,energy:.1,satiation:.1,len:.05,guild:crab};
 const ctx={ecology:e,land:{height:()=>1},seaLevel:0,nests:[site],time:1};
 const adult=e.guilds[tern],neighbor=e.foodAt(tern+'.eggs',next);
 assert.equal(broodTarget(raider,ctx,36),site);
 site.parent.x=.5;
 assert.equal(raidBrood(raider,site,ctx),false);
 site.parent.x=3;ctx.seaLevel=2;
 assert.equal(raidBrood(raider,site,ctx),false);
 ctx.seaLevel=0;
 assert.ok(raidBrood(raider,site,ctx));
 assert.equal(raidBrood(raider,site,ctx),false);
 ctx.time+=30;
 assert.ok(raidBrood(raider,site,ctx));
 ctx.time+=30;
 assert.equal(raidBrood(raider,site,ctx),false);
 assert.equal(site.remaining,0);
 assert.ok(e.recordNestRaid(crab,tern,true,5,here)>0);
 close(e.recordNestRaid(crab,tern,true,5,here),0);
 close(e.foodAt(tern+'.eggs',next),neighbor);
 close(e.guilds[tern],adult);
 balance(e);
});

test('reopening an expired bird does not debit background mortality again',()=>{
 const e=world(788,145),before=e.guilds[tern];
 const sim={ecology:e,sectorRecords:new Map([[here,{}]]),bioHours:5,agents:[],
  archive:new Map([[here,{hour:0,rows:[['royal-tern',0,9,10]],sites:[]}]])};
 const random=Object.assign(()=>.99,{restore(){}});
 openSector(sim,here,new Map([['royal-tern',[{guild:tern,len:.4}]]]),()=>assert.fail(),random);
 assert.equal(sim.agents.length,0);
 close(e.guilds[tern],before);
});

test('two nesting days with background raids, brief visits and continuous observation',t=>{
 const arms=['away','brief','continuous'].map(mode=>({mode,e:world(788,145),peak:0}));
 for(let tick=0;tick<192;tick++)for(const arm of arms){
  const {mode,e}=arm;
  if(tick%24===0&&(mode==='continuous'||mode==='brief'&&tick%96===0)){
   assert.ok(e.recordNestRaid(crab,tern,true,.32,here,{}));
   assert.ok(e.recordNestRaid(gull,tern,true,.32,here,{}));
   assert.ok(e.recordNestRaid(crab,tern,false,.48,here,{}));
   const before=e.guilds[tern];
   const young=e.recordChickDeath(tern,here,.4);
   close(e.guilds[tern],before);
   const adult=e.recordDeath(gull,'age',true,here,.6);
   for(const mass of [young,adult]){
    assert.ok(mass>0);
    const car={foodSector:here,nutrition:.4,unitMass:mass*.008/.4};
    close(e.consumeRemains(car,.2,crab),.2);
    close(e.consumeRemains(car,1),.2);
    close(e.consumeRemains(car,1),0);
   }
   if(tick===0){
    const saved=JSON.parse(JSON.stringify(e.snapshot()));
    e.restore(saved);
    assert.deepEqual(e.foodPatches,saved.foodPatches);
    assert.deepEqual(e.seabirdBudgets,saved.seabirdBudgets);
   }
  }
  advance(e,145+Math.floor(tick/96),tick%96/4,.25);
  for(const k of [tern,gull,crab,tern+'.eggs',tern+'.chicks','detritusPool','duneNutrients'])
   for(const key of [here,next])arm.peak=Math.max(arm.peak,Math.abs(e.foodAt(k,key)/arms[0].e.foodAt(k,key)-1));
 }
 for(const {mode,e,peak} of arms){
  t.diagnostic(JSON.stringify({mode,peak}));
  balance(e);
  assert.ok(e.seabirdBudgets[tern].eggsTaken>0&&e.seabirdBudgets[tern].chicksTaken>0);
  if(mode!=='away')assert.ok(e.energyFlow.replacedMortality>0&&e.energyFlow.replacedFeeding>0);
  assert.ok(peak<.025);
 }
});
