import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Ray,Vector3} from 'three';
import {looseDepth} from '../src/asset-studio/tidal-landforms.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup,barrierCell} from '../src/asset-studio/barrier-geology.js';
import {regionalProfile} from '../src/asset-studio/coastal-morphology.js';
import {district,fillSurface,moundView,sitesNear} from '../src/asset-studio/island-shore/mound-survey.js';
import {drawHuts,hutPlan,hutStock,pickHut,sweepHuts} from '../src/asset-studio/island-shore/mound-huts.js';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {CELL} from '../src/asset-studio/ground-tools.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {repose} from '../src/asset-studio/wind-sand.js';
import {StudioWalk} from '../src/asset-studio/walk.js';

const beach=seed=>new Wetland(seed,undefined,null,1,initialRunup);
const sand=seedLibrary().materials.find(m=>m.id==='sand');
function visit(land){
 const [x,,z]=moundView(land).target;
 return sitesNear(land,x,z,230);
}
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);

test('rare mound sites have nearby companions but singles survive, with dry setbacks from inlets',()=>{
 let count=0,alone=0,triple=0,km=0,total=0;
 for(let seed=0;seed<512;seed++){
  const profile=regionalProfile(seed),span=profile[3]*2.7;
  for(let i=-32;i<32;i++){
   km+=span/1000;
   const sites=district(profile,i);
   if(!sites.length)continue;
   count++;total+=sites.length;
   if(sites.length===1)alone++;
   if(sites.length===3)triple++;
   for(const s of sites){
    assert.ok(s.a>barrierCell(s.a,profile[3]).inlet+72&&s.a<(i+1)*span-72);
    if(s.side)assert.ok((s.a-sites[0].a)*s.side>=96&&Math.abs(s.a-sites[0].a)<=122);
    const width=2*(s.r+(s.h-.88)/.59)/.88,plan=hutPlan(s);
    assert.ok(width>80&&width<120&&s.h>=12.5&&s.h<=18.5);
    assert.ok(2*plan.length>21&&plan.length<s.r&&plan.depth<s.r);
    assert.ok(s.b-s.r-s.h/.59>=12.99);
   }
  }
 }
 assert.ok(km/count>7&&km/count<11);
 assert.ok(alone/count>.15&&alone/count<.30&&triple/count>.22);
 assert.ok((total-alone)/total>.82);
});

test('the fill is a stable graded surface, added once above existing strata, with an open approach',()=>{
 for(const seed of [2187,10,17,33]){
  const land=beach(seed),sites=visit(land);
  for(const site of sites){
   const {x,z,h,r,a,b,hand}=site;
   close(land.height(x,z),h);close(land.faunaHeight(x,z),h,2e-6);
   const cap=land.coreAt(x,z)[0];
   assert.equal(cap.name,'Mound sand');assert.ok(cap.thickness>6);
   close(looseDepth(land.sedimentAt(x,z)),cap.thickness);
   assert.equal(land.environment(x,z).duneCover,0);
   assert.ok(land.shoreDistance(x,z)>35&&land.shoreDistance(x,z)<103);
   const height=(u,v)=>fillSurface(land.coastProfile,a+u*hand,b-v);
   const limit=repose(sand);
   for(let j=-58;j<=58;j++)for(let i=-68;i<=68;i++){
    const y=height(i,j);
    if(y<.1)continue;
    const dx=(height(i+.001,j)-height(i-.001,j))*500;
    const dz=(height(i,j+.001)-height(i,j-.001))*500;
    assert.ok(Math.hypot(dx,dz)<limit);
   }
   const ramp=t=>height(.86*t,r+.51*t);
   assert.ok(ramp(36)<h-7&&ramp(36)>h-11);
   for(let t=1;t<=36;t++)assert.ok(ramp(t)<=ramp(t-1)&&ramp(t-1)-ramp(t)<.32);
  }
 }
});

test('the survey survives travel, a fresh worker and changing storm history without replacing sand edits',()=>{
 const land=beach(2187),site=visit(land)[0],{x,z,h}=site;
 const bed=new SandTerrain(land,sand);
 const u=Math.round(x/CELL)*CELL,v=Math.round(z/CELL)*CELL;
 const cut=bed.extract(u,v,.34,(a,b)=>bed.height(a,b));
 close(bed.height(u,v),h-.34);
 for(let k=-90;k<90;k++)district(land.coastProfile,k);
 land.setBarrierRunup(3.75);
 close(bed.height(u,v),h-.34);
 assert.deepEqual(visit(land)[0],site);
 const worker=beach(2187);
 worker.setBarrierRunup(3.75);
 assert.deepEqual(moundView(worker),moundView(land));
 assert.deepEqual(visit(worker),visit(land));
 bed.deposit(u,v,cut.volume);
 close(bed.height(u,v),h);
 const old=new Wetland(2187,undefined,null,1);
 assert.equal(moundView(old),undefined);assert.ok(old.height(x,z)<6);
 assert.equal(sitesNear(old,x,z,2000).length,0);
 assert.equal(moundView(new Wetland(2187)),undefined);
 assert.equal(visit(land).length,1);assert.equal(visit(beach(10)).length,3);
});

