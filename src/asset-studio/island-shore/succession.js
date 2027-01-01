import {Vector3} from 'three';
import {REED_TILE} from '../wetland.js';
import {meadowSite,meadowSalt} from '../submerged-cover.js';
import {CELL} from '../ground-tools.js';
import {randomSequence} from '../family.js';
import {gulfSector} from '../wildlife-presence.js';
import {facePlanes,projectSurface} from './rock-shape.js';
import {propRadiusSquared} from './timber-surface.js';
import {bedloadPose,bindBedload} from '../shore-bedload.js';
import {posedLobe,overlapsLobe} from './prop-contact.js';
import {lightAt} from './tidal-antlers.js';
import {crownHabitat,crownSlope} from './crown-coral.js';
import {moundHeight} from './support.js';

// Sweep two nearby rays on each aspect. A small calcareous settler
// and a spreading holdfast cannot both occupy the same contact.
const directions=[[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]].map(v=>new Vector3(...v));
const normals=directions.flatMap(n=>[n,n.clone().add(new Vector3(n.z,n.x,n.y).multiplyScalar(.45)).normalize()]);
const clamp=x=>Math.min(1,Math.max(0,x));
function patchSeed(seed,id){
 for(let i=0;i<id.length;i++)seed=Math.imul(seed^id.charCodeAt(i),16777619);
 return seed>>>0;
}

// Sample actual solid surfaces. A submerged bounding sphere is insufficient
// for a thin board, a collection of separated stones or a hollow construction.
function rigidFaces(shore,b,add){
 if(b.travel>.001||!b.body.isValid()||!b.body.isEnabled())return;
 for(let i=0;i<b.parts.length;i+=Math.ceil(b.parts.length/12)){
  const {collider:c,bound}=b.parts[i];
  if(!c.isValid()||bound<.018)continue;
  const center=c.translation(),reach=bound+.02;
  if(center.y-bound>shore.sea.seaLevel+.1)continue;
  let broad;
  for(const [j,n] of normals.entries()){
   if(j%2===0)broad=null;
   const start=new Vector3().copy(center).addScaledVector(n,reach);
   const ray=new shore.sim.R.Ray(start,n.clone().negate());
   const hit=c.castRayAndGetNormal(ray,2*reach,true);
   if(!hit)continue;
   const p=start.addScaledVector(n,-(hit.timeOfImpact??hit.toi));
   const tip=p.clone().addScaledVector(hit.normal,.012);
   if(b.parts.some(other=>other.collider!==c&&other.collider.containsPoint(tip)))continue;
   // The outer skin of one board can be hidden by a second board.
   if(shore.sim.world.intersectionsWithPoint){
    let blocked=false;
    shore.sim.world.intersectionsWithPoint(tip,other=>{
     if(other!==c&&!other.isSensor()){blocked=true;return false;}
     return true;
    });
    if(blocked)continue;
   }
   if(j%2===0)broad=p;
   else if(broad&&broad.distanceTo(p)<Math.min(.12,.19*bound))continue;
   add('body:'+b.key+':'+i+':'+j,p,hit.normal,bound,false,undefined,j%2===1);
  }
 }
}

// Existing beach materials use covariance lobes and cut faces. For a
// clipped piece cast from inside along each test axis. For an ellipsoid
// project its covariance onto the desired surface normal.
// Do not offer a barnacle the buried face of a fork. Timber strokes
// are orthogonal in the rigid frame, even after the stock rolls.
function insideBranch(st,k,p){
 for(const i of st.g.indices){
  if(i===k)continue;
  const e=st.tile.ellipsoids[i];
  const x=p.x-e.cx,y=p.y-e.cy,z=p.z-e.cz;
  if(e.spent||x*x+y*y+z*z>propRadiusSquared*e.boundR*e.boundR)continue;
  const coord=(a,b,c)=>(x*a+y*b+z*c)/(a*a+b*b+c*c);
  if(coord(e.ax,e.ay,e.az)**2+coord(e.bx,e.by,e.bz)**2+coord(e.nx,e.ny,e.nz)**2<propRadiusSquared)return true;
 }
 return false;
}
const mineral=g=>g.hardbottom||g.outcrop||g.grain?.stone;

