import {activeMass,heat,phaseState} from './material-reactions.js';
import {unit,fraction,cure,coverage,dissolved,soluteKeys} from './surface-film.js';

// Accessible pores in the outer skin. Both attached and detached material
// use the same substrate properties. Area is the exposed area in m².
export function accessibility(m){
 return unit((m?.porosity??0)*(m?.waterAffinity??0)*(m?.grainLength??0)/.2);
}

// kg is positive into the coating, negative back into the bath. Account
// for the sensible heat of the moving solids separately from the solvent.
function exchangeBinder(s,bath,f,kg){
 if(!kg)return;
 const old=activeMass(s),removed=s.mass*s.lost;
 const h=kg>0?s.material.heatCapacity*bath.t:s.h;
 bath.lost+=kg/bath.mass;
 heat(bath,kg*(bath.h-h));
 bath.solutes.binder-=kg;
 s.h=(old*s.h+kg*h)/(old+kg);
 s.mass+=kg;s.lost=removed/s.mass;
 Object.assign(s,phaseState(s.material,s.h));
 if(kg<0)f.cured*=1+kg/f.binder;
 f.binder+=kg;
}

export function steep(s,bath,dt,area=Math.min(s.area,bath.area)){
 const access=accessibility(s.material);
 if(!access||!bath.bulkWater||!bath.melt||bath.residue||!(area>0))return;
 s.immersed=true;
 const contact=unit(area/s.area)*bath.melt;
 const pores=Math.min(.23*activeMass(s),1.1*access*s.area);
 const uptake=Math.min(bath.bulkWater,Math.max(0,pores-s.water)*fraction(contact,dt));
 const solution=dissolved(bath);
 // Pore water lives outside substrate mass. Book the sensible enthalpy
 // crossing into that reservoir at the same time as the water.
 s.imbibedJ=(s.imbibedJ??0)+uptake*bath.h;
 bath.bulkWater-=uptake;bath.lost+=uptake/bath.mass;s.water+=uptake;
 const hot=unit((bath.t-326)/45)*unit((s.t-312)/45);
 if(!hot&&!s.treatment)return;
 const f=s.treatment??={binder:0,bleach:0,bond:0,flake:0,cured:0};
 f.cured??=0;
 const mass=activeMass(bath);
 if(hot){
  // Pigment loss depends on heat and extracting solute independently
  // of adhesion. Keep both products so cuts preserve colour fractions.
  if(f.pigment==null){
   const initial=.003*activeMass(s);
   f.pigment=initial*(1-f.bleach);
   f.colourless=initial*(f.white??0);
   f.faded=initial*f.bleach-f.colourless;
  }
  const exposure=hot*dt*contact*access;
  const faded=f.pigment*fraction(.16,exposure);
  f.pigment-=faded;f.faded+=faded;
  const extraction=solution.extractant/mass*unit((bath.t-336)/35);
  const total=f.pigment+f.faded+f.colourless;
  if(extraction>0){
   const removed=fraction(70*extraction,exposure);
   f.colourless+=(f.pigment+f.faded)*removed;
   f.pigment*=1-removed;f.faded*=1-removed;
   f.white=f.colourless/total;
  }
  f.bleach=1-f.pigment/total;
 }
 // Partition against the current concentration, including material
 // rinsed into this same bath. Cold water can dissolve a warm-set film.
 const capacity=Math.min(.12*(activeMass(s)-f.binder),.28*s.area)*access;
 const equilibrium=capacity*unit(solution.binder/mass/.23);
 const fill=equilibrium-f.binder;
 const soluble=1-.8*(f.binder?f.cured/f.binder:0);
 const kg=fill>0?Math.min(solution.binder,fill*fraction(.28*hot*contact,dt)):
  fill*fraction(.16*contact*soluble,dt);
 exchangeBinder(s,bath,f,kg);
}

export function setCoating(s,dt){
 const f=s.treatment;
 if(!f)return;
 // The film shares the pore water inventory, counted once in s.water.
 f.solvent=Math.min(s.water,.23*activeMass(s));
 const wet=(f.solvent+s.bulkWater)/activeMass(s);
 const dry=s.immersed||s.submerged?0:unit((.20-wet)/.135);
 cure(f,dry,dt);
 if(s.submerged&&!s.immersed&&f.binder){
  // Open sea is a reservoir. Retain the export and its energy for audit.
  const washed=(f.binder-.8*f.cured)*fraction(.16,dt);
  f.leached=(f.leached??0)+washed;f.leachedJ=(f.leachedJ??0)+washed*s.h;
  f.cured*=1-washed/f.binder;f.binder-=washed;
  s.lost+=washed/s.mass;
 }
 f.flake=f.bleach*dry;
 f.bond=coverage(f.cured,s.area,.13)*dry;
 f.shearPa=f.bond*(s.material.adhesion??0);
}

// Exchange solute for an equal mass of water across a liquid contact.
// The matrix, parcel mass and parcel momentum stay in place. Sensible
// heat crosses this same edge in exchangePair.
export function diffuse(a,b,area,dt){
 if(!a.melt||!b.melt||!a.bulkWater||!b.bulkWater)return;
 if(!a.solutes&&!b.solutes&&!soluteKeys.some(k=>a.material[k]||b.material[k]))return;
 const ca=dissolved(a),cb=dissolved(b),ma=activeMass(a),mb=activeMass(b);
 const mass=ma*mb/(ma+mb);
 const exchange=mass*fraction(.16*area*Math.min(a.melt,b.melt)/mass,dt);
 for(const name of soluteKeys){
  const kg=Math.max(-a.bulkWater,Math.min(b.bulkWater,exchange*(ca[name]/ma-cb[name]/mb)));
  ca[name]-=kg;cb[name]+=kg;
  a.bulkWater+=kg;b.bulkWater-=kg;
 }
}
