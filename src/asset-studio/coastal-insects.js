import {searchScrub} from './scrub-foraging.js';
import {insectScale} from './wildlife-anatomy.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {advanceAlarm,exert,observeDanger,respondToCue} from './wildlife-defence.js';
import {forecastMotion,commitMotion,startleDistance} from './wildlife-insect-motion.js';
import {recordSwashMeal} from './coastal-meal-audit.js';
import {duneCost,duneYield} from './coastal-dune-hunters.js';
import {changeWrack} from './wrack-stock.js';
import {advanceHabitat,exchangeAdults,localStock,openingWrack,recycleStage,remainingLoss,reserve,stageKeys} from './coastal-food.js';
import {insectMass,startInsectAudit} from './coastal-insect-audit.js';
import {solarGeometry} from './coastal-climate.js';
import {cricket,cone,insectSounds} from './insect-sound.js';
export {insectSignal,insectSounds} from './insect-sound.js';

const sat=x=>Math.max(0,Math.min(1,x));
const windowAt=(day,start,end,ramp)=>sat((day-start)/ramp)*sat((end-day)/ramp);
const summer=day=>windowAt(day,171,310,19);
export const darkling='beach-darkling-beetle';
export const birdHopper='american-bird-grasshopper';
export const seaside='seaside-grasshopper';
export const singingInsects=new WeakSet();

// Normalized tissue per unit of stage abundance. Hatching transfers tissue,
// while development and reproduction must draw the extra mass from food.
export {insectMass} from './coastal-insect-audit.js';
const tissue=p=>p.eggs*insectMass.eggs+p.nymphs*insectMass.nymphs+p.adults*insectMass.adults;
export function startInsectBudgets(eco){
 const budgets=Object.fromEntries(Object.keys(eco.insects).map(kind=>[kind,{
  opening:tissue(eco.insects[kind]),leaves:0,litter:0,growth:0,laid:0,hatched:0,molted:0,
  respiration:0,waste:0,mortality:0,observed:{},background:{}
 }]));
 for(const [kind,b] of Object.entries(budgets))b.audit=startInsectAudit(eco,kind,b);
 return budgets;
}
export function insectBalance(eco,kind){
 const b=eco.insectBudgets[kind];
 const sum=meals=>Object.values(meals).reduce((n,v)=>n+v,0);
 return tissue(eco.insects[kind])-b.opening-b.leaves-b.litter-(b.wrack??0)+b.respiration+b.waste+b.mortality+sum(b.observed)+sum(b.background);
}
export function insectCatch(b,predator,amount,observed,stage){
 if(!predator){b.mortality+=amount;b.audit.deaths[stage]+=amount;return;}
 b.audit.caught[observed?'observed':'background'][predator][stage]+=amount;
 const meals=observed?b.observed:b.background;
 meals[predator]=(meals[predator]??0)+amount;
}

// Relative stage abundance across the island. The cricket has overlapping
// generations. The conehead winters as eggs and calls in late summer.
export function initialInsects(day,foredune=false){
 const active=summer(day);
 return {
  [cricket]:{eggs:.58,nymphs:.48,adults:.28+.38*windowAt(day,60,335,50)},
  [cone]:{eggs:.88-.65*windowAt(day,95,270,55),nymphs:.68*windowAt(day,80,236,45),adults:.77*active},
  // The shared immature account ('nymphs') includes feeding larvae and
  // development through pupation for beetles. Live starts inherit history.
  ...(foredune?{[birdHopper]:{eggs:.14+.24*windowAt(day,60,244,35),nymphs:.02+.36*windowAt(day,84,293,40),adults:.3},
   [darkling]:{eggs:.36,nymphs:.26,adults:.08+.16*active},[seaside]:{eggs:.8-.6*windowAt(day,90,254,60),
   nymphs:.56*windowAt(day,76,255,42),adults:.43*windowAt(day,142,323,40)}}:{})
 };
}

