import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V,Quaternion} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {makeBody,collide} from '../src/asset-studio/island-shore/rigid-swash.js';
import {bindCase,sweepCases,rememberStart} from '../src/asset-studio/island-shore/case-contact.js';
import {trackRoof} from '../src/asset-studio/shelter-geometry.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';

const near=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
function ball(r){
 return {radius:r,thickness:2*r,invMass:1,wx:0,wy:0,wz:0,rotation:new Quaternion(),
  px:0,pz:0,lift:1,floor:0,vx:0,vy:0,vz:0,slopeX:0,slopeZ:0};
}
const vec=(e,c)=>new V(e[c+'x'],e[c+'y'],e[c+'z']);
const land=new Wetland(2187);
const tile=coastalPropsForTile(land,-1,-3,null,true,true,true);
const g=tile.groups.find(g=>g.emptyShell);
test('a narrow tip passes a generated shell lip, reaches the recessed seat and withdraws',()=>{
 const shell=makeBody(g,0,0,'-1,-3');
 trackRoof(shell,tile,g);
 const {base,rim,radius}=g.openings[0],cap=tile.ellipsoids[base];
 const center=vec(cap,'c').sub(new V(g.x,g.baseH,g.z));
 const lip=vec(tile.ellipsoids[rim[0]],'c').lerp(vec(tile.ellipsoids[rim[1]],'c'),.5).sub(new V(g.x,g.baseH,g.z));
 const out=lip.clone().sub(center).normalize(),height=lip.distanceTo(center);
 const cast=(r,start,v,offset=0)=>{
  const lateral=vec(cap,'a').normalize();
  return sweepCases(ball(r),shell,center.clone().addScaledVector(out,start).addScaledVector(lateral,offset).add(new V(0,-r,0)),out.clone().multiplyScalar(v),1);
 };
 const r=radius*.21;
 const thin=cast(r,.24,-.3),wide=cast(radius*1.21,.24,-.3);
 assert.ok(thin&&wide);
 near(.24-.3*thin.time,r+vec(cap,'n').length());
 assert.ok(.24-.3*wide.time>height);
 assert.ok(cast(r,.24,-.3,radius*1.21).time<thin.time);
 assert.equal(cast(r,height*.55,.2),undefined);
});

test('two generated cases catch under a sideways pull and slide clear after withdrawal',()=>{
 const a=makeBody(g,0,0,'a'),b=makeBody(g,0,0,'b');
 trackRoof(a,tile,g);trackRoof(b,tile,g);
 const cap=tile.ellipsoids[g.openings[0].base];
 const tangent=vec(cap,'a').normalize(),out=vec(cap,'n').normalize();
 // Place the leading spine of the second fit 3 mm short of the first
 // axial obstruction. The two enclosing spheres already overlap.
 b.rotation.setFromAxisAngle(tangent,3.78);
 const nested=new V(.04514139,.02500666,-.11323222);
 assert.ok(nested.length()<a.radius+b.radius);
 const catchSide=sweepCases(b,a,nested,tangent,.06);
 assert.ok(catchSide.time>.014&&catchSide.time<.017);
 assert.equal(sweepCases(b,a,nested,out,.08),undefined);
 const clear=nested.clone().addScaledVector(out,.08);
 assert.equal(sweepCases(b,a,clear,tangent,.06),undefined);
 const insert=sweepCases(b,a,clear,out.clone().negate(),.12);
 near(insert.time,.083,2e-6);
 // Run the same pull through the rigid solver, with both cases free.
 Object.assign(a,{floor:0,lift:1,px:0,pz:0});
 Object.assign(b,{floor:0,lift:1+nested.y,px:nested.x,pz:nested.z,vx:tangent.x,vy:tangent.y,vz:tangent.z});
 rememberStart(a);rememberStart(b);
 b.px+=b.vx*.04;b.lift+=b.vy*.04;b.pz+=b.vz*.04;
 collide(a,b,null,null,.04);
 assert.ok(Math.hypot(a.vx,a.vy,a.vz)>.01);
 near(a.vx+b.vx,tangent.x);near(a.vy+b.vy,tangent.y);near(a.vz+b.vz,tangent.z);
});

