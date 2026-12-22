import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createWalker,horseshoe,tailPose,walkBottom,walkerPoint,suspendWalker} from '../src/asset-studio/benthic-walker.js';
import {drawHorseshoe} from '../src/asset-studio/horseshoe-crab.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {CoastalFaunaView,CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const sand={height:()=>0};
const tick=1/60;
function crab(){
 const a={x:0,y:.0344,z:0,yaw:0,phase:.7,len:.4,height:.0688,sizeScale:1,vx:0,vz:0,
  width:.204,speciesId:'horseshoe-crab',bedAnimal:true,ashore:false,foodSector:'gulf:0',
  guild:'horseshoeCrabs',feedTimer:0,energy:1,fear:0,gait:0,bearing:0,stateTimer:6,satiation:.25};
 a.walk=createWalker(a);
 return a;
}
const toe=(a,f)=>walkerPoint(a,f.fx,f.fy,f.fz);
const distance=(u,v)=>Math.hypot(u.x-v.x,u.y-v.y,u.z-v.z);

test('stance holds in world space, the next foot reaches and leg purchase drives a turn and stop',()=>{
 const a=crab(),w=a.walk;
 assert.equal(w.feet.length,10);
 let planted=0,lifts=0,lag=0;
 for(let i=0;i<260;i++){
  const before=w.feet.map(f=>f.plant&&toe(a,f)),yaw=a.yaw;
  walkBottom(a,tick,sand,1,0,i<60?0:1.57,i<130?.07:0);
  assert.ok(Math.abs(a.yaw-yaw)<=3*tick+1e-8);
  for(const [j,f] of w.feet.entries()){
   if(f.swing>0)lifts++;
   if(before[j]&&f.plant){
    assert.ok(distance(before[j],toe(a,f))<1e-9);
    planted++;
   }
   const length=Math.hypot(f.fx-f.kx,f.fy-f.ky,f.fz-f.kz)+Math.hypot(f.hx-f.kx,f.ky+.022,f.hz-f.kz);
   assert.ok(Math.abs(length-f.span)<1e-8);
  }
  lag=Math.max(lag,Math.abs(w.sweep));
 }
 assert.ok(lifts>50&&planted>600&&lag>.18);
 assert.ok(a.x>.05&&a.z>.035&&Math.abs(a.yaw-1.57)<.025);
 assert.ok(Math.abs(w.sweep)<.03&&Math.hypot(a.vx,a.vz)<.001);
});

test('losing the sand under the feet removes propulsion, flow moves the free joint and ground limits droop',()=>{
 const a=crab(),pit={height:(x,z)=>Math.abs(z)>.025?-.32:0};
 for(let i=0;i<30;i++)walkBottom(a,tick,pit,1,0,1,.09);
 assert.deepEqual([a.x,a.z,a.yaw,a.walk.contacts],[0,0,0,0]);
 const b=crab();
 for(let i=0;i<60;i++){
  walkBottom(a,tick,sand,1,0,0,0,{x:0,z:.22});
  walkBottom(b,tick,sand,1,0,0,0);
 }
 assert.ok(a.z>b.z+.008&&a.walk.sweep<b.walk.sweep-.04);
 const free=structuredClone(b);
 for(let i=0;i<45;i++)suspendWalker(free,tick);
 assert.ok(tailPose(free.walk).tip[1]<tailPose(b.walk).tip[1]-.1);
 assert.ok(walkerPoint(b,...tailPose(b.walk).tip).y>0);
 const ridge={height:x=>x<-.19?.049:0};
 walkBottom(b,tick,ridge,1,0,0,0);
 assert.ok(walkerPoint(b,...tailPose(b.walk).tip).y>=.049);
});

test('eyes follow eligible worms by turning the shield, and the ventral mouth has to reach the meal',()=>{
 const a=crab(),e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 const worm={id:32,guild:'clamWorms',x:.04,z:.22,y:.002,foodSector:a.foodSector,len:.06,width:.007,height:.004,alive:true};
 const ctx={land:sand,seaLevel:1,ecology:e,time:0,nearList:()=>[worm],shelters:{canReach:()=>false}};
 const opening=e.resources.clamWorms;
 worm.carried=true;
 stepBedAnimal(a,tick,ctx);
 assert.equal(a.attention,undefined);
 worm.carried=false;
 stepBedAnimal(a,tick,ctx);
 assert.ok(worm.alive&&a.attention.id===32&&a.yaw>0&&a.yaw<.05);
 assert.equal(e.resources.clamWorms,opening);
 Object.assign(worm,walkerPoint(a,...horseshoe.mouth),{refuge:{gap:.002}});
 stepBedAnimal(a,tick,ctx);
 assert.ok(worm.alive);
 delete worm.refuge;
 stepBedAnimal(a,tick,ctx);
 assert.equal(worm.deathCause,'predation');
 assert.ok(e.resources.clamWorms<opening&&e.marineBudget.horseshoeFeeding>0);
 assert.ok(Math.abs(e.marineBalance())<1e-9);
});

test('pose and covariance frames stay continuous across detail changes and checkpoint replay',()=>{
 const a=crab();
 for(let i=0;i<25;i++)walkBottom(a,tick,sand,1,0,-1,.09);
 const frozen=structuredClone(a);
 for(const pixels of [8,40,75,504,8]){
  const rows=[];
  drawHorseshoe(a,sand,pixels,rows,(out,...args)=>{
   assert.ok(args.every(Number.isFinite));
   const row={args};out.push(row);return row;
  },1);
  const body=rows.filter(e=>e.bend);
  if(pixels>20)assert.ok(body.length>50);
  for(const e of body){
   const [x,y,z,u,v,w]=e.args.slice(3,9);
   assert.ok(Math.abs(x*u+y*v+z*w)<1e-10&&Math.hypot(u,v,w)>1e-6);
   assert.ok(Math.abs(Math.hypot(e.nx,e.ny,e.nz)-1)<1e-8);
  }
  assert.ok(rows.length<1500);
  assert.deepEqual(a,frozen);
 }
 const copy=JSON.parse(JSON.stringify(a));
 for(const b of [copy,a])for(let i=0;i<50;i++)walkBottom(b,tick,sand,1,0,.28,.075);
 assert.deepEqual(copy,a);
});

test('an active beach restores the telson pose, including a pickup by its free end',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,ecology:eco});
 sim.spawnSector(0,land,'gulf');
 const find=()=>sim.agents.find(p=>p.speciesId==='horseshoe-crab');
 for(let i=0;i<8;i++)sim.step(.05,land,{speed:2,x:1,z:1},null,eco);
 const prior=structuredClone(find().walk);
 const checkpoint=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(checkpoint,land,eco);
 const a=find();
 assert.deepEqual(a.walk,prior);
 const tip=walkerPoint(a,...tailPose(a.walk).tip);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(fauna.beginGrab(new Vector3(tip.x,tip.y,tip.z),.004),1);
 assert.equal(fauna.hand[0].animal,a);
 fauna.moveGrab(new Vector3(tip.x+.32,tip.y+.19,tip.z));
 fauna.endGrab();
 assert.ok(a.falling&&a.releaseAlarm);
});
