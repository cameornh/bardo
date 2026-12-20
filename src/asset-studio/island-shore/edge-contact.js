// Live beach only. Geometric ridges and target motion define the sweep.
// Each target spends work at its own fibres, joints or cohesive interfaces.
import {Vector3} from 'three';
import {REED_TILE} from '../wetland.js';
import {severBonds} from '../fracture.js';
import {mineralEdges,contactStroke,scoreCut} from './cutting.js';
import {hullEdges,poseEdges} from './hull-edges.js';
import {closeSweeps} from './work-balance.js';
import {rigidEndpoint} from './contact-work.js';
import {sampleTargets,stoneEndpoint,edgeFrame,inTargetFrame,elementSweeps,withinSweep} from './edge-motion.js';
import {edgeFailure} from './edge-load.js';
import {splitStone} from './rock-fracture.js';
import {sliceFibres} from './strand-pull.js';
import {cutSheet} from './sheet-cut.js';
import {cutSolid} from './solid-cut.js';
import {cutBlade} from './blade-cut.js';
import {cutRod} from './cut-span.js';
import {cutCord,drawCord} from './stock-contact.js';
import {soundFraction} from '../thermal-strength.js';
import {splitStock,spanExtent} from './stock-heat.js';

const vec=(...p)=>new Vector3(...p);
const axis=(e,k)=>vec(e[k+'x'],e[k+'y'],e[k+'z']);
const endpoint=(p,v,d)=>p.clone().addScaledVector(v,d);

function hitSpan(sweeps,a,b,r,target,material,left){
 const hit=contactStroke(sweeps,a,b,r);
 if(hit)return scoreSpan(hit,a,b,r,target,material,left);
}
function scoreSpan(hit,a,b,r,target,material,left){
 const grain=b.clone().sub(a).normalize();
 hit.u=hit.q.clone().sub(a).dot(grain);
 if(!scoreCut(hit,target,grain,r,material,left))return;
 return {hit,grain};
}

export function strikeProp(shore,sweeps,key,tile,g){
 const {props,sim}=shore;
 // Unvisited stock is still a possible receiver. Wake it lazily, on
 // the first real intersection, and let the ground take vertical load.
 let target=g.manual;
 if(!target&&sweeps.frame&&g.mass>0&&!g.fixed&&!g.cord){
  target={g,activate(){
   if(g.manual)return g.manual;
   const st=props._activateGroup(key,tile,g);
   const floor=sim.matter?.groundHeight?.(sim,g.x+st.dx,g.z+st.dz);
   st.supported=g.baseH+st.dy<=floor+.002;
   return st;
  }};
 }
 let rod=g.cord&&g.manual?.line?.rod;
 if(!g.cord)sweeps=inTargetFrame(sweeps,target);
 if(!rod&&!sweeps.length)return false;
 const material=sim.materialWorld?.palette.get(tile.items[g.itemIndices[0]]?.materialId);
 const wash=g.manual?.swashHeld??(g.wrackSector&&props.grainPose(g,tile,shore.land,sim.sandTerrain));
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  if(e.polyp||e.spent||e.severed)continue;
  const p=axis(e,'c'),d=axis(e,'a');
  if(wash)p.add(vec(wash.dx,wash.dy,wash.dz));
  p.y+=g.shift??0;
  const r=Math.max(.001,g.cord?.radius??Math.min(axis(e,'b').length(),axis(e,'n').length()));
  const k=g.sections?.find(k=>k.id===e.section);
  const scale=g.cord?.radius ? .5/.73 : k?.origin?spanExtent(tile,g,k):1;
  const a=endpoint(p,d,-scale),b=endpoint(p,d,scale);
  // Materialize a dormant winding only once a ridge reaches a link.
  if(g.cord&&!rod&&sweeps.frame){
   if(!contactStroke(sweeps,a,b,r))continue;
   const st=props._activateGroup(key,tile,g);
   drawCord(st);
   rod=st.line.rod;
  }
  const index=rod?g.indices.indexOf(i):0;
  const strokes=rod?elementSweeps(sweeps,rod,[index,index+1],[a,b],rod.edges[index]):sweeps;
  const contact=contactStroke(strokes,a,b,r);
  if(!contact)continue;
  const sites=sim.materialWorld?.lightning?.sites;
  const site=sites?.get(k?'stock/'+key+'/'+k.index:e.band!=null?
   'wood/'+key+'/'+g.itemIndices[0]+'/'+e.band:'litter/'+key+'/'+g.itemIndices[0]);
  const left=e.left??k?.fuel??g.fuel??1;
  const strength=material?soundFraction(material,site??k??{fuel:left,charFuel:e.coal??g.charFuel},left):1;
  const result=scoreSpan(contact,a,b,r,e,material,strength);
  if(!result)continue;
  const {hit,grain}=result,st=props._activateGroup(key,tile,g);
  if(g.cord){
   drawCord(st);
   const index=g.indices.indexOf(i);
   cutCord(st,index,.5+hit.q.clone().sub(p).dot(d)*.73/d.lengthSq(),props,key,hit.sweep.balance);
   st.sleeping=false;
   props._savePose(st);props.signature=undefined;
   return true;
  }
  if(g.coral){
   const fraction=Math.min(.99,Math.max(.01,hit.u/(2*scale*d.length())));
   splitStock(tile,{group:g.id,joint:k.id,cut:true,fraction},props,key);
   props.signature=undefined;return true;
  }
  // Axial strokes open a radial split. A transverse chop breaks fibres
  // across the shank at the point of contact.
  const rip=Math.abs(grain.dot(hit.stroke.clone().normalize()))>.76;
  const dir=rip?hit.sweep.e.normal.clone().projectOnPlane(grain).normalize():grain;
  if(!rip){
   const edge=hit.sweep.e;
   const plane=edge.b.clone().sub(edge.a).cross(hit.stroke).normalize();
   if(Math.abs(plane.dot(grain))>.38)dir.copy(plane);
  }
  if(dir.lengthSq()<.9)continue;
  if(wash||g.shift)st.swashHeld={dx:wash?.dx??0,dy:(wash?.dy??0)+(g.shift??0),dz:wash?.dz??0};
  if(sliceFibres(props,st,hit.q,dir,rip))return true;
 }
 return false;
}

