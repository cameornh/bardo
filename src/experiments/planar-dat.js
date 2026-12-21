// Isolated contact experiment. A projection is still responsible for contact
// forces and friction. DAT only limits travel from an accepted configuration.
import {Triangle,Vector3} from 'three';

const vec=()=>new Vector3();
const tri=new Triangle(),u=vec(),v=vec(),n=vec(),relative=vec(),closest=vec();
const clamp=t=>Math.max(0,Math.min(1,t));

// Normal points from the second feature to the first. Clamp both parameters
// to the finite segments, including when one or both reduce to a point.
export function edgeDistance(a,b,c,d,out,weights){
 u.subVectors(b,a);v.subVectors(d,c);relative.subVectors(a,c);
 const uu=u.lengthSq(),vv=v.lengthSq(),uv=u.dot(v),du=u.dot(relative),dv=v.dot(relative);
 const det=uu*vv-uv*uv;
 let s=det>1e-12*uu*vv?clamp((uv*dv-vv*du)/det):0;
 const t=vv?clamp((dv+uv*s)/vv):0;
 s=uu?clamp((t*uv-du)/uu):0;
 if(weights){weights[0]=1-s;weights[1]=s;weights[2]=t-1;weights[3]=-t;}
 return out.copy(relative).addScaledVector(u,s).addScaledVector(v,-t).length();
}

export function node(){
 return {at:vec(),goal:vec(),delta:vec(),limit:1};
}

// Chen et al., eqs. 9–12, 16. Use the actual support interval so even
// numerical error in a near-parallel closest pair cannot enlarge the gap.
export function divide(a,b,clearance=0,gamma=.8,planes=null){
 if(a.length===1){
  tri.set(b[0].at,b[1].at,b[2].at);
  tri.closestPointToPoint(a[0].at,closest);
  n.subVectors(a[0].at,closest);
 }else edgeDistance(a[0].at,a[1].at,b[0].at,b[1].at,n);
 if(!(n.lengthSq()>1e-22))return -1;
 n.normalize();
 let lo=Infinity,hi=-Infinity,da=0,db=0;
 for(const p of a){lo=Math.min(lo,n.dot(p.at));da=Math.max(da,-n.dot(p.delta));}
 for(const p of b){hi=Math.max(hi,n.dot(p.at));db=Math.max(db,n.dot(p.delta));}
 const gap=lo-hi-clearance;
 if(gap< -1e-10)return -1; // Existing overlaps belong to the contact solver.
 if(da+db<=1e-13&&!planes)return 0;
 const width=Math.max(0,gap)/Math.max(1e-13,da+db);
 let hits=0;
 for(const p of a){
  const approach=-n.dot(p.delta);
  if(planes)planes.push({p,axis:n.clone().negate(),bound:gamma*(da*width+Math.max(0,n.dot(p.at)-lo)),residual:0});
  if(approach>1e-13){
   const t=gamma*(da*width+Math.max(0,n.dot(p.at)-lo))/approach;
   if(t<p.limit){p.limit=t;hits++;}
  }
 }
 for(const p of b){
  const approach=n.dot(p.delta);
  if(planes)planes.push({p,axis:n.clone(),bound:gamma*(db*width+Math.max(0,hi-n.dot(p.at))),residual:0});
  if(approach>1e-13){
   const t=gamma*(db*width+Math.max(0,hi-n.dot(p.at)))/approach;
   if(t<p.limit){p.limit=t;hits++;}
  }
 }
 return hits;
}

// DAP comparison (sec. 3.4), Euclidean metric per free vertex. A residual
// along each unit normal suffices for Dykstra's correction. Keep the rigid
// group on its scalar angular limit and guard the final iterate in case
// the projection budget runs out before convergence.
function project(nodes,planes,sweeps,rigid){
 for(const p of nodes)if(!rigid?.includes(p))p.limit=1;
 for(let i=0;i<sweeps;i++){
  let change=0;
  for(const plane of planes){
   const {p,axis,bound,residual}=plane;
   if(rigid?.includes(p))continue;
   plane.residual=Math.max(0,axis.dot(p.delta)+residual-bound);
   const step=residual-plane.residual;
   p.delta.addScaledVector(axis,step);
   change=Math.max(change,Math.abs(step));
  }
  if(change<1e-12)break;
 }
 for(const {p,axis,bound} of planes){
  const toward=axis.dot(p.delta);
  if(toward>bound+1e-12)p.limit=Math.min(p.limit,bound/toward);
 }
}

// Move toward the projected goal again from each accepted pose. The full
// path is piecewise linear. Its chord need not be safe. A rigid group gets
// one shared fraction and reconstructs its curved motion in the callback.
export function truncate(nodes,pairs,passes,{turn,observe,clearance=0,gamma=.8,sweeps=0}={}){
 let hits=0,overlaps=0,steps=0;
 for(let pass=0;pass<passes;pass++){
  for(const p of nodes){p.delta.subVectors(p.goal,p.at);p.limit=1;}
  let blocked=false;
  const planes=sweeps?[]:null;
  for(const [a,b] of pairs){
   const count=divide(a,b,clearance+(turn?.padding??0),gamma,planes);
   if(count<0)overlaps++;
   else if(count){blocked=true;hits+=count;}
  }
  if(planes&&blocked)project(nodes,planes,sweeps,turn?.nodes);
  for(const p of nodes)p.at.addScaledVector(p.delta,p.limit);
  turn?.advance();
  observe?.(nodes);
  steps++;
  if(!blocked)break;
 }
 return {hits,overlaps,steps};
}

// Reuse the layer solver's swept broad phase and enabled topology. This
// adapter is a timing trial, not a bound on newly created projection pairs.
export function guardLayers(contacts,passes=3,sweeps=0,projector=truncate){
 const work=new Map(),features=new WeakMap();
 const nodes=[],pairs=[];
 function vertices(f){
  let array=features.get(f);
  if(!array){
   if(!work.has(f.body))work.set(f.body,Array.from({length:f.body.count},node));
   array=f.ids.map(id=>work.get(f.body)[id]);
   features.set(f,array);
  }
  return array;
 }
 const solve=contacts.solve;
 let calls=0,limits=0,unresolved=0;
 contacts.solve=function(...args){
  if(projector!==truncate)for(const body of this.surfaces.keys()){
   if(!work.has(body))work.set(body,Array.from({length:body.count},node));
   const list=work.get(body);
   for(let i=0;i<list.length;i++)(list[i].before??=vec()).fromArray(body.positions,3*i);
  }
  solve.apply(this,args);
  if(!this.pairs.length)return;
  pairs.length=0;nodes.length=0;
  for(let i=0;i<this.pairs.length;i+=2){
   const a=vertices(this.pairs[i]),b=vertices(this.pairs[i+1]);
   pairs.push(a.length===3?[b,a]:[a,b]);
  }
  for(const [body,list] of work)for(let i=0;i<list.length;i++){
   const p=list[i];p.w=body.inverseMass[i];p.at.fromArray(body.previous,3*i);p.goal.fromArray(body.positions,3*i);
   nodes.push(p);
  }
  const result=projector(nodes,pairs,passes,{sweeps});
  unresolved+=result.unresolved??0;
  calls++;limits+=result.hits;
  if(result.hits||projector!==truncate)for(const [body,list] of work)for(let i=0;i<list.length;i++){
   if(body.inverseMass[i])list[i].at.toArray(body.positions,3*i);
  }
 };
 return {stats:()=>({calls,limits,unresolved}),dispose(){contacts.solve=solve;work.clear();}};
}
