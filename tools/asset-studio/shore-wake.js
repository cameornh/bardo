import {CELL,AREA,Pools,key} from '../../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../../src/asset-studio/island-shore/face-momentum.js';
import {WindSea} from '../../src/asset-studio/ocean.js';

import {eddyViscosity,strainRate} from '../../src/asset-studio/flow-stress.js';

// Control for directional bias. Centre each advecting velocity, stress,
// wet stencil and resistance on the face carrying that discharge.
export function staggered(c,dt,viscosity,links,adjacent){
 c.tx=c.tz=0;
 if(c.d<=.0003)return;
 for(const a of [0,2]){
  const b=links[a];
  if(!b||b.d<=.0003)continue;
  const q=a?'qz':'qx';
  const u=(c.vx+b.vx)*.5,v=(c.vz+b.vz)*.5,t=dt/CELL,d=(c.d+b.d)*.5;
  const stress=p=>{
   if(p.clock===c.age)return p.stress;
   p.clock=c.age;
   const gradient=(p,k,axis)=>((p[adjacent][axis]?.[k]??0)-(p[adjacent][axis+1]?.[k]??0))*.5/CELL;
   return p.stress=eddyViscosity(CELL,strainRate(gradient(p,'vx',0),0,gradient(p,'vz',2),
    0,0,gradient(p,'vx',2)+gradient(p,'vz',0)));
  };
  const nu=viscosity+.5*(stress(c)+stress(b)),mix=Math.min(.12,nu*t/CELL);
  const speed=t*(Math.abs(u)+Math.abs(v)),scale=Math.min(1,(1-4*mix)/(speed||1));
  let value=c[q]*Math.max(0,1-4*mix-speed*scale);
  for(let j=0;j<4;j++){
   const p=links[j];
   if(!p?.d||!p[adjacent][a]?.d)continue;
   value+=p[q]*(mix+scale*t*Math.max(0,(j<2?u:v)*(j%2?1:-1)));
  }
  const flux=value*t*Math.exp(-dt*(3*nu/d+.004*Math.hypot(u,v))/d);
  if(a)c.tz=flux;else c.tx=flux;
 }
}

const L=20,W=10,h=.28,dt=1/30;
export const nx=2*L+1,nz=2*W+1;

// The same signed discharges used for moving the beach free surface.
// Fixed head at both ends supplies steady power. No injected vorticity
// except for a single small transverse disturbance at startup.
export function channel({shape='rock',sign=1,nu=1e-6,head=.017,seconds=32,centered=false,shared=false}={}){
 const sea=new WindSea(0,0);
 sea.seaLevel=h;sea.sampleTime(0);sea.openHeight=()=>h;
 sea.airX=sea.airZ=0;sea.organicLoad=1;
 function barrier(x,z){
  const i=x/CELL,j=z/CELL;
  if(Math.abs(i)>L||Math.abs(j)>W)return 1;
  if(shape==='basin')return j>2&&(i< -6||i>6)?1:0;
  return shape==='rock'&&i*i+j*j<=9?1:0;
 }
 const p=sea.pools=new Pools(sea,barrier);p.viscosity=nu;
 if(shared)p.momentum=new FaceMomentum();
 else if(centered)p.faceTransport=staggered;
 for(const i of [-14,0,14])p.activate(i*CELL,0,1.15);
 const at=(i,j)=>p.cells.get(key(i,j));
 const ends=[];
 for(const c of p.cells.values())if(c.d){
  c.finite=c.weight=1;
  if(Math.abs(c.x)===L*CELL)ends.push(c);
 }
 at(-5*sign,0).qz=.001;
 const cells=Array.from({length:nx*nz},(_,k)=>at(k%nx-L,Math.floor(k/nx)-W));
 const water=new Float32Array(nx*nz*4),cross=[],along=[],residence=[0,0];
 let reservoir=0,pairs=0;
 const foam=sea.whitewater;
 const basin=shape==='basin',track=[];
 let x=CELL*4,z=CELL*8;
 const drift=()=>{
  const i=Math.floor(x/CELL),j=Math.floor(z/CELL),a=x/CELL-i,b=z/CELL-j;
  const interp=k=>(at(i,j)[k]*(1-a)+at(i+1,j)[k]*a)*(1-b)+(at(i,j+1)[k]*(1-a)+at(i+1,j+1)[k]*a)*b;
  const u=interp('vx'),v=interp('vz');
  x+=u*dt;z+=v*dt;
  track.push([x,z]);
 };
 for(let t=0;t<seconds*30;t++){
  for(const c of ends){
   const d=h-Math.sign(c.x)*head*sign;
   reservoir+=AREA*(d-c.d);c.d=d;
  }
  p.advance(dt);
  if(basin&&t>=seconds*15)drift();
  if(!basin){
   if(t>=seconds*15&&t<(seconds-6)*30&&t%12===0){
    for(let b=0;b<2;b++){
     foam.spawn('foam',sign*5*CELL,h,b*7*CELL,{vx:0,vy:0,vz:0},.02,6,{dx:sign,dz:0},()=>.5);
     foam.particles.at(-1).lane=b;
    }
    pairs++;
   }
   foam.advance(sea,dt);
   for(const g of foam.particles)if(Math.abs(g.x/CELL-sign*7)<3&&Math.abs(g.z/CELL-g.lane*7)<2)residence[g.lane]+=dt;
  }
  if(t>=seconds*15){
   cross.push(at(9*sign,0).vz);
   along.push(sign*at(5*sign,0).vx);
  }
 }
 cells.forEach((c,k)=>{
  if(c?.d)water.set([c.d,c.qx,c.qz,4*(c.vx*c.vx+c.vz*c.vz)],4*k);
 });
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const rms=a=>Math.sqrt(mean(a.map(x=>x*x)));
 const stats={
  back:mean(along),crossRms:rms(cross),peak:Math.max(...cross.map(Math.abs)),
  changes:cross.filter((x,i)=>x*cross[i-1]<0).length,
  residence:residence.map(x=>pairs?x/pairs:0),concentration:residence.map(x=>x/(seconds*.5*24*AREA)),pairs,speed:at(-10*sign,0).vx,
  residual:p.volume()+p.infiltration-p.initial-p.exchange-reservoir,
 };
 if(basin){
  const energy=()=>cells.reduce((s,c)=>s+(c?.z>2*CELL?c.d*(c.vx**2+c.vz**2):0),0);
  stats.peakX=Math.max(...track.map(a=>a[0]));stats.minX=Math.min(...track.map(a=>a[0]));
  stats.maxZ=Math.max(...track.map(a=>a[1]));stats.minZ=Math.min(...track.map(a=>a[1]));
  stats.returnFlow=at(2,9).vx;
  stats.mouth=at(1,3).vx;
  // Equalize both reservoirs and let the tank relax.
  stats.initialEnergy=energy();
  for(let t=0;t<1800;t++){
   for(const c of ends){reservoir+=AREA*(h-c.d);c.d=h;}
   p.advance(dt);
  }
  stats.remainingFraction=energy()/stats.initialEnergy;
  stats.residual=p.volume()+p.infiltration-p.initial-p.exchange-reservoir;
 }
 return {water,stats,cross,track};
}
