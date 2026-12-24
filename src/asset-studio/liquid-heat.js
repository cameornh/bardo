import {Vector3} from 'three';
import {solarGeometry,stationPressure} from './coastal-climate.js';
import {displayedLobe,overlapsLobe} from './island-shore/prop-contact.js';
import {wrackSize} from './coastal-props.js';
import {nearbyFuel} from './lightning-heat.js';
import {activeMass,conditionLiquid,surfaceState,phaseState,heat} from './material-reactions.js';
import {localPressure,waterSaturationK} from './boiling.js';
import {patchLoads} from './particle-heat.js';
import {woodFuel,finishFibres} from './island-shore/fibre-heat.js';
import {admitStock,nearestFuel,linkStock,finishStock} from './island-shore/stock-heat.js';
import {VesselPressure} from './vessel-pressure.js';
import {registerGel,syncGel} from './island-shore/contact-film.js';
import {gels} from './island-shore/gels.js';
import {accessibility,diffuse,steep,setCoating} from './fibre-coating.js';
import {shareTreatment} from './surface-film.js';
export {steep,setCoating};

const sphere=4*Math.PI/3;
const unit=x=>Math.max(0,Math.min(1,x));
const center=(b,p=new Vector3())=>p.set(b.px,b.floor+b.lift+b.thickness*.5,b.pz);
const liquid=s=>s.group?.kind===2||s.depositBed?.liquid||s.drop||s.gelBody;
const warm=s=>s.t>325||s.burning>0||s.sparkJ>0;
const diskArea=r=>Math.PI*r*r;
const halfDepth=s=>s.gelBody?s.gelBody.thickness*.5:s.radius;

// Use the same moving strand geometry as picking. A film has a broad
// footprint but only wets material within a few mm of its surface.
function touches(sim,f,bath){
 const p=bath.position,depth=halfDepth(bath);
 if(!f.radius||p.distanceToSquared(f.position)>(bath.radius+f.radius)**2)return false;
 const props=sim.shore?.props;
 const owner=f.wrack??f.stock;
 if(!props||!owner)return Math.abs(p.y-f.position.y)<depth+.018;
 const {key,index}=owner,tile=props.tiles.get(key),g=tile?.items[index]?.anchor;
 if(!g)return false;
 const size=wrackSize(g,props.ecology),lobe={};
 if(!size)return false;
 for(const i of g.indices){
  if(owner.band!=null&&tile.ellipsoids[i].band!==owner.band)continue;
  const e=displayedLobe(tile.ellipsoids[i],lobe,size);
  if(Math.abs(e.cy-p.y)>Math.hypot(e.ay,e.by,e.ny)+depth+.005)continue;
  if(overlapsLobe(e,p,bath.radius))return true;
 }
 return false;
}

