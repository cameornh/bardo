import {AIR_CAPACITY,clamp,ROOM,saturation} from './material-air.js';
import {bondFraction} from './thermal-strength.js';
import {boilingPoint,waterSaturationK} from './boiling.js';

export const WATER_LATENT=2.26e6;
// Enthalpy per kilogram of remaining substrate. The two plateaus absorb energy
// before temperature can rise again. A non-aqueous vapour stays out of humidity.
const vaporHeat=m=>WATER_LATENT*m.waterContent+(1-m.waterContent)*Math.max(180000,4*m.latentHeat);
export function enthalpyAt(m,t,liquid=t>m.meltingPoint){
 return m.heatCapacity*t+(liquid?m.latentHeat:0)+(t>m.boilingPoint?vaporHeat(m):0);
}
export function phaseState(m,h,boilK){
 const cp=m.heatCapacity,fusion=m.meltingPoint*cp,boil=(boilK??m.boilingPoint)*cp+m.latentHeat;
 const melt=m.latentHeat?clamp((h-fusion)/m.latentHeat,0,1):Number(h>=fusion);
 const latent=boilK!=null&&m.waterContent>.5?WATER_LATENT:vaporHeat(m);
 const gas=clamp((h-boil)/latent,0,1);
 return {t:Math.max(50,(h-melt*m.latentHeat-gas*latent)/cp),melt,gas};
}
export function surfaceState(material,key,position,area=1,mass=area*.008*material.density){
 mass=Math.max(.001,mass);area=Math.max(.001,area);
 const h=enthalpyAt(material,material.initialTemperature,material.initialTemperature>material.meltingPoint);
 return {material,key,position,area,mass,h,water:material.moisture*mass,fuel:material.fuelEnergy>0?1:0,
  bulkWater:material.waterContent*mass,lost:0,volts:0,electrode:null,watts:0,burning:0,scale:1,strength:1,finish:0,trapped:0,...phaseState(material,h)};
}
// Entrapment is the cloudy fraction of the total mass. Fast growth
// retains more inclusions. Melting removes them with the disappearing ice.
export const opticalIce=m=>m.waterContent>.5&&m.phase==='solid'&&m.opacity<1;
export function heat(s,joules,dt=.125){
 if(joules===0)return;
 const m=s.material,previous=s.melt;
 s.h=clamp(s.h+joules/activeMass(s),m.heatCapacity*50,enthalpyAt(m,12000));
 Object.assign(s,phaseState(m,s.h,s.boilK));
 if(m.waterContent>.5&&s.melt!==previous){
  const prior=s.trapped||0,frozen=previous-s.melt;
  if(frozen>0)s.trapped=(s.trapped||0)+m.waterContent*frozen*(-Math.expm1(-frozen/(.09*dt)));
  else s.trapped=prior*(1-s.melt)/(1-previous);
  if(s.depositBed&&s.trapped!==prior)s.depositBed.version++;
 }
}
export const activeMass=s=>Math.max(1e-9,s.mass*(1-s.lost));
// Recompute the local plateau without changing energy. A pressure drop
// alone can put a hot liquid into the two-phase interval.
export function conditionLiquid(s,pa){
 const m=s.material;
 s.pressurePa=pa;
 const water=clamp(s.bulkWater/activeMass(s),0,1);
 s.residue=m.waterContent>.5&&water<1e-7&&s.lost<1-1e-9;
 s.boilK=s.residue?Infinity:Math.max(m.meltingPoint,boilingPoint(m,pa,water));
 Object.assign(s,phaseState(m,s.h,s.boilK));
 if(s.residue)s.melt=0;
}

