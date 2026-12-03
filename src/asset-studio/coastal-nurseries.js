import {fundBrood} from './coastal-reproduction.js';
import {foodSupply} from './coastal-diets.js';
import {growNestling} from './shorebird-brood.js';
export {walkChick} from './shorebird-brood.js';
// Representative broods in a streamed sector. Dates are Gulf Coast seasonal
// windows, staggered by territory, not elapsed seconds or the camera position.
const broods = {
 'laughing-gull':    {type:'nest', start:120, spread:31, eggs:24, young:43, count:3, hatch:.075, grown:.30},
 'royal-tern':       {type:'nest', start:132, spread:26, eggs:30, young:31, count:1, hatch:.084, grown:.34},
 'killifish':        {type:'attached', start:89, spread:15, eggs:7, young:19, repeat:29, last:249, count:2, hatch:.0045, grown:.022},
 'baitfish':         {type:'pelagic', start:113, spread:20, eggs:1, young:17, repeat:21, last:251, count:3, hatch:.0027, grown:.019},
 'atlantic-stingray':{type:'nursery', start:200, spread:24, eggs:0, young:74, count:1, hatch:.12, grown:.22},
 'bonnethead-shark': {type:'nursery', start:225, spread:29, eggs:0, young:78, count:2, hatch:.33, grown:.49},
 'racerunner':       {type:'buried', start:126, spread:28, eggs:47, young:44, count:2, hatch:.057, grown:.112},
 'grass-shrimp':     {type:'brooding', start:99, spread:23, eggs:14, young:19, repeat:38, last:242, count:1, hatch:.006, grown:.016},
 'beach-hopper':     {type:'pouch', start:84, spread:23, eggs:13, young:22, repeat:42, last:247, count:2, hatch:.0025, grown:.010}
};
export function calendarManaged(id){return !!broods[id] || id==='sanderling'||id==='pompano';}

// Store the shell and its markings in a single pose in the nest scrape. The
// clutch can follow an edited sand bed vertically without acquiring a roll.
function nestClutch(x,z,plan,land){
 const seed=Math.sin(x*17.71+z*37.31)*43758.5453,angle=2*Math.PI*(seed-Math.floor(seed));
 const shells=[],bed=land.height(x,z);
 for(let i=0;i<plan.count;i++){
  const t=angle+i*2.39996,r=plan.count===1?0:.045;
  const ex=x+r*Math.cos(t),ez=z+r*Math.sin(t),w=.018;
  const heading=t+Math.PI+.18*Math.sin(i+angle),c=Math.cos(heading),s=Math.sin(heading);
  const ey=land.height(ex,ez)-bed+w*.71;
  shells.push([ex,ey,ez,1.4*w*c,0,1.4*w*s,-w*s,0,w*c,.96,.59,.51,.33,.96,.1,0]);
  for(let k=0;k<6;k++){
   const phi=angle+k*2.39996,q=.35+.12*(k%4);
   const u=1.4*w*q*Math.cos(phi),v=w*q*Math.sin(phi);
   shells.push([ex+u*c-v*s,ey+w*.96*Math.sqrt(1-q*q),ez+u*s+v*c,.0023,0,0,0,0,.0015,.55,.17,.11,.06,.94,.1,0]);
  }
 }
 return shells;
}

