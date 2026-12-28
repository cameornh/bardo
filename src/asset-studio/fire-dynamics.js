// Live combustion. The material clock owns all reaction and transport budgets.
// Display samples never consume fuel, supply heat or seed the physical RNG.
import {AIR_OXYGEN,OXYGEN_ENERGY,clamp} from './material-air.js';
import {activeMass,addWater,heat,surfaceState} from './material-reactions.js';
import {nearbyFuel} from './lightning-heat.js';
import {FirePlume,flameProfile} from './fire-plume.js';
import {flameSpectrum} from './fire-spectrum.js';
import {hotSkin,advanceSkin,disperse} from './particle-heat.js';
import {Firebrands} from './firebrands.js';

const fraction=x=>clamp(x,0,1);
const capacity=192;
const initial=()=>({releasedJ:0,pyrolysisJ:0,airJ:0,solidJ:0,escapedJ:0,transportJ:0,burnedKg:0,oxygenKg:0,smokeKg:0,ventedKg:0});

// Surface flux into the decomposition front of a charring porous fuel.
// Resistance of the residual char is in series with the hot surface film.
// The effective heat of gasification includes surface losses. This bounds
// transport, not an extra heat sink on top of the enthalpy balance below.
export function frontFlux(m,incident,charKgPerArea){
 const rho=m.charDensity??.32*m.density;
 const layer=charKgPerArea/rho;
 const k=m.charConductivity??.12;
 const resistance=1+100*layer/k;
 return Math.max(0,incident)/(resistance*(m.effectiveGasificationHeat??3.35e6));
}

