import {bindPair,linkResidents,shoreCare} from './shorebird-families.js';
import {inTerritory,waders} from './coastal-waders.js';
import {assignRecruit} from './coastal-food.js';
import {bedMouths} from './coastal-crab-budget.js';
import {swaleWater,releaseMinnow} from './coastal-swales.js';
import {nests,isSeabird} from './coastal-seabirds.js';
import {firstFeeding} from './coastal-baitfish.js';
import {firstLength,schoolLength,youngDays,youngSupply,growFry} from './coastal-fish-nursery.js';
import {fundBrood,spendReserve} from './coastal-reproduction.js';
import {foodSupply} from './coastal-diets.js';
import {growNestling} from './shorebird-brood.js';
export {walkChick} from './shorebird-brood.js';
// Representative broods in a streamed sector. Dates are Gulf Coast seasonal
// windows, staggered by territory, not elapsed seconds or the camera position.
const broods = {
 ...nests,
 'snowy-plover':{type:'nest',start:53,spread:126,eggs:26,young:31,count:3,hatch:.041,grown:.157},
 'wilsons-plover':{type:'nest',start:86,spread:47,eggs:25,young:30,count:3,hatch:.044,grown:.17},
 'american-oystercatcher':{type:'nest',start:72,spread:48,eggs:27,young:62,count:2,hatch:.075,grown:.41},
 'diamondback-terrapin':{type:'buried',start:126,spread:44,eggs:68,young:72,count:4,hatch:.030,grown:.053},
 'killifish':        {type:'attached', start:89, spread:15, eggs:7, young:19, repeat:29, last:249, count:2, hatch:.0045, grown:.022},
 'baitfish':         {type:'pelagic', start:113, spread:20, eggs:1, young:youngDays, repeat:21, last:251, count:3, hatch:firstLength, grown:schoolLength},
 'atlantic-stingray':{type:'nursery', start:200, spread:24, eggs:0, young:74, count:1, hatch:.12, grown:.22},
 'bonnethead-shark': {type:'nursery', start:225, spread:29, eggs:0, young:78, count:2, hatch:.33, grown:.49},
 'racerunner':       {type:'buried', start:126, spread:28, eggs:47, young:44, count:2, hatch:.057, grown:.112},
 'grass-shrimp':     {type:'brooding', start:99, spread:23, eggs:14, young:19, repeat:38, last:242, count:1, hatch:.006, grown:.016},
 'beach-hopper':     {type:'pouch', start:84, spread:23, eggs:13, young:22, repeat:42, last:247, count:2, hatch:.0025, grown:.010}
};
export function calendarManaged(id){return !!broods[id] || id==='sanderling'||id==='pompano';}

// The shell and its markings stay in a single pose in the scrape.
const eggWidth=.018,eggLift=eggWidth*.71,eggRows=7;
function nestClutch(x,z,plan,land,egg){
 const w=egg?egg[1]/2:eggWidth,l=egg?egg[0]/2:1.4*w;
 const seed=Math.sin(x*17.71+z*37.31)*43758.5453,angle=2*Math.PI*(seed-Math.floor(seed));
 const shells=[],bed=land.height(x,z);
 for(let i=0;i<plan.count;i++){
  const t=angle+i*(egg?2*Math.PI/plan.count:2.39996);
  const r=plan.count===1?0:egg?l*1.14:.045;
  const ex=x+r*Math.cos(t),ez=z+r*Math.sin(t);
  const heading=t+Math.PI+.18*Math.sin(i+angle),c=Math.cos(heading),s=Math.sin(heading);
  const ey=land.height(ex,ez)-bed+w*.71;
  shells.push([ex,ey,ez,l*c,0,l*s,-w*s,0,w*c,.96,.59,.51,.33,.96,.1,0]);
  for(let k=0;k<eggRows-1;k++){
   const phi=angle+k*2.39996,q=.35+.12*(k%4);
   const u=l*q*Math.cos(phi),v=w*q*Math.sin(phi);
   shells.push([ex+u*c-v*s,ey+w*.96*Math.sqrt(1-q*q),ez+u*s+v*c,.0023,0,0,0,0,.0015,.55,.17,.11,.06,.94,.1,0]);
  }
 }
 return shells;
}

