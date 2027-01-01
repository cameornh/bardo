import {Quaternion,Vector3} from 'three';
import {randomSequence} from '../family.js';
import {benthicHabitat,meadow,seaWhip,reefSponge,macroalga,seaLettuce} from '../coastal-benthos.js';
import {greenAlga} from './green-algae.js';
import {hollowSponges} from '../refuge-interiors.js';
import {growCrown,crownSite} from './crown-coral.js';
import {brackishShare,fineRunners,understoryShare} from '../submerged-cover.js';
import {antlerSite} from './tidal-antlers.js';

const axes=['ax','ay','az','bx','by','bz','nx','ny','nz'];
// Scale all of the material state together about the holdfast. Axial
// length, exchange area and mass have different similarity exponents.
// After a cut or manual displacement the surviving geometry owns its mass.
export function growPatch(tile,g,scale){
 const {root:p}=g.recruit;
 const k=scale/(g.scale??1),k2=k*k,k3=k2*k;
 const move=(x,y,z)=>[p.x+k*(x-p.x),p.y+k*(y-p.y),p.z+k*(z-p.z)];
 const roots=new Map();
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  [e.cx,e.cy,e.cz]=move(e.cx,e.cy,e.cz);
  for(const key of axes)e[key]*=k;
  e.boundR*=k;
  if(e.benthic)for(let j=0;j<3;j++)e.benthic[j]*=k;
  if(e.grassRoot){
   if(!roots.has(e.grassRoot))roots.set(e.grassRoot,move(...e.grassRoot));
   e.grassRoot=roots.get(e.grassRoot);
  }
 }
 for(const i of g.itemIndices){
  const it=tile.items[i];
  [it.x,it.y,it.z]=move(it.x,it.y,it.z);it.r*=k;
 }
 for(const a of g.openings??[])a.radius*=k;
 for(const s of g.sections??[]){
  s.mass*=k3;s.area*=k2;s.origin=move(...s.origin);
 }
 if(g.shaft){
  g.shaft.r*=k;g.shaft.length*=k;g.coral.colony.h*=k;
 }
 g.mass*=k3;g.r*=k;g.scale=scale;
}

export function appendRecruit(tile,desc,append,segments,labels){
 const {root:p,datum,shore,scale}=desc;
 const {x,y,z,nx,ny,nz,kind}=p;
 const {groups,items,ellipsoids:rows}=tile;
 const random=randomSequence(p.seed^0x896da);
 const g={id:groups.length,x,z,r:.1,baseH:y,seat:0,mass:0,fixed:true,indices:[],itemIndices:[],recruit:desc};
 if(desc.support!=null&&!desc.detached)g.substrate=groups[desc.support];
 const item=it=>{
  it.anchor=g;g.itemIndices.push(items.length);return items.push(it)-1;
 };
 const push=(...args)=>{append(rows,g,...args);return true;};
 const root=[x,y,z],room=datum-y;
 if(kind==='antler'||kind==='crown'){
  const site=kind==='crown'?crownSite(x,y,z,random):antlerSite(p,datum,random);
  growCrown(site,random,()=>g,segments(push),item,rows);
 }else{
  const habitat=benthicHabitat(room,shore,0,.78);
  if(desc.salt!=null)fineRunners(habitat,brackishShare(desc.salt,room),
   desc.understory?understoryShare(desc.salt,room,habitat.scour):0);
  function emit(cx,cy,cz,axes,color,rough,range,base,trait,blade,junction,rim){
   push(cx,cy,cz,axes,...color,rough,range,0);
   const e=rows.at(-1);
   if(blade)e.blade=blade;
   if(junction!=null)e.junction=junction;
   if(rim)e.rim=rim;
   if(!trait)return;
   e.benthic=[cx-base[0],cy-base[1],cz-base[2],trait];
   if(Math.floor(trait)===1||blade)e.grassRoot=base;
  }
  const it=kind==='sponge'?reefSponge(root,room,random,emit):
    kind==='alga'&&p.species?greenAlga(p.species,root,p.span,random,emit):
    kind==='alga'&&p.form==='sheet'?seaLettuce(root,room,random,emit):
    kind==='alga'?macroalga(root,room,false,random,emit,p.form==='turf',true):
    kind==='whip'?seaWhip(root,room,habitat.scour,random,emit,true):
    meadow({height:()=>y},x,z,datum,{...habitat,runnerLength:.055},random,emit,true);
  it.label=labels[it.materialId];
  item(it);g.r=it.r;g.mass=45*it.r**3;
  if(kind==='sponge')hollowSponges({items:[it],ellipsoids:rows},append);
  // Build at the attachment point in the shoot's intrinsic frame, then
  // rotate both the covariance and the wave lever arms into the surface.
  if(ny<.99999){
   const turn=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3(nx,ny,nz));
   const v=new Vector3(),o=new Vector3(x,y,z);
   function rotate(a,b,c,point=false){
    v.set(a,b,c);
    if(point)v.sub(o);
    v.applyQuaternion(turn);
    if(point)v.add(o);
    return v.toArray();
   }
   const roots=new Map();
   for(const i of g.indices){
    const e=rows[i];
    [e.cx,e.cy,e.cz]=rotate(e.cx,e.cy,e.cz,true);
    for(const k of ['a','b','n']){
     const a=k+'x',b=k+'y',c=k+'z';
     [e[a],e[b],e[c]]=rotate(e[a],e[b],e[c]);
    }
    if(e.grassRoot&&e.junction!=null){
     if(!roots.has(e.grassRoot))roots.set(e.grassRoot,rotate(...e.grassRoot,true));
     e.grassRoot=roots.get(e.grassRoot);
    }
    if(e.benthic)e.benthic=[...rotate(...e.benthic.slice(0,3)),e.benthic[3]];
   }
   [it.x,it.y,it.z]=rotate(it.x,it.y,it.z,true);
  }
 }
 groups.push(g);
 growPatch(tile,g,scale);
 if(desc.detached){
  g.fixed=false;
  if(g.coral)g.coral.attached=false;
 }
 return g;
}
