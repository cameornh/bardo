import test from 'node:test';
import assert from 'node:assert/strict';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {stepArms,armPath} from '../src/asset-studio/brief-squid.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';

const squid=()=>({x:0,y:-.32,z:0,yaw:0,rank:.4,phase:1,size:.065,visibility:1,presence:1,speciesId:'brief-squid',state:'fin swimming'});

test('the iridescent outer mantle transmits light around a solid core and the lateral eyes track a target',()=>{
 const v=squid(),land={height:()=>-1};
 const rows=smallBedWildlife=>collectFaunaEllipsoids({smallBedWildlife,agents:[],land,sectorRecords:new Map([[0,{squid:[v]}]])},v);
 const eyes=list=>list.filter(e=>!e.squidIridophore&&(e.r===.012||e.r===.49));
 const live=rows(true),old=rows(false);
 assert.equal(eyes(old).length,4);
 assert.equal(eyes(live).length,0);
 assert.deepEqual(live.filter(e=>e.iris).map(e=>e.iris.side),[-1,1]);
 stepArms(v,1/60,null,{x:1,y:0,z:.2});
 const look=rows(true).filter(e=>e.iris);
 assert.ok(look.every(e=>e.iris.f>0&&e.iris.f<.37&&e.iris.h>0));
 assert.ok(live.some(e=>e.ax>.4*v.size&&e.soft<.42&&e.density>.9));
 const coated=live.filter(e=>e.squidIridophore);
 assert.ok(coated.length>250);
 assert.ok(coated.every(e=>e.soft>=.42&&e.density>0&&e.density<.6));
 assert.ok(coated.every(e=>Math.abs(Math.hypot(e.nx,e.ny,e.nz)-1)<1e-6));
 assert.ok(new Set(coated.map(e=>e.spacing)).size>30);
 assert.ok(coated.some(e=>e.nz<-.7)&&coated.some(e=>e.nz>.7));
});

test('turns and water bend the arms, only the two clubs extend, and grasping follows the solved shape',()=>{
 const v=squid(),dt=1/60;
 stepArms(v,dt,{x:0,z:0});
 const pathLength=i=>armPath(v,i).reduce((s,p,j,path)=>j?s+Math.hypot(...p.map((x,k)=>x-path[j-1][k])):s,0);
 const lengths=Array.from({length:10},(_,i)=>pathLength(i));
 v.yaw=.24;
 stepArms(v,dt,{x:0,z:0});
 assert.ok(v.armPose.bend.at(-1)<0);
 v.state='pursuing baitfish';
 for(let i=0;i<120;i++)stepArms(v,dt,{x:0,z:.38});
 assert.ok(v.armPose.bend.at(-1)>.1);
 for(let i=0;i<8;i++)assert.ok(Math.abs(lengths[i]-pathLength(i))<1e-8);
 for(let i=8;i<10;i++)assert.ok(pathLength(i)-lengths[i]>.4);
 const shapes=envelope(v,{l:.13,w:.04,h:.034});
 const [x,y,z]=armPath(v,9).at(-1),c=Math.cos(v.yaw),s=Math.sin(v.yaw);
 const tip=[v.x+v.size*(c*x-s*z),v.y+v.size*y,v.z+v.size*(s*x+c*z)];
 assert.ok(shapes.some(q=>Math.hypot(...q.center.toArray().map((t,i)=>tip[i]-t))<q.l));
});
