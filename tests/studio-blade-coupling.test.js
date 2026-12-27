import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray,Scene} from 'three';
import {bladeContacts,rootEdge} from '../src/asset-studio/island-shore/blade-contact.js';
import {bladeWater,exchangeBlade} from '../src/asset-studio/island-shore/blade-water.js';
import {wound,bindWound,advanceShoots,bladeLength} from '../src/asset-studio/island-shore/leaf-renewal.js';
import {WakeField} from '../src/asset-studio/island-shore/wake.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {pickLeaves,missingLeaf} from '../src/asset-studio/island-shore/rhizomes.js';
import {grabBodies} from '../src/asset-studio/sphere-grip.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
test('a blade exchanges equal and opposite impulse with the current at its own depth',()=>{
 const run=(vx,wet=1)=>{
  const wake=new WakeField(),loads=[];
  const sea={height:()=>0,flow:()=>({x:.1,z:0}),pools:{wake,fluidLoad:p=>{loads.push(p);if(p.wake)wake.receive(p.wake);}}};
  const water=bladeWater({pondSea:sea},1/90);
  const q={vx,vy:0,vz:0},m=.0007;
  exchangeBlade(water,new Vector3(.01,-.24,0),q,m,-1,0,wet,0);
  water.finish();
  close(m*(vx-q.vx),loads.reduce((s,p)=>s+p.jx,0));
  return {q,near:wake.sample(.01,-.24,0).x,far:wake.sample(.01,-.75,0).x};
 };
 const fast=run(.8);
 assert.ok(fast.near>0&&fast.q.vx<.8&&fast.q.vx>.1);
 close(fast.far,0);
 assert.ok(run(0).near<0);
 close(run(.1).near,0);
 close(run(.8,0).near,0);
});

function line(x,from,to,mass=1){
 const nodes=[-.04,.04].map((z,i)=>({p:new Vector3(x,to,z),last:new Vector3(x,from,z),area:Math.PI*.002**2,arc:i*.08}));
 return {g:{mass},drape:{nodes,links:[{a:nodes[0],b:nodes[1]}]}};
}
test('two crossing spans load each other by inverse mass, a free end can escape',()=>{
 const rail=rootEdge(new Vector3(-.04,0,0),new Vector3(.04,0,0),.002);
 const a=line(0,.03,-.025),b=line(0,0,0,3);
 for(const n of b.drape.nodes){n.last.x=n.p.x=n.p.z;n.p.z=n.last.z=0;}
 const solve=bladeContacts([a,b]);
 assert.ok(solve()>0);
 const y=a.drape.nodes[0].p.y,h=b.drape.nodes[0].p.y;
 close(y-h,.004);close(y+3*h,-.025);
 const c=line(0,.03,-.025);
 assert.ok(bladeContacts([c],[rail])()>0);
 close(c.drape.nodes[0].p.y,.004);
 const clear=line(.045,.03,-.025);
 assert.equal(bladeContacts([clear],[rail])(),0);
 close(clear.drape.nodes[0].p.y,-.025);
});

test('shoot recovery spends only illuminated production, without charging the plankton ledger twice',()=>{
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 const start=eco.marineBalance();
 const step=solarHour=>eco.step(1,{solarHour},{speed:4,heading:65});
 step(0);
 for(const clock of ['leafRenewal','frondRenewal'])close(eco.marineBudget[clock],0);
 step(12);
 for(const clock of ['leafRenewal','frondRenewal'])assert.ok(eco.marineBudget[clock]>0);
 close(eco.marineBalance(),start);
});

test('a macroalgal stump continues the same daylight growth after an ecology snapshot',()=>{
 const settings={naturalOrigins:true,barrierWildlife:true},eco=new CoastalEcologySim(settings);
 const land={height:()=>-1,shoreDistance:()=>-12};
 const id='plant/0/4.5',tile={plucked:new Set([id])};
 const w=wound(tile,{origin:[0,-1,0],alga:true,frond:id},eco);
 const fringe={id,wound:w};
 bindWound(tile,fringe);
 const props={ecology:eco,view:{sea:{height:()=>0}},tiles:new Map([['0,0',tile]]),
  cuts:new Map([['0,0',[{fringe}]]])};
 const hour=h=>{
  props.ecology.step(.5,{solarHour:h},{speed:4,heading:65});
  advanceShoots(props,land);
 };
 hour(0);close(w.length,0);
 hour(12);assert.ok(w.length>0&&w.length<1);
 assert.ok(!tile.plucked.has(id));
 const partial=w.length;
 props.ecology=new CoastalEcologySim(settings);
 props.ecology.restore(eco.snapshot());
 advanceShoots(props,land);close(w.length,partial);
 hour(0);close(w.length,partial);
 hour(12);assert.ok(w.length>partial);
});

