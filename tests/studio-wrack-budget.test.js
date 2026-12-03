import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {relocateWrack,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {CoastalPropsView,coastalPropsForTile,wrackSize} from '../src/asset-studio/coastal-props.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const balanced=eco=>{
 const {wrackError,litterError}=eco.shoreBalance();
 close(wrackError,0);close(litterError,0);
};
const from='gulf:0',to='bay:0';

test('shore balances count accepted steps, meals, decay and export through storms and checkpoint replay',()=>{
 const eco=new CoastalEcologySim();
 eco.reset(2187,DEFAULT_COASTAL_CLIMATE);
 balanced(eco);
 assert.equal(eco.shoreBudget.offshore,0);
 eco.depositFood('wrack',from,.005);
 eco.transfer('wrack','beachHoppers',.003,.3,undefined,from);
 eco.transfer('detritusPool','seabirds',.004,.4,undefined,from);
 eco.recordDeath('shorebirds','starvation',true,from,.3);
 balanced(eco);
 const copy=new CoastalEcologySim(),save=JSON.parse(JSON.stringify(eco.snapshot()));
 copy.restore(save);
 for(const sim of [eco,copy]){
  for(let day=0;day<30;day++){
   sim.step(24,DEFAULT_COASTAL_CLIMATE,{speed:day%6===0?23:4,heading:65});
   balanced(sim);
  }
 }
 assert.deepEqual(eco.shoreBudget,copy.shoreBudget);
 for(const key of ['offshore','seagrass','remobilized','fragmented','grazed','grazerWaste','stageReturns',
  'plantLitter','mineralized','insectMeals','wrackMeals','litterMeals','mealWaste','washedOut'])
  assert.ok(eco.shoreBudget[key]>0,key);
 delete save.shoreBudget;
 copy.restore(save);
 balanced(copy);copy.step(2);balanced(copy);
 copy.resources.wrack+=.1;
 close(copy.shoreBalance().wrackError,.1);
});

test('relocation at regional capacity protects both endpoints even with a full history',()=>{
 const eco=new CoastalEcologySim();
 for(let i=0;i<90;i++)eco.depositFood('wrack','gulf:'+i,.0001);
 eco.depositFood('wrack',from,10);
 close(eco.resources.wrack,5);
 const oldest=eco.foodPatches.wrack.keys[0],amount=eco.foodAt('wrack',oldest)-.02;
 assert.ok(amount>0);
 const before=eco.energyFlow.deposited;
 close(relocateWrack(eco,oldest,to,100),amount);
 close(eco.foodAt('wrack',oldest),.02);
 close(relocateWrack(eco,oldest,to,1),0);
 close(eco.resources.wrack,5);
 close(eco.energyFlow.deposited,before);
 const f=eco.foodPatches.wrack;
 close(f.sum,f.keys.reduce((v,k)=>v+f.cells[k].weight,0));
 assert.equal(f.keys.length,PATCH_COUNT/2);
 balanced(eco);
});

test('a generated bank moves food once on release, survives streaming and feeds its destination',()=>{
 const land=new Wetland(2187),eco=new CoastalEcologySim();
 const props=new CoastalPropsView({scene:new T.Scene(),uniforms:{}},'');
 const tile=coastalPropsForTile(land,-1,-3),g=tile.groups.find(g=>g.wrackBank&&g.wrackSector===from);
 props.land=land;props.lastSeed=land.seed;props.ecology=eco;props.tiles.set('-1,-3',tile);
 const start=new T.Vector3(g.x,g.baseH,g.z);
 const end=start.clone().add(new T.Vector3(90,0,193));
 end.y=land.height(end.x,end.z);
 eco.transfer('wrack','beachHoppers',2,.3,undefined,to);
 const mean=eco.resources.wrack;
 assert.ok(props.beginGrab(start,.001)>0);
 props.moveGrab(end);
 close(eco.foodAt('wrack',from),1);
 close(eco.foodAt('wrack',to),.02);
 props.endGrab();props.endGrab();
 const moved=eco.shoreBudget.relocated*PATCH_COUNT;
 assert.ok(moved>0);
 close(eco.foodAt('wrack',from),1-moved);
 close(eco.foodAt('wrack',to),.02+moved);
 close(eco.resources.wrack,mean);
 close(wrackSize(g,eco),1);
 const key='-1,-3:'+g.id;
 for(let i=0;i<100;i++)props.stepDynamic(.02,land);
 assert.ok(props.dynamicGroups.get(key).sleeping);
 const camera=new T.PerspectiveCamera(65,1.5,.01,150);
 const look=p=>{
  camera.position.copy(p).addScalar(1);camera.lookAt(p);
  props.update(land,camera,0,{version:0,offset:()=>0});
 };
 look(new T.Vector3(500,0,500));
 assert.ok(!props.tiles.has('-1,-3'));
 look(end);
 const restored=props.dynamicGroups.get(key);
 assert.equal(restored.parcel.sector,to);
 assert.ok(props.movingRows.some(r=>r.load.group===restored.g));
 close(eco.shoreBudget.relocated*PATCH_COUNT,moved);
 props.disturb({point:end,kind:'impulse',reach:.2},land);
 assert.ok(restored.vy>0);
 eco.transfer('wrack','beachHoppers',1,.3,undefined,to);
 close(wrackSize(restored.g,eco),0);
 close(eco.foodAt('wrack',from),1-moved);
 balanced(eco);
 props.dispose();
});