// Expel only the volatile component. The departing mass carries its own
// sensible heat as well as the latent heat consumed on the plateau.
export function ventLiquid(s,cell){
 // An earlier parcel in this heat step may already have raised the pressure.
 if(s.pocket&&s.pressurePa!==s.pocket.pressure)conditionLiquid(s,s.pocket.pressure);
 const m=s.material,wet=m.waterContent>.5;
 const mass=activeMass(s),liquidH=m.heatCapacity*s.boilK+m.latentHeat;
 const latent=wet?WATER_LATENT:vaporHeat(m);
 let kg=Math.min(mass,wet?s.bulkWater:mass,mass*Math.max(0,s.h-liquidH)/latent);
 if(kg>0&&s.pocket)kg=s.pocket.flash(s,kg,latent);
 if(!(kg>0))return 0;
 const water=wet?kg:Math.min(s.bulkWater,kg*s.bulkWater/mass);
 if(!s.pocket){cell.water+=water;cell.vapour+=kg-water;}
 s.bulkWater=Math.max(0,s.bulkWater-water);
 s.lost=Math.min(1,s.lost+kg/s.mass);
 const surplus=Math.max(0,mass*(s.h-liquidH)-kg*latent);
 if(mass-kg<=1e-9){
  s.h=liquidH;
  if(s.pocket)s.pocket.T+=surplus/s.pocket.capacity();
  else cell.heat+=surplus;
 }
 else s.h=liquidH+surplus/(mass-kg);
 if(s.pocket)s.pocket.boil(water,kg-water,8.314*latent/((m.vaporEntropy??88)*m.boilingPoint),s.t,liquidH+latent,s);
 conditionLiquid(s,s.pocket?.pressure??s.pressurePa);
 return kg;
}
export const poreMass=s=>Math.max(.000001,s.area*.008*s.material.porosity*1000);
const mobility=m=>m.permeability/(m.permeability+1e-12);
// Condensate already exchanges with the gas on its side of a wall.
// The other side and pore contacts can spend only the remaining water.
const mobileWater=s=>Math.max(0,s.water-(s.condensateKg??0));
// Kilograms that can leave the pores and form a free film. Saturated
// retention is the same reservoir used by uptake, drying and condensation.
export const retainedWater=s=>poreMass(s)*s.material.waterAffinity*(1-s.melt)*(1-.78*(s.treatment?.bleach??0));
export function surfaceWater(s){
 const held=s.porousBed?Math.max(s.mass*s.material.moisture,retainedWater(s)):s.mass*s.material.moisture;
 return Math.max(0,s.water-held);
}
export function addWater(s,kg){
 const absorbed=Math.min(kg,Math.max(0,poreMass(s)*s.material.waterAffinity+.08*s.area-s.water));
 s.water+=absorbed;return absorbed;
}
export function react(s,air,cell,dt,windSpeed,fire){
 const m=s.material,gas=air.read(cell),mass=activeMass(s),cap=mass*m.heatCapacity;
 let vaporized=0;
 if(s.boilK)s.evaporated=0;
 s.burning=0;
 if(fire&&(s.submerged||s.immersed)){
  s.spectrum=null;s.flameW=s.glowW=s.smokeRate=0;
  if(s.sparkJ)fire.quench(s);
 }
 // A submerged surface exchanges with the contacting liquid through the graph.
 const chamber=fire&&!s.pocket&&fire.world?.liquids?.pressureSolver?.chamber?.(s);
 if(s.pocket)s.pocket.evaporate(s,dt);
 else if(chamber){
  // Wall-film exchange is on the pressure clock. A sealed fuel must
  // never see the outdoor oxygen, wind, humidity or tracer reservoir.
  s.spectrum=null;s.flameW=s.glowW=s.smokeRate=0;
  if(s.position.y<=chamber.surfaceAt(s.position)||s.immersed)fire.quench(s);
  else if(s.water||s.sparkJ||s.fuel>0){
   const local={water:0,heat:0},port=chamber.reactionSite(s);
   const boiling=waterSaturationK(chamber.pressure);
   const steam=Math.min(mobileWater(s),Math.max(0,s.t-boiling)*cap/WATER_LATENT);
   s.water-=steam;heat(s,-steam*WATER_LATENT);
   local.water=steam;
   fire.react(s,local,dt,0,chamber.T,port);
   if(local.water||local.heat)port.supply(0,0,0,local.heat,local.water);
   vaporized+=local.water;
  }
 }else if(!s.submerged&&!s.immersed){
 const absolute=Math.min(1600,s.t),room=Math.min(1600,gas.temperature);
 const exposed=s.area*(1+(s.treatment?.bleach??0));
 const conv=(8+2*Math.sqrt(windSpeed))*exposed;
 const radiative=m.emissivity*5.67e-8*exposed*(absolute+room)*(absolute*absolute+room*room);
 const capacity=cap*AIR_CAPACITY/(cap+AIR_CAPACITY),exchange=(gas.temperature-s.t)*capacity*(-Math.expm1(-dt*(conv+radiative)/capacity));
 heat(s,exchange,dt);cell.heat-=exchange;
 // Liquid on a hot face can flash to steam even in saturated air. Take the
 // latent heat from the substrate, including energy stored in phase changes.
 const filmK=s.filmK??(s.pressurePa?waterSaturationK(s.pressurePa):373.15);
 if(s.t>filmK&&(s.water>0||s.stock?.film)){
  const excess=mass*(s.h-enthalpyAt(m,filmK));
  const capacity=Math.max(0,excess)/WATER_LATENT;
  const film=s.stock?.film?.vaporize(capacity,WATER_LATENT)??0;
  const pores=Math.min(mobileWater(s),Math.max(0,capacity-film));
  const steam=pores+film;
  vaporized+=steam;
  s.water-=pores;cell.water+=steam;heat(s,-steam*WATER_LATENT);
 }
 const roomWet=gas.water/saturation(s.t),wet=s.water/poreMass(s);
 // Free film evaporates; pores retain water according to affinity. At the
 // dew point even a non-porous surface condenses a thin film.
 const target=retainedWater(s)*clamp(roomWet,0,1);
 const transfer=s.area*dt*(1+3*(s.treatment?.bleach??0))*(.00015+.003*mobility(m))*(1+.14*Math.sqrt(windSpeed));
 let uptake=0;
 const free=mobileWater(s);
 if(roomWet>1||free<target){
  uptake=Math.min(gas.water,Math.max(0,target-free)+Math.max(0,roomWet-1)*.008*s.area,
   transfer*(Math.max(0,roomWet-1)+m.waterAffinity*mobility(m)*Math.max(0,roomWet-wet)));
 }else{
  const demand=transfer*Math.max(0,1-roomWet)*(1+Math.max(0,s.t-330)*.13);
  uptake=-Math.min(free,Math.max(0,free-target),demand,(s.t-50)*cap/WATER_LATENT);
 }
 s.water+=uptake;cell.water-=uptake;heat(s,uptake*WATER_LATENT);
 if(uptake<=0&&s.melt>0&&s.bulkWater>0&&roomWet<1&&!(s.boilK&&s.gas)){
  const evap=Math.min(s.bulkWater,Math.max(0,.985-s.lost)*s.mass,
   s.area*dt*.00065*(1-roomWet)*(1+.18*Math.sqrt(windSpeed))*s.melt,
   (s.t-50)*cap/WATER_LATENT);
  if(s.boilK)s.evaporated+=evap;
  s.lost+=evap/s.mass;s.bulkWater-=evap;cell.water+=evap;heat(s,-evap*WATER_LATENT);
 }
 // Boil off only the vapour supported by the enthalpy balance. The
 // remaining mass retains its enthalpy on the liquid side of the plateau.
 if(!s.boilK&&s.gas>0&&s.lost<.985){
  const fraction=Math.min(.985-s.lost,(1-s.lost)*s.gas);
  const evaporated=s.mass*fraction;
  vaporized+=evaporated;
  const liquidH=m.heatCapacity*m.boilingPoint+m.latentHeat;
  s.h=Math.max(liquidH,(mass*s.h-evaporated*(liquidH+vaporHeat(m)))/Math.max(1e-9,mass-evaporated));
  const waterVapour=Math.min(s.bulkWater,evaporated*s.bulkWater/Math.max(.0001,mass));
  s.lost+=fraction;s.bulkWater-=waterVapour;cell.water+=waterVapour;cell.vapour+=evaporated-waterVapour;
  Object.assign(s,phaseState(m,s.h));
 }
 const ignition=clamp((s.t-m.ignitionTemperature)/45,0,1),dry=1/(1+30*(s.water+s.bulkWater)/mass);
 if(fire&&m.fuelEnergy>0){
  fire.react(s,cell,dt,windSpeed,gas.temperature);
 }else if(ignition>0&&s.fuel>0&&m.burnRate>0&&gas.oxygen>0){
  const oxygenPerKg=Math.max(.1,m.fuelEnergy/13e6);
  const kg=Math.min(s.fuel*mass,mass*m.burnRate*dt*ignition*dry*dry,gas.oxygen/oxygenPerKg);
  s.burning=kg/dt; s.fuel=Math.max(0,s.fuel-kg/mass);
  cell.oxygenUsed+=kg*oxygenPerKg;cell.smoke+=kg*m.smokeYield;
  const energy=kg*m.fuelEnergy;heat(s,energy*.32);cell.heat+=energy*.68;
 }
 }
 if(s.boilK){
  const vapor=ventLiquid(s,cell);
  s.evaporated+=vapor;vaporized+=vapor;
  if(s.residue)s.melt=0;
 }
 const char=m.fuelEnergy>0?1-s.fuel:0;
 const wetFinish=1-Math.exp(-surfaceWater(s)/(s.area*.12));
 s.finish=clamp(.92*char+.28*wetFinish,0,.96);
 s.scale=clamp(1+m.expansion*(s.t-m.initialTemperature),.86,1.18);
 s.strength=fire&&m.fuelEnergy>0?bondFraction(m,s):clamp((1-.97*s.melt)*(1-s.lost)*(m.fuelEnergy>0?.06+.94*s.fuel:1),.002,1);
 return vaporized;
}
export function exchangePair(a,b,area,dt){
 const ma=a.material,mb=b.material;
 const k=(2*ma.thermalConductivity*mb.thermalConductivity)/(ma.thermalConductivity+mb.thermalConductivity||1);
 const ca=activeMass(a)*ma.heatCapacity,cb=activeMass(b)*mb.heatCapacity,c=ca*cb/(ca+cb);
 // Circulation shortens the conductive boundary layer in a liquid.
 const length=(a.boilK&&a.melt||b.boilK&&b.melt) ? .0006 : .016;
 // Keep wicking and solute contacts, but never count a submerged
 // wall's conductive area twice once its bath is resolved.
 const resolved=a.pocket?.bath?.walls.some(w=>w.s===b)||b.pocket?.bath?.walls.some(w=>w.s===a);
 const q=resolved?0:(b.t-a.t)*c*(-Math.expm1(-dt*k*area/(length*c)));
 heat(a,q,dt);heat(b,-q,dt);
 const wa=mobileWater(a)/poreMass(a),wb=mobileWater(b)/poreMass(b);
 const [from,to]=wa>wb?[a,b]:[b,a];
 const amount=Math.min(mobileWater(from),Math.abs(wa-wb)*dt*area*.075*mobility(to.material)*to.material.waterAffinity);
 from.water-=addWater(to,amount);
 for(const [source,sink] of [[a,b],[b,a]])if(!sink.boilK&&!sink.immersed&&source.melt>0&&source.bulkWater>0){
  const available=Math.max(0,.985-source.lost)*source.mass;
  const accepted=addWater(sink,Math.min(available,source.bulkWater,dt*area*source.melt*mobility(sink.material)*sink.material.waterAffinity));
  source.bulkWater-=accepted;source.lost+=accepted/source.mass;
 }
}
const conductivity=s=>s.material.electricalConductivity*(1-.99*s.material.waterContent*(1-s.melt))+.13*s.material.waterAffinity*clamp(s.water/poreMass(s),0,1);
export function conductance(a,b,area){
 const x=conductivity(a),y=conductivity(b);
 return area/(.016/Math.max(1e-16,x)+.016/Math.max(1e-16,y)+.0005);
}
// Solve a symmetric conductance graph with diagonal boundary terms.
export function solvePotential(diag,rhs,v,edges){
 const n=diag.length,r=new Float64Array(n),p=new Float64Array(n),ap=new Float64Array(n);
 const apply=(x,out)=>{for(let i=0;i<n;i++)out[i]=diag[i]*x[i];for(const {a,b,g} of edges){out[a.index]-=g*x[b.index];out[b.index]-=g*x[a.index];}};
 apply(v,ap);let rz=0;
 for(let i=0;i<n;i++){r[i]=rhs[i]-ap[i];p[i]=r[i]/diag[i];rz+=r[i]*p[i];}
 for(let iter=0;iter<Math.min(n,64)&&rz>1e-15;iter++){
  apply(p,ap);let denom=0;for(let i=0;i<n;i++)denom+=p[i]*ap[i];
  if(denom<1e-24)break;
  const alpha=rz/denom;let next=0;
  for(let i=0;i<n;i++){v[i]+=alpha*p[i];r[i]-=alpha*ap[i];next+=r[i]*r[i]/diag[i];}
  for(let i=0;i<n;i++)p[i]=r[i]/diag[i]+next/rz*p[i];rz=next;
 }
}