test('a real shoal blade meets neighbours, tears, regrows, survives re-entry and can be torn again',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const sand={height:(x,z)=>land.height(x,z),version:0,offset:()=>0};
 const loads=[],pools={get:()=>({d:1}),fluidLoad:p=>loads.push(p)};
 const sea={height:()=>0,flow:()=>({x:.21,z:.03}),time:2,pools};
 const sim={sandTerrain:sand,pondSea:sea,shore:{land,pools,trackShore(){}},world:{gravity:new Vector3(0,-9.81,0)},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)}};
 const props=new CoastalPropsView({scene:new Scene(),sea,uniforms:{},liveStudio:true,spectralOptics:true,islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 sim.shore.props=props;props.land=land;
 const key='-3,-6';
 let tile=props._loadTile(key,land,sand);
 const g=tile.items.find(it=>it.materialId==='shoal-grass').anchor;
 const ray=new Ray(new Vector3(g.x,g.baseH+.5,g.z),new Vector3(0,-1,0));
 const tips=()=>pickLeaves(props,tile,tile.groups[g.id],ray);
 const [slot,tip]=[...tips()].sort(([,a],[,b])=>b.cy-a.cy)[0];
 const tear=()=>{
  const current=tips().get(slot),point=new Vector3(current.cx,current.cy,current.cz),target=tile.groups[g.id];
  grabBodies(sim,point,.075,{point,propGroup:target},true);
  assert.equal(props.beginGrab(point,.075,target,slot),1);
  const {st}=props.hand[0];
  props.moveGrab(point);
  if(!props.cuts.size)assert.ok(!st.torn);
  // Several roots share the same disc. Contact near a pin must not
  // catapult the adjacent, much lighter material point.
  for(let i=1;i<=20;i++){
   props.moveGrab(point.clone().add(new Vector3(0,.018*i,0)));
   for(const n of st.drape.nodes)assert.ok(n.p.distanceTo(n.last)<.09);
  }
  assert.ok(st.torn);
  props.endGrab();
  assert.ok(missingLeaf(tile,tile.ellipsoids[slot]));
  return tile.groups.at(-1);
 };
 pools.wetFocus={x:tip.cx,z:tip.cz};
 props.canopyWater(.04);
 assert.ok(loads.some(p=>p.wake&&p.jx<0));
 const fragment=tear();
 assert.ok(fragment.manual.falling);
 const start=fragment.x;
 loads.length=0;
 for(let i=0;i<30;i++){
  sea.time+=1/24;
  props.stepDynamic(1/24,land,sand);
 }
 assert.ok(fragment.x>start+.1&&fragment.x<start+.5);
 assert.ok(fragment.baseH>g.baseH&&fragment.baseH<0);
 assert.ok(loads.some(p=>p.wake&&p.jx<0));
 const budget={leafRenewal:0};
 props.ecology={marineBudget:budget};
 let nutrients=1;
 props.ecology.foodAt=()=>nutrients;
 const advance=(height=0,burial=0)=>{
  budget.leafRenewal+=.45;sea.height=()=>height;
  advanceShoots(props,land,{height:(x,z)=>land.height(x,z)+burial});
 };
 advance(-10);advance(0,.2);
 nutrients=.02;advance();nutrients=1;
 assert.ok(!tips().has(slot));
 advance();
 const fraction=bladeLength(tile.ellipsoids[slot]);
 assert.ok(fraction>.1&&fraction<.5);
 const length=e=>Math.hypot(e.ax,e.ay,e.az);
 close(length(tips().get(slot)),fraction*length(tip));
 const root=tile.ellipsoids[slot].grassRoot;
 assert.ok(props.rootedContacts([{drape:{nodes:[{last:new Vector3(...root),p:new Vector3(...root)}]}}],.04).length>0);
 props.tiles.clear();props.dynamicGroups.clear();
 props.cuts=new Map(JSON.parse(JSON.stringify([...props.cuts])));
 tile=props._loadTile(key,land,sand);
 close(length(tips().get(slot)),fraction*length(tip));
 const again=tear();
 assert.ok(again.mass<fragment.mass&&again.mass>0);
 const cuts=props.cuts.get(key).filter(c=>c.fringe);
 assert.equal(cuts.length,2);assert.ok(cuts[0].fringe.wound.replaced);
 advance();advance();advance();
 close(length(tips().get(slot)),length(tip));
});
