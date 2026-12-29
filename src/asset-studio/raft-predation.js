import {Ray,Vector3} from 'three';
import {finishCapture,fitsGape,predators} from './coastal-predators.js';
import {resolveFishSpine} from './coastal-kinematics.js';
import {fishHead} from './fish-form.js';
import {frondScreen,visitRafts} from './shore-sources.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {animalMass} from './wildlife-anatomy.js';
import {available} from './wildlife-presence.js';
import {pushAnimal} from './wildlife-recoil.js';
import {PATCH_COUNT} from './coastal-food.js';
import {withdrawVisitor} from './raft-feeding.js';

const {min,max,hypot}=Math;
const level=(ctx,x,z)=>ctx.sea?.height?.(x,z)??ctx.seaLevel;
const point=({x,y,z})=>({x,y,z});
const mix=(a,b,t)=>({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:a.z+t*(b.z-a.z)});
const active=(a,ctx)=>!a.isPlaced&&available(a,ctx.ecology);

function openWater(ctx,a,b,r){
 if(blocked(barriers(ctx.land),a.x,a.y,a.z,b.x,b.y,b.z,r))return false;
 for(let i=0;i<=4;i++){
  const {x,y,z}=mix(a,b,i*.25);
  if(y>=level(ctx,x,z)||y<=floorBelow(ctx.land,x,z,y))return false;
 }
 return true;
}

// Sample the centre and four offsets on the projected body. Each sightline
// can be lost only once, however many branches cross it. Use the same blade,
// stem and bladder geometry at every distance and with no renderer present.
export function visibleFraction(eye,p,ctx){
 if(!openWater(ctx,eye,p,.001))return 0;
 const dx=p.x-eye.x,dz=p.z-eye.z,d=hypot(dx,dz)||1;
 const sx=-dz/d,sz=dx/d,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
 const w=.34*hypot(p.len*(sx*c+sz*s),p.width*(sz*c-sx));
 const h=.34*p.height;
 const center=mix(eye,p,.5);
 const distance=hypot(dx,p.y-eye.y,dz);
 let rays;
 const u=new Vector3(),v=new Vector3(),hit=new Vector3();
 visitRafts(ctx.land,ctx.sea,ctx.ecology,center,.5*distance+1.1,ctx.worldAtShoreFn,site=>{
  if(rays&&!rays.length)return;
  // Bound the whole crown before constructing its fine branches.
  const radius=2*site.r+site.h+max(w,h);
  const along=((site.x-eye.x)*dx+(site.y-eye.y)*(p.y-eye.y)+(site.z-eye.z)*dz)/(distance*distance||1);
  const q=mix(eye,p,min(1,max(0,along)));
  if(hypot(q.x-site.x,q.y-site.y,q.z-site.z)>radius)return;
  rays??=[[0,0],[w,0],[-w,0],[0,h],[0,-h]].map(([x,y])=>{
   const direction=new Vector3(dx+x*sx,p.y-eye.y+y,dz+x*sz);
   const length=direction.length();
   return {ray:new Ray(new Vector3(eye.x,eye.y,eye.z),direction.normalize()),length};
  });
  for(const part of frondScreen(site,ctx.sea)){
   u.fromArray(part.a);v.fromArray(part.b);
   for(let i=rays.length-1;i>=0;i--){
    const {ray,length}=rays[i];
    if(ray.distanceSqToSegment(u,v,hit)<=part.r**2&&hit.distanceTo(ray.origin)<length)rays.splice(i,1);
   }
   if(!rays.length)break;
  }
 });
 return rays?rays.length/5:1;
}

// One transient set of observations per decision. Both animals see the
// same opening pose after wave heave, before either propels itself.
export function sightVisitors(p,ctx){
 if(!ctx.hunts||!active(p,ctx)||!p.nutrition||p.y>=p.level)return;
 const foodClass=p.paddles?'swimmingCrabs':'baitfish';
 const nearby=ctx.nearList('predatorsSea',p);
 let sightings;
 for(const a of nearby){
  const profile=predators[a.speciesId];
  if(!profile?.diet[foodClass]||!active(a,ctx)||!fitsGape(a,p,profile))continue;
  const d2=(a.x-p.x)**2+(a.y-p.y)**2+(a.z-p.z)**2;
  if(d2>(profile.reach*1.08)**2)continue;
  let hunt=ctx.hunts.get(a);
  if(!hunt){
   resolveFishSpine(a.fishSpine);
   hunt={a,from:point(a),head:fishHead(a),choices:[]};
   ctx.hunts.set(a,hunt);
  }
  const visible=visibleFraction(hunt.head.eye,p,ctx);
  (sightings??=new Map()).set(a,visible);
  if(!visible)continue;
  // Below the angular area of a 6 cm by 1.5 cm forage fish, the
  // useful sighting distance falls with the square root of visible area.
  const area=max(p.width,p.len)*min(p.height,p.width);
  const exposure=visible*min(1,area/(.06*.015));
  const from=point(p);
  hunt.choices.push({p,from,d2,foodClass,exposure,vx:p.vx,vz:p.vz});
 }
 return sightings;
}

