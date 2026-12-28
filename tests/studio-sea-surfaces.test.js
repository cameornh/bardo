import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {portraits} from '../tools/asset-studio/giltjaw-gallery.mjs';
import {incisor,maskProfile,pelagicNight,subtidal,toothRadius} from '../src/asset-studio/night-life/subtidal.js';
import {posture} from '../src/asset-studio/night-life/anatomy.js';
import {skull} from '../src/asset-studio/night-life/marine-anatomy.js';
import {startBell} from '../src/asset-studio/night-life/bell.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {samples} from './studio-sea-transmission.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
const land={height:()=>-3};
const animal=(s,rank=.5)=>({id:1,lifeStage:'adult',speciesId:s.id,height:s.height,width:s.width,len:s.length,
 x:0,y:-1,z:0,bedY:-3,yaw:.33,phase:0,vx:0,vy:0,vz:0,activity:1,rank,emerged:true,nightGrowth:1,
 visibility:1,color:s.color,subtidal:true,decomposer:true,guild:'decomposers',densityKgM3:s.density,
 sizeScale:1,alive:true,jet:s.jet,sessile:!s.pace});
function render(a,distance){
 const sim=Object.assign(new CoastalFaunaSim(2187),{land,agents:[a],swaleLevel:0,habitatTravel:true});
 return collectFaunaEllipsoids(sim,{x:distance,y:a.y,z:0},36,[],null,null,1,550);
}

test('the gallery spans the generated skull designs, with a distinct capture for each',()=>{
 const dir=new URL('results/shell-island-field-guide/',import.meta.url);
 const images=new Set(),variants=new Set();
 for(const row of portraits){
  const m=maskProfile(row.rank);
  variants.add(m.variant);
  assert.ok(row.habitat.endsWith(m.count+' teeth'));
  const image=readFileSync(new URL(row.image,dir));
  assert.equal(image.toString('ascii',8,12),'WEBP');
  images.add(image.toString('base64'));
 }
 assert.equal(images.size,12);
 assert.deepEqual([...variants],Array.from({length:12},(_,i)=>i));
 for(let i=0;i<=1200;i++){
  const m=maskProfile(i/1200);
  assert.equal(Math.floor(Math.fround(m.design)),m.variant);
  assert.ok(variants.has(m.variant));
 }
});

test('the mobile gold pupils and cutting edges share the mask frame across size, tilt and restore',()=>{
 const s=subtidal.find(s=>s.form==='mask');
 for(const {rank} of portraits)for(const scale of [.74,1.29])for(const stoop of [0,.68,1.31]){
  const a=animal(s,rank),m=maskProfile(rank);
  Object.assign(a,{height:scale*a.height,stoop,gazeWeight:1,gazePitch:-.27,gazeYaw:.68});
  const pose=posture(a),parts=[];
  skull(a,pose,(p)=>{const part={p};parts.push(part);return part},true);
  assert.equal(parts.length,m.count+3);
  assert.equal(parts[0].seaForm.design,maskProfile(structuredClone(a).rank).design);
  assert.deepEqual(parts[0].seaForm.aux,m.sockets);
  const teeth=parts.slice(3);
  let lowest=Infinity;
  for(const [i,part] of teeth.entries()){
   const [x,y,z]=incisor(m,i);
   assert.deepEqual(part.p,pose.face(x,y+.006,z));
   lowest=Math.min(lowest,pose.face(x,y,z).y);
  }
  near(pose.mouth.y,lowest-a.height*toothRadius);
  const neutral=[];
  skull({...a,gazeWeight:0},pose,p=>{neutral.push(p)},true);
  for(const i of [1,2])assert.notDeepEqual(parts[i].p,neutral[i]);
  for(let i=3;i<parts.length;i++)assert.deepEqual(parts[i].p,neutral[i]);
 }
});

test('the folded cup and pumping mantle enter the transparent pass at both detail levels',()=>{
 const cup=animal(subtidal.find(s=>s.form==='cup'));
 const bell=animal(pelagicNight);
 startBell(bell,land);
 for(const a of [cup,bell])for(const phase of [0,Math.PI]){
  a.phase=phase;
  if(a===cup)a.nightGrowth=phase?.25:1;
  const old=structuredClone(a);
  for(const distance of [.45,7]){
   const parts=render(a,distance);
   const walls=parts.filter(e=>e.soft>=.42);
   assert.equal(walls.length,1);
   const {tag,frame}=walls[0].seaForm;
   if(a===cup){
    assert.equal(tag[3],-15);
    near(tag[0],a.len*Math.sqrt(a.nightGrowth));
    near(tag[2],a.height*a.nightGrowth);
    near(frame[1],85);
   }else{
    assert.equal(tag[3],-18);
    near(frame[1],92);
    near(frame[2],posture(a).skirt/(.5*a.width));
    const links=parts.filter(e=>e.seaForm?.tag[3]===-19);
    assert.equal(links.length,16);
    for(const [i,e] of links.entries()){
     const node=bell.bell.feelers[Math.floor(i/8)].nodes[i%8];
     const {tag,frame}=e.seaForm;
     near(tag[0]*frame[0],node.r);
     if(i%8)near(tag[0]*tag[1],bell.bell.feelers[Math.floor(i/8)].nodes[i%8-1].r);
    }
   }
  }
  assert.deepEqual(a,old);
 }
});

test('analytic wall chords transmit more through the folded lip and vanish at zero extinction',()=>{
 const results=samples();
 for(let i=0;i<results.length;i+=4){
  const [clear,small,normal,large]=results.slice(i,i+4).map(t=>t.expected);
  near(clear,0);
  assert.ok(small>0&&small<normal&&normal<large&&large<1);
  near(1-normal,(1-small)**2);
 }
 assert.ok(results[14].expected<results[10].expected&&results[10].expected<results[6].expected);
});
