import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advancePlankton} from '../src/asset-studio/coastal-plankton.js';
import {bladeCover,drawTubeWorms,visitTubeWorms} from '../src/asset-studio/coastal-bed-life.js';
import {tubeWormView} from '../src/asset-studio/wildlife-camera.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const key='gulf:0',eye={x:12,y:-.65,z:2};
const land={seed:2187,height:()=>-1,shoreDistance:()=>-18};
function sites(eco,camera=eye,terrain=land){
 const a=[];
 visitTubeWorms(terrain,eco,camera,w=>a.push([w.x,w.z,w.key,w.feeding]));
 return a;
}
const balanced=eco=>assert.ok(Math.abs(eco.marineBalance())<1e-10);

test('the transect locates a feeding animal at a real site and respects depletion',()=>{
 const beach=new Wetland(2187),eco=new CoastalEcologySim();
 const origin=beach.transectViewpoints().nearshore.target;
 const view=tubeWormView(beach,eco,origin);
 assert.ok(view&&view.position.every(Number.isFinite));
 const [x,y,z]=view.position;
 assert.ok(sites(eco,{x,y,z},beach).some(([wx,wz,,feeding])=>
  feeding>.02&&Math.hypot(view.target[0]-wx,view.target[2]-wz)<.02));
 eco.resources.bedWorms=.02;
 assert.equal(tubeWormView(beach,eco,origin),null);
});

test('visible burrows stay fixed, spend no food on observation and vanish at local depletion',()=>{
 const eco=new CoastalEcologySim(),snapshot=eco.snapshot();
 const a=sites(eco);
 assert.ok(a.length>0&&a.every(w=>w[2]===key));
 assert.deepEqual(sites(eco,{...eye,x:620}).filter(w=>w[2]===key),[]);
 assert.deepEqual(sites(eco),a);
 const other=sites(eco,{...eye,x:63});
 assert.ok(other.length>0);
 assert.deepEqual(eco.snapshot(),snapshot);
 assert.deepEqual(sites(eco,eye,{...land,height:()=>.04}),[]);
 assert.deepEqual(sites(eco,eye,{...land,shoreDistance:()=>60}),[]);
 assert.ok(eco.transfer('bedWorms','shorebirds',1,.28,undefined,key)>0);
 assert.deepEqual(sites(eco),[]);
 assert.ok(sites(eco,{...eye,x:63}).length>0);
 balanced(eco);
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 assert.deepEqual(sites(copy),[]);
 assert.deepEqual(sites(copy,{...eye,x:63}),sites(eco,{...eye,x:63}));
});

test('paired palps sweep on simulation time and retract when bottom oxygen is exhausted',()=>{
 const eco=new CoastalEcologySim();
 function pose(time){
  const rows=[],owners=[];
  drawTubeWorms(land,eco,eye,land,time,rows,(out,...args)=>out.push({args}),(w,i,j)=>owners.push([w.state,j-i]));
  assert.ok(rows.every(r=>r.bedAligned&&r.args.every(Number.isFinite)));
  return {rows,owners};
 }
 const awake=pose(0);
 assert.ok(awake.owners.every(([state,n])=>state==='sweeping sediment'&&n>=9));
 assert.deepEqual(awake,pose(0));
 assert.notDeepEqual(awake,pose(1));
 eco.resources.marineOxygen=.02;
 assert.ok(pose(1).owners.every(([state,n])=>state==='retracted'&&n===2));
});

test('enrichment darkens blades locally, grazing clears the same leaf area and reload preserves it',t=>{
 function trial(feed){
  const eco=new CoastalEcologySim();
  for(let i=0;i<72;i++){
   if(feed&&i%4===0)eco.depositFood('marineNutrients',key,.003);
   advancePlankton(eco,.25,eco.forcing({solarHour:12}),0);
   balanced(eco);
  }
  return eco;
 }
 const control=trial(false),fed=trial(true);
 const before=bladeCover(control,key),after=bladeCover(fed,key);
 t.diagnostic(JSON.stringify({before,after}));
 assert.ok(after>before+.1&&after>bladeCover(fed,'bay:0')+.1);
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(fed.snapshot())));
 assert.equal(bladeCover(copy,key),after);
 assert.ok(copy.transfer('epiphytes','seagrassShrimp',1,.25,undefined,key)>0);
 assert.equal(bladeCover(copy,key),0);
 assert.ok(bladeCover(copy,'bay:0')>0);
 balanced(copy);
});
