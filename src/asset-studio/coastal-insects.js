import {solarGeometry} from './coastal-climate.js';

const sat=x=>Math.max(0,Math.min(1,x));
const windowAt=(day,start,end,ramp)=>sat((day-start)/ramp)*sat((end-day)/ramp);
const summer=day=>windowAt(day,171,310,19);
const cricket='sand-field-cricket', cone='marsh-conehead';
export const insectSounds=new Set([cricket,cone]);

// Relative stage abundance across the island. The cricket has overlapping
// generations. The conehead winters as eggs and calls in late summer.
export function initialInsects(day){
 const active=summer(day);
 return {
  [cricket]:{eggs:.58,nymphs:.48,adults:.28+.38*windowAt(day,60,335,50)},
  [cone]:{eggs:.88-.65*windowAt(day,95,270,55),nymphs:.68*windowAt(day,80,236,45),adults:.77*active}
 };
}

export function advanceInsects(eco,hours,day,f){
 const C=eco.cycles,N=eco.guilds,dt=hours/24;
 const heat=sat((f.airTemperature-10)/16);
 for(const kind of insectSounds){
  const p=eco.insects[kind],marsh=kind===cone;
  const plants=marsh?'swaleFloraVigor':'duneFloraVigor';
  const habitat=marsh?sat(1.3-2.4*C.swaleSalinity):sat(1-.55*eco.externalState.sandDisturbance);
  const food=sat((marsh?C[plants]:.62*C[plants]+.38*C.detritusPool)*1.7)*habitat;
  const hatch=p.eggs*heat*(marsh?windowAt(day,78,172,20)/24:1/18);
  const molt=p.nymphs*heat*food*(marsh?windowAt(day,155,275,28)/33:1/39);
  const lay=p.adults*food*heat*(marsh?summer(day)/9:1/12);
  const hunt=.007*N.dunePredators;
  const loss=.004+.018*(1-food);
  const senescence=marsh?.012+.17*(1-windowAt(day,148,318,20)):.023;
  // Exchange small stock equivalents with the larger vegetation and predator pools.
  const feeding=dt*.0015*(p.nymphs+p.adults)*food;
  const captured=dt*.025*hunt*(p.nymphs+p.adults);
  const litter=dt*.025*(loss*(p.nymphs+p.adults)+senescence*p.adults+.001*p.eggs);
  C[plants]=Math.max(.15,C[plants]-feeding*(marsh?1:.62));
  C.detritusPool=Math.min(3.2,Math.max(.05,C.detritusPool+litter+.6*captured-(marsh?0:.38*feeding)));
  N.dunePredators=Math.min(5,N.dunePredators+.4*captured);
  // Low immigration from neighbouring patches permits recolonisation after flooding.
  p.eggs=sat(p.eggs+dt*((lay+.0009*habitat)*(1-p.eggs)-hatch-.001*p.eggs));
  p.nymphs=sat(p.nymphs+dt*(hatch-molt-(loss+hunt)*p.nymphs));
  p.adults=sat(p.adults+dt*(molt-(senescence+loss+hunt)*p.adults));
 }
}

// Potential singing males have stable home sites. Flooding, vegetation loss
// and population changes silence a site without moving it with the listener.
export function seedCallSites(land,atShore,mid,swales,rng){
 const sites=[];
 if(!land.environment)return sites;
 function candidate(kind,d,a){
  const [x,z]=atShore(land,d,a),bed=land.height(x,z);
  const e=land.environment(x,z,bed),marsh=kind===cone;
  const clearance=bed-(land.climate?.seaLevelOffset??0);
  if(marsh?(clearance<-.22||clearance>.55||e.moisture<.55||e.salinity>.29):
   (clearance<.28||e.moisture>.62||e.salinity>.46||e.sandMobility>1.8))return;
  if(sites.some(s=>(s.x-x)**2+(s.z-z)**2<12))return;
  sites.push({kind,x,z,y:bed+(marsh?.55+.45*rng():.04),rank:rng(),voice:Math.floor(3*rng())});
 }
 for(let i=0;i<32;i++)candidate(cricket,17+31*rng(),mid+47*(rng()-.5));
 for(const b of swales)for(let i=0;i<9;i++)candidate(cone,b.d+18*(rng()-.5),b.a+8*(rng()-.5));
 return sites;
}

export function chorus(eco,climate,wind,rain){
 const night=sat((4-solarGeometry(climate).elevationDeg)/12);
 const calm=sat((13-wind)/8)*sat(1-3*rain);
 const warmth=sat((climate.airTemperature-12)/11);
 return {
  [cricket]:sat(1.8*eco.insects[cricket].adults)*night*calm*warmth,
  [cone]:sat(2*eco.insects[cone].adults)*summer(climate.dayOfYear)*night*calm*warmth*sat(1.45-3*eco.cycles.swaleSalinity)
 };
}

// Four separated pulses per chirp around 3.6 kHz (G. firmus). The conehead
// produces a sustained noisy band near 10 kHz with a slow attack.
export function insectSignal(kind,random,rate,variant){
 const marsh=kind===cone,heat=Math.floor(variant/3),tau=2*Math.PI;
 const period=.57-.058*heat+.016*random();
 const length=marsh?3.7+.6*random():period*(3+variant%3);
 const samples=new Float32Array(Math.ceil(rate*length));
 const hz=Math.min(rate*.42,(marsh?9900:3590)+65*random()+22*(heat-2));
 let phase=0,wander=0,x=0,y=0;
 const decay=Math.exp(-tau*360/rate),pole=2*decay*Math.cos(tau*hz/rate);
 for(let i=0;i<samples.length;i++){
  const t=i/rate;
  if(marsh){
   const z=pole*x-decay*decay*y+(1-decay)*random();
   y=x;x=z;
   samples[i]=.42*z*sat(t/1.25)*sat((length-t)/.09)*(.88+.12*Math.sin(t*14));
  }else{
   const pulse=(t%period)/(period*.154),u=pulse%1;
   wander=.987*wander+random();
   phase+=tau*(hz+2*wander+24*u)/rate;
   if(pulse<4&&u<.55)samples[i]=.21*(pulse<1?.56:1)*Math.sin(Math.PI*u/.55)**2*Math.sin(phase);
  }
 }
 return samples;
}