// Lead a moving target over the turn response time. Close the distance
// from the mouth, slowing when the head still has to come around or rise.
export function intercept(a,hunt,limit){
 const {from,vx,vz}=hunt.target;
 const x=from.x-a.x,z=from.z-a.z;
 const d=hypot(x,z)||.001;
 const radial=(vx*x+vz*z)/d;
 const lead=min(.35,.16+d/limit);
 const dx=x+lead*(vx-radial*x/d),dz=z+lead*(vz-radial*z/d);
 const facing=max(0,(Math.cos(a.yaw)*x+Math.sin(a.yaw)*z)/d);
 const lip=hunt.head.lip,span=hypot(lip.x-a.x,lip.y-a.y,lip.z-a.z);
 const tilt=Math.atan2(a.y-from.y,d);
 const reach=span*Math.cos(min(.67,Math.abs(tilt)));
 const speed=facing*min(limit,max(0,radial+3.6*(d-reach)));
 return {dx,dz,speed,tilt};
}

// First contact of the moving lip with the centre of the prey's trunk,
// expanded by its inscribed radius. The paths share one time parameter.
export function firstContact(a,b,p,q,r){
 const x=a.x-p.x,y=a.y-p.y,z=a.z-p.z;
 const dx=b.x-q.x-x,dy=b.y-q.y-y,dz=b.z-q.z-z;
 const c=x*x+y*y+z*z-r*r;
 if(c<=0)return 0;
 const v=dx*dx+dy*dy+dz*dz,k=x*dx+y*dy+z*dz;
 const disc=k*k-v*c;
 if(k>=0||disc<0)return;
 const t=c/(-k+Math.sqrt(disc));
 if(t<=1)return t;
}

function strike(hunt,ctx){
 const {a,head,from,target}=hunt;
 if(!target||!active(a,ctx)||ctx.time<a.digestUntil)return;
 const {p}=target;
 if(!active(p,ctx)||!fitsGape(a,p))return;
 resolveFishSpine(a.fishSpine);
 const end=fishHead(a);
 const radius=.5*min(p.width,p.height,p.len);
 const t=firstContact(head.lip,end.lip,target.from,p,head.radius+radius);
 if(t==null)return;
 const lip=mix(head.lip,end.lip,t);
 if(!openWater(ctx,mix(from,a,t),lip,head.radius)||
    !openWater(ctx,lip,mix(target.from,p,t),radius))return;
 return {a,p,t,foodClass:target.foodClass};
}

// Competing fish can intercept the same moving animal. Resolve the earliest
// crossing first, after local feeding, growth and both movement solves.
export function settleHunts(ctx){
 if(!ctx.hunts?.size||ctx.paused)return 0;
 const strikes=[];
 let count=0;
 for(const hunt of ctx.hunts.values()){
  const hit=strike(hunt,ctx);
  if(hit)strikes.push(hit);
 }
 const eco=ctx.ecology;
 strikes.sort((l,r)=>l.t-r.t||l.a.id-r.a.id);
 for(const {a,p,foodClass} of strikes){
  const b=eco.origins.rafts.visitors?.[p.speciesId];
  if(!active(p,ctx)||!b||!(eco.foodAt(a.guild,a.foodSector)>.02))continue;
  const meal=withdrawVisitor(p,b);
  if(!(meal>0))continue;
  const losses=b.predators??={};
  losses[a.guild]=(losses[a.guild]??0)+meal;
  eco.recordVisitorMeal(a.guild,p.speciesId,foodClass,meal,p.foodSector);
  // Inelastic capture. The swallowed tissue enters the unresolved food
  // pools moving at the common velocity. Reserves are energy equivalents.
  const mass=animalMass(a),body=animalMass(p),share=body/(mass+body);
  pushAnimal(a,(p.vx-a.vx)*share,(p.vy-a.vy)*share,(p.vz-a.vz)*share);
  // A full stomach holds 5% of body mass in this model.
  finishCapture(a,p,min(1,meal*PATCH_COUNT/(.05*mass)),ctx.time,foodClass);
  count++;
 }
 return count;
}
