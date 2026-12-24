import {Vector3} from 'three';
import {clamp,AIR_OXYGEN,OXYGEN_ENERGY} from './material-air.js';
import {activeMass,heat} from './material-reactions.js';
import {depositHeat} from './particle-heat.js';
import {sourcePoint} from './combustion-plume.js';

// Glowing cylindrical char fragments. SI units. Douglas-fir dimensions set
// the order of magnitude only. Dune fibres shed smaller, lighter fragments.
const cp=1250,limit=72;
export class Firebrands{
 constructor(seed){
  this.seed=seed>>>0;this.list=[];this.time=0;
  this.stats={launched:0,landed:0,quenched:0,shedKg:0,oxidizedKg:0,residualKg:0,
   impactJ:0,brandReleaseJ:0,maxRange:0};
 }
 random(){this.seed=(1664525*this.seed+1013904223)>>>0;return this.seed/4294967296;}
 shed(s,dt,profile,sim){
  if(!s.charFuel||s.flameW<200||s.t<520||this.list.length>=limit)return;
  const mass=activeMass(s),m=s.material,wind=sim.wind.speed;
  // Accumulate a shedding quota, debit *actual* char only on detachment.
  const yieldFraction=Math.min(.035,.009+.002*wind);
  s.brandCredit=(s.brandCredit??0)+s.burning*dt*yieldFraction;
  const scale=clamp(Math.sqrt(m.density/600),.5,1.2);
  for(let j=0;j<3&&this.list.length<limit;j++){
   if(!s.nextBrand){
    const d=.003*scale*(.55+.9*this.random()),length=.04*scale*(.45+1.1*this.random());
    s.nextBrand={d,length,kg:Math.PI*.25*d*d*length*195};
   }
   const {d,length,kg}=s.nextBrand;
   if(kg>Math.min(s.brandCredit,s.charFuel*mass,s.fuel*mass))break;
   s.brandCredit-=kg;s.nextBrand=null;s.charFuel-=kg/mass;s.fuel-=kg/mass;
   const t=clamp(s.t+130,550,1180);
   heat(s,-kg*cp*Math.max(0,t-sim.materialWorld.air.temperature));
   const [x,y,z]=sourcePoint(s,()=>this.random(),sim,this.time);
   const v=profile.rise*(.65+this.random()*.85);
   this.list.push({x,y,z,x0:x,y0:y,z0:z,prev:[x,y,z],vx:this.random()-.5,vy:v,vz:this.random()-.5,
    age:0,t,d,length,kg,energy:m.fuelEnergy,lift:v,height:profile.height,owner:s});
   this.stats.shedKg+=kg;this.stats.launched++;
  }
 }
 // Swept contact against placed bodies and the authoritative sand and
 // water heights. Only nearby landings need natural litter candidates.
 contact(b,sim){
  const {x,y,z}=b,w=sim.materialWorld,water=sim.pondSea??sim.sea;
  const floor=sim.matter.groundHeight(sim,x,z),sea=water?.height(x,z)??-Infinity;
  if(y<=sea&&sea>=floor)return 'water';
  if(sim.world&&b.age>.12){
   const start=new Vector3(...b.prev),dir=new Vector3(x,y,z).sub(start),distance=dir.length();
   if(distance>1e-7){
    const hit=sim.world.castRay(new sim.R.Ray(start,dir.normalize()),distance,true);
    if(hit){
     const index=hit.collider.handle;
     for(const s of w.nodes){
      if(!s.record?.body.isValid()||!s.colliderIndices?.some(i=>i<s.record.body.numColliders()&&s.record.body.collider(i)?.handle===index))continue;
      const p=start.addScaledVector(dir,hit.timeOfImpact);
      b.x=p.x;b.y=p.y;b.z=p.z;
      return s;
     }
    }
   }
  }
  if(y>floor+.18||b.vy>0&&y>floor)return;
  if(w.lightning&&sim.stand&&!b.scanned){
   b.scanned=true;w.fire.discover(sim,x,z,.58);
  }
  let best,dist=Infinity;
  for(const s of w.lightning?.sites.values()??[]){
   const r=s.radius,d=(s.position.x-x)**2+(s.position.z-z)**2;
   if(d<dist&&d<r*r&&y<=s.position.y+r){best=s;dist=d;}
  }
  if(best){b.y=Math.max(floor+.002,best.position.y);return best;}
  if(y<=floor+.002){b.y=floor+.002;return w.ground(sim,x,z,true,true)??'bed';}
 }
 step(dt,sim){
  this.time+=dt;
  if(!this.list.length)return;
  const {air}=sim.materialWorld,wind=sim.wind,az=wind.heading*Math.PI/180;
  const dx=wind.speed*Math.cos(az),dz=wind.speed*Math.sin(az),stats=this.stats;
  let n=0;
  for(const b of this.list){
   b.age+=dt;b.prev[0]=b.x;b.prev[1]=b.y;b.prev[2]=b.z;
   const area=b.d*b.length;
   const resting=!!b.rest;
   const flow=air.currents?.sample(b.x,b.y,b.z,this.velocity??={});
   const wx=flow?.x??dx,wz=flow?.z??dz;
   if(!resting){
    const lift=flow?.y??b.lift*Math.exp(-Math.max(0,b.y-b.y0)/Math.max(.1,b.height)-b.age*1.6);
    const rel=Math.hypot(wx-b.vx,lift-b.vy,wz-b.vz);
    const drag=-Math.expm1(-.6*area*rel*dt/b.kg);
    b.vx+=(wx-b.vx)*drag;b.vy+=(lift-b.vy)*drag-9.81*dt;b.vz+=(wz-b.vz)*drag;
    b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
    stats.maxRange=Math.max(stats.maxRange,Math.hypot(b.x-b.x0,b.z-b.z0));
    b.rest=this.contact(b,sim);
    if(b.rest){stats.landed++;b.vx=b.vy=b.vz=0;}
   }
   const target=b.rest&&typeof b.rest==='object'?b.rest:null;
   if(target?.record){
    if(!target.record.body.isValid()){stats.residualKg+=b.kg;continue;}
    const p=target.position;b.offset??=new Vector3(b.x,b.y,b.z).sub(p);
    b.x=p.x+b.offset.x;b.y=p.y+b.offset.y;b.z=p.z+b.offset.z;
   }
   const sea=sim.pondSea??sim.sea;
   if(b.rest==='water'||target?.submerged||b.y<=(sea?.height(b.x,b.z)??-Infinity)){
    stats.quenched++;stats.residualKg+=b.kg;continue;
   }
   const c=air.at(b),gas=air.read(c),ambient=air.temperature;
   const ventilation=Math.sqrt(1+Math.hypot(b.vx-wx,b.vy-(flow?.y??0),b.vz-wz));
   const burn=c?Math.min(b.kg*.25,dt*area*.033*ventilation*clamp((b.t-460)/320,0,1)*gas.oxygen/AIR_OXYGEN,
    gas.oxygen*OXYGEN_ENERGY/b.energy):0;
   const release=burn*b.energy;
   b.kg-=burn;stats.oxidizedKg+=burn;stats.brandReleaseJ+=release;
   const available=b.kg*cp*Math.max(0,b.t-ambient);
   const cooling=dt*Math.PI*area*(24*ventilation*(b.t-ambient)+.83*5.67e-8*(b.t**4-ambient**4));
   const contact=target?Math.min(available,Math.min(.45*b.kg*cp,dt*area*780)*Math.max(0,b.t-target.t)):0;
   const loss=Math.min(available-contact,cooling);
   // Limit the energy held by the glowing particle. Excess combustion
   // heat and the sensible heat of oxidized mass leave with the gas.
   const stored=Math.min(.28*release,Math.max(0,(1380-b.t)*b.kg*cp)+loss+contact);
   const toTarget=contact+(target?.material?.phase==='solid'?.42*release:0);
   if(toTarget){depositHeat(target,toTarget,area,dt,0,resting);stats.impactJ+=toTarget;}
   if(c){
    c.heat+=loss+release-stored-(toTarget-contact)+burn*cp*(b.t-ambient);
    c.oxygenUsed+=release/OXYGEN_ENERGY;c.smoke+=burn*.045;
   }
   b.t+=(stored-loss-contact)/(b.kg*cp);
   if(b.t<415||b.kg<1e-7||b.age>18){stats.residualKg+=b.kg;continue;}
   this.list[n++]=b;
  }
  this.list.length=n;
 }
}
