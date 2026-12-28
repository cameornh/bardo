import assert from 'node:assert/strict';
import test from 'node:test';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {naturalShelf} from '../src/asset-studio/coastal-props.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';
import {AREA,CELL,key,Pools} from '../src/asset-studio/island-shore/pools.js';
import {shelfSurface,shelfPatch} from '../src/asset-studio/island-shore/shelf-flow.js';

// A steady head drives a channel inclined to both grid axes. The rock
// has three intersecting lobes and a blunt end. Measure the water in a
// fixed patch behind it and a second patch well upstream.
function flume({rock=true,sign=1,turn=false,head=.017}={}){
 const nx=turn?-.8:.6,nz=turn?.6:.8,level=.28;
 const s=(x,z)=>nx*x+nz*z,t=(x,z)=>nx*z-nz*x;
 const bed=(x,z)=>{
  const u=s(x,z),v=t(x,z);
  if(Math.abs(u)>2.5||Math.abs(v)>1.25)return 1;
  if(rock&&(Math.hypot(u,v)<.34||Math.hypot(u+.13,v-.18)<.24||Math.hypot(u-.08,v+.22)<.19))return 1;
  return 0;
 };
 const p=new Pools({openHeight:()=>level},bed);
 p.momentum=new FaceMomentum();
 p.activate(0,0,2.4);
 const ends=[],lee=[],upstream=[];
 for(const c of p.cells.values())if(c.d){
  c.finite=c.weight=1;
  const along=sign*s(c.x,c.z),across=t(c.x,c.z);
  if(Math.abs(along)>2.5-CELL)ends.push([c,level-Math.sign(along)*head]);
  if(Math.abs(across)>.14)continue;
  if(along>=.5&&along<=.87)lee.push(c);
  if(along>=-1.8&&along<=-1.4)upstream.push(c);
 }
 const mean=a=>a.reduce((v,c)=>v+sign*s(c.vx,c.vz),0)/a.length;
 let reservoir=0,back=0,inlet=0;
 const steps=900;
 for(let i=0;i<steps;i++){
  for(const [c,d] of ends){
   reservoir+=AREA*(d-c.d);
   c.d=d;
  }
  p.advance(1/30);
  if(i>=steps/2){
   back+=mean(lee);
   inlet+=mean(upstream);
  }
 }
 assert.ok(Math.abs(p.volume()+p.transit+p.infiltration-p.initial-p.exchange-reservoir)<1e-9);
 return {back:back*2/steps,inlet:inlet*2/steps};
}
test('oblique flow passes an irregular rock and returns in its lee',t=>{
 const forward=flume(),reverse=flume({sign:-1}),turned=flume({turn:true});
 const open=flume({rock:false}),still=flume({head:0});
 for(const r of [forward,reverse,turned])assert.ok(r.inlet>.1&&r.back<-.02);
 assert.ok(Math.abs(turned.back-forward.back)<1e-8);
 assert.ok(open.inlet>.1&&open.back>.1);
 assert.equal(still.back,0);assert.equal(still.inlet,0);
 t.diagnostic('mean along-channel m/s in lee, reversed, rotated, open, unpowered '+
  [forward,reverse,turned,open,still].map(r=>r.back.toFixed(4)).join(', '));
});

// Survey all depressions before forcing the coast. Choose by area alone.
function largestPan(patch){
 const wet=new Set([...patch.values()].filter(c=>c.sill>c.bed+1e-6));
 let largest=[];
 for(const start of wet){
  wet.delete(start);
  const pan=[start];
  for(const c of pan)for(const d of [1,-1,key(0,1),key(0,-1)]){
   const next=patch.get(c.k+d);
   if(wet.delete(next))pan.push(next);
  }
  if(pan.length>largest.length)largest=pan;
 }
 return largest;
}

// A closed circuit needs eight simultaneously wet, connected faces.
// Opposite signs on parallel edges rule out simple translation and shear.
function circuits(cells){
 const ring=[[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1]];
 const pan=new Map(cells.map(c=>[c.k,c])),loops=[];
 for(const c of cells){
  const path=ring.map(([i,j])=>pan.get(c.k+key(i,j)));
  if(path.every(Boolean))loops.push({path,direction:0,steps:0});
 }
 return loops;
}
function direction(path){
 let sign=0;
 for(let i=0;i<8;i++){
  const a=path[i],b=path[(i+1)%8],s=i<4?1:-1,c=s===1?a:b;
  if(Math.min(a.head,b.head)-Math.max(a.bed,b.bed)<=.01)return 0;
  const q=s*(i&2?c.qz:c.qx);
  if(Math.abs(q)<.0001||q*sign<0)return 0;
  sign=Math.sign(q);
 }
 return sign;
}

test('overtopping a generated shelf circulates and drains water in the largest pan',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const tile=naturalShelf(land,2,-6),rock=tile.groups.find(g=>g.outcrop);
 const bed=(x,z)=>land.height(x,z),patch=shelfPatch(shelfSurface(tile,rock),bed);
 const pan=largestPan(patch);
 for(const [height,hz] of [[.18,24],[.78,24],[.78,30]]){
  let level=0;
  const p=new Pools({openHeight:()=>level},bed);
  p.momentum=new FaceMomentum();
  p.seat(patch,initialRunup);
  const cells=pan.map(c=>p.cells.get(c.k)),loops=circuits(cells);
  const volume=()=>cells.reduce((v,c)=>v+AREA*c.d,0);
  const initial=volume();
  let peak=initial,longest=0,residual=0;
  for(let tick=1;tick<=24*hz;tick++){
   const time=tick/hz;
   level=time<10?height*Math.sin(Math.PI*time/10)**2:0;
   p.advance(1/hz);
   peak=Math.max(peak,volume());
   residual=Math.max(residual,Math.abs(p.volume()+p.transit+p.infiltration-p.exchange-p.initial));
   if(time<10)continue;
   for(const loop of loops){
    const sign=direction(loop.path);
    loop.steps=!sign?0:sign===loop.direction?loop.steps+1:1;
    loop.direction=sign;
    longest=Math.max(longest,loop.steps/hz);
   }
  }
  t.diagnostic(JSON.stringify({height,hz,initial,peak,final:volume(),longest,residual}));
  assert.ok(residual<1e-9);
  if(height<pan[0].sill){
   assert.ok(Math.abs(peak-initial)<1e-8&&Math.abs(volume()-initial)<1e-8);
   assert.equal(longest,0);
  }else{
   assert.ok(peak>initial+.2&&volume()>initial-.01&&volume()<peak-.2);
   assert.ok(longest>.5);
  }
 }
});