function looseStock(shore,sweeps,p,reach){
 const {props,land,sim}=shore,tiles=new Set(),pad=reach+2.6;
 if(!sweeps.length){
  for(const st of props.dynamicGroups.values()){
   const pose=shore.edgePoses.get(st);
   if(!(pose?.old||pose?.changed)||st.g.spent)continue;
   if(Math.hypot(p.x-st.g.x-st.dx,p.z-st.g.z-st.dz)>reach+st.g.r)continue;
   if(strikeProp(shore,sweeps,st.key.split(':')[0],st.tile,st.g))return true;
  }
  return false;
 }
 for(let i=Math.floor((p.x-pad)/REED_TILE);i<=Math.floor((p.x+pad)/REED_TILE);i++)
 for(let j=Math.floor((p.z-pad)/REED_TILE);j<=Math.floor((p.z+pad)/REED_TILE);j++)tiles.add(i+','+j);
 // A carried log or a loose end may be far from its birth tile.
 for(const st of props.dynamicGroups.values())if(Math.hypot(p.x-st.g.x-st.dx,p.z-st.g.z-st.dz)<reach+st.g.r)
  tiles.add(st.key.split(':')[0]);
 for(const key of tiles){
  const tile=props._loadTile(key,land,sim.sandTerrain);
  for(const g of tile.groups){
   if(g.spent||!(g.timber||g.blade||g.wrackSector||g.cord||g.coral))continue;
   if(Math.hypot(g.x+(g.manual?.dx??0)-p.x,g.z+(g.manual?.dz??0)-p.z)>reach+g.r+(g.wrackSector?7:0))continue;
   if(strikeProp(shore,sweeps,key,tile,g))return true;
  }
 }
 return false;
}