export function registerNursery(rec,a,land,water){
 const plan=broods[a.speciesId];
 if(a.guild==='rays' && a.lifeStage==='juvenile')return;
 if(!plan || (plan.type==='nest' && !a.hasNest) || (['pouch','brooding','attached','buried','pelagic'].includes(plan.type) && a.sex==='M'))return;
 const sites=rec.nurseries??=[];
 if(sites.some(s=>s.parent.speciesId===a.speciesId))return;
 const seed=(a.guild==='coastalSharks'||a.guild==='rays'||plan.type==='brooding'||plan.type==='attached'||plan.type==='pelagic')?shrimpSeed(a):(Math.sin(a.phase*73.23+a.rank*19.11)*43758.5453)%1;
 const x=plan.type==='attached'?a.basinX??a.x:a.nestX??a.x;
 const z=plan.type==='attached'?a.basinZ??a.z:a.nestZ??a.z,bed=land.height(x,z),sea=land.climate?.seaLevelOffset??0;
 if(plan.type==='attached' && bed>=(water??sea)-.08)return;
 if(plan.type==='nest'&&bed<=sea+.10)return;
 if(['pelagic','nursery','brooding'].includes(plan.type)&&bed>=sea-.02)return;
 const y=plan.type==='attached'?bed+.013:plan.type==='pelagic'?Math.min(sea-.012,Math.max(bed+.02,a.y)):bed;
 const site={parent:a,plan,x,y,z,start:a.nestStart??plan.start+Math.floor(Math.abs(seed)*plan.spread),phase:'inactive',children:[],cycle:-1};
 if(plan.type==='nest'){
  const egg=rec.speciesCare&&shoreCare[a.guild]?.egg;
  site.clutch=nestClutch(x,z,plan,land,egg);
  if(egg)site.eggLift=egg[1]*.355;
 }
 sites.push(site);
 a.brood=site;
}

export function broodStage(site,day){
 const p=site.plan,elapsed=(p.type==='nest'?day:Math.floor(day))-site.start;
 if(elapsed<0)return {phase:'inactive',cycle:-1,age:0};
 const cycle=p.repeat?Math.floor(elapsed/p.repeat):0;
 const age=elapsed-cycle*(p.repeat||0);
 if((p.repeat && site.start+cycle*p.repeat>p.last)||age>=p.eggs+p.young+(p.type==='nest'?20:0))return {phase:'inactive',cycle:-1,age:0};
 return {phase:age<p.eggs?'eggs':age<p.eggs+p.young?'young':'fledged',cycle,age:age-p.eggs};
}

// Cover and dissolved oxygen govern both immigration and first feeding.
export function shrimpHabitat(eco,key){
 if(!eco?.canopyAt)return 1;
 const blades=Math.max(0,eco.canopyAt(key)-.15);
 const oxygen=Math.min(1,Math.max(0,(eco.foodAt('marineOxygen',key)-.08)/.32));
 return oxygen*Math.min(1,1.2*blades/(blades+.17));
}
const shrimpSeed=a=>(Math.sin(a.sectorIdx*73.23+a.rank*19.11)*43758.5453)%1;

// Keep the visible length continuous when the independent growth clock takes over.
export function releaseShrimp(a){
 const scale=Math.max(.6,Math.min(.99,a.len/.022));
 a.len/=scale;a.width/=scale;a.height/=scale;
 a.sizeScale=scale;
 a.growth=(scale-.6)/.4;
 a.natalSite=null;
 a.dependent=false;
}

// Bonnetheads use an independent juvenile as a marker for a nursery area.
// Its younger neighbours come from regional stock, never from a juvenile mating.
export function nurseryAnchor(a){
 if(a.guild==='seagrassShrimp'&&!broods[a.speciesId])return false;
 if(isSeabird(a.guild))return a.hasNest && a.lifeStage==='adult' && !a.dependent && !a.natalSite;
 return a.guild==='coastalSharks' ? !a.dependent && !a.natalSite && a.growth===1 :
  (a.guild==='rays'||a.sex==='F') && a.lifeStage==='adult';
}

// Keep a pup's rendered size continuous when it leaves the seasonal nursery.
export function releasePup(a,adultLength=a.guild==='coastalSharks'?.55:.35){
 const scale=Math.min(.99,a.len/adultLength);
 a.len/=scale;a.width/=scale;a.height/=scale;
 a.sizeScale=scale;a.growth=0;
 a.natalSite=null;a.dependent=false;
}

