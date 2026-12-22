import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {createWalker,suspendWalker} from '../src/asset-studio/benthic-walker.js';
import {stepFringe} from '../src/asset-studio/shield-fringe.js';
import {drawHorseshoe} from '../src/asset-studio/horseshoe-crab.js';

const bed={height:()=>0};
function specimen(sizeScale=1){
 const a={x:0,y:.0344*sizeScale,z:0,yaw:0,phase:.7,len:.4,height:.0688,width:.204,
  sizeScale,vx:0,vz:0,speciesId:'horseshoe-crab',bedAnimal:true,ashore:false};
 a.walk=createWalker(a);
 return a;
}
function settle(a,surface,z,land=bed,ticks=120){
 for(let i=0;i<ticks;i++)stepFringe(a,1/60,land,surface,{x:0,z});
 const locks=a.walk.fringe.locks;
 const {root,nodes}=locks[Math.floor(locks.length/2)],tip=nodes.at(-1);
 return {x:tip.x-root.x,y:tip.y-root.y,z:tip.z-root.z};
}

test('white hairs settle into a fan, trail the shield in water and hang when lifted',()=>{
 const a=specimen();
 const rest=settle(a,-1,0);
 assert.ok(rest.x>.07);
 const fringe=a.walk.fringe;
 const touching=fringe.locks.filter(lock=>lock.nodes.at(-1).y<.003);
 assert.ok(touching.length>=fringe.locks.length*.8);
 const copy=structuredClone(a);
 assert.deepEqual(settle(copy,-1,.5),settle(a,-1,0));
 assert.ok(settle(a,1,.38).z>.06);
 assert.ok(settle(a,1,-.38).z<-.06);
 a.carried=true;a.y=1;
 for(let i=0;i<120;i++)suspendWalker(a,1/60,bed);
 const lock=fringe.locks[10];
 assert.ok(lock.nodes.at(-1).y<lock.root.y-.08);
 const z=lock.nodes.at(-1).z;
 a.z+=.009;
 suspendWalker(a,1/60,bed);
 assert.ok(lock.nodes.at(-1).z-z<.008);
 const x=lock.root.x;
 const turn=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2);
 suspendWalker(a,1/60,bed,-1,{x:0,z:0},undefined,turn);
 assert.ok(Math.abs(lock.root.y-a.y-x)<1e-9);
});

test('strong flows respect link lengths at adult and hatchling scale and the ground after an edit',()=>{
 for(const scale of [1,.21,.035]){
  const a=specimen(scale);
  for(const z of [1.3,-1.3]){
   settle(a,2,z);
   for(const lock of a.walk.fringe.locks){
    let p=lock.root;
    for(const q of lock.nodes){
     assert.ok(q.y>=q.r);
     assert.ok(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<=lock.length+1e-8);
     p=q;
    }
   }
  }
  const raised={height:(x,z)=>scale*(.004+.005*Math.sin(z*28/scale))};
  settle(a,-1,0,raised,10);
  for(const lock of a.walk.fringe.locks)for(const q of lock.nodes)
   assert.ok(q.y>=raised.height(q.x,q.z)+q.r-1e-8);
 }
});

test('detail changes only the number of white wisps, leaving the physical pose untouched',()=>{
 const a=specimen();
 settle(a,1,.12);
 const state=structuredClone(a.walk.fringe);
 function count(pixels){
  const rows=[];
  drawHorseshoe(a,bed,pixels,rows,(out,...args)=>{const e={args};out.push(e);return e;},1);
  assert.ok(rows.length<=1500);
  return rows.filter(e=>e.worldFibre).length;
 }
 const fine=count(500),far=count(30);
 assert.ok(fine>far&&far>0);
 assert.deepEqual(a.walk.fringe,state);
});
