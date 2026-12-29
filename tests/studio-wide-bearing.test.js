import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {SwashBodies,makeBody} from '../src/asset-studio/island-shore/rigid-swash.js';
import {bindCase,caseFootprint} from '../src/asset-studio/island-shore/case-contact.js';
import {startBearing} from '../src/asset-studio/island-shore/case-bearing.js';
import {SandBearing} from '../src/asset-studio/island-shore/sand-bearing.js';

const near=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
function bed(head,thickness=.04){
 const terrain={height:()=>0,base:{landscape:{
  sedimentAt:(x,z)=>({d:x,sheet:0,shoal:thickness,cut:0}),aquiferHead:head
 }}};
 const sea={seaLevel:0,height:()=>0,flow:()=>({x:0,y:0,z:0})};
 const soil=new SandBearing({groundMaterial:{density:1600,porosity:.4,friction:.6},sandTerrain:terrain,pondSea:sea});
 const motion=new SwashBodies(),local=new Set();
 motion.soil=soil;
 function step(hz=24,changed=false){
  soil.advance(1/hz);
  motion.advance(local,sea,terrain.height,1/hz,changed);
 }
 return {motion,local,step,soil,terrain};
}

// Known lever arms. A small raised boss at the pivot can reach the bed
// after either end goes down. Duplicating lobes must not add capacity.
function bridge({scale=1,duplicate=false}={}){
 const x=.125*scale,z=.065*scale,t=.04*scale;
 const g={x:0,z:0,baseH:0,grain:{length:.32*scale,thickness:t,relativeDensity:2.6,slopeX:0,slopeZ:0,ux:1,uz:0}};
 const lobe=(x,z,r)=>({cx:x,cy:t/2,cz:z,ax:r,ay:0,az:0,bx:0,by:r,bz:0,nx:0,ny:0,nz:r});
 const rows=[lobe(0,0,t/4),...[-x,x].flatMap(a=>[-z,z].map(b=>lobe(a,b,t/2)))];
 const s=makeBody(g,0,0,'0');
 bindCase(s,g,duplicate?rows.concat(rows):rows);
 return s;
}

function settle(head,hz,options){
 const {step,local,soil}=bed(head);
 const s=bridge(options);
 local.add(s);
 const start=caseFootprint(s).height;
 for(let i=0;i<3*hz;i++){
  step(hz);
  const pose=caseFootprint(s);
  const dy=s.floor+s.lift+pose.height-start;
  const v2=s.vx**2+s.vz**2+s.vy**2+(s.sinkSpeed||0)**2;
  const w2=s.wx**2+s.wy**2+s.wz**2;
  assert.ok(9.81*dy+.5*v2+.2*s.radius**2*w2<1e-7);
  assert.ok(s.embed<=.04+1e-8);
 }
 const points=caseFootprint(s).points;
 const area=1/(s.invMass*1000*s.relativeDensity*s.thickness);
 const volume=area*points.reduce((sum,p)=>sum+p.area*Math.min(s.thickness,Math.max(0,s.embed-p.gap)),0);
 const rim=soil.displaced.get(s);
 near(rim?.volume??0,volume,1e-7);
 near(soil.pressure(0,0),0);
 return {s,rim,angle:2*Math.asin(s.rotation.z),height:s.floor+caseFootprint(s).height-start};
}

test('one edge bears while its opposite sinks, with mirrored, scale, step and overlapping patch controls',()=>{
 const right=x=>x>0?.28:0;
 const a=settle(right,24),b=settle(x=>right(-x),24);
 near(a.s.embed,.04);
 near(a.height,-.02,.0001);
 near(a.angle,-Math.asin(.04/.25),.0002);
 near(a.angle,-b.angle,.0001);
 near(a.angle,settle(right,96).angle,.0001);
 near(a.angle,settle(right,24,{duplicate:true}).angle);
 near(settle(right,24,{scale:1.5}).angle,-Math.asin(.04/.375),.0002);
 assert.ok(a.rim.x>.11&&b.rim.x<-.11);
 const firm=settle(()=>0,24),soft=settle(()=>.28,24);
 near(firm.angle,0);near(firm.height,0);
 near(soft.angle,0);near(soft.height,-.04);
});

test('an upward contact correction returns displaced sediment before the next step',()=>{
 const {step,local,soil,terrain}=bed(x=>x>0?.28:0);
 const s=bridge();
 local.add(s);
 for(let i=0;i<72;i++)step();
 const seat=startBearing(s,caseFootprint(s),soil,terrain.height,1/24);
 const v=soil.displaced.get(s).volume;
 s.lift=.01;
 soil.reseat(s,seat);
 near(s.embed,.03);
 near(s.lift,0);
 const rim=soil.displaced.get(s);
 assert.ok(rim.volume>0&&rim.volume<v&&rim.x>.11);
 s.lift=.04;
 soil.reseat(s,seat);
 near(s.embed,0);
 near(s.lift,.01);
 assert.equal(soil.displaced.has(s),false);
});

