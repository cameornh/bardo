import {solidBelow,reefFooting} from './intertidal-settlement.js';
import {floorBelow} from './wildlife-routes.js';
import {Passage,shellCover} from './shelter-geometry.js';
import {valves} from './oyster-form.js';

const {hypot}=Math;

// Project entrances around the free edge of each tilted cup. Neither a
// suitable floor nor an overhead shell alone guarantees a usable slot.
export function shelter(a,pass,shells,covers){
 let best,nearest=12*a.len;
 for(const shell of shells){
  const q=covers?.get(shell)?.cup??valves(shell)[0];
  for(const [u,v] of [[.82,0],[.94,0],[.74,.53],[.74,-.53],[.54,.76],[.54,-.76]]){
   const x=q.center.x+q.x.x*q.l*u+q.z.x*q.w*v;
   const z=q.center.z+q.x.z*q.l*u+q.z.z*q.w*v;
   const d=hypot(x-a.x,z-a.z);
   if(d>=nearest||!pass.fit(x,z,true)||pass.gap>2*a.len||!pass.clear(a,x,z))continue;
   best={x,z,y:pass.floor(x,z),id:shell.id};nearest=d;
  }
 }
 return best;
}

// Build one contact surface for both the feet and the clearance probes.
// The valve poses include the current opening and the slope of the shelf.
export function reefPassage(a,land,level,shells,cuts,reach,covers){
 const L=a.len;
 const base=floorBelow(land,a.x,a.z,a.y),contact={tile:null,nx:0,ny:1,nz:0};
 a.bed=solidBelow(land,a.x,a.z,a.y+reach,base,cuts,contact);
 Object.assign(a,contact);
 const footingSurface=reefFooting(land,a,base,cuts,reach);
 const near=shells.filter(o=>o.alive&&!o.carried&&!o.falling&&
  hypot(o.x-a.x,o.y-a.y,o.z-a.z)<12*L+o.len);
 // Only siblings in a single motion step may share this geometry.
 // Valve opening, growth and displacement invalidate it next step.
 const parts=[];
 for(const shell of near){
  let entry=covers?.get(shell);
  if(!entry){
   const pair=valves(shell);
   entry={cup:pair[0],surfaces:shellCover(shell,pair)};
   covers?.set(shell,entry);
  }
  parts.push(...entry.surfaces);
 }
 // A cup is a roof below the lip and a foothold when approached
 // from above. Sweep against the same raised valves in both cases.
 if(parts.length){
  const shelf=footingSurface.height;
  footingSurface.height=(x,z)=>{
   let y=shelf(x,z);
   for(const p of parts){
    if(Math.abs(p.x-x)>p.r||Math.abs(p.z-z)>p.r)continue;
    const top=p.shape.height(x,z);
    if(top>y&&top<=a.y-.46*a.height)y=top;
   }
   return y;
  };
  a.bed=Math.max(a.bed,footingSurface.height(a.x,a.z));
 }
 const pass=new Passage({land,level,footingSurface},a,parts);
 // A flexible swimmer enters end-on. Sweep the cross-section along
 // the passage, then test nose and trailing links as the body advances.
 if(a.swim)pass.r=.5*a.width;
 return {near,pass,footingSurface};
}
