
import {Vector3 as V} from 'three';
import {MAX_PARCELS} from '../ocean.js';
import {REED_TILE} from '../wetland.js';
import {posedLobe,displayShift} from './prop-contact.js';
import {obstacle,firstContact,waterGrid} from './water-grid.js';
import {advanceSurface,levelAt,sectionAt} from '../vessel-surface.js';
import {waterFlux} from '../vessel-water.js';
import {mixInventory,withdraw} from '../material-transfer.js';
import {phaseState,surfaceState} from '../material-reactions.js';

const sphere=4*Math.PI/3,zero=new V();
const velocity=d=>new V(d?.vx??0,d?.vy??0,d?.vz??0);
const position=g=>new V(g.x+(g.manual?.dx??0),g.baseH+(g.manual?.dy??0),g.z+(g.manual?.dz??0));
const volume=s=>s.mass*(1-s.lost)/s.material.density;
function resize(s){
 const d=s.drop;
 d.r=s.radius=Math.cbrt(volume(s)/sphere);s.area=4*Math.PI*d.r*d.r;
 Object.assign(s,phaseState(s.material,s.h));
}

// Couple support load and momentum flux to the contact. Water remains
// an ordinary liquid parcel, including for heat, evaporation and pickup.
function load(site,delta,v){
 const {g,body}=site;
 g.mass=Math.max(0,g.mass+delta);
 site.kg=Math.max(0,site.kg+delta);
 for(const h of g.manual?.handles??[])if(h.grip.mass!=null)h.grip.mass+=delta;
 if(!body||g.mass<=0||body.dormant)return;
 body.invMass=1/g.mass;
 body.relativeDensity=g.mass/((g.mass-site.kg)/g.grain.relativeDensity+site.kg*1000/site.rho);
 if(body.held)return;
 for(const a of ['x','y','z'])body['v'+a]+=(v[a]-body['v'+a])*delta/g.mass;
 body.speed=Math.hypot(body.vx,body.vz);body.revision++;
}

// A common translation preserves every column. Recheck relative pose,
// stock loss, cuts and permeability before reusing the flood.
function unchanged(a,b){
 return a.length===b.length&&a.every((s,i)=>{
  const t=b[i];
  return s.owner===t.owner&&s.permeability===t.permeability&&s.planes===t.planes&&
   s.c.distanceToSquared(t.c)<1e-18&&s.u.equals(t.u)&&s.v.equals(t.v)&&s.w.equals(t.w);
 });
}
function shapesOf(props,tile,g){
 if(!g.indices.length||g.spent||!(g.mass>0))return [];
 const sim=props.view.activePhysics,mat=sim.materialWorld.palette;
 const base=tile.items[g.itemIndices[0]]?.materialId;
 const pose=g.grain&&props.grainPose(g,tile,sim.shore.land,sim.sandTerrain);
 if(pose?.hidden)return [];
 // Match stockPoint. Only an untracked resting grain needs its initial
 // bed rise. A rolling body has already included that rise in its pose.
 const rise=pose&&!pose.rotation&&!g.manual?sim.matter.groundHeight(sim,g.x,g.z)-g.baseH:0;
 const parts=[];
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  // Carved lofts need their own interval queries. Their enclosing
  // ellipsoid would incorrectly seal the pierced parts.
  if(!e||e.spent||e.severed||e.carving||e.maxRange<0)continue;
  const s=obstacle(posedLobe(e,rise,{}),mat.get(e.materialId??base),g);
  if(s)parts.push(s);
 }
 return parts;
}

