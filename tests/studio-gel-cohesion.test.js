import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile,CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {bedloadPose,bindBedload} from '../src/asset-studio/shore-bedload.js';
import {posedLobe,overlapsLobe} from '../src/asset-studio/island-shore/prop-contact.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {RockContacts} from '../src/asset-studio/island-shore/rock-contact.js';

const land=new Wetland(2187);
const sites=new Map();
for(let x=-5;x<=5&&sites.size<3;x++)for(let z=-4;z<=4;z++){
 const tile=coastalPropsForTile(land,x,z,undefined,true,true);
 for(const g of tile.groups)if(g.matCenter&&!sites.has(g.grain.gel))sites.set(g.grain.gel,[x,z,g.grain.matKey]);
}
const amber='shell-glue',blue='wrack-gel',green='slick-film';
function rig(id,dt=1/24){
 const [x,z,key]=sites.get(id);
 const tile=coastalPropsForTile(land,x,z,undefined,true,true);
 const groups=tile.groups.filter(g=>g.grain?.matKey===key);
 const sea={seaLevel:-1,height:()=>-1,flow:()=>({x:0,z:0})};
 const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
 stones.motion.rocks=new RockContacts({sim:{},sea,stones,props:{_applyGroupTransform(){}}});
 function grab(g){
  const grip={mass:g.mass,carrier:{velocity:new Vector3(),position:new Vector3(g.x,g.baseH,g.z)}};
  const st={key:x+','+z+':'+g.id,g,tile,dx:0,dy:0,dz:0,vx:0,vy:0,vz:0,vPitch:0,vRoll:0,
   handles:new Set([{grip}])};
  stones.carry(g,st);
  return {grip,st};
 }
 const {grip,st}=grab(groups[0]);
 const bodies=groups.map(g=>stones.body(g));
 assert.equal(stones.local.size,groups.length);
 const {edges}=bodies[0].mat;
 const tick=()=>stones.advance(dt);
 function pull(distance){
  st.dy=distance;
  tick();
 }
 return {groups,bodies,edges,stones,sea,grip,st,grab,tick,pull,tile};
}

test('a pinch loads neighbors, peels them progressively and returns resistance to the hand',()=>{
 const {groups,bodies,edges,grip,pull}=rig(amber);
 assert.equal(edges.length,groups.length-1);
 assert.equal(bodies.filter(b=>b.held).length,1);
 pull(.02);
 assert.ok(!bodies[1].peeled&&bodies.at(-1).lift===0);
 for(let i=2;i<=20;i++)pull(i*.02);
 assert.ok(grip.carrier.velocity.y<0);
 assert.ok(bodies[1].lift>.15&&bodies[2].lift>.03);
 assert.ok(bodies[2].lift<bodies[1].lift);
 assert.ok(!edges.some(e=>e.broken));
});

test('two hands stretch amber farther than blue, and green breaks first at either water timestep',()=>{
 for(const dt of [1/24,1/48]){
  const tears=[];
  for(const id of [amber,blue,green]){
   const {groups,bodies,edges,pull,grab,stones}=rig(id,dt);
   grab(groups.at(-1));
   const masses=bodies.map(s=>1/s.invMass);
   let peak=0,d=0;
   for(;d<1.1&&!edges.some(e=>e.broken);){
    d+=.42*dt;pull(d);
    peak=Math.max(peak,bodies[1].lift);
   }
   assert.ok(peak>.008&&d<1.1,id+' lift '+peak+' at '+d);
   assert.deepEqual(bodies.map(s=>1/s.invMass),masses);
   assert.equal(bodies.at(-1).lift,0);
   const edge=edges.find(e=>e.broken);
   stones.motion.gels.touch(edge.a,edge.b);
   assert.equal(stones.motion.gels.links.length,0);
   for(const g of groups)assert.equal(stones.track({...g}),stones.body(g));
   for(let i=0;i<24;i++)pull(Math.max(0,d-.05*i));
   assert.ok(edge.broken);
   tears.push(d);
  }
  assert.ok(tears[0]>tears[1]&&tears[1]>tears[2],tears.join(', '));
 }
});

test('the narrowing filament preserves ellipsoid volume and can be picked between its endpoints',()=>{
 const {st,tile,bodies,sea,pull}=rig(amber);
 const load=bindBedload(tile,st.g);
 for(let i=1;i<=17;i++)pull(i*.02);
 const e=load.parts[1].source;
 const volume=l=>Math.hypot(l.ax,l.ay,l.az)*Math.hypot(l.bx,l.by,l.bz)*Math.hypot(l.nx,l.ny,l.nz);
 const before=volume(e);
 const props=Object.create(CoastalPropsView.prototype);
 props._applyGroupTransform({...st,pitch:0,roll:0,yaw:0,origItems:[],
  origEllipsoids:st.g.indices.map(idx=>({idx,vals:{...tile.ellipsoids[idx]}}))});
 bedloadPose(load,sea,land,null,st);
 const lobe=posedLobe(e,0,{});
 const [a,b]=bodies;
 const mid=new Vector3((a.px+b.px)/2,(a.floor+b.floor+b.lift+.5*(a.thickness+b.thickness))/2,(a.pz+b.pz)/2);
 assert.ok(Math.abs(volume(lobe)/before-1)<1e-6);
 assert.ok(Math.hypot(lobe.ax,lobe.ay,lobe.az)>Math.hypot(e.ax,e.ay,e.az));
 assert.ok(overlapsLobe(lobe,mid,.004));
 assert.ok(!overlapsLobe(lobe,mid.clone().addScalar(.13),.004));
});

test('a free strip recovers after a light tug, and a hard yank tears it without gaining energy at rest',()=>{
 const {bodies,edges,stones,st,pull,tick}=rig(amber);
 for(let i=1;i<=7;i++)pull(.016*i);
 stones.release(st);
 for(let i=0;i<180;i++)tick();
 assert.ok(edges.every(e=>!e.broken));
 assert.ok(bodies.every(s=>s.lift<.003&&s.speed<.01));
 const yank=rig(amber);
 for(let i=1;i<=6;i++)yank.pull(.18*i);
 assert.ok(yank.edges.some(e=>e.broken));
 assert.ok(yank.bodies.every(s=>Math.hypot(s.vx,s.vy,s.vz)<6));
});
