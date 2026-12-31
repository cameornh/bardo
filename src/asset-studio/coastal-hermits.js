import {hours,hermitGrowth,scale} from './crab-development.js';
import {abandon,bulbHouse,exposure,spiralFit,spiralHouse,spiralLength} from './hermit-house.js';
import {barriers,blocked} from './wildlife-barriers.js';

const {abs,hypot,max,min,floor}=Math;
const spiralLimit=spiralFit(.062);
const lengthAt=(a,i)=>a.len*scale(hermitGrowth(a),i);

export const bayHermit={
 id:'bay-hermit-crab',commonName:'Bay hermit crab',scientific:'Pagurus maclaughlinae',
 guild:'hermitCrabs',medium:'submerged',scaleRangeCm:[.47,.79],diet:{epiphytes:1}
};

// Encounter with an upright blade approaches zero as the last edible
// leaves disappear. Both regional search and individual bites use the
// same half-saturation, in local seagrass stock above the root reserve.
export function bladeAccess(grass){
 const leaves=max(0,grass-.15);
 return leaves/(leaves+.18);
}

// Florida surveys find two broad runs of recruits, in late autumn to
// winter and around June. Use a smooth annual intensity for both the
// local pair's surviving settlers and the unknown pre-survey history.
const omega=4*Math.PI/365;
export const baySettlement=day=>.55+.45*Math.cos(omega*(day-166));

// At fixed adult supply, survival to the sampled lifetime gives an age
// density proportional to past arrivals. Invert the integrated intensity
// using a single draw. Hours, as in the live growth and mortality clocks.
export function settlementAge(day,life,draw){
 const phase=omega*(day-166),rate=omega/24;
 const integral=t=>.55*t+.45*(Math.sin(phase)-Math.sin(phase-rate*t))/rate;
 const target=draw*integral(life);
 let lo=0,hi=life;
 for(let i=0;i<22;i++){
  const mid=(lo+hi)*.5;
  if(integral(mid)<target)lo=mid;
  else hi=mid;
 }
 return (lo+hi)*.5;
}

// A subtidal survey samples old, usable shells in grass at mean tide.
// At steady turnover, supply scales with local gastropod stock and
// retention with rooted cover. A shell can be empty or already occupied.
// Keep the *sites* independent of current stocks, so losing a meadow
// doesn't renumber survivors or mint a fresh shell on the next visit.
export function seedBayHermits(flats,eco,key,rng,push){
 const {id,commonName,scientific,guild,scaleRangeCm:[lo,hi]}=bayHermit;
 const grass=bladeAccess(eco.canopyAt(key));
 const source=eco.foodAt('grassCeriths',key),grazers=eco.foodAt(guild,key);
 const food=eco.foodAt('epiphytes',key);
 const count=min(flats.length,16);
 for(let i=0;i<count;i++){
  const p=flats[floor((i+rng())*flats.length/count)];
  const len=.01*(lo+(hi-lo)*rng());
  const rank=(i+rng())/count,orientation=rng()*2*Math.PI;
  const retained=grass*unit(p.patch)*max(0,source-.02);
  const arrival=grass*max(0,grazers-.02)*max(0,food-.02);
  const house=rng()<retained/(retained+.025);
  const occupied=rng()<arrival/(arrival+.09);
  if(p.patch<.36)continue;
  push({speciesId:id,commonName,scientific,guild,x:p.x,z:p.z,bedY:p.bed,homeD:p.d,homeAlong:p.a,
   len,width:.91*len,height:.53*len,y:p.bed+.31*len,yaw:orientation,rank,
   color:[.43,.32,.19],sampledOccupancy:true,vacant:!house||!occupied,spareShell:house&&!occupied});
 }
}

export const beadHermit={
 id:'bead-hermit',commonName:'Bead Hermit',scientific:'Imagined species',
 guild:'hermitCrabs',medium:'beach',scaleRangeCm:[.9,1.2]
};

// Look for moist, gently sloping margins between wrack and the water.
// The other intertidal surveys supply candidate sites on either coast.
export function seedHermits(land,sites,random,push){
 if(!sites?.length)return;
 const {id,commonName,scientific,guild,scaleRangeCm:[lo,hi]}=beadHermit;
 const margins=[];
 for(const p of sites){
  const angle=random()*Math.PI*2,d=.25+.65*random();
  const x=p.x+d*Math.cos(angle),z=p.z+d*Math.sin(angle),bedY=land.height(x,z);
  // Suitability across a tide cycle uses the mean waterline. A passing
  // surge must not erase residents when their patch is reopened.
  if(bedY<-.19||bedY>.25||abs(bedY-p.bedY)>.35*d)continue;
  margins.push({x,z,bedY,homeD:p.homeD,homeAlong:p.homeAlong});
 }
 for(const [i,p] of margins.entries()){
  const len=(lo+(hi-lo)*random())*.01;
  push({...p,speciesId:id,commonName,scientific,guild,len,width:.91*len,height:.55*len,
   rank:(i+random())/margins.length,y:p.bedY+.32*len,color:[.29,.263,.197],accent:[.72,.68,.5],
   state:'foraging',stateLabel:'grazing at the waterline'});
 }
}

