import {animalMass} from './wildlife-anatomy.js';
// Joules coupled into a particular excitation. The mapping compresses dynamic
// range for listening; it is shared by rigid impacts and distributed sources.
export const workLevel=energy=>-Math.expm1(-.48*Math.pow(energy,.23));

export function workSound(kind,point,material,other,size,energy,speed,continuous=false){
 if(!(energy>3e-8&&Number.isFinite(energy)&&size>0&&Number.isFinite(size)&&Number.isFinite(speed)))return null;
 if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||!Number.isFinite(point.z))return null;
 return {kind,point:{x:point.x,y:point.y,z:point.z},material,other,size,energy,speed,
  level:workLevel(energy),continuous};
}

// Model the radiated fraction of combustion, rapid vaporization and a change
// of electrical dissipation. Quiet heat conduction and steady DC have no voice.
export function reactionSounds(s,vaporized,dt,report,streamed=false){
 const m=s.material,size=Math.sqrt(s.area);
 const emit=(kind,energy,speed,continuous)=>{
  const event=workSound(kind,s.position,m,undefined,size,energy,speed,continuous);
  if(event){if(s.record)event.owners=[s.record.body.handle];report(event);}
 };
 if(!streamed&&s.burning>0)emit('crackle',s.burning*dt*m.fuelEnergy*1e-5,Math.sqrt(s.burning/s.area)*18,true);
 if(!streamed&&vaporized>0)emit('hiss',vaporized*36,Math.sqrt(vaporized/(s.area*dt))*12,true);
 const change=s.watts-(s.lastSoundWatts??0);
 if(Math.abs(change)>Math.max(.12,.12*Math.max(s.watts,s.lastSoundWatts??0)))
  emit('electric',Math.abs(change)*dt*.0009,Math.sqrt(Math.abs(change)),false);
 s.lastSoundWatts=s.watts;
}

// Sum gravitational work where loose material actually moves. Several small
// transfers become one local source. Project its centroid onto the final bed
// so a convex pile doesn't muffle its own surface noise.
export class SurfaceWork{
 constructor(){this.regions=new Map();this.time=0;}
 record(x,z,volume,fall,speed){
  if(!(volume>0&&fall>0))return;
  const key=Math.floor(x/1.6)+','+Math.floor(z/1.6);
  let r=this.regions.get(key);
  if(!r){r={x:0,z:0,volume:0,head:0,speed:0};this.regions.set(key,r);}
  r.volume+=volume;r.x+=x*volume;r.z+=z*volume;
  r.head+=fall*volume;r.speed+=speed*volume;
 }
 flush(dt,height,material,substrate,liquid,report){
  this.time+=dt;if(this.time<.15)return;
  this.time%=.15;
  for(const r of this.regions.values()){
   const x=r.x/r.volume,z=r.z/r.volume;
   const event=workSound(liquid?'flow':'scrape',{x,y:height(x,z)+.012,z},
    material,substrate,Math.max(.15,Math.cbrt(r.volume)),9.81*material.density*r.head*(liquid?.009:.016),r.speed/r.volume,true);
   if(event)report(event);
  }
  this.regions.clear();
 }
}

// Contact at pickup/release scales with the volume that was actually caught,
// including mixed handfuls and moving scenery outside the rigid-body solver.
export function heldMass(sim,sea,garden,waterDensity){
 let mass=sim?.heldChunk?.body.mass()??0;
 for(const item of sim?.sphereGrip?.items??[])mass+=item.body.mass();
 for(const p of sim?.heldDeposit?.packets??[])mass+=p.body.mass();
 for(const {drop} of sea?.held??[])mass+=4*Math.PI/3*drop.r**3*waterDensity;
 for(const {st} of garden?.props?.hand??[])mass+=st.g.mass;
 for(const {animal:a,mass:held} of garden?.fauna?.hand??[])mass+=held??animalMass(a);
 return mass;
}
