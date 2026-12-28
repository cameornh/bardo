import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {portraits} from '../tools/asset-studio/giltjaw-gallery.mjs';
import {maskProfile,subtidal} from '../src/asset-studio/night-life/subtidal.js';
import {nightShape} from '../src/asset-studio/night-life/forms.js';
import {posture} from '../src/asset-studio/night-life/anatomy.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';

const species=subtidal.find(s=>s.form==='mask');
function ornament(a,surface,detail){
 const parts=[];
 nightShape(a,(p,l,h,w,c,yaw,tilt)=>{
  const part={p:new Vector3().copy(p),l,h,w,yaw,tilt};
  parts.push(part);
  return part;
 },()=>{},detail,surface);
 return parts.filter(p=>p.skinParent===null);
}

test('the two widest skull proportions carry the nose string across the whole rank interval',()=>{
 const wide=portraits.filter(({rank})=>maskProfile(rank).noseSpan);
 assert.deepEqual(wide.map(p=>p.name),['Shield brow','Flared brow']);
 const variants=new Set(wide.map(p=>maskProfile(p.rank).variant));
 for(let i=0;i<2400;i++){
  const m=maskProfile((i+.5)/2400);
  assert.equal(m.noseSpan>0,variants.has(m.variant));
  if(m.noseSpan)assert.ok(m.noseSpan>m.span*.4&&m.noseSpan<m.sockets[1]);
 }
});

test('cord and pendant meet at the nose and carry the beads through turns, feeding and restore',()=>{
 for(const {rank} of portraits)for(const scale of [.72,1.31]){
  const a={...species,speciesId:species.id,decomposer:true,rank,len:scale*species.length,height:scale*species.height,
   width:scale*species.width,x:3,y:-1,z:2,yaw:.63,phase:0,vx:0,vy:0,vz:0,bedY:-3,activity:1};
  driveWalker(a,0,{land:{height:()=>-3},seaLevel:0,time:0});
  const m=maskProfile(rank);
  for(const stoop of [0,1.12]){
   Object.assign(a,{stoop,gazeWeight:1,gazeYaw:stoop-.65,gazePitch:-.32*stoop});
   const parts=ornament(a,true,true);
   assert.deepEqual(ornament(structuredClone(a),false,false),parts);
   if(!m.noseSpan){assert.equal(parts.length,0);continue;}
   const {face}=posture(a),centre=face(.15,-.077);
   const cords=parts.filter(p=>p.materialId==='midnight-hide');
   const beads=parts.filter(p=>!p.seaForm);
   assert.equal(parts.length,11);
   assert.equal(cords.length,2);
   assert.equal(beads.length,8);
   for(const p of parts.filter(p=>p.seaForm)){
    const [length,r,,tag]=p.seaForm.tag;
    assert.equal(tag,-19);
    const half=new Vector3(Math.cos(p.yaw)*Math.cos(p.tilt),Math.sin(p.tilt),Math.sin(p.yaw)*Math.cos(p.tilt)).multiplyScalar(.5*length);
    assert.ok(p.p.clone().sub(half).distanceTo(centre)<1e-9);
    const end=p.p.clone().add(half);
    if(cords.includes(p)){
     assert.ok([-1,1].some(side=>end.distanceTo(face(.104,-.065,side*m.noseSpan))<1e-9));
     assert.equal(beads.filter(b=>Math.abs(b.p.distanceTo(centre)+b.p.distanceTo(end)-length)<1e-9).length,4);
    }else{
     assert.equal(p.materialId,'turquoise');
     assert.ok(p.seaForm.frame[0]<r);
     assert.ok(end.distanceTo(face(.145,-m.chin))>a.height*.04);
    }
   }
  }
 }
});
