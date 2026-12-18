import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Scene,Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalPropsView,wrackSize} from '../src/asset-studio/coastal-props.js';
import {BeachCordage,wrapLimit} from '../src/asset-studio/island-shore/cordage.js';
import {advancePhysicalGrip} from '../src/asset-studio/physical-hand.js';
import {BeachHands} from '../src/asset-studio/island-shore/hands.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';

const p=(x,y,z)=>new Vector3(x,y,z);
function scene(t,land={height:()=>0,shoreDistance:()=>5}){
 const sim={world:{gravity:p(0,-9.81,0)},matter:{parts:new Map(),groundHeight:(_,x,z)=>land.height(x,z)}};
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},activePhysics:sim},'');
 t.after(()=>props.dispose());
 props.land=land;
 const shore=sim.shore={sim,land,props},line=shore.cordage=new BeachCordage(shore);
 const hands=new BeachHands(sim,{props});
 const release=()=>{dropBodies(sim);props.endGrab();};
 function grab(q,target){
  const grip=sim.sphereGrip={target:q.clone(),radius:.04,bounded:true,mass:0,items:[],soft:[],packets:[],forceLimit:1650};
  assert.equal(props.beginGrab(q,.04,target),1);
  grip.mass=props.hand[0].st.g.mass;
  grip.carrier={position:q.clone(),velocity:p(0,0,0),move:q=>props.moveGrab(q)};
  return grip;
 }
 const step=(n=1)=>{
  for(let i=0;i<n;i++){
   for(let j=0;j<5;j++){
    hands.step(advancePhysicalGrip,1/120);
    line.step(1/120);
   }
   line.loads(1/24);props.stepDynamic(1/24,land);
  }
 };
 return {sim,hands,props,land,grab,release,line,step};
}
function rig(t){
 const s=scene(t),{props,line,grab,release,sim,step}=s;
 const tile={items:[],groups:[],ellipsoids:[]};
 function add(z,materialId,mass,r){
  const id=tile.groups.length;
  const g={id,baseH:0,x:0,z,mass,r:.51,indices:[id],itemIndices:[id],timber:materialId==='driftwood'};
  tile.groups.push(g);
  tile.items.push({x:0,y:r,z,materialId,anchor:g,r:.51});
  tile.ellipsoids.push({cx:0,cy:r,cz:z,ax:.48,ay:0,az:0,bx:0,by:0,bz:r,nx:0,ny:r,nz:0,anchor:g,boundR:.6,maxRange:30});
  return g;
 }
 props.tiles.set('0,0',tile);
 const leaf=add(-.5,'palmetto-frond',.074,.009),a=add(0,'driftwood',2,.034),b=add(.72,'driftwood',3,.038);
 grab(p(0,.01,-.5),leaf);
 assert.match(line.twist(release),/cord/);
 const c=line.cords[0];
 assert.equal(wrackSize(leaf),0);
 assert.equal(props.dynamicGroups.size,0);
 assert.equal(line.cords.length,1);
 assert.equal(sim.sphereGrip.cord.both,true);
 assert.match(line.twist(release),/Hold/);
 step(3);
 assert.match(line.wind(),/exposed/);
 sim.sphereGrip.target.set(0,.07,0);step(3);
 assert.match(line.wind(),/other tip/);
 assert.equal(c.wrap[0].st.g,a);
 sim.sphereGrip.target.set(0,.08,2);line.step(.02);
 assert.match(line.wind(),/exposed/);
 sim.sphereGrip.target.set(0,.08,.72);line.step(.02);
 assert.match(line.wind(),/Lift/);
 assert.equal(c.wrap[1].st.g,b);
 release();step(24);
 return {...s,c,a,b};
}
test('twist a real strandline fragment, consume the exact stock and keep it absent after tile eviction',t=>{
 const s=scene(t,new Wetland(2187)),{land,props,grab,line,release}=s;
 const {target}=props.strandView(land,land.transectViewpoints().beach.target,'cordage');
 const key=Math.floor(target[0]/18)+','+Math.floor(target[2]/18);
 const tile=props._loadTile(key,land,null);
 const q=p(...target);
 const g=tile.groups.find(o=>o.indices.some(i=>{const e=tile.ellipsoids[i];return q.distanceTo(p(e.cx,e.cy,e.cz))<.0001;}));
 assert.ok(g);
 grab(q,g);
 assert.match(line.twist(release),/cord/);
 assert.ok(line.cords[0].mass<g.mass&&line.cords[0].length>1);
 props.tiles.delete(key);
 assert.equal(wrackSize(props._loadTile(key,land,null).groups[g.id]),0);
});
test('slack stays unloaded, lifting one stick through the actual hand carries the other, unwrapping drops it',t=>{
 const {line,c,a,b,grab,release,step,hands}=rig(t);
 assert.equal(c.tension,0);
 assert.ok(b.manual.dy<.003);
 const grip=grab(p(.08,.035,0),a);
 for(let i=0;i<72;i++){grip.target.y+=.034;step();}
 step(24);
 assert.ok(c.wrap.every(Boolean));
 assert.ok(b.manual.dy>1,'follower height '+b.manual.dy);
 assert.ok(c.tension>20&&c.tension<45,'tension '+c.tension);
 hands.select(1);
 const tip=c.wrap[1].path[3].clone();
 const ray=new Ray(tip.clone().add(p(0,1,0)),p(0,-1,0));
 assert.ok(line.depth(ray,2,.002)<1.05);
 assert.ok(line.pinch(tip,.027));
 assert.match(line.undo(),/End free/);
 release();step(48);
 assert.ok(b.manual.dy<.01);
 assert.ok(a.manual.dy>1);
 assert.equal(b.manual.windings,0);
});
test('finite friction pays out turns under overload and eventually releases a trapped end',t=>{
 const {c,a,b,step}=rig(t);
 const before=c.wrap[0].length+c.wrap[1].length;
 a.manual.embedded=b.manual.embedded=true;
 a.manual.dy=2;
 a.manual.sleeping=b.manual.sleeping=true;
 c.wrap[0].st.tile.ellipsoids[a.id].cy+=2;
 step(1);
 assert.ok(c.wrap[0].length+c.wrap[1].length<before);
 step(24);
 assert.ok(c.wrap.some(w=>!w));
 assert.ok(c.p.every(q=>Number.isFinite(q.length())));
 assert.ok(wrapLimit(.32,2,3.5)>wrapLimit(.25,2,3.5));
});