export function registerNursery(rec,a,land){
 const plan=broods[a.speciesId];
 if(!plan || (plan.type==='nest' && !a.hasNest) || (['pouch','brooding','attached','buried'].includes(plan.type) && a.sex==='M'))return;
 const sites=rec.nurseries??=[];
 if(sites.some(s=>s.parent.speciesId===a.speciesId))return;
 const seed=(Math.sin(a.phase*73.23+a.rank*19.11)*43758.5453)%1;
 const x=a.nestX??a.x,z=a.nestZ??a.z,bed=land.height(x,z),sea=land.climate?.seaLevelOffset??0;
 if(plan.type==='nest'&&bed<=sea+.10)return;
 if(['pelagic','attached','nursery','brooding'].includes(plan.type)&&bed>=sea-.02)return;
 const y=plan.type==='attached'?bed+.013:plan.type==='pelagic'?Math.min(sea-.012,Math.max(bed+.02,a.y)):bed;
 const site={parent:a,plan,x,y,z,start:plan.start+Math.floor(Math.abs(seed)*plan.spread),phase:'inactive',children:[],cycle:-1};
 if(plan.type==='nest')site.clutch=nestClutch(x,z,plan,land);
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

// First feeding depends on small prey and dissolved oxygen at the hatch site.
export function hatchSupply(eco,parent){
 const sector=parent.sectorKey;
 if(parent.speciesId!=='baitfish'||!eco?.foodAt)return foodSupply(eco,parent.guild,parent.speciesId,sector);
 const prey=Math.max(0,eco.foodAt('plankton',sector)-.02);
 const oxygen=Math.max(0,eco.foodAt('marineOxygen',sector)-.02);
 return Math.min(1,1.5*prey/(.42+prey))*Math.min(1,oxygen/.42);
}

export function syncNurseries(sim,land,makeYoung){
 const day=land.climate?.dayOfYear??155;
 let present, lost=false;
 for(const rec of sim.sectorRecords.values()){
  if(rec.broodDay===day)continue;
  rec.broodDay=day;
  for(const s of rec.nurseries||[]){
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
     else {
      a.len=s.plan.grown;
      a.width=a.len*s.parent.width/s.parent.len;
      a.height=a.len*s.parent.height/s.parent.len;
     }
     a.natalSite=null;
     a.downy=false;
     a.targetAge=undefined;
     a.growth=1;
     a.state='foraging';
     a.stateLabel='independent juvenile';
    }
    s.hatched=false;
    s.children=[];
   }
   if(phase!=='inactive'&&cycle!==s.cycle)s.remaining=fundBrood(s,sim.ecology);
   const hatching=s.phase==='eggs'&&s.cycle===cycle&&age>=0&&age<1;
   s.phase=phase;s.cycle=cycle;
   if(phase!=='young'&&phase!=='fledged')continue;
   if(!s.hatched){
    s.hatched=true;
    // Resolve survival once per clutch. Restoring food cannot re-hatch a failed brood.
    const parent=s.parent;
    const supply=hatchSupply(sim.ecology,parent);
    const survival=Math.min(1,supply/.65,(parent.energy??1)/.36);
    const survivors=Math.floor((s.remaining??s.plan.count)*survival+(parent.rank??.5)%1);
    for(let i=0;i<survivors && sim.agents.length<1800;i++){
     const a=makeYoung(s,i);
     sim.ecology?.recordBirth(a.guild,true);
     if(s.plan.type==='nest'){
      a.natalIndex=i;a.hatchProgress=hatching?-i*.13:1;
      if(hatching){const shell=s.clutch[i*7];a.x=shell[0];a.z=shell[2];}
     }
     s.children.push(a);sim.agents.push(a);
    }
   }
   for(const a of s.children){
    if(s.plan.type==='nest'){
     a.targetAge=age;
     if(a.plumageAge===undefined||a.alive===false)growNestling(a,age);
     a.downy=phase==='young';a.sizeScale=1;
     if(a.downy&&!a.carried)a.y=land.height(a.x,a.z)+a.len*.31;
     continue;
    }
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

export function drawNurseries(sim,camera,maxDist,out,push){
 for(const rec of sim.sectorRecords?.values()||[])for(const site of rec.nurseries||[]){
  const {plan,phase,parent}=site;
  if(phase==='inactive'||phase==='fledged'||plan.type==='buried'||plan.type==='nursery')continue;
  const bird=plan.type==='nest',carried=plan.type==='brooding';
  if(plan.type==='pouch')continue; // Amphipods carry eggs inside the brood pouch.
  if(!bird&&phase!=='eggs'||carried&&parent.alive===false)continue;
  let x=carried?parent.x:site.x,y=carried?parent.y-parent.height*.31:site.y,z=carried?parent.z:site.z;
  if(camera&&Math.hypot(x-camera.x,y-camera.y,z-camera.z)>Math.min(maxDist,bird?28:3))continue;
  if(bird){
   y=sim.land.height(x,z);
   const lining=parent.speciesId==='laughing-gull'?26:5;
   for(let i=0;i<lining;i++){
    const t=i*2.39996+site.start,r=.083+.028*Math.sin(i*3.7);
    const angle=t+.9+.65*Math.sin(i*19),length=.016+.011*Math.cos(i*2.2);
    const px=x+r*Math.cos(t),pz=z+r*Math.sin(t),tone=.83+.17*Math.cos(i);
    push(out,px,sim.land.height(px,pz)+.001,pz,length*Math.cos(angle),.003*Math.sin(i),length*Math.sin(angle),-.0024*Math.sin(angle),0,.0024*Math.cos(angle),.47,.32*tone,.22*tone,.12*tone,.79,.18,0);
   }
   if(phase==='eggs')for(const [ex,dy,ez,...shape] of site.clutch.slice(0,7*(site.remaining??plan.count)))push(out,ex,y+dy,ez,...shape);
   for(const chick of site.children){
    const t=chick.hatchProgress;
    if(t>=1||t===undefined)continue;
    const shell=site.clutch[chick.natalIndex*7],progress=Math.max(0,t);
    const [ex,dy,ez,ax,ay,az,sx,sy,sz]=shell;
    for(const sign of [-1,1]){
     const spread=sign*(.38+progress*.94);
     push(out,ex+spread*ax,y+dy-progress*.008,ez+spread*az,ax*.65,ay+sign*progress*.009,az*.65,
      sx,sy,sz,.91,.59,.51,.33,.96*(1-progress*progress),.10,0);
    }
   }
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
