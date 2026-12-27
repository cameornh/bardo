// Spatial discretisation lives on the wood, independent of render LOD.
// Partition the real Gaussian strokes only when heat first reaches a log.
import {sliceSkin,surfaceReservoir} from './timber-weather.js';
import {sharePatch} from '../particle-heat.js';
import {shareTreatment} from '../surface-film.js';
import {Vector3} from 'three';
const V=(...p)=>new Vector3(...p);
const axis=(e,k)=>V(e[k+'x'],e[k+'y'],e[k+'z']);
const norm=(e,k)=>Math.hypot(e[k+'x'],e[k+'y'],e[k+'z']);
const volume=e=>norm(e,'a')*norm(e,'b')*norm(e,'n');
function shorten(e,a,b){
 const q={...e},t=(a+b)/2,s=(b-a)/2;
 for(const k of 'xyz'){
  q['c'+k]+=t*e['a'+k];
  q['a'+k]*=s;
 }
 if(e.patina)q.patina=sliceSkin(e,a,b);
 q.boundR=norm(q,'a')+norm(q,'b')+norm(q,'n');
 return q;
}

export function sectionLog(tile,g,props,key){
 if(g.rings)return;
 const {ellipsoids}=tile,st=g.manual,rows=g.indices.map(i=>ellipsoids[i]);
 const longest=rows.reduce((a,b)=>norm(a,'a')>=norm(b,'a')?a:b);
 const dir=axis(longest,'a').normalize();
 let lo=Infinity,hi=-Infinity,total=0;
 for(const row of rows){
  const mid=dir.dot(axis(row,'c')),span=Math.abs(dir.dot(axis(row,'a')));
  lo=Math.min(lo,mid-span);hi=Math.max(hi,mid+span);total+=volume(row);
 }
 if(!total||hi-lo<.21)return;
 const n=Math.min(25,1+2*Math.max(1,Math.floor((hi-lo)/.32))),step=(hi-lo)/n;
 const ids=[],orig=[];
 for(const [j,e] of rows.entries()){
  const a=dir.dot(axis(e,'a')),c=dir.dot(axis(e,'c')),cuts=[-1,1];
  if(Math.abs(a)>1e-6)for(let i=1;i<n;i++){
   const t=(lo+step*i-c)/a;
   if(Math.abs(t)<.9999)cuts.push(t);
  }
  cuts.sort((x,y)=>x-y);
  for(let k=1;k<cuts.length;k++){
   const u=cuts[k-1],v=cuts[k],piece=shorten(e,u,v);
   const idx=k===1?g.indices[j]:ellipsoids.length;
   if(cuts.length>2){piece.axialMid=(u+v)*.5;piece.axialShare=(v-u)*.5;}
   piece.band=Math.max(0,Math.min(n-1,Math.floor((c+a*(u+v)*.5-lo)/step)));
   piece.dryKg=g.mass*volume(piece)/total;
   ellipsoids[idx]=piece;ids.push(idx);
   if(st)orig.push({idx,vals:shorten(st.origEllipsoids[j].vals,u,v)});
  }
 }
 g.indices=ids;g.rings=true;g.dryMass=g.mass;
 if(st){st.origEllipsoids=orig;st.bodyState=null;}
 if(props){
  props.timberWeather?.replace(key,tile,g);
  const edits=props.cuts.get(key)??[];
  edits.push({sectionLog:g.id});props.cuts.set(key,edits);
  props.signature=undefined;
 }
}

export const ringKey=(key,index,band)=>'wood/'+key+'/'+index+'/'+band;
export function ringSources(sim,key,tile,g){
 const index=g.itemIndices[0],material=sim.materialWorld.palette.get(tile.items[index].materialId);
 const bands=new Map();
 for(const i of g.indices){
  const e=tile.ellipsoids[i],id=e.band;
  let b=bands.get(id);
  if(!b){
   b={key:ringKey(key,index,id),material,position:V(),r:0,
    stock:{key,index,timber:true,band:id,mass:0,area:0,fuel:e.left??1,charFuel:e.coal??0,spans:[]}};
   bands.set(id,b);
  }
  const w=b.stock;
  b.position.addScaledVector(axis(e,'c'),e.dryKg);
  b.r=Math.max(b.r,norm(e,'a'),norm(e,'b'));
  w.mass+=e.dryKg;
  w.area+=4*Math.PI*norm(e,'a')*norm(e,'b');
  w.spans.push({i,lo:-1,hi:1,area:w.area});
 }
 for(const b of bands.values()){
  if(sim.shore?.props?.timberWeather){
   const patches=b.stock.spans.map(s=>tile.ellipsoids[s.i].patina).filter(Boolean);
   if(patches.length)b.stock.film=surfaceReservoir(patches,sim.shore.props.timberWeather.budget);
  }
  b.position.divideScalar(b.stock.mass);
  b.position.y+=g.shift??0;
  b.offset=b.position.y-sim.matter.groundHeight(sim,b.position.x,b.position.z);
 }
 return bands;
}

