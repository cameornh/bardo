import test from 'node:test';
import assert from 'node:assert/strict';
import {AREA,CELL,key,Pools} from '../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';
import {S,WakeField} from '../src/asset-studio/island-shore/wake.js';

const dt=1/24;

test('a discarded wake cannot shadow a new impulse at the same address',()=>{
 const field=new WakeField(),c={k:0,x:0,z:0,bed:0,d:4*S};
 const pool={cells:new Map([[0,c]]),sea:{flow:()=>({x:0,y:0,z:0})}};
 // The two orientations at the origin share a column. Only the first
 // amplitude survives diffusion and the publication threshold.
 field.receive([0,0,2*S,.02,0,0, 1,0,2*S,1e-7,0,0]);
 field.advance(pool,dt);
 assert.deepEqual([...field.rows.keys()],[0]);
 assert.equal(field.rows.get(1),undefined);
 const fresh=new WakeField();
 fresh.receive(field.snapshot());
 const input=[1,0,2*S,.01,.002,.001, 0,0,2*S,-.01,.002,0, 1,0,2*S,.01,0,0];
 for(const f of [field,fresh])f.receive(input);
 assert.deepEqual([...field.rows.keys()],[0,1]);
 assert.equal(field.rows.get(1).a,.02);
 assert.deepEqual(field.snapshot(),fresh.snapshot());
 assert.deepEqual(field.sample(.2*S,.4*S,.3*S),fresh.sample(.2*S,.4*S,.3*S));
 const energy=field.energy();
 for(const f of [field,fresh])f.advance(pool,dt);
 assert.deepEqual(field.snapshot(),fresh.snapshot());
 assert.ok(field.energy()<energy);
 c.d=0;
 field.advance(pool,dt);
 assert.equal(field.rows.size,0);
 assert.equal(field.rows.get(0),undefined);
 c.d=4*S;
 field.receive(input);
 assert.equal(field.rows.get(0).a,-.01);
 assert.deepEqual([...field.rows.keys()],[1,0]);
});

function basin(){
 const p=new Pools({openHeight:()=>.19},()=>1);
 p.setTransport(new FaceMomentum());
 const patch=new Map();
 for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++){
  const k=key(i,j);
  patch.set(k,{x:i*CELL,z:j*CELL,k,h:0,bed:0,weight:Math.abs(i)===3?.5:1});
 }
 p.seat(patch,.19);
 return p;
}

test('screen changes, pressure and impulse decay agree across a momentum grid rebuild',()=>{
 const live=basin(),fresh=basin(),still=basin();
 const center=key(0,0),before=live.volume();
 let moved=false;
 for(let t=0;t<32;t++){
  fresh.setTransport(new FaceMomentum());
  for(const p of [live,fresh,still]){
   if(t===0||t===12)p.screens(new Map([[center,{x:0,z:0,k:center,weight:1,spans:[[0,.14]]}]]));
   if(t===7||t===19)p.screens(new Map());
   if(t%6===0&&p!==still){
    const sign=t%12?-1:1;
    p.fluidLoad({x:sign*CELL,z:0,jx:-sign*.025,jy:-.06,jz:sign*.05,dt:2*dt});
   }
   p.advance(dt);
   // The outer two half-weight strips still exchange with the sea.
   assert.ok(Math.abs(p.volume()-before-p.exchange)<1e-12);
  }
  const c=live.cells.get(center);
  moved||=Math.abs(c.d-.19)>1e-6;
  assert.equal(live.exchange,fresh.exchange);
  assert.deepEqual(live.snapshot(),fresh.snapshot());
  for(const [k,a] of live.cells){
   const b=fresh.cells.get(k);
   for(const field of ['d','qx','qz','mx','mz','carried','pressure','verticalLoad'])
    assert.equal(a[field],b[field]);
   const quiet=still.cells.get(k);
   assert.equal(quiet.d,.19);assert.ok(!quiet.qx&&!quiet.qz);
  }
 }
 assert.ok(moved);
});

test('a raised wet ledge delays water and its tracer together until the falling sheet lands',()=>{
 for(const rise of [.08,.45])for(const sign of [-1,1]){
  const p=new Pools({openHeight:()=>.19},()=>1);
  p.setTransport(new FaceMomentum());
  const k=key(0,sign),top={k,x:0,z:sign*CELL,h:0,bed:0};
  p.seat(new Map([[0,{k:0,x:0,z:0,h:0,bed:0}],[k,top]]),.19);
  const donor=p.cells.get(k),into=p.cells.get(0);
  const dye=donor.carried=.6*donor.d;
  p.seat(new Map([[k,{...top,bed:rise,h:rise}]]),.19);
  for(let i=0;i<24;i++){
   p.advance(dt);
   const flying=p.falls.reduce((sum,f)=>sum+f.tracer,0);
   assert.ok(Math.abs(p.volume()+p.transit-p.initial)<1e-12);
   assert.ok(Math.abs(donor.carried+into.carried+flying-dye)<1e-12);
   if(i===0){
    assert.ok(donor.carried<dye);
    if(rise>.19){
     assert.equal(into.carried,0);
     assert.ok(p.transit>0&&Math.abs(.6*p.transit-flying*AREA)<1e-12);
    }else{
     assert.ok(into.carried>0);
     assert.equal(p.transit,0);
    }
   }
  }
  assert.ok(into.carried>0);
 }
});