// Query physics tiles at the parcel, including stock carried from
// another tile. The render list never determines an obstacle.
function nearby(props,p,r,visit){
 const seen=new Set(),stones=props.view.sea.stones;
 function consider(g,tile,key){
  if(seen.has(g)||!g.indices?.length||g.spent||!g.mass)return;
  const b=stones?.body?.(g),reach=r+g.r,center=position(g);
  if(b&&!b.held){center.x=b.px??center.x;center.z=b.pz??center.z;}
  if(Math.abs(center.x-p.x)>reach||Math.abs(center.z-p.z)>reach)return;
  seen.add(g);visit(g,tile,key);
 }
 for(const st of props.dynamicGroups.values())consider(st.g,st.tile,st.key.split(':')[0]);
 const pad=r+.75;
 for(let j=Math.floor((p.z-pad)/REED_TILE);j<=(p.z+pad)/REED_TILE;j++)
  for(let i=Math.floor((p.x-pad)/REED_TILE);i<=(p.x+pad)/REED_TILE;i++){
   const key=i+','+j;
   const sim=props.view.activePhysics;
   const tile=props.tiles.get(key)??props._loadTile?.(key,sim.shore.land,sim.sandTerrain);
   for(const g of tile?.groups??[])consider(g,tile,key);
  }
}

function survey(site,props){
 const {g,tile}=site,solids=shapesOf(props,tile,g);
 if(!solids.length)return;
 const origin=solids[0].c.clone(),min=new V(Infinity,Infinity,Infinity),max=min.clone().negate();
 for(const {c,r} of solids){
  min.min(c.clone().sub(r));max.max(c.clone().add(r));
 }
 // Include touching pieces in the same union. A loose piece can
 // obstruct a hole, displace liquid or provide a missing wall.
 nearby(props,origin,min.distanceTo(max),(other,t)=>{
  if(other===g)return;
  for(const s of shapesOf(props,t,other)){
   if(['x','y','z'].every(a=>s.c[a]+s.r[a]>=min[a]-.004&&s.c[a]-s.r[a]<=max[a]+.004))
    solids.push(s);
  }
 });
 for(const s of solids)s.c.sub(origin);
 if(!site.grid||!unchanged(site.solids,solids)){
  site.solids=solids;
  site.grid=waterGrid(solids);
  for(const region of site.grid.regions){
   // Use the same normal-area weighted wall velocities as the solver
   // for authored solids. Neighbouring pieces may move independently.
   for(const o of region.outlets){
    const owner=o.q.floor.solid.owner;
    const body={velocityAtPoint:()=>owner===g?site.velocity:velocity(owner.manual??props.view.sea.stones?.body?.(owner))};
    region.faces.push({record:{body},normal:o.dir,point:o.point,area:site.grid.step});
   }
  }
 }
 site.origin=origin;
 return site.grid;
}

function waterAt(grid,p){
 // A nearby roof must not conduct a drop through to a lower floor.
 for(const c of grid.at(p.x,p.z))if(c.region&&p.y>=c.bottom-grid.step&&p.y<c.ceiling)return c.region;
}

function place(p){
 const {site,s,g}=p,d=s.drop;
 const fill=volume(s);
 if(p.fill!==fill||!p.section){
  p.fill=fill;p.section=p.g;
  sectionAt(p,fill);
 }
 d.x=g.center.x+site.origin.x;d.y=site.origin.y+p.level;d.z=g.center.z+site.origin.z;
 d.vx=site.velocity.x;d.vy=site.velocity.y;d.vz=site.velocity.z;
 s.position.copy(d);
}

function accept(site,g,s){
 const p={site,g,s,members:[s],kg:s.mass,fill:volume(s),surface:{x:0,z:0,dx:0,dz:0,vx:site.velocity.x,vz:site.velocity.z}};
 site.wet.add(p);site.water.contacts.set(s.drop,p);
 s.drop.flow=true;s.drop.poolVolume??=0;
 place(p);return p;
}

function save(site){
 const {g,water,tile,key}=site;
 if(!site.wet.size&&!g.manual?.water&&!site.pending?.length)return;
 const passive=!g.manual;
 const st=g.manual??water.props._activateGroup(key,tile,g);
 // Journalling a resting contact must not start a second rigid solver.
 if(passive)st.sleeping=true;
 const rows=[...site.wet].map(({s,g,surface,seep})=>{
  const {mass,h,bulkWater,water,solutes,trapped}=s;
  const {x,z,dx,dz,vx,vz}=surface??{};
  return {mass,h,bulkWater,water,trapped,solutes:solutes&&{...solutes},pooled:s.drop.poolVolume??0,
   at:g.anchor.toArray(),wave:surface&&{x,z,dx,dz,vx,vz},seep};
 });
 if(site.pending?.length)rows.push(...site.pending);
 st.water=rows.length?rows:undefined;
 water.props._savePose(st);
}

