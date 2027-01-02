import {Vector3} from 'three';
import {scoopVolumes,exterior} from './sediment-hand.js';
import {CELL,MAX_CUTS} from './ground-tools.js';

// Integrate a clipped sphere on a polar mesh. The same prisms supply the
// removed volume, the handheld mesh and the spatial distribution of loose grains.
export function sphereScoop(sim,point,radius,height=(x,z)=>sim.matter.groundHeight(sim,x,z)){
 const tris=[],nodes=new Map(),samples=[],rings=[],center=point.clone(),sides=16,bands=5;
 function vertex(dx,dz,span){
  const top=Math.max(-span,Math.min(span,height(point.x+dx,point.z+dz)-point.y));
  return [new Vector3(dx,top,dz),new Vector3(dx,-span,dz)];
 }
 for(let k=0;k<=bands;k++){
  const angle=Math.PI*.5*k/bands,r=radius*Math.sin(angle);
  rings.push(Array.from({length:sides},(_,i)=>vertex(r*Math.cos(i*2*Math.PI/sides),r*Math.sin(i*2*Math.PI/sides),radius*Math.cos(angle))));
 }
 function face(a,b,c,regional=true){
  const [u,v,w]=[a[0],b[0],c[0]],area=Math.abs((v.x-u.x)*(w.z-u.z)-(v.z-u.z)*(w.x-u.x))*.5;
  const vol=area*((u.y-a[1].y)+(v.y-b[1].y)+(w.y-c[1].y))/3;
  if(vol<1e-12)return;
  tris.push(...u.toArray(),...w.toArray(),...v.toArray(),...a[1].toArray(),...b[1].toArray(),...c[1].toArray());
  const sample=u.clone().add(v).add(w).add(a[1]).add(b[1]).add(c[1]).multiplyScalar(1/6);
  samples.push({sample,vol,points:[u,v,w,a[1],b[1],c[1]]});
  if(!regional)return;
  const x=(center.x+sample.x)/CELL,z=(center.z+sample.z)/CELL,i=Math.floor(x),j=Math.floor(z),fx=x-i,fz=z-j;
  for(const [di,dj,weight] of [[0,0,Math.max(0,1-fx-fz)],[1,0,Math.min(fx,1-fz)],[0,1,Math.min(fz,1-fx)],[1,1,Math.max(0,fx+fz-1)]]){
   if(weight<1e-10)continue;
   const key=(i+di)+','+(j+dj),n=nodes.get(key)??{i:i+di,j:j+dj,depth:0};
   n.depth+=vol*weight/(CELL*CELL);nodes.set(key,n);
  }
 }
 const patches=scoopVolumes(sim,point,radius,height,face);
 const outside=exterior(patches,point,face);
 for(let k=0;k<bands;k++)for(let i=0;i<sides;i++){
  const j=(i+1)%sides;outside(rings[k][i],rings[k+1][i],rings[k+1][j]);
  if(k)outside(rings[k][i],rings[k+1][j],rings[k][j]);
 }
 if(!samples.length)return null;
 if(!sim.sandTerrain){
  let count=sim.cuts.nodes.size;
  for(const [key,n] of nodes){const existing=sim.cuts.nodes.get(key);if(!existing)count++;if((existing?.depth??0)+n.depth>4)return null;}
  if(count>MAX_CUTS)return null;
 }
 for(const n of nodes.values()){
  if(sim.sandTerrain)sim.sandTerrain.change(n.i,n.j,-n.depth);
  else sim.cuts.node(n.i*CELL,n.j*CELL).depth+=n.depth;
 }
 if(nodes.size&&sim.sandTerrain&&sim.sphereGrip?.bounded&&sim.groundMaterial.phase==='granular')sim.sandTerrain.holdCut([...nodes.values()]);
 if(!sim.sandTerrain)sim.cuts.version++;
 return {top:center,radius,depth:radius,ring:rings.at(-1).map(p=>p[0]),vertices:tris,samples,volume:samples.reduce((v,s)=>v+s.vol,0)};
}
export function sampledPackets(c,m,origin,count){
 let cumulative=c.samples[0].vol,j=0;const volume=c.volume/count;
 return Array.from({length:count},(_,i)=>{
  while(j<c.samples.length-1&&cumulative<(i+.5)*volume)cumulative+=c.samples[++j].vol;
  return {position:origin.clone().add(c.samples[j].sample),radius:Math.cbrt(volume*3/(4*Math.PI))*.87,volume,material:m};
 });
}

// Partition the occupied volume, including its depth. The grain centers follow
// the cut or slope; neither a lattice nor the brush hull becomes a rigid shell.
export function dampPackets(c,material,count){
 const sites=[];
 for(const {sample,vol,points} of c.samples){
  const depth=(points[0].y+points[1].y+points[2].y-points[3].y-points[4].y-points[5].y)/3;
  for(const side of [-1,1])sites.push({x:sample.x,y:sample.y+side*depth*.255,z:sample.z,vol:vol*.5});
 }
 const centers=[new Vector3().copy(sites[Math.floor(sites.length*.43)])],nearest=sites.map(()=>Infinity);
 while(centers.length<count){
  let best=0,score=0;const last=centers.at(-1);
  for(let j=0;j<sites.length;j++){
   nearest[j]=Math.min(nearest[j],last.distanceToSquared(sites[j]));
   const importance=nearest[j]*Math.cbrt(sites[j].vol);
   if(importance>score){best=j;score=importance;}
  }
  if(!score)break;
  centers.push(new Vector3().copy(sites[best]));
 }
 let bins;
 for(let it=0;it<4;it++){
  bins=centers.map(()=>({position:new Vector3(),volume:0}));
  for(const s of sites){
   let id=0,d=Infinity;
   for(let j=0;j<centers.length;j++){const q=centers[j].distanceToSquared(s);if(q<d){d=q;id=j;}}
   bins[id].position.addScaledVector(s,s.vol);bins[id].volume+=s.vol;
  }
  for(let j=0;j<bins.length;j++)if(bins[j].volume)centers[j].copy(bins[j].position.divideScalar(bins[j].volume));
 }
 return bins.filter(p=>p.volume>0).map(p=>({...p,material,radius:.86*Math.cbrt(3*p.volume/(4*Math.PI)),
  gripOffset:p.position.clone(),position:p.position.add(c.top)}));
}
