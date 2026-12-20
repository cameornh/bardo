// A sub-grid contact heats a skin of the existing site. Only excess joules
// live here. The skin does not own a second copy of the fuel or pore water.
import {activeMass,heat,addWater} from './material-reactions.js';
import {ROOM} from './material-air.js';

const latent=2.26e6,waterCp=4180;
const diffusivity=m=>m.thermalConductivity/(m.density*m.heatCapacity);
const surface=s=>s.stock?.activeArea??s.stock?.area??s.area;
function depth(s,age){
 const rho=s.material.density;
 const full=activeMass(s)/(rho*(s.stock?.area??s.area));
 return Math.min(full,s.skinDepth??Infinity,2*Math.sqrt(diffusivity(s.material)*age));
}

// Mean hot area and its first time moment. Equal-age impacts combine
// additively until their footprints fill the sample. On cutting or remeshing,
// partition all extensive terms by the same weights as the substrate.
export const patchLoads=['sparkJ','hotArea','areaTime','dryKg','priorWater','faceWater'];
export function sharePatch(dest,source,share){
 if(!source.sparkJ)return;
 for(const name of patchLoads)dest[name]=(dest[name]??0)+share*(source[name]??0);
}
export function disperse(s){
 if(s.sparkJ)heat(s,s.sparkJ);
 for(const name of patchLoads)s[name]=0;
}

export function contactSkin(s,footprint,seconds){
 const through=depth(s,seconds);
 const lateral=.42*Math.sqrt(diffusivity(s.material)*seconds);
 const area=Math.min(surface(s),Math.PI*(Math.sqrt(footprint/Math.PI)+lateral)**2);
 return {area,through,kg:Math.min(activeMass(s),area*through*s.material.density)};
}

export function depositHeat(s,joules,footprint,seconds,rainFlux=0,resting=false){
 if(!(joules>0))return;
 if(!s.fuel||s.submerged||s.immersed||!(footprint>0&&seconds>0&&surface(s)>0)){
  heat(s,joules);return;
 }
 // A resting ember refreshes one spot. Its area and age already
 // advance on the material clock between deposits.
 if(resting&&s.sparkJ&&s.hotArea){s.sparkJ+=joules;return;}
 const {area}=contactSkin(s,footprint,seconds);
 const prior=s.hotArea??0,total=prior+area;
 s.hotArea=Math.min(surface(s),total);
 // Intercepted rain is on the outside, before it has time to soak in.
 // Estimate the share of existing water on a freshly contacted face
 // from the rain flux and a 15 s drainage time. Count it only once.
 const film=rainFlux*15*(s.hotArea-prior);
 if(film>0){
  const face=(s.faceWater??0)+film;
  addWater(s,Math.max(0,face-s.water));
  s.faceWater=Math.min(s.water,face);
 }
 s.areaTime=((s.areaTime??0)+area*seconds)*s.hotArea/total;
 s.sparkJ=(s.sparkJ??0)+joules;
}

// A hot fragment's sensible energy sets its size at the assumed launch
// temperature. Estimate the heat lost during one contact using the particle's
// areal heat capacity. A fast rebound shortens residence on the surface.
export function mineralContact(s,initialJ,flightS,speed,rainFlux=0){
 const volumetric=3e6,r=Math.cbrt(3*initialJ/(4*Math.PI*volumetric*1400));
 const tau=volumetric*r/(3*1100);
 const seconds=tau/(1+speed*.25);
 const incident=initialJ*Math.exp(-3*flightS*.00011/r);
 const footprint=Math.PI*r*r;
 // The target cannot become hotter than the fragment supplying heat.
 // Bound the exchange by their common temperature, allowing for the
 // local water film's sensible heat and vaporisation plateau.
 const particle=initialJ/1400,delta=ROOM+incident/particle-s.t;
 const {kg}=contactSkin(s,footprint,seconds);
 const solid=kg*s.material.heatCapacity,water=kg*s.water/activeMass(s);
 const rise=Math.max(0,(s.filmK??373.15)-s.t);
 const energy=particle*delta;
 const wet=solid+water*waterCp;
 const equilibrium=Math.max(0,energy/(particle+wet));
 let bound=wet*equilibrium;
 if(equilibrium>rise){
  const vapour=water*(waterCp*rise+latent);
  const final=Math.max(rise,(energy-vapour)/(particle+solid));
  bound=energy-particle*final;
 }
 const transferred=Math.max(0,Math.min(bound,particle*delta*(-Math.expm1(-seconds/tau))));
 depositHeat(s,transferred,footprint,seconds,rainFlux);
 return {incident,transferred,seconds,footprint};
}

