import assert from 'node:assert/strict';
import test from 'node:test';
import {channel} from '../tools/asset-studio/shore-wake.js';
import {street} from '../tools/asset-studio/wake-street.js';
import {Pools,CELL,AREA,key} from '../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {naturalShelf} from '../src/asset-studio/coastal-props.js';
import {seatShelf} from '../src/asset-studio/island-shore/shelf-flow.js';

function trial(opt){
 const run=street(opt),s=run.result;
 assert.ok(Math.abs(s.residual)<1e-9&&s.minimum>.1&&s.maximum<.48);
 return run;
}
function streetCheck(s){
 assert.ok(s.early>.07&&s.late>.10&&s.late>.6*s.early);
 assert.ok(s.cycles>=3&&s.jitter<.15);
 assert.ok(s.spin>.25&&s.reversal>.5);
 assert.ok(s.coherence>.72&&s.lag>.7&&s.lag<4);
}
test('steady forcing carries alternating curl downstream across turns, reversal and a shorter timestep',()=>{
 const base=trial({});
 streetCheck(base.result);
 for(const opt of [{sign:-1},{axis:'z'}]){
  const r=trial(opt);
  streetCheck(r.result);
  for(const name of ['near','far','cross'])assert.ok(r[name].every((v,i)=>Math.abs(v-base[name][i])<1e-7));
 }
 const fine=trial({hz:30}).result;
 streetCheck(fine);
 // Compare dimensions using the measured approach speed.
 const period=s=>s.speed*s.period;
 assert.ok(Math.abs(period(fine)/period(base.result)-1)<.15);
});
test('open, viscous and unpowered controls cannot sustain the same wake',()=>{
 for(const opt of [{rock:false},{nu:.012},{head:0}]){
  const s=trial({...opt,seconds:60}).result;
  assert.ok(s.late<.001&&s.reversal<.01&&s.spin<.01);
  assert.equal(s.cycles,0);assert.equal(s.period,null);
 }
});

test('a longer steady run keeps shedding after the initial disturbance has passed',()=>{
 const s=trial({seconds:240}).result;
 streetCheck(s);
 assert.ok(s.cycles>=8&&Math.abs(s.late/s.early-1)<.15);
});

test('paired foam still spends longer in the lee and basin currents outlast the driving head',()=>{
 const run=options=>channel({seconds:60,shared:true,...options});
 const {stats:a}=run({}),{stats:b}=run({sign:-1}),{stats:c}=run({shape:'clear'});
 const {stats:s,track}=run({shape:'basin'});
 for(const r of [a,b,c,s])assert.ok(Math.abs(r.residual)<1e-10);
 for(const r of [a,b]){
  assert.equal(r.pairs,60);
  assert.ok(r.residence[0]>1.5*r.residence[1]&&r.back<-.01);
 }
 assert.ok(Math.abs(a.back-b.back)<1e-8);
 assert.ok(Math.abs(c.residence[0]-c.residence[1])<.01&&c.back>0);
 assert.ok(s.mouth>0&&s.returnFlow<0&&s.remainingFraction>0&&s.remainingFraction<.6);
 // A tracer can already be on its next lap by the end of the sample.
 // Check an upstream crossing then a downstream one closer to the mouth.
 const crossings=track.filter(([x],i)=>i>0&&Math.sign(x)!==Math.sign(track[i-1][0]));
 assert.ok(s.minX<0&&s.maxZ-s.minZ>.35);
 assert.ok(crossings.length>=2&&crossings[0][1]>crossings[1][1]);
});

function tank(ground=()=>0,openHeight=()=>.28){
 const pool=new Pools({openHeight},ground);
 pool.momentum=new FaceMomentum();
 return pool;
}
function balance(p){
 assert.ok(Math.abs(p.volume()+p.transit+p.infiltration-p.initial-p.exchange)<1e-9);
}

test('retiring sparse cells keeps all four backlinks and leaves new, quiet columns motionless',()=>{
 const p=tank(),b=tank();
 p.activate(12,0,.85);
 for(const q of [p,b]){
  q.activate(0,0,.58);
  for(const c of q.cells.values())if(c.x<2){
   c.finite=1;c.d+=.013*Math.sin(2*c.x+c.z);
  }
 }
 for(let i=0;i<110;i++){
  for(const q of [p,b]){
   if(i===60)q.activate(0,0,.82);
   q.advance(1/24);
   balance(q);
   assert.equal(q.momentum.slots.length,q.cells.size+1);
  }
 }
 assert.equal(p.cells.size,b.cells.size);
 assert.equal(p.get(12,0),undefined);
 for(const [k,c] of p.cells){
  const other=b.cells.get(k);
  for(const name of ['d','vx','vz','qx','qz'])assert.ok(Math.abs(c[name]-other[name])<1e-11);
 }
 p.activate(12,0,.4);
 p.advance(1/24);
 assert.equal(p.get(12,0).d,.28);assert.equal(p.get(12,0).vx,0);
});

test('a stepped still lake remains level and a closed unforced disturbance dissipates',()=>{
 const p=tank(),patch=new Map();
 for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){
  const k=key(i,j),bed=Math.max(Math.abs(i),Math.abs(j))===8?1:i>1?.13:0;
  patch.set(k,{k,x:i*CELL,z:j*CELL,h:bed,bed});
 }
 p.seat(patch,.28);
 const energy=()=>{
  let J=0;
  for(const c of p.cells.values())if(c.d>0){
   const h=c.d+c.bed-.28;
   J+=500*AREA*(9.81*h*h+c.d*(c.vx*c.vx+c.vz*c.vz));
  }
  return J;
 };
 for(let i=0;i<48;i++)p.advance(1/24);
 assert.equal(energy(),0);
 p.get(0,0).d+=.025;p.get(-CELL,0).d-=.025;
 const first=energy();
 for(let i=0;i<240;i++){
  p.advance(1/24);balance(p);
  assert.ok(energy()<1.05*first);
 }
 assert.ok(energy()<.02*first);
});

test('exposed water drains off a raised bed after the tide falls',()=>{
 let level=.05,bed=0;
 const p=tank((x,z)=>Math.abs(x)+Math.abs(z)<.2?bed:0,()=>level);
 p.activate(0,0);level=.23;
 for(let i=0;i<12;i++)p.advance(.04);
 assert.ok(Math.abs(p.get(0,0).d-.23)<1e-12);
 bed=.6;level=.012;
 for(let i=0;i<25;i++)p.advance(.04,true);
 assert.ok(p.get(0,0).d<.001);
 balance(p);
});

test('real Shell Island shelf drains, overtops and accepts a changed rock boundary without losing water',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const tile=naturalShelf(land,2,-6),g=tile.groups.find(g=>g.outcrop);
 let level=0,drops=0;
 const p=tank((x,z)=>land.height(x,z),()=>level);
 seatShelf(p,'shelf',tile,g,initialRunup);
 for(let i=0;i<144;i++){
  if(i===72){
   const before=p.volume();
   seatShelf(p,'shelf',tile,{...g,indices:g.indices.filter((_,j)=>j%3)},initialRunup);
   assert.ok(Math.abs(p.volume()-before)<1e-9);
  }
  level=.57*Math.sin(i*.12);p.advance(1/24,i===72);
  drops+=p.falls.length;
  for(const c of p.cells.values())assert.ok(c.d>=0&&Number.isFinite(c.vx+c.vz));
  balance(p);
 }
 assert.ok(drops>0);
});