// A seeded animal has already lived through part of its life. Integrate
// the same lengthening intermolt periods at an average feeding opportunity,
// capped by the local range of aperture sizes. Never reroll an existing home.
export function houseHermit(a,land){
 const p=hermitGrowth(a),limit=p.steps;
 if(!a.hermit){
  const seed=(Math.imul((a.sectorIdx??0)+1,2654435761)^Math.imul((a.slot??a.id)+1,2246822519)^
   floor(1e9*a.len))>>>0;
  const form=seed%4;
  const capacity=Number.isFinite(limit)&&lengthAt(a,limit)<=spiralLimit?spiralLimit:max(spiralLimit,bulbHouse(.33,form,seed).fit);
  let stage=0,time=0;
  if(a.shellFit){
   // Old saves and new settlers already paid for this specific vacancy.
   while(stage<limit&&lengthAt(a,stage+1)<=min(a.shellFit,a.len*(a.sizeScale??1)*1.01))stage++;
  }else{
   time=(a.age??0)*(.09+.19*(seed/4294967296));
   while(stage<limit&&time>=hours(p,stage)&&lengthAt(a,stage+1)<=capacity){
    time-=hours(p,stage++);
   }
  }
  const size=lengthAt(a,stage),fit=a.shellFit??min(capacity,size*(1.035+.13*((seed>>>8)%1024)/1024));
  const home=fit<=spiralLimit?spiralHouse(spiralLength(fit)):
   bulbHouse(.33*fit/capacity,form,seed);
  a.hermit={stage,progress:stage===limit?0:min(1,time/hours(p,stage)),home};
 }
 a.shellFit=a.hermit.home.fit;
 a.sizeScale=scale(p,a.hermit.stage);
 a.growth=min(1,a.hermit.stage/p.mature);
 a.lifeStage=a.growth===1?'adult':'juvenile';
 if(Number.isFinite(a.bedY))a.y=a.bedY+.58*a.height*a.sizeScale;
 if(land){
  const m=a.hermit;
  if(m.resting==null)restBout(a,0,land);
  if(m.resting||a.shellWait>0||a.softHours>0)withdrawHermit(a,a.shellWait??0);
  else a.retracted=false;
  m.extension??=a.retracted?0:1;
 }
}

// One entry per whole gastropod shell, measured in metres of supported
// crab length. Decorative shell fragments and bivalves are not homes.
export function vacantShells(sites){
 return sites.filter(s=>s.spareShell??(s.slot%2===0)).map(s=>s.len*(.73+.35*s.rank));
}

export function releaseShell(a,pool,eco){
 if(!a.shellFit)return;
 if(abandon(a,eco?.crabCuticle))return;
 if(!pool)return;
 // Away residents have no coordinates. Restore the loose house at
 // their habitat site when that sector next materializes.
 pool.push(a.hermit?{home:a.hermit.home,slot:a.slot,speciesId:a.speciesId}:a.shellFit);
 a.shellFit=null;
}

// Use the smallest comfortable fit. The spare room is a model parameter.
function fit(pool,length){
 let best=-1;
 for(let i=0;i<pool.length;i++){
  if(pool[i]>=length && pool[i]<=length*1.35 && (best<0 || pool[i]<pool[best]))best=i;
 }
 return best;
}

export function settleHermit(sites,occupied,pool){
 for(const site of sites){
  if(occupied.has(site.slot))continue;
  const index=fit(pool,lengthAt(site,0));
  if(index>=0)return {...site,shellFit:pool.splice(index,1)[0]};
 }
}

export function growHermits(c,hours){
 // Larger juveniles can free a shell for a smaller neighbour this tick.
 const young=c.residents.filter(a=>!a.hermit && a.lifeStage==='juvenile' && a.energy>.5 && !a.carried && !a.isPlaced);
 young.sort((a,b)=>b.len*b.sizeScale-a.len*a.sizeScale || a.slot-b.slot);
 for(const a of young){
  const growth=Math.min(1,a.growth+hours/(.15*a.maxAge));
  const desired=a.len*(.6+.4*growth);
  if(desired>a.shellFit){
   const index=fit(c.vacantShells,desired);
   if(index>=0){
    const next=c.vacantShells[index];
    c.vacantShells[index]=a.shellFit;
    a.shellFit=next;
   }
  }
  a.sizeScale=Math.min(desired,a.shellFit)/a.len;
  a.growth=desired<=a.shellFit?growth:Math.max(a.growth,(a.sizeScale-.6)/.4);
  if(a.growth>=1)a.lifeStage='adult';
 }
}

// The shell supports a maximum body length. Allow a little extra room
// for the claws to close the opening. These are modelled fit thresholds.
export function shellRefuge(a){
 const length=a.len*(a.sizeScale??1);
 if(!(length>0 && a.shellFit>0))return 0;
 const fit=a.shellFit/length;
 return Math.max(0,Math.min(1,(fit-.96)/.08,(1.45-fit)/.1));
}