const cohorts=new Map([...insectSounds].map(kind=>[kind,
 stageKeys(kind,['eggs','nymphs','adults'],0,
  kind===cone?['swaleFloraVigor','wrack','racerunners','tigerBeetles']:['duneFloraVigor','wrack','detritusPool','racerunners','tigerBeetles'])]));
for(const id of [seaside,darkling,birdHopper])cohorts.set(id,stageKeys(id,['eggs','nymphs','adults'],0,[]));

// Rooted area partitions the mixed leaf stock. Ground feeders can reach
// grass where the canopy meets open sand. A bare or woody bed has none.
export function grassFraction(eco,key){
 const state=eco.succession,p=state.patches[key]??state.background;
 const total=p.pioneer+p.foredune+p.scrub;
 return total>0?p.foredune/total:0;
}

// Generalists can also reach low forbs. The same accessible fraction
// governs grazing, movement between patches and the individual survey.
export function grazingFraction(eco,key,kind){
 if(kind===seaside)return grassFraction(eco,key);
 if(kind!==birdHopper)return 1;
 const p=eco.succession.patches[key]??eco.succession.background;
 const total=p.pioneer+p.foredune+p.scrub;
 return total>0?(p.foredune+p.pioneer)/total:0;
}

// Roots, emergent stems and (on dunes) fallen litter provide wind cover.
// This is a fraction of occupied sites, not a new source of biomass.
function windRefuge(speed=0,green,dead){
 return sat((speed-7)/7)*sat(1.7*green+.65*dead);
}
export function advanceInsects(eco,hours,day,f){
 const dt=hours/24,heat=sat((f.airTemperature-10)/16);
 for(const [kind,stages] of cohorts){
  if(!eco.insects[kind])continue;
  const bird=kind===birdHopper,grass=kind===seaside||bird,strand=kind===darkling;
  const marsh=kind===cone,plants=strand?'wrack':marsh?'swaleFloraVigor':'duneFloraVigor';
  const opening=strand?openingWrack(eco):null;
  let consumed=0,weed=0;
  const habitat=marsh?sat(1.3-2.4*eco.cycles.swaleSalinity):sat(1-.55*eco.externalState.sandDisturbance);
  const senescence=bird?.008*heat:grass?.012:marsh?.012+.17*(1-windowAt(day,148,318,20)):.023;
  const leaf=marsh||grass||strand?1:.62;
  // The seaside population winters as eggs. American bird grasshoppers
  // overwinter as adults and lay in two warm windows. Each later stage
  // still has to be fed and survive the local conditions to emerge.
  const winterLoss=grass&&!bird?.21*(1-windowAt(day,56,333,24)):0;
  const hatchRate=bird?1/17:grass?windowAt(day,71,161,22)/17:marsh?habitat*windowAt(day,78,172,20)/24:1/18;
  const matureRate=bird?1/36:grass?windowAt(day,123,285,27)/32:marsh?windowAt(day,155,275,28)/33:1/39;
  const layRate=bird?(windowAt(day,57,133,19)+windowAt(day,180,257,19))/8:grass?windowAt(day,150,311,21)/7:marsh?summer(day)/9:1/12;
  // Approximate the inundated share from the low edge of eligible calling
  // habitat through higher refuges. Individual voices use actual bed height.
  const flood=marsh?0:sat(((f.tide?.effectiveDatumM??0)-.28)/1.8);
  const dry=1-flood;
  // Saline water limits settlement during the adult season. Residents can
  // leave a stripped stretch even when it cannot support arrivals.
  const flight=marsh?windowAt(day,155,318,20)*habitat:dry;
  const movement=.5*-Math.expm1(-hours*.015*flight*heat);
  const budget=eco.insectBudgets[kind];
  // Last paid ration per stretch. The actors sample this without starting
  // a second feeding clock or creating food patches just by being visited.
  const rations=budget.rations={};
  advanceHabitat(eco,[plants,'detritusPool','racerunners','tigerBeetles',...stages],(row,key,share)=>{
   const [cover,litter,lizards,beetles,eggs,nymphs,adults]=row;
   const green=Math.max(0,cover-reserve(plants)),dead=Math.max(0,litter-.05);
   // A stranded mat provides both shelter and food. Loose litter on
   // land cannot replace it. Halve the effective search area for the
   // denser mat relative to vegetation.
   const forage=green*grazingFraction(eco,key,kind);
   const available=leaf*forage+(1-leaf)*dead;
   // Only mobile stages graze. Nymphs spend more of their intake on growth.
   const youngDemand=dt*.003*nymphs,adultDemand=dt*.0018*adults;
   const demand=youngDemand+adultDemand;
   const feeding=Math.min(available,demand*sat(available*(strand?3.4:1.7))*habitat*dry);
   const food=demand>0?feeding/demand:0;
   const leaves=available>0?feeding*leaf*forage/available:0;
   rations[key??'rest']={fraction:food,green:feeding>0?leaves/feeding:0,young:youngDemand>0,adult:adultDemand>0};
   const {eggs:E,nymphs:N,adults:A}=insectMass;
   const youngSupply=youngDemand*food*.45*heat;
   const molt=Math.min(dt*nymphs*heat*food*matureRate,
    youngSupply/(A-N),sat(1-adults));
   const room=N*sat(1-nymphs+molt);
   const hatch=Math.min(room,E*dt*eggs*heat*dry*hatchRate);
   const maturation=molt*(A-N);
   const growth=Math.min(room-hatch,Math.max(0,youngSupply-maturation)*sat(1-nymphs));
   const laid=Math.min(adultDemand*food*.45*heat,E*dt*adults*food*heat*layRate*sat(1-eggs));
   const respiration=.2*feeding,waste=feeding-respiration-growth-maturation-laid;
   if(strand){
    // Consume the local mix before advanceHabitat renormalizes its
    // weights. The same bite reduces the total and both constituents.
    const fraction=eco.foodPatches.wrack?.cells[key]?.weedShare??opening.pooled;
    consumed+=leaves*share;
    weed+=leaves*share*fraction;
   }else budget.leaves+=leaves*share;
   budget.litter+=(feeding-leaves)*share;
   budget.growth+=(growth+maturation)*share;
   budget.laid+=laid*share;
   budget.hatched+=hatch*share;
   budget.molted+=molt*A*share;
   budget.respiration+=respiration*share;
   budget.waste+=waste*share;
   // Crickets and coneheads are counted by stage. Convert only actual
   // catches to tissue and keep each hunter's replacement credit separate.
   const loss=.004+.018*(1-food)+winterLoss;
   let captured=0,debris=waste;
   const catches=[];
   function hunt(k,index,stock,stage,prey){
    const effort=Math.max(0,stock-.02)*(f.duneActivity?.[k]??1);
    const demand=Math.min(.4,dt*.007*effort)*prey;
    const units=stage===1?N:A;
    const taken=remainingLoss(eco,stages[stage],key,hours,demand,units,k==='tigerBeetles'?'beetle':false);
    const meal=units*taken,gain=Math.min(Math.max(0,5-row[index]),duneYield*meal);
    if(meal>0)catches.push({k,stage,meal,gain});
    insectCatch(budget,k,meal*share,false,stage===1?'nymphs':'adults');
    const hunter=eco.duneHunterBudgets[k],food=stages[stage];
    hunter.background[food]=(hunter.background[food]??0)+meal*share;
    hunter.respiration+=meal*duneCost*share;
    const waste=meal*(1-duneCost)-gain;
    hunter.waste+=waste*share;
    row[index]+=gain;
    captured+=meal;
    debris+=waste;
    return taken;
   }
   const exposed=1-windRefuge(f.windSpeed,green,marsh?0:dead);
   let youngTaken=hunt('racerunners',2,lizards,1,nymphs*exposed)+hunt('tigerBeetles',3,beetles,1,nymphs*exposed);
   // The same tall stems that put live callers out of reach also shelter
   // adults in the background hunt. Ground-level nymphs remain accessible.
   const shelter=marsh?sat(1.7*green):0;
   let adultTaken=hunt('racerunners',2,lizards,2,adults*(1-shelter)*exposed);
   const edge=plants==='duneFloraVigor'&&searchScrub(eco,kind,key,hours,share,f,exposed*dry*sat(green),nymphs,adults);
   if(edge){youngTaken+=edge.young;adultTaken+=edge.adults;}
   // Flood mortality acts only on surviving stock. Recycle drowned tissue
   // once alongside ordinary losses. Buried eggs tolerate short overwash.
   const drowned=(stock,rate)=>flood?stock*-Math.expm1(-dt*flood*rate):0;
   const eggLoss=dt*.001*eggs+drowned(Math.max(0,eggs*(1-.001*dt)-hatch/E),.32);
   const youngLoss=dt*loss*nymphs+drowned(Math.max(0,nymphs*(1-loss*dt)-youngTaken-molt),2.4);
   const adultLoss=dt*(senescence+loss)*adults+drowned(Math.max(0,adults*(1-dt*(senescence+loss))-adultTaken),1.45);
   const deaths=youngLoss*N+adultLoss*A+eggLoss*E;
   budget.mortality+=deaths*share;
   const audit=budget.audit;
   audit.deaths.eggs+=eggLoss*E*share;
   audit.deaths.nymphs+=youngLoss*N*share;
   audit.deaths.adults+=adultLoss*A*share;
   debris+=deaths;
   row[0]-=leaves;
   row[1]-=feeding-leaves;
   eco.shoreBudget.insectMeals+=(feeding-leaves)*share;
   const before=row[1];
   row[1]=recycleStage(eco,before,debris,share);
   // Attribute each catch its share of the same capped litter deposit.
   const retained=debris>0?(row[1]-before)/debris:0;
   const remains=(deaths+waste)*share;
   audit.returned+=remains*retained;
   audit.exported+=remains*(1-retained);
   for(const {k,stage,meal,gain} of catches){
    const cost=meal*duneCost,discard=meal-cost-gain,kept=discard*retained;
    recordSwashMeal(eco.duneHunterBudgets[k].audit.food,stages[stage],false,
     share*meal,share*gain,share*cost,0,share*kept,0,share*(discard-kept));
   }
   row[4]=eggs+(laid-hatch)/E-eggLoss;
   row[5]=nymphs+(hatch+growth)/N-molt-youngLoss-youngTaken;
   row[6]=adults+molt-adultLoss-adultTaken;
   eco.energyFlow.insectGrazing+=feeding*share;
   eco.energyFlow.insectPredation+=captured*share;
  },(keys,[plants,litter,,,,,adults])=>{
   exchangeAdults(keys,adults,movement,key=>sat((strand?3.4:1.7)*(leaf*grazingFraction(eco,key,kind)*plants.mean*(plants.f.cells[key]?.weight??plants.bg)
     +(1-leaf)*litter.mean*(litter.f.cells[key]?.weight??litter.bg))));
  });
  if(consumed>0){
   changeWrack(eco.origins.rafts,opening.stock,-consumed,weed/consumed);
   eco.shoreBudget.wrackMeals+=consumed;
   budget.wrack=(budget.wrack??0)+consumed;
  }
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
  const perch=marsh?.55+.45*rng():0,rank=rng(),voice=Math.floor(3*rng());
  sites.push({kind,x,z,bed,y:bed+(perch||.007),rank,voice,homeX:x,homeZ:z,perch,
   yaw:rank*31,phase:rank*57,alarm:0,hop:0,rest:3+rank*8,travel:0,
   commonName:marsh?'Marsh conehead':'Sand field cricket',
   scientific:marsh?'Neoconocephalus palustris':'Gryllus firmus'});
 }
 for(let i=0;i<32;i++)candidate(cricket,17+31*rng(),mid+47*(rng()-.5));
 for(const b of swales)for(let i=0;i<9;i++)candidate(cone,b.d+18*(rng()-.5),b.a+8*(rng()-.5));
 return sites;
}

