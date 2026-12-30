import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V,Ray} from 'three';
import {coil,seahorseFrame,seahorseSpine,seahorseMouth,watchBlades,eyeSite} from '../src/asset-studio/lined-seahorse.js';
import {drawSeahorse,horseForm} from '../src/asset-studio/seahorse-form.js';
import {horseDistance} from '../src/asset-studio/seahorse-surface.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';
import {finOffset} from '../src/asset-studio/gulf-pipefish.js';

function animal(){
 return {x:.23,y:-.36,z:-.14,id:45,yaw:.65,pitch:.21,phase:.39,len:.114,width:.013,height:.028,
  sizeScale:1,alive:true,guild:'gulfPipefish',speciesId:'lined-seahorse',commonName:'Lined seahorse',
  seahorse:{tail:coil(),neck:-.34,nod:.18,eyes:[{pan:.12,tilt:.06},{pan:.53,tilt:-.05}],wave:2.45,amplitude:.8}};
}
function draw(a,pixels=500){
 const rows=[];
 drawSeahorse(a,pixels,rows,(out,cx,cy,cz,ax,ay,az,sx,sy,sz,thirdRatio,r,g,b,density,soft,underwater,rough,metal,trans)=>{
  const e={cx,cy,cz,ax,ay,az,sx,sy,sz,thirdRatio,r,g,b,density,soft,underwater,rough,metal,trans,micro:true};
  out.push(e);
  return e;
 },1);
 return rows;
}
const parts=(rows,kind)=>rows.filter(e=>e.seaForm?.tag[3]===kind);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
const pos=e=>new V(e.cx,e.cy,e.cz);
const axis=e=>new V(e.ax,e.ay,e.az);
const side=e=>new V(e.sx,e.sy,e.sz);

test('in changing poses both edges of each tail plate meet the next along their entire cut',()=>{
 for(const scale of [.4,1,2.7])for(const bend of [-.22,0,.15]){
  const a=animal();
  a.yaw+=scale;a.pitch+=bend;a.sizeScale=scale;
  for(const joint of a.seahorse.tail)joint.angle+=bend;
  const nodes=seahorseSpine(a).reverse().slice(-a.seahorse.tail.length-1);
  const tail=parts(draw(a),horseForm.tail);
  assert.equal(tail.length,nodes.length-1);
  const seam=(e,end,z)=>{
   const {frame:[d],aux:[s,t]}=e.seaForm,L=a.len*a.sizeScale;
   const v=axis(e).normalize(),w=v.clone().cross(side(e)).normalize().negate();
   const slope=end?-t:s,h=z*L/Math.hypot(1,slope);
   return pos(e).addScaledVector(v,(end?1:-1)*d*L+slope*h).addScaledVector(w,h);
  };
  for(const [i,e] of tail.entries()){
   near(seam(e,false,0).distanceTo(nodes[i]),0);
   near(seam(e,true,0).distanceTo(nodes[i+1]),0);
   if(!i)continue;
   const prev=tail[i-1];
   near(prev.seaForm.frame[2],e.seaForm.frame[1]);
   near(prev.seaForm.frame[3]+prev.seaForm.aux[2],e.seaForm.frame[3]);
   for(const z of [-1,-.5,0,.5,1]){
    const edge=seam(prev,true,z*nodes[i].r);
    near(edge.distanceTo(seam(e,false,z*nodes[i].r)),0);
    // The moulded ridges on either side of the cut must meet as well.
    function distance(row){
     const q=edge.clone().sub(pos(row)).divideScalar(a.len*scale);
     const dir=axis(row).normalize(),up=side(row).normalize().cross(dir);
     return horseDistance(row.seaForm,q.dot(dir),.72*nodes[i].r,q.dot(up));
    }
    near(distance(prev),distance(e));
   }
  }
 }
});

