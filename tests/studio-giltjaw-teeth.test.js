import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {portraits} from '../tools/asset-studio/giltjaw-gallery.mjs';
import {subtidal,incisor,incisorAxes,maskProfile} from '../src/asset-studio/night-life/subtidal.js';
import {posture} from '../src/asset-studio/night-life/anatomy.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';

const species=subtidal.find(s=>s.form==='mask'),land={height:()=>-3};
const vector=p=>new Vector3().copy(p);
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-9);

test('each gold tooth follows the arch through turns, stooping, scale and changes of detail',()=>{
 for(const {rank} of portraits)for(const scale of [.8,1.2]){
  const a={...species,speciesId:species.id,decomposer:true,rank,len:scale*species.length,height:scale*species.height,
   width:scale*species.width,x:2,y:-1,z:1,yaw:.63,phase:0,vx:0,vy:0,vz:0,bedY:-3,activity:1,
   visibility:1,emerged:true,alive:true,lifeStage:'adult',sizeScale:1};
  driveWalker(a,0,{land,seaLevel:0,time:0});
  const m=maskProfile(rank);
  for(const stoop of [0,1.16]){
   Object.assign(a,{stoop,gazeWeight:1,gazeYaw:stoop-.81,gazePitch:-.33*stoop});
   const {face}=posture(a);
   const up=vector(face(0,1)).sub(face(0,0)).normalize();
   const contact=envelope(a,{l:a.len,w:a.width,h:a.height},land);
   const teeth=(agent,d)=>collectFaunaEllipsoids({land,agents:[agent]},{x:a.x+d,y:a.y,z:a.z})
    .filter(e=>e.seaForm?.tag[3]===-17);
   const rendered=teeth(a,1);
   assert.equal(rendered.length,m.count);
   assert.deepEqual(teeth(structuredClone(a),8),rendered);
   for(const [i,e] of rendered.entries()){
    // The chord between two equidistant samples of a parabola follows
    // its tangent. Include both sides even if the adjacent teeth are gone.
    const point=offset=>vector(face(...incisor({...m,teeth:[m.teeth[i]+offset]},0)));
    const side=point(.01).sub(point(-.01)).normalize();
    const forward=up.clone().cross(side).normalize();
    near(new Vector3(e.ax,e.ay,e.az).normalize(),forward);
    near(new Vector3(e.sx,e.sy,e.sz).normalize(),side);
    const center=point(0);
    const part=contact.find(o=>o.center.distanceTo(center)<1e-9);
    assert.ok(part);
    near(part.x,forward);
    near(part.z,side);
    near(part.y,side.clone().cross(forward));
   }
  }
 }
});

test('a flat jaw stays straight and tooth loss leaves the remaining angles alone',()=>{
 const m=maskProfile(.88);
 const full={...m,teeth:[0,1,2,3,4,5]},gap={...m,teeth:[0,4]};
 assert.deepEqual(incisorAxes(full,4,.4,-.7),incisorAxes(gap,1,.4,-.7));
 const flat={...gap,sweep:0,rise:0};
 for(const i of [0,1]){
  const {forward,side}=incisorAxes(flat,i,0,0);
  near(vector(forward),new Vector3(1,0,0));
  near(vector(side),new Vector3(0,0,1));
 }
});