// Use absolute live cover above the inedible reserve so an island-wide
// collapse also removes perches. A local caller and its voice share this test.
function stems(eco,sector){
 return sat(1.7*(localStock(eco,'swaleFloraVigor',sector)-.15));
}

export function chorus(eco,climate,wind,rain,sector){
 const night=sat((4-solarGeometry(climate).elevationDeg)/12);
 const calm=sat((13-wind)/8)*sat(1-3*rain);
 const warmth=sat((climate.airTemperature-12)/11);
 return {
  [cricket]:sat(1.8*localStock(eco,cohorts.get(cricket)[2],sector))*night*calm*warmth,
  [cone]:sat(2*localStock(eco,cohorts.get(cone)[2],sector)*stems(eco,sector))*summer(climate.dayOfYear)*night*calm*warmth*sat(1.45-3*eco.cycles.swaleSalinity)
 };
}

// Sites double as the individuals representing each sector's population.
// Only the physical player disturbs them. Moving the editor camera is silent.
export function stepInsects(sites,dt,ctx){
 const {land,ecology,seaLevel,time}=ctx,player=ctx.stimuli.player;
 if(!ecology?.insects)return;
 for(const a of sites){
  if(a.carried)continue;
  if(a.handMemory&&dt>0)watchHandler(a,ctx.stimuli,seaLevel);
  a.feeding=null;
  a.sheltered=false;
  if((ctx.bioHours??0)<a.vacantUntil){
   if(a.releaseAlarm)advanceAlarm(a,dt);
   a.present=false;continue;
  }
  if(a.alive===false){
   a.alive=true;a.visibility=1;a.hop=a.travel=a.alarm=0;
   delete a.deathCause;
  }
  const marsh=a.kind===cone,stages=cohorts.get(a.kind);
  a.foodSector=ctx.foodSector;
  // Local vegetation modifies how many sites the regional cohort occupies.
  const plant='duneFloraVigor';
  const habitat=marsh?stems(ecology,a.foodSector):ecology.foodPatches?.[plant]
   ? Math.sqrt(ecology.foodAt(plant,a.foodSector)/ecology.cycles[plant]) : 1;
  const adults=sat(localStock(ecology,stages[2],a.foodSector)*(marsh?2:1.8)*habitat);
  a.adult=a.rank<adults;
  a.present=a.adult||a.rank<adults+(1-adults)*localStock(ecology,stages[1],a.foodSector)*habitat;
  if(ctx.habitatTravel&&a.present&&player&&Math.abs(a.y-player.y)<2.3){
   const d=Math.hypot(a.x-player.x,a.z-player.z);
   const radius=startleDistance(a,player);
   if(d<radius)respondToCue(a,observeDanger(a,'player','player',player,1-d/radius,time),time,.35);
  }
  if(a.releaseAlarm){
   a.present=true;
   advanceAlarm(a,dt);
  }
  else if(a.stamina<1)exert(a,0,dt);
  if(!a.present)continue;
  if(ctx.shelters?.step(a,dt,time,a.alarm>0,false)){
   a.alarm=Math.max(0,(a.alarm??0)-dt);
   continue;
  }
  const pose=ctx.wildlife?.insectMotion(a,dt,seaLevel,player,marsh);
  if(pose)commitMotion(a,pose,land,seaLevel,marsh);
  else{
   a.stepX=undefined;
   forecastMotion(a,dt,seaLevel,player,marsh);
   commitMotion(a,a,land,seaLevel,marsh);
  }
  // Refresh stationary terrain samples in staggered batches after sculpting.
  if(Math.floor(time*3+a.rank)!==Math.floor((time-dt)*3+a.rank))a.bed=land.height(a.x,a.z);
  a.present=a.bed>seaLevel-(marsh?.22:0);
  if(!a.present||a.travel||a.hop||a.alarm)continue;
  if(ctx.windSpeed>7){
   const green=localStock(ecology,marsh?'swaleFloraVigor':plant,a.foodSector)-.15;
   const dead=marsh?0:localStock(ecology,'detritusPool',a.foodSector)-.05;
   // Use a different ordering from occupancy so the last few survivors
   // don't automatically get the best shelter.
   a.sheltered=(a.rank*31.7+.37)%1<windRefuge(ctx.windSpeed,green,dead);
   if(a.sheltered){a.state=marsh?'behind stem':'under cover';continue;}
  }
  const paid=ecology.insectBudgets?.[a.kind]?.rations;
  const ration=paid?.[a.foodSector]??paid?.rest;
  if(!ration?.[a.adult?'adult':'young']||a.y<=seaLevel)continue;
  // Sample short bouts from the cohort's paid feeding time. Never replay
  // a bite against a newly stripped patch, even between ecology ticks.
  // Use the same seconds clock as walking and chirping. Biological time
  // may be stationary or advance several hours between animation frames.
  const cycle=time/(8+3*a.rank)+a.rank*7;
  // Juveniles have higher intake per unit of stage abundance.
  if(cycle%1>=(a.adult?.13:.22)*ration.fraction)continue;
  const green=(a.rank*53+Math.floor(cycle)*.618)%1<ration.green;
  const source=green?(marsh?'swaleFloraVigor':plant):'detritusPool';
  if(localStock(ecology,source,a.foodSector)<=(green?.15:.05))continue;
  a.feeding=source;
  a.state=marsh?'feeding on grass':green?'grazing':'feeding on litter';
 }
}

