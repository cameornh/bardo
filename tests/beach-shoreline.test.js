import test from 'node:test';
import assert from 'node:assert/strict';
import {DX,DT,CAPACITY,field,seed,px,pz,sample,scoop,stamp,budget,seaLevel} from '../src/shoreline/model.js';
import {cpuStep} from '../src/shoreline/reference.js';
import {Hands} from '../src/shoreline/interaction.js';

function close(a,b,tolerance){
 assert.ok(Math.abs(a-b)<tolerance,`${a} differs from ${b} by ${a-b}`);
}
function each(f,fn){
 for(let j=0;j<f.nz;j++)for(let i=0;i<f.nx;i++)fn(4*(i+j*f.nx),px(f,i),pz(f,j));
}
function run(f,n,options={drain:0}){
 for(let i=0;i<n;i++)cpuStep(f,options);
}
function healthy(f){
 for(const a of [f.water,f.soil,f.history])assert.ok(a.every(Number.isFinite));
 each(f,k=>{
  assert.ok(f.water[k]>=0&&f.water[k+3]>=0);
  assert.ok(f.soil[k+1]>=0&&f.soil[k+1]<=CAPACITY+1e-7);
  assert.ok(f.soil[k+2]>=0&&f.soil[k+2]<=1);
 });
}

test('all five hand sizes retain hemisphere volume, coverage and depth across a grid cell',()=>{
 const f=field(48,48);
 for(const r of [.08,.15,.26,.45,.8]){
  for(let i=0;i<12;i++)for(let j=0;j<12;j++){
   const x=i*DX/12,z=j*DX/12;
   f.edit.fill(0);
   const volume=scoop(f,x,z,r);
   close(volume,2*Math.PI*r**3/3,1e-12);
   for(let k=0;k<f.edit.length;k++)f.soil[4*k]=-f.edit[k];
   close(budget(f).solids,volume,volume*1e-6);
   const depth=sample(f,f.soil,x,z);
   assert.ok(depth>.9*r&&depth<1.01*r);
   // No disconnected centre, missing sectors or deeper secondary pits.
   for(let side=0;side<8;side++){
    const a=Math.PI*side/4;
    let last=depth;
    for(let q=1;q<=8;q++){
     const d=.115*r*q,h=sample(f,f.soil,x+d*Math.cos(a),z+d*Math.sin(a));
     // The deepest bilinear sample can lie at the neighbouring cell
     // centre. Bound that subcell shift and the actual profile error.
     assert.ok(h>0&&h<last+DX*.07);
     close(h,Math.sqrt(r*r-d*d),Math.min(.2*r,DX*.7));last=h;
    }
   }
  }
 }
});

test('still lake over a sloped bed stays at rest and old foam dissipates',()=>{
 const f=field(32,24);
 each(f,(k,x)=>{f.soil[k]=-.1+.1*x;f.water[k]=-f.soil[k];f.soil[k+2]=.8;});
 const before=budget(f);
 run(f,360);
 close(budget(f).liquid,before.liquid,1e-7);
 each(f,k=>{
  close(f.water[k+1],0,1e-7);close(f.water[k+2],0,1e-7);
  assert.ok(f.soil[k+2]<.07);
 });
 healthy(f);
});

test('a wave fills the example cut, leaves a pool and drains through a lower outlet',t=>{
 // Same cross-shore pitch, beach, tool strokes and forcing, shorter alongshore span.
 const f=seed(field(40,240)),before=budget(f),hand=new Hands(f);
 hand.basin();
 const litres=()=>{
  let v=0;
  each(f,(k,x,z)=>{if(z>1.07&&z<1.45&&x>-.67&&x<.29)v+=f.water[k];});
  return v*DX*DX*1000;
 };
 const dry=litres();
 let peak=0,foam=0,suspended=0;
 for(let i=0;i<800;i++){
  cpuStep(f,{sea:seaLevel(i*DT,i<550?.13:0)});
  if(i%20===0){
   peak=Math.max(peak,litres());
   suspended=Math.max(suspended,budget(f).silt);
   foam=Math.max(foam,sample(f,f.soil,-.3,1.23,2));
  }
 }
 const held=litres();
 hand.outlet();run(f,160,{sea:0});
 const after=budget(f),drained=litres();
 t.diagnostic(`Basin L, initial ${dry}, peak ${peak.toFixed(2)}, retained ${held.toFixed(2)}, after outlet ${drained.toFixed(2)}`);
 assert.ok(dry<.1&&peak>3&&held>2&&drained<held*.65);
 // The whole strip can dry even as the pit wets. Count throughflow too.
 assert.ok(foam>.1&&suspended>.0001&&after.loss>0&&after.pore+after.loss>before.pore);
 close(after.liquid+after.loss-after.exchange,before.liquid,1e-5);
 close(after.solids+hand.total(),before.solids,1e-5);
 healthy(f);
});

