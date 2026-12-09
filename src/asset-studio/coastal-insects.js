import {duneCost,duneYield} from './coastal-dune-hunters.js';
import {advanceHabitat,localStock,recycleStage,remainingLoss,stageKeys} from './coastal-food.js';
import {solarGeometry} from './coastal-climate.js';

const sat=x=>Math.max(0,Math.min(1,x));
const windowAt=(day,start,end,ramp)=>sat((day-start)/ramp)*sat((end-day)/ramp);
const summer=day=>windowAt(day,171,310,19);
const cricket='sand-field-cricket', cone='marsh-conehead';
export const singingInsects=new WeakSet();
export const insectSounds=new Set([cricket,cone]);

// Normalized tissue per unit of stage abundance. Hatching transfers tissue,
// while development and reproduction must draw the extra mass from food.
export const insectMass=Object.freeze({eggs:.003,nymphs:.012,adults:.025});
const tissue=p=>p.eggs*insectMass.eggs+p.nymphs*insectMass.nymphs+p.adults*insectMass.adults;
export function startInsectBudgets(eco){
 return Object.fromEntries([...insectSounds].map(kind=>[kind,{
  opening:tissue(eco.insects[kind]),leaves:0,litter:0,growth:0,laid:0,hatched:0,molted:0,
  respiration:0,waste:0,mortality:0,observed:{},background:{}
 }]));
}
export function insectBalance(eco,kind){
 const b=eco.insectBudgets[kind];
 const sum=meals=>Object.values(meals).reduce((n,v)=>n+v,0);
 return tissue(eco.insects[kind])-b.opening-b.leaves-b.litter+b.respiration+b.waste+b.mortality+sum(b.observed)+sum(b.background);
}
export function insectCatch(b,predator,amount,observed){
 if(!predator){b.mortality+=amount;return;}
 const meals=observed?b.observed:b.background;
 meals[predator]=(meals[predator]??0)+amount;
}

// Relative stage abundance across the island. The cricket has overlapping
// generations. The conehead winters as eggs and calls in late summer.
export function initialInsects(day){
 const active=summer(day);
 return {
  [cricket]:{eggs:.58,nymphs:.48,adults:.28+.38*windowAt(day,60,335,50)},
  [cone]:{eggs:.88-.65*windowAt(day,95,270,55),nymphs:.68*windowAt(day,80,236,45),adults:.77*active}
 };
}

const cohorts=new Map([...insectSounds].map(kind=>[kind,
 stageKeys(kind,['eggs','nymphs','adults'],0,
  kind===cone?['swaleFloraVigor','wrack','racerunners','tigerBeetles']:['duneFloraVigor','wrack','detritusPool','racerunners','tigerBeetles'])]));
// Exchange adult shares across each resolved boundary once, using opening
// densities. Egg banks and short-ranging nymphs stay in their own 48 m patch.
// An unresolved coastline cannot supply an unlimited stream of founders.
function disperseAdults(keys,columns,rate,leaf){
 const [plants,litter,,,,,adults]=columns;
 if(!keys.size || !adults.mean || !rate)return;
 const cells=adults.f.cells;
 const quality=key=>sat(1.7*(leaf*plants.mean*(plants.f.cells[key]?.weight??plants.bg)
                            +(1-leaf)*litter.mean*(litter.f.cells[key]?.weight??litter.bg)));
 for(const key of keys){
  const c=cells[key];
  if(c)c.next=c.weight;
 }
 for(const key of keys){
  const c=cells[key];
  if(!c || !keys.has(c.right))continue;
  const right=cells[c.right];
  if(!right)continue;
  const moved=rate*(c.weight*quality(c.right)-right.weight*quality(key));
  c.next-=moved;
  right.next+=moved;
 }
 for(const key of keys)if(cells[key])cells[key].weight=cells[key].next;
}