export function nearestRing(sim,key,tile,g,hit){
 const bands=ringSources(sim,key,tile,g);
 let best,gap=Infinity;
 for(const b of bands.values()){
  const d=b.position.distanceToSquared(hit);
  if(b.stock.fuel>0&&d<gap){gap=d;best=b;}
 }
 return best;
}

export function updateRings(sim){
 const world=sim.materialWorld,sites=world.lightning.sites,seen=new Set();
 for(const s of [...sites.values()]){
  const w=s.stock;
  if(w?.band==null)continue;
  const tile=sim.shore.props.tiles.get(w.key),g=tile?.items[w.index]?.anchor;
  if(!g||seen.has(g))continue;
  seen.add(g);
  const bands=ringSources(sim,w.key,tile,g);
  for(const b of bands.values()){
   const node=sites.get(b.key);
   if(!node)continue;
   node.position.copy(b.position);node.offset=b.offset;
   node.stock.spans=b.stock.spans;
   node.stock.film=b.stock.film;
   node.stock.activeArea=Math.min(node.area,b.stock.area);
   if(node.t<345&&!node.burning)continue;
   for(const id of [b.stock.band-1,b.stock.band+1]){
    const neighbor=bands.get(id);
    if(neighbor?.stock.fuel>0)world.fire.admit(neighbor);
   }
  }
 }
}

function wear(e,orig,left,coal){
 const factor=Math.sqrt(Math.max(.000001,left)/(Math.max(.000001,e.left??1)));
 e.left=left;e.coal=coal;e.char=Math.round(15*Math.min(1,2*(1-left)+coal));e.spent=left<=1e-6;
 for(const row of [e,orig])if(row)for(const k of ['bx','by','bz','nx','ny','nz'])row[k]*=factor;
}

export function applyRings(tile,g,state){
 g.mass=0;
 for(const [k,i] of g.indices.entries()){
  const e=tile.ellipsoids[i],a=state[e.band];
  if(a)wear(e,g.manual?.origEllipsoids[k]?.vals,...a);
  g.mass+=e.dryKg*(e.left??1);
 }
 g.fuel=g.mass/g.dryMass;g.spent=g.mass<1e-7;
}

export function savedRings(tile,g){
 const result={};
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  if(e.left!=null)result[e.band]=[e.left,e.coal];
 }
 return result;
}

export function finishRing(sim,s,tile,g){
 const {props}=sim.shore,old=g.mass;
 const st=g.manual??props._activateGroup(s.stock.key,tile,g);
 applyRings(tile,g,{[s.stock.band]:[s.fuel,s.charFuel??0]});
 if(old===g.mass)return;
 for(const h of st.handles??[])h.grip.mass=Math.max(.001,h.grip.mass+g.mass-old);
 st.sleeping=false;
 (sim.shore.hotTimber??=new Set()).add(st);
 props._savePose(st);props.signature=undefined;
}

// Transfer each cell's thermal history by dry weight. A cut can bisect a
// cell, or leave it entirely on either side of the new free surface.
export function divideRings(sim,key,tile,parts){
 const world=sim.materialWorld,sites=world.lightning?.sites;
 if(!sites)return;
 const sources=parts.map(g=>ringSources(sim,key,tile,g));
 for(const band of new Set(sources.flatMap(m=>[...m.keys()]))){
  const name=ringKey(key,parts[0].itemIndices[0],band),old=sites.get(name);
  if(!old)continue;
  sites.delete(name);
  const {water,bulkWater}=old;
  let first=true;
  for(const map of sources){
   const b=map.get(band);
   if(!b)continue;
   const share=b.stock.mass/old.stock.mass;
   const next={...old,...b,radius:b.r,mass:b.stock.mass,area:b.stock.area,
    water:water*share,bulkWater:bulkWater*share};
   const patch={};
   sharePatch(patch,old,share);
   Object.assign(next,patch);
   if(old.treatment){
    next.mass=old.mass*share;
    next.treatment=shareTreatment(null,old.treatment,share);
   }
   if(old.imbibedJ)next.imbibedJ=old.imbibedJ*share;
   sites.set(next.key,next);
   if(first&&world.probe===old)world.probe=next;
   first=false;
  }
 }
}

// Reconstruct overlapping Gaussian support from non-overlapping fuel
// cells. The unmodified stroke's ellipsoid provides the taper. Adjacent
// cells in the same piece blend in TimberJoins, never across a fracture.
export function timberSkin(e,range){
 const row={...e,maxRange:range};
 const taper=Math.sqrt(1-.52*e.axialMid**2);
 const stretch=Math.min(1.88,1/e.axialShare);
 const radial=taper/(1+.08*(stretch-1));
 for(const k of 'xyz'){
  row['a'+k]*=stretch;
  row['b'+k]*=radial;
  row['n'+k]*=radial;
 }
 return row;
}