test('a rock blocks the middle of the flow and sends water around the sides',()=>{
 const f=field(44,36),rock={x:0,z:0,r:.23};
 each(f,(k,x,z)=>{if(z<-.34)f.water[k]=.09;});
 const initial=budget(f);
 run(f,85,{rocks:[rock],drain:0});
 assert.ok(sample(f,f.water,0,0)<.0001);
 assert.ok(sample(f,f.water,.35,.08)>.003&&sample(f,f.water,-.35,.08)>.003);
 assert.ok(sample(f,f.soil,.35,.08,2)>.05);
 close(budget(f).liquid,initial.liquid,1e-6);
 close(budget(f).solids,initial.solids,1e-6);
 healthy(f);
});

test('pressing changes bed height and packing without deleting sediment',()=>{
 const f=field(32,32),r={x:0,z:0,r:.23};
 run(f,100,{rocks:[r],press:r,drain:0});
 assert.ok(sample(f,f.soil,0,0)<-.025);
 run(f,100);
 assert.ok(sample(f,f.history,0,0)>.025);
 close(budget(f).solids,0,1e-6);
});

test('damp sand supports steeper heaps and suspended grains settle back into the bed',()=>{
 const pile=m=>{
  const f=field(24,24);
  each(f,k=>{f.soil[k+1]=m*CAPACITY;});
  stamp(f,0,0,.18,.025);
  run(f,100);
  close(budget(f).solids,.025,1e-7);
  return sample(f,f.soil,0,0);
 };
 const damp=pile(.65);
 assert.ok(damp>pile(.02)*1.1&&damp>pile(1)*1.1);
 const f=field(16,16);
 each(f,k=>{f.water[k]=.04;f.water[k+3]=.0004;});
 const before=budget(f);
 run(f,150);
 assert.ok(budget(f).silt<before.silt*.005);
 close(budget(f).solids,before.solids,1e-7);
});

test('a thin wash soaks in before the film and then pore moisture fade',()=>{
 const f=field(8,8);
 each(f,k=>{f.soil[k]=.18;f.water[k]=.004;});
 run(f,50,{drain:1});
 const wet=budget(f);
 assert.ok(wet.free<1e-8&&wet.pore>0&&f.soil[3]>.4);
 run(f,900,{drain:1});
 const dry=budget(f);
 assert.ok(f.soil[3]<.07&&dry.pore>0&&dry.pore<wet.pore);
 close(dry.liquid+dry.loss,.004*f.w*f.d,1e-8);
});

test('a scoop can coat a stone, roll off and leave a swept track with raised banks',()=>{
 const f=field(80,48),h=new Hands(f);
 const r=Object.assign(h.rocks[2],{x:-.6,z:0});
 h.rocks=[r];h.dig(-.65,.52,.12);h.pouring={x:r.x,z:0,radius:.15};
 const tick=n=>{for(let i=0;i<n;i++){h.step();cpuStep(f,{rocks:h.rocks,drain:0});}};
 tick(130);
 assert.ok(r.load>.0002&&h.grains.length>0);
 close(budget(f).solids+h.total(),0,1e-6);
 const coated=r.load;
 h.pouring=null;h.drag={r,x:.36,z:0};tick(55);h.drag=null;tick(165);
 assert.ok(r.x>.25&&r.load<coated*.25&&Math.hypot(r.vx,r.vz)<1e-6);
 assert.ok(sample(f,f.soil,0,0)<-.006&&sample(f,f.soil,0,.13)>.003);
 close(budget(f).solids+h.total(),0,2e-6);
 healthy(f);
});