function unseat(p){
 const {site,s}=p;
 site.wet.delete(p);
 site.water.contacts.delete(s.drop);
 load(site,-p.kg,velocity(s.drop));
}

function addDrop(sea,d){
 // Splitting a parcel may not evict another finite parcel (or itself).
 if(sea.drops.length>=MAX_PARCELS)return false;
 if(sea.appendDrop)return sea.appendDrop(d);
 sea.drops.push(d);return true;
}

// An unsupported parcel simply resumes free flight. Split only when
// part still has support. Debit only after the new parcel is admitted.
function discharge(p,amount,point,v){
 const {site,s}=p,{water}=site,{sea,sim}=water;
 const pos=point.clone().add(site.origin),rest=volume(s)-amount;
 if(rest<=1e-13){
  Object.assign(s.drop,{x:pos.x,y:pos.y,z:pos.z,vx:v.x,vy:v.y,vz:v.z});
  unseat(p);return;
 }
 const d={x:pos.x,y:pos.y,z:pos.z,vx:v.x,vy:v.y,vz:v.z,r:Math.cbrt(amount/sphere),flow:true,
  poolVolume:(s.drop.poolVolume??0)*(amount/volume(s))};
 if(!addDrop(sea,d))return;
 const a=sim.materialWorld.liquids.drop(sim,d),kg=amount*s.material.density;
 a.mass=a.bulkWater=a.water=0;
 mixInventory(a,s,kg);withdraw(s,kg);resize(a);resize(s);
 s.drop.poolVolume=(s.drop.poolVolume??0)-d.poolVolume;
 p.kg-=kg;load(site,-kg,v);place(p);
}

function feed(site,g,source,amount,v,pooled){
 const {sim,sea}=site.water,kg=amount*site.rho;
 let p=[...site.wet].find(c=>c.g===g);
 if(!p){
  const pos=g.center.clone().add(site.origin);
  const d={x:pos.x,y:pos.y,z:pos.z,vx:0,vy:0,vz:0,r:Math.cbrt(amount/sphere),flow:true,poolVolume:0};
  if(!addDrop(sea,d))return;
  const s=sim.materialWorld.liquids.drop(sim,d);
  s.mass=s.bulkWater=s.water=0;
  p=accept(site,g,s);
 }
 mixInventory(p.s,source,kg);
 p.s.drop.poolVolume+=pooled;
 resize(p.s);place(p);p.kg=p.s.mass;
 load(site,kg,v);
 return p;
}

// Immersion communicates with the external water only across reachable
// saddles. A wall with water against the outside stays dry above them.
function immerse(site,g,dt,gravity){
 const {sea,sim}=site.water;
 if(!sea.pools?.withdrawAt)return;
 let p=[...site.wet].find(c=>c.g===g);
 const remaining=g.volume-(p?.fill??0);
 if(remaining<=1e-12)return;
 const at=g.outlets[0].point.clone().add(site.origin);
 const head=sea.height(at.x,at.z)-at.y;
 if(head<=0)return;
 const area=Math.min(g.cells.length*site.grid.step**2,
  g.outlets.reduce((a,o)=>a+site.grid.step*Math.max(0,head+g.top-o.point.y),0));
 const amount=Math.min(remaining,sea.pools.availableAt(at),
  dt*waterFlux(sim.waterMaterial,area,site.rho*gravity*head));
 if(!(amount>1e-12))return;
 const source=surfaceState(sim.waterMaterial,'',at,area,amount*site.rho);
 source.mass=amount*site.rho;source.bulkWater=source.mass*source.material.waterContent;
 const v=sea.flow?.(at.x,at.z,at.y)??zero;
 if(feed(site,g,source,amount,v,amount))sea.pools.withdrawAt(at,amount);
}

