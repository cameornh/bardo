// Contact work has exactly one owner until the end of the solver step.
// A solver that already applied the impulse issues a finite credit. A free
// sweep issues one only AFTER it has reduced both endpoint velocities.
import {Quaternion} from 'three';
import {heat} from '../material-reactions.js';

export function balance(kind,a,b,point){
 return {kind,a,b,point,impulse:0,kineticBefore:0,kineticAfter:0,remaining:0,
  separation:0,kerfChange:0,ejection:0,chipMass:0,remeshLoss:0,input:0,emitted:0,elasticBefore:0,elasticAfter:0};
}

export function motion(book,j,before,after){
 book.impulse+=j;
 book.kineticBefore+=before;
 book.kineticAfter+=after;
 book.remaining+=before-after;
 return book;
}

// Work in the closing mode, excluding common translation and rotation.
export function impact(book,v,j,k){
 if(k>0&&j>0)return motion(book,j,.5*v*v/k,.5*(v-j*k)**2/k);
 return book;
}

export function payFrom(book,amount,all=false){
 const paid=Math.max(0,Math.min(book.remaining,amount));
 if(all&&paid<amount)return 0;
 book.remaining-=paid;
 if(book.separation!=null)book.separation+=paid;
 return paid;
}

// Quasi-static loading is tested against material strength. A transient
// impact must also cover the whole new surface before anything is spent.
export function paySection(credits,price){
 if(!credits)return true;
 let available=0;
 for(const book of credits)available+=book.remaining;
 if(available<price)return false;
 for(const book of credits)price-=payFrom(book,price);
 return true;
}

// Work stored at a notch can be spent by a later stroke. Resolve the
// provisional debit at the moment the geometry (and hence mass) is known.
export function resolveBite(sweep,stored,release=0,mass=0){
 const book=sweep.balance;
 if(!book)return;
 book.kerfChange+=stored;
 book.separation-=stored+release;
 book.ejection+=release;
 book.chipMass+=mass;
}

export function debris(book,separation,ejection,mass){
 if(!book)return;
 book.separation+=separation;book.ejection+=ejection;book.chipMass+=mass;
 book.remaining-=separation+ejection;
}

// A body may have been replaced by two daughters in this same step.
// Use their current material coordinates, even between thermal updates.
function deposit(owner,p,joules){
 if(!owner||!p||!joules)return 0;
 let site,distance=Infinity;
 const field=owner.field;
 if(field?.sites&&owner.body.isValid()){
  const local=p.clone().sub(owner.body.translation()).applyQuaternion(new Quaternion().copy(owner.body.rotation()).invert())
   .divideScalar(field.scale);
  for(const s of field.sites){
   if(s.mark||s.lost>=1)continue;
   const d=s.local.distanceToSquared(local);
   if(d<distance){distance=d;site=s;}
  }
 }
 if(!site)return 0;
 heat(site,joules);
 return joules;
}

export function settle(shore,book){
 if(book.closed)return;
 book.closed=true;
 const {a,b,point,impulse,kineticBefore,kineticAfter,elasticBefore,elasticAfter,
        kerfChange,separation,ejection,chipMass,emitted}=book;
 // Interpolation on new material nodes can lose some velocity variance.
 // It is measured after separation and never available for another cut.
 const thermal=Math.max(0,book.remaining)+book.remeshLoss;
 book.remaining=0;
 const bath=thermal-deposit(a,point,.5*thermal)-deposit(b,point,.5*thermal);
 // Untracked surroundings (e.g. a fixed support) are a thermal boundary.
 // Never turn their share into more fracture work on the other side.
 if(bath)shore.contactHeatJ=(shore.contactHeatJ??0)+bath;
 shore.onContactBalance?.({kind:book.kind,point,impulseA:-impulse,impulseB:impulse,frictionImpulse:book.frictionImpulse??0,
  kineticBefore,kineticAfter,elasticBefore,elasticAfter,kerfChange,separation,ejection,chipMass,
  heat:thermal,bath,emitted,input:book.input,remeshLoss:book.remeshLoss,
  residual:book.input+kineticBefore-kineticAfter+elasticBefore-elasticAfter+book.remeshLoss
   -kerfChange-separation-ejection-emitted-thermal});
}

export function closeSweeps(shore){
 for(const book of shore.edgeWork??[])settle(shore,book);
 if(shore.edgeWork)shore.edgeWork.length=0;
 for(const contacts of shore.rodImpacts?.values()??[]){
  for(const book of contacts.values()){
   // Projection can add kinetic energy while removing penetration.
   // Report that correction as input, never as spendable contact work.
   if(book.remaining<0)book.input-=book.remaining;
   settle(shore,book);
  }
 }
 shore.rodImpacts?.clear();
 for(const row of shore.mixedImpacts?.values()??[])for(const book of row.values())settle(shore,book);
 shore.mixedImpacts?.clear();
 for(const contacts of shore.timber?.impacts?.values()??[]){
  for(const book of contacts.values())if(book.kind)settle(shore,book);
 }
}
