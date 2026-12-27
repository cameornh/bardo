import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Scene,Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {pickLeaves,missingLeaf} from '../src/asset-studio/island-shore/rhizomes.js';
import {displayedLobe} from '../src/asset-studio/island-shore/prop-contact.js';
import {pickAnimal,collectHand} from '../src/asset-studio/island-shore/animal-contact.js';
import {physicalGrip} from '../src/asset-studio/physical-hand.js';
import {grabBodies} from '../src/asset-studio/sphere-grip.js';

const down=new Vector3(0,-1,0);
const at=e=>new Vector3(e.cx,e.cy,e.cz);
const centre=st=>st.drape.nodes.reduce((p,n)=>p.add(n.p),new Vector3()).divideScalar(st.drape.nodes.length);
function beach(t,key){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const sand={version:0,offset:()=>0,height:(x,z)=>land.height(x,z)};
 const current=new Vector3(.12,0,.035),loads=[];
 const sea={time:0,height:()=>sea.seaLevel,seaLevel:0,flow:()=>current,pools:{get:()=>null,fluidLoad:p=>loads.push(p)}};
 const stones=sea.stones=new RollingStones(sea,sand.height,0,0);
 const palette=new Map([['live-sand-dollar',{density:2250}]]);
 const sim={shore:{stones},world:{gravity:new Vector3(0,-9.81,0),propagateModifiedBodyPositionsToColliders(){}},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)},materialWorld:{palette},pondSea:sea};
 const props=new CoastalPropsView({scene:new Scene(),sea,uniforms:{},liveStudio:true,spectralOptics:true,islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 sim.shore.props=props;
 props.land=land;
 const tile=props._loadTile(key,land,sand);
 function reload(){
  props.tiles.clear();props.dynamicGroups.clear();
  props.cuts=new Map(JSON.parse(JSON.stringify([...props.cuts])));
  for(const [id,p] of [...props.settledEdits])props.settledEdits.set(id,JSON.parse(JSON.stringify(p)));
  return props._loadTile(key,land,sand);
 }
 function step(n=1){
  for(let i=0;i<n;i++){
   sea.time+=1/24;
   props.stepDynamic(1/24,land,sand);stones.advance(1/24);
  }
 }
 function grab(point,radius,target,bounded,slot){
  const hit={point,propGroup:target};
  (bounded?physicalGrip:grabBodies)(sim,point,radius,hit,true);
  const grip=sim.sphereGrip;
  assert.equal(props.beginGrab(point,radius,target,slot),1);
  const st=props.hand[0].st;
  if(bounded){
   grip.mass=st.g.mass;
   grip.carrier={position:point.clone(),velocity:new Vector3()};
  }
  return {st,lift(distance,n=24){
   for(let i=1;i<=n;i++){
    const p=point.clone().addScaledVector(down,-distance*i/n);
    grip.carrier?.position.copy(p);
    grip.strandForce?.(new Vector3(),grip.carrier,1/90);
    props.moveGrab(p);
   }
  }};
 }
 return {props,sim,land,sand,tile,current,loads,sea,stones,step,grab,reload};
}

for(const bounded of [false,true])test('one long shoal blade leaves the runner and drifts through a second grip and reload, '+(bounded?'physical hand':'direct drag'),t=>{
 const {props,tile,sim,grab,step,reload}=beach(t,'-3,-6');
 const g=tile.items.find(it=>it.materialId==='shoal-grass').anchor;
 const leaves=pickLeaves(props,tile,g,new Ray(new Vector3(g.x,g.baseH+.5,g.z),down));
 assert.ok(leaves.size>50);
 const tip=[...leaves.values()].sort((a,b)=>b.cy-a.cy)[0];
 // On the first click picking can run before the simulation starts.
 if(!bounded)props.view.activePhysics=null;
 const hit=props.pick(new Ray(at(tip).addScaledVector(down,-.012),down),null,true);
 props.view.activePhysics=sim;
 assert.equal(hit.propGroup,g);
 assert.ok(hit.propSlot!=null);
 const {st,lift}=grab(hit.point,.18,g,bounded,hit.propSlot);
 assert.ok(st.g.leaf);
 assert.equal(st.g.indices.length,3);
 assert.equal(g.indices.filter(i=>missingLeaf(tile,tile.ellipsoids[i])).length,3);
 assert.ok(missingLeaf(tile,tile.ellipsoids[hit.propSlot]));
 lift(.27);
 assert.ok(st.torn);
 const start=centre(st);
 props.endGrab();
 const loose=tile.groups.at(-1);
 assert.equal(loose.mass,st.g.mass);
 assert.equal(tile.plucked.size,1);
 assert.ok(centre(loose.manual).distanceTo(start)<1e-8);
 step(20);
 const moved=centre(loose.manual);
 assert.ok(moved.x>start.x+.04&&moved.y>start.y+.01);
 const again=grab(at(loose.manual.drape.pieces[1].e),.035,loose,bounded);
 again.lift(.09);
 const lifted=centre(again.st);
 props.endGrab();
 assert.ok(centre(again.st).distanceTo(lifted)<1e-8);
 const back=reload(),restored=back.groups.at(-1).manual;
 assert.equal(back.plucked.size,1);
 assert.ok(centre(restored).distanceTo(lifted)<1e-7);
 step(6);
 assert.ok(centre(restored).x>lifted.x&&centre(restored).y>lifted.y);
});

test('a short touch leaves the holdfast intact, a quick pull beyond the stretched length frees the blade',t=>{
 const {props,tile,grab}=beach(t,'-3,-6');
 const g=tile.items.find(it=>it.materialId==='shoal-grass').anchor;
 const blades=pickLeaves(props,tile,g,new Ray(new Vector3(g.x,g.baseH+.5,g.z),down));
 const p=at([...blades.values()].sort((a,b)=>b.cy-a.cy)[0]);
 grab(p,.012,g,false);
 props.endGrab();
 assert.equal(tile.plucked.size,0);
 const {lift,st}=grab(p,.012,g,false);
 lift(.27,1);
 const end=st.drape.nodes.at(-1).p.clone();
 props.endGrab();
 assert.equal(tile.plucked.size,1);
 assert.ok(tile.groups.at(-1).manual.drape.nodes.at(-1).p.distanceTo(end)<1e-8);
});

for(const id of ['live-sand-dollar','sand-dollar'])test(id+' settles from the actual release point each time, even in a crowded bed',t=>{
 const {props,sea,land,sand,stones,tile,grab,step,reload}=beach(t,id==='sand-dollar'?'-1,-5':'-3,-5');
 const group=tile.items.find(it=>it.materialId===id).anchor;
 // Submerge the stranded test under a rising tide.
 if(group.baseH>0)sea.seaLevel=.9;
 function pos(tile,g){
  props.grainPose(g,tile,land,sand);
  return at(displayedLobe(tile.ellipsoids[g.indices[0]],{}));
 }
 let owner=tile,g=group;
 for(let pass=0;pass<2;pass++){
  const p=pos(owner,g);
  const {st,lift}=grab(p,.22,g,pass===0);
  assert.equal(st.g,g);
  assert.equal(props.dynamicGroups.size,1);
  lift(.36);
  const start=pos(owner,g);
  assert.ok(Math.abs(start.y-p.y-.36)<1e-5);
  props.endGrab();
  assert.ok(pos(owner,g).distanceTo(start)<1e-6);
  assert.ok(!st.supported);
  step(6);
  const after=pos(owner,g);
  assert.ok(after.y<start.y-.005&&after.y>start.y-.2);
  assert.ok(after.x>start.x);
  if(!pass){
   const vy=stones.body(g)?.vy??st.vy;
   owner=reload();g=owner.groups[g.id];
   assert.ok(pos(owner,g).distanceTo(after)<1e-5);
   assert.equal(stones.body(g)?.vy??g.manual.vy,vy);
   step(1);
   assert.ok(pos(owner,g).y<after.y);
  }
  step(140);
  assert.ok(pos(owner,g).y<start.y-.23);
 }
});

test('buoyancy and drag depend on immersion and density, with the opposite impulse in the water',t=>{
 const {props,tile,grab,step,loads,sim,current,sea}=beach(t,'-3,-5');
 const g=tile.items.find(it=>it.materialId==='live-sand-dollar').anchor;
 const mat=sim.materialWorld.palette.get('live-sand-dollar');
 const {st,lift}=grab(at(tile.ellipsoids[g.indices[0]]),.04,g,true);
 lift(.22);props.endGrab();
 current.setScalar(0);mat.density=1000;
 const start=st.dy;
 step(12);
 assert.ok(Math.abs(st.dy-start)<1e-8);
 mat.density=800;current.x=.25;
 loads.length=0;
 step();
 assert.ok(st.dy>start&&st.vx>0);
 const sum=k=>loads.reduce((a,l)=>a+l[k],0);
 assert.ok(Math.abs(sum('jx')+g.mass*st.vx)<1e-9);
 assert.ok(Math.abs(sum('jy')+g.mass*(st.vy+9.81/24))<1e-9);
 sea.seaLevel=-2;loads.length=0;
 const vx=st.vx,vy=st.vy;
 step();
 assert.equal(loads.length,0);
 assert.equal(st.vx,vx);
 assert.ok(Math.abs(st.vy-vy+9.81/24)<1e-9);
});

test('two overlapping plucked blades stay separate when only one is pinched',t=>{
 const {props,tile,grab,step}=beach(t,'-3,-6');
 const g=tile.items.find(it=>it.materialId==='shoal-grass').anchor;
 const ray=new Ray(new Vector3(g.x,g.baseH+.5,g.z),down);
 function pluck(neighbor){
  const tips=[...pickLeaves(props,tile,g,ray)].sort((a,b)=>b[1].cy-a[1].cy);
  if(neighbor)tips.sort((a,b)=>at(a[1]).distanceTo(neighbor)-at(b[1]).distanceTo(neighbor));
  const [slot,e]=tips[0];
  grab(at(e),.02,g,false,slot).lift(.27);
  props.endGrab();
  return {point:at(e),body:tile.groups.at(-1).manual};
 }
 const {point,body:a}=pluck(),{body:b}=pluck(point);
 step();
 const start=centre(b);
 assert.ok(start.distanceTo(centre(a))<a.g.r+b.g.r);
 const {lift}=grab(at(a.drape.pieces[1].e),.05,a.g,true);
 assert.ok(!b.held);
 assert.equal(props.links.length,0);
 lift(.12);
 props.endGrab();
 assert.ok(centre(b).distanceTo(start)<1e-8);
 step();
 assert.ok(b.falling&&a.falling);
 assert.equal(tile.plucked.size,2);
});

test('a compound find keeps its own submerged weight across many overlapping lobes',t=>{
 const {props,tile,sim,current,loads,step,grab}=beach(t,'-3,-6');
 const g=tile.items.find(it=>it.materialId==='live-sea-star').anchor;
 assert.ok(g.indices.length>10);
 sim.materialWorld.palette.set('live-sea-star',{density:1000});
 current.setScalar(0);
 const {st,lift}=grab(at(tile.ellipsoids[g.indices[0]]),.12,g,false);
 lift(.28);props.endGrab();
 const start=st.dy;
 step(6);
 assert.ok(Math.abs(st.dy-start)<1e-8);
 assert.ok(Math.abs(loads.reduce((p,l)=>p+l.jy,0)+g.mass*9.81*6/24)<1e-8);
 current.z=.2;
 step(3);
 assert.ok(st.dz>0&&st.vz>0);
});

test('a direct grab in a school takes the fish under the pointer, a volume scoop can reach both',()=>{
 const fish={speciesId:'pinfish',emerged:true,alive:true,x:0,y:-.5,z:0,yaw:0,len:.12,width:.04,height:.05};
 const neighbor={...fish,z:.055};
 const sim={habitatTravel:true,agents:[neighbor,fish],sectorRecords:new Map()};
 const hit=pickAnimal(sim,new Ray(new Vector3(0,0,0),down),null,2);
 assert.equal(hit.animal,fish);
 const hand=[];
 collectHand(sim,hit.point,.12,hand,hit.animal);
 assert.equal(hand.length,1);
 assert.equal(hand[0].animal,fish);
 assert.ok(!neighbor.carried);
 fish.carried=false;
 const scoop=[];
 collectHand(sim,hit.point,.12,scoop);
 assert.equal(scoop.length,2);
});