// Evaluate the struck material before it has had a full material tick to
// diffuse into the interior. Water already driven off stays off that patch.
// Incoming rain, immersion and a fresh pour can wet it again.
export function hotSkin(s,cell){
 const m=s.material,area=Math.min(surface(s),s.hotArea??0);
 if(!(area>0)||s.t>=m.ignitionTemperature||s.submerged||s.immersed){
  disperse(s);return;
 }
 const age=s.areaTime/s.hotArea,d=depth(s,age);
 const mass=activeMass(s),kg=Math.min(s.fuel*mass,m.density*area*d);
 if(!(kg>0)){disperse(s);return;}
 const cap=kg*m.heatCapacity;
 const dry=Math.min(kg,s.dryKg??0);
 const wet=(s.water+s.bulkWater)/mass;
 const added=Math.max(0,s.water-(s.priorWater??s.water));
 const film=Math.min(s.water,s.faceWater??0);
 const water=Math.min(s.water,film+(kg-dry)*(s.water-film)/mass+dry*added/mass);
 s.faceWater=0;
 const rise=Math.max(0,(s.filmK??373.15)-s.t);
 const cost=latent+waterCp*rise;
 const steam=Math.min(water,Math.max(0,s.sparkJ-cap*rise)/cost);
 s.water-=steam;cell.water+=steam;
 // The gas ledger stores sensible heat separately from water vapour.
 cell.heat+=steam*waterCp*rise;
 s.sparkJ-=steam*cost;
 s.priorWater=s.water;
 const t=s.t+s.sparkJ/cap;
 if(water>steam||t<=Math.min(405,m.ignitionTemperature-42)){
  disperse(s);return;
 }
 s.dryKg=kg;
 // The projected footprint sees free sky. Excess area in a folded
 // fuel bed sees other surfaces through part of the lower hemisphere.
 const projected=Math.min(1,s.area*s.material.density*(s.skinDepth??Infinity)/mass);
 const returnView=.5*(1-m.porosity)*(1-projected);
 return {area,age,d,kg,t,wet,returnView};
}

// Return heat to the parent and the air, then advance the front into
// colder fuel. Its lateral spread is bounded by diffusion and the energy
// available to heat and dry the next annulus. Depth continues to grow in
// thick stock even with no flame or neighbouring material to heat.
export function advanceSkin(s,f,cell,dt,wind,airK,netJ){
 const m=s.material;
 s.sparkJ+=netJ;
 const temperature=Math.min(1600,f.t);
 const conv=(8+2*Math.sqrt(wind))*(temperature-airK);
 const radiation=m.emissivity*5.67e-8*(temperature**4-airK**4);
 // Within a bed of fibres much of the emission lands back on the
 // surrounding fibres. Only the open fraction exchanges with free air.
 const escape=1-f.returnView;
 const loss=Math.min(s.sparkJ,Math.max(0,conv+radiation)*f.area*dt*escape);
 s.sparkJ-=loss;cell.heat+=loss;
 const age=f.age+dt,through=depth(s,age);
 const heatPerKg=m.heatCapacity*Math.max(1,m.ignitionTemperature+60-s.t);
 const budget=Math.max(0,s.sparkJ-f.area*through*m.density*heatPerKg);
 const next=heatPerKg+f.wet*(latent+waterCp*Math.max(0,373.15-s.t));
 const radius=Math.sqrt(f.area/Math.PI)+2*Math.sqrt(diffusivity(m)*dt);
 s.hotArea=Math.min(surface(s),Math.PI*radius*radius,f.area+budget/(through*m.density*next));
 s.areaTime=s.hotArea*age;
 if(!s.sparkJ||!s.fuel||s.hotArea>=surface(s)&&through*m.density*s.hotArea>=activeMass(s)*s.fuel)disperse(s);
}