export class FireDynamics{
 constructor(world,seed=2187){
  this.world=world;
  this.brands=new Firebrands(seed);
  this.sound=[];this.scars=new Map();
  this.flux=[];this.totals=initial();this.exhausted=new Map();
  this.plume=world.plume=new FirePlume(this.brands);
 }
 // Dormant natural vegetation and wrack share the lightning heat sites.
 // Preserve spent fuel even when a cool site leaves the active window.
 admit(p){
  const l=this.world.lightning,sites=l.sites;
  if(sites.has(p.key))return sites.get(p.key);
  if(sites.size>=capacity){
   let cold;
   for(const s of sites.values()){
    if(!s.treatment&&s.t<340&&!s.burning&&!s.sparkJ&&!this.brands.list.some(b=>b.rest===s)&&s!==this.world.probe&&(!cold||s.t<cold.t))cold=s;
   }
   if(!cold)return null;
   if(cold.fuel<1)this.exhausted.set(cold.key,[cold.fuel,cold.charFuel??0]);
   sites.delete(cold.key);
  }
  const kg=p.mass??p.stock?.mass??p.wrack?.mass;
  const mass=kg>0?kg:undefined;
  // Thin strands only occupy part of their footprint.
  const surface=p.area??p.stock?.area??Math.PI*p.r*p.r;
  const thickness=p.stock?.area ? .005 : .008;
  const area=p.area??(mass?Math.min(surface,mass/(thickness*p.material.density)):surface);
  const s=surfaceState(p.material,p.key,p.position,area,mass);
  // The coarse surface defaults should never add material to a shaving.
  if(mass&&mass<s.mass){
   s.water*=mass/s.mass;s.bulkWater*=mass/s.mass;s.mass=mass;
  }
  if(area>0)s.area=area;
  s.radius=p.r;s.offset=p.offset;s.saltExposure=p.saltExposure;
  // A dormant fuel bed has many thin surfaces inside its 8 mm inventory.
  // For resolved pieces use the volume to exposed area ratio instead.
  const resolved=p.stock?.area||p.area||mass&&!p.wrack;
  s.skinDepth=p.skinDepth??(resolved?undefined:.00015);
  if(p.stock){
   s.stock=p.stock;s.fuel=p.stock.fuel;s.charFuel=p.stock.charFuel;
   if(p.stock.moisture!=null)s.water=p.stock.moisture*s.mass;
  }
  if(p.wrack){
   s.wrack=p.wrack;
   if(p.wrack.fuel!=null){s.fuel=p.wrack.fuel;s.charFuel=p.wrack.charFuel??0;}
   s.water+=(.065*s.mass-s.water)*p.wrack.exposure;
  }
  if(this.exhausted.has(p.key))[s.fuel,s.charFuel]=this.exhausted.get(p.key);
  const wet=Math.max(p.soilWetness??0,l.weather.fuelWetness??0);
  addWater(s,Math.max(0,.4*wet*s.mass-s.water));
  sites.set(p.key,s);
  return s;
 }
 discover(sim,x,z,radius){
  sim.stand?.wakeFragments?.({x,z},radius);
  for(const p of nearbyFuel(sim,x,z)){
   if(Math.hypot(p.position.x-x,p.position.z-z)<radius+p.r)this.admit(p);
  }
 }
 prepare(sim){
  // Discover downwind neighbours on the simulation clock. Tile generation
  // can be expensive, so visit a bounded number of new footprints per tick.
  if(this.world.lightning&&sim.stand&&sim.sand?.landscape){
   let budget=2;
   for(const {site:s} of this.flux){
    const p=s.position;
    if(s.firePatch&&s.firePatch.distanceToSquared(p)<.25)continue;
    s.firePatch=p.clone();
    this.discover(sim,p.x,p.z,1.25);
    if(!--budget)break;
   }
  }
  this.flux.length=0;this.sound.length=0;
 }
 quench(s){disperse(s);}
 react(s,c,dt,wind,airK,port){
  s.spectrum=null;
  s.flameW=s.glowW=s.smokeRate=0;
  const m=s.material;
  if(!(s.fuel>0&&m.burnRate>0)){
   if(s.sparkJ)disperse(s);
   return;
  }
  const mass=activeMass(s),wet=(s.water+s.bulkWater)/mass;
  const front=s.sparkJ?hotSkin(s,c):null;
  const temperature=front?.t??s.t;
  if(!front&&temperature<=Math.min(420,m.ignitionTemperature-100))return;
  const dry=1/(1+26*(front?s.bulkWater/mass:wet))**2;
  const available=port?.oxygen??Math.max(0,AIR_OXYGEN-c.oxygenUsed),o2=port?.fraction??available/AIR_OXYGEN;
  const t=this.totals,energy=m.fuelEnergy;
  // Char and unconverted solid are fractions of the *same* inventory.
  // A porous solid leaves a reactive char skeleton. Liquids and wax do not.
  const porous=m.phase==='solid'&&m.porosity>.1;
  const coal=Math.min(s.fuel,s.charFuel??0)*mass;
  const activation=fraction((temperature-m.ignitionTemperature+42)/90);
  const area=front?.area??s.stock?.activeArea??s.area;
  if(!(area>0))return;
  const limit=.014+.009*fraction(m.burnRate/.08);
  // The bulk site has one temperature. Resolve a driving temperature
  // drop to the cooler interior, approximated at its initial temperature.
  const resistance=.005+Math.min(.0015,front?.d??Infinity)/Math.max(.001,m.thermalConductivity);
  const incident=(temperature-m.initialTemperature)/resistance;
  const surface=porous?Math.min(limit,frontFlux(m,incident,coal/area)):limit;
  const rate=Math.min(mass*m.burnRate,area*surface);
  const pyrolysis=rate*activation*dry;
  const accessible=front?Math.min(front.kg,s.sparkJ/160000):mass;
  const decomposed=Math.max(0,Math.min(s.fuel*mass-coal,accessible,pyrolysis*dt));
  const residue=porous?decomposed*(.12+.10*fraction(m.porosity)):0;
  const gas=decomposed-residue;
  const mixing=fraction((o2-.46)/.35)*fraction((temperature-m.ignitionTemperature+14)/45);
  const flaming=port?0:Math.min(gas*mixing,available*OXYGEN_ENERGY/energy);
  const oxidation=fraction((temperature-405)/135)*fraction(o2/.55)*dry;
  const glowing=Math.min(coal,Math.max(0,available*OXYGEN_ENERGY/energy-flaming),
   dt*area*.0029*oxidation*(.78+.11*Math.sqrt(wind))*fraction(coal/(.012*mass)));
  if(!decomposed&&!glowing){
   if(front)advanceSkin(s,front,c,dt,wind,airK,0);
   return;
  }
  const burned=flaming+glowing,vented=gas-flaming;
  if(glowing&&!port)this.plume.ash.shed(s,glowing,flameProfile(flaming*energy/dt,area));
  const smoke=Math.min(burned,m.smokeYield*(flaming*(1+1.6*(1-mixing))+glowing*2.3));
  const q=burned*energy,oxygen=q/OXYGEN_ENERGY;
  s.fuel=Math.max(0,s.fuel-(gas+glowing)/mass);
  s.charFuel=clamp((coal+residue-glowing)/mass,0,s.fuel);
  if(s.key?.startsWith?.('crown/')){
   const scar=this.scars.get(s.key)??{x:s.position.x,z:s.position.z};
   scar.blackening=Math.min(1,2.8*(1-s.fuel+s.charFuel));
   this.scars.set(s.key,scar);
  }
  if(port){
   // Route the volatile fraction to the local gas reaction instead of
   // consuming the oxygen here too. Char oxidises on its own surface.
   const cost=Math.min(decomposed*160000,front?s.sparkJ:Math.max(0,(s.t-50)*mass*m.heatCapacity));
   const sensible=Math.min((gas+glowing)*900*temperature,Math.max(0,(s.t-50)*mass*m.heatCapacity-(front?0:cost)));
   const retained=.27*q;
   if(front){
    s.dryKg=Math.max(0,s.dryKg-decomposed);
    advanceSkin(s,front,c,dt,0,airK,retained-cost);heat(s,-sensible);
   }else heat(s,retained-cost-sensible);
   port.supply(gas,glowing,oxygen,sensible+q-retained,0);
   s.burning=glowing/dt;
   t.oxygenKg+=oxygen;t.burnedKg+=glowing;t.pyrolysisJ+=cost;
   t.releasedJ+=q;t.solidJ+=retained;t.airJ+=q-retained;
   return;
  }
  s.burning=burned/dt;s.smokeRate=(smoke+.14*vented)/dt;
  s.flameW=flaming*energy/dt;s.glowW=glowing*energy/dt;
  if(flaming>0)s.spectrum=flameSpectrum(s,mixing,o2,wet,airK);
  c.oxygenUsed+=oxygen;c.smoke+=smoke+.14*vented;c.vapour+=.86*vented;
  t.ventedKg+=vented;t.oxygenKg+=oxygen;t.burnedKg+=burned;t.smokeKg+=smoke+.14*vented;
  t.releasedJ+=q;
  // Fraction retained by hot solids, radiated and carried in the plume.
  // Converting unburned material to vapour withdraws sensible heat too.
  const outgoing=(flaming*.32+glowing*.19)*energy;
  const returned=(front?.returnView??0)*outgoing;
  const retained=(flaming*.095+glowing*.27)*energy+returned;
  const availableHeat=front?s.sparkJ:Math.max(0,(s.t-355)*mass*m.heatCapacity);
  const spent=Math.min(decomposed*160000,availableHeat);
  t.pyrolysisJ+=spent;
  if(front){
   s.dryKg=Math.max(0,s.dryKg-decomposed);
   advanceSkin(s,front,c,dt,wind,airK,retained-spent);
  }else heat(s,retained-spent);
  t.solidJ+=retained;
  if(q>0){
   const radiant=outgoing-returned;
   this.flux.push({site:s,c,radiant,plume:q-radiant-retained,soot:smoke+.14*vented});
  }
 }
 transfer(sim,nodes,dt){
  const t=this.totals,wind=sim.wind,rad=wind.heading*Math.PI/180;
  const currents=this.world.air.currents,patch=this.plume.patch;
  const solver=this.world.liquids?.pressureSolver;
  if(patch?.grid)for(const b of nodes){
   if(!b.area||b.submerged||b.pocket||b.burning||solver?.chamber?.(b))continue;
   const J=patch.contact(b,dt);
   t.airJ-=J;t.transportJ+=J;
  }
  patch?.plan(sim,this.flux,dt);
  for(const {site:s,c,radiant,plume,soot} of this.flux){
   const p=s.position,area=s.stock?.activeArea??s.area,profile=flameProfile(s.flameW,area);
   // Sample the carrier half way up the reaction zone. The subcell jet
   // still supplies rise. Resolved motion can deflect or reverse the plume.
   const flow=patch?.sample(p.x,p.y+.5*profile.height,p.z,this.local??={})??
    currents?.sample(p.x,p.y+.5*profile.height,p.z,this.velocity??={});
   const speed=flow?Math.hypot(flow.x,flow.z):wind.speed;
   const wx=flow&&speed?flow.x/speed:Math.cos(rad),wz=flow&&speed?flow.z/speed:Math.sin(rad);
   const rise=Math.sqrt(Math.max(.05,profile.height)*9.81)+(flow?.y??0);
   const tilt=Math.min(2.5,.36*speed/Math.max(.05,Math.abs(rise)));
   const phase=2*Math.PI*profile.hz*(sim.time??0)+.7*p.x+.48*p.z;
   const pulse=flow?1:1+.45*Math.sin(phase)+.18*Math.sin(1.61*phase);
   const reach=Math.min(3,Math.max(.28,profile.height*1.45));
   // Resolve centimetre-scale fuel instead of diluting its radiation
   // over the minimum footprint used for coarse vegetation patches.
   const fine=!!s.stock?.area;
   const near=[],r0=Math.max(fine?.0004:.018,area/Math.PI);
   const plumeArea=r0+(fine?.0016:.01);
   let sumR=0,sumC=0;
   // View factors and intermittent hot gas contact are gathered before
   // distributing energy. Subdivision cannot multiply the transfer budget.
   for(const b of nodes){
    if(b===s||b.submerged||!b.area||b.pocket||solver?.chamber?.(b))continue;
    const q=b.position,dx=q.x-p.x,dz=q.z-p.z,dy=q.y-p.y;
    const d2=dx*dx+dy*dy+dz*dz;
    if(d2>9||d2<1e-8)continue;
    const resolved=patch?.contains(p);
    if(resolved&&patch.occluded(p,q))continue;
    const across=dx*wz-dz*wx,along=dx*wx+dz*wz;
    const projected=Math.min(.45,b.area/(4*Math.PI*(d2+r0)))*b.material.emissivity;
    const axial=rise<0?-dy:dy;
    const center=Math.max(.08,axial+.12)*tilt;
    const width=.25*r0+.026*reach*reach;
    const contact=!(resolved&&patch.contains(q))&&s.flameW>0&&d2<reach*reach&&axial>-.16&&axial<reach
     ? pulse*Math.exp(-(across*across+(along-center)**2)/width)*Math.min(1,b.area/plumeArea) : 0;
    if(projected+contact<.0001)continue;
    near.push({b,projected,contact});sumR+=projected;sumC+=contact;
   }
   const r=radiant/Math.max(1,sumR),k=.28*plume/Math.max(1,sumC);
   for(const {b,projected,contact} of near)heat(b,r*projected+k*contact);
   const toAir=plume-k*sumC;
   if(patch?.deposit(s,toAir,soot))c.smoke-=soot;
   else c.heat+=toAir;
   t.airJ+=toAir;t.escapedJ+=Math.max(0,radiant-r*sumR);
   t.transportJ+=r*sumR+k*sumC;
   this.brands.shed(s,dt,profile,sim);
  }
 }
 snapshot(){
  const p=this.plume,b=this.brands;
  return {backend:'CPU · thermal cells and firebrands',plumeSpacing:p.patch?.grid?.h??0,...this.totals,flameKW:p.totals[0]/1000,
   glowKW:p.glowW/1000,smokeGps:p.totals[1]*1000,heightM:p.height,puffHz:p.puffHz,
   sources:p.sources.length,brands:b.list.length,...b.stats};
 }
}
