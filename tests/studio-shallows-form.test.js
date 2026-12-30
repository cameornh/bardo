import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V} from 'three';
import {fishHead,fishSection,fishPose,fishProfiles,drawCoastalFish,gulfFlounderProfile} from '../src/asset-studio/fish-form.js';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {birdMaterials} from '../src/asset-studio/organism-materials.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,stepBird} from '../src/asset-studio/shorebird-motion.js';
import {heron} from '../src/asset-studio/snowy-egret.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const same=(p,q)=>close(p.distanceTo(q),0);
const bez=([a,b,c,d],t)=>a*(1-t)**3+3*t*(1-t)*(b*(1-t)+c*t)+d*t**3;
const v=p=>new V().copy(p);
function fishParts(a,L,dist){
 const parts=[];
 drawCoastalFish(parts,a,L,1,dist,(out,x,y,z,i,j,k,u,w,h)=>{
  const row={pos:new V(x,y,z),axis:new V(i,j,k),across:new V(u,w,h)};
  out.push(row);
  return row;
 });
 return parts;
}

test('the Gulf flounder has matched fringes, a centered eye pair and just one upright pectoral',()=>{
 const p=gulfFlounderProfile;
 assert.deepEqual(p.fins.map(f=>f.name),['tail-up','tail-dn','dorsal-fin','anal-fin','pectoral']);
 const [left,right,dorsal,anal,fin]=p.fins;
 close(left.b,-right.b);
 assert.deepEqual(left.edge,right.edge);
 for(const t of Array.from({length:101},(_,i)=>i/100)){
  close(fishSection(p,t)[0],0);
  for(const key of ['root','edge'])close(bez(dorsal[key],t),-bez(anal[key],t));
  const u=dorsal.a+t*(dorsal.b-dorsal.a);
  assert.ok(bez(dorsal.root,t)<fishSection(p,u)[1]);
 }
 // The fan attaches by its narrow end. A broad root running along
 // the back would produce a dorsal fin, even if perfectly centered.
 const fanWidth=t=>bez(fin.edge,1-Math.sqrt(1-t))-bez(fin.root,1-Math.sqrt(1-t));
 assert.ok(fanWidth(.72)>3*fanWidth(0)&&fanWidth(.95)<fanWidth(.72));
 close(fanWidth(1),0);
 assert.ok(fin.rays>=10&&fin.rays<=12);
 for(const u of [fin.root[0],fin.edge[0]])assert.ok(fin.a<fishSection(p,u)[1]*p.ratio);
 const other=fishProfiles['southern-flounder'].fins;
 assert.ok(other.some(f=>f.side));
 assert.notEqual(other[2].a,other[3].a);
 for(const L of [.18,.43])for(const yaw of [0,1.63]){
  const a={x:3,y:.42,z:4,yaw,roll:.18,len:L,speciesId:'gulf-flounder',
   fishSpine:{nodes:[0,.004,-.016,.045].map(offset=>({offset:offset*L}))}};
  const saved=structuredClone(a),{at}=fishPose(a);
  const parts=fishParts(a,L,1),full=parts.find(r=>r.fish.name==='pectoral');
  const [l,r]=parts.filter(r=>r.fish.name==='eye').map(o=>o.pos);
  const height=Math.sqrt(fishSection(p,p.eye[0])[1]**2-.029**2)*p.ratio-.1*p.eye[2];
  same(l.clone().lerp(r,.5),v(at(p.eye[0],0,height)));
  close(l.distanceTo(r),L*.058);
  same(v(fishHead(a).lip),v(at(0)));
  const u=(fin.root[0]+fin.edge[0])/2;
  const root=full.pos.clone().sub(full.axis).addScaledVector(full.across,(u-fin.c)/fin.w);
  same(root,v(at(u,0,fin.a)));
  same(full.axis,v(at(u,0,(fin.b-fin.a)/2)).sub(at(u)));
  close(full.axis.dot(full.across),0);
  assert.ok(fin.b>fishSection(p,u)[1]*p.ratio+.06);
  assert.deepEqual(full,fishParts(a,L,4).find(o=>o.fish.name==='pectoral'));
  assert.deepEqual(a,saved);
 }
});

