// Boundary inputs for bench-pool-exchange --bed-replay. Each supported
// pile has prescribed positions and the volume of its matching scoop.
// Use the checkout under test for every survey, contact and transport step.
import assert from 'node:assert/strict';
import {Vector3} from 'three';

export async function bedReplay(base,sea,land,dt){
 const module=name=>import(new URL(name+'.js',base));
 const {ShoreCoupling}=await module('island-shore/coupling');
 const {updateMounds}=await module('island-shore/support');
 const {WindSand}=await module('wind-sand');
 const {SandTerrain}=await module('sand-terrain');
 const {GroundCuts}=await module('ground-tools');
 const {sphereScoop,dampPackets}=await module('sphere-scoop');
 const {WaterExchange,fluidImpulse}=await module('animal-water');
 const {seedLibrary}=await module('model');
 const sand=seedLibrary().materials.find(m=>m.id==='sand');
 const wind=new WindSand(land),st=new SandTerrain(wind,sand),cuts=new GroundCuts();
 const islands=[],matter={capillary:{islands}};
 const sim={pondSea:sea,sandTerrain:st,cuts,groundMaterial:sand,matter};
 const {pools}=new ShoreCoupling(sim);
 function scoop(n){
  const x=(n%7-3)*.62,z=n<7?-.65:.65;
  const top=new Vector3(x,st.height(x,z),z);
  const cut=sphereScoop(sim,top,.16,(u,v)=>st.height(u,v));
  assert.ok(cut?.volume>0);
  const packets=dampPackets(cut,sand,24);
  assert.ok(Math.abs(packets.reduce((v,p)=>v+p.volume,0)-cut.volume)<1e-12);
  const bank=z*1.75,floor=st.height(x,bank),group={wet:sand.moisture};
  const bounds={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity};
  let radius=0;
  for(const p of packets){
   const q=p.position;
   p.resting=true;p.group=group;
   q.z+=bank-z;q.y=floor-(q.y-top.y);
   radius=Math.max(radius,p.radius);
   bounds.x0=Math.min(bounds.x0,q.x);bounds.x1=Math.max(bounds.x1,q.x);
   bounds.z0=Math.min(bounds.z0,q.z);bounds.z1=Math.max(bounds.z1,q.z);
  }
  islands.push({packets,bounds,radius,material:sand,support:true});
  updateMounds(sim);
  assert.equal(st.shoreBed.islands.length,n+1);
  pools.barriers(st.shoreBed.islands);
  cuts.displace(x,bank,.011,.6);
 }
 return {pools,step(tick){
  if(tick%10===0&&tick<140)scoop(tick/10);
  cuts.relax(dt);
  wind.transfer(.8,.6,2,sand,dt);
  // Repeat the same alternating strokes in the moving water. Include
  // clipped strokes and a quiet tail so withdrawal leaves no new loads.
  if(tick>=140)return;
  const e=new WaterExchange({sea,land},dt);
  for(let j=0;j<12;j++){
   const a=tick*.3+j,x=(j-5.5)*.42+.03*Math.cos(a),z=-1.4+.04*Math.sin(a);
   const c=pools.get(x,z);
   if(!c?.d)continue;
   const wet=e.point(x,c.head-.03,z,c.head,c.bed);
   fluidImpulse({vx:0,vy:0,vz:0},.08,wet,.03*Math.cos(a),-.02,.02*Math.sin(a));
  }
  e.finish();
 }};
}