// Replay the same brood calendar without creating rigs or retaining links
// to inactive parents. Keep the brood record even if all young were eaten.
export function syncArchivedBroods(sim,land,colonies,id){
 const day=Math.floor(land.climate?.dayOfYear??155);
 for(const c of colonies.values()){
  if(c.shark && day<broods['bonnethead-shark'].start)c.shark.nurseryUsed=false;
  if(c.broodDay===day)continue;
  c.broodDay=day;
  const parent=c.residents.find(a=>a.pouch?.care&&a.pouch.care.anchor===a.slot)??c.residents.find(a=>a.pouch)??c.residents.find(nurseryAnchor);
  if(!parent)continue;
  const plan=broods[id];
  if(plan.type==='nest' && !parent.pouch && land.height(parent.nestX,parent.nestZ)<=(land.climate?.seaLevelOffset??0)+.10)continue;
  const site={plan,parent,start:parent.nestStart??plan.start+Math.floor(Math.abs(shrimpSeed(parent))*plan.spread),
   cycle:-1,phase:'inactive',...parent.pouch,children:c.residents.filter(a=>a.dependent)};
  if(plan.type==='nest'){
   site.x=parent.nestX;site.z=parent.nestZ;
   if(sim.speciesCare)site.y=land.height(site.x,site.z);
   site.clutch=nestClutch(site.x,site.z,plan,land,site.care&&shoreCare[parent.guild]?.egg);
  }
  if(site.care)bindPair(site,parent,c.residents.find(a=>a!==parent&&a.pouch?.care));
  else if(sim.speciesCare&&plan.type==='nest')linkResidents(site,c.residents);
  for(const child of site.children)child.natalSite=site;
  const proxy={land,swaleLevel:sim.swaleLevel,agents:c.residents,ecology:sim.ecology,sectorRecords:[{nurseries:[site],shark:c.shark,capacity:c.sites.filter(site=>!site.speciesId||site.speciesId===id).length}]};
  syncNurseries(proxy,land,()=>({...parent,raidFood:null,brood:null,pouch:null,natalSite:site,age:0,lifeStage:'juvenile',
   ...(plan.type==='nest'?{x:site.x,z:site.z,hasNest:false}:null)}));
  c.residents=proxy.agents;
  const {start,cycle,phase,hatched,remaining}=site;
  parent.pouch={start,cycle,phase,hatched,remaining};
  if(site.exposureHours)parent.pouch.exposureHours=site.exposureHours;
  if(site.care){
   parent.pouch.care={...site.care};
   if(site.mate)site.mate.pouch=parent.pouch;
   // Compact residents cannot keep references into the temporary nursery.
   delete parent.brood;
   if(site.mate)delete site.mate.brood;
  }
  for(const child of c.residents){
   child.dependent=!!child.natalSite;
   delete child.natalSite;
  }
 }
}

// First feeding depends on small prey and dissolved oxygen at the hatch site.
export function hatchSupply(eco,parent){
 const sector=parent.sectorKey;
 if((parent.guild==='rays'||parent.guild==='coastalSharks') && eco?.foodAt?.(parent.guild,sector)<=.02)return 0;
 if(parent.guild==='seagrassShrimp' && eco?.foodAt){
  if(eco.foodAt(parent.guild,sector)<=.02)return 0;
  return shrimpHabitat(eco,sector)*foodSupply(eco,parent.guild,parent.speciesId,sector);
 }
 if(parent.speciesId!=='baitfish'||!eco?.foodAt)return foodSupply(eco,parent.guild,parent.speciesId,sector);
 if(eco.foodAt('baitfish',sector)<=.02)return 0;
 if(eco.baitfishBudget?.young){
  // A viable spawn must have produced actual hatchlings in this water.
  if(!(eco.foodAt('baitfish.early',sector)>0))return 0;
  return youngSupply(eco,sector,firstLength);
 }
 return firstFeeding(eco.foodAt('plankton',sector),eco.foodAt('marineOxygen',sector));
}

function checkFloodedClutch(site,sim,land){
 // Waders and turtles survey a bank beside their feeding flat. Other
 // nurseries, including colonial seabirds, have separate cohort accounts.
 const bank=!!waders[site.parent.guild]||site.plan?.type==='buried';
 if(bank&&site.phase==='eggs'&&site.remaining>0&&site.parent.hasNest&&
    land.height(site.x,site.z)<swaleWater(sim)){
  const flow=sim.ecology?.energyFlow;
  if(flow)flow.abandonedEggs=(flow.abandonedEggs??0)+site.remaining;
  site.remaining=0;
 }
}

