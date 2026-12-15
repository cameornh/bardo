import test from 'node:test';
import assert from 'node:assert/strict';
import {DX,DT,CAPACITY,field,seed,px,pz,sample,scoop,stamp,budget,seaLevel} from '../src/shoreline/model.js';
import {cpuStep} from '../src/shoreline/reference.js';
import {moveDebris,backwash} from '../src/shoreline/debris.js';
import {archDrop} from '../src/shoreline/example.js';
import {weather} from '../src/shoreline/weathering.js';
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
 for(const a of [f.water,f.soil,f.history,f.layers])assert.ok(a.every(Number.isFinite));
 each(f,k=>{
  assert.ok(f.layers[k]>=-1e-7&&f.layers[k+1]>=0&&f.layers[k+1]<=1);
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
 close(after.liquid+hand.liquidTotal()+after.loss-after.exchange,before.liquid,1e-5);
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

test('grab carries the excavated sand and pore water, then drops without using dig stock',t=>{
 const f=field(66,48),hand=new Hands(f);
 hand.rocks=[];
 each(f,k=>{f.soil[k+1]=.62*CAPACITY;});
 const before=budget(f),tick=n=>{
  for(let i=0;i<n;i++){hand.step();cpuStep(f,{drain:0});}
  close(budget(f).solids+hand.total(),before.solids,2e-7);
  close(budget(f).liquid+hand.liquidTotal()+hand.packed.evaporated,before.liquid,2e-7);
 };
 const grip=hand.grab(-.47,.006,.15);
 close(grip.volume,2*Math.PI*.15**3/3,.00004);
 assert.ok(grip.liquid>.0005);
 grip.targetX=.49;
 tick(120);
 assert.equal(hand.grip,grip);assert.equal(hand.stock,0);assert.equal(hand.grains.length,0);
 close(grip.x,.49,.002);assert.ok(grip.y>.46);
 assert.ok(sample(f,f.soil,-.47,0)<-.07);
 hand.drop();assert.equal(hand.grip,null);assert.ok(hand.grains.length>400);
 tick(12);assert.ok(hand.grains.length>0);
 tick(125);assert.equal(hand.grains.length,0);
 assert.ok(hand.packed.at(.49,.064,0)&&hand.packed.volume>.7*grip.volume);
 t.diagnostic(`Lifted ${(grip.volume*1000).toFixed(2)} L sand, ${(grip.liquid*1000).toFixed(2)} L pore water`);
 healthy(f);
});

test('a thrown scoop inherits momentum and dry grains spread further than damp grains',t=>{
 function drop(wet,throwing){
  const f=field(96,48),hand=new Hands(f);hand.rocks=[];
  each(f,k=>{f.soil[k+1]=wet*CAPACITY;});
  const h=hand.grab(-.23,0,.15);
  cpuStep(f,{drain:0});
  for(let i=0;i<110;i++)hand.step();
  if(throwing){h.targetX=.7;for(let i=0;i<7;i++)hand.step();}
  hand.drop();
  for(let i=0;i<25;i++)hand.step();
  let r2=0,mean=0;
  for(const g of hand.grains){mean+=g.x;r2+=(g.x-h.x)**2+g.z*g.z;}
  return {x:mean/hand.grains.length,r:Math.sqrt(r2/hand.grains.length)};
 }
 const dry=drop(.04,false),wet=drop(.77,false),thrown=drop(.04,true);
 assert.ok(dry.r>1.35*wet.r&&thrown.x>dry.x+.5);
 t.diagnostic(`RMS radius after 0.25 s, dry ${dry.r.toFixed(3)} m, damp ${wet.r.toFixed(3)} m, throw offset ${(thrown.x-dry.x).toFixed(3)} m`);
});

test('wet sand on a stone retains water and sheds it with the grains under rotation',()=>{
 const f=field(80,48),hand=new Hands(f);
 const r=Object.assign(hand.rocks[2],{x:.18,z:0});
 hand.rocks=[r];each(f,k=>{f.soil[k+1]=CAPACITY*.7;});
 const initial=budget(f),h=hand.grab(-.56,.07,.13);h.targetX=r.x;h.targetZ=r.z;
 const tick=n=>{for(let i=0;i<n;i++){hand.step();cpuStep(f,{rocks:[r],drain:0});}};
 tick(120);hand.drop();tick(140);
 const onRock=hand.liquidTotal();
 assert.ok(r.load>.0001&&onRock>.00001);
 hand.drag={r,x:.97,z:0};tick(70);hand.drag=null;tick(150);
 assert.ok(hand.liquidTotal()<onRock*.3);
 close(budget(f).solids+hand.total(),initial.solids,2e-6);
 close(budget(f).liquid+hand.liquidTotal(),initial.liquid,2e-6);
 healthy(f);
});

test('an impact creates an outward wave and entrains foam without adding water',()=>{
 const f=field(31,31),hand=new Hands(f);hand.rocks=[];
 each(f,k=>{f.water[k]=.12;});
 const initial=budget(f);
 hand.grains.push({x:0,y:.125,z:0,vy:-2,vx:0,vz:0,amount:.00004,wet:0});
 hand.step();cpuStep(f,{drain:0});
 assert.ok(sample(f,f.water,-DX,0,1)<-.001&&sample(f,f.water,0,0,1)>.001);
 assert.ok(sample(f,f.soil,0,0,2)>.35);
 assert.ok(f.impact.every(v=>v===0));
 run(f,100);close(budget(f).liquid,initial.liquid,1e-7);healthy(f);
});

test('opposing fronts make a foam seam where horizontal velocity cancels',()=>{
 const f=field(33,29);
 each(f,(k,x)=>{f.water[k]=.065;f.water[k+1]=x<0?.024:-.024;});
 run(f,1);
 assert.ok(sample(f,f.soil,0,0,2)>.39);
 close(sample(f,f.soil,DX*4,0,2),0,1e-6);
});

test('diagonal slump moves sediment across corners without leaking at the boundaries',()=>{
 for(const [x,z] of [[0,0],[-.4,-.4],[.4,-.4],[.4,.4]]){
  const f=field(21,21);
  stamp(f,x,z,.017,.00018);run(f,1);
  assert.ok(sample(f,f.soil,x+(x>0?-DX:DX),z+(z>0?-DX:DX))>.002);
  run(f,80);close(budget(f).solids,.00018,1e-9);healthy(f);
 }
});

test('a front divides around a rock and the two foamy arms rejoin in its lee',()=>{
 const f=field(61,65),rock={x:0,z:0,r:.24},options={rocks:[rock],drain:0};
 each(f,(k,x,z)=>{if(z<-.36){f.water[k]=.127;f.water[k+2]=.075;}});
 const initial=budget(f);
 run(f,81,options);
 for(const x of [-.24,.24]){
  assert.ok(sample(f,f.water,x,.26)>.05);
  assert.ok(sample(f,f.soil,x,.26,2)>.45);
 }
 assert.ok(sample(f,f.water,0,.36)<.0001);
 run(f,40,options);
 assert.ok(sample(f,f.water,0,0)<.0001);
 assert.ok(sample(f,f.water,0,.36)>.04&&sample(f,f.soil,0,.36,2)>.65);
 // Compression is local to the join, not a second stripe behind every wave.
 assert.ok(sample(f,f.layers,0,.36,1)>.8&&sample(f,f.layers,.36,.36,1)<.06);
 run(f,39,options);
 assert.ok(sample(f,f.layers,0,.36,1)>.5);
 close(budget(f).liquid,initial.liquid,1e-6);healthy(f);
});

test('a fresh wash wets a dry scoop immediately and intermediate moisture survives pickup',()=>{
 const values=[];
 for(const [pore,depth] of [[.07,0],[.36,0],[.61,0],[0,.12]]){
  const f=field(32,32),h=new Hands(f);
  each(f,k=>{f.soil[k+1]=pore*CAPACITY;f.water[k]=depth;});
  const initial=budget(f),grip=h.grab(0,0,.12);
  values.push(grip.wet);
  close(grip.wet,depth?1:pore,1e-6);
  assert.ok(grip.particles.every(p=>Math.abs(p.wet-grip.wet)<1e-6));
  run(f,1);
  close(budget(f).liquid+h.liquidTotal(),initial.liquid,1e-7);
  close(budget(f).solids+h.total(),initial.solids,1e-7);
  healthy(f);
 }
 assert.ok(values.every((v,i)=>!i||v>values[i-1]));
});

test('a saturated deposit on a damp mound stores the excess in deeper pores without runoff',()=>{
 const f=field(39,39);
 each(f,(k,x,z)=>{f.soil[k]=Math.max(0,.18-.62*Math.hypot(x,z));f.soil[k+1]=.7*CAPACITY;});
 const initial=budget(f);
 stamp(f,0,0,.13,.008,.0024);
 run(f,1);
 assert.ok(sample(f,f.layers,0,0)>.01);
 close(budget(f).free,0,1e-9);
 run(f,160,{drain:1});
 const b=budget(f);
 close(b.free,0,1e-9);close(b.liquid+b.loss,initial.liquid+.0024,1e-6);
 close(b.solids,initial.solids+.008,1e-6);healthy(f);
});

test('shells and pebbles move in swash but burial arrests motion and reduces rock displacement',()=>{
 const f=field(80,80),hand=new Hands(f);
 const rock=hand.rocks[2];
 hand.rocks=[rock];
 hand.debris=[hand.debris[0],hand.debris.at(-1)];
 each(f,k=>{f.water[k]=.055;f.water[k+2]=.047;});
 for(const [i,o] of hand.debris.entries())Object.assign(o,{x:i*.45,z:0,r:.024,lock:1});
 moveDebris(hand,.06);
 const [shell,pebble]=hand.debris;
 assert.ok(shell.z>pebble.z&&pebble.z>0);
 hand.packed.support(hand);
 assert.ok(f.barrier.some(h=>h>0));
 const mid=[shell.z,pebble.z,rock.y];
 each(f,k=>{f.soil[k]=.37;});
 moveDebris(hand,.06);hand.support(rock);
 assert.deepEqual([shell.z,pebble.z,rock.y],mid);
 assert.ok(!shell.exposure&&!pebble.exposure&&!rock.hydraulicRadius);
 hand.packed.support(hand);
 assert.ok(f.barrier.every(h=>h===0));
 each(f,k=>{f.soil[k]=0;});
 moveDebris(hand,.06);hand.support(rock);
 assert.ok(shell.z>mid[0]&&pebble.z>mid[1]&&rock.exposure>.9);
});

test('the ebb cuts two narrow flanks and sorts the same sand into a lee ridge',()=>{
 for(const r of [.032,.24]){
  const f=field(61,61),o={x:0,z:.24,r,exposure:1};
  const wash=v=>backwash(f,o,{u:0,v,depth:.036},.5,r>.1);
  wash(.64);assert.ok(f.edit.every(x=>!x));
  wash(-.64);
  assert.ok(Math.max(...f.edit)>.0004&&Math.min(...f.edit)<-.00025);
  close(f.edit.reduce((n,v)=>n+v,0)*DX*DX,0,1e-9);
  run(f,4);close(budget(f).solids,0,1e-8);
 }
});

test('a carved sand bridge has a dry load path and an open channel, then falls without its piers',()=>{
 const f=field(48,48),hand=new Hands(f),s=hand.packed;
 hand.rocks=[];hand.debris=[];
 hand.stock=.05;hand.stockWater=.008;hand.damp=.55;
 for(const x of [-.18,.18])for(const y of [.035,.11,.195,.275])s.build(hand,x,y,0,.09);
 for(const x of [-.1,0,.1])s.build(hand,x,.28,0,.09);
 assert.ok(s.at(.01,.265,.01)&&!s.at(.01,.12,.01));
 assert.ok(!f.barrier[24*48+24]&&f.barrier[24*48+28]>.26);
 assert.equal(hand.grains.length,0);
 close(hand.total(),.05,1e-9);close(hand.liquidTotal(),.008,1e-9);
 s.cut(hand,0,.30,0,.079,true);
 assert.ok(hand.grip.volume>0&&hand.grip.liquid>0);
 hand.drop();
 const falling=hand.grains.length;
 for(const x of [-.18,.18])s.cut(hand,x,.07,0,.18,false);
 assert.ok(hand.grains.length>falling&&!s.cells.size&&f.barrier.every(v=>!v));
 for(let n=0;n<90;n++){hand.step();cpuStep(f,{drain:0});}
 assert.equal(hand.grains.length,0);
 close(budget(f).solids+hand.total(),.05,1e-7);
 close(budget(f).liquid+hand.liquidTotal()+s.evaporated,.008,1e-7);healthy(f);
});

test('a flooded packed structure supplies a wet grab and debits real surface water',()=>{
 const f=field(32,32),hand=new Hands(f);
 hand.rocks=[];hand.debris=[];hand.stock=.006;
 hand.packed.build(hand,0,0,0,.095);
 each(f,k=>{f.water[k]=.15;});
 const before=budget(f);
 hand.packed.cut(hand,0,.04,0,.15,true);
 assert.ok(hand.grip.wet>.98&&hand.grip.liquid>0);
 run(f,1);
 close(budget(f).liquid+hand.liquidTotal(),before.liquid,1e-7);
 close(hand.total(),.006,1e-7);
});

test('the optional arch fits the stock from the starter cut and leaves an opening',()=>{
 const f=seed(field()),hand=new Hands(f);
 hand.basin();
 const v=hand.total(),moisture=hand.liquidTotal();
 hand.arch();
 const base=sample(f,f.soil,.21,1.92);
 assert.ok(hand.packed.at(.22,base+.31,1.92)&&!hand.packed.at(.22,base+.12,1.92));
 assert.ok(hand.packed.volume>.015&&hand.stock>.001&&!hand.grains.length);
 close(hand.total(),v,1e-9);
 close(hand.liquidTotal(),moisture,1e-9);
});

test('five ordinary wet drops bridge two piers and swash removes the exposed sand',t=>{
 const f=seed(field(40,96)),h=new Hands(f),s=h.packed,initial=budget(f);
 h.rocks=[];h.debris=[];
 let drops=0;
 function tick(){
  const n=h.stepIndex,held=h.grip;
  archDrop(h,n);
  if(held&&!h.grip)drops++;
  h.step();cpuStep(f,{sea:seaLevel(n*DT,.13)});
 }
 for(let n=0;n<770;n++)tick();
 assert.equal(drops,5);assert.equal(h.stock,0);assert.equal(h.stockWater,0);
 assert.ok(!h.grip&&s.volume>.023);
 // A continuous arch needs a path in the actual 3D material, not simply
 // overlapping silhouettes. Traverse it from the left through the crown.
 const start=s.at(-.22,.10,.31),end=s.at(.22,.10,.31);
 assert.ok(start&&end);
 const connected=new Set([start]);
 for(const c of connected)for(const offset of [1,-1,f.nx,-f.nx,f.nx*f.nz,-f.nx*f.nz]){
  const next=s.cells.get(c.key+offset);
  if(next)connected.add(next);
 }
 assert.ok(connected.has(end));
 for(let z=.1;z<.52;z+=DX)assert.ok(!s.at(.01,.13,z));
 assert.ok(f.barrier[Math.floor(.31/DX+f.nz/2)*f.nx+f.nx/2]<.001);
 const before=s.volume,scour=s.eroded;
 for(let n=0;n<525;n++)tick();
 assert.ok(s.eroded>scour+.0003&&s.volume<before&&s.volume>.009);
 assert.ok(s.evaporated>0);
 const b=budget(f);
 close(b.solids+h.total(),initial.solids,2e-6);
 close(b.liquid+b.loss-b.exchange+h.liquidTotal()+s.evaporated,initial.liquid,2e-6);
 t.diagnostic(`Bridge ${(before*1000).toFixed(2)} L, next 5.25 s scoured ${((s.eroded-scour)*1000).toFixed(2)} L`);
 healthy(f);
});

test('surface evaporation draws moisture from inside a volume and dry walls shed',()=>{
 const f=field(30,30),h=new Hands(f),s=h.packed;
 h.rocks=[];h.debris=[];h.stock=.036;h.stockWater=.0054;
 s.build(h,0,.12,0,.18);
 const skin=s.at(.02,.26,.02),core=s.at(.02,.13,.02);
 const v=s.volume;
 for(let n=0;n<36;n++){weather(s,.18);s.support(h,.18);}
 assert.ok(skin.wet<core.wet-.035&&core.wet<.50);
 close(s.volume,v,1e-9);assert.equal(s.eroded,0);
 for(let n=0;n<700;n++){weather(s,.18);s.support(h,.18);}
 assert.ok(s.shed>v*.55&&s.evaporated>.002);
 close(h.total(),.036,1e-9);
 close(h.liquidTotal()+s.evaporated,.0054,1e-8);
});

test('still water wets a bank without scour, flow erodes below the waterline and the remaining mass can be lifted',()=>{
 const f=field(24,24),h=new Hands(f),s=h.packed;
 h.rocks=[];h.debris=[];h.stock=.021;h.stockWater=.002;
 s.build(h,0,.105,0,.15);
 each(f,k=>{f.water[k]=Math.max(0,.087-f.barrier[k>>2]);});
 const before=budget(f),lower=s.at(.14,.06,.02),upper=s.at(.02,.22,.02);
 const wet=lower.wet;
 weather(s,.18);
 assert.ok(lower.wet>wet&&upper.wet<wet);assert.equal(s.eroded,0);
 each(f,k=>{f.water[k+2]=f.water[k]*.68;});
 weather(s,.18);
 assert.ok(lower.wear>0&&lower.wear<.2&&upper.wear===0);
 close(f.entrained.reduce((sum,v)=>sum+v,0)*DX**2,s.eroded,1e-9);
 cpuStep(f,{drain:0});assert.ok(budget(f).silt>0&&f.entrained.every(x=>x===0));
 s.cut(h,0,.1,0,.28,true);
 assert.equal(s.cells.size,0);
 cpuStep(f,{drain:0});
 close(h.total()+budget(f).solids,.021,2e-7);
 close(h.liquidTotal()+budget(f).liquid+s.evaporated,before.liquid+.002,2e-7);
});

test('a narrow stem carries a small load but fails under a heavy crown',()=>{
 const h=new Hands(field(32,32)),s=h.packed;
 h.rocks=[];h.debris=[];h.stock=.02;h.stockWater=.003;
 for(let k=0;k<5;k++)s.build(h,.02,(k+.5)*DX,.02,.022);
 for(let n=0;n<25;n++)s.support(h,.18);
 assert.equal(s.cells.size,5);
 s.build(h,.02,.28,.02,.11);
 assert.ok(s.cells.size>60&&!h.grains.length);
 for(let n=0;n<25;n++)s.support(h,.18);
 assert.ok(!s.cells.size&&h.grains.length>60);
 close(h.total(),.02,1e-9);close(h.liquidTotal(),.003,1e-9);
});

test('gentle wet landings bond, while a dry scoop or fast wet throw returns to the loose bed',()=>{
 function deposit(wet,speed){
  const f=field(68,28),h=new Hands(f);
  h.rocks=[];h.debris=[];
  each(f,k=>{f.soil[k+1]=wet*CAPACITY;});
  const before=budget(f),grip=h.grab(-.52,0,.12);
  const step=()=>{h.step();cpuStep(f,{drain:0});};
  grip.targetX=-.12;
  for(let i=0;i<105;i++)step();
  grip.vx=speed;h.drop();
  for(let i=0;i<130;i++)step();
  assert.ok(!h.grip&&!h.grains.length);
  close(h.total()+budget(f).solids,before.solids,1e-7);
  close(h.liquidTotal()+h.packed.evaporated+budget(f).liquid,before.liquid,1e-7);
  return h.packed.volume;
 }
 assert.ok(deposit(.8,0)>.002);
 assert.equal(deposit(.03,0),0);
 assert.equal(deposit(.8,3.1),0);
});

test('a waterlogged bed recharges the base of a drying structure without a free-water pulse',()=>{
 const f=field(24,24),h=new Hands(f),s=h.packed;
 h.rocks=[];h.debris=[];h.stock=.012;h.stockWater=.00054;
 s.build(h,0,.08,0,.121);
 each(f,k=>{f.soil[k+1]=CAPACITY;});
 const before=budget(f),foot=s.at(.02,.02,.02),start=foot.wet;
 for(let n=0;n<8;n++){weather(s,.18);cpuStep(f,{drain:0});}
 assert.ok(foot.wet>start+.1&&foot.wet>s.at(.02,.14,.02).wet);
 assert.equal(budget(f).free,0);
 close(budget(f).liquid+h.liquidTotal()+s.evaporated,before.liquid+.00054,1e-7);
});
