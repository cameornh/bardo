// Contact sparks are short ballistic heat carriers. The visible pulse can
// fade before the particle lands. Only a small, hot piece of the contact
// work is available, and one landing can transfer that energy only once.
import {activeMass} from '../material-reactions.js';

const fine=new Set(['dune-culm','reed-husk','reed-blade','sea-oat-plume','broomsedge-straw',
 'muhly-plume','bluestem-copper','glaucous-blade','pine-needle','seagrass-wrack','sargassum-wrack']);
export class MineralSparks{
 constructor(){
  this.airborne=[];this.time=0;this.emittedJ=0;this.landedJ=0;
 }
 eject(p,v,joules){
  if(joules<=0||this.airborne.length>=64)return;
  this.emittedJ+=joules;
  this.airborne.push({p,v,joules,age:0});
 }
 advance(dt,sim,sea){
  this.time+=dt;
  if(!this.airborne.length)return;
  const world=sim.materialWorld,lightning=world?.lightning,fire=world?.fire;
  if(!lightning||!fire){this.airborne.length=0;return;}
  // A crown promoted to a physical body owns its own material sites.
  // Build this short list once per airborne tick, never on idle frames.
  const active=world.nodes.filter(s=>s.record&&s.radius&&fine.has(s.material.id));
  let kept=0;
  for(const spark of this.airborne){
   const {p,v,joules}=spark,t=spark.age+=dt;
   const x=p.x+t*v.x,z=p.z+t*v.z,y=p.y+t*(v.y-4.905*t);
   if(t>.40||y<=sea.height(x,z))continue;
   if(v.y>9.81*t||y>sim.matter.groundHeight(sim,x,z)+.65){
    this.airborne[kept++]=spark;continue;
   }
   // One local search serves a shower and successive strokes. Avoid
   // generating foliage or walking every beach tile for each particle.
   if(sim.stand&&sim.sand?.landscape&&(!this.last||this.time-this.last.at>.65||
     (x-this.last.x)**2+(z-this.last.z)**2>.32**2)){
    fire.discover(sim,x,z,.64);
    this.last={x,z,at:this.time};
   }
   const bed=sim.matter.groundHeight(sim,x,z);
   const prev=t-dt,from=p.y+prev*(v.y-4.905*prev);
   let hit,top=-Infinity;
   const contact=s=>{
    if(!fine.has(s.material.id)||s.fuel<=0||s.submerged||!s.radius)return;
    const q=s.position,r=s.radius;
    if((x-q.x)**2+(z-q.z)**2>r*r)return;
    const surface=q.y+Math.min(.12,.44*r);
    if(surface<bed||surface<top||y>surface||from<Math.max(bed-.003,q.y-r))return;
    hit=s;top=surface;
   };
   for(const s of lightning.sites.values())contact(s);
   for(const s of active)contact(s);
   if(!hit){
    if(y>bed)this.airborne[kept++]=spark;
    continue;
   }
   const weather=lightning.weather;
   const wet=Math.max((hit.water+hit.bulkWater)/activeMass(hit),.4*(weather?.fuelWetness??0));
   if(wet>=.17||weather?.rainRateMmHr>.3||top<=sea.height(x,z))continue;
   const delivered=joules*Math.exp(-3*t)*(1-(wet/.17)**3);
   hit.sparkJ=(hit.sparkJ??0)+delivered;
   this.landedJ+=delivered;
  }
  this.airborne.length=kept;
 }
}
