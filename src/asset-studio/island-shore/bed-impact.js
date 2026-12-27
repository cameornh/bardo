import {originPresent} from '../coastal-origins.js';
import {obstacle} from './leaf-contact.js';

// Earlier bottom dwellers use prop groups, not locomotion controllers.
// Keep the survey geometry without retaining a whole draw tile. Current
// edits supersede it. Anchored groups react through their substrate.
function partsOf(tile,g){
 const parts=[];
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  if(!e||e.spent||e.severed||e.maxRange<0||e.wallOnly&&!e.sponge)continue;
  const {center,axes:[x,y,z],lengths:[l,h,w]}=obstacle(e);
  if(l*h*w>0)parts.push({center,x,y,z,l,h,w});
 }
 return parts;
}
function surveyable(g){
 return !g.grain&&!g.outcrop&&!g.timber&&(g.substrate||g.openings||g.origin||g.footing||g.coral);
}
export function surveyBedBody(shore,key,tile,g){
 if(!surveyable(g)||g.spent)return;
 const {id,x,z,baseH,r,mass,fixed,origin,originRank}=g;
 const parts=partsOf(tile,g);
 if(!parts.length)return;
 let reach=r;
 for(const p of parts)reach=Math.max(reach,Math.hypot(p.center.x-x,p.center.z-z)+Math.max(p.l,p.h,p.w));
 const record={key,id,x,z,baseH,r,reach,mass,fixed,origin,originRank,parts};
 (shore.bedBodies??=new Map()).set(key+':'+id,record);
}

export function bedBodies(props,shore,add){
 for(const [key,site] of shore?.bedBodies??[]){
  const st=props.dynamicGroups.get(key),saved=props.settledEdits.get(key);
  if(st?.held||st?.g.spent||saved?.spent||!originPresent(st?.g??site,props.ecology))continue;
  const p=st??saved;
  const a={x:site.x+(p?.dx??0),z:site.z+(p?.dz??0),y:site.baseH+(p?.dy??0),
   vx:st?.vx??0,vy:st?.vy??0,vz:st?.vz??0,sessile:st?st.locked||st.g.fixed:site.fixed&&!saved};
  const b={a,site,st,pose:a,mass:site.mass,shape:{w:2*site.r,h:site.r},parts:p?null:site.parts};
  add(a,site.reach,b);
 }
}
export function movedParts(props,b){
 const {site}=b;
 const tile=b.st?.tile??props._loadTile(site.key,props.land,props.view.activePhysics.sandTerrain);
 const g=tile.groups[site.id];
 return g&&!g.spent?partsOf(tile,g):[];
}

export function pushBedBody(props,b,dx,dy,dz){
 const {site,a}=b;
 if(!b.st){
  const tile=props._loadTile(site.key,props.land,props.view.activePhysics.sandTerrain);
  b.st=props._activateGroup(site.key,tile,tile.groups[site.id]);
 }
 const st=b.st;
 st.sleeping=false;
 st.vx=a.vx+=dx;st.vy=a.vy+=dy;st.vz=a.vz+=dz;
}
