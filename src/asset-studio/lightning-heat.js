import {updateRings} from './island-shore/timber-sections.js';
import {woodFuel,burningPatch} from './island-shore/fibre-heat.js';
import {stockFuel,stockPoint} from './island-shore/stock-heat.js';
import {Vector3} from 'three';
import {REED_TILE} from './wetland.js';
import {coastalPropsForTile,wrackSize} from './coastal-props.js';
import {AIR_CAPACITY,clamp} from './material-air.js';
import {surfaceState,activeMass,heat,addWater} from './material-reactions.js';
import {strikeCircuit,dissipateSurge,waterCircuit} from './lightning-circuit.js';

// Only material near the contact needs a thermal state. The old snapshot
// calls strike once. Live weather deposits fractions of one flash budget.
const reach=1.25, maxSites=48;
const bed=(sim,x,z)=>sim.matter.groundHeight(sim,x,z);
const water=(sim,x,z)=>sim.pondSea?.height(x,z)??-Infinity;

// Keep the thermal patch on its parcel even after a hand moves it to a
// different tile. Store only the source id so sites cannot pin render tiles.
function locateWrack(sim,tile,index,position){
 const props=sim.shore.props,p=tile.items[index],g=p.anchor;
 const size=wrackSize(g,props.ecology);
 if(!size||!g.indices.length)return 0;
 const pose=props.grainPose(g,tile,sim.shore.land,sim.sandTerrain);
 position.set(p.x+pose.dx,p.y+pose.dy+(g.shift??0),p.z+pose.dz);
 return clamp(p.r*size,.025,.8);
}

