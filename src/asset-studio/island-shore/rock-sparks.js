// Mineral work leaves the contact once, as a ballistic heat carrier. The
// visible pulse can fade before it lands. Resolve the first crossed surface
// during descent, even if one step takes the particle into the bed.
import {mineralContact} from '../particle-heat.js';
import {activeMass,addWater} from '../material-reactions.js';

export class MineralSparks{
 constructor(){
  this.airborne=[];this.time=0;this.emittedJ=0;this.landedJ=0;
  this.flightLossJ=0;this.reboundJ=0;this.quenchedJ=0;this.escapedJ=0;
 }
 eject(p,v,joules){
  if(!(joules>0)||this.airborne.length>=64)return;
  this.emittedJ+=joules;
  this.airborne.push({p,v,joules,age:0});
 }
 get airborneJ(){return this.airborne.reduce((sum,s)=>sum+s.joules,0);}
 advance(dt,sim,sea){
  this.time+=dt;
  if(!this.airborne.length)return;
  const world=sim.materialWorld,lightning=world?.lightning,fire=world?.fire;
  if(!lightning||!fire){this.escapedJ+=this.airborneJ;this.airborne.length=0;return;}
  // Active physical bodies already have their own material samples.
  const active=world.nodes.filter(s=>s.record&&s.radius);
  let kept=0;
  for(const spark of this.airborne){
   const {p,v,joules,age}=spark,t=spark.age=Math.min(.40,age+dt);
   const x=p.x+t*v.x,z=p.z+t*v.z,y=p.y+t*(v.y-4.905*t);
   const bed=sim.matter.groundHeight(sim,x,z),water=sea.height(x,z);
   const rising=v.y>9.81*t;
   if(!rising&&y<bed+.65&&sim.stand&&sim.sand?.landscape&&(!this.last||
      this.time-this.last.at>.65||(x-this.last.x)**2+(z-this.last.z)**2>.32**2)){
    fire.discover(sim,x,z,.64);
    this.last={x,z,at:this.time};
   }
   let hit,first=Infinity;
   const contact=s=>{
    if(!s.radius||s.submerged||s.immersed||s.material.fuelEnergy>0&&s.fuel<=0)return;
    const q=s.position,r=s.radius;
    const top=q.y+Math.min(.12,.44*r);
    if(top<y)return;
    const fall=v.y*v.y+19.62*(p.y-top);
    // A spark already within a patch meets it at the apex.
    const at=Math.max(age,(v.y+Math.sqrt(Math.max(0,fall)))/9.81);
    if(at>t||at>=first)return;
    const px=p.x+at*v.x,pz=p.z+at*v.z;
    if((px-q.x)**2+(pz-q.z)**2>r*r)return;
    const py=p.y+at*(v.y-4.905*at);
    if(py<q.y-r||py<sim.matter.groundHeight(sim,px,pz)||py<=sea.height(px,pz))return;
    hit=s;first=at;
   };
   if(!rising){
    for(const s of lightning.sites.values())contact(s);
    for(const s of active)contact(s);
   }
   if(!hit){
    if(y<=water&&water>=bed)this.quenchedJ+=joules;
    else if(y<=bed||t>=.40)this.escapedJ+=joules;
    else this.airborne[kept++]=spark;
    continue;
   }
   // The weather reservoir supplies missing pore water, with a short
   // retention time for rain intercepted by the exposed skin.
   const weather=lightning.weather;
   const wet=.4*(weather?.fuelWetness??0);
   addWater(hit,Math.max(0,wet*activeMass(hit)-hit.water));
   const speed=Math.hypot(v.x,v.z,v.y-9.81*first);
   const {incident,transferred}=mineralContact(hit,joules,first,speed,(weather?.rainRateMmHr??0)/3600);
   this.flightLossJ+=joules-incident;
   this.reboundJ+=incident-transferred;
   this.landedJ+=transferred;
  }
  this.airborne.length=kept;
 }
}