export function cutRigid(sim,sweeps,p,reach){
 // A stationary edge can meet an active body without waking the whole stand.
 if(sweeps.length)sim.stand?.around(p,reach);
 for(const r of sim.stand?.records.values()??[]){
  if(vec().copy(r.body.translation()).distanceToSquared(p)>(reach+(r.probeRadius??5)+2)**2)continue;
  if(cutBlade(sim,inTargetFrame(sweeps,r),r,p,reach))return true;
 }
 if(sim.shore){
  for(const r of sim.bodies.values()){
   if(!r.cutFactory||!r.field?.shapes)continue;
   const center=r.probeCenter.clone().applyQuaternion(r.body.rotation()).add(r.body.translation());
   if(center.distanceToSquared(p)>(reach+r.probeRadius)**2)continue;
   if(cutSolid(sim,r,inTargetFrame(sweeps,r)))return true;
  }
  return false;
 }
 for(const links of [sim.joints,sim.internalLinks])for(const l of links??[]){
  const r=l.child;
  if(l.severed||!r.field?.shapes)continue;
  const body=r.body,base=vec().copy(body.translation()),rotation=body.rotation();
  if(base.distanceToSquared(p)>(reach+(r.probeRadius??5))**2)continue;
  for(const shape of r.field.shapes){
   const center=vec(...shape.center).multiply(r.scale).applyQuaternion(rotation).add(base);
   const half=vec(...(shape.half??[shape.radius,shape.radius+(shape.halfHeight??0),shape.radius])).multiply(r.scale);
   const sizes=half.toArray(),long=sizes.indexOf(Math.max(...sizes)),length=sizes[long];
   const d=vec().setComponent(long,length).applyQuaternion(rotation);
   const radius=Math.max(.001,Math.min(...sizes));
   const material=sim.materialWorld.palette.get(shape.materialId);
   if(hitSpan(sweeps,endpoint(center,d,-1),endpoint(center,d,1),radius,l,material,r.materialStrength)){
    // Let the regular joint release path handle supports and collision masks.
    l.severed=true;body.wakeUp();return true;
   }
  }
 }
 for(const structure of sim.structures??[])for(const r of structure.bodies){
  const pos=r.body.translation(),q=r.body.rotation();
  if(vec().copy(pos).distanceToSquared(p)>(reach+(r.probeRadius??5))**2)continue;
  const grid=structure.grid,point=i=>vec(...grid.nodes[i].center).multiply(r.scale).applyQuaternion(q).add(pos);
  const broken=[];
  for(const bond of grid.bonds){
   if(bond.broken||structure.owners[bond.a]!==r||structure.owners[bond.b]!==r)continue;
   // The grid already knows which local faces run along the fibre or
   // lamination. Use its effective interface strength and material axes.
   const radius=Math.sqrt(bond.area/Math.PI);
   const hit=contactStroke(sweeps,point(bond.a),point(bond.b),radius);
   if(!hit)continue;
   const m=grid.nodes[bond.a].material;
   const grain=vec(1,0,0).applyQuaternion(q);
   if(scoreCut(hit,bond,grain,radius,{...m,tensileStrength:bond.strength},r.materialStrength))broken.push(bond);
  }
  if(broken.length){severBonds(sim,r,broken);return true;}
 }
 return false;
}

export function cutFlexible(sim,sweeps){
 for(const rod of sim.paintedHinges?.rodWorld?.rods??[]){
  if(!withinSweep(sweeps,rod))continue;
  for(let i=rod.edges.length-1;i>=0;i--){
   const e=rod.edges[i];
   if(e.cut)continue;
   const strokes=elementSweeps(sweeps,rod,[i,i+1],[rod.p[i],rod.p[i+1]],e);
   const cut=hitSpan(strokes,rod.p[i],rod.p[i+1],e.r,e,rod.material);
   if(cut)cutRod(rod,i,cut.hit.u/rod.p[i].distanceTo(rod.p[i+1]),cut.hit.sweep.balance);
  }
 }
 for(const body of sim.fabrics?.objects.keys()??[]){
  if(!withinSweep(sweeps,body))continue;
  if(body.cutMesh){cutSheet(sim.fabrics,body,sweeps);continue;}
  const point=i=>vec().fromArray(body.positions,3*i);
  const radius=body.fibreRadius??.0015;
  for(const link of body.links){
   if(link.broken)continue;
   const a=point(link.a),b=point(link.b);
   const strokes=elementSweeps(sweeps,body,[link.a,link.b],[a,b],link);
   if(!hitSpan(strokes,a,b,radius,link,body.cutMaterial))continue;
   link.broken=true;body.broken++;body.contactSleeping=false;
   const touches=ids=>ids.includes(link.a)&&ids.includes(link.b);
   for(const bend of body.bends)if(touches([bend.a,bend.b,bend.c]))bend.broken=true;
   body.angles=body.angles.filter(a=>!touches([a.a,a.b,a.c]));
   body.rods=body.rods.filter(a=>!touches(a.nodes));
   const surface=sim.fabrics.contacts.surfaces.get(body);
   if(surface){
    if(!surface.open){
     const prior=surface.faceEnabled;
     surface.open=new Set();
     surface.faceEnabled=i=>!surface.open.has(i)&&(!prior||prior(i));
    }
    surface.faces.forEach(({triangle},i)=>{if(touches(triangle.ids))surface.open.add(i);});
   }
  }
 }
}