export function advanceInsects(eco,hours,day,f){
 const dt=hours/24,heat=sat((f.airTemperature-10)/16);
 for(const [kind,stages] of cohorts){
  const marsh=kind===cone,plants=marsh?'swaleFloraVigor':'duneFloraVigor';
  const habitat=marsh?sat(1.3-2.4*eco.cycles.swaleSalinity):sat(1-.55*eco.externalState.sandDisturbance);
  const senescence=marsh?.012+.17*(1-windowAt(day,148,318,20)):.023;
  const leaf=marsh?1:.62;
  // Approximate the inundated share from the low edge of eligible calling
  // habitat through higher refuges. Individual voices use actual bed height.
  const flood=marsh?0:sat(((f.tide?.effectiveDatumM??0)-.28)/1.8);
  const dry=1-flood;
  // Saline water limits settlement during the adult season. Residents can
  // leave a stripped stretch even when it cannot support arrivals.
  const flight=marsh?windowAt(day,155,318,20)*habitat:dry;
  const movement=.5*-Math.expm1(-hours*.015*flight*heat);
  advanceHabitat(eco,[plants,'detritusPool','racerunners','tigerBeetles',...stages],(row,key,share)=>{
   const [cover,litter,lizards,beetles,eggs,nymphs,adults]=row;
   const green=Math.max(0,cover-.15),dead=Math.max(0,litter-.05);
   const available=leaf*green+(1-leaf)*dead;
   // Only mobile stages graze. Nymphs spend more of their intake on growth.
   const youngDemand=dt*.003*nymphs,adultDemand=dt*.0018*adults;
   const demand=youngDemand+adultDemand;
   const feeding=Math.min(available,demand*sat(available*1.7)*habitat*dry);
   const food=demand>0?feeding/demand:0;
   const leaves=available>0?feeding*leaf*green/available:0;
   const budget=eco.insectBudgets[kind];
   const {eggs:E,nymphs:N,adults:A}=insectMass;
   const youngSupply=youngDemand*food*.45*heat;
   const molt=Math.min(dt*nymphs*heat*food*(marsh?windowAt(day,155,275,28)/33:1/39),
    youngSupply/(A-N),sat(1-adults));
   const room=N*sat(1-nymphs+molt);
   const hatch=Math.min(room,E*dt*eggs*heat*dry*(marsh?habitat*windowAt(day,78,172,20)/24:1/18));
   const maturation=molt*(A-N);
   const growth=Math.min(room-hatch,Math.max(0,youngSupply-maturation)*sat(1-nymphs));
   const laid=Math.min(adultDemand*food*.45*heat,E*dt*adults*food*heat*(marsh?summer(day)/9:1/12)*sat(1-eggs));
   const respiration=.2*feeding,waste=feeding-respiration-growth-maturation-laid;
   budget.leaves+=leaves*share;
   budget.litter+=(feeding-leaves)*share;
   budget.growth+=(growth+maturation)*share;
   budget.laid+=laid*share;
   budget.hatched+=hatch*share;
   budget.molted+=molt*A*share;
   budget.respiration+=respiration*share;
   budget.waste+=waste*share;
   // Crickets and coneheads are counted by stage. Convert only actual
   // catches to tissue and keep each hunter's replacement credit separate.
   const loss=.004+.018*(1-food);
   let captured=0,debris=waste;
   function hunt(k,index,stock,stage,prey){
    const effort=Math.max(0,stock-.02)*(f.duneActivity?.[k]??1);
    const demand=Math.min(.4,dt*.007*effort)*prey;
    const units=stage===1?N:A;
    const taken=remainingLoss(eco,stages[stage],key,hours,demand,units,k==='tigerBeetles'?'beetle':false);
    const meal=units*taken,gain=Math.min(Math.max(0,5-row[index]),duneYield*meal);
    insectCatch(budget,k,meal*share,false);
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
   const youngTaken=hunt('racerunners',2,lizards,1,nymphs)+hunt('tigerBeetles',3,beetles,1,nymphs);
   // The same tall stems that put live callers out of reach also shelter
   // adults in the background hunt. Ground-level nymphs remain accessible.
   const shelter=marsh?sat(1.7*green):0;
   const adultTaken=hunt('racerunners',2,lizards,2,adults*(1-shelter));
   // Flood mortality acts only on surviving stock. Recycle drowned tissue
   // once alongside ordinary losses. Buried eggs tolerate short overwash.
   const drowned=(stock,rate)=>flood?stock*-Math.expm1(-dt*flood*rate):0;
   const eggLoss=dt*.001*eggs+drowned(Math.max(0,eggs*(1-.001*dt)-hatch/E),.32);
   const youngLoss=dt*loss*nymphs+drowned(Math.max(0,nymphs*(1-loss*dt)-youngTaken-molt),2.4);
   const adultLoss=dt*(senescence+loss)*adults+drowned(Math.max(0,adults*(1-dt*(senescence+loss))-adultTaken),1.45);
   const deaths=youngLoss*N+adultLoss*A+eggLoss*E;
   budget.mortality+=deaths*share;
   debris+=deaths;
   row[0]-=leaves;
   row[1]-=feeding-leaves;
   eco.shoreBudget.insectMeals+=(feeding-leaves)*share;
   row[1]=recycleStage(eco,row[1],debris,share);
   row[4]=eggs+(laid-hatch)/E-eggLoss;
   row[5]=nymphs+(hatch+growth)/N-molt-youngLoss-youngTaken;
   row[6]=adults+molt-adultLoss-adultTaken;
   eco.energyFlow.insectGrazing+=feeding*share;
   eco.energyFlow.insectPredation+=captured*share;
  },(keys,columns)=>disperseAdults(keys,columns,movement,leaf));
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
  if((ctx.bioHours??0)<a.vacantUntil){a.present=false;continue;}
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
  if(!a.present||a.carried)continue;
  const dx=player?a.x-player.x:0,dz=player?a.z-player.z:0;
  const distance=player&&Math.abs(a.y-player.y)<2.3?Math.hypot(dx,dz):Infinity;
  const startle=.84+.32*a.rank+.09*Math.min(6,player?.speed??0);
  a.alarm=Math.max(0,a.alarm-dt);
  if(distance<startle){
   a.alarm=3+5*a.rank;
   a.travel=0;
   if(!marsh&&distance<startle*.53&&a.hop<=0){
    a.yaw=Math.atan2(dz,dx)+.42*Math.sin(a.phase);
    a.hop=.32;
   }
  }
  a.phase=(a.phase+dt*(2+a.voice*.35))%(2*Math.PI);
  if(marsh){
   // Retreat down the sheltered side of the same stem, above the flood line.
   const target=Math.max(seaLevel+.055,a.bed+(a.adult?a.perch*(a.alarm>0?.42:1):.065));
   const delta=Math.max(-dt*.85,Math.min(dt*.13,target-a.y));
   a.y+=delta;
   a.travel=Math.abs(delta)>.00001?1:0;
   if(a.travel)a.gait=((a.gait??0)+delta*190)%(2*Math.PI);
   a.state=a.travel?'climbing':a.alarm?'hiding':'perched';
  }else{
   a.rest-=dt;
   if(!a.alarm&&a.rest<=0){
    a.rest=8+5*Math.sin(a.phase);
    a.travel=.55+.35*a.rank;
    const homeward=(a.x-a.homeX)**2+(a.z-a.homeZ)**2>.25;
    a.yaw=homeward?Math.atan2(a.homeZ-a.z,a.homeX-a.x):a.phase;
   }
   const stride=a.hop>0?Math.min(dt,a.hop)*1.22:Math.min(dt,a.travel)*.084;
   a.travel=Math.max(0,a.travel-dt);
   a.hop=Math.max(0,a.hop-dt);
   if(stride){
    const x=a.x+stride*Math.cos(a.yaw),z=a.z+stride*Math.sin(a.yaw);
    const bed=land.height(x,z);
    if(bed>seaLevel+.015){a.x=x;a.z=z;a.bed=bed;}
    a.gait=((a.gait??0)+stride*270)%(2*Math.PI);
   }
   a.y=a.bed+.007+.105*Math.sin(Math.PI*a.hop/.32);
   a.state=a.hop?'jumping':a.alarm?'still and alert':a.travel?'foraging':'resting';
  }
  // Refresh stationary terrain samples in staggered batches after sculpting.
  if(Math.floor(time*3+a.rank)!==Math.floor((time-dt)*3+a.rank))a.bed=land.height(a.x,a.z);
  a.present=a.bed>seaLevel-(marsh?.22:0);
 }
}

export function canSing(a){
 return a.present&&a.adult&&!a.carried&&!a.alarm&&!a.travel&&!a.hop;
}

// SINA 481ss2 (24.8 C): ~22 ms half-widths, widening pulse intervals.
// 186ss (26 C): noisy high band with a strong ~279 Hz envelope and harmonic.
export function insectSignal(kind,random,rate,variant){
 const marsh=kind===cone,heat=Math.floor(variant/3),tau=2*Math.PI;
 const period=.51*Math.pow(.87,heat-2)+.009*random();
 const length=marsh?3.7+.6*random():period*(3+variant%3);
 const samples=new Float32Array(Math.ceil(rate*length));
 if(marsh){
  const hz=Math.min(rate*.41,9570+135*random()+35*(heat-2));
  const decay=Math.exp(-tau*720/rate),pole=2*decay*Math.cos(tau*hz/rate);
  const pulses=279+24*(heat-2)+3*random();
  let x=0,y=0,stroke=0;
  for(let i=0;i<samples.length;i++){
   const t=i/rate;
   const z=pole*x-decay*decay*y+(1-decay)*random();
   y=x;x=z;
   stroke+=(pulses+3*Math.sin(13*t)+6*random())/rate;
   const envelope=.18+.82*(.5+.5*Math.cos(tau*stroke))**2;
   samples[i]=.34*z*sat(t/1.05)*sat((length-t)/.045)*envelope;
  }
 }else{
  const hz=3618+32*random()+18*(heat-2);
  for(let start=0;start<length-.5*period;start+=period*(1+.038*random())){
   const offsets=[0,.060,.126,.203],width=.045*period/.51;
   for(let j=0;j<offsets.length;j++){
    const first=Math.round((start+offsets[j]*period/.51)*rate);
    const amp=.21*([.75,.92,1,.91][j]+.06*random());
    let phase=0;
    for(let k=0;k<width*rate&&first+k<samples.length;k++){
     const u=k/(width*rate);
     phase+=tau*(hz+70*(.5-u)+16*random())/rate;
     samples[first+k]=amp*Math.sin(Math.PI*u)**2*Math.sin(phase);
    }
   }
  }
 }
 return samples;
}

// Body coordinates in millimetres, along the spine, lateral and dorsal.
// Coneheads grip an emergent blade with the cone pointing up the stem.
export function drawInsects(sites,camera,limit,out,span,record){
 for(const a of sites){
  if(!a.present)continue;
  const distance=camera?Math.hypot(a.x-camera.x,a.y-camera.y,a.z-camera.z):0;
  if(distance>Math.min(limit,15))continue;
  const marsh=a.kind===cone,scale=.001*(a.adult?1:.62)*(.96+.04*a.voice);
  const fx=Math.cos(a.yaw),fz=Math.sin(a.yaw);
  const body=marsh?[.32,.48,.085]:[.048,.028,.021];
  const wing=marsh?[.45,.61,.12]:[.14,.072,.032];
  const edge=marsh?[.72,.75,.26]:[.36,.19,.079];
  const dark=[.022,.014,.012];
  function point(u,v,h){
   const forward=scale*(marsh?h:u),side=v*scale;
   return [a.x+fx*forward-fz*side,a.y+scale*(marsh?u:h),a.z+fz*forward+fx*side];
  }
  function line(from,to,width,color,flat=1){
   span(out,...point(...from),...point(...to),scale*width,...color,1,.09,0,flat,.48,0,0,marsh?-.01:.01);
  }
  if(marsh){
   // Keep stem segments short enough that a macro view cannot cull the
   // entire perch when the midpoint of a tall blade passes behind the eye.
   const root=(a.bed-a.y)/scale,tip=(a.bed+a.perch+.16-a.y)/scale;
   const count=Math.ceil((tip-root)*scale/.13);
   for(let i=0;i<count;i++){
    const u=root+(tip-root)*i/count,v=root+(tip-root)*(i+1)/count;
    line([u-6,-.7,-8],[v+6,-.7,-8],3.7,[.24,.36,.055]);
   }
   line([root+.31*(tip-root),0,-8],[tip-115,98,-55],4,body,.34);
  }
  const first=out.length;
  const tail=marsh?-21:-14;
  line([tail,0,0],[7,0,0],marsh?3.2:4.5,body,.89);
  line([3,0,0],[11,0,0],4.2,body);
  line([9,0,0],[16,0,0],3.7,body);
  if(marsh)line([13,0,0],[22,0,1],2.3,wing);
  for(const side of [-1,1]){
   const lift=singingInsects.has(a)?3+1.1*Math.sin(a.phase*34):0;
   const back=a.adult?tail-(marsh?9:0):-5;
   line([6,side*2,3],[back,side,1+lift],2.55,wing,.55);
   if(distance>4)continue;
   line([12,side*3,1],[14,side*3,1],1.42,dark);
   line([13,side*4.2,1.35],[13.4,side*4.2,1.35],.31,[.84,.78,.55]);
   line([5,side*3,4],[back,side,1.6+lift],.37,edge);
   const sweep=side*(15+5*Math.sin(a.phase+side));
   line([14,side*2,2],[27,sweep*.42,10],.39,edge);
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