test('take up slack by one circumference, reject another turn without slack, undo and re-wind',t=>{
 const {line,c,step}=rig(t);
 const w=c.wrap[0],initial=w.length;
 assert.ok(line.pinch(w.path[4],.027));
 assert.match(line.wind(),/another turn/);
 assert.ok(Math.abs(w.length-initial*1.5)<1e-7);
 step(2);
 assert.match(line.wind(),/Too little slack/);
 assert.equal(c.length,c.mass/.028);
 assert.match(line.undo(),/End free/);
 step(2);
 assert.match(line.wind(),/Lift/);
 assert.ok(c.wrap[0]&&c.wrap[1]);
});

test('a multi-blade harvest debits the local supply and keeps all usable fibre in the line',async t=>{
 const {CoastalEcologySim}=await import('../src/asset-studio/coastal-ecology.js');
 const {reserve,PATCH_COUNT}=await import('../src/asset-studio/coastal-food.js');
 const {props,sim,line,release}=scene(t);
 const eco=props.ecology=new CoastalEcologySim(),sector='gulf:0';
 const before=eco.resources.wrack,local=eco.foodAt('wrack',sector);
 const tile={groups:[],items:[],ellipsoids:[]};
 props.tiles.set('0,0',tile);props.hand=[];
 for(let id=0;id<2;id++){
  const g={id,x:0,z:0,baseH:0,itemIndices:[id],indices:[],mass:.10,wrackSector:sector,wrackRank:0};
  tile.groups.push(g);tile.items.push({materialId:'seagrass-wrack',anchor:g,x:0,y:0,z:0});
  const st=props._activateGroup('0,0',tile,g);
  props.hand.push({st,size:1});
 }
 sim.sphereGrip={target:p(0,1,0),radius:.1,items:[],soft:[],packets:[]};
 assert.match(line.twist(release),/cord/);
 const paid=.2*(1-reserve('wrack'))/19;
 assert.ok(Math.abs(local-eco.foodAt('wrack',sector)-paid)<1e-8);
 assert.ok(Math.abs(before-eco.resources.wrack-paid/PATCH_COUNT)<1e-8);
 assert.ok(Math.abs(line.cords[0].mass-.132)<1e-8);
 assert.ok(tile.groups.every(g=>!wrackSize(g,eco)));
 assert.equal(props.cuts.get('0,0').length,2);
});
