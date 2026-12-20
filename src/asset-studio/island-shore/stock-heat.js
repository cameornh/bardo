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

// Store the section index rather than a reference to a streamed tile.
export function stockFuel(sim,key,tile,index){
 const p=tile.items[index],g=p.anchor,material=sim.materialWorld.palette.get(p.materialId);
 const position=new Vector3(p.x,p.y,p.z),ground=sim.matter.groundHeight(sim,p.x,p.z);
 const k=g.sections.find(k=>k.index===index);
 return {key:'stock/'+key+'/'+index,position,material,r:p.r,offset:p.y-ground,
  stock:{key,index,group:g.id,mass:k.mass,area:k.area,shed:g.coral?.shed,fuel:k.fuel??1,charFuel:k.charFuel??0}};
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
export function wear(tile,g,k,fuel,charFuel){
 const was=k.fuel??1;
 g.mass=Math.max(0,g.mass+(fuel-was)*k.mass);
 k.fuel=fuel;k.charFuel=charFuel;
 const band=Math.ceil(100*fuel),char=Math.round(15*Math.min(1,(1-fuel)*2+charFuel));
 const spent=fuel<.0001;
 if(band===k.band&&char===k.char&&spent===k.spent)return false;
 k.spent=spent;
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

// Partition the existing geometry at a consumed joint. Item indices stay
// stable so the thermal history follows the falling pieces. The same cut
// replays on the unposed tile before the movement journal is restored.
export function splitStock(tile,{group,joint,cut=false},props,key){
 const g=tile.groups[group],st=g.manual;
 const children=g.sections.filter(k=>cut?k.id===joint:k.parent===joint);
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
  const coral={...g.coral,sections,attached:false,shed:g.coral.shed||!cut};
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
  edits.push({stockCut:{group,joint,cut}});props.cuts.set(key,edits);
 }
 return detached;
}

export function finishStock(sim,s,dt){
 const {key,index}=s.stock,props=sim.shore.props;
 const tile=props.tiles.get(key),g=tile?.items[index]?.anchor;
 if(!g?.sections)return;
 const group=s.stock.group=g.id;
 const c=g.coral,k=g.sections.find(k=>k.index===index);
 if(c&&!c.shed&&!s.submerged&&(s.water<.055*s.mass||s.t>355||s.burning)){
  if(c.lastLoss!==sim.time){
   c.lastLoss=sim.time;
   c.loss=Math.min(1,(c.loss??0)+dt*(s.burning?1.5:.52));
   c.shed=c.loss>=1;
   props.signature=undefined;
  }
 }
 s.stock.shed=c?.shed;
 if(s.fuel<1&&wear(tile,g,k,s.fuel,s.charFuel)){
  props.signature=undefined;
  if(!g.manual)props._activateGroup(key,tile,g).sleeping=true;
  if(g.cord||k.parent<0)g.manual.sleeping=false;
  if(k.spent&&g.shaft)splitStock(tile,{group,joint:k.id},props,key);
 }
 const id=key+':'+group;
 if(!props.settledEdits.has(id)&&g.manual&&!c?.attached)props._savePose(g.manual);
 const edit=props.settledEdits.get(id);
 if(edit){
  if(c){edit.shed=c.shed;edit.loss=c.loss;}
  if(s.fuel<1)(edit.fuel??=[])[k.id]=[k.fuel,k.charFuel];
 }
}
