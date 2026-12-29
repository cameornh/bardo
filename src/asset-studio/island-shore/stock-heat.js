import {bindWalls} from './case-contact.js';
import {layerFails} from '../thermal-strength.js';
import {noteColony} from './reef-feeding.js';
import {patchLoads} from '../particle-heat.js';
import {shortenRow} from './cut-span.js';
import {Vector3} from 'three';

export function nearestFuel(tile,g,hit){
 let best=Infinity,index;
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  if(e.spent||e.polyp)continue;
  const d=hit?Math.hypot(hit.x-e.cx,hit.y-e.cy,hit.z-e.cz):0;
  if(d<best){best=d;index=g.sections.find(k=>k.id===e.section).index;}
 }
 return index;
}

// Released stock can still be aloft or moving with the water. The
// anchor records the hand displacement but not the subsequent drift.
export function stockPoint(sim,tile,p,out=new Vector3()){
 const g=p.anchor;
 if(!g.grain)return out.set(p.x,p.y+(g.shift??0),p.z);
 // The render bed's triangle correction (g.shift) varies with the view.
 // Use the physical floor and the same rotation pivot as the contacts.
 const pose=sim.shore.props.grainPose(g,tile,sim.shore.land,sim.sandTerrain);
 const pivot=tile.ellipsoids[g.indices[0]];
 out.set(p.x,p.y,p.z);
 if(pose.rotation){
  out.x-=pivot.cx;out.y-=pivot.cy;out.z-=pivot.cz;
  out.applyQuaternion(pose.rotation);
  out.x+=pivot.cx;out.y+=pivot.cy;out.z+=pivot.cz;
 }else if(!g.manual){
  out.y+=sim.matter.groundHeight(sim,p.x,p.z)-g.baseH;
 }
 out.x+=pose.dx;out.y+=pose.dy;out.z+=pose.dz;
 return out;
}

// Store the section index rather than a reference to a streamed tile.
export function stockFuel(sim,key,tile,index){
 const p=tile.items[index],g=p.anchor,material=sim.materialWorld.palette.get(p.materialId);
 const position=g.grain?stockPoint(sim,tile,p):new Vector3(p.x,p.y,p.z);
 const ground=sim.matter.groundHeight(sim,position.x,position.z);
 const k=g.sections.find(k=>k.index===index);
 // Lateral area of a strand with known gauge, including curved stock.
 const area=k.area??(g.cord?.radius?2*k.mass/(material.density*g.cord.radius):undefined);
 return {key:'stock/'+key+'/'+index,position,material,r:p.r,offset:position.y-ground,
  stock:{key,index,group:g.id,mass:k.mass,area,moisture:k.moisture,fuel:k.fuel??1,charFuel:k.charFuel??0}};
}

export function admitStock(sim,key,tile,g,chosen){
 const fire=sim.materialWorld?.fire;
 if(!fire)return;
 let selected;
 for(const k of g.sections){
  if(k.fuel===0)continue;
  const s=fire.admit(stockFuel(sim,key,tile,k.index));
  if(k.index===chosen)selected=s;
 }
 return selected;
}

export function linkStock(s,tile,sites,link){
 const g=tile.items[s.stock.index]?.anchor;
 if(!g?.sections)return;
 const k=g.sections.find(k=>k.index===s.stock.index);
 if(k.parent<0||!s.fuel)return;
 if(g.cord?.cuts?.some(i=>tile.ellipsoids[g.indices[i]].section===k.id))return;
 const parent=sites.get('stock/'+s.stock.key+'/'+g.sections.find(p=>p.id===k.parent).index);
 if(parent?.fuel)link(s,parent,Math.min(s.area,parent.area)*.42);
}

// Remove cross-sectional material in proportion to consumed dry mass.
// Apply to both the displayed and reference splats so picking, movement
// and reloading all see the same surviving shell of fuel.
export function wear(tile,g,k,fuel,charFuel,shed=false,moisture){
 if(moisture!=null)k.moisture=moisture;
 if(shed)releaseLayer(tile,g,k);
 const was=k.fuel??1;
 const loss=(was-fuel)*k.mass;
 g.mass=Math.max(0,g.mass-loss);
 if(g.cord||g.walls)for(const h of g.manual?.handles??[]){
  if(h.grip.mass!=null)h.grip.mass=Math.max(.001,h.grip.mass-loss);
 }
 k.fuel=fuel;k.charFuel=charFuel;
 const band=Math.ceil(100*fuel),char=Math.round(15*Math.min(1,(1-fuel)*2+charFuel));
 const spent=fuel<.0001;
 // Mobile cords and hollow bodies also use the residual section for
 // mass and contact. Colour bands alone cannot describe lost material.
 if(band===k.band&&char===k.char&&spent===k.spent&&(!(g.cord||g.walls)||fuel===was))return false;
 k.spent=spent;
 if(g.walls){
  g.spent=g.sections.every(part=>part.spent);
  if(g.load)g.load.projection=null;
 }
 k.band=band;k.char=char;
 const scale=Math.sqrt(fuel);
 for(const [j,i] of g.indices.entries()){
  const e=tile.ellipsoids[i];
  if(e.section!==k.id)continue;
  e.spent=spent;e.char=char;
  const factor=scale/(e.remaining??1);
  e.remaining=scale;
  if(e.polyp||e.spent)continue;
  for(const row of [e,g.manual?.origEllipsoids[j]?.vals])if(row){
   for(const a of ['bx','by','bz','nx','ny','nz'])row[a]*=factor;
  }
 }
 return true;
}