test('round and ridged huts hold their silhouette across detail levels and their stock stays finite',()=>{
 const land=beach(10),sites=visit(land);
 assert.deepEqual(new Set(sites.map(s=>hutPlan(s).round)),new Set([true,false]));
 for(const s of sites){
  const parts=hutStock(s),distant=hutStock(s,true);
  assert.ok(parts.length>4*distant.length&&distant.length>200);
  const peak=rows=>Math.max(...rows.map(e=>e.cy));
  close(peak(parts),peak(distant),.55);
  assert.ok(peak(parts)>s.h+10);
  for(const e of parts.concat(distant)){
   const matrix=new Matrix4().set(e.ax,e.bx,e.nx,e.cx,e.ay,e.by,e.ny,e.cy,e.az,e.bz,e.nz,e.cz,0,0,0,1);
   assert.ok(Math.abs(matrix.determinant())>1e-8&&Number.isFinite(e.cx+e.cy+e.cz));
  }
 }
 const rows=[];
 drawHuts(land,{x:sites[0].x,y:32,z:sites[0].z},rows);
 assert.equal(new Set(rows.map(r=>r.anchor)).size,3);
 assert.ok(rows.every(e=>e.rough>0&&e.r>0&&e.g>0&&e.b>0));
});

function frame(site){
 const {angle,depth}=hutPlan(site);
 const point=(x,y,z)=>new Vector3(x,y,z).applyAxisAngle(new Vector3(0,1,0),-angle).add(new Vector3(site.x,site.h,site.z));
 const direction=point(0,0,1).sub(point(0,0,0)).normalize();
 return {point,direction,depth,angle};
}

test('a person can enter either form, walls and pillars stop travel, even before the first render',()=>{
 const land=beach(10);
 for(const s of visit(land)){
  const {point,direction,depth,angle}=frame(s);
  const start=point(0,1.62,-depth-3),end=point(0,1.62,-depth+4);
  assert.equal(sweepHuts(land,start,end,1.62,1.7,.118),false);
  const eye=point(4,1.62,-depth-3),wall=point(4,1.62,-depth+4);
  const hit=pickHut(land,new Ray(eye,direction));
  assert.ok(hit.distance>3&&hit.distance<6&&hit.normal.dot(direction)<0);
  assert.ok(['wood','palm-thatch'].includes(hit.materialId));
  assert.ok(sweepHuts(land,eye,wall,1.62,1.7,.118));
  assert.ok(eye.distanceTo(wall)<hit.distance);
  const post=point(0,1.62,0);
  if(hutPlan(s).round)assert.equal(sweepHuts(land,post,point(0,1.62,1),1.62,1.7,.118),false);
  const rafters=pickHut(land,new Ray(point(2,1.62,3),new Vector3(0,1,0)));
  assert.ok(rafters.distance>2&&rafters.distance<19);
  const position=eye.clone();
  const walk=new StudioWalk({garden:{land},islandShore:{},sand:land,camera:{position},controls:{target:new Vector3()}});
  walk.aim=()=>{};
  walk.angle.y=Math.PI-angle;
  for(let k=0;k<5;k++)walk.step(.075,new Set(['KeyW','FastTravel']));
  assert.ok(position.distanceTo(eye)>3&&position.distanceTo(eye)<hit.distance);
  position.copy(start);
  for(let k=0;k<5;k++)walk.step(.075,new Set(['KeyW','FastTravel']));
  assert.ok(position.distanceTo(start)>7);
 }
});

test('the loose-body solver sees the same fixed roof, wall and open door in an empty sector',()=>{
 const land=beach(2187),s=visit(land)[0];
 const {point,direction,depth}=frame(s);
 const props={land,view:{garden:{fauna:{sim:{agents:[],sectorRecords:new Map()}}}}};
 const contacts=animalContacts(props,{},.16);
 function shot(p,axis){
  const body={px:p.x,pz:p.z,floor:s.h,lift:p.y-s.h-.05,radius:.05,thickness:.10,invMass:10,
   vx:50*axis.x,vy:50*axis.y,vz:50*axis.z};
  const dt=contacts.sweep(body,.16),velocity=new Vector3(body.vx,body.vy,body.vz);
  assert.ok(velocity.length()<=50.00001);
  return {remaining:dt,forward:velocity.dot(axis)};
 }
 const wall=shot(point(4,1.36,-depth-3),direction);
 assert.ok(wall.remaining<.16&&wall.forward<15);
 const door=shot(point(0,1.36,-depth-3),direction);
 close(door.remaining,.16);close(door.forward,50);
 const plan=hutPlan(s);
 const roof=shot(point(2,plan.eave+plan.rise+3,2),new Vector3(0,-1,0));
 assert.ok(roof.remaining<.16&&roof.forward<35);
});