test('the globe looks along the sensed direction through a change of head angle, and the snout reaches the feeding aperture',()=>{
 for(const nod of [-.25,.33]){
  const a=animal();
  a.seahorse.nod=nod;
  const yaw=a.yaw+a.seahorse.neck,pose=seahorseFrame(a);
  const p=pose.head(...eyeSite);
  a.attention={x:p.x+.33*Math.cos(yaw)-.85*Math.sin(yaw),y:p.y+.27,z:p.z+.33*Math.sin(yaw)+.85*Math.cos(yaw),until:2};
  watchBlades(a,3,0);
  const rows=draw(a),[left,right]=parts(rows,horseForm.eye);
  const [x,y,z]=right.seaForm.aux;
  const f=axis(right).normalize(),s=side(right).normalize(),up=f.clone().cross(s).negate();
  const look=f.multiplyScalar(x).addScaledVector(s,y).addScaledVector(up,z);
  near(look.distanceTo(new V().subVectors(a.attention,p).normalize()),0);
  near(pos(right).distanceTo(p),0);
  assert.notEqual(left.seaForm.aux[2],z);
  const [skull]=parts(rows,horseForm.head);
  const [u,,v]=skull.seaForm.frame;
  near(pos(skull).distanceTo(pose.head(u,v)),0);
  near(new V().copy(seahorseMouth(a)).distanceTo(seahorseSpine(a).at(-1)),0);
 }
});

test('lateral fin motion comes from the stroke and vanishes at rest, independent of heading and size',()=>{
 for(const yaw of [0,Math.PI/2,-2.42]){
  const a=animal();
  a.yaw=yaw;
  for(const power of [0,1]){
   a.seahorse.amplitude=power;
   const fins=draw(a).filter(e=>e.materialId==='fin-web');
   assert.ok(fins.every(e=>e.soft>=.42&&e.density<.5&&e.trans>0));
   const lateral=new V(-Math.sin(yaw),0,Math.cos(yaw));
   for(let i=0;i<19;i++){
    const e=fins[i*3+2],tip=pos(e).addScaledVector(axis(e),.5/.49);
    near(tip.sub(a).dot(lateral),finOffset(a.seahorse,(i+.5)/19)*a.len);
    near(axis(e).dot(side(e)),0);
   }
  }
 }
});

test('render detail leaves the solved pose and plate layout intact across a restore',()=>{
 const a=animal(),copy=structuredClone(a),nearby=draw(a),far=draw(a,9);
 assert.deepEqual(nearby.filter(e=>e.materialId==='smooth-hide'),far);
 assert.deepEqual(draw(JSON.parse(JSON.stringify(a))),nearby);
 assert.deepEqual(a,copy);
 assert.ok(nearby.length<100);
});


test('select the posed snout and tail while leaving open water in the curl and beneath the jaw',()=>{
 for(const scale of [.5,1,2]){
  const a=animal();
  a.sizeScale=scale;a.seahorse.neck=0;
  const pose=seahorseFrame(a),{body,head}=pose;
  const rows=draw(a),hover=new WildlifeHover({surfacePicking:true});
  hover.record(a,0,rows.length);
  const lateral=new V(-Math.sin(a.yaw),0,Math.cos(a.yaw));
  const pick=target=>hover.pick(new Ray(new V().copy(target).addScaledVector(lateral,.55),lateral.clone().negate()),rows);
  assert.equal(pick(body(.012,0)).animal,a);
  assert.equal(pick(head(.235,-.014)).materialId,'smooth-hide');
  assert.equal(pick(head(...eyeSite)).materialId,'fauna-eye-gloss');
  assert.equal(pick(head(.209,.057)),undefined);
  assert.equal(pick(body(.008,.215)),undefined);
  const nodes=seahorseSpine(a).slice(0,a.seahorse.tail.length);
  for(let i=0;i<nodes.length;i++)assert.equal(pick(nodes[i])?.animal,a,'tail contact '+i);
  const gap=new V().lerpVectors(nodes[1],nodes[6],.5);
  assert.equal(pick(gap),undefined);
 }
});