const center=e=>new Vector3(e.cx,e.cy,e.cz);
const lengthAxis=e=>new Vector3(e.ax,e.ay,e.az);
export function spanExtent(tile,g,k){
 const index=k.lobes[0],row=g.manual?.origEllipsoids.find(o=>o.idx===index)?.vals??tile.ellipsoids[index];
 return center(row).distanceTo(new Vector3(...k.origin))/lengthAxis(row).length();
}

// Insert a material boundary at the physical stroke. Move the terminal
// tissue and all outgoing branches with the distal interval. Keep stable
// ids for earlier heat, grips and replay events.
function divideSpan(tile,g,k,t,props,key){
 const slot=k.lobes[0],e=tile.ellipsoids[slot],st=g.manual;
 const extent=spanExtent(tile,g,k);
 const left=row=>shortenRow(row,0,t,extent),right=row=>shortenRow(row,t,1,extent);
 const id=1+Math.max(...g.sections.map(s=>s.id));
 const o=st?.origEllipsoids.find(p=>p.idx===slot);
 const rest=o?.vals??e,proximal=left(rest),distal=right(rest);
 const origin=center(distal).addScaledVector(lengthAxis(distal),-extent).toArray();
 const tail=tile.ellipsoids.push({...right(e),section:id})-1;
 tile.ellipsoids[slot]=left(e);
 g.indices.splice(g.indices.indexOf(slot)+1,0,tail);
 for(const i of g.indices){
  const p=tile.ellipsoids[i];
  if(p.section===k.id&&p.polyp)p.section=id;
 }
 const child={...k,id,origin,lobes:[tail],parent:k.id,index:tile.items.length,mass:k.mass*(1-t),area:k.area*(1-t)};
 k.mass*=t;k.area*=t;k.mouth=false;
 for(const j of g.sections)if(j.parent===k.id)j.parent=id;
 g.sections.splice(g.sections.indexOf(k)+1,0,child);
 const item=tile.items[k.index];
 const point=(e,k)=>({x:e.cx,y:e.cy,z:e.cz,r:Math.sqrt(k.area/Math.PI)});
 tile.items.push({...item,...point(tile.ellipsoids[tail],child)});
 Object.assign(item,point(tile.ellipsoids[slot],k));
 g.itemIndices.push(child.index);
 if(st){
  o.vals=proximal;
  st.origEllipsoids.splice(st.origEllipsoids.indexOf(o)+1,0,{idx:tail,vals:distal});
  Object.assign(st.origItems.find(o=>o.idx===k.index),point(proximal,k));
  st.origItems.push({idx:child.index,...point(distal,child)});
 }
 const sites=props?.view.activePhysics?.materialWorld?.lightning?.sites;
 const old=sites?.get('stock/'+key+'/'+k.index);
 if(old){
  const next={...old,key:'stock/'+key+'/'+child.index,stock:{...old.stock,index:child.index}};
  for(const field of ['water','bulkWater','mass','area',...patchLoads])if(old[field]!=null){
   next[field]=old[field]*(1-t);old[field]*=t;
  }
  for(const [site,part] of [[old,k],[next,child]]){
   site.position=center(tile.ellipsoids[part.lobes[0]]);
   site.radius=tile.items[part.index].r;
   Object.assign(site.stock,{mass:part.mass,area:part.area});
  }
  sites.set(next.key,next);
 }
 return id;
}