// Backward-Euler RC network. Jacobi-preconditioned conjugate gradients solve
// connected conductors together. Currents and heat use the same voltage drop.
export function chargeNetwork(nodes,edges,dt){
 const n=nodes.length;if(!n)return;
 const diag=new Float64Array(n),rhs=new Float64Array(n),v=new Float64Array(n);
 for(let i=0;i<n;i++){
  const s=nodes[i],c=.004*s.area/dt; s.watts=0;s.index=i;
  diag[i]=c+1e-8;rhs[i]=c*s.volts;v[i]=s.volts;
  if(s.electrode!=null){diag[i]+=8;rhs[i]+=8*s.electrode;}
 }
 for(const e of edges){e.g=conductance(e.a,e.b,e.area);diag[e.a.index]+=e.g;diag[e.b.index]+=e.g;}
 solvePotential(diag,rhs,v,edges);
 for(let i=0;i<n;i++)nodes[i].volts=v[i];
 for(const {a,b,g} of edges){
  const half=.5*g*(a.volts-b.volts)**2;
  a.watts+=half;b.watts+=half;heat(a,half*dt);heat(b,half*dt);
 }
}

// Smooth conductors reflect the scene; transmissive solids use the finite-volume optical pass.
export const solidOptics=m=>m.phase==='solid'&&(opticalIce(m)||(m.opacity<.98&&m.ior>1.001)||(m.metallic>=.985&&m.roughness<=.10));