export function syncNurseries(sim,land,makeYoung){
 const day=land.climate?.dayOfYear??155;
 let present, lost=false;
 for(const rec of sim.sectorRecords.values()){
  if(rec.broodDay===day){
   if(land.barrierRunup)for(const site of rec.nurseries??[])checkFloodedClutch(site,sim,land);
   continue;
  }
  // A replacement patrol cannot open a second settlement window this season.
  if(rec.shark && day<broods['bonnethead-shark'].start)rec.shark.nurseryUsed=false;
  rec.broodDay=day;
  for(const s of rec.nurseries||[]){
   const pelagic=s.plan.type==='pelagic'&&sim.ecology?.baitfishBudget?.young;
   // Linked dunes pay for buried eggs in cycleDuneBroods, even off camera.
   if(s.parent.guild==='racerunners' && sim.ecology?.duneHunterBudgets?.racerunners)continue;
   let {phase,cycle,age}=broodStage(s,day);
   if(phase!=='inactive' && cycle!==s.cycle){
    present??=new Set(sim.agents);
    if(!present.has(s.parent)||s.parent.alive===false){phase='inactive';cycle=-1;}
   }
   if(cycle!==s.cycle||phase==='eggs'||phase==='inactive'){
    // A nursery stops providing care. Its survivors now forage independently.
    for(const a of s.children){
     if(a.alive===false){lost=true;continue;}
     if(s.plan.type==='nest')growNestling(a,s.plan.young+20);
     else if(!pelagic){
      a.len=s.plan.grown;
      a.width=a.len*s.parent.width/s.parent.len;
      a.height=a.len*s.parent.height/s.parent.len;
     }
     a.natalSite=null;
     a.downy=false;
     a.targetAge=undefined;
     a.growth=1;
     if(a.guild==='coastalSharks'||a.guild==='rays')releasePup(a,s.parent.len);
     if(s.plan.type==='brooding')releaseShrimp(a);
     if(s.plan.type==='attached'||s.plan.type==='pelagic')releaseMinnow(a,s.parent.len);
     a.state='foraging';
     a.stateLabel='independent juvenile';
    }
    s.hatched=false;
    s.children=[];
   }
   if(phase!=='inactive'&&cycle!==s.cycle){
    if(s.exposureHours)s.exposureHours=0;
    if(s.plan.type==='brooding'||s.plan.type==='attached'||s.plan.type==='pelagic'){
     const p=s.parent;
     const attached=s.plan.type==='attached';
     const wet=!attached || land.height(p.basinX,p.basinZ)<swaleWater(sim)-.08;
     const mate=sim.agents.find(a=>a.guild===p.guild && a.sectorKey===p.sectorKey &&
      (s.plan.type!=='brooding'||a.speciesId===p.speciesId) &&
      (!attached || (a.basinX===p.basinX && a.basinZ===p.basinZ)) &&
      a.sex==='M' && a.lifeStage==='adult' && a.alive!==false && !a.carried && a.energy>.25);
     s.remaining=wet && mate && !p.carried && (sim.ecology?.foodAt?.(p.guild,p.sectorKey)??1)>.02 ? fundBrood(s,sim.ecology):0;
     if(s.remaining)spendReserve(mate,.022,sim.ecology);
    }else if(s.care){
     if(!s.mate&&sim.speciesCare)linkResidents(s,sim.agents);
     const female=s.parent.sex==='F'?s.parent:s.mate;
     // Egg production is charged once. Both adults pay for their own care.
     s.remaining=s.mate&&s.mate.alive!==false&&present.has(s.mate)&&female&&
      inTerritory(sim.ecology,s.parent)&&inTerritory(sim.ecology,s.mate)
      ?fundBrood({parent:female,plan:s.plan},sim.ecology):0;
    }else s.remaining=s.parent.guild==='coastalSharks'?s.plan.count:fundBrood(s,sim.ecology);
   }
   const hatching=s.phase==='eggs'&&s.cycle===cycle&&age>=0&&age<1;
   s.phase=phase;s.cycle=cycle;
   if(land.barrierRunup)checkFloodedClutch(s,sim,land);
   if(phase!=='young'&&phase!=='fledged')continue;
   if(!s.hatched){
    s.hatched=true;
    // Resolve survival once per clutch. Restoring food cannot re-hatch a failed brood.
    const parent=s.parent;
    const dry=s.plan.type==='attached' && land.height(parent.basinX,parent.basinZ)>=swaleWater(sim)-.08;
    const supply=dry?0:hatchSupply(sim.ecology,parent);
    const shark=parent.guild==='coastalSharks';
    if(shark && rec.shark){
     if(rec.shark.nurseryUsed)continue;
     rec.shark.nurseryUsed=true;
    }
    const condition=s.care?Math.max(parent.energy,s.mate?.energy??0):parent.energy??1;
    const survival=Math.min(1,supply/.65,shark?1:condition/.36);
    const survivors=Math.floor((s.remaining??s.plan.count)*survival+(parent.rank??.5)%1);
    for(let i=0;i<survivors && sim.agents.length<1800;i++){
     // Same .05 local biomass weight as a returning patrol, scaled by volume.
     if(shark && sim.ecology?.hunterBudgets && !assignRecruit(sim.ecology,parent.guild,parent.sectorKey,.05*(s.plan.hatch/parent.len)**3))break;
     const a=makeYoung(s,i);
     if(shark || parent.guild==='rays'){
      let slot=0;
      while(sim.agents.some(b=>b.guild===parent.guild && b.sectorKey===parent.sectorKey && b.slot===slot))slot++;
      Object.assign(a,{slot,energy:.65,satiation:.6,rank:.04,growth:0,sizeScale:1,shortageHours:0,natalIndex:i});
     }
     if(s.plan.type==='brooding'||s.plan.type==='attached'||s.plan.type==='pelagic'){
      const slots=new Set(sim.agents.filter(b=>b.speciesId===parent.speciesId && b.sectorKey===parent.sectorKey).map(b=>b.slot));
      let slot=0;
      while(slots.has(slot))slot++;
      if(s.plan.type==='pelagic'){
       // Keep young with the parent's school without overwriting an adult slot.
       const stride=rec.habitat?.get('baitfish')?.length??rec.capacity;
       slot=parent.slot%stride;
       while(slots.has(slot))slot+=stride;
       Object.assign(a,{natalIndex:i,shortageHours:0});
       if(pelagic){
        const len=s.plan.hatch;
        Object.assign(a,{len,width:len*parent.width/parent.len,height:len*parent.height/parent.len,
         sizeScale:1,growth:0,wingSpan:0});
        // Estimate an already established brood once, on first encounter.
        growFry(a,24*age,supply,sim.ecology.waterTempC);
       }
      }
      if(s.plan.type==='attached'){
       slot=parent.slot;
       while(slots.has(slot))slot+=bedMouths.sheepsheadMinnows;
       Object.assign(a,{basinX:parent.basinX,basinZ:parent.basinZ,natalIndex:i,dryHours:0});
      }
      Object.assign(a,{slot,sex:Math.abs(shrimpSeed(parent)+cycle*.618+i*.5)%1<.5?'F':'M',
       energy:.65,satiation:.6,rank:.04,maxAge:parent.maxAge});
     }
     sim.ecology?.recordBirth(a.guild,true);
     if(s.plan.type==='nest'){
      let slot=0;
      while(sim.agents.some(b=>b.guild===parent.guild && b.sectorKey===parent.sectorKey && b.slot===slot))slot++;
      Object.assign(a,{slot,billMeal:0,rank:.04+i*.015,energy:.65,satiation:.6,shortageHours:0,hasNest:false});
      a.natalIndex=i;a.hatchProgress=hatching?-i*.13:1;
      if(hatching){const shell=s.clutch[i*eggRows];a.x=shell[0];a.z=shell[2];}
     }
     s.children.push(a);sim.agents.push(a);
    }
   }
   for(const a of s.children){
    if(s.plan.type==='nest'){
     a.targetAge=age;
     if(a.plumageAge===undefined||a.alive===false||(a.dependent && isSeabird(a.guild)))growNestling(a,age);
     a.downy=phase==='young'&&(!s.care||age<s.plan.flight);a.sizeScale=1;
     if(a.downy&&!a.carried)a.y=land.height(a.x,a.z)+a.len*.31;
     continue;
    }
    // Loaded and archived fry grow together on the ecological clock.
    if(pelagic)continue;
    a.growth=Math.min(1,age/s.plan.young);
    const length=s.plan.hatch+(s.plan.grown-s.plan.hatch)*a.growth;
    a.len=length;a.width=length*s.parent.width/s.parent.len;a.height=length*s.parent.height/s.parent.len;
    a.wingSpan=s.parent.wingSpan?length*s.parent.wingSpan/s.parent.len:0;
    a.downy=false;
    a.lifeStage='juvenile';a.sizeScale=1;

   }
  }
 }

 if(lost)sim.agents=sim.agents.filter(a=>a.alive!==false);
}

