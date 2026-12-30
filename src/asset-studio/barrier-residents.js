import {driveReptile} from './ground-stride.js';
import {mouthContact} from './reptile-anatomy.js';
import {notice,obscured} from './animal-attention.js';
import {billLandmarks} from './beach-birds.js';
import {hopperAccessible} from './coastal-hoppers.js';
import {probeSpawn} from './shore-probes.js';
import {stepBipedIK} from './coastal-kinematics.js';
import {tending,relieving,shoreCare} from './shorebird-families.js';
import {provisionChick} from './coastal-reproduction.js';
import {tidalHunters} from './snowy-egret.js';
import {waders} from './coastal-waders.js';

export const barrierSpecies=[
 {id:'wilsons-plover',guild:'wilsonsPlovers',commonName:'Wilson’s plover',scientific:'Anarhynchus wilsonia',group:'Beach-nesting plover',perSector:.6,baseCount:3,scaleRangeCm:[16,20],medium:'beach'},
 {id:'american-oystercatcher',guild:'oystercatchers',commonName:'American oystercatcher',scientific:'Haematopus palliatus',group:'Shellfish-feeding shorebird',perSector:.45,baseCount:2,scaleRangeCm:[40,44],medium:'beach'},
 {id:'diamondback-terrapin',guild:'terrapins',commonName:'Diamondback terrapin',scientific:'Malaclemys terrapin',group:'Estuarine turtle',perSector:.65,baseCount:3,scaleRangeCm:[13,23],medium:'swale-water'}
];
export const snowyPlover={id:'snowy-plover',guild:'snowyPlovers',commonName:'Snowy plover',
 scientific:'Anarhynchus nivosus',group:'Beach-nesting plover',perSector:.46,baseCount:2,
 scaleRangeCm:[14.7,17],medium:'beach',span:2.15,openSand:true,territoryStock:.134};
export const barrierTraits=Object.fromEntries([...barrierSpecies,snowyPlover,...Object.values(tidalHunters)].map(s=>[s.id,s]));
export const barrierDiets={
 ...Object.fromEntries(Object.entries(waders).map(([guild,p])=>[guild,p.diet])),
 terrapins:{marshPeriwinkles:.62,fiddlerCrabs:.38}
};
const limit=(lo,hi,x)=>Math.max(lo,Math.min(hi,x));

// An adult can rest on a bank too crowded for a scrape. Use the same
// cover and burial fields that limit the establishment of strand plants.
export function openScrape(e){
 return e.pioneerCover<.28&&e.slope<.16&&e.organicMatter<.21&&e.burial<.065;
}

// One territory has a feeding flat and a separately surveyed dry refuge.
// A missing flat, or a channel with no exposed bank, cannot host a resident.
export function barrierResidents(land,point,band,along,rng,add,species=barrierSpecies){
 const sea=land.climate.seaLevelOffset;
 for(const s of species){
  const turtle=s.guild==='terrapins',plover=shoreCare[s.guild]?.food==='self';
  if((turtle && band!=='bay') || rng()>s.perSector)continue;
  let flat,bank,plot,flatError=Infinity,bankError=Infinity,plotError=Infinity;
  const a=along+(rng()-.5)*24,bay=band==='bay';
  for(let d=bay?205:-8;d<=(bay?294:46);d+=bay?2:1){
   const [x,z]=point(land,d,a),h=land.height(x,z)-sea;
   const err=Math.abs(h-(turtle?-.38:waders[s.guild].flat));
   if(err<flatError){flatError=err;flat={x,z,h:h+sea};}
   const be=Math.abs(h-(turtle?.65:.86));
   if(s.openSand&&h>.36&&be<plotError){
    const e=land.environment(x,z,h+sea);
    if(openScrape(e)){plot={x,z};plotError=be;}
   }
   if(h>.36 && be<bankError){bankError=be;bank={x,z,h:h+sea};}
  }
  if(!bank || flatError>(turtle?.29:.16))continue;
  if(turtle && land.environment(flat.x,flat.z,flat.h).salinity<.18)continue;
  const refuge=plot??bank;
  const length=(s.scaleRangeCm[0]+rng()*(s.scaleRangeCm[1]-s.scaleRangeCm[0]))*.01;
  const height=length*(turtle?.36:.31);
  add({speciesId:s.id,guild:s.guild,commonName:s.commonName,scientific:s.scientific,
   len:length,width:length*(turtle?.64:.34),height,wingSpan:turtle?0:length*(s.span??(plover?2.4:1.95)),
   color:turtle?[.24,.24,.13]:plover?[.49,.42,.31]:[.09,.07,.06],accent:[.87,.84,.75],
   rank:s.territoryStock?rng()*s.territoryStock/.49:.12+.24*rng(),lifeStage:'adult',sex:rng()<.66?'F':'M',maxAge:(turtle?22:plover?8:16)*365*24,
   x:flat.x,z:flat.z,y:flat.h+height,bedY:flat.h,homeX:flat.x,homeZ:flat.z,
   hasNest:!s.openSand||!!plot,nestX:refuge.x,nestZ:refuge.z,homeAlong:a,state:'foraging'});
 }
}

