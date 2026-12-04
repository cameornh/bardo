import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,site,residuals} from '../tools/coastal-recovery.mjs';
import {advanceInsects,insectMass} from '../src/asset-studio/coastal-insects.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {duneMeal} from '../src/asset-studio/coastal-dunes.js';

const cricket='sand-field-cricket',cone='marsh-conehead';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function balanced(e){
 for(const v of Object.values(residuals(e)))close(v);
 for(const b of Object.values(e.insectBudgets)){
  close(b.leaves+b.litter,b.growth+b.laid+b.respiration+b.waste);
  for(const v of [b.waste,b.respiration,b.mortality])assert.ok(v>=0);
 }
}
const graze=(e,day)=>advanceInsects(e,.25,day,{airTemperature:27});

test('local leaves and litter pay for development and egg production',()=>{
 const e=world(2187,220);
 const {duneFloraVigor,swaleFloraVigor}=e.cycles;
 for(const day of [125,220])graze(e,day);
 const c=e.insectBudgets[cricket],k=e.insectBudgets[cone];
 for(const b of [c,k]){
  for(const v of [b.laid,b.hatched,b.growth,b.molted,b.mortality,b.respiration,b.waste])assert.ok(v>0);
 }
 close(duneFloraVigor-e.cycles.duneFloraVigor,c.leaves);
 close(swaleFloraVigor-e.cycles.swaleFloraVigor,k.leaves);
 assert.ok(c.litter>0);
 close(k.litter);
 close(e.shoreBudget.insectMeals,c.litter);
 balanced(e);
});

test('starved insects can hatch on stored tissue but cannot grow or lay eggs',()=>{
 const e=world(2187,220);
 Object.assign(e.cycles,{duneFloraVigor:.15,swaleFloraVigor:.15,detritusPool:.05});
 e.startShoreBudget();
 graze(e,125);
 for(const b of Object.values(e.insectBudgets)){
  assert.ok(b.hatched>0);
  close(b.growth+b.laid+b.molted);
 }
 assert.ok(e.cycles.detritusPool>.05);
 balanced(e);
});

test('no egg input restores an absent population even during peak breeding',()=>{
 const e=world(2187,220);
 for(const p of Object.values(e.insects))Object.assign(p,{eggs:0,nymphs:0,adults:0});
 e.startShoreBudget();
 for(let day=220;day<227;day++)advance(e,day,0,24);
 for(const p of Object.values(e.insects))assert.deepEqual(p,{eggs:0,nymphs:0,adults:0});
 balanced(e);
});

test('four hunters debit the correct stages, with credits and balances surviving reload',()=>{
 const e=world(2187,220);
 function catchOne(guild,adult){
  const a={guild,energy:0,satiation:0};
  const p={kind:cricket,adult,foodSector:site,bed:0,y:.01,rank:.2,present:true};
  assert.ok(consumePrey(a,p,.01,{ecology:e}));
  return a.energy;
 }
 const ratio=insectMass.nymphs/insectMass.adults;
 close(catchOne('tigerBeetles',false),ratio*catchOne('racerunners',true));
 const b=e.insectBudgets[cricket];
 close(b.observed.tigerBeetles,ratio*b.observed.racerunners);
 for(const [hunter,meal] of [['mice','mouseCricket'],['spiders','cricket']]){
  const amount=duneMeal(e,site,meal,220);
  assert.ok(amount>0);
  close(b.observed[hunter],amount);
 }
 balanced(e);
 const copy=world();
 copy.restore(e.snapshot());
 assert.deepEqual(copy.insectBudgets,e.insectBudgets);
 advance(copy,220,0,6);
 for(const k of Object.keys(b.observed))assert.ok(copy.insectBudgets[cricket].background[k]>0,k);
 balanced(copy);
 const old=copy.snapshot();
 delete old.insectBudgets;
 copy.restore(old);
 assert.deepEqual(copy.insects,old.insects);
 balanced(copy);
});

test('crowded stages retain excess tissue and a full litter bed exports overflow',()=>{
 const e=world(2187,220);
 for(const p of Object.values(e.insects))Object.assign(p,{eggs:1,nymphs:1,adults:1});
 e.cycles.detritusPool=3.2;
 e.startShoreBudget();
 const before=e.energyFlow.stageExported;
 graze(e,125);
 for(const b of Object.values(e.insectBudgets)){
  close(b.hatched+b.laid+b.growth+b.molted);
  assert.ok(b.waste>0);
 }
 assert.ok(e.energyFlow.stageExported>before);
 close(e.cycles.detritusPool,3.2);
 balanced(e);
});
