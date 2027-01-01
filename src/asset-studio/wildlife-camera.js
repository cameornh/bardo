import {sandFilters} from './burrowing-valves.js';
import {doubleCrab,marshMudCrab} from './reef-traits.js';
import {dorsalRig} from './lined-seahorse.js';
import {bedById} from './coastal-bed-stocks.js';
import {faunaContact} from './island-shore/support.js';
import {nightCommunity} from './night-life/residents.js';
import {shoreSketchById} from './sketch-fauna/residents.js';
import {beadHermit} from './coastal-hermits.js';
import {barrierTraits} from './barrier-residents.js';
import {isSeabird} from './coastal-seabirds.js';
import {visitorPresent} from './wildlife-presence.js';
import {segmentPoint} from './meadow-frame.js';
import {subjectHeight} from './wildlife-follow.js';
import {visitTubeWorms} from './coastal-bed-life.js';
import {CoastalGroundContact} from './coastal-ground-contact.js';
import {giantClam} from './giant-clam.js';
import {vaultKinds} from './lantern-hermit.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';

export function tubeWormView(land,eco,[x,,z],wind,sand){
 let subject,score=-Infinity;
 for(const step of [0,1,-1,2,-2,3,-3]){
  const eye={x:x+step*4*ALONG_DIR_X,z:z+step*4*ALONG_DIR_Z};
  eye.y=land.height(eye.x,eye.z);
  visitTubeWorms(land,eco,eye,w=>{
   const rank=w.size*w.feeding-.025*Math.abs(step);
   if(w.feeding>.02&&rank>score&&w.y<(land.climate.seaLevelOffset??0)-.32){
    score=rank;subject=w;
   }
  });
 }
 if(!subject)return null;
 const {yaw,size}=subject,c=Math.cos(yaw),s=Math.sin(yaw);
 const tx=subject.x+.013*size*c,tz=subject.z+.013*size*s;
 const pos={x:tx+.053*s,z:tz-.053*c};
 const bed=new CoastalGroundContact();
 bed.update(land,pos,wind,sand);
 const y=bed.height(subject.x,subject.z)+.004;
 return {target:[tx,y,tz],position:[pos.x,Math.max(y+.071,bed.height(pos.x,pos.z)+.04),pos.z]};
}
// Frame an existing resident at its real scale. The camera never moves an animal,
// changes its visibility, or follows it once the observer has taken control.
export function wildlifeView(agents, land, fallback, underwater = false, school = false, liveDatum) {
 let subject, best = Infinity;
 const [tx, , tz] = fallback.target;
 const seaLevel = land.climate?.seaLevelOffset ?? 0;
 // Score the local cluster only when a viewpoint is requested.
 const subjects = school ? agents.filter(a=>a.speciesId==='baitfish' && a.alive!==false &&
  a.emerged!==false && (a.visibility??1)>=.55 && a.y<seaLevel-.05 && a.y>land.height(a.x,a.z)+.035) : agents;
 for (const a of subjects) {
  if (a.alive === false || a.emerged === false || (a.visibility ?? 1) < .55 || !a.len) continue;

  if (underwater ? a.y >= seaLevel : a.y < seaLevel) continue;
  if (!underwater && a.guild !== 'shorebirds' && !isSeabird(a.guild) && a.guild !== 'seabirds' && a.guild !== 'ghostCrabs') continue;
  if (underwater && !a.fishSpine && !a.rayRig) continue;
  let nearby=0;
  if(school) for(const b of subjects){
   if(a.podObj!==b.podObj)continue;
   nearby+=Math.max(0,1-((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2)/.49);
  }
  const distance = Math.hypot(a.x - tx, a.z - tz);
  const score = school ? distance*.05-nearby : distance + 4 / Math.max(.03, a.len * (a.sizeScale ?? 1)) + (a.airborne ? 7 : 0);
  if (score < best) { best = score; subject = a; }
 }
 if (!subject) return fallback;
 const {x, y, z, yaw, len} = subject;
 const scale = len * (subject.sizeScale ?? 1);
 const reach = Math.max(school ? .86 : .55, scale * (subject.airborne ? 3.8 : 2.9));
 const angle = yaw + 1.15;
 const ex = x + reach * Math.cos(angle), ez = z + reach * Math.sin(angle);
 // Clear the actual relief on the sight line, including little ridges very near the animal.
 let eyeY = y + reach * (school ? .028 : underwater ? .12 : .29);
 for (let i = 1; i <= 6; i++) {
  const t = i / 6;
  const floor = land.height(x+(ex-x)*t, z+(ez-z)*t);
  eyeY = Math.max(eyeY, y + (floor + Math.min(.10, t*.12) - y)/t);
 }
 // The authored offset excludes the astronomical tide and wind setup.
 // Only raise the initial wildlife seat. Free movement can still cross the surface.
 if (!underwater && Number.isFinite(liveDatum)) eyeY=Math.max(eyeY,liveDatum+.58);
 return {...fallback, subject, target:[x,underwater?y:Math.max(y,liveDatum==null?y:liveDatum+.23),z], position:[ex,eyeY,ez]};
}

// The survey spans both bespoke forms and imagined species sharing the
// locomotion and demography of a native guild.
export const imaginedById=new Map([[giantClam.id,giantClam],[doubleCrab.id,doubleCrab],...vaultKinds.map(s=>[s.id,s]),...shoreSketchById,[beadHermit.id,beadHermit],...nightCommunity]);

// Only frame residents that are currently out. Selecting a view never spawns wildlife.
export function smallWildlifeView(sim,land,key,origin,displayBed,preferredForm){
 if(key===giantClam.id){
  let subject,best=Infinity;
  for(const rec of sim.sectorRecords.values())for(const a of rec.shellBed??[]){
   if(!a.hinge||a.carried||!a.alive)continue;
   const d=Math.hypot(a.x-origin.x,a.z-origin.z);
   if(d<best){subject=a;best=d;}
  }
  if(!subject)return null;
  const {x,y,z,yaw,len}=subject,u=len*Math.cos(yaw),v=len*Math.sin(yaw);
  if(subject.valves){
   const top=(sim.swaleLevel??land.climate.seaLevelOffset??0)-.95;
   return {sample:true,subject,target:[x,y+.03*len,z],position:[x+.54*u-.89*v,Math.min(top,y+.65*len),z+.54*v+.89*u]};
  }
  return {sample:true,subject,target:[x,y+.02*len,z],position:[x+.47*u-1.12*v,y+1.18*len,z+.47*v+1.12*u]};
 }
 if(key==='bluefish'||key==='spot'||key==='gulf-menhaden'||key==='gulf-flounder'){
  let subject,distance=Infinity;
  for(const rec of sim.sectorRecords.values())for(const a of (key==='bluefish'?rec.bluefish:key==='spot'?rec.spots:key==='gulf-flounder'?rec.gulfFlounders:rec.menhaden)??[]){
   if(a.carried||!visitorPresent(a,sim.ecology))continue;
   const d=Math.hypot(a.x-origin.x,a.z-origin.z);
   if(d<distance){subject=a;distance=d;}
  }
  if(!subject)return null;
  const {x,y,z,yaw,size}=subject,u=size*Math.cos(yaw),v=size*Math.sin(yaw);
  if(key==='gulf-flounder')return {subject,target:[x,y,z],position:[x+.83*u-1.19*v,y+3.14*size,z+.83*v+1.19*u]};
  return {subject,target:[x,y,z],position:[x+2*u-5*v,y+.6*size,z+2*v+5*u]};
 }
 if(key==='marsh-tree-crab'||key==='purple-marsh-crab'||key==='gulf-marsh-fiddler'){
  let subject,best=Infinity;
  for(const a of sim.agents){
   if(a.speciesId!==key||a.alive===false||a.carried||!a.emerged||a.alertStage===3||a.burrowDepth>0)continue;
   const d=Math.hypot(a.x-origin.x,a.z-origin.z);
   if(d<best){best=d;subject=a;}
  }
  if(!subject)return null;
  const {x,y,z,yaw,width}=subject,d=Math.max(.066,3.3*width*(subject.sizeScale??1));
  const side=subject.climbAngle>1?-1:1;
  return {sample:true,subject,target:[x,y,z],position:[x+side*d*Math.cos(yaw),y+.74*d,z+side*d*Math.sin(yaw)]};
 }
 const duneWing=key==='gulf-fritillary'||key==='saltmarsh-moth';
 if(duneWing||key==='coffee-bean-snail'||key==='saltmarsh-isopod'||key==='redhead'||key==='scaled-sardine'||key==='pink-shrimp'||key==='lesser-scaup'||key==='blue-winged-teal'||key==='yellow-rumped-warbler'||key==='northern-mockingbird'||key==='green-anole'||key==='green-treefrog'||key==='backswimmer'||key==='diving-beetle'||key==='giant-water-bug'||key==='water-strider'||key==='eastern-pondhawk'||key==='mining-bee'||key==='southeastern-blueberry-bee'||key==='american-sand-wasp'||key==='american-bird-grasshopper'||key==='beach-darkling-beetle'||key==='beach-earwig'||key==='carrion-beetle'||key==='wrack-springtail'||key==='rove-beetle'||key==='wrack-isopod'||key==='sweat-bee'||key==='common-buckeye'){
  let subject,distance=Infinity;
  for(const rec of sim.sectorRecords.values())for(const a of (key==='coffee-bean-snail'?rec.coffeeSnails:key==='saltmarsh-isopod'?rec.marshIsopods:key==='redhead'?rec.redheads:key==='scaled-sardine'?rec.sardines:key==='pink-shrimp'?rec.pinks:key==='lesser-scaup'?rec.scaup:key==='blue-winged-teal'?rec.teal:key==='yellow-rumped-warbler'?rec.warblers:key==='northern-mockingbird'?rec.mockingbirds:key==='green-anole'?rec.anoles:key==='green-treefrog'?rec.treefrogs:key==='backswimmer'?rec.backswimmers:key==='diving-beetle'||key==='giant-water-bug'?rec.pondHunters:key==='water-strider'?rec.striders:key==='eastern-pondhawk'?rec.pondhawks:key==='mining-bee'?rec.miningBees:key==='southeastern-blueberry-bee'?rec.blueberryBees:key==='american-sand-wasp'?rec.sandWasps:key==='sweat-bee'?rec.sweatBees:duneWing?rec.duneWings:key==='common-buckeye'?rec.buckeyes:key==='carrion-beetle'?rec.carrionBeetles:key==='wrack-springtail'?rec.springtails:key==='rove-beetle'?rec.roveBeetles:key==='beach-earwig'?rec.earwigs:key==='wrack-isopod'?rec.isopods:key==='american-bird-grasshopper'?rec.grasshoppers:rec.darklings)??[]){
   if((duneWing||key==='american-bird-grasshopper'||key==='diving-beetle'||key==='giant-water-bug')&&a.kind!==key)continue;
   if(!a.present||a.alive===false||a.carried)continue;
   const d=Math.hypot(a.x-origin.x,a.z-origin.z);
   if(d<distance){subject=a;distance=d;}
  }
  if(!subject)return null;
  const {x,y,z,yaw,size}=subject,u=size*Math.cos(yaw),v=size*Math.sin(yaw);
  if(duneWing)return {sample:true,subject,target:[x,y,z],position:[x+1.2*u+2.4*v,y+2.98*size,z+1.2*v-2.4*u]};
  if(key==='pink-shrimp')return {sample:true,subject,target:[x,y,z],position:[x+u+2.6*v,y+.73*size,z+v-2.6*u]};
  if(key==='scaled-sardine')return {sample:true,subject,target:[x,y,z],position:[x+.87*u+3.46*v,y+.71*size,z+.87*v-3.46*u]};
  if(key==='redhead'||key==='lesser-scaup'||key==='blue-winged-teal')return {sample:true,subject,target:[x,y+.052*size,z],position:[x+.65*u+1.72*v,y+.51*size,z+.65*v-1.72*u]};
  if(key==='northern-mockingbird'||key==='yellow-rumped-warbler')return {sample:true,subject,target:[x-.14*u,y+.04*size,z-.14*v],position:[x+.5*u+1.7*v,y+.48*size,z+.5*v-1.7*u]};
  // Leave the nearest wing and antennae beyond the 30 mm near plane.
  if(key==='diving-beetle'||key==='giant-water-bug')return {sample:true,subject,target:[x,y,z],position:[x+1.6*u+2.46*v,Math.max(subject.bed+.008,y+(subject.surface-y>3.4*size?2.48:-1.94)*size),z+1.6*v-2.46*u]};
  if(key==='backswimmer')return {sample:true,subject,target:[x,y,z],position:[x+2.5*u+3.15*v,Math.max(subject.bed+.008,y-2*size),z+2.5*v-3.15*u]};
  if(key==='mining-bee')return {sample:true,subject,target:[x-.11*u,y,z-.11*v],position:[x+1.81*u+3.22*v,y+2.53*size,z+1.81*v-3.22*u]};
  if(key==='southeastern-blueberry-bee')return {sample:true,subject,target:[x-.11*u,y,z-.11*v],position:[x+1.24*u+2.32*v,y+1.64*size,z+1.24*v-2.32*u]};
  if(key==='american-sand-wasp')return {sample:true,subject,target:[x-.11*u,y,z-.11*v],position:[x+1.1*u+1.6*v,y+1.4*size,z+1.1*v-1.6*u]};
  if(key==='eastern-pondhawk')return {sample:true,subject,target:[x-.17*u,y,z-.17*v],position:[x+u+1.1*v,y+2.1*size,z+v-1.1*u]};
  if(key==='green-treefrog'){
   const k=subject.frog.perched?-1.85:1.45;
   return {sample:true,subject,target:[x,y,z],position:[x+k*u+1.65*v,y+.8*size,z+k*v-1.65*u]};
  }
  if(key==='american-bird-grasshopper')return {sample:true,subject,target:[x,y,z],position:[x+.72*u+1.55*v,y+.68*size,z+.72*v-1.55*u]};
  if(key==='coffee-bean-snail'||key==='saltmarsh-isopod'||key==='carrion-beetle'||key==='wrack-springtail'||key==='rove-beetle'||key==='beach-earwig'){
   const dx=1.04*u+1.8*v,dy=1.95*size,dz=1.04*v-1.8*u;
   const k=Math.max(1,.045/Math.hypot(dx,dy,dz));
   return {sample:true,subject,target:[x,y,z],position:[x+k*dx,y+k*dy,z+k*dz]};
  }
  if(key==='wrack-isopod')return {sample:true,subject,target:[x,y,z],position:[x+2*u+2.8*v,y+2.9*size,z+2*v-2.8*u]};
  if(key==='green-anole')return {sample:true,subject,target:[x-.11*u,y,z-.11*v],position:[x+.46*u+1.35*v,y+.46*size,z+.46*v-1.35*u]};
  return {sample:true,subject,target:[x,y,z],position:[x+3*u+5*v,y+5*size,z+3*v-5*u]};
 }
 const mussel=key==='ribbed-mussel'||key==='hooked-mussel';
 const sand=sandFilters.has(key)||key==='southern-quahog'||key==='lightning-whelk';
 const mobile=sand||key==='dwarf-sea-hare'||key==='flatback-mud-crab'||key===marshMudCrab.id||key===doubleCrab.id||key==='naked-goby'||key==='atlantic-oyster-drill'||key==='green-porcelain-crab';
 if(mobile||key==='ivory-barnacle'||key==='eastern-oyster'||key==='crested-oyster'||mussel||key==='snakes'||key==='raccoon'){
  const fixed=key!=='snakes'&&key!=='raccoon';
  let subject,score=Infinity;
  for(const rec of sim.sectorRecords.values())for(const a of (fixed?rec.encrusters:key==='raccoon'?rec.raccoons:rec.duneSites)??[]){
   if(fixed?(a.speciesId!==key||!a.alive||a.carried||(!mobile&&!a.cement)||a.y+(a.infauna?.5*a.height:sand?.45*a.height:0)<land.height(a.x,a.z)):(a.kind!==key||!a.present))continue;
   const cost=Math.hypot(a.x-origin.x,a.z-origin.z)+(sand?32*a.burial/a.height:0)+(mobile&&a.refuge?.gap!=null?12:0)+(fixed?40*(1-a.ny)+12*(1-a.len/(key==='eastern-oyster'||key==='crested-oyster'||mussel?.096:.024)):0);
   if(cost<score){subject=a;score=cost;}
  }
  if(!subject)return null;
  const {x,y,z,yaw,size,len}=subject;
  if(sand){
   const span=subject.infauna?Math.max(subject.infauna.span,len-.89*subject.burial):len;
   const u=Math.cos(yaw)*span,v=Math.sin(yaw)*span;
   const ex=x+.78*u-1.37*v,ez=z+.78*v+1.37*u;
   const bed=cameraBed(land,displayBed,ex,ez);
   const cy=subjectHeight(subject,subject,land,bed);
   const eye=Math.max(cy+1.44*span,bed.height(ex,ez)+.034);
   return {sample:true,subject,grounded:true,target:[x,cy,z],position:[ex,eye,ez]};
  }
  if(key==='naked-goby'||key==='dwarf-sea-hare'){
   const u=Math.cos(yaw)*len,v=Math.sin(yaw)*len;
   return {sample:true,subject,target:[x,y,z],position:[x+.64*u-1.78*v,y+.97*len,z+.64*v+1.78*u]};
  }
  if(key==='green-porcelain-crab'||key==='flatback-mud-crab'||key===marshMudCrab.id||key===doubleCrab.id){
   const u=Math.cos(yaw)*len,v=Math.sin(yaw)*len;
   const ex=x+3*u+1.3*v,ez=z+3*v-1.3*u;
   const bed=cameraBed(land,displayBed,ex,ez);
   const cy=subjectHeight(subject,subject,land,bed);
   return {sample:true,subject,grounded:true,target:[x,cy,z],
    position:[ex,Math.max(cy+4*len,bed.height(ex,ez)+.034),ez]};
  }
  if(mussel){
   const u=Math.cos(yaw)*len,v=Math.sin(yaw)*len;
   return {sample:true,subject,target:[x,y,z],position:[x+1.3*u-1.6*v,y+2.45*len,z+1.3*v+1.6*u]};
  }
  if(fixed){
   const d=Math.max(.077,len*5.4);
   return {sample:true,subject,target:[x,y+.12*len,z],
    position:[x+d*(subject.nx+.37),y+d*.96,z+d*(subject.nz+.53)]};
  }
  const u=Math.cos(yaw)*size,v=Math.sin(yaw)*size;
  if(key==='raccoon')return {subject,target:[x-.1*u,y,z-.1*v],position:[x+1.35*u-1.62*v,y+.66*size,z+1.35*v+1.62*u]};
  return {subject,target:[x-.27*u,y,z-.27*v],position:[x-.27*u-.8*v,y+1.12*size,z-.27*v+.8*u]};
 }
 const drifter=key==='drifters', gnat=key==='gnats';
 const squid=key==='squid',beetle=key==='beetle';
 const cohort=squid?sim.ecology?.migration?.['brief-squid']:null;
 if(cohort && !cohort.mass)return null;
 const candidates=squid?[...sim.sectorRecords.values()].flatMap(r=>r.squid??[]):drifter?[...sim.sectorRecords.values()].flatMap(r=>r.visitors??[]):sim.agents;
 const barrier=barrierTraits[key]||key==='racerunner',sketch=imaginedById.get(key);
 if(key==='wilsons-plover' && !sim.ecology?.seabirdBudgets?.wilsonsPlovers && (land.climate.dayOfYear<65 || land.climate.dayOfYear>285))return null;
 let subject,best=Infinity,formRank=Infinity;
 for(const a of candidates){
  if(drifter?!['moon-jelly','sea-nettle','portuguese-man-o-war'].includes(a.speciesId):
   a.speciesId!==(barrier||sketch||key==='shore-fly'||key==='arrow-shrimp'||key==='bay-hermit-crab'||bedById.has(key)||key==='coquina-clam'?key:gnat?'sand-gnat':beetle?'tiger-beetle':squid?'brief-squid':'killifish'))continue;
  if(a.alive===false||a.emerged===false||(a.visibility??1)*(a.presence??1)<.15)continue;
  if(squid && (!(a.presence>0) || cohort && a.visit!==cohort.visits || a.consumedVisit && a.consumedVisit===a.visit))continue;
  if(key==='coquina-clam'&&(a.carried||a.burrowDepth>.0065))continue;
  if(beetle && (a.lifeStage==='juvenile'||a.state==='burrowed'||land.height(a.x,a.z)<(sim.swaleLevel??0)+.025))continue;
  // A centimetre-scale silhouette disappears through a reflective wash.
  // Prefer exposed feet and ground above the swash, when available.
  const margin=a.hermit?a.bedY-(sim.swaleLevel??land.climate.seaLevelOffset):0;
  const obscured=a.hermit?(a.retracted?24:0)+Math.max(0,Math.min(1,(.09-margin)/.06))*35:0;
  const score=Math.hypot(a.x-origin.x,a.z-origin.z)+obscured+(a.refuge?1000:0)+(beetle&&a.airborne?45:0)+(barrier&&a.natalSite?1e4:0)+((key==='violet-lookout'||key==='petal-mite'||key==='pink-thread')&&!a.onPerch&&!a.underTimber?250:0);
  const rank=key==='hobbleshell'&&preferredForm!=null?(a.shellForm-preferredForm+4)%4:0;
  if(rank<formRank||(rank===formRank&&score<best)){formRank=rank;best=score;subject=a;}
 }
 return subject?smallWildlifeSeat(sim,land,key,subject,displayBed):null;
}

// A survey can jump far beyond the active mesh. Rebuild its local samples
// at the proposed eye without moving the shared grid or its read-only fauna
// view. A height provider independent of the camera can be queried directly.
function cameraBed(land,surface,x,z){
 if(!surface?.land)return land;
 if(surface.height&&!(surface instanceof CoastalGroundContact))return surface;
 const grid=new CoastalGroundContact();
 grid.update(surface.land,{x,z},surface.wind,surface.edits);
 return faunaContact(grid);
}

export function smallWildlifeSeat(sim,land,key,subject,displayBed){
 const shot=seat(sim,land,key,subject,displayBed);
 shot.subject=subject;
 shot.grounded=!!(subject.bedAnimal&&!dorsalRig(subject)||key==='coquina-clam'||key==='bay-hermit-crab'||imaginedById.has(key)||barrierTraits[key]||key==='beetle'||key==='shore-fly'||key==='racerunner');
 return shot;
}

function seat(sim,land,key,subject,displayBed){
 const beetle=key==='beetle',squid=key==='squid',drifter=key==='drifters',gnat=key==='gnats';
 const {x,y,z,yaw,size}=subject;
 const sketch=imaginedById.get(key);
 if(key==='shore-fly'){
  const d=Math.max(.012,size*3.4),az=yaw-1.09;
  const ex=x+d*Math.cos(az),ez=z+d*Math.sin(az);
  const bed=cameraBed(land,displayBed,ex,ez);
  const cy=subjectHeight(subject,subject,sim.land??land,bed);
  return {sample:true,target:[x,cy,z],position:[ex,Math.max(cy+.84*d,bed.height(ex,ez)+.006),ez]};
 }
 if(subject.vault){
  const angle=yaw+.49,d=subject.len*2.1;
  return {target:[x,y,z],position:[x+d*Math.cos(angle),y+.22*d,z+d*Math.sin(angle)]};
 }
 if(subject.arrow||dorsalRig(subject)){
  const d=subject.len*subject.sizeScale*(subject.seahorse?1.55:1.28);
  return {sample:true,target:[x,y,z],position:[x-d*Math.sin(yaw),y+.22*d,z+d*Math.cos(yaw)]};
 }
 if(subject.urchin){
  const L=subject.len*subject.sizeScale,t=bedById.get(key).urchin;
  const d=L*(1+2*t.spine),angle=yaw+.9;
  const ex=x+d*Math.cos(angle),ez=z+d*Math.sin(angle);
  const bed=cameraBed(land,displayBed,ex,ez);
  const cy=subjectHeight(subject,subject,land,bed);
  return {sample:true,target:[x,cy,z],position:[ex,Math.max(cy+d*(t.dig?1.58:1.06),bed.height(ex,ez)+.012),ez]};
 }
 if(subject.browse){
  const L=subject.len*subject.sizeScale,hook=subject.browse.clasp;
  const angle=yaw+(hook?1.69:1.07),d=(hook?1.57:2.14)*L;
  const p=hook?segmentPoint(subject,.34*L,.073*L):subject;
  const ex=p.x+d*Math.cos(angle),ez=p.z+d*Math.sin(angle);
  const bed=cameraBed(land,displayBed,ex,ez);
  const cy=subjectHeight(subject,subject,land,bed)+p.y-y;
  return {sample:true,target:[p.x,cy,p.z],position:[ex,Math.max(cy+d*(hook?.23:.78),bed.height(ex,ez)+.44*L),ez]};
 }
 if(subject.bedAnimal){
  const L=subject.len*subject.sizeScale;
  const side=bedById.get(key)?.duct?.65:key==='tube-amphipod'?.85:key==='grass-cerith'?.77:key==='sand-amphipod'?.52:.34;
  const d=Math.max(.067,L*(bedById.get(key)?.duct?1.78:1.32));
  const ex=x+d*side*Math.sin(yaw),ez=z-d*side*Math.cos(yaw);
  const grid=new CoastalGroundContact();
  grid.update(displayBed?.land??land,{x:ex,z:ez},displayBed?.wind,displayBed?.edits);
  const cy=subjectHeight(subject,subject,land,grid);
  const eye=Math.max(cy+d*Math.sqrt(1-side*side),grid.height(ex,ez)+.034);
  return {sample:true,target:[x,cy,z],position:[ex,eye,ez]};
 }
 if(key==='coquina-clam'){
  const L=subject.len*(subject.sizeScale??1);
  const d=Math.max(.026,L*1.52),az=yaw+Math.PI*.5;
  const ex=x+d*Math.cos(az),ez=z+d*Math.sin(az);
  const bed=cameraBed(land,displayBed,ex,ez);
  const cy=subjectHeight(subject,subject,land,bed);
  const eye=Math.max(cy+d*1.53,bed.height(ex,ez)+.04);
  return {sample:true,target:[x,cy,z],position:[ex,eye,ez]};
 }
 if(subject.decomposer){
  const d=Math.max(.049,(sketch.hip?1.38:1.66)*Math.max(subject.len,subject.height)*
   (subject.sessile?Math.sqrt(subject.nightGrowth):1));
  const az=yaw+(sketch.form==='mask'?.24:subject.sessile?.63:1.16);
  const ex=x+d*Math.cos(az),ez=z+d*Math.sin(az);
  const bed=cameraBed(land,displayBed,ex,ez);
  const cy=subjectHeight(subject,subject,sim.land??land,bed);
  const level=sim.swaleLevel??land.climate?.seaLevelOffset??0;
  const desired=cy+d*(sketch.hip?sketch.subtidal?.11:.63:subject.sessile?.53:.5);
  const eye=Math.max(sketch.subtidal?Math.min(level-.032,desired):desired,bed.height(ex,ez)+.04);
  return {sample:true,target:[x,cy,z],position:[ex,eye,ez]};
 }
 if(sketch||subject.hermit){
  const L=subject.len*subject.sizeScale;
  const d=Math.max(.069,L*(subject.clubbed?2.88:key==='violet-lookout'?2.56:1.91));
  const az=key==='pink-thread'&&subject.underTimber?subject.shelterYaw:yaw+(key==='violet-lookout'||key==='mudbean'||subject.clubbed?.39:1.14);
  const ex=x+d*Math.cos(az),ez=z+d*Math.sin(az);
  const bed=cameraBed(land,displayBed,ex,ez);
  const cy=subjectHeight(subject,subject,sim.land??land,bed);
  const high=subject.hermit||['milk-star','blue-veilfin'].includes(key);
  const timber=key==='pink-thread'||key==='petal-mite';
  const eye=Math.max(cy+d*(subject.clubbed?.83:subject.underTimber?.52:timber?1.22:high?.93:sketch.swims?.16:.41),bed.height(ex,ez)+.04);
  return {sample:true,target:[x,cy,z],position:[ex,eye,ez],shellForm:subject.shellForm};
 }
 if(barrierTraits[key]||key==='racerunner'){
  const reach=Math.max(.27,subject.len*1.8),angle=yaw+1.18;
  const ex=x+Math.cos(angle)*reach,ez=z+Math.sin(angle)*reach;
  const bed=cameraBed(land,displayBed,ex,ez);
  const cy=subjectHeight(subject,subject,sim.land??land,bed);
  let eye=cy+reach*.54;
  for(let i=1;i<=6;i++){
   const t=i/6;
   eye=Math.max(eye,cy+(bed.height(x+(ex-x)*t,z+(ez-z)*t)+.018-cy)/t);
  }
  if(key!=='diamondback-terrapin')eye=Math.max(eye,(sim.swaleLevel??land.climate.seaLevelOffset)+.18);
  return {target:[x,cy,z],position:[ex,eye,ez]};
 }
 const reach=beetle?Math.max(.045,subject.len*3.3):squid?size*3.6:drifter?size*4.4:gnat?.36:.79;
 const ex=x-Math.sin(yaw)*reach,ez=z+Math.cos(yaw)*reach;
 if(beetle && displayBed?.land){
  const bed=cameraBed(land,displayBed,ex,ez);
  const center=subjectHeight(subject,subject,sim.land??land,bed);
  return {target:[x,center,z],position:[ex,Math.max(center+reach*.85,bed.height(ex,ez)+.04),ez]};
 }
 const lift=beetle?.045:squid?.11:gnat?.045:drifter?.18*reach:.57;
 return {target:[x,y,z],position:[ex,Math.max(y+lift,land.height(ex,ez)+.06),ez]};
}

// Frame the exposed lip of an occupied cobble without moving its occupants.
// Cycle unique roofs, even when two residents share a crevice.
export function occupiedRock(sim,origin,last,level=sim.swaleLevel){
 const roofs=new Map();
 for(const a of sim.agents){
  const p=a.refuge;
  if(p?.kind!=='rock'||a.alive===false||a.carried||!a.emerged||a.visibility<.15)continue;
  if(a.bedY<(level??-Infinity)+(a.speciesId==='mudbean'?-.06:0))continue;
  if(!roofs.has(p.key))roofs.set(p.key,a);
 }
 const candidates=[...roofs.values()];
 if(!candidates.length)return;
 const d=a=>Math.hypot(a.x-origin.x,a.z-origin.z);
 if(!roofs.has(last))candidates.sort((a,b)=>d(a)-d(b));
 const subject=candidates[(candidates.indexOf(roofs.get(last))+1)%candidates.length];
 const {x,y,z,refuge:p}=subject;
 const az=p.bearing+.42;
 return {sample:true,key:p.key,target:[(p.cx+x)*.5,y+.026,(p.cz+z)*.5],
  position:[x+.38*Math.cos(az),y+.34,z+.38*Math.sin(az)]};
}

// Look down a real occupied opening. Repeated searches cycle through hosts.
export function occupiedInterior(sim,kind,origin,last){
 const options=sim.agents.filter(a=>a.refuge?.kind===kind&&a.refuge.door&&a.alive!==false&&a.emerged&&!a.carried);
 if(!options.length)return;
 // Favor openings where the tenant will be legible down the passage.
 const score=a=>Math.hypot(a.x-origin.x,a.z-origin.z)/
  (.22+Math.max(a.width,a.height)*(a.sizeScale??1)/a.refuge.gap);
 const index=options.findIndex(a=>a.id===last);
 if(index<0)options.sort((a,b)=>score(a)-score(b));
 const a=options[(index+1)%options.length],o=a.refuge.door;
 const d=Math.max(kind==='shell'?.14:.087,7.5*o.radius);
 return {sample:true,key:a.id,target:[o.x,o.y,o.z],
  position:[o.x-d*o.dx,o.y-d*o.dy+.055*d,o.z-d*o.dz]};
}