const preyBuckets={beachHoppers:'hoppers',bayScallops:'scallops',coquinaClams:'snails',fiddlerCrabs:'fiddlers',marshPeriwinkles:'snails'};
export function stepBarrierResident(a,dt,ctx,placed,consume){
 if(dt<=0)return;
 const {land,ecology:eco,seaLevel,time}=ctx, turtle=a.guild==='terrapins',plover=shoreCare[a.guild]?.food==='self';
 const sense=ctx.stimuli?.senseThreat(a,null,seaLevel),alert=(sense?.threat??0)>.18;
 const hx=a.homeX??a.anchorX??a.x,hz=a.homeZ??a.anchorZ??a.z;
 const family=a.brood?.care;
 if(family){
  a.fear=alert?Math.max(a.fear??0,sense.threat):Math.max(0,(a.fear??0)-dt*.6);
  a.tucked=false;
  if(alert)for(const c of a.brood.children){
   if(c.alive!==false&&Math.hypot(c.x-a.x,c.z-a.z)<10)c.familyAlarm=time+2.5;
  }
 }
 const bx=a.nestX??hx,bz=a.nestZ??hz;
 const hour=land.climate.solarHour;
 const bask=turtle && hour>10 && hour<16 && Math.sin(time*.012+a.id*.7)>.48;
 const eggs=a.brood?.phase==='eggs' && a.brood.remaining>0,young=a.brood?.children?.find(c=>c.alive!==false&&(!family||!c.carried)&&c.satiation<.7);
 const night=hour<5.5||hour>19.5;
 const length=a.len*(a.bipedRig?.motion?a.sizeScale??1:1);
 const wadingLimit=length*(waders[a.guild]?.wade??.29), flooded=land.height(hx,hz)<seaLevel-wadingLimit;
 const flushing=!turtle && !a.downy && seaLevel-land.height(a.x,a.z)>wadingLimit;
 const visitNest=eggs && (turtle?land.climate.dayOfYear===a.brood.start:family?tending(a):a.satiation>.37);
 const deliver=family&&!plover&&young&&a.billMeal>0;
 const escort=family&&plover&&a.brood.phase==='young'&&a.brood.children.find(c=>c.alive!==false&&!c.carried);
 const rest=turtle?bask||visitNest:night||flooded||visitNest||(family?deliver:!plover&&!!young&&a.satiation>.4);
 if(plover&&!placed&&!alert&&!flushing&&!rest&&!escort&&probeSpawn(a,dt,ctx))return;
 // Let the articulated stance solver bring the bill within reach.
 // A jumping or buried hopper can leave the strike zone mid-step.
 const intent=a.bipedRig?.intent,picksHoppers=barrierDiets[a.guild]?.beachHoppers;
 if(picksHoppers&&intent&&!placed&&!rest&&!flushing&&!alert&&!escort&&a.satiation<=.83&&
    !(a.feedTimer>0)&&time>=(a.digestUntil??0)){
  let quarry,range=6*length;
  for(const p of ctx.nearList?.('hoppers',a)??ctx.hoppers??[]){
   if(p.guild!=='beachHoppers'||!p.emerged||p.carried||p.alive===false)continue;
   const d=Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z);
   if(d>=range||!hopperAccessible(a,p,seaLevel-land.height(p.x,p.z)))continue;
   if(obscured(land,billLandmarks(a).eye,p.x,p.y,p.z))continue;
   quarry=p;range=d;
  }
  if(quarry){
   const p=quarry;
   notice(a,p.id,'prey',p.x,p.y,p.z,.8,time,.55);
   intent.quarry=p;
   intent.flight=false;
   a.distraction=0;
   a.state='probing';a.stateLabel='following a beach hopper';
   // consumePrey tests the solved tip against the prey body.
   if(!a.airborne&&consume?.(a,p,.14,ctx))a.lastMeal=p.guild;
   return;
  }
 }
 const wiggle=rest?.14:.95,phase=time*.064+(typeof a.id==='number'?a.id:0);
 let tx=(rest?bx:hx)+wiggle*Math.sin(phase),tz=(rest?bz:hz)+wiggle*Math.cos(.71*phase);
 if(family){
  if(visitNest){tx=bx+(relieving(a)?.35:0);tz=bz;}
  else if(deliver){tx=young.x;tz=young.z;}
  else if(escort&&a.satiation>.24){tx=escort.x+(a.sex==='M'?.52:-.52);tz=escort.z+.25;}
  else if(rest){tx+=a.sex==='M'?.92:-.92;}
 }
 const distract=family&&plover&&alert&&(eggs||escort)&&!flushing&&
  Math.hypot(a.x-bx,a.z-bz)<6&&Math.hypot(sense.threatX-bx,sense.threatZ-bz)<5;
 if(distract){
  // A close threat draws the bird out of the scrape on a low, uneven run.
  const away=Math.atan2(sense.threatZ-bz,sense.threatX-bx)+(a.sex==='M'?1:-1)*.85;
  tx=bx+7*Math.cos(away);tz=bz+7*Math.sin(away);
 }else if(alert){tx=turtle?hx:a.x+(a.x-sense.threatX)*3;tz=turtle?hz:a.z+(a.z-sense.threatZ)*3;}
 if(family&&plover)a.distraction=distract ? .5+.13*Math.sin(time*12) : 0;
 const stride=turtle&&ctx.habitatTravel;
 let prey;
 if(stride&&!placed&&!rest&&!alert&&a.satiation<=.83&&!(a.feedTimer>0)){
  let radius=a.len*5;
  for(const guild of Object.keys(barrierDiets[a.guild])){
   const bucket=preyBuckets[guild];
   for(const p of ctx.nearList?.(bucket,a)??ctx[bucket]??[]){
    if(p.guild!==guild||!p.emerged||p.carried||p.alive===false)continue;
    const d=Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z);
    if(d>=radius||obscured(land,a,p.x,p.y,p.z))continue;
    prey=p;radius=d;
   }
  }
  if(prey){
   notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.72,time,.8);
   tx=prey.x;tz=prey.z;
  }
 }
 const dx=tx-a.x,dz=tz-a.z,dist=Math.hypot(dx,dz);
 const commute=family&&!alert&&!escort&&dist>(a.airborne ? .7 : 5);
 const speed=Math.min(dist/Math.max(.0001,dt),turtle?(alert?.38:.12):commute?Math.min(4.2,1.7*dist):
  flushing?1.9:distract ? .57+.19*Math.sin(time*12) : alert?.96:.34);
 const moving=dist>.07 && dt>0;
 if(stride){
  const neck=.52*a.len*(a.sizeScale??1);
  const pace=prey?Math.min(speed,Math.max(0,(dist-neck)*7)):moving?speed:0;
  const dive=alert?seaLevel-a.len:prey?.y;
  driveReptile(a,dt,ctx,{heading:moving||prey?Math.atan2(dz,dx):a.yaw,speed:pace,
   depthGoal:dive,escaping:alert});
 }else{
  a.vx=moving?speed*dx/dist:0;a.vz=moving?speed*dz/dist:0;
  if(moving)a.yaw=Math.atan2(a.vz,a.vx);
  a.x+=a.vx*dt;a.z+=a.vz*dt;
 }
 const bed=land.height(a.x,a.z),depth=seaLevel-bed;
 const lastY=a.y;
 if(!stride)a.bedY=bed;
 a.airborne=flushing;
 if(!stride)a.y=turtle?Math.max(bed+a.height*.53,depth>.16?seaLevel-.13:bed):bed+.48*a.height+a.len*.18;
 if(family&&!alert){
  const target=commute?Math.max(a.y,seaLevel)+Math.min(1.35,dist*.28):a.y;
  a.y=Math.max(a.y,lastY+limit(-dt*2.6,dt*2,target-lastY));
  a.airborne=flushing||commute||a.y>bed+.48*a.height+a.len*.18+.05;
 }
 if(flushing)a.y=Math.max(a.y,seaLevel+a.height*.8+Math.min(a.len,Math.max(0,depth-wadingLimit)*1.8));
 const atNest=Math.hypot(a.x-bx,a.z-bz)<(family?.19:.65);
 const minDepth=waders[a.guild]?.minDepth??-.30;
 const feeding=!a.airborne&&!alert&&!rest&&(turtle?depth>.05:depth<.14&&depth>minDepth);
 a.state=flushing?'flying to dry ground':alert?(turtle?'diving':'retreating'):atNest&&visitNest?(turtle?'laying':'incubating'):rest?(atNest?(turtle?'basking':'roosting'):'heading to bank'):feeding?(turtle?'grazing':'probing'):'walking';
 if(distract)a.state='drawing danger away from the scrape';
 if(family&&!alert&&!flushing){
  if(a.airborne)a.state=deliver?'carrying shellfish to chick':visitNest?'flying to the scrape':'flying to the flats';
  else if(visitNest&&relieving(a))a.state='relieving mate';
  else if(visitNest&&atNest){a.tucked=true;a.y=bed+.62*a.height;}
  else if(deliver)a.state=dist<.3?'offering shellfish':'bringing shellfish to chick';
  else if(escort&&!feeding)a.state='guarding brood';
 }
 a.stateLabel=a.state;
 if(!turtle && a.bipedRig)stepBipedIK(a,dt,land,a.vx,a.vz,speed,a.airborne,feeding,time);
 if(!family&&!plover&&young&&atNest&&!turtle&&Math.hypot(a.x-young.x,a.z-young.z)<1)provisionChick(a,young,dt,eco);
 // Keep an actual fraction of a successful catch out of the adult's gut.
 const reserveCatch=before=>{
  if(!family||plover||!young||a.billMeal>0)return;
  a.billMeal=Math.min(.09,Math.max(0,a.satiation-before));
  a.satiation-=a.billMeal;
 };
 if(!feeding || placed || !eco || a.feedTimer>0 || time<(a.digestUntil??0) || a.satiation>.83)return;
 const sector=a.foodSector??a.sectorKey;
 const options=Object.entries(barrierDiets[a.guild]);
 if(consume)for(const [guild] of options){
  if(guild==='beachHoppers'&&picksHoppers)continue;
  const bucket=preyBuckets[guild];
  if(!bucket)continue;
  for(const p of (ctx.nearList?.(bucket,a)??ctx[bucket]??[])){
   if(p.guild!==guild || !p.emerged || p.alive===false || p.carried ||
    Math.hypot(a.x-p.x,a.z-p.z)>.08+a.len*.45 || Math.abs(a.y-p.y)>.14+a.len*.3)continue;
   if(stride&&!mouthContact(a,p))continue;
   const before=a.satiation;
   if(consume(a,p,.14,ctx)){a.lastMeal=guild;reserveCatch(before);return;}
  }
 }
 if(prey)return;
 // Exposed Gulf sand supports hoppers and coquinas. The inner bay supports
 // snails and crabs and gives the oystercatcher access to exposed bivalves.
 let source,availability=0;
 for(const [guild,preference] of options){
  if(a.band==='gulf' && (guild==='fiddlerCrabs'||guild==='bayScallops'))continue;
  const score=preference*(eco.foodAt(guild,sector)??0);
  if(score>availability){source=guild;availability=score;}
 }
 if(!source){a.feedTimer=1.7;return;}
 const request=.000028*(a.len/.2);
 const paid=eco.seabirdBudgets?.[a.guild]?eco.feedLocal(a.guild,source,sector,request,.125)
  :eco.transfer(source,a.guild,request,.35,undefined,sector,0,true);
 a.feedTimer=paid>0?3.4:1.7;
 if(paid>0){const before=a.satiation;a.satiation=limit(0,1,a.satiation+.14*paid);a.lastMeal=source;reserveCatch(before);}
}