const land={height:()=>0,climate:{dayOfYear:155}};
function newHeron(len){
 const a={speciesId:heron.id,guild:heron.guild,len,width:heron.width*len,height:heron.bodyHeight*len,
  wingSpan:heron.span*len,sizeScale:1,x:.26,y:(heron.legs+.38*heron.bodyHeight)*len,z:.2,
  bedY:0,yaw:.21,phase:.26};
 createBipedRig(a,land);initBird(a);
 return a;
}
const parts=(a,d=1)=>collectFaunaEllipsoids({agents:[a],seed:2187,land,shapedBeachBirds:true,birdMaterials},
 {x:a.x,y:a.y,z:a.z+d});
const center=e=>new V(e.cx,e.cy,e.cz);
const end=e=>center(e).add(new V(e.ax,e.ay,e.az));

test('the blue heron wears the shoulder color in its thin coverts and tracks its bill across poses and scales',()=>{
 for(const length of [1.03,1.29]){
  const a=newHeron(length);
  for(let i=0;i<12;i++)stepBird(a,1/60,{land},{heading:a.yaw,speed:0});
  const still=parts(a);
  assert.ok(billLandmarks(a).eye.y-a.y>.36*length);
  assert.ok(!still.some(e=>e.materialId===birdMaterials.feather&&e.r>1.26*e.g));
  const cinnamon=still.filter(e=>e.bird.frame[0]>1.26*e.bird.frame[1]);
  assert.equal(cinnamon.length,2);
  for(const e of cinnamon){
   assert.equal(e.bird.name,'covert');
   assert.ok(e.down&&e.thirdRatio*Math.hypot(e.sx,e.sy,e.sz)<.005*length);
  }
  for(const b of a.bipedRig.legs){
   const reach=Math.hypot(b.footX-b.hipX,b.footY-b.hipY,b.footZ-b.hipZ);
   assert.ok(reach>.9*(b.L1+b.L2)&&reach<=b.L1+b.L2);
  }
  Object.assign(a,{gazeYaw:.45,gazePitch:-.26,gazeWeight:.92,strikeY:.06});
  for(const depth of [0,.39,.81]){
   a.bipedRig.neckPitch=depth;
   const {tip,eye}=billLandmarks(a),saved=structuredClone(a);
   const [left,right]=parts(a).filter(e=>e.bird.name==='iris');
   same(center(left).lerp(center(right),.5),eye);
   for(const d of [1,25])same(end(parts(a,d).find(e=>e.bird.name==='bill')),tip);
   assert.deepEqual(a,saved);
  }
 }
});

test('heron flight tucks the neck and carries pale coverts over darker flight feathers through a wingbeat',()=>{
 const a=newHeron(1.16),ctx={land},order={heading:a.yaw,speed:5,flight:true,vy:1.6};
 const height=bird=>billLandmarks(bird).eye.y-bird.y;
 const standing=height(a);
 for(let i=0;i<34;i++)stepBird(a,1/60,ctx,order);
 const copy=structuredClone(a);
 const flap=[];
 for(let i=0;i<36;i++){
  for(const bird of [a,copy])stepBird(bird,1/60,ctx,order);
  flap.push(a.bipedRig.wingFlap);
  assert.ok(a.airborne&&height(a)<standing*.5);
  const rows=parts(a);
  assert.ok(!rows.some(r=>r.bird.name==='fold'));
  for(const [cover,shaft] of [['hand','primary'],['arm','secondary']]){
   const vanes=name=>rows.filter(r=>r.bird.name===name);
   const upper=vanes(cover),lower=vanes(shaft);
   assert.equal(upper.length,lower.length);
   assert.ok(lower.length>2&&lower.every((r,j)=>r.b<upper[j].b));
  }
  for(const r of rows)assert.ok(Number.isFinite(center(r).lengthSq()+end(r).lengthSq()));
  same(end(rows.find(e=>e.bird.name==='bill')),billLandmarks(copy).tip);
 }
 assert.ok(Math.min(...flap)<0&&Math.max(...flap)>0);
});