export function drawNurseries(sim,camera,maxDist,out,push,nestBed=null){
 for(const rec of sim.sectorRecords?.values()||[])for(const site of rec.nurseries||[]){
  const {plan,phase,parent}=site;
  if(phase==='inactive'||phase==='fledged'||plan.type==='buried'||plan.type==='nursery')continue;
  const bird=plan.type==='nest',carried=plan.type==='brooding';
  if(plan.type==='pouch')continue; // Amphipods carry eggs inside the brood pouch.
  if(!bird&&phase!=='eggs'||carried&&parent.alive===false)continue;
  let x=carried?parent.x:site.x,y=carried?parent.y-parent.height*.31:site.y,z=carried?parent.z:site.z;
  if(camera&&Math.hypot(x-camera.x,y-camera.y,z-camera.z)>Math.min(maxDist,bird?28:3))continue;
  if(bird){
   const first=out.length,bed=nestBed??sim.land,lift=site.eggLift??eggLift;
   y=bed.height(x,z);
   const lining=parent.speciesId==='laughing-gull'?26:5;
   for(let i=0;i<lining;i++){
    const t=i*2.39996+site.start,r=.083+.028*Math.sin(i*3.7);
    const angle=t+.9+.65*Math.sin(i*19),length=.016+.011*Math.cos(i*2.2);
    const px=x+r*Math.cos(t),pz=z+r*Math.sin(t),tone=.83+.17*Math.cos(i);
    const dx=length*Math.cos(angle),dz=length*Math.sin(angle);
    const rise=nestBed ? .5*(bed.height(px+dx,pz+dz)-bed.height(px-dx,pz-dz)) : .003*Math.sin(i);
    push(out,px,bed.height(px,pz)+.001,pz,dx,rise,dz,-.0024*Math.sin(angle),0,.0024*Math.cos(angle),.47,.32*tone,.22*tone,.12*tone,.79,.18,0);
   }
   // A new slope can put adjacent eggs at different heights. Translate all
   // six speckles with their shell, without changing the saved clutch.
   if(phase==='eggs')for(let i=0;i<(site.remaining??plan.count);i++){
    const start=i*eggRows,[x0,y0,z0]=site.clutch[start];
    const base=nestBed?bed.height(x0,z0)+lift-y0:y;
    for(let j=start;j<start+eggRows;j++){
     const [ex,dy,ez,...shape]=site.clutch[j];
     push(out,ex,base+dy,ez,...shape);
    }
   }
   for(const chick of site.children){
    const t=chick.hatchProgress;
    if(t>=1||t===undefined)continue;
    const shell=site.clutch[chick.natalIndex*eggRows],progress=Math.max(0,t);
    const [ex,dy,ez,ax,ay,az,sx,sy,sz]=shell;
    for(const sign of [-1,1]){
     const spread=sign*(.38+progress*.94);
     const px=ex+spread*ax,pz=ez+spread*az;
     const seat=nestBed?bed.height(px,pz)+lift:y+dy;
     push(out,px,seat-progress*.008,pz,ax*.65,ay+sign*progress*.009,az*.65,
      sx,sy,sz,.91,.59,.51,.33,.96*(1-progress*progress),.10,0);
    }
   }
   // Both color and shadow passes must skip their extra sand displacement.
   if(nestBed)for(let i=first;i<out.length;i++)out[i].bedAligned=true;
   continue;
  }
  if(phase!=='eggs')continue;
  if(plan.type==='pelagic'){x+=.09*Math.sin(sim.time*.27);z+=.07*Math.sin(sim.time*.42);}
  const n=Math.round(14*(site.remaining??plan.count)/plan.count);
  for(let i=0;i<n;i++){
   const t=i*2.39996+site.start+(carried?parent.yaw:0),r=Math.sqrt((i+.3)/n)*(carried?.006:.012);
   const ex=x+r*Math.cos(t),ez=z+r*Math.sin(t),w=.0007;
   push(out,ex,y+w*Math.sin(t),ez,w*1.4*Math.cos(t),0,w*1.4*Math.sin(t),-w*Math.sin(t),0,w*Math.cos(t),.96,.73,.67,.44,.96,.1,1);
  }
 }
}