// Keep only the supporting solids from the physics survey. They survive
// draw-tile eviction. A cut or a lift supersedes this original footprint.
export function trackMinerals(shore,key,tile){
 const beds=shore.mineralBeds??=new Map();
 // Sample gaps in the continuous meadow once per physical survey. Retain
 // only positions, independent of prop counts, render tiles and draw LOD.
 const {land}=shore;
 if(land?.barrierRunup){
  const [i,j]=key.split(',').map(Number),random=randomSequence(patchSeed(land.seed,'sand/'+key));
  for(let k=0;k<4;k++){
   const u=Math.floor((i+random())*REED_TILE*3),v=Math.floor((j+random())*REED_TILE*3);
   const x=u/3,z=v/3,y=land.height(x,z);
   if(y>=-.25||y<=-2.95||land.slope(x,z,y)>.28)continue;
   const {cover,scour}=meadowSite(land,x,z,y);
   if(random()>(1-cover)*(1-scour))continue;
   const id='bed:'+u+':'+v,plots=shore.sedimentPlots??=new Map();
   if(!plots.has(id))plots.set(id,{x,y,z,old:true});
  }
 }
 for(const g of tile.groups){
  if(g.openings){
   const ellipsoids=g.indices.map(i=>tile.ellipsoids[i]).filter(e=>e.sponge).map(e=>({...e,anchor:null}));
   if(ellipsoids.length)(shore.spongeBeds??=new Map()).set(key+':'+g.id,
    {g:{openings:true,indices:ellipsoids.map((_,i)=>i)},tile:{ellipsoids}});
  }
  if(!mineral(g)||!g.indices.length||g.spent)continue;
  const faces=g.indices.map(i=>tile.ellipsoids[i]).filter(e=>!e.spent&&!e.wallOnly);
  if(!faces.some(e=>e.boundR>.042&&e.cy-e.boundR<shore.sea.seaLevel+.5))continue;
  const copy={x:g.x,z:g.z,baseH:g.baseH,r:g.r,grain:g.grain,stoneId:g.stoneId,hardbottom:g.hardbottom,
   outcrop:g.outcrop,indices:faces.map((_,i)=>i),itemIndices:[]};
  const stock={ellipsoids:faces.map(e=>({...e,anchor:copy,movingPart:null}))};
  if(copy.grain)bindBedload(stock,copy);
  const taken=tile.groups.filter(f=>f.substrate===g||f.footing?.group===g.id).map(f=>[f.x,f.z,f.r]);
  beds.set(key+':'+g.id,{g:copy,tile:stock,key,index:g.id,sleeping:true,taken,old:true});
 }
}

