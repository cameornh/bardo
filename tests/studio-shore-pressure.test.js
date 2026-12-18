import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {BedPores,MAX_CONTACTS} from '../src/asset-studio/island-shore/bed-pores.js';
import {RockContacts} from '../src/asset-studio/island-shore/rock-contact.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {faceNormal,waterPressure} from '../src/asset-studio/island-shore/water-entry.js';

function bed(height=.09,offset=0){
 const sim={sandTerrain:{base:{},height:()=>height,offset:()=>offset},
  groundMaterial:{phase:'granular',porosity:.4},pondSea:{height:()=>0,seaLevel:0,flow:()=>({x:0,z:0})}};
 return new BedPores(sim);
}

test('a dense beach draws the film beyond the load, recovers and rewets without changing the bulk',()=>{
 const p=bed(),r=.085;
 p.press(0,0,r,970);
 assert.ok(p.suction(r*1.5,0)>.3&&p.suction(0,0)>.95);
 const initial={...p.contacts[0]};
 const out=new Float32Array(MAX_CONTACTS*4);
 p.advance(.17);
 assert.ok(p.suction(0,0)<.8&&p.suction(0,0)>.1);
 assert.equal(p.pack(out),1);
 assert.ok(Math.abs(p.suction(.1,0)-out[3]*Math.exp(-.01*out[2]))<1e-6);
 assert.ok(p.contacts[0].area>initial.area&&p.contacts[0].volume<initial.volume);
 p.advance(3);
 assert.ok(p.suction(0,0)<.003);
 assert.equal(p.sim.sandTerrain.height(),.09);
 p.press(0,0,r,970);
 p.sim.pondSea.height=()=>.15;
 p.advance(.01);
 assert.equal(p.contacts.length,0);
});

test('loose sand contracts first, then dilates. Dry and flooded controls show no film draw',()=>{
 const p=bed(.06,.12);
 p.press(0,0,.085,90);
 assert.ok(p.suction(0,0)<0);
 p.press(0,0,.085,1300);
 assert.ok(p.suction(0,0)>0);
 for(const q of [bed(2),bed(-.2)]){
  q.press(0,0,.085,970);
  assert.equal(q.suction(0,0),0);
 }
 for(let i=0;i<100;i++)p.press(i,0,.085,970);
 assert.equal(p.contacts.length,MAX_CONTACTS);
 p.advance(10);
 assert.equal(p.contacts.length,0);
});

function release({angle=18,vx=11,vy=-.85,dt=1/24,thickness=.012,natural}={}){
 const sea={height:()=>0,seaLevel:0,flow:()=>({x:0,y:0,z:0})};
 const sim=new RollingStones(sea,()=>-2,0,0),entries=[];
 const grain={ux:1,uz:0,length:.09,thickness,relativeDensity:2.6,slopeX:0,slopeZ:0};
 const g=natural?.g??{id:0,x:0,z:0,baseH:-2,grain,indices:[0],itemIndices:[0]};
 const a=angle*Math.PI/180;
 const tile=natural?.tile??{items:[{}],ellipsoids:[{nx:-Math.sin(a),ny:Math.cos(a),nz:0}]};
 sim.motion.rocks=new RockContacts({sea});
 const b=sim.track(g);
 if(natural){
  assert.equal(b.invMass,1/g.mass);
  const e=tile.ellipsoids[g.indices[0]];
  b.rotation.setFromUnitVectors(new Vector3(e.nx,e.ny,e.nz).normalize(),new Vector3(-Math.sin(a),Math.cos(a),0));
 }
 const st={g,tile,dx:0,dy:.03-g.baseH-(g.seat??0),dz:0,vx,vy,vz:0,vRoll:0,vPitch:0};
 sim.motion.props={onWaterEntry:(material,p)=>entries.push(p.x-g.x)};
 sim.carry(g,st);sim.release(st);
 let clearance=-Infinity;
 for(let i=0;i<3/dt;i++){
  sim.advance(dt);
  if(entries.length===1)clearance=Math.max(clearance,b.lift+b.floor);
 }
 return {entries,clearance,end:b.lift+b.floor};
}

test('a fast grazing throw leaves the water repeatedly and eventually sinks, regardless of material name',()=>{
 const a=release(),b=release({dt:1/120});
 for(const {entries,clearance,end} of [a,b]){
  assert.ok(entries.length>=3&&clearance>.02&&end<-.1);
  assert.ok(entries[1]-entries[0]>1);
 }
 assert.ok(Math.abs(a.entries[1]-b.entries[1])<.12);
 for(const c of [{vx:3},{vx:2,vy:-7},{angle:0},{angle:-18},{thickness:.085}]){
  const {entries,clearance,end}=release(c);
  assert.equal(entries.length,1);
  assert.ok(clearance<0&&end<-.1);
 }
});

test('a generated coquina cobble also clears deep water when thrown with its leading edge raised',()=>{
 const tile=coastalPropsForTile(new Wetland(2187),-4,-2,null,true,true,true);
 const g=tile.groups.find(g=>g.grain?.stone==='coquina-rock'&&g.grain.thickness<.36*g.grain.length&&g.grain.length<.1);
 assert.ok(g);
 const natural={g,tile};
 const a=release({natural,vx:15}),b=release({natural,vx:15,angle:0});
 const fine=release({natural,vx:15,dt:1/120});
 assert.ok(a.entries.length>=3&&a.clearance>.005&&a.end<-.1);
 assert.equal(a.entries.length,fine.entries.length);
 assert.ok(a.entries.every((x,i)=>Math.abs(x-fine.entries[i])<.12));
 assert.equal(b.entries.length,1);
});

test('pressure dissipates energy in moving water on either side of a tilted plate',()=>{
 const flow={x:3,y:-.1,z:1};
 for(const angle of [-1.2,-.27,0,.27,1.2])for(const vy of [-4,3]){
  const s={invMass:100,vx:10,vy,vz:2,rotation:new Quaternion().setFromAxisAngle(new Vector3(0,0,1),angle),
   thickness:.006,length:.09};
  faceNormal(s);
  const speed=()=>Math.hypot(s.vx-flow.x,s.vy-flow.y,s.vz-flow.z),before=speed();
  waterPressure(s,.03,flow,1/12);
  assert.ok(speed()<before);
 }
});

test('a released object loads the bed and transient suction increases sliding resistance',()=>{
 const p=bed(),stones=new RollingStones(p.sim.pondSea,()=>.09,0,0);
 stones.motion.bedPores=p;
 const s=stones.track({x:0,z:0,grain:{length:.16,thickness:.09,ux:1,uz:0,relativeDensity:2.6}});
 s.lift=.18;s.vy=-2;
 for(let i=0;i<5;i++)stones.advance(1/24);
 assert.ok(p.suction(0,0)>.1);
 function slide(pores){
  stones.motion.bedPores=pores;
  Object.assign(s,{lift:0,vy:0,px:0,pz:0,vx:1,speed:1});
  stones.advance(1/24);
  return s.speed;
 }
 assert.ok(slide(p)<slide(null));
});