export function nearbyFuel(sim,x,z){
 const land=sim.sand.landscape,stand=sim.stand,found=[];
 const props=sim.shore?.props,live=props?.grainPose&&sim.shore.land;
 const collect=(key,p,id,r,offset,wrack)=>{
  const material=sim.materialWorld.palette.get(id);
  if(!material?.fuelEnergy||!Number.isFinite(r)||Math.hypot(p.x-x,p.z-z)>reach+r)return;
  const y=bed(sim,p.x,p.z)+offset;
  if(y<=water(sim,p.x,p.z))return;
  const env=sim.materialWorld.fire?land.environment(p.x,p.z):null;
  const soilWetness=env?env.moisture*clamp(1-offset/.6,0,1):0;
  const saltExposure=Math.max(env?.saltSpray??0,(env?.salinity??0)*clamp(1-offset,0,1));
  found.push({key,position:new Vector3(p.x,y,p.z),material,r,offset,soilWetness,wrack,saltExposure});
 };
 function plant(p){
  if(stand.active.has(p.id)||stand.parked?.get(p.id)?.records||Math.hypot(p.x-x,p.z-z)>reach+.4)return;
  const parts=stand.assets[p.variant]?.parts??[];
  // Represent exposed basal fibres with the authored stem or dry sheath.
  const burns=m=>sim.materialWorld.palette.get(m.materialId)?.fuelEnergy;
  const id=parts[0]?.stamps.find(burns)?.materialId??parts[0]?.marks?.find(burns)?.materialId;
  collect('crown/'+p.id,p,id,clamp(p.size*.25,.08,.4),.12*p.size);
 }
 for(const p of stand.planted.values())plant(p);
 const pad=reach+.8,tiles=new Set();
 const litter=p=>collect('litter/'+p.materialId+'/'+p.x+'/'+p.z,p,p.materialId,
  clamp(p.r,.035,.8),clamp(p.y-land.height(p.x,p.z),.015,.32));
 for(let i=Math.floor((x-pad)/REED_TILE);i<=Math.floor((x+pad)/REED_TILE);i++)
 for(let j=Math.floor((z-pad)/REED_TILE);j<=Math.floor((z+pad)/REED_TILE);j++){
  // Sample the same world seeds even outside the visible tiles.
  const crowns=land.crowns(i,j,stand.assets).filter(p=>stand.eligible(p));
  for(const p of crowns)plant(p);
  if(live)tiles.add(i+','+j);
  else for(const p of coastalPropsForTile(land,i,j,()=>crowns).items)litter(p);
 }
 if(live){
  sim.shore.stones?.includeSources?.(tiles,x,z,pad);
  for(const [id,edit] of props.settledEdits.nearby(x,z,pad)){
   if((edit.wrack||edit.rings||edit.fibres||edit.coral||edit.cord||edit.fuel)&&Math.hypot(edit.x-x,edit.z-z)<=pad)tiles.add(id.split(':')[0]);
  }
  for(const st of props.dynamicGroups.values())if((st.g.wrackSector||st.g.timber||st.g.blade||st.g.sections)&&
    Math.hypot(st.g.x+st.dx-x,st.g.z+st.dz-z)<=pad)tiles.add(st.key.split(':')[0]);
 }
 const pos=new Vector3();
 for(const key of tiles){
  const tile=props._loadTile(key,live,sim.sandTerrain);
  for(const [index,p] of tile.items.entries()){
   if(p.anchor?.spent)continue;
   if(p.anchor?.timber||p.anchor?.blade){
    if(index!==p.anchor.itemIndices[0]||p.y<=water(sim,p.x,p.z)||Math.hypot(p.x-x,p.z-z)>reach+p.r)continue;
    const wood=woodFuel(sim,key,tile,p.anchor,new Vector3(x,p.y,z));
    if(wood)found.push(wood);
   }else if(p.anchor?.sections){
    const q=p.anchor.grain?stockPoint(sim,tile,p,pos):p;
    if(!p.anchor.fixed&&q.y>water(sim,q.x,q.z)&&Math.hypot(q.x-x,q.z-z)<reach+p.r)
     found.push(stockFuel(sim,key,tile,index));
   }else if(p.anchor?.wrackSector){
    const r=locateWrack(sim,tile,index,pos);
    if(!r||Math.hypot(pos.x-x,pos.z-z)>reach+r)continue;
    const ground=bed(sim,pos.x,pos.z);
    if(pos.y+.44*r<ground)continue;
    // Exposed, long-stranded litter has a drier surface than fresh wash.
    // A freshly lifted wet strand retains its original water content.
    const datum=sim.pondSea?.seaLevel??0;
    const exposure=clamp((Math.min(ground,p.anchor.baseH)-datum-.14)/.42,0,1);
    const g=p.anchor;
    const wrack={key,index,exposure,mass:(g.dryMass??g.mass)*wrackSize(g,props.ecology)**3};
    if(g.fuel!=null){wrack.fuel=g.fuel;wrack.charFuel=g.charFuel;}
    collect('litter/'+key+'/'+index,pos,p.materialId,r,pos.y-ground,wrack);
   }else litter(p);
  }
 }
 return found;
}