function stoneFaces(shore,id,st,add,datum){
 const {g,tile}=st,body=g.grain&&shore.stones?.body(g);
 if(!st.sleeping||st.held){st.old=false;st.faces=null;return;}
 if(body){
  if(body.held||body.speed>.003||body.lift>.002||Math.abs(body.vy)>.003){
   st.old=false;st.faces=null;return;
  }
  if(g.load)bedloadPose(g.load,shore.sea,shore.land,shore.sim.sandTerrain,g.manual);
 }
 // Cache only the material coordinates of immobile survey faces.
 // Recheck water, burial, food and competition in add() on every visit.
 if(st.faces&&!body&&!g.manual){
  for(const f of st.faces)add(f.key,f.p,f.n,f.span,false,id,f.narrow);
  return;
 }
 const seed=patchSeed(shore.land.seed,id);
 const possible=[];
 propFaces(id,st,(key,p,n,span,soft,owner,narrow)=>{
  if(p.y>datum+.4||n.y<-.25)return;
  const sample=p.clone().addScaledVector(n,.004);
  // A face inside the adjoining block has no water access.
  for(const i of g.indices){
   const e=tile.ellipsoids[i];
   if(!e.spent&&overlapsLobe(posedLobe(e,0,{}),sample,.001,e.planes?1:Math.sqrt(propRadiusSquared)))return;
  }
  if(st.taken?.some(([x,z,r])=>(p.x-x)**2+(p.z-z)**2<Math.min(.28,r)**2))return;
  possible.push({key,p,n,span,narrow,rank:randomSequence(patchSeed(seed,key))()});
 },datum);
 // Root footprints compete for space. Angular samples do not each
 // represent a new colony. Small footprints leave room for a barnacle.
 const occupied=[];
 for(const {key,p,n,span,narrow} of possible.sort((a,b)=>a.rank-b.rank)){
  // Reserve the base of the holdfast, not the full spread of its crown.
  const r=narrow?.021:Math.min(.12,.42*span);
  if(occupied.some(q=>q.p.distanceToSquared(p)<(q.r+r)**2))continue;
  occupied.push({key,p,n,r,span,narrow});
  add(key,p,n,span,false,id,narrow,st.old);
 }
 st.faces=!body&&!g.manual?occupied:null;
 st.old=false;
}

function propFaces(id,st,add,datum){
 const g=st.g;
 if(st.held||!st.sleeping||g.recruit||!(st.wood||g.timber||mineral(g)||g.shaft?.cut))return;
 const wood=st.wood||g.timber;
 // Distribute samples over the potentially flooded length. High branches
 // and fine twigs otherwise consume all of a large crown's settlement sites.
 const faces=[];
 for(let k=0;k<g.indices.length;k++){
  const e=st.tile.ellipsoids[g.indices[k]];
  if(!wood||e.cy-Math.sqrt(propRadiusSquared)*Math.hypot(e.ay,e.by,e.ny)<datum+.4)faces.push(k);
 }
 const stride=Math.ceil(faces.length/(wood?14:5));
 for(let index=0;index<faces.length;index+=stride){
  const k=faces[index];
  const e=st.tile.ellipsoids[g.indices[k]];
  if(e.spent||e.boundR<.042)continue;
  const l=posedLobe(e,0,{}),center=new Vector3(l.cx,l.cy,l.cz);
  const planes=l.planes&&facePlanes(l);
  const axes=['a','b','n'].map(c=>new Vector3(l[c+'x'],l[c+'y'],l[c+'z']));
  let broad;
  for(const [j,n] of normals.entries()){
   if(j%2===0)broad=null;
   let normal=n;
   const d=new Vector3();
   if(planes){
    let span=Infinity;
    for(const f of planes){
     const cos=f.n.dot(n);
     if(cos>0&&f.d/cos<span){span=f.d/cos;normal=f.n;}
    }
    if(!(span>.002&&span<Infinity))continue;
    if(e.carving){if(!projectSurface(l,n,d))continue;}
    else d.copy(n).multiplyScalar(span);
   }else{
    for(const a of axes)d.addScaledVector(a,a.dot(n));
    if(d.dot(n)<1e-8)continue;
    d.multiplyScalar(Math.sqrt((wood||mineral(g)?propRadiusSquared:1)/d.dot(n)));
    if(wood&&insideBranch(st,g.indices[k],d.clone().add(center).addScaledVector(n,.006)))continue;
   }
   if(j%2===0)broad=d.clone();
   else if(broad&&broad.distanceTo(d)<.025)continue;
   add('prop:'+id+':'+k+':'+j,d.add(center),normal,l.boundR*.5,false,id,j%2===1);
  }
 }
}

