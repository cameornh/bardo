import {Vector3} from 'three';
import {sliceFibres} from './strand-pull.js';

const v=(e,k)=>new Vector3(e[k+'x'],e[k+'y'],e[k+'z']);
const radius=e=>Math.hypot(e.nx,e.ny,e.nz);

// Sum vertical forces about a section in the material frame. Nearby
// bearings isolate short spans. A freely falling piece has no reactions.
export function weakestSection(sim,st){
 const {tile,g}=st,rows=g.indices.map(i=>tile.ellipsoids[i]);
 if(!rows.length)return;
 const stem=rows.reduce((a,b)=>radius(a)*v(a,'a').length()>radius(b)*v(b,'a').length()?a:b);
 const dir=v(stem,'a').normalize(),origin=v(stem,'c'),loads=[],bearings=[];
 const horiz=Math.hypot(dir.x,dir.z),gravity=Math.abs(sim.world.gravity.y);
 const at=p=>p.clone().sub(origin).dot(dir);
 let low=Infinity,high=-Infinity;
 for(const e of rows){
  const c=v(e,'c'),a=v(e,'a'),r=radius(e),half=Math.abs(dir.dot(a)),u=at(c);
  if(!e.spent){low=Math.min(low,u-half);high=Math.max(high,u+half);}
  loads.push({u,force:gravity*e.dryKg*(e.left??1)});
  if(e.spent)continue;
  for(const t of [-1,0,1]){
   const p=c.clone().addScaledVector(a,t);
   const h=sim.matter.groundHeight(sim,p.x,p.z);
   if(p.y-r<=h+.004)bearings.push(at(p));
  }
 }
 for(const p of st.bearings??[])bearings.push(at(p));
 for(const h of st.handles??[])if(h.grip.carrier)bearings.push(at(h.grip.carrier.position));
 let weakest;
 for(const row of rows){
  if(!(row.left<.999))continue;
  const c=v(row,'c'),u=at(c);
  if(Math.min(u-low,high-u)<.012)continue;
  let left=-Infinity,right=Infinity;
  for(const b of bearings){
   if(b<=u)left=Math.max(b,left);
   if(b>=u)right=Math.min(b,right);
  }
  let moment=0;
  if(Number.isFinite(left+right)&&right-left>.001){
   // Simply supported beam, reactions evaluated from point weights.
   for(const load of loads)if(load.u>=left&&load.u<=right){
    moment+=load.force*(Math.min(u,load.u)-left)*(right-Math.max(u,load.u))/(right-left);
   }
  }else if(bearings.length&&!Number.isFinite(left+right)){
   // A gripped or supported overhang.
   for(const load of loads)if(load.u<u?!Number.isFinite(left):!Number.isFinite(right))
    moment+=load.force*Math.abs(load.u-u);
  }
  let capacity=0;
  for(const e of rows){
   if(e.spent||Math.abs(at(v(e,'c'))-u)>Math.abs(v(e,'a').dot(dir))+.00001)continue;
   const r=radius(e),b=v(e,'b').length(),left=e.left??1;
   // A char crust carries very little tensile load. The section modulus
   // depends on the actual remaining radii, including longitudinal cuts.
   const sound=Math.max(0,1-(e.coal??0)/Math.max(left,1e-9));
   capacity+=3.8e5*Math.PI*r*b*Math.min(r,b)*.25*(.008+.992*sound**2);
  }
  const ratio=capacity?moment*horiz/capacity:Infinity;
  if(ratio>1&&(!weakest||ratio>weakest.ratio))weakest={point:c,dir,ratio,moment:moment*horiz,capacity};
 }
 return weakest;
}

export function checkTimber(sim){
 const pending=sim.shore?.hotTimber;
 if(!pending?.size)return;
 const {props,strandBed}=sim.shore;
 for(const st of pending){
  if(st.g.manual!==st)continue;
  if(st.g.spent){strandBed?.remove(st.key);continue;}
  const fail=weakestSection(sim,st);
  if(fail&&sliceFibres(props,st,fail.point,fail.dir,false))continue;
  if(strandBed?.records.has(st.key))strandBed.index(st.key,st.tile,st.g);
 }
 pending.clear();
}