function resolve(shore,source,previous,edges,dt,p,r,near){
 const sweeps=edgeFrame(shore,source,previous,edges,dt);
 if(!sweeps.length&&!near)return [];
 const reach=r+(near?dt*22:Math.max(...sweeps.map(a=>a.span)));
 sweeps.frame.bounds={p,reach};
 if(!looseStock(shore,sweeps,p,reach)&&!cutRigid(shore.sim,sweeps,p,reach))cutFlexible(shore.sim,sweeps);
 return sweeps.frame.loaded;
}

export function advanceEdges(shore,dt){
 const {sim,stones,props}=shore;
 const {moving,solids}=sampleTargets(shore);
 const travel=dt*22;
 for(const pose of solids){
  const {id:r,p,r:radius,old}=pose;
  const near=moving.some(other=>other!==pose&&p.distanceToSquared(other.p)<(radius+other.r+travel)**2);
  if(!old&&!near)continue;
  const local=hullEdges(r.field.shapes,r.scale);
  if(!local.length)continue;
  const current=poseEdges(local,pose);
  const source={id:r,inverse:r.body.invMass(),endpoint:(q,n)=>rigidEndpoint(r.body,q,n)};
  resolve(shore,source,old?poseEdges(local,old):current,current,dt,p,radius,near);
 }
 for(const s of stones.local.values()){
  if(!s.stone||(!s.tile&&!s.carrier)||s.faceted===false)continue;
  const passive=!s.held&&!s.awake;
  const near=passive&&s.faceted&&moving.some(({p,r})=>
   Math.abs(p.x-s.px)<r+travel+s.radius&&Math.abs(p.z-s.pz)<r+travel+s.radius);
  if(passive&&!near){s.lastEdges=null;continue;}
  const tile=s.carrier?.tile??props._loadTile(s.tile,shore.land,sim.sandTerrain);
  const g=tile.groups[s.groupId],e=g&&tile.ellipsoids[g.indices[0]];
  s.faceted=!!e?.planes;
  if(!s.faceted)continue;
  const p=axis(e,'c'),wash=s.carrier?.swashHeld;
  if(s.held){
   if(wash)p.add(vec(wash.dx,wash.dy,wash.dz));
  }else{
   p.add(vec(s.dx,s.floor+s.lift-g.baseH-(g.manual?.dy??0)-(g.seat??0),s.dz));
  }
  const edges=mineralEdges(e,s.rotation,p),previous=s.lastEdges??(passive?edges:null);
  s.lastEdges=edges;
  if(!edges.length||previous?.length!==edges.length)continue;
  const source={id:s,inverse:s.invMass,endpoint:(q,n,v)=>stoneEndpoint(s,p,q,n,v)};
  const crossing=near||moving.some(other=>p.distanceToSquared(other.p)<(g.r+other.r+travel)**2);
  for(const sweep of resolve(shore,source,previous,edges,dt,p,g.r,crossing)){
   const material=sim.materialWorld.palette.get(s.stone);
   const failed=edgeFailure(e,s.rotation,p,sweep,material);
   if(!failed)continue;
   splitStone(shore,s,failed.normal,failed.energy,null,failed.partition,failed.book,failed.cost);
   break;
  }
 }
 closeSweeps(shore);
 shore.solvedEdges=undefined;
}