function sedimentFaces(st,add,plots){
 const seen=new Set();
 // Deposits can be loose packets or consolidated into the triangle bed.
 // Resample one node per root footprint, even on a large edited flat.
 for(const [u,v] of st?.mobile?.values()??[]){
  if(st.node(u,v)<.05)continue;
  const i=Math.round(3*u*CELL),j=Math.round(3*v*CELL),id='bed:'+i+':'+j;
  if(seen.has(id))continue;
  const x=i/3,z=j/3;
  if(st.offset(x,z)<.05)continue;
  const base=st.height(x,z);
  if(moundHeight(st,x,z,base)>base+.003)continue;
  seen.add(id);add(id,{x,y:base,z},normals[0],.16,true);
 }
 for(const island of st?.shoreBed?.islands??[]){
  for(const {position:p,radius} of island.packets){
   const i=Math.round(p.x*3),j=Math.round(p.z*3),id='bed:'+i+':'+j;
   if(seen.has(id))continue;
   const x=i/3,z=j/3,base=st.height(x,z),y=moundHeight(st,x,z,base);
   if(y<base+.05||y<p.y-radius)continue;
   seen.add(id);add(id,{x,y,z},normals[0],.16,true);
  }
 }
 // A deposit supersedes its old footprint. Erosion exposes new sediment
 // without restoring the original stand or repeating its opening history.
 for(const [id,plot] of plots??[]){
  const {x,y,z,old}=plot;
  plot.old=false;
  if(seen.has(id))continue;
  const bed=st?.height?.(x,z)??y;
  if(moundHeight(st,x,z,bed)>bed+.003)continue;
  add(id,{x,y:bed,z},normals[0],.16,true,undefined,false,old&&Math.abs(bed-y)<.003);
 }
}

// Competing settlers draw a single exponential threshold in accumulated
// suitable hours. Light limits producers, particulate food limits filter
// feeders, and only sediment permits a rhizome. Times are accelerated.
// Lateral anchorage needs several centimetres of continuous bed. These
// relative establishment weights partition the existing producer supply.
// Salt is the marine fraction of the water, speed in m/s.
function runnerWeight(p,depth,speed){
 const marine=clamp(((p.salt??0)-.49)/.35);
 return marine*clamp((p.span-.028)/.058)*clamp(p.ny*1.4)*lightAt(depth)/(1+3*speed**2);
}
export function colonists(p,depth,food,speed=0){
 const sun=lightAt(depth)*clamp(.71+.43*p.ny),space=clamp((p.span-.055)*5);
 if(p.soft){
  const rate=depth>.25&&depth<2.95?sun:0;
  const share=.65*runnerWeight(p,depth,speed);
  return [['alga',rate*share],['grass',rate*(1-share)]];
 }
 const slope=p.ny>0?Math.sqrt(Math.max(0,1-p.ny*p.ny))/p.ny:Infinity;
 const crown=slope<=crownSlope&&crownHabitat(p.offshore,depth)?clamp((p.span-.15)/.15):0;
 return [
  ['alga',.72*sun],
  ['sponge',.39*food*(1.12-sun)*space],
  ['whip',.18*food*space*clamp(depth-.36)],
  ['antler',.62*food*space*clamp((sun-.16)*3)*clamp((depth-.36)*4)*clamp((p.ny+.14)*7)],
  ['crown',.12*food*crown]
 ];
}

