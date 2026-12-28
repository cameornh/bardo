import test from 'node:test';
import assert from 'node:assert/strict';
import {dielectric,volumeTransport} from '../src/asset-studio/volume-transport.js';
import {maskProfile,incisor,subtidal,toothRadius,pelagicNight} from '../src/asset-studio/night-life/subtidal.js';
import {skull,bellShape} from '../src/asset-studio/night-life/marine-anatomy.js';
import {posture} from '../src/asset-studio/night-life/anatomy.js';
import {startBell} from '../src/asset-studio/night-life/bell.js';

const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b);

test('an index match, a tilted water interface, a reciprocal exit and total internal reflection',()=>{
 for(const cosine of [0,.1,.63,1])assert.deepEqual(dielectric(cosine,1),{cosine,reflection:0});
 const index=1.5;
 near(dielectric(1,1/index).reflection,.04);
 const air=dielectric(.63,1/index),water=dielectric(.63,1.333/index);
 assert.ok(air.cosine>water.cosine&&water.cosine>.63&&air.reflection>water.reflection);
 const out=dielectric(air.cosine,index);
 near(out.cosine,.63);near(out.reflection,air.reflection);
 assert.equal(dielectric(.42,index).reflection,1);
});

test('two-stream powers include repeated scattering and conserve flux over scale and material changes',()=>{
 for(const d of [0,1e-7,.003,.09,1,90])for(const a of [0,.31,105])for(const s of [0,.018,120]){
  for(const f of [0,.041,.81,1])for(const g of [0,.6,1]){
   const w=volumeTransport(d,a,s,g,f,.2);
   for(const t of Object.values(w))assert.ok(t>=-1e-9&&t<=1+1e-9);
   if(!a||!d)near(w.absorbed,0);
   if(!s||!d||f===1){near(w.front,0);near(w.rear,0);}
   if(f===1)near(w.reflection,1);
  }
 }
 near(volumeTransport(.04,5,0).direct,Math.exp(-.2));
 near(volumeTransport(.04,0,50).front,.5);
 near(volumeTransport(.04,0,50).rear,.5-Math.exp(-2));
 const thin=volumeTransport(.003,10,75,.36),thick=volumeTransport(.03,10,75,.36);
 assert.ok(thick.direct<thin.direct&&thick.front>thin.front&&thick.absorbed>thin.absorbed);
 near(volumeTransport(.003,100,750,.36).rear,thick.rear);
 const trapped=volumeTransport(.03,0,0,0,.03,1);
 near(trapped.reflection,1);near(trapped.direct,0);
});

test('each Giltjaw socket samples independently, with stable gaps and no rearranged neighbours',()=>{
 const N=30000;
 const bins=Array.from({length:3},()=>({hits:[],pairs:0}));
 for(let i=0;i<N;i++){
  const m=maskProfile((i+.5)/N),b=bins[m.form];
  for(let j=0;j<m.slots;j++)b.hits[j]=(b.hits[j]??0)+Number(m.teeth.includes(j));
  if(m.teeth.includes(0)&&m.teeth.includes(1))b.pairs++;
  for(let j=0;j<m.count;j++)near(incisor(m,j)[2],(2*m.teeth[j]/(m.slots-1)-1)*m.toothSpan);
 }
 for(const {hits,pairs} of bins){
  for(const n of hits)near(n/(N/3),.85,.018);
  near(pairs/(N/3),.85**2,.02);
 }
});

test('the bite follows remaining teeth under tilt and scale, even with an empty jaw',()=>{
 const s=subtidal.find(s=>s.form==='mask');
 let empty=false,one=false,missingCentre=false;
 for(let i=0;i<160000;i++){
  const rank=(i+.5)/160000,m=maskProfile(rank);
  if(m.count===0&&!empty)empty=true;
  else if(m.count===1&&!one)one=true;
  else if(m.form===2&&!missingCentre&&m.count===4&&!m.teeth.includes(2)&&!m.teeth.includes(3))missingCentre=true;
  else continue;
  for(const scale of [.8,1.15])for(const stoop of [0,1.2]){
   const a={speciesId:s.id,rank,stoop,height:s.height*scale,x:1,y:2,z:3,yaw:.6};
   const pose=posture(a),points=[];
   skull(structuredClone(a),pose,p=>{const e={p};points.push(e);return e},true);
   assert.equal(points.length,m.count+3);
   assert.ok(Number.isFinite(pose.mouth.y));
   if(m.count)near(pose.mouth.y,Math.min(...m.teeth.map((_,j)=>pose.face(...incisor(m,j)).y))-a.height*toothRadius);
  }
  if(one&&empty&&missingCentre)break;
 }
 assert.ok(one&&empty&&missingCentre);
});

test('ocelli turn with the hood, pupils turn within the ocelli and the mouth stays at the feeding point',()=>{
 const a={...pelagicNight,speciesId:pelagicNight.id,len:pelagicNight.length,rank:.8,x:2,y:-2,z:1,yaw:1,phase:.6};
 startBell(a,{height:()=>-3});
 a.bell.pitch=.47;
 const build=animal=>{
  const pose=posture(animal),parts=[];
  bellShape(animal,pose,(p,l,h,w)=>{const e={p,l,h,w};parts.push(e);return e},()=>{},true);
  assert.ok(parts.some(e=>e.p===pose.mouth));
  return parts.filter(e=>e.rough===.17).map(e=>e.p);
 };
 const resting=build(a);
 assert.equal(resting.length,2);
 assert.deepEqual(build(structuredClone(a)),resting);
 const looking=build({...a,gazeYaw:.46,gazePitch:.34,gazeWeight:1});
 for(let i=0;i<2;i++){
  const eye=posture(a).eye(2*i-1);
  assert.notDeepEqual(resting[i],looking[i]);
  for(const p of [resting[i],looking[i]])assert.ok(Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z)<a.width*.05);
 }
});
