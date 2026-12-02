// Representative broods in a streamed sector. Dates are Gulf Coast seasonal
// windows, staggered by territory, not elapsed seconds or the camera position.
const broods = {
 'laughing-gull':    {type:'nest', start:120, spread:31, eggs:24, young:36, count:3, hatch:.075, grown:.30},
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
 const p=site.plan,elapsed=Math.floor(day)-site.start;
 if(elapsed<0)return {phase:'inactive',cycle:-1,age:0};
 const cycle=p.repeat?Math.floor(elapsed/p.repeat):0;
 const age=elapsed-cycle*(p.repeat||0);
 if((p.repeat && site.start+cycle*p.repeat>p.last)||age>=p.eggs+p.young+(p.type==='nest'?20:0))return {phase:'inactive',cycle:-1,age:0};
 return {phase:age<p.eggs?'eggs':age<p.eggs+p.young?'young':'fledged',cycle,age:age-p.eggs};
}

export function syncNurseries(sim,land,makeYoung){
 const day=Math.floor(land.climate?.dayOfYear??155);
 let expired, present;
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
    for(const a of s.children)(expired??=new Set()).add(a);
    s.children=[];
   }
   s.phase=phase;s.cycle=cycle;
   if(phase!=='young'&&phase!=='fledged')continue;
   if(!s.children.length){
    for(let i=0;i<s.plan.count && sim.agents.length<1800;i++){
     const a=makeYoung(s,i);s.children.push(a);sim.agents.push(a);
    }
   }
   for(const a of s.children){
    a.growth=Math.min(1,age/s.plan.young);
    const length=s.plan.hatch+(s.plan.grown-s.plan.hatch)*a.growth;
    a.len=length;a.width=length*s.parent.width/s.parent.len;a.height=length*s.parent.height/s.parent.len;
    a.wingSpan=s.parent.wingSpan?length*s.parent.wingSpan/s.parent.len:0;
    a.downy=s.plan.type==='nest'&&phase==='young';
    a.lifeStage='juvenile';a.sizeScale=1;
    if(a.downy&&!a.carried)a.y=land.height(a.x,a.z)+length*.34;
   }
  }
 }
 if(expired)sim.agents=sim.agents.filter(a=>!expired.has(a));
}

export function walkChick(a,dt,land,time,sea){
 const nest=a.natalSite, adult=nest.parent;
 const water=sea?.height?.(a.x,a.z)??-Infinity;
 const bed=land.height(a.x,a.z);
 if(water-bed>a.len*.36){
  const slopeX=land.height(a.x+.25,a.z)-land.height(a.x-.25,a.z);
  const slopeZ=land.height(a.x,a.z+.25)-land.height(a.x,a.z-.25);
  const dx=slopeX+.012*(nest.x-a.x),dz=slopeZ+.012*(nest.z-a.z),d=Math.max(.001,Math.hypot(dx,dz));
  a.vx=.31*dx/d;a.vz=.31*dz/d;a.speed=Math.hypot(a.vx,a.vz);a.yaw=Math.atan2(a.vz,a.vx);
  a.x+=dt*a.vx;a.z+=dt*a.vz;a.bedY=land.height(a.x,a.z);
  a.y=Math.max(a.bedY+a.len*.30,sea.height(a.x,a.z)+a.len*.12);
  a.airborne=false;a.state='seeking-dry-ground';a.stateLabel='scrambling toward higher sand';return;
 }
 const near=adult.alive!==false&&!adult.airborne&&Math.hypot(adult.x-nest.x,adult.z-nest.z)<2;
 const hiding=adult.fear>.32&&Math.hypot(adult.x-a.x,adult.z-a.z)<8;
 const span=.10+.70*a.growth,angle=a.id*2.4+.47*Math.sin(time*.36+a.id);
 const x=(near?adult.x:nest.x)+span*Math.cos(angle),z=(near?adult.z:nest.z)+span*Math.sin(angle);
 const dx=x-a.x,dz=z-a.z,dist=Math.hypot(dx,dz),speed=hiding?0:Math.min(.18,dist*2);
 a.vx=dx/Math.max(.001,dist)*speed;a.vz=dz/Math.max(.001,dist)*speed;
 a.x+=dt*a.vx;a.z+=dt*a.vz;a.speed=speed;
 if(speed>.01)a.yaw=Math.atan2(dz,dx);
 a.bedY=land.height(a.x,a.z);a.y=a.bedY+a.len*(hiding?.18:.34);
 a.airborne=false;a.state=hiding?'crouching':near?'begging':'brood-rest';
 a.stateLabel=hiding?'crouching at parent alarm':near?'soliciting food beside parent':'sheltering near the nest scrape';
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
   if(phase==='eggs')for(const [ex,dy,ez,...shape] of site.clutch)push(out,ex,y+dy,ez,...shape);
   continue;
  }
  if(phase!=='eggs')continue;
  if(plan.type==='pelagic'){x+=.09*Math.sin(sim.time*.27);z+=.07*Math.sin(sim.time*.42);}
  const n=14;
  for(let i=0;i<n;i++){
   const t=i*2.39996+site.start+(carried?parent.yaw:0),r=Math.sqrt((i+.3)/n)*(carried?.006:.012);
   const ex=x+r*Math.cos(t),ez=z+r*Math.sin(t),w=.0007;
   push(out,ex,y+w*Math.sin(t),ez,w*1.4*Math.cos(t),0,w*1.4*Math.sin(t),-w*Math.sin(t),0,w*Math.cos(t),.96,.73,.67,.44,.96,.1,1);
  }
 }
}

export function drawChick(a,out,push,den){
 const l=a.len,fx=Math.cos(a.yaw),fz=Math.sin(a.yaw);
 const lobe=(forward,up,side,long,wide,high,col)=>{
  push(out,a.x+l*(forward*fx-side*fz),a.y+l*up,a.z+l*(forward*fz+side*fx),l*long*fx,0,l*long*fz,-l*wide*fz,0,l*wide*fx,high/wide,...col,den,.18,0);
 };
 const down=[.39,.31,.20],light=[.63,.55,.39],dark=[.068,.045,.029];
 lobe(0,0,0,.30,.20,.20,down);lobe(.25,.21,0,.19,.16,.17,light);
 lobe(.50,.20,0,.125,.048,.041,dark);lobe(.58,.185,0,.07,.028,.024,dark);
 for(const side of [-1,1]){
  lobe(.35,.26,side*.202,.029,.022,.029,dark);lobe(-.04,.05,side*.20,.16,.062,.093,light);
  lobe(.025,-.22,side*.11,.022,.020,.11,dark);lobe(.075,-.31,side*.11,.061,.023,.018,dark);
  for(let k=0;k<5;k++)lobe(-.22+.065*k,.15+.032*Math.sin(k*1.2),side*(.11+.025*Math.sin(k)),.035,.03,.027,dark);
 }
 for(let k=0;k<4;k++)lobe(.15+.065*k,.40-.020*Math.abs(k-2),Math.sin(k*2.4)*.07,.034,.025,.018,down);
}