export function advancePatch(p,h,depth,flow,food,mean=depth){
 const wet=clamp(depth/.12),quiet=1/(1+flow**2);
 const oldFilm=p.film;
 p.film=Math.max(0,oldFilm+h*(wet*quiet-(1-wet)*.6));
 if(p.film<1||depth<.14||mean<.14||!h)return;
 if(p.narrow)return;
 // At this depth wet=1. Accumulate settlement only after the first
 // film forms, then growth only after the threshold is crossed. A long
 // opening exposure and the same sequence of short steps must agree.
 let exposure=h*quiet-Math.max(0,1-oldFilm);
 if(exposure<=0)return;
 const rates=colonists(p,Math.min(mean,depth),food,flow);
 if(!p.kind){
  const rand=randomSequence(p.seed);
  const total=rates.reduce((sum,[,rate])=>sum+rate,0);
  const threshold=1-3.2*Math.log(1-rand());
  p.dose=(p.dose??0)+exposure*total;
  if(!total||p.dose<threshold)return;
  exposure=(p.dose-threshold)/total;
  p.dose=threshold;
  let u=rand()*total;
  p.kind=rates.find(([,rate])=>(u-=rate)<0)[0];
  if(p.kind==='alga'){
   p.form=p.soft?'upright':algalForm(p,mean,flow);
   if(p.form==='upright')p.species=uprightAlga(p,mean,flow);
  }
  p.growth=0;
 }
 // Competition changes who gets the patch. Once rooted, the winner
 // receives the whole available light budget of that patch.
 const quality=p.soft?rates[0][1]+rates[1][1]:rates.find(([kind])=>kind===p.kind)[1];
 p.growth+=exposure*quality;
 return .08+.92*(1-Math.exp(-p.growth/3));
}

const same=(a,b)=>a.soft===b.soft&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.008&&
 a.nx*b.nx+a.ny*b.ny+a.nz*b.nz>.996;

export function algalForm(p,depth,speed){
 // A thin, spreading blade intercepts more light but presents a large
 // area to surge. Small faces and strong shear favour short turf. The
 // odds partition the existing algal recruitment, never add a second mat.
 const light=lightAt(depth),room=clamp((p.span-.038)/.12)*clamp((depth-.14)/.32);
 const turf=clamp(.82-.31*depth+.18*speed);
 const sheet=room*light*light*clamp(.68+.44*p.ny)/(1+5*speed*speed);
 const u=randomSequence(p.seed^0x1c8b2)();
 if(u<sheet/(1+sheet))return 'sheet';
 return (1+sheet)*u-sheet<turf?'turf':'upright';
}

// The upright guild ranges from a forked blade to a stalk bearing a
// broad disc. Only a runner can get a purchase in unconsolidated sand.
// The disc has a long lever and a much larger drag penalty in surge.
export function uprightAlga(p,depth,speed){
 if(p.soft)return 'green-sea-grapes';
 const grapes=runnerWeight(p,depth,speed);
 const cup=clamp(((p.salt??0)-.5)/.32)*clamp(.5+p.ny)*clamp((p.span-.012)/.025)*
  2.3*lightAt(depth)**2/(1+12*speed**2);
 const u=randomSequence(p.seed^0xd01c3)()*(1+grapes+cup);
 if(u<cup)return 'mermaids-wineglass';
 if(u<cup+grapes)return 'green-sea-grapes';
}

