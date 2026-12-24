import {randomSequence} from './family.js';
import {Vector3} from 'three';
import {steamR} from './chamber-flow.js';
import {waterSaturationK} from './boiling.js';
import {conditionLiquid} from './material-reactions.js';

const sphere=4*Math.PI/3;
export const countLimit=96;
const up=new Vector3(0,1,0);
const rt=b=>b.T*(b.water*steamR+b.other*b.R);
export const entrained=bubbles=>bubbles.reduce((s,b)=>s+rt(b),0);
export const storedHeat=bubbles=>bubbles.reduce((s,b)=>s+b.h*(b.water+b.other),0);

// A vapour packet starts at the boiling material, in coordinates of
// the cavity. Free evaporation and gas from dry walls bypass the bath.
export function nucleate(p,water,other,R,T,h,s){
 const {position,material}=s;
 const depth=p.surfaceAt(position)-position.y;
 const clear=p.g.grid.at(position)===p.g;
 if(!clear||depth<=0||!p.fill)return p.receive(water,other,R,T,h,position,material);
 const source=p.g.grid.local(position),volume=(water*steamR+other*R)*T/p.pressure;
 const capillary=Math.sqrt((material.surfaceTension??.06)/(material.density*Math.max(.01,p.gravity??9.81)));
 const n=Math.min(countLimit-p.bubbles.length,Math.ceil(volume/(sphere*capillary**3)));
 if(n<=0){
  // Coalesce with the nearest packet of the same substance. Retain
  // exact mass, sensible and latent energy when the group is unresolved.
  let near,distance=Infinity;
  for(const b of p.bubbles)if(b.material===material){
   const d=b.local.distanceToSquared(source);
   if(d<distance){distance=d;near=b;}
  }
  if(!near)return p.receive(water,other,R,T,h,position,material);
  const m=near.water+near.other,kg=water+other;
  const c=near.water*1450+near.other*900,C=water*1450+other*900;
  near.h+=(h-near.h)*kg/(m+kg);near.T+=(T-near.T)*C/(c+C);
  near.water+=water;near.other+=other;
 }else for(let j=0;j<n;j++){
  // Sample nucleation sites across the represented parcel area. Test
  // the path as well as the endpoint to respect submerged partitions.
  const random=randomSequence(++p.nuclei),theta=random()*2*Math.PI;
  const r=(s.radius??0)*Math.sqrt(random());
  const point=position.clone();
  point.x+=Math.cos(theta)*r;point.z+=Math.sin(theta)*r;
  const local=point.y<p.surfaceAt(point)&&unobstructed(p.g,position,point)?p.g.grid.local(point):source.clone();
  p.bubbles.push({local,water:water/n,other:other/n,T,R,h,material,age:0,radius:Math.cbrt(volume/(sphere*n))});
 }
 p.update();
}

// In a cold water bath the surrounding liquid can absorb the latent
// heat. Return both inventories to the nearest compatible liquid drop.
function collapse(p,b,point,T,dt){
 if(!b.water||b.other)return;
 const cold=waterSaturationK(p.pressure)-T;
 if(!(cold>0))return;
 let target,distance=Infinity;
 for(const s of p.members)if(s.drop&&s.material===b.material&&s.melt>0&&!s.drop.poolVolume){
  const r=point.distanceToSquared(s.position);
  if(r<distance){distance=r;target=s;}
 }
 if(!target)return;
 const s=target,m=s.mass*(1-s.lost),latent=2.26e6;
 const heat=4*Math.PI*b.radius*s.material.thermalConductivity*cold*dt;
 const kg=Math.min(b.water,heat/latent,m*s.material.heatCapacity*cold/latent);
 s.h=(s.h*m+b.h*kg)/(m+kg);
 s.mass=m+kg;s.bulkWater+=kg;s.lost=0;
 s.radius=s.drop.r=Math.cbrt(s.mass/(sphere*s.material.density));s.area=4*Math.PI*s.radius**2;
 b.water-=kg;conditionLiquid(s,p.pressure);
}

// Test each crossed partition, including thin walls between cell
// centres. A packet under a lid cannot jump straight into the air.
function unobstructed(g,a,b){
 const start=g.grid.local(a),end=g.grid.local(b),v=new Vector3();
 for(let i=0;i<3;i++){
  const x=start.getComponent(i),d=end.getComponent(i)-x;
  if(!d)continue;
  for(const cut of g.grid.cuts[i]){
   const t=(cut-x)/d;
   if(t>0&&t<1&&g.grid.at(g.grid.world(v.lerpVectors(start,end,Math.min(1,t+1e-5))))!==g)return false;
  }
 }
 return g.grid.at(b)===g;
}

export function moveBubbles(p,dt,gravity){
 if(!p.bubbles.length)return;
 const g=p.g,out=[];
 let live=0;
 for(const b of p.bubbles){
  const point=g.grid.world(b.local.clone());
  if(!p.fill||g.grid.at(point)!==g){out.push([b,point]);continue;}
  const m=b.material,density=m.density;
  const localPressure=p.pressure+density*gravity*Math.max(0,p.surfaceAt(point)-point.y);
  b.radius=Math.cbrt(rt(b)/(localPressure*sphere));
  const flow=p.bath?.sample(point);
  collapse(p,b,point,flow?.temperature,dt);
  if(!(b.water+b.other))continue;
  // Terminal slip from buoyancy against Stokes and inertial drag.
  const drag=18*(m.viscosity??.001)/(density*4*b.radius**2),inertia=.75*.47/(2*b.radius);
  const lift=gravity*Math.max(0,1-(b.water+b.other)*localPressure/(rt(b)*density));
  const speed=lift?2*lift/(drag+Math.sqrt(drag*drag+4*inertia*lift)):0;
  const next=point.clone();
  if(flow)next.addScaledVector(flow.velocity,dt);
  next.addScaledVector(up,speed*dt);
  b.age+=dt;
  const gap=p.surfaceAt(point)-point.y-b.radius,after=p.surfaceAt(next)-next.y-b.radius;
  if(gap<=0){out.push([b,point]);continue;}
  if(after<=0)next.lerp(point,-after/(gap-after));
  if(unobstructed(g,point,next)){
   b.local=g.grid.local(next);
   if(after<=0){out.push([b,next]);continue;}
  }
  p.bubbles[live++]=b;
 }
 p.bubbles.length=live;
 p.update();
 for(const [b,point] of out)p.receive(b.water,b.other,b.R,b.T,b.h,point,b.material);
}