// Evaluate flow across the same face samples used for the escape test.
// The two gravity modes are shared with authored solid assemblies.
function flow(p,dt,gravity){
 const {site,s,g}=p,{sea}=site.water;
 const step=site.grid.step;
 if(s.melt<=0)return;
 advanceSurface(p,dt,gravity);
 place(p);
 const excess=Math.max(0,p.fill-g.volume),extra=excess/(g.cells.length*step**2);
 let best=g.outlets[0],head=-Infinity,flux=0;
 for(const o of g.outlets){
  const h=levelAt(p,o.point)+extra-o.point.y;
  if(h>head){head=h;best=o;}
  if(h>0)flux+=waterFlux(s.material,h*step,gravity*site.rho*h);
 }
 if(head>0||excess>0){
  const speed=Math.sqrt(2*gravity*Math.max(0,head));
  const amount=Math.min(p.fill,Math.max(excess,dt*flux));
  if(amount>1e-12){
   const pos=best.point.clone().addScaledVector(best.dir,step);
   discharge(p,amount,pos,site.velocity.clone().addScaledVector(best.dir,speed));
  }
  if(!site.wet.has(p))return;
 }
 // Sum parallel Darcy paths. Accumulate a sub-cell seep until a
 // resolvable drop can leave the underside, or the source dries.
 let fastest=0,out;
 for(const c of g.cells){
  const f=c.p.floor;
  if(!Number.isFinite(f.resistance))continue;
  const h=levelAt(p,c.center)-c.bottom;
  if(h<=0)continue;
  const rate=waterFlux(s.material,step**2,site.rho*gravity*h,f.resistance);
  if(rate>fastest){fastest=rate;out=c;}
  p.seep=(p.seep??0)+dt*rate;
 }
 if(out&&p.seep>=Math.min(p.fill,step**3)){
  const pos=out.center.clone();pos.y=out.p.floor.lo-.001;
  const amount=Math.min(p.fill,p.seep);
  if(pos.y+site.origin.y>sea.height(pos.x+site.origin.x,pos.z+site.origin.z)){
   const old=p.fill;
   discharge(p,amount,pos,site.velocity.clone());
   if(p.fill!==old)p.seep=0;
  }else p.seep=0;
 }
}

