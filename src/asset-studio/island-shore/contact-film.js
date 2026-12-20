import {addShare,coverage,cure,fraction,slipFactor,solutes,unit} from '../surface-film.js';

// Transfer a thin skin at a contact, not the whole thickness of a mat.
// 8 g/m² corresponds to about 8 micrometres at water density.
const loading=.008;
const sites=new WeakMap();
export const gelSite=b=>sites.get(b);

// Bearing in an anchored mat depends on the same hydrated fraction and
// boundary friction as a film transferred to a loose surface.
export function boundaryGrip(s,m){
 const mobile=s.solutes?s.solutes.lubricant*s.invMass:(m.lubricant??0)*(1-m.waterContent);
 return slipFactor({area:1,solvent:loading*(s.bulkWater==null?m.waterContent:s.bulkWater*s.invMass),
  lubricant:loading*mobile,fluidGrip:unit(m.friction/.4)});
}

const loads=['area','solvent','solids','binder','lubricant','extractant','cured','energy'];
export function filmShare(f,share){
 const fragment={...f};
 for(const name of loads)if(fragment[name]!=null)fragment[name]*=share;
 return fragment;
}
export function registerGel(b,s){
 sites.set(b,s);
 s.bulkWater=b.bulkWater??s.bulkWater;
 s.solutes=b.solutes??=solutes(s.material,s.mass-s.bulkWater);
}
export function syncGel(b,s){
 b.bulkWater=s.bulkWater;b.solutes=s.solutes;
 const dry=1-s.bulkWater*b.invMass;
 b.concentration=unit((dry-(1-s.material.waterContent))/s.material.waterContent);
}

export const filmOn=owner=>(owner.g??owner).film;
const moving=s=>!s.body&&!s.g&&!s.gel&&s.invMass>0;

// The coating is part of the transported mass on loose grains and
// stock. Native colliders and other gel reservoirs use a trace surface
// inventory, independent of the base body's mass properties.
function carry(owner,kg,source){
 if(moving(owner)||owner.g){
  const m=owner.g?owner.g.mass:1/owner.invMass;
  if(!(m+kg>0))return;
  if(source&&!owner.held)for(const k of ['vx','vy','vz']){
   owner[k]=(owner[k]??0)+((source[k]??0)-(owner[k]??0))*kg/(m+kg);
  }
  if(owner.g)owner.g.mass+=kg;
  else owner.invMass=1/(m+kg);
 }
}

export function coat(source,m,owner,area){
 const target=owner.g??owner;
 const mass=1/source.invMass,site=sites.get(source);
 const solvent=source.bulkWater??mass*m.waterContent;
 if(!(solvent>0&&area>0&&mass>0))return;
 const c=source.solutes??=solutes(m,mass-solvent);
 const f=target.film??={area,solvent:0,solids:0,binder:0,lubricant:0,cured:0,energy:0,fluidGrip:1};
 f.area=Math.max(f.area,area);
 const kg=Math.min(loading*area,loading*f.area-f.solvent-f.solids,solvent);
 if(!(kg>1e-15&&kg<mass))return f;
 const share=kg/mass,water=share*solvent;
 const lubrication=share*c.lubricant;
 if(lubrication)f.fluidGrip=(f.fluidGrip*f.lubricant+unit(m.friction/.4)*lubrication)/(f.lubricant+lubrication);
 f.solvent+=water;f.solids+=kg-water;
 addShare(f,c,share);addShare(c,c,-share);
 source.bulkWater=solvent-water;
 source.invMass=1/(mass-kg);source.thickness*=1-share;source.revision++;
 if(source.carrier?.g)source.carrier.g.mass=mass-kg;
 if(site){
  // Withdraw a representative parcel at its existing specific enthalpy.
  // Scale reference and active mass together so evaporation stays separate.
  f.energy+=site.h*kg;
  site.mass*=1-share;site.bulkWater=source.bulkWater;site.originalMass*=1-share;
 }
 carry(owner,kg,source);
 return f;
}

// Evaporation exports solvent alone. Flowing water entrains mobile
// material faster than set polymer. Keep the sea and air exports separate.
export function weatherFilm(owner,dt,out,wet,flux){
 const f=filmOn(owner);
 // The sea can rehydrate a dry residue before flushing it away.
 const capacity=Math.min(loading*f.area,9*f.solids);
 const intake=Math.max(0,capacity-f.solvent)*fraction(10*wet,dt);
 if(intake){
  f.solvent+=intake;out.intake+=intake;
  carry(owner,intake);
 }
 const mass=f.solvent+f.solids;
 const air=Math.min(f.solvent,flux*dt*f.area*(1-wet));
 const flow=wet*(1+Math.hypot(owner.vx??0,owner.vz??0));
 const rinse=fraction(1.5*flow,dt),water=(f.solvent-air)*rinse;
 const set=f.cured*fraction(.08*flow,dt),solid=(f.solids-f.cured)*rinse+set;
 const kg=air+water+solid;
 out.vapour+=air;out.water+=water;out.solids+=solid;
 out.binder+=(f.binder-f.cured)*rinse+set;
 out.lubricant+=f.lubricant*rinse;out.extractant+=f.extractant*rinse;
 const energy=mass?f.energy*(kg/mass):0;
 out.energy+=energy;f.energy-=energy;
 f.solvent=Math.max(0,f.solvent-air-water);f.solids=Math.max(0,f.solids-solid);
 f.binder=Math.max(0,f.binder-(f.binder-f.cured)*rinse-set);f.cured-=set;
 f.lubricant*=1-rinse;f.extractant*=1-rinse;
 const dry=1-coverage(f.solvent,f.area,.003);
 cure(f,dry,dt);
 carry(owner,-kg);
 return f.solvent>1e-12||f.solids>1e-12;
}

// Resolve the wet interface from its actual polymer loading and failure
// stress. Solvent permits slip only while lubricant covers the asperities.
export function bridgeStress(source,m,receiver){
 const f=filmOn(receiver);
 if(!f?.binder)return 0;
 const intact=(1-(source.heatDamage??0))*(1-(source.concentration??0));
 return (m.wetShear??0)*coverage(f.binder+.5*f.cured,f.area,.0018)*intact*slipFactor(f);
}