const shell=[.19,.205,.113],rim=[.38,.34,.20],skin=[.51,.55,.51],ink=[.065,.076,.069];
export function terrapinForm(emit,phase=0,detail=true){
 emit(-.035,0,0,.40,.31,.183,shell);
 emit(-.035,-.085,0,.408,.314,.074,rim);
 emit(.32,.018,0,.108,.085,.082,skin);
 emit(.429,.052,0,.103,.087,.079,skin);
 for(const s of [-1,1]){
  for(const k of [-1,1]){
   const f=.015+k*.24+.044*Math.sin(phase+k*s);
   emit(f,-.105,s*.253,.115,.113,.054,skin);
   emit(f+k*.055,-.12,s*.335,.088,.081,.034,skin);
  }
  emit(.467,.088,s*.066,.022,.012,.016,ink);
 }
 emit(-.427,-.097,0,.093,.034,.026,skin);
 if(detail)for(const side of [-1,1]){
  emit(.446,.076,side*.079,.012,.007,.009,ink);
  emit(.395,.057,side*.078,.010,.006,.008,ink);
 }
 if(detail)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  const f=i*.165-.035,s=j*.136,y=.18*Math.sqrt(1-(i*.42)**2-(j*.45)**2);
  emit(f,y-.012,s,.084,.058,.021,rim);
  emit(f,y+.003,s,.056,.037,.015,shell);
 }
}
