// A condensate is part of site.water, never a second inventory. Keep
// its location in the wall frame. Adjacent gas cells and opposite sides
// of a thin wall can share a thermal sample without sharing moisture.
import {Quaternion,Vector3} from 'three';
import {activeMass,heat,WATER_LATENT} from './material-reactions.js';
import {waterSaturationK} from './boiling.js';
import {airR,steamR} from './chamber-flow.js';

const cv=1450;
const position=b=>new Vector3().copy(b.translation());
const rotation=b=>new Quaternion().copy(b.rotation());

function deposit(s,patch){
 const film={s,kg:0,ref:0};
 if(patch!==s){
  const face=patch.face??patch,b=face.record.body,q=rotation(b).invert();
  film.local=patch.point.clone().sub(position(b)).applyQuaternion(q);
  film.side=face.normal.clone().applyQuaternion(q);
 }
 return film;
}
function world(film){
 const body=film.s.record.body,q=rotation(body);
 return {point:film.local.clone().applyQuaternion(q).add(position(body)),
  normal:film.side.clone().applyQuaternion(q)};
}

// Find the gas on the wet side of the moving wall, even on chamber
// split or reunion. The probe is shorter than a resolved clearance.
// When the chamber opens, release the reservation. Water and deposited
// heat stay on the site for ordinary outdoor exchange.
export function remapFilms(solver,wet){
 for(const {g,films} of wet)for(const [patch,film] of films){
  const {s,local}=film;
  let target;
  if(!local){
   const p=solver.at(s.position);
   if(p?.loose.includes(s))target=p;
  }else if(solver.grids.includes(g.grid))target=g.pocket;
  else if(s.record.body.isValid()){
   const {point,normal}=world(film);
   target=solver.at(point.addScaledVector(normal,-5e-6));
  }
  if(target)target.films.set(patch,film);
  else s.condensateKg=Math.max(0,s.condensateKg-film.kg);
 }
}

// Rebind only when the wall or circulation grid changes. A submerged
// patch keeps its film until it faces gas again.
export function locateFilms(p,flow){
 const contacts=flow?.walls??p.g.faces;
 if(contacts===p.filmContacts)return;
 p.filmContacts=contacts;
 if(!p.films.size)return;
 const bySite=new Map();
 for(const patch of contacts){
  const sites=flow?[patch.s]:patch.sites??patch.record.field?.sites??[];
  for(const s of sites){
   if(!bySite.has(s))bySite.set(s,[]);
   bySite.get(s).push(patch);
  }
 }
 const films=new Map();
 for(const [old,film] of p.films){
  let key=old;
  if(film.local){
   const {point,normal}=world(film);
   let best=flow?flow.grid.h**2:Infinity;
   for(const patch of bySite.get(film.s)??[]){
    if((patch.face??patch).normal.dot(normal)<.5)continue;
    const d=patch.point.distanceToSquared(point);
    if(d<best){best=d;key=patch;}
   }
  }
  const prior=films.get(key);
  if(prior){prior.kg+=film.kg;prior.ref+=film.ref;}
  else films.set(key,film);
 }
 p.films=films;
}

// Positive mass moves into the wall. Free molecular water exchanges
// below boiling according to the local partial pressure, even in air.
// The wall carries the full deposited energy in h. Remember the datum
// of this vapour so a return at the same T costs exactly what it paid.
export function exchangeFilm(p,s,patch,area,dt,flow,k,sensible,budget){
 const film=p.films.get(patch);
 const steam=flow?flow.steam[k]:p.steam;
 if(!steam&&!film)return 0;
 const C=p.capacity(),R=p.gasConstant;
 const localR=flow?flow.air[k]*airR+steam*steamR+flow.other[k]*(p.other?p.otherRT/p.other:0):R;
 const pressure=R*sensible/(C*p.V);
 const dew=waterSaturationK(pressure*steam*steamR/localR);
 const dT=dew-s.t;
 if(!dT||!(dT>0?steam:film))return 0;
 const T=dT>0?(flow?flow.temperature(k):sensible/C):s.t;
 const ref=dT>0?p.waterRef/p.steam:film.ref/film.kg;
 const h=ref+cv*T;
 const wallC=activeMass(s)*s.material.heatCapacity;
 const supply=dT>0?Math.min(steam,p.steam):Math.min(film.kg,s.water);
 let kg=Math.sign(dT)*Math.min(supply,Math.abs(dT)*90*area*dt/WATER_LATENT,Math.abs(dT)*wallC/h);
 if(!kg)return 0;
 // Limit a long step at saturation. Update the global ideal mixture
 // and the local mole fraction together, including the wall heat.
 const crosses=x=>{
  const pa=(R-steamR*x)*(sensible-cv*T*x)/((C-cv*x)*p.V);
  const partial=pa*(steam-x)*steamR/(localR-steamR*x);
  return dT*(waterSaturationK(partial)-s.t-x*h/wallC)<0;
 };
 if(crosses(kg)){
  let lo=0,hi=kg;
  for(let i=0;i<20;i++){
   const mid=(lo+hi)*.5;
   if(crosses(mid))hi=mid;else lo=mid;
  }
  kg=lo;
  if(!kg)return 0;
 }
 const gas=kg*cv*T,offset=kg*ref,joules=offset+gas;
 if(flow){flow.steam[k]-=kg;flow.energy[k]-=gas;}
 p.steam-=kg;p.waterRef-=offset;
 s.water=Math.max(0,s.water+kg);s.condensateKg=Math.max(0,(s.condensateKg??0)+kg);
 const wet=film??deposit(s,patch);
 wet.kg+=kg;wet.ref+=offset;
 if(wet.kg>0)p.films.set(patch,wet);
 else p.films.delete(patch);
 heat(s,joules);
 budget.heatJ-=joules;
 budget.condensedKg+=kg;
 if(kg>0)budget.condensationJ+=joules;
 else{budget.reevaporatedKg-=kg;budget.reevaporationJ-=joules;}
 return gas;
}