export class ShoreWater{
 constructor(sim,props){
  this.sim=sim;this.sea=sim.pondSea;this.props=props;
  this.contacts=new Map();this.sites=new Map();
 }
 site(g,tile,key){
  let site=this.sites.get(g);
  if(!site){
   site={water:this,g,key,tile,rho:this.sim.waterMaterial.density,kg:0,wet:new Set()};
   this.sites.set(g,site);
  }
  site.body=this.sea.stones?.body?.(g);
  site.velocity=velocity(site.body?.held?g.manual:site.body??g.manual);
  return site;
 }
 // Sweep the parcel centre to the first true wall, in either direction.
 // No crossing of an abstract plane can convert a drop to resting water.
 collide(d,from){
  if(d.held||!(d.poolVolume||d.flow||d.releaseId)||this.sea.cavities?.at(d))return;
  const start=new V().copy(from),delta=new V().subVectors(d,start);
  // Test the descending parcel down to its lower surface, just as the
  // sand solver does. Otherwise the ground can win through a thin floor.
  if(delta.y<0)delta.y-=d.r;
  let first;
  nearby(this.props,start.clone().addScaledVector(delta,.5),delta.length()*.5,(g,tile,key)=>{
   const hit=firstContact(shapesOf(this.props,tile,g),start,delta);
   if(hit&&(!first||first.t>hit.t))first={...hit,g,tile,key};
  });
  // A second pour can strike the actual moving free surface first.
  for(const p of this.contacts.values()){
   const {origin,grid,g,tile,key}=p.site,a=start.clone().sub(origin);
   const gap=a.y-levelAt(p,a);
   const approach=(p.surface?.x??0)*delta.x+(p.surface?.z??0)*delta.z-delta.y;
   if(gap<0||approach<=0||gap>approach)continue;
   const t=gap/approach;
   if(first&&first.t<=t)continue;
   const q=a.addScaledVector(delta,t);
   if(waterAt(grid,q)!==p.g)continue;
   first={t,point:q.add(origin),normal:new V(-(p.surface?.x??0),1,-(p.surface?.z??0)).normalize(),g,tile,key};
  }
  if(!first||first.point.y<this.sea.bedHeight?.(first.point.x,first.point.z))return;
  const {g,tile,key,point,normal}=first;
  const s=this.sim.materialWorld.liquids.drop(this.sim,d);
  if(s.melt<=0||s.material!==this.sim.waterMaterial)return;
  const site=this.site(g,tile,key),grid=survey(site,this.props);
  const q=point.clone().sub(site.origin).addScaledVector(normal,.5*grid.step);
  const region=waterAt(grid,q);
  if(region&&normal.y>0&&this.sim.world.gravity.y<0){
   for(const p of site.wet)if(p.g!==region&&waterAt(grid,p.g.anchor)===region){
    p.g=region;p.section=null;place(p);
   }
   const other=[...site.wet].find(p=>p.g===region);
   const amount=Math.min(volume(s),region.volume-(other?.fill??0));
   if(amount>1e-12){
    if(g.grain&&!site.body){
     site.body=this.sea.stones?.track?.(g,key);
     if(site.body&&!g.manual)site.body.floor=this.sim.matter.groundHeight(this.sim,g.x,g.z);
    }
    if(!other&&amount===volume(s)){
     load(site,s.mass,velocity(d));
     accept(site,region,s);
     save(site);return;
    }
    const share=(d.poolVolume??0)*amount/volume(s);
    if(feed(site,region,s,amount,velocity(d),share)){
     withdraw(s,amount*site.rho);resize(s);d.poolVolume=(d.poolVolume??0)-share;
     save(site);
     if(s.mass<1e-12)return true;
    }
   }
   // Excess remains a free parcel. Release along the lowest exit.
   const o=region.outlets[0];
   const out=o.point.clone().add(site.origin).addScaledVector(o.dir,grid.step);
   d.x=out.x;d.y=out.y;d.z=out.z;
   return;
  }
  const v=velocity(d),inward=v.clone().sub(site.velocity).dot(normal);
  if(inward<0){
   const b=site.body,inv=b&&!b.held?b.invMass:0;
   const impulse=-inward/(1/s.mass+inv);
   v.addScaledVector(normal,impulse/s.mass);
   if(inv){
    b.vx-=impulse*inv*normal.x;b.vy-=impulse*inv*normal.y;b.vz-=impulse*inv*normal.z;
    b.speed=Math.hypot(b.vx,b.vz);b.revision++;
   }
  }
  point.addScaledVector(normal,.0001+Math.max(0,normal.y)*d.r);
  Object.assign(d,{x:point.x,y:point.y,z:point.z,vx:v.x,vy:v.y,vz:v.z});
 }
 release(d){
  const p=this.contacts.get(d);
  if(p){unseat(p);save(p.site);}
 }
 restore(site){
  while(site.pending.length){
   const a=site.pending[0];
   const q=a.at?new V(...a.at):site.grid?.regions[0]?.center??zero;
   const pos=q.clone().add(site.origin??position(site.g));
   const d={x:pos.x,y:pos.y,z:pos.z,vx:0,vy:0,vz:0,flow:true,poolVolume:a.pooled??0,r:Math.cbrt(a.mass/(site.rho*sphere))};
   if(!addDrop(this.sea,d))break;
   site.pending.shift();
   const s=this.sim.materialWorld.liquids.drop(this.sim,d);
   for(const k of ['mass','h','water','bulkWater','trapped'])if(a[k]!=null)s[k]=a[k];
   if(a.solutes)s.solutes={...a.solutes};
   resize(s);
   const g=site.grid&&waterAt(site.grid,q);
   if(g){
    const p=accept(site,g,s);
    p.seep=a.seep;
    if(a.wave){p.surface={...a.wave,changed:true};p.section=null;place(p);}
    load(site,s.mass,site.velocity);
   }
  }
 }
 rows(eye,rows){
  for(const p of this.contacts.values()){
   const {site,g}=p,{origin,grid:{step}}=site;
   const visualShift=displayShift({anchor:site.g});
   if(eye.distanceToSquared(origin)>17**2)continue;
   const sx=p.surface?.x??0,sz=p.surface?.z??0;
   // Merge contiguous wet cells only. Stop at dividers and air gaps.
   const runs=new Map();
   for(const c of g.byColumn??=g.cells.slice().sort((a,b)=>a.p.i-b.p.i)){
    const {x,z}=c.center,y=levelAt(p,c.center);
    if(y<=c.bottom||y>c.p.ceiling)continue;
    let strip=runs.get(z);
    if(strip&&Math.abs(strip.cx+strip.ax+step*.5-(x+origin.x))<1e-6){
     strip.cx+=step*.5;strip.cy+=sx*step*.5;
     strip.ax+=step*.5;strip.ay+=sx*step*.5;
    }else{
     strip={cx:origin.x+x,cy:origin.y+y+visualShift,cz:origin.z+z,
      ax:step*.5,ay:sx*step*.5,az:0,bx:0,by:sz*step*.84,bz:step*.84,
      nx:-sx*.001,ny:.001,nz:-sz*.001,r:.16,g:.32,b:.36,rough:p.s.material.roughness,maxRange:-17};
     rows.push(strip);runs.set(z,strip);
    }
   }
  }
 }
 retire(all=false){
  for(const [g,site] of this.sites)if(all||this.props.tiles.get(site.key)!==site.tile){
   for(const p of site.wet){
    const i=this.sea.drops.indexOf(p.s.drop);
    if(i>=0)this.sea.drops.splice(i,1);
    unseat(p);
   }
   this.sites.delete(g);
  }
 }
 step(dt){
  const {props,sea}=this,gravity=-this.sim.world.gravity.y;
  // Retire old contacts before rebinding a streamed body's mass.
  this.retire();
  // Dry, unperturbed stock has no independent liquid inventory. Resolve
  // new contacts on impact and as solids move through the world surface.
  for(const st of props.dynamicGroups.values()){
   if(this.sites.has(st.g)||!st.g.mass||st.g.spent)continue;
   const q=position(st.g),b=sea.stones?.body?.(st.g);
   if(b&&!b.held&&b.floor!=null)q.set(b.px,b.floor+b.lift,b.pz);
   if(st.water||q.y-st.g.r<sea.height(q.x,q.z)){
    const site=this.site(st.g,st.tile,st.key.split(':')[0]);
    if(st.water)site.pending=st.water.slice();
   }
  }
  for(const [owner,site] of this.sites){
   this.site(owner,site.tile,site.key);
   const prior=site.origin,grid=survey(site,props);
   if(site.pending?.length)this.restore(site);
   if(prior&&grid&&owner.manual?.held)site.velocity.subVectors(site.origin,prior).divideScalar(dt);
   for(const p of site.wet){
    const {s}=p;
    if(!sea.drops.includes(s.drop)||s.drop.held){unseat(p);continue;}
    if(p.kg!==s.mass){load(site,s.mass-p.kg,site.velocity);p.kg=s.mass;}
    // A unilateral floor cannot pull liquid down faster than free
    // fall. Leave the parcel with its previous velocity in that case.
    if(!grid||gravity<=0||prior&&owner.manual?.held&&site.velocity.y<s.drop.vy-gravity*dt){
     unseat(p);continue;
    }
    if(!grid.regions.includes(p.g)){
     const next=waterAt(grid,p.g.anchor);
     if(!next){unseat(p);continue;}
     p.g=next;p.section=null;
    }
    place(p);
    flow(p,dt,gravity);
   }
   if(grid&&gravity>0&&!site.pending?.length)for(const region of grid.regions){
    // Survey a shared floor only once when several pieces are immersed.
    if(region.support===owner)immerse(site,region,dt,gravity);
   }
   save(site);
   if(!site.wet.size&&!site.pending?.length)this.sites.delete(owner);
  }
 }
}