// Partition the existing geometry at a consumed joint. Item indices stay
// stable so the thermal history follows the falling pieces. The same cut
// replays on the unposed tile before the movement journal is restored.
export function splitStock(tile,{group,joint,cut=false,fraction},props,key){
 const g=tile.groups[group],st=g.manual;
 const at=fraction==null?joint:divideSpan(tile,g,g.sections.find(k=>k.id===joint),fraction,props,key);
 const children=g.sections.filter(k=>cut?k.id===at:k.parent===joint);
 let detached;
 for(const root of children){
  const ids=new Set([root.id]);
  for(const k of g.sections)if(ids.has(k.parent))ids.add(k.id);
  const sections=g.sections.filter(k=>ids.has(k.id));
  root.parent=-1;
  g.sections=g.coral.sections=g.sections.filter(k=>!ids.has(k.id));
  const indices=g.indices.filter(i=>ids.has(tile.ellipsoids[i].section));
  g.indices=g.indices.filter(i=>!ids.has(tile.ellipsoids[i].section));
  const itemIndices=sections.map(k=>k.index);
  g.itemIndices=g.itemIndices.filter(i=>!itemIndices.includes(i));
  const mass=sections.reduce((s,k)=>s+k.mass*(k.fuel??1),0);
  g.mass=Math.max(0,g.mass-mass);
  const i=root.lobes[0],e=tile.ellipsoids[i],o=st?.origEllipsoids.find(a=>a.idx===i).vals??e;
  const start=root.origin?new Vector3(...root.origin):new Vector3(o.cx-.63*o.ax,o.cy-.63*o.ay,o.cz-.63*o.az);
  const axis=new Vector3(o.ax,o.ay,o.az),length=2*start.distanceTo(new Vector3(o.cx,o.cy,o.cz));
  const shaft={axis:axis.normalize().toArray(),length,r:Math.hypot(o.nx,o.ny,o.nz)/(e.remaining||1)};
  const coral={...g.coral,sections,attached:false,shed:g.coral.shed||!sections.some(k=>k.mouth&&!k.shed)};
  const child={id:tile.groups.length,x:start.x,z:start.z,baseH:start.y,
   r:0,mass,fixed:false,indices,itemIndices,sections,shaft,coral};
  tile.groups.push(child);
  for(const j of indices){
   const row=tile.ellipsoids[j];
   row.anchor=child;
   const p=st?.origEllipsoids.find(a=>a.idx===j).vals??row;
   child.r=Math.max(child.r,Math.hypot(p.cx-start.x,p.cy-start.y,p.cz-start.z)+row.boundR);
   if(!row.polyp)row.benthic=null;
  }
  detached=child;
  for(const j of itemIndices)tile.items[j].anchor=child;
  if(!props)continue;
  const part=props._activateGroup(key,tile,child);
  for(const k of ['pitch','roll','yaw','vx','vy','vz'])part[k]=st[k];
  const t=.5*length/Math.hypot(o.ax,o.ay,o.az);
  part.dx=e.cx-t*e.ax-child.x;
  part.dy=e.cy-t*e.ay-child.baseH;
  part.dz=e.cz-t*e.az-child.z;
  part.origEllipsoids=st.origEllipsoids.filter(a=>indices.includes(a.idx));
  part.origItems=st.origItems.filter(a=>itemIndices.includes(a.idx));
  st.origEllipsoids=st.origEllipsoids.filter(a=>!indices.includes(a.idx));
  st.origItems=st.origItems.filter(a=>!itemIndices.includes(a.idx));
  st.bodyState=null;st.sleeping=false;
  props._savePose(part);
 }
 if(children.length&&props){
  props._savePose(st);
  const edits=props.cuts.get(key)??[];
  edits.push({stockCut:{group,joint,cut,fraction}});props.cuts.set(key,edits);
 }
 return detached;
}

function releaseLayer(tile,g,k){
 if(k.shed)return;
 k.shed=true;
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  if(e.section===k.id&&e.polyp)e.severed=true;
 }
 if(g.coral)g.coral.shed=!g.sections.some(p=>p.mouth&&!p.shed);
}

export function finishStock(sim,s){
 const {key,index}=s.stock,props=sim.shore.props;
 const tile=props.tiles.get(key),g=tile?.items[index]?.anchor;
 if(!g?.sections)return;
 const group=s.stock.group=g.id;
 const c=g.coral,k=g.sections.find(k=>k.index===index);
 if(k.mouth&&!k.shed&&!c?.shed&&layerFails(s.material,s)){
  releaseLayer(tile,g,k);
  if(!g.manual)props._activateGroup(key,tile,g).sleeping=true;
  if(c?.attached)noteColony(props,g);
  props.signature=undefined;
 }
 k.moisture=s.water/s.mass;
 const changed=s.fuel<1&&wear(tile,g,k,s.fuel,s.charFuel);
 const body=g.walls&&sim.shore.stones?.body(g);
 if(body&&changed){bindWalls(body,g);body.revision++;}
 if(changed){
  props.signature=undefined;
  if(!g.manual)props._activateGroup(key,tile,g).sleeping=true;
  if(!g.grain&&(g.cord||k.parent<0))g.manual.sleeping=false;
  if(k.spent&&g.shaft)splitStock(tile,{group,joint:k.id},props,key);
 }
 const id=key+':'+group;
 if(!props.settledEdits.has(id)&&g.manual&&(!c?.attached||k.shed||s.fuel<1))props._savePose(g.manual);
 const edit=props.settledEdits.get(id);
 if(edit){
  if(c){edit.shed=c.shed;edit.loss=c.loss;}
  const row=(edit.fuel??=[])[k.id]??=[];
  row[0]=k.fuel??1;row[1]=k.charFuel??0;row[2]=k.shed;row[3]=k.moisture;
 }
}