test('a centred stack loads the four supports and leaves the space between them lightly stressed',()=>{
 for(const reversed of [false,true]){
  const {step,local,motion,soil}=bed(()=>0,.4);
  const base=bridge(),top=bridge();
  top.lift=top.thickness;
  local.add(base);step();
  near(soil.pressure(.125,.065),0);
  if(reversed)local.delete(base);
  local.add(top);local.add(base);
  step();
  const edge=soil.pressure(.125,.065),middle=soil.pressure(0,0);
  const tau=soil.column(0,0,0,0).tau;
  const load=motion.bearingLoads.get(base);
  near(load.force,9.81/top.invMass);
  near([...load.pads.values()].reduce((total,p)=>total+p.force,0),2*load.force);
  near(edge,soil.pressure(-.125,-.065));
  assert.ok(edge>2*middle&&middle>0);
  for(let i=0;i<24;i++)step();
  near(soil.pressure(.125,.065),edge*Math.exp(-1/tau),.1);
  near(base.embed,0);near(top.lift,top.thickness);
  local.delete(top);step();
  const before=soil.pressure(.125,.065);
  local.add(top);step();
  near(soil.pressure(.125,.065),before*Math.exp(-1/(24*tau))+edge,.1);
 }
});

test('excavating one edge removes its support even when the central elevation stays fixed',()=>{
 for(const side of [1,-1]){
  const {local,step,terrain}=bed(()=>0,.4);
  const s=bridge();
  local.add(s);
  for(let i=0;i<12;i++)step();
  near(s.rotation.z,0);
  terrain.height=x=>side*x>.06?-.02:0;
  step(24,true);
  for(let i=0;i<48;i++)step();
  near(2*Math.asin(s.rotation.z),-side*Math.asin(.02/.25),.002);
  near(s.floor+caseFootprint(s).height,-.01+.5*s.thickness,.0005);
  near(s.sinkSpeed,0);
 }
});

test('static friction holds a settled case on a grade and a steeper grade overcomes it',()=>{
 for(const slope of [.06,.6]){
  const {local,step,terrain}=bed(()=>-1);
  const s=bridge();
  local.add(s);
  terrain.height=x=>3+slope*x; // Keep the entire slide above the water.
  for(let i=0;i<24;i++)step();
  const x=s.px;
  for(let i=0;i<72;i++)step();
  if(slope<.1){
   near(s.px,x,1e-8);
   near(2*Math.asin(s.rotation.z),Math.atan(slope),.0001);
   assert.equal(s.awake,false);
  }else assert.ok(s.px<x-.1);
 }
});

test('a supported tip can still hit a neighbour between two clear poses',()=>{
 for(const sign of [-1,0,1]){
  const {local,step,motion}=bed(()=>0,.4);
  const r=.00065,arm=.08;
  const piece=(length,thickness)=>({x:0,z:0,baseH:0,
   grain:{length,thickness,relativeDensity:2.6,slopeX:0,slopeZ:0,ux:1,uz:0}});
  const g=piece(.16,.01),s=makeBody(g,0,0,'0'),b=makeBody(piece(r/.45,2*r),0,0,'0');
  bindCase(s,g,[0,arm].map(cx=>({cx,cy:r,cz:0,ax:r,ay:0,az:0,bx:0,by:r,bz:0,nx:0,ny:0,nz:r})));
  s.rotation.setFromAxisAngle({x:0,y:1,z:0},-.025*(sign||1));
  s.wy=sign*5;b.px=arm;
  local.add(s);local.add(b);
  let trace;
  motion.observeContacts=t=>{trace=t;};
  step(100);
  assert.equal(trace.steps,1);
  if(sign){
   assert.equal(trace.patches,1);
   assert.ok(arm*Math.abs(2*s.rotation.y*s.rotation.w)>2*r);
   assert.ok(b.vz*sign<-.3);
  }else{
   assert.equal(trace.patches,0);near(b.vz,0);
  }
 }
});

test('a generated hobbleshell settles differently on mirrored deposits and stays at rest',()=>{
 const land=new Wetland(2187);
 const tile=coastalPropsForTile(land,-1,-3,null,true,true,true);
 const g=tile.groups.find(g=>g.emptyShell);
 const rows=g.indices.map(i=>tile.ellipsoids[i]);
 const results=[];
 for(const side of [-1,1]){
  const {step,local,soil}=bed(x=>(x-g.x)*side>0?.28:0);
  const s=makeBody(g,0,0,'-1,-3');
  bindCase(s,g,rows);
  local.add(s);
  const shape=caseFootprint(s);
  assert.ok(shape.points.length>2&&shape.points.length<rows.length);
  near(shape.points.reduce((v,p)=>v+p.area,0),1);
  for(let i=0;i<96;i++)step();
  const rim=soil.displaced.get(s);
  assert.ok((rim.x-s.px)*side>0);
  assert.ok(rim.volume>0&&rim.volume<=1/(1000*s.invMass*s.relativeDensity));
  near(s.rotation.length(),1);near(s.sinkSpeed,0,.0001);
  const q=s.rotation.clone(),y=s.floor;
  for(let i=0;i<48;i++)step();
  near(q.angleTo(s.rotation),0,.00001);near(s.floor,y);
  results.push(q);
  soil.release(s);
  assert.equal(soil.displaced.size,0);
 }
 assert.ok(results[0].angleTo(results[1])>.1);
});