export function canSing(a){
 return a.present&&a.adult&&!a.carried&&!a.alarm&&!a.travel&&!a.hop&&!a.feeding&&!a.sheltered&&
  a.refuge?.gap==null&&!a.coverGoal&&!a.coverRun;
}

// Only the drawing and pointer hit test follow the triangulated display
// surface. Preserve hop and climbing heights relative to the simulation bed.
export function insectDisplayY(a,bed){
 if(!bed||a.carried||a.refuge?.gap!=null||a.coverGoal)return a.y;
 if(a.buzz){
  if(!a.buzz.feet)return a.y;
  const fade=Math.min(1,Math.max(0,2-(a.y-a.bed)/(a.size*(a.sizeScale??1))));
  return fade?a.y+fade*(bed.height(a.x,a.z)-a.bed):a.y;
 }
 const lift=a.kind===cricket&&!a.hop ? .007*(insectScale(a)-1) : 0;
 return bed.height(a.x,a.z)+(a.y-a.bed)+lift;
}

// Body coordinates in millimetres, along the spine, lateral and dorsal.
// Coneheads grip an emergent blade with the cone pointing up the stem.
export function drawInsects(sites,camera,limit,out,span,record,bed,outside=null){
 for(const a of sites){
  if(outside?.(a))continue;
  if(!a.present)continue;
  const distance=camera?Math.hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(distance>Math.min(limit,15))continue;
  const marsh=a.kind===cone,scale=.001*insectScale(a);
  const base=insectDisplayY(a,bed);
  let fx=Math.cos(a.yaw),fy=0,fz=Math.sin(a.yaw);
  let nx=0,ny=1,nz=0;
  if(bed&&!marsh&&!a.hop&&!a.carried){
   // Fit one tangent plane across the feet so every segment stays rigid.
   const {x,z}=a;
   nx=(bed.height(x-.015,z)-bed.height(x+.015,z))/.03;
   nz=(bed.height(x,z-.015)-bed.height(x,z+.015))/.03;
   fy=-fx*nx-fz*nz;
   const length=Math.hypot(1,fy),normal=Math.hypot(nx,1,nz);
   fx/=length;fy/=length;fz/=length;
   nx/=normal;ny/=normal;nz/=normal;
  }
  const sx=fy*nz-fz*ny,sy=fz*nx-fx*nz,sz=fx*ny-fy*nx;
  const body=marsh?[.32,.48,.085]:[.048,.028,.021];
  const wing=marsh?[.45,.61,.12]:[.14,.072,.032];
  const edge=marsh?[.72,.75,.26]:[.36,.19,.079];
  const dark=[.022,.014,.012];
  let behind=false;
  function point(u,v,h){
   // Move around the stalk while keeping its root and blade stationary.
   if(behind){v=-1.4-v;h=-16-h;}
   const forward=scale*(marsh?h:u),side=v*scale;
   const up=scale*(marsh?u:h);
   return [a.x+fx*forward+sx*side+nx*up,base+fy*forward+sy*side+ny*up,a.z+fz*forward+sz*side+nz*up];
  }
  function line(from,to,width,color,flat=1){
   span(out,...point(...from),...point(...to),scale*width,...color,1,.09,0,flat,.48,0,0,marsh?-.01:.01);
  }
  if(marsh&&!a.carried){
   // Keep stem segments short enough that a macro view cannot cull the
   // entire perch when the midpoint of a tall blade passes behind the eye.
   const root=(a.bed-a.y)/scale,tip=(a.bed+a.perch+.16-a.y)/scale;
   const count=Math.ceil((tip-root)*scale/.13);
   for(let i=0;i<count;i++){
    const u=root+(tip-root)*i/count,v=root+(tip-root)*(i+1)/count;
    line([u-6,-.7,-8],[v+6,-.7,-8],3.7,[.24,.36,.055]);
   }
   line([root+.31*(tip-root),0,-8],[tip-115,98,-55],4,body,.34);
   behind=a.sheltered;
  }
  const first=out.length;
  const dip=a.feeding?3.4+1.3*Math.sin(a.phase*9):0;
  const tail=marsh?-21:-14;
  line([tail,0,0],[7,0,0],marsh?3.2:4.5,body,.89);
  line([3,0,0],[11,0,0],4.2,body);
  line([9,0,0],[16,0,-dip],3.7,body);
  if(marsh)line([13,0,-dip],[22,0,1-dip],2.3,wing);
  for(const side of [-1,1]){
   const lift=singingInsects.has(a)?3+1.1*Math.sin(a.phase*34):0;
   const back=a.adult?tail-(marsh?9:0):-5;
   line([6,side*2,3],[back,side,1+lift],2.55,wing,.55);
   if(distance>4)continue;
   line([12,side*3,1-dip],[14,side*3,1-dip],1.42,dark);
   line([13,side*4.2,1.35-dip],[13.4,side*4.2,1.35-dip],.31,[.84,.78,.55]);
   line([5,side*3,4],[back,side,1.6+lift],.37,edge);
   const sweep=side*(15+5*Math.sin(a.phase+side));
   line([14,side*2,2-dip],[27,sweep*.42,10],.39,edge);
   const bend=[marsh?44:36,sweep*.8,11+2*Math.cos(a.phase)];
   line([27,sweep*.42,10],bend,.31,body);
   line(bend,[marsh?65:44,sweep,7+4*Math.cos(a.phase)],.24,body);
   if(!marsh)line([-11,side*2,0],[-21,side*5,2],.55,edge);
   for(let j=0;j<3;j++){
    const stride=a.travel?side*Math.sin(a.gait+j*Math.PI):0;
    const hip=8-5*j,rear=j===2;
    const knee=[rear?tail:hip+4-3*j,side*(rear?8:7),rear?10:1];
    const foot=[(rear?(a.hop?-30:-6):15-14*j)+stride*3,side*(marsh?2.5:12),-7+Math.max(0,stride)*2];
    line([hip,side*2,0],knee,rear?1.75:.67,rear?wing:body);
    line(knee,foot,rear?.69:.48,body);
    line(foot,[foot[0]+4,foot[1]*.8,-7],.4,edge);
   }
  }
  record?.(a,first,out.length);
 }
}