export class LightningHeat {
 constructor(weather){this.weather=weather;this.sites=new Map();}
 seekAttachment(sim,x,z){
  // Competing upward leaders. Score the gap to the last descending step
  // above the seed point. Confirm a candidate against its real collider.
  const tip=Math.max(bed(sim,x,z),water(sim,x,z))+45;
  let best=45,target={x,z};
  for(const records of [sim.bodies,sim.chunks])for(const r of records.values()){
   if(!r.field)continue;
   for(let i=0;i<r.body.numColliders();i++){
    const c=r.body.collider(i),p=c.translation();
    const r2=(p.x-x)**2+(p.z-z)**2;
    if(r2>=best*best)continue;
    const d=c.castRay(new sim.R.Ray({x:p.x,y:tip,z:p.z},{x:0,y:-1,z:0}),best,true);
    if(!Number.isFinite(d)||d<0||r2+d*d>=best*best)continue;
    best=Math.sqrt(r2+d*d);target={x:p.x,z:p.z};
   }
  }
  return target;
 }
 survey(sim,x,z){
  sim.stand?.wakeFragments?.({x,z},0);
  const world=sim.materialWorld;
  const floor=bed(sim,x,z),sea=water(sim,x,z);
  let y=Math.max(floor,sea),direct=null;
  // Cast against the actual colliders, including objects above water.
  const ray=new sim.R.Ray({x,y:250,z},{x:0,y:-1,z:0});
  for(const records of [sim.bodies,sim.chunks])for(const r of records.values()){
   if(!r.field)continue;
   world.positionBody(r);
   for(let i=0;i<r.body.numColliders();i++){
    const t=r.body.collider(i).castRay(ray,250-y,true);
    if(!Number.isFinite(t)||t<0||t>=250-y)continue;
    const hit=new Vector3(x,250-t,z);
    const sites=r.field.mapping[i]??r.field.sites;
    if(!sites.length)continue;
    direct=sites.reduce((a,b)=>a.position.distanceToSquared(hit)<b.position.distanceToSquared(hit)?a:b);
    y=hit.y;
   }
  }
  const fuel=direct||sea>=floor?[]:nearbyFuel(sim,x,z);
  for(const p of fuel)if(Math.hypot(x-p.position.x,z-p.position.z)<p.r)y=Math.max(y,p.position.y);
  return {y,direct,fuel,floor,sea};
 }
 deposit(sim,bolt,joules,action,peak){
  // Thermal coupling saturates at the scale of the exposed surface layer.
  const gain=Math.min(1.35,Math.sqrt(bolt.budget/1.65e6));
  this.strike(sim,bolt.x,bolt.z,gain*joules/bolt.budget,{bolt,joules,action,peak});
 }
 strike(sim,x,z,intensity,pulse=null){
  const world=sim.materialWorld,land=sim.sand.landscape;
  const {y,direct,fuel,floor,sea}=this.survey(sim,x,z);
  const point=new Vector3(x,y,z);
  const air=world.air.at(point);
  if(pulse){
   // Near-channel, one cubic metre air cells. Keep the larger unresolved
   // atmospheric and ocean reservoirs outside the island's sparse air grid.
   const {bolt,joules}=pulse;
   const streamer=bolt.segments[bolt.trunk-1].a;
   for(const [height,weight] of [[0,.34],[1,.10],[2,.06]]){
    const cell=height?world.air.at(point.clone().lerp(streamer,Math.min(1,height/Math.max(.1,streamer.y-y)))):air;
    if(cell){cell.heat+=weight*joules;bolt.airJ+=weight*joules;}
   }
  }else if(air)air.heat+=AIR_CAPACITY*1450*intensity;
  if(!direct&&sea>=floor){
   if(pulse){
    const {bolt,joules,action,peak}=pulse;
    if(!bolt.splashed){
     sim.pondSea.splash?.(x,z,Math.min(1.6,Math.sqrt(joules/1e6)));
     bolt.splashed=true;
    }
    const circuit=waterCircuit(world.edges,point,sim.pondSea,world.palette.get('brine')?.electricalConductivity);
    bolt.electricalJ+=dissipateSurge(circuit,action,peak,.22*joules,bolt.id);
    bolt.pathSites=Math.max(bolt.pathSites??0,circuit.sites.length);
   }
   return y;
  }
  const targets=[];
  const add=(s,d)=>{
   if(d>=reach)return;
   const {x:sx,z:sz}=s.position;
   const soil=land.environment(sx,sz).moisture;
   const exposed=clamp(1-Math.max(0,s.position.y-bed(sim,sx,sz))/.6,0,1);
   const wet=Math.max(s.material.fuelEnergy?this.weather.fuelWetness:this.weather.surfaceWetness,soil*exposed);
   // Account for water already on the surface once. The reaction solver
   // must pay its latent heat before this site can reach ignition.
   const mass=activeMass(s);
   if(!pulse||!pulse.bolt.wetted.has(s)){
    addWater(s,Math.max(0,wet*mass*.4-s.water));
    pulse?.bolt.wetted.add(s);
   }
   const dose=Math.min(7.2e5*mass,3.15e6*s.area)*intensity*Math.exp(-4*d*d);
   targets.push({s,dose});
  };
  const source=direct??world.ground(sim,x,z,true,true);
  if(source)add(source,0);
  for(const records of [sim.bodies,sim.chunks])for(const r of records.values())
   for(const s of r.field?.sites??[])if(s!==direct&&s.position.y>water(sim,s.position.x,s.position.z))add(s,s.position.distanceTo(point));
  for(const p of fuel){
   const d=Math.max(0,p.position.distanceTo(point)-p.r);
   if(d>=reach)continue;
   let s=this.sites.get(p.key);
   if(!s){
    if(this.sites.size>=maxSites&&!world.fire){
     const cold=[...this.sites.values()].find(a=>!a.burning&&a.t<400);
     if(!cold)continue;
     this.sites.delete(cold.key);
    }
    if(world.fire){
     s=world.fire.admit(p);
     if(!s)continue;
    }else{
     s=surfaceState(p.material,p.key,p.position,Math.PI*p.r*p.r);
     s.radius=p.r;s.offset=p.offset;this.sites.set(p.key,s);
    }
   }
   add(s,d);
  }
  const total=targets.reduce((sum,a)=>sum+a.dose,0);
  let cap=4e6*intensity;
  if(pulse){
   const {bolt,joules,action,peak}=pulse;
   let surge=0;
   if(source){
    const contacts=source.record&&!world.nodes.includes(source)
     ?source.record.field.pairs.map(([a,b,area])=>({a,b,area})):world.edges;
    const circuit=strikeCircuit(source,contacts,this.weather.surfaceWetness);
    surge=dissipateSurge(circuit,action,peak,.22*joules,bolt.id);
    bolt.electricalJ+=surge;
    bolt.pathSites=Math.max(bolt.pathSites??0,circuit.sites.length);
    world.version++;
   }
   cap=.5*joules-surge;
  }
  const scale=total>0?Math.min(1,cap/total):0;
  for(const {s,dose} of targets){
   const before=s.h;
   heat(s,dose*scale);
   if(pulse)pulse.bolt.heatJ+=activeMass(s)*(s.h-before);
  }
  return y;
 }
 update(sim,nodes,dt){
  if(sim.shore?.props&&sim.materialWorld?.fire)updateRings(sim);
  for(const s of this.sites.values()){
   if(s.stock){
    const {key,index}=s.stock,tile=sim.shore.props.tiles.get(key),p=tile?.items[index];
    if(p){
     if(s.stock.timber)burningPatch(s,tile,p.anchor);
     else stockPoint(sim,tile,p,s.position);
     s.offset=s.position.y-bed(sim,s.position.x,s.position.z);
    }
   }
   if(s.wrack){
    const {key,index}=s.wrack,tile=sim.shore.props.tiles.get(key);
    if(tile){
     s.radius=locateWrack(sim,tile,index,s.position);
     s.offset=s.position.y-bed(sim,s.position.x,s.position.z);
    }
   }
   const {x,z}=s.position;
   s.position.y=bed(sim,x,z)+s.offset;
   s.submerged=s.position.y<=water(sim,x,z);
   nodes.push(s);
  }
  for(const s of nodes){
   if(!s.material.fuelEnergy||s.t<350&&!s.sparkJ&&!s.wrack&&!s.stock)continue;
   const {x,y,z}=s.position;
   if(y<=water(sim,x,z)){
    addWater(s,s.area*2);
    heat(s,(sim.materialWorld.air.temperature-s.t)*activeMass(s)*s.material.heatCapacity);
   }else if(this.weather.rainRateMmHr>0){
    addWater(s,s.area*this.weather.rainRateMmHr*dt/3600);
   }
  }
 }
}