// Clibanarius vittatus has a stronger evening and night activity peak.
// Treat light as a foraging opportunity. A local bout has its own clock,
// independent of the random streams that seed the rest of the beach.
function random(m){
 m.stream=(Math.imul(m.stream,1664525)+1013904223)>>>0;
 return (m.stream+.5)/4294967296;
}
const unit=x=>max(0,min(1,x));
export function hermitActivity(climate){
 const hour=climate?.solarHour??12;
 return .10+.34*unit(.5+.94*Math.cos(hour*Math.PI/12));
}

export function restBout(a,dt,land,food=0,restingDrive=false,level=0){
 const m=a.hermit;
 const wet=unit(.5+(level-(a.bedY??0))*6);
 const hunger=unit((.8-(a.energy??.7))*2.3+.45*(.5-(a.satiation??.5)));
 const risk=unit((a.fear??0)*2+(a.fatigue??0)*.45);
 const search=(hermitActivity(land.climate)+.10*wet+.34*hunger+.45*food*hunger)*
  (1-.8*risk)*(restingDrive?.52:1);
 const active=min(.94,search);
 if(m.resting==null){
  m.stream=Math.imul((a.slot??a.id??0)+1,2246822519)^floor(a.len*1e9)^Math.imul(a.sectorIdx??0,2654435761);
  // Draw from the stationary distribution, not a synchronized wake-up.
  m.resting=random(m)>=active;
  m.budget=-Math.log(random(m));
 }
 // Integrated hazard for a two-state process. Mean quiet interval is
 // 6/active seconds, mean excursion is 6/(1-active) at constant forcing.
 let remaining=dt;
 while(remaining>0){
  const rate=(m.resting?active:1-active)/6;
  if(m.budget>remaining*rate){
   m.budget-=remaining*rate;
   break;
  }
  remaining-=m.budget/rate;
  m.resting=!m.resting;
  m.budget=-Math.log(random(m));
 }
 return m.resting;
}

export function shellProtection(a){
 return shellRefuge(a)*(1-exposure(a));
}

export function withdrawHermit(a,seconds){
 a.shellWait=seconds;
 a.retracted=true;
 a.vx=0; a.vz=0; a.speed=0;
 a.state='shell-retracted';
 a.stateLabel=seconds>0?(shellRefuge(a)>=1?'withdrawn inside shell':'sheltering behind exposed claws'):
  a.softHours>0?'hardening inside shell':'resting inside shell';
}

// Recheck custody, aperture and support at contact. An approach confers
// no reservation. Two animals can investigate the same shell.
function accessible(a,o,ctx,next){
 const {shelters,land,ecology}=ctx;
 if(!o?.house||o.held||o.house.fit<next||o.house.fit>1.48*next||ecology.crabCuticle.claimed?.[o.address])return false;
 if(shelters.occupants?.some(b=>b!==a&&b.alive!==false&&!b.carried&&
  (b.refuge?.key===o.key||b.coverGoal?.key===o.key)))return false;
 const bed=land.height(o.x,o.z),r=.24*next;
 if(o.y<bed-.35*o.radius||o.y>bed+2*next||bed<ctx.seaLevel-.28)return false;
 return !blocked(barriers(land),a.x,a.y,a.z,o.x,max(bed+r,o.y),o.z,r);
}
export function seekHouse(a,ctx){
 const {shelters:s,time,ecology:eco}=ctx,m=a.hermit;
 if(!m||!s||!eco?.crabCuticle||m.stage>=hermitGrowth(a).steps||m.progress<.55||a.softHours>0||a.carried||a.falling||a.isPlaced)return;
 const next=lengthAt(a,m.stage+1);
 if(next<=a.shellFit)return;
 const contact=.55*a.len*a.sizeScale;
 // Stagger searches and track the chosen mouth between broader scans.
 let target=a.houseGoal;
 if(!target&&time<a.searchAfter)return;
 const range=target?max(contact*2,hypot(target.x-a.x,target.z-a.z)+.25):min(11,3+60*next);
 if(!target||time>=a.searchAfter||hypot(target.x-a.x,target.z-a.z)<=contact+target.radius){
  const parts=s.nearby(a.x,a.z,range,undefined,true);
  let best=Infinity;
  target=null;
  for(const o of parts){
   if(!o.house)continue;
   const d=hypot(a.x-o.x,a.z-o.z);
   const cost=d+1.5*abs(o.house.fit/next-1.09);
   if(d>range||cost>=best||!accessible(a,o,ctx,next))continue;
   target={key:o.key,address:o.address,x:o.x,y:o.y,z:o.z,radius:o.radius};best=cost;
   if(d<=contact+o.radius&&exposure(a)>.8){
    if(!abandon(a,eco.crabCuticle))return;
    (eco.crabCuticle.claimed??={})[o.address]=true;
    eco.crabCuticle.changes=(eco.crabCuticle.changes??0)+1;
    m.home=o.house;a.shellFit=o.house.fit;
    a.houseGoal=null;
    withdrawHermit(a,.78);
    return;
   }
  }
  a.houseGoal=target;
  a.searchAfter=time+(target?.36:1.8+.85*(a.rank??.5));
 }
 if(target&&!eco.crabCuticle.claimed?.[target.address])return target;
 a.houseGoal=null;
}
