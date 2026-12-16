import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Scene,Vector3} from 'three';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {posedLobe} from '../src/asset-studio/island-shore/prop-contact.js';

function rig(level=1){
 const current={x:0,y:0,z:0};
 const land={height:()=>0},sea={seaLevel:level,height:()=>level,flow:()=>current};
 const stones=sea.stones=new RollingStones(sea,land.height,0,0);
 const step=n=>{for(let i=0;i<n;i++)stones.advance(1/24);};
 return {current,sea,stones,land,step};
}
function piece(x,z,shell=false){
 const grain={ux:1,uz:0,length:.1,thickness:.06,relativeDensity:2.6,slopeX:0,slopeZ:0};
 if(!shell)grain.stone='pebble-dark';
 return {id:0,x,z,r:.1,baseH:0,seat:0,mass:.6,grain,indices:[0],itemIndices:[0]};
}

test('an empty shell can cross tiles in pure longshore flow, rest, be picked up and thrown again',t=>{
 const {stones,sea,current,land,step}=rig();
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},sea,islandShore:{},activePhysics:{shore:{stones}}},'');
 t.after(()=>props.dispose());
 const g=piece(0,0,true);
 const e={cx:0,cy:.03,cz:0,ax:.05,ay:0,az:0,bx:0,by:0,bz:.04,nx:0,ny:.03,nz:0,boundR:.08,maxRange:30};
 const tile={groups:[g],ellipsoids:[e],items:[{x:0,y:.03,z:0,r:g.r,anchor:g,materialId:'shell'}]};
 const s=stones.track(g,'0,0');
 current.z=1.75;step(24*25);
 assert.ok(s.pz>24);assert.equal(s.travel,0);
 const worker=RollingStones.fromSnapshot(structuredClone(stones.snapshot()));
 assert.equal(worker.nearest({x:0,y:0,z:s.pz},.1).z,s.pz);
 assert.equal(worker.nearest({x:0,y:0,z:0},.1),null);
 current.z=0;step(120);
 const rest=s.pz;step(50);
 assert.equal(s.pz,rest);assert.equal(s.speed,0);
 const keys=new Set();stones.includeSources(keys,0,rest,1);assert.ok(keys.has('0,0'));
 props.tiles.set('0,0',tile);props.land=land;
 const p=props.grainPose(g,tile,land);
 assert.ok(Math.abs(p.rotation.length()-1)<1e-10);
 const lobe=posedLobe(e,0,{});
 assert.ok(Math.abs(lobe.cz-rest)<1e-8);
 assert.ok(Math.abs(Math.hypot(lobe.bx,lobe.by,lobe.bz)-.04)<1e-8);
 const hit=props.pick(new Ray(new Vector3(0,1,rest),new Vector3(0,-1,0)),null,true);
 assert.equal(hit.propGroup,g);
 assert.equal(props.beginGrab(hit.point,.05),1);
 props.moveGrab(hit.point.clone().add(new Vector3(2,2,1)));
 step(8);assert.ok(s.held);
 const {st}=props.hand[0];st.vx=2;st.vy=1;
 props.endGrab();
 assert.equal(s.held,false);assert.equal(s.px,2);assert.ok(Math.abs(s.pz-rest-1)<1e-8);
 assert.ok(Math.abs(s.lift-2)<1e-6);
 step(4);assert.ok(s.px>2.2&&s.lift>1.9);
 step(120);assert.equal(s.lift,0);assert.equal(s.speed,0);
 props.grainPose(g,tile,land);
 const end=posedLobe(e,0,{});
 assert.ok(Math.abs(end.cx-s.px)<1e-6&&Math.abs(end.cz-s.pz)<1e-6);
});

test('an oblique collision transfers translation and spin without adding horizontal momentum',()=>{
 const {stones,step}=rig(-1);
 const a=stones.track(piece(-.13,.025)),b=stones.track(piece(0,0,true));
 a.lift=b.lift=.4;a.vx=a.speed=2.4;
 step(1);
 assert.ok(b.vx>1&&b.vz<0&&a.vz>0&&Math.abs(a.wy)>.01);
 assert.ok(Math.abs(a.vx+b.vx-2.4)<1e-9&&Math.abs(a.vz+b.vz)<1e-9);
 assert.ok(a.speed**2+b.speed**2<2.4**2);
 assert.ok(Math.hypot(a.px-b.px,a.pz-b.pz)>=.0899);
 step(100);assert.equal(a.speed+b.speed,0);
});

test('a fast throw cannot tunnel through a stationary stone or hit one well below its path',()=>{
 for(const lift of [0,1]){
  const {stones,step}=rig(-1);
  const a=stones.track(piece(-.4,0)),b=stones.track(piece(0,0));
  a.lift=lift;a.vx=a.speed=20;
  step(1);
  if(lift){assert.equal(b.speed,0);assert.ok(a.px>0);}
  else{assert.ok(b.vx>5);assert.ok(b.px>a.px);}
 }
});

test('bed samples are reused while at rest and invalidated when sand changes',()=>{
 const {stones,step}=rig(-1);
 const s=stones.track(piece(0,0));
 let samples=0;
 stones.bed=()=>{samples++;return .12;};
 step(100);assert.equal(samples,4);assert.equal(s.floor,.12);
 stones.bed=()=>.24;stones.advance(1/24,true);assert.equal(s.floor,.24);
});

test('a shell dropped on a stone is supported above it and falls after the stone moves',()=>{
 const {stones,step}=rig(-1);
 const lower=stones.track(piece(0,0)),top=stones.track(piece(.3,0,true));
 top.px=0;top.lift=.33;top.vy=-.5;
 step(20);
 assert.ok(Math.abs(top.lift-.06)<.002);
 assert.equal(lower.lift,0);
 lower.vx=lower.speed=2;
 step(24);
 assert.ok(lower.px>.15);
 assert.equal(top.lift,0);
});

test('a dig removes support without teleporting a stone down into the hole',()=>{
 const {stones,step}=rig(-1);
 const s=stones.track(piece(0,0));
 step(2);
 stones.bed=()=>-.35;stones.advance(1/24,true);
 assert.ok(s.vy<0&&s.lift>.31&&s.lift<.35);
 step(30);assert.equal(s.lift,0);assert.equal(s.floor,-.35);
});

test('the live solver reports the drop material and one landing even after a rebound',()=>{
 const {stones,step}=rig(-1);
 const events=[];
 stones.motion.props={onLand:(...args)=>events.push(args)};
 const g=piece(0,0),st={g,key:'0,0:0',tile:{items:[{materialId:'pebble-dark'}]},
  dx:0,dy:.8,dz:0,vx:.2,vy:0,vz:0,vPitch:0,vRoll:0};
 stones.carry(g,st);stones.release(st);
 step(48);
 assert.equal(events.length,1);assert.equal(events[0][0],'pebble-dark');
 assert.ok(events[0][4]>3);
});