// Stable supports keep a wet history. Natural mineral faces start with
// sampled exposure before the survey. A shifting or buried
// support loses its attached residents, which enter normal loose physics.
export function observeSettlement(shore,dt){
 const {props,land,sea,sim}=shore,eco=props?.ecology;
 if(!eco?.sketchWildlife||land?.coastVersion!==1||!props.setRecruit)return;
 shore.sampleTime=(shore.sampleTime??0)+dt;
 if(shore.sampleTime<.35)return;
 shore.sampleTime=0;
 const now=eco.ecoHours,h=Math.max(0,now-(shore.sampleHour??now));
 shore.sampleHour=now;
 const sites=eco.stableRoots??={},seen=new Set(),bases={},st=sim.sandTerrain;
 const level=sea.seaLevel,datum=land.climate?.seaLevelOffset??0;
 // The ecology snapshot can cover more coastline than the initial
 // survey after a restore. Recheck known gaps against the live bed,
 // including erosion, without granting them a second opening history.
 if(shore.surveyedSites!==sites){
  shore.surveyedSites=sites;
  const plots=shore.sedimentPlots??=new Map();
  for(const p of Object.values(sites))if(p.soft&&p.surveyed&&!plots.has(p.id))
   plots.set(p.id,{x:p.x,y:p.y,z:p.z,old:false});
 }
 function add(id,{x,y,z},{x:nx,y:ny,z:nz},span,soft=false,owner,narrow=false,established=false){
  if(!Number.isFinite(x+y+z+nx+ny+nz)||y>datum+.4||ny<-.25)return;
  const bed=st?.height?.(x,z)??land.height(x,z);
  if(y<moundHeight(st,x,z,bed)+(soft?-.003:.008))return;
  const face={x,y,z,nx,ny,nz,span,soft};
  let p=sites[id],prior=0;
  if(p&&!same(p,face)){
   if(p.kind)props.setRecruit(land,st,p,0);
   delete sites[id];p=null;
  }
  if(!p){
   if(level-y<.03)return;
   const seed=patchSeed(land.seed,id+':'+[x,y,z].map(v=>Math.round(v*100)).join(','));
   // Age an undisturbed surface through the same settlement law.
   // A newly uncovered or moved face starts with no exposure credit.
   if(established&&!props.settledEdits?.has(owner))prior=-24*Math.log(1-randomSequence(seed^0x5d149af)());
   p=sites[id]={...face,id,seed,film:0,birth:now-prior,owner,narrow};
  }
  if(soft?shore.sedimentPlots.has(id):shore.mineralBeds?.has(owner)&&!props.dynamicGroups.has(owner))p.surveyed=true;
  p.offshore??=-land.shoreDistance(x,z);
  if(land.coastProfile)p.salt??=meadowSalt(land,x,z,y,-p.offshore);
  seen.add(id);
  const flow=sea.flow?.(x,z),speed=flow?Math.hypot(flow.x,flow.z):0;
  const food=clamp(eco.resources?.plankton??0);
  // Intertidal faces can support barnacles. More delicate upright
  // recruits also require clearance below the mean surface.
  const size=advancePatch(p,prior||(p.birth===now?0:h),level-y,speed,food,datum-y);
  if(narrow&&p.film>=1){
   let key=gulfSector(p);
   if(land.shoreDistance(x,z)>175)key=key.replace('gulf','bay');
   (bases[key]??=[]).push({...face,seed:p.seed,id:id+':'+p.birth,onSupport:true,diameter:.019});
  }
  if(size){
   props.setRecruit(land,st,p,size);
  }
 }
 for(const b of shore.rigidSurfaces??[])rigidFaces(shore,b,add);
 for(const [id,stock] of shore.mineralBeds??[]){
  if(props.dynamicGroups?.has(id)||props.settledEdits?.has(id))continue;
  const edits=props.cuts?.get(stock.key);
  if(edits?.length!==stock.editCount&&edits?.some(c=>c.rock&&c.id===stock.index)){
   stock.editCount=edits.length;stock.faces=null;
   const tile=props._loadTile(stock.key,land,st);
   stock.g=tile.groups[stock.index];stock.tile=tile;stock.old=false;
  }
  if(!stock.g.spent)stoneFaces(shore,id,stock,add,datum);
 }
 for(const [id,state] of props.dynamicGroups??[]){
  if(mineral(state.g))stoneFaces(shore,id,state,add,datum);
  else propFaces(id,state,add,datum);
 }
 sedimentFaces(st,add,shore.sedimentPlots);
 for(const id in sites)if(!seen.has(id)){
  // A render tile can be evicted while the stationary material still
  // has a measured pose. Keep testing the archived contact under water.
  const p=sites[id];
  // A previously surveyed mineral face remains valid until its solid
  // is surveyed again or moves. Live geometry always takes precedence.
  const archived=p.surveyed&&!shore.mineralBeds?.has(p.owner);
  if(p.owner&&!props.dynamicGroups.has(p.owner)&&(archived||props.settledEdits.has(p.owner))){
   add(id,p,{x:p.nx,y:p.ny,z:p.nz},p.span,p.soft,p.owner,p.narrow);
   if(seen.has(id))continue;
  }
  if(p.kind)props.setRecruit(land,st,p,0);
  delete sites[id];
 }
 props.settlementBases=bases;
}
