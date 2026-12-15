import {conductance,solvePotential,heat,activeMass} from './material-reactions.js';

// Solve the impulse response to one ampere on the contact graph, separately
// from pinned DC voltages. The source has a parallel flashover path to earth.
// Return electrodes and wet ground provide paths out of the assembly. Floating
// conductors have no sustained through-current. No artificial DC charge remains.
export function strikeCircuit(source,contacts,wetness=0){
 const links=new Map(),edges=[];
 for(const {a,b,area} of contacts){
  const g=conductance(a,b,area);
  if(!(g>=1e-10))continue;
  const edge={a,b,g};
  for(const site of [a,b]){
   if(!links.has(site))links.set(site,[]);
   links.get(site).push(edge);
  }
 }
 // Gather only the connected component. A cut edge is open, never grounded.
 const sites=[source],index=new Map([[source,0]]);
 for(let i=0;i<sites.length;i++){
  const site=sites[i];
  for(const edge of links.get(site)??[]){
   const other=site===edge.a?edge.b:edge.a;
   if(!index.has(other)){
    if(sites.length>=384)continue;
    index.set(other,sites.length);sites.push(other);
   }
   if(index.get(other)>i)edges.push({a:{index:i},b:{index:index.get(other)},g:edge.g});
  }
 }
 const n=sites.length,diag=new Float64Array(n),v=new Float64Array(n),rhs=new Float64Array(n);
 const earth=sites.map(s=>s.electrode!=null ? 8 : s.submerged ? 2 : Number.isFinite(s.i) ? .008+.3*wetness : 0);
 for(let i=0;i<n;i++)diag[i]=earth[i];
 diag[0]+=1/32;rhs[0]=1;
 for(const {a,b,g} of edges){diag[a.index]+=g;diag[b.index]+=g;}
 solvePotential(diag,rhs,v,edges);
 const loss=new Float64Array(n),current=new Float64Array(n);
 for(let i=0;i<n;i++){
  current[i]=v[i]*earth[i];
  loss[i]=current[i]*v[i];
 }
 for(const {a,b,g} of edges){
  const i=a.index,j=b.index,d=v[i]-v[j],amps=g*d;
  // Split interface loss between its adjacent thermal samples.
  const half=.5*amps*d;
  loss[i]+=half;loss[j]+=half;
  current[d>0?i:j]+=Math.abs(amps);
 }
 return {sites,v,current,loss,returnFraction:1-v[0]/32};
}

export function dissipateSurge(circuit,action,peak,limit,flash){
 const {sites,v,current,loss}=circuit;
 const total=action*loss.reduce((a,b)=>a+b,0);
 const scale=total>limit?limit/total:1;
 let joules=0;
 for(let i=0;i<sites.length;i++){
  const s=sites[i],energy=action*loss[i]*scale;
  if(energy<1e-9)continue;
  const before=s.h;
  heat(s,energy);
  const absorbed=activeMass(s)*(s.h-before);
  joules+=absorbed;
  // Keep a peak-hold reading for the probe, never feed it back into the DC solver.
  if(s.surge?.flash!==flash)s.surge={flash,amps:0,volts:0,joules:0};
  const effective=peak*Math.sqrt(scale);
  s.surge.amps=Math.max(s.surge.amps,effective*current[i]);
  s.surge.volts=Math.max(s.surge.volts,effective*v[i]);
  s.surge.joules+=absorbed;
 }
 return joules;
}

// Hemispherical spreading in a homogeneous conducting half-space. The 25 cm
// core regularizes the unresolved plasma/water interface. Sample the potential
// difference across immersed contacts, including the spreading resistance of
// the two small electrodes. No dry or distant objects enter this calculation.
export function waterCircuit(contacts,point,sea,conductivity=4.6){
 const sites=[],loss=[],v=[],current=[],index=new Map();
 const rho=1/Math.max(.01,conductivity);
 function node(s){
  if(index.has(s))return index.get(s);
  const p=s.position,d=p.distanceTo(point);
  const i=s.record&&d<25&&p.y<=sea.height(p.x,p.z)?sites.length:-1;
  index.set(s,i);
  if(i>=0){
   sites.push(s);loss.push(0);current.push(0);
   v.push(rho/(2*Math.PI*Math.hypot(d,.25)));
  }
  return i;
 }
 for(const {a,b,area} of contacts){
  const i=node(a),j=node(b);
  if(i<0||j<0)continue;
  const g=conductance(a,b,area);
  if(!(g>0))continue;
  const r=Math.sqrt(area/Math.PI);
  const amps=Math.abs(v[i]-v[j])/(1/g+rho/(2*r));
  const half=.5*amps**2/g;
  current[i]+=amps;current[j]+=amps;loss[i]+=half;loss[j]+=half;
 }
 return {sites,v,current,loss};
}
