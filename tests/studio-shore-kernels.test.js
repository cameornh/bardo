import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three';
import {Pools} from '../src/asset-studio/island-shore/pools.js';
import {WakeField} from '../src/asset-studio/island-shore/wake.js';
import {WaterExchange,fluidImpulse} from '../src/asset-studio/animal-water.js';
import {clipSolid,cutSolid} from '../src/asset-studio/island-shore/solid-cut.js';

test('overlapping wakes agree with a fresh publication through current reversals, clipping and drainage',()=>{
 const dt=1/24,level=.24,land={height:(x,z)=>.03*Math.sin(7*x-4*z)};
 let speed=.2;
 const sea={height:()=>level,openHeight:()=>level,flow(x,z,y,b){
  if(!b)return {x:speed,y:.015,z:-.15};
  b.x+=b.mean.x;b.y+=b.mean.y;b.z+=b.mean.z;return b;
 }};
 const pool=sea.pools=new Pools(sea,land.height);
 const field=pool.wake=new WakeField();
 let peak=0;
 for(let t=0;t<24;t++){
  if(t===8)speed=-1.7;
  if(t===12)speed=.35;
  if(t===15)for(const c of pool.cells.values())if(c.x>0)c.d=.055;
  const exchange=new WaterExchange({sea,land},dt);
  for(let n=0;n<(t<3||t>12?96:1);n++){
   // These two sites have the same low address bits. Their faces must
   // never share circulation even if they collide in the lookup table.
   const x=(n%2?2048:-2048)+.04*(n%11)-.21,z=.045*(n%17)-.38;
   const c=exchange.point(x,.11+.045*Math.sin(n+t),z,level,land.height(x,z));
   fluidImpulse({vx:0,vy:0,vz:0},.11,c,n%2?.038:-.015,.022,-.013);
  }
  exchange.finish();
  const replica=new WakeField();
  replica.receive(field.snapshot());
  const energy=field.energy();
  replica.advance(pool,dt);field.advance(pool,dt);
  peak=Math.max(peak,field.rows.size);
  assert.deepEqual(field.snapshot(),replica.snapshot());
  assert.ok(field.energy()<=energy+1e-10);
  for(const k of [-2048,2048])assert.deepEqual(field.sample(k,.12,.025),replica.sample(k,.12,.025));
 }
 assert.ok(peak>500);
 pool.cells.clear();
 field.advance(pool,dt);
 assert.equal(field.energy(),0);
 assert.equal(field.rows.size,0);
});

test('a finite edge hits the surviving material across the full sweep but misses an open slot',()=>{
 const sim={materialWorld:{palette:new Map([['wood',{cutEnergy:1500,fractureGrain:0}],['stone',{cutEnergy:4800,fractureGrain:0}]])}};
 const origin=new Vector3(4.2,-1,.3);
 const cells=[-1,1].map((sign,i)=>({type:'box',center:[0,0,sign*.08],half:[.1,.09,.04],materialId:i?'wood':'stone'}));
 const up=new Vector3(0,1,0);
 for(const angle of [0,.43,2.7]){
  const rotation=new Quaternion().setFromAxisAngle(new Vector3(1,2,3).normalize(),angle);
  const scale=new Vector3(.5,1+angle,1.8);
  const r={scale,field:{shapes:cells},body:{rotation:()=>rotation,translation:()=>origin}};
  function pass(z,y){
   const point=(x,d)=>new Vector3(x,y,z+d).multiply(scale).applyQuaternion(rotation).add(origin);
   const edge=x=>({a:point(x,-.003),b:point(x,.003)});
   const old=edge(.32),e=edge(-.3);
   let cost=0;
   cutSolid(sim,r,[{old,e,stroke:e.a.clone().sub(old.a),work:1000,pay(s,p,j){cost+=j;return 0;}}]);
   return cost;
  }
  assert.equal(pass(0,0),0);
  assert.equal(pass(.08,.095),0);
  const area=.2*.08*scale.x*scale.z;
  assert.ok(Math.abs(pass(-.08,0)-4800*area)<1e-9);
  assert.ok(Math.abs(pass(.08,0)-1500*area)<1e-9);
  // Substitute actual cut cells for the original shapes. Bounds from
  // the uncut body must not allow a second contact in the removed half.
  const section=clipSolid(cells,up,0,scale);
  r.field.shapes=section.halves[0];
  assert.equal(pass(.08,.04),0);
  assert.ok(Math.abs(pass(.08,-.04)-1500*area)<1e-9);
 }
});