// Live-only bridge between the sparse heat graph and shoreline material.
// Heat sites follow the actual water drops and gel sections, independently
// of screen coverage. Water in a sculpted vessel uses ordinary wall contact.
export class LiquidHeat{
 constructor(){
  this.drops=new WeakMap();this.sections=new Map();this.serial=0;
  this.crust=new Set();this.pressureSolver=new VesselPressure();this.exhaustKg=0;
  this.time=0;this.emissions=[];this.wind={speed:0,heading:0};this.vaporizedKg=0;
 }
 pressure(sim,s,airOnly=false){
  const {x,y,z}=s.position,air=sim.materialWorld.air;
  const climate=sim.shore?.land?.climate??sim.sand?.landscape?.climate??{};
  const pa=air.pressurePa??100*stationPressure(climate,sim.materialWorld.lightning?.weather);
  const sea=sim.pondSea??sim.sea;
  const head=airOnly?0:Math.max(0,(sea?.pools?.surfaceAt?.(s.position)??sea?.height(x,z)??-Infinity)-y,s.deposit?.h*.5||0);
  return localPressure(pa,y,head,s.deposit?s.material.density:1025,Math.abs(sim.world.gravity?.y??9.81),air.temperature);
 }
 condition(sim,s){
  conditionLiquid(s,s.pocket?.pressure??this.pressure(sim,s));
  return s;
 }
 support(sim,x,z,from,to){
  if(!sim.bodies.size&&!sim.chunks.size||from<to)return;
  const ray=new sim.R.Ray({x,y:from+.006,z},{x:0,y:-1,z:0});
  const hit=sim.world.castRay(ray,from-to+.008,false,undefined,undefined,undefined,sim.ground,c=>{
   const handle=c.parent()?.handle;
   return !c.isSensor()&&this.vessels?.has(handle);
  });
  if(hit)return ray.origin.y-hit.timeOfImpact;
 }
 removeGroup(sim,s){
  const g=s.group;
  for(const p of g.packets){
   p.island?.restore?.();
   for(const hand of [sim.sphereGrip,sim.beachHands?.parked?.sphereGrip]){
    if(!hand)continue;
    hand.packets=hand.packets.filter(packet=>packet!==p);
    hand.items=hand.items.filter(item=>{
     if(item.body!==p.body)return true;
     hand.mass=Math.max(0,hand.mass-item.mass);return false;
    });
   }
   if(p.body)sim.world.removeRigidBody(p.body);
  }
  sim.matter.count-=g.packets.length;g.packets.length=0;
  if(sim.heldDeposit===g)sim.heldDeposit=null;
  if(sim.beachHands?.parked?.heldDeposit===g)sim.beachHands.parked.heldDeposit=null;
  sim.matter.parts.delete(s.key);sim.materialWorld.loose.delete(s.key);
 }
 gel(sim,b){
  let s=this.sections.get(b);
  if(s)return s;
  const profile=gels[b.gel],kg=1/b.invMass;
  const m={...sim.waterMaterial,...profile,id:b.gel,name:profile.label,density:1000*profile.density,
   heatCapacity:1700+2450*profile.waterContent,moisture:0,waterAffinity:0,thermalConductivity:.53};
  s=surfaceState(m,'gel/'+b.id,center(b),diskArea(b.radius),kg);
  s.mass=kg;s.bulkWater=kg*m.waterContent;
  s.radius=b.radius;s.gelBody=b;s.originalMass=kg;
  registerGel(b,s);
  this.sections.set(b,s);
  return this.condition(sim,s);
 }
 drop(sim,d){
  let s=this.drops.get(d);
  if(!s){
   const m=sim.waterMaterial??sim.groundMaterial;
   const kg=(d.poolVolume||sphere*d.r**3)*m.density;
   s=surfaceState(m,'drop/'+(++this.serial),new Vector3().copy(d),4*diskArea(d.r),kg);
   s.mass=kg;s.bulkWater=kg*m.waterContent;s.drop=d;
   this.drops.set(d,s);
   this.condition(sim,s);
  }
  s.position.copy(d);s.radius=d.r;
  return s;
 }
 // New pieces inherit the same treatment, but split extensive quantities.
 splitWrack(sim,key,g,child,share){
  const sites=sim.materialWorld.lightning?.sites;
  if(!sites)return;
  const parent=sites.get('litter/'+key+'/'+g.itemIndices[0]);
  const index=child.itemIndices[0];
  const film=parent?.treatment??g.treatment;
  if(film){
   child.treatment=shareTreatment(null,film,share);
   shareTreatment(film,film,-share);g.treatment=film;
  }
  if(!parent)return;
  const other={...parent,key:'litter/'+key+'/'+index,wrack:parent.wrack&&{...parent.wrack,index},stock:parent.stock&&{...parent.stock,index},
   treatment:child.treatment,position:parent.position.clone(),electrode:null};
  for(const name of ['mass','area','bulkWater','water',...patchLoads,'imbibedJ']){
   if(!parent[name])continue;
   other[name]=parent[name]*share;parent[name]*=1-share;
  }
  for(const [site,part] of [[other,child],[parent,g]]){
   const state=site.stock??site.wrack;
   if(state.timber){delete state.spans;delete state.activeArea;}
   state.mass=site.mass;state.lastMass=part.mass;site.radius=part.r;
   state.area=site.area;
  }
  sites.set(other.key,other);
 }
 target(sim,hit){
  const g=hit.propGroup,shore=sim.shore;
  if((g?.timber||g?.blade)&&shore?.props&&sim.materialWorld.fire){
   for(const [key,tile] of shore.props.tiles)if(tile.groups[g.id]===g){
    const p=woodFuel(sim,key,tile,g,hit.point);
    if(p){
     const s=sim.materialWorld.fire.admit(p);
     if(s?.stock&&!s.burning)Object.assign(s.stock,{seed:p.stock.seed,u:p.stock.u});
     return s;
    }
   }
  }
  if(g?.sections&&shore?.props&&sim.materialWorld.lightning){
   for(const [key,tile] of shore.props.tiles)if(tile.groups[g.id]===g)
    return admitStock(sim,key,tile,g,g.sections.find(k=>k.id===hit.propSection)?.index??nearestFuel(tile,g,hit.point));
  }
  if(g?.grain?.gel&&shore?.stones){
   const b=shore.stones.track(g);
   if(b.floor==null)b.floor=g.baseH;
   return this.gel(sim,b);
  }
  if(g?.wrackSector&&sim.materialWorld.lightning){
   for(const p of nearbyFuel(sim,hit.point.x,hit.point.z))if(p.wrack&&
    shore.props.tiles.get(p.wrack.key)?.items[p.wrack.index]?.anchor===g)return sim.materialWorld.fire.admit(p);
   for(const s of sim.materialWorld.lightning.sites.values()){
    const w=s.wrack;
    if(w&&shore.props.tiles.get(w.key)?.items[w.index]?.anchor===g)return s;
   }
  }
  const sea=sim.pondSea??sim.sea;
  if(sea?.drops&&!g)for(const d of sea.drops){
   if((d.held||d.poolVolume||d.releaseId||d.flow)&&hit.point.distanceTo(d)<1.3*d.r)return this.drop(sim,d);
  }
 }
 collect(sim,nodes){
  const world=sim.materialWorld,shore=sim.shore,sea=sim.pondSea??sim.sea;
  if(sea?.drops)for(const d of sea.drops){
   if(d.r>0&&(d.held||d.poolVolume||d.releaseId||d.flow))nodes.push(this.drop(sim,d));
  }
  const heaters=nodes.filter(warm);
  for(const s of world.lightning?.sites.values()??[])if(warm(s))heaters.push(s);
  if(shore?.stones){
   const pos=new Vector3();
   if(heaters.length)for(const b of shore.stones.gelBodies??[]){
    if(b.dormant||!Number.isFinite(b.floor)||this.sections.has(b))continue;
    center(b,pos);
    if(heaters.some(s=>pos.distanceToSquared(s.position)<2.25))this.gel(sim,b);
   }
   for(const [b,s] of this.sections){
    if(shore.stones.local.get(b.id)!==b){this.sections.delete(b);continue;}
    if(b.dormant)continue;
    center(b,s.position);s.submerged=s.position.y<=sea?.height(b.px,b.pz);
    nodes.push(s);
   }
  }
  if(world.lightning&&shore?.props&&sim.stand){
   // Refresh along the path of a moving hot bath, also admitting a cold
   // strand carried into a stationary bath after it first came to the boil.
   let budget=2;
   for(const s of nodes)if(liquid(s)&&warm(s)&&!(s.nextSoak>sim.time)){
    const p=s.position;
    for(const f of nearbyFuel(sim,p.x,p.z))if(accessibility(f.material)&&p.distanceToSquared(f.position)<(f.r+s.radius+.12)**2)world.fire.admit(f);
    s.nextSoak=sim.time+1;
    if(!--budget)break;
   }
  }
 }
 connect(sim,nodes,byBody,link,dt,edges){
  this.vessels=byBody;this.wind=sim.wind;
  for(const s of this.crust)if(!s.deposit.h||s.bulkWater>1e-9)this.crust.delete(s);
  while(this.emissions.length&&this.emissions[0].time<=this.time-1)this.emissions.shift();
  const baths=nodes.filter(liquid),fibres=[];
  this.pressureSolver.connect(sim,this,baths,nodes);
  for(const s of nodes){
   if(!liquid(s)&&(s.treatment||accessibility(s.material))){
    s.immersed=false;
    if((!s.record||s.mark!=null)&&s.radius&&!s.deposit&&!s.group)fibres.push(s);
   }
   if(!liquid(s)){
    if(s.water&&warm(s))s.filmK=waterSaturationK(this.pressure(sim,s));
    continue;
   }
   this.condition(sim,s);
   // The surrounding sea is the ambient heat reservoir for submerged gel.
   if(s.gelBody&&s.submerged&&!s.pocket){
    const cap=activeMass(s)*s.material.heatCapacity;
    const seaK=273.15+(sim.shore?.land?.climate?.waterTempC??sim.materialWorld.air.temperature-273.15);
    heat(s,(seaK-s.t)*cap*(-Math.expm1(-dt*800*s.area/cap)));
   }
   if((s.drop||s.gelBody||s.deposit)&&byBody.size){
    const r=s.radius+.005;
    sim.world.collidersWithAabbIntersectingAabb(s.position,new Vector3(r,r,r),c=>{
     const record=byBody.get(c.parent()?.handle);
     if(!record)return true;
     const q=c.projectPoint(s.position,true).point;
     if(s.position.distanceToSquared(q)>r*r)return true;
     if(s.gelBody&&Math.abs(s.position.y-q.y)>s.gelBody.thickness*.5+.005)return true;
     let i=0;
     while(i<record.body.numColliders()&&record.body.collider(i).handle!==c.handle)i++;
     const faces=record.field.mapping[i]??record.field.sites;
     const face=faces.reduce((a,b)=>a.position.distanceToSquared(q)<b.position.distanceToSquared(q)?a:b);
     link(s,face,Math.min(face.area,s.area*.33));
     return true;
    });
   }
  }
  for(const s of nodes)if(s.stock){
   const tile=sim.shore.props.tiles.get(s.stock.key);
   if(s.stock.band!=null){
    const other=sim.materialWorld.lightning.sites.get('wood/'+s.stock.key+'/'+s.stock.index+'/'+(s.stock.band-1));
    if(other?.fuel&&s.fuel)link(s,other,Math.min(s.area,other.area)*.12);
   }else if(tile)linkStock(s,tile,sim.materialWorld.lightning.sites,link);
  }
  let sun;
  for(const s of baths){
   if(warm(s)||s.solutes?.binder||s.solutes?.extractant||s.solutes?.lubricant)for(const b of baths){
    if(s===b||s.position.distanceToSquared(b.position)>(s.radius+b.radius)**2)continue;
    if(Math.abs(s.position.y-b.position.y)>halfDepth(s)+halfDepth(b))continue;
    link(s,b,Math.min(s.area,b.area)*.3);
   }
   for(const f of fibres){
    if(!touches(sim,f,s))continue;
    link(s,f,Math.min(f.area,s.area)*.5);
    if(!edges)steep(f,s,dt,Math.min(f.area,s.area)*.5);
   }
  }
  // Use the heat graph's deduplicated contacts for native solids, beds,
  // packets and strands alike. A bounding sphere alone cannot wet a face.
  if(edges&&baths.length)for(const {a,b,area} of edges){
   if(liquid(a)&&liquid(b))diffuse(a,b,area,dt);
   else if(liquid(a))steep(b,a,dt,area);
   else if(liquid(b))steep(a,b,dt,area);
  }
  for(const f of fibres)if(f.treatment&&!f.immersed&&!f.submerged&&sim.shore?.land?.climate){
   sun??=solarGeometry(sim.shore.land.climate,sim.materialWorld.lightning?.weather).globalWm2;
   heat(f,sun*.52*f.area*dt);
  }
 }
 finish(sim,s,kg,dt){
  if(s.stock?.timber||s.wrack)finishFibres(sim,s);
  else if(s.stock)finishStock(sim,s);
  if(s.treatment)setCoating(s,dt);
  if(s.treatment&&(s.wrack||s.stock)&&s.stock?.band==null){
   const {key,index}=s.wrack??s.stock,g=sim.shore?.props?.tiles.get(key)?.items[index]?.anchor;
   if(g){
    const f=g.treatment=s.treatment;
    const added=f.binder-(f.carried??0);
    if(added&&g.mass>0){
     g.mass+=added;
     for(const h of g.manual?.handles??[])h.grip.mass=Math.max(.001,h.grip.mass+added);
     f.carried=f.binder;
    }
    const shade=Math.round(32*(g.treatment.white??0)+20*g.treatment.bleach*(.5+.4*g.treatment.flake));
    if(g.shade!==shade){g.shade=shade;sim.shore.props.signature=undefined;}
   }
  }
  if(!s.boilK)return;
  if(s.deposit&&s.residue)this.crust.add(s);
  s.rate=kg/dt;
  this.vaporizedKg+=kg;
  if(!s.pocket&&s.rate>1e-8&&this.emissions.length<128){
   const height=s.gelBody?s.gelBody.thickness*.5:s.deposit?0:s.radius*.8;
   this.emissions.push({time:this.time,position:s.position.clone(),y:s.position.y+height,
    rate:s.rate,radius:s.radius,wet:s.material.waterContent>.5});
  }
  const b=s.gelBody;
  if(b){
   b.heatDamage=(b.heatDamage??0)+(1-(b.heatDamage??0))*(-Math.expm1(-s.material.heatDamage*unit((s.t-336)/40)*dt));
   b.invMass=1/activeMass(s);
   syncGel(b,s);
   if(b.carrier)b.carrier.g.mass=activeMass(s);
  }
  if(!s.lost||(!b&&!s.drop))return;
  const left=1-s.lost;
  if(b){b.thickness*=left;b.revision++;}
  else{
   const d=s.drop,sea=sim.pondSea??sim.sea;
   if(d.poolVolume&&sea.pools){
    const dv=d.poolVolume*Math.max(0,s.lost);
    sea.pools.transit-=dv;d.poolVolume-=dv;
    const evaporated=Math.min(dv,(s.evaporated??0)/s.material.density);
    sea.pools.evaporated+=evaporated;
    sea.pools.absorbed+=dv-evaporated;
   }
   d.r*=Math.cbrt(left);
   s.area=4*diskArea(d.r);
   if(d.r<1e-6){
    const i=sea.drops.indexOf(d);
    if(i>=0)sea.drops.splice(i,1);
    for(const hand of [sea,sea.parkedHand])if(hand?.held){
     hand.held=hand.held.filter(e=>e.drop!==d);
     if(!hand.held.length)hand.held=hand.grip=null;
    }
   }
  }
  s.mass=activeMass(s);s.lost=0;
 }
}
