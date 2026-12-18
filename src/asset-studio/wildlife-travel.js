import {barriers,blocked} from './wildlife-barriers.js';
import {extendedProbe,followRoute,bodyClearance,floorBelow,stableSlope} from './wildlife-routes.js';
// Offscreen movement is a census operation. Never run a path search per
// frame, consume the recruitment RNG, or use the viewing distance as time.
import {randomSequence} from './family.js';
import {aquaticSpecies} from './wildlife-metabolism.js';
import {bodyLength,groups} from './island-shore/animal-contact.js';
import {sampleReachable,limit,cell,pitch} from './wildlife-paths.js';
import {ALONG_DIR_X,ALONG_DIR_Z,INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';

const birds=new Set(['royal-tern','laughing-gull','wilsons-plover','american-oystercatcher','sanderling']);
const flies=new Set(['dragonlet','kelp-fly','sand-gnat','bees']);
const swash=new Set(['mole-crab','coquina-clam','mudbean','checker-curl','diamondback-terrapin','fiddler-crab','marsh-conehead']);
const drifting=new Set(['moon-jelly','sea-nettle','portuguese-man-o-war']);
const bottom=new Set(['southern-flounder','atlantic-stingray','blue-crab','speckled-crab','bay-scallop','milk-star','live-sea-star','live-sand-dollar']);
const pace={
 'marsh-periwinkle':.002,'coquina-clam':.007,'mole-crab':.04,'bay-scallop':.025,
 'grass-shrimp':.1,'pink-thread':.016,'petal-mite':.033,'hobbleshell':.072,
 'milk-star':.044,'diamondback-terrapin':.09,'sand-field-cricket':.06,
 'marsh-conehead':.04,
 mice:.35,spiders:.055,snakes:.22
};
const idOf=a=>a.kind??a.speciesId;
export function travelMode(a){
 const id=idOf(a);
 if(a.bedAnimal||bottom.has(id))return 'bottom';
 if(flies.has(id)||birds.has(id)&&!a.downy&&!a.natalSite&&!a.dependent||a.airborne)return 'air';
 if(swash.has(id))return 'shore';
 if(drifting.has(id))return 'drift';
 if(aquaticSpecies.has(id)||id==='brief-squid')return 'swim';
 return 'land';
}

function passage(a,mode,level){
 const height=a.kind?0:(a.height??.2*bodyLength(a))*(a.sizeScale??1);
 if(mode==='swim'||mode==='drift'){
  // A submerged ridge is passable if the body fits above it.
  const ceiling=level-Math.max(.003,height*(mode==='drift'?.22:.72));
  return (from,to)=>to<=ceiling||from>ceiling&&to<from;
 }
 const floor=mode==='shore'?-Infinity:level-Math.min(.04,.2*bodyLength(a));
 return (from,to,run)=>Math.abs(to-from)<=run*1.15+1e-6&&
  (mode==='bottom'?to<=level-height*.32||to<from:to>=floor||to>from);
}

function connected(land,x,z,toX,toZ,pass,y=Infinity,mode){
 const span=Math.hypot(toX-x,toZ-z);
 if(span>limit*cell+1e-6)return false;
 const count=Math.max(1,Math.ceil(span/pitch));
 let h=floorBelow(land,x,z,y);
 for(let j=1;j<=count;j++){
  const dx=(toX-x)/count,dz=(toZ-z)/count,u=x+dx*j,v=z+dz*j;
  const next=floorBelow(land,u,v,y);
  if(!pass(h,next,span/count))return false;
  if((mode==='land'||mode==='shore'||mode==='bottom')&&
    !stableSlope(land,u-dx,v-dz,y,u,v,h,next,span/count,mode==='bottom'?1:1.15))return false;
  h=next;
 }
 return true;
}

// An escape corridor suffices for open travel. Inland pools stay local even
// when they are wider than the search. Only a blocked animal keeps its x,z.
export function travelPocket(a,land,level){
 const mode=travelMode(a);
 if(a.sessile||a.natalSite||a.hidden>0||a.state==='consumed'||a.state==='dried')return;
 const {x,z}=a;
 if(!Number.isFinite(x+z))return;
 const water=mode==='swim'||mode==='bottom'||mode==='drift';
 const shore=water?land.shoreDistance?.(x,z):undefined;
 const start=floorBelow(land,x,z,a.y);
 const can=passage(a,mode,level);
 const enclosure=extendedProbe(a,land,mode,can);
 if(enclosure||mode==='air')return enclosure;
 // Fish already share a hydrological basin. A separate anchor is needed
 // only if a barrier cuts the individual off from that basin.
 if(a.basinX!=null&&((x===a.basinX&&z===a.basinZ)||connected(land,x,z,a.basinX,a.basinZ,can)))return;
 if(water&&start>=level)return [x,z];
 const reach=limit*cell;
 if(water&&shore>=0&&shore<225){
  // A shoreline coordinate is only a survey boundary. A shallow edge
  // contiguous with the open bay need not be treated as a closed pond.
  if(shore<225-reach)return [x,z,a.y??start];
  const u=x+reach*INLAND_DIR_X,v=z+reach*INLAND_DIR_Z;
  return land.shoreDistance(u,v)>=225&&connected(land,x,z,u,v,can)?undefined:[x,z];
 }
 // Probe unmodified rolling terrain at 30 cm. Keep the fine test for
 // possible sand edits, structures and unknown terrain providers.
 const edits=land._sandTerrainRef;
 const natural=land.faunaHeight&&(edits?edits.version===0&&!edits.shoreBed?.islands?.length:!Object.hasOwn(land,'height'));
 const count=natural?8:2*limit,step=reach/count;
 const order=water?[[-step,0],[0,-step],[step,0],[0,step]]:[[step,0],[0,step],[-step,0],[0,-step]];
 for(const [dx,dz] of order){
  let h=start;
  for(let j=1;j<=count;j++){
   const y=land.height(x+j*dx,z+j*dz);
   if(!can(h,y,step))break;
   if(j===count)return;
   h=y;
  }
 }
 return [x,z];
}

export function travelClock(sim,record){
 return Math.max(0,sim.time-record.awaySince,(sim.bioHours-(record.awayHour??record.hour))/.08);
}

function draws(sim,key,a,index){
 const name=key+'/'+idOf(a);
 let seed=sim.seed^Math.imul(index+1,0x45d9f3b)^Math.floor(Math.max(sim.time,sim.bioHours/.08)/30);
 for(let i=0;i<name.length;i++)seed=Math.imul(seed^name.charCodeAt(i),16777619);
 return randomSequence(seed);
}

function drawOpen(land,a,mode,level,speed,random){
 // The regenerated slot encodes a feeding lane, wrack strip, refuge or
 // meadow. Spread around that site, preserving the habitat and shore band.
 const bx=a.basinX??a.x,bz=a.basinZ??a.z;
 const bed=land.height(bx,bz),can=passage(a,mode,level);
 const range=Math.min(3.2,Math.max(.055,bodyLength(a)*2.4,speed*3));
 for(let n=0;n<6;n++){
  const r=range*Math.sqrt(random()),theta=random()*2*Math.PI;
  const u=r*Math.cos(theta),v=.34*r*Math.sin(theta);
  const x=bx+u*ALONG_DIR_X+v*INLAND_DIR_X,z=bz+u*ALONG_DIR_Z+v*INLAND_DIR_Z;
  const h=land.height(x,z);
  if(blocked(barriers(land),bx,a.y,bz,x,a.y+h-bed,z,bodyClearance(a)))continue;
  if(mode==='air'&&a.airborne)return [x,z];
  if(can(bed,h,r)&&Math.abs(bed-h)<.04+.24*r&&
     (a.basinX==null||connected(land,bx,bz,x,z,can)))return [x,z];
 }
 return [bx,bz];
}

function settled(a){
 return a.sessile||a.hidden>0||a.natalSite||a.dependent||a.stem||a.onPerch||a.underTimber||
  a.state==='incubating'||a.state==='burrowed'||a.state==='consumed'||a.state==='dried';
}

// Called after creating the normal body, including its nursery, school or
// burrow. A travel sample must never relocate the habitat itself.
export function placeReturn(sim,key,a,index,seconds,pocket,level,land=sim.land){
 if(!pocket&&settled(a))return;
 const mode=travelMode(a),id=idOf(a),random=draws(sim,key,a,index);
 const speed=pace[id]??Math.max(.015,Math.min(1.1,bodyLength(a)*(mode==='swim'?1.45:.9)));
 const oldBed=land.height(a.x,a.z),lift=a.y-oldBed;
 const can=passage(a,mode,level);
 const [x,z,altitude]=pocket?.length===3?followRoute(land,pocket,speed,seconds,random,mode,can,bodyClearance(a),level):
  pocket?sampleReachable(land,pocket,speed,seconds,random,can):
  drawOpen(land,a,mode,level,speed,random);
 const bed=altitude==null?land.height(x,z):floorBelow(land,x,z,altitude),depth=Math.max(0,level-bed);
 const clearance=.5*(a.height??.2*bodyLength(a))*(a.sizeScale??1);
 let y=bed+lift;
 if(mode==='swim'&&depth>0){
  const fraction=Math.max(.16,Math.min(.83,lift/Math.max(.001,level-oldBed)));
  y=bed+Math.min(depth,Math.max(clearance,Math.min(depth-clearance,depth*fraction)));
 }else if(mode==='bottom')y=bed+Math.max(0,Math.min(depth,lift));
 else if(mode==='drift')y=bed+(depth<=a.size*.19?.079*a.size:id==='portuguese-man-o-war'?depth+.045*a.size:.62*depth);
 else if(!a.airborne&&a.len!=null)y=bed+Math.max(0,lift);
 if(altitude!=null)y=altitude;
 Object.assign(a,{x,y,z,yaw:random()*Math.PI*2});
 if(a.len!=null)a.bedY=bed;
 else a.bed=bed;
 if(a.swimFromX!=null)Object.assign(a,{swimFromX:x,swimFromY:y,swimFromZ:z});
 if(a.handMemory?.until<=sim.time)delete a.handMemory;
 if(pocket){
  // Prevent a school or scripted patrol from pulling a confined animal
  // straight through the barrier on its first active decision.
  a.confined=true;
 }
}

export function checkpointPose(a){
 const {x,y,z,bedY,yaw,airborne,vx,vy,vz,confined}=a;
 const pose={x,y,z,bedY,yaw,airborne,vx,vy,vz,confined};
 if(a.refuge?.gap!=null||a.coverGoal||a.coverRun){
  const {refuge,coverGoal,coverRun,seekingAfter,homeX,homeZ,state,stateLabel}=a;
  Object.assign(pose,{refuge,coverGoal,coverRun,seekingAfter,homeX,homeZ,state,stateLabel,onPerch:false,underTimber:false});
 }
 return pose;
}

function compactSite(a,land,level){
 // Retain the habitat origin and encounter history, including spent visits,
 // vacancies, handling and food. Discard the moving body and its path.
 const {x,y,z,bed,surface,datum,vx,vy,vz,yaw,stepX,stepY,stepZ,offsetX,offsetZ,
  seekX,seekZ,releaseAlarm,confined,refuge,coverGoal,coverRun,seekingAfter,...site}=a;
 const pocket=travelPocket(a,land,level);
 if(pocket)site.pocket=pocket;
 return site;
}

export function archiveSites(saved,land,level,time){
 if(saved.awaySince!=null)return;
 saved.awaySince=time;
 for(const group of groups)if(saved[group]){
  saved[group]=saved[group].map(a=>compactSite(a,land,level));
  if(saved[group].some(a=>a.pocket))saved.confined=true;
 }
}

export function returnSites(sim,land,key,saved,group,level,seed){
 const sites=saved?.[group];
 if(!sites)return seed?.();
 // A fresh daily survey replaces expired encounters. Keep a confined
 // resident in its own slot, and never refresh an ongoing squid visit.
 const expired=seed&&sim.bioHours-saved.hour>=24;
 if(saved.awaySince==null)return expired?seed():sites;
 const fresh=expired?seed():null;
 const seconds=travelClock(sim,saved);
 return (fresh??sites).map((slot,i)=>{
  const old=sites[i];
  const stay=old?.pocket&&idOf(old)===idOf(slot);
  const {pocket,...a}=stay?old:slot;
  const id=idOf(a),rate=id==='cownose-ray'?.047:id==='spanish-mackerel'?.085:id==='brief-squid'?.041:0;
  let x=a.homeX,z=a.homeZ;
  if(rate){
   if(id==='cownose-ray')a.rank??=a.route/(2*Math.PI);
   a.route=(a.route+seconds*rate)%(2*Math.PI);
   const u=(id==='brief-squid'?4.6:16)*Math.sin(a.route);
   const v=(id==='brief-squid'?1.2:id==='cownose-ray'?7:3)*Math.cos(a.route);
   x+=u*ALONG_DIR_X+v*INLAND_DIR_X;z+=u*ALONG_DIR_Z+v*INLAND_DIR_Z;
  }
  const bed=land.height(x,z);
  const lift=a.kind?(a.kind==='bees'?a.height??.14:a.perch||(a.kind==='sand-field-cricket'?.007:0)):
   .53*Math.max(0,level-bed);
  Object.assign(a,{x,z,bed,y:bed+lift,yaw:0,vx:0,vz:0,surface:level,datum:level});
  placeReturn(sim,key,a,i,seconds,pocket,level,land);
  if(id==='cownose-ray'){
   a.offsetX=a.x-x;a.offsetZ=a.z-z;
  }
  return a;
 });
}

// Scripted migration, retreat and schooling can propose a location on the
// opposite side of a wall. Sweep active steps too, including vertical takeoff through a roof.
export function checkReturnStep(a,x,y,z,land,level,time){
 if(a.carried||a.alive===false)return;
 const field=barriers(land);
 const alarm=a.releaseAlarm;
 const hit=field&&blocked(field,x,y,z,a.x,a.y,a.z,bodyClearance(a),!!alarm);
 if(!hit&&!a.confined)return;
 const mode=travelMode(a);
 if(hit||mode!=='air'&&(x!==a.x||z!==a.z)&&!connected(land,x,z,a.x,a.z,passage(a,mode,level),y,mode)){
  if(idOf(a)==='cownose-ray'){
   a.offsetX=(a.offsetX??0)+x-a.x;a.offsetZ=(a.offsetZ??0)+z-a.z;
  }
  const bed=floorBelow(land,x,z,y);
  Object.assign(a,{x,y:Math.max(y,bed),z,vx:0,vy:0,vz:0,yaw:a.yaw+Math.PI});
  if(alarm){
   // Escape steering uses its own bearing. Changing only yaw left
   // animals running into the same wall until the alarm timed out.
   const angle=Math.atan2(alarm.z,alarm.x)+2.4;
   a.escapeX=alarm.x=Math.cos(angle);
   a.escapeZ=alarm.z=Math.sin(angle);
  }
  if(a.len!=null)a.bedY=bed;
  else a.bed=bed;
 }
 if(a.confined&&time>=(a.nextExitCheck??0)){
  a.nextExitCheck=time+2+(a.rank??.25);
  if(!travelPocket(a,land,level))delete a.confined;
 }
}

export function rememberConfined(sector,field,held=[]){
 for(const group of groups)for(const a of sector[group]??[]){
  if(a.carried||!a.confined&&!field)continue;
  held.push(a,a.x,a.y,a.z);
 }
 return held;
}