function hook(scale){
 const s=ball(.065*scale);
 const lobe=(x,y,dx,dy)=>({cx:x*scale,cy:y*scale,cz:0,ax:dx*scale,ay:0,az:0,
  bx:0,by:dy*scale,bz:0,nx:0,ny:0,nz:.007*scale});
 bindCase(s,{x:0,z:0,baseH:0},[lobe(-.043,0,.007,.058),lobe(0,.05,.05,.008),lobe(.038,.033,.01,.022)]);
 return s;
}
test('a return catches under a hook at two scales and clears after turning the hook',()=>{
 for(const k of [.22,1]){
  const a=hook(k),b=ball(.006*k);
  const probe=()=>sweepCases(b,a,new V(0,.015*k,0),new V(2*k,0,0),.1);
  const caught=probe();
  assert.ok(caught&&caught.time>.009&&caught.time<.02);
  a.rotation.setFromAxisAngle(new V(0,1,0),Math.PI/2);
  assert.equal(probe(),undefined);
 }
});
test('a fast glancing crossing transfers linear and angular impulse and dissipates energy',()=>{
 const a=hook(1),b=ball(.006);
 b.px=0;b.lift+=.015;b.vx=8;
 const energy=s=>(s.vx**2+s.vy**2+s.vz**2+.4*s.radius**2*(s.wx**2+s.wy**2+s.wz**2))/s.invMass;
 const before=energy(a)+energy(b);
 rememberStart(a);rememberStart(b);
 b.px+=.08;
 collide(a,b,null,null,.01);
 assert.ok(b.px<.08&&a.vx>0&&Math.abs(a.wz)>0);
 for(const [k,v] of [['vx',8],['vy',0],['vz',0]])near(a[k]+b[k],v);
 assert.ok(energy(a)+energy(b)<before);
});

test('a released beach case strikes an occupied spiny house in two orientations and misses off axis',()=>{
 const sim=new CoastalFaunaSim(2187);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 ecology.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,ecology});
 for(let i=0;i<5;i++)for(const band of ['gulf','bay'])sim.spawnSector(i,land,band);
 const resident=sim.agents.find(a=>a.hermit?.home&&!a.hermit.home.spiral);
 assert.ok(resident);
 sim.sectorRecords.clear();
 for(const yaw of [0,1.2])for(const miss of [true,false]){
  const a={...resident,x:0,y:resident.height*.5,z:0,yaw,bodyYaw:yaw,bed:0,
   emerged:true,alive:true,hidden:0,outOfHabitat:false,vx:0,vy:0,vz:0};
  sim.agents=[a];
  const surface=envelope(a,dimensions(a),land,null,true);
  assert.ok(surface.length>200);
  const peak=surface.reduce((p,q)=>p.center.y>q.center.y?p:q).center;
  const sea={height:()=>-2,flow:()=>({x:0,z:0})};
  const stones=new RollingStones(sea,()=>0,0,0);
  stones.motion.props={land,view:{islandShore:{},garden:{fauna:{sim}}}};
  const dx=peak.x+(miss?.6:0)-g.x,dy=peak.y+.12-g.baseH,dz=peak.z-g.z;
  const ellipsoids=tile.ellipsoids.map(e=>({...e,cx:e.cx+dx,cy:e.cy+dy,cz:e.cz+dz}));
  stones.release({g,tile:{...tile,ellipsoids},key:'-1,-3:'+g.id,dx,dy,dz,vx:0,vy:-3,vz:0,vPitch:0,vRoll:0});
  const s=stones.body(g);
  assert.ok(s.caseReach);
  for(let i=0;i<3;i++)stones.motion.advance(stones.local,sea,stones.bed,1/30,false);
  assert.equal(Math.hypot(a.vx,a.vy,a.vz)>0,!miss);
  assert.equal(Math.hypot(s.wx,s.wy,s.wz)>0,!miss);
 }
});
