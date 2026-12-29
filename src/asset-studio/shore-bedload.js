// Roll the whole piece about its deposited position under the current wave.
import {remaining} from './coastal-deposits.js';
import {resolved} from './island-shore/gel-layers.js';
import {stretchFold} from './island-shore/gel-cohesion.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';
import {DEPOSIT_REACH} from './shore-deposits.js';

const STROKE_REACH=1.35;
export const MAX_SWASH_TRAVEL=DEPOSIT_REACH+STROKE_REACH;

// Equivalent ellipsoid for consistency between bedload and carried mass.
export function grainMass(length,thickness,relativeDensity){
 return Math.PI/6*length*length*.75*thickness*relativeDensity*1000;
}

// A flat grain skids farther per turn. Express the background rotation
// as a signed rolling distance so differently shaped stones can share it.
export const rollingFraction=(length,thickness)=>Math.min(1,2.1*(thickness/length)**1.3);
export function grainRoll({length,thickness,roll},distance=1){
 return distance*(roll??rollingFraction(length,thickness))/(.5*Math.sqrt(length*thickness));
}

export function looseGrain(length, thickness, relativeDensity, normal, bay) {
 const side=bay?-1:1;
 const slopeX=-normal.nx/normal.ny,slopeZ=-normal.nz/normal.ny;
 // Follow the local beach face, including a modest deflection around berms.
 const x=side*INLAND_DIR_X+.9*slopeX,z=side*INLAND_DIR_Z+.9*slopeZ,n=Math.hypot(x,z);
 return {ux:x/n,uz:z/n,slopeX,slopeZ,length,thickness,relativeDensity};
}

export function swashTravel(grain, bed, water, stillWater) {
 const {length,thickness,relativeDensity}=grain;
 const depth=water-bed,meanDepth=stillWater-bed;
 // The thin leading film runs past a particle before it has enough head
 // to overcome its submerged weight. Backwash loses purchase in that film.
 const resistance=.005+.95*thickness*(relativeDensity-1);
 const stroke=Math.max(0,depth-resistance)-Math.max(0,meanDepth-resistance);
 const excess=Math.max(0,Math.abs(stroke)-.28*resistance);
 if(!excess)return 0;
 const bedSlope=Math.max(0,grain.slopeX*grain.ux+grain.slopeZ*grain.uz);
 const mobility=1/(1+4.8*length*(relativeDensity-1));
 const run=mobility*excess/(.17+bedSlope)/(1+1.6*Math.max(0,meanDepth));
 return Math.sign(stroke)*STROKE_REACH*Math.tanh(run/STROKE_REACH);
}

function rotate(out,index,x,y,z,ux,uz,c,s,q){
 if(q){
  // Rotate all three covariance axes and every part about the same pivot.
  const a=2*(q.y*z-q.z*y),b=2*(q.z*x-q.x*z),d=2*(q.x*y-q.y*x);
  out[index]=x+q.w*a+q.y*d-q.z*b;
  out[index+1]=y+q.w*b+q.z*a-q.x*d;
  out[index+2]=z+q.w*d+q.x*b-q.y*a;
  return;
 }
 // Roll about the horizontal axis perpendicular to travel (omega x up).
 const along=x*ux+z*uz,delta=(c-1)*along+s*y;
 out[index]=x+ux*delta;out[index+1]=c*y-s*along;out[index+2]=z+uz*delta;
}

export function bedloadHeight(land,sand,x,z){
 const base=sand?.base??sand,substrate=land._baseLandForSand??land;
 if(base?.driftHeight&&substrate.faunaHeight)return substrate.faunaHeight(x,z)+base.driftHeight(x,z)+(sand.offset?.(x,z)??0);
 return sand?.height?.(x,z)??(land.faunaHeight?.(x,z)??land.height(x,z))+(sand?.offset?.(x,z)??0);
}

// Use the same excursion for the rolled geometry and animals sensing its motion.
const initialDrift=new WeakMap();
export function grainTravel(g,sea,land,sand,manual,recordRelease=false){
 const free=freeTravel(g,sea,land,sand,manual,recordRelease);
 const b=g.tangle;
 if(!b||manual||b.manual||!sea)return free;
 // In weak wash the two strands share momentum. Differential swash
 // gradually pulls the tangle open. Never tow a distant clump back.
 const other=freeTravel(b,sea,land,sand);
 const stretch=Math.hypot(g.grain.ux*free-b.grain.ux*other,g.grain.uz*free-b.grain.uz*other);
 const weight=Math.max(0,1-(stretch/.19)**2);
 return free+(other-free)*weight*weight*b.mass/(g.mass+b.mass);
}
function freeTravel(g,sea,land,sand,manual,recordRelease){
 const grain=g.grain;
 const x=g.x+(manual?.dx??0),z=g.z+(manual?.dz??0);
 if(!sea||(manual?.onSand&&!(grain.stone&&sea.stones)))return 0;
 const carried=manual?.swashHeld&&(manual.held||!manual.sleeping);
 if(carried)return manual.swashHeld.travel;
 if(sea.stones&&(grain.stone||sea.stones.body(g)))return sea.stones.distance(g);
 const {ux,uz,slopeX,slopeZ,thickness,relativeDensity}=grain;
 const heightAt=(px,pz)=>bedloadHeight(land,sand,px,pz);
 const releasing=manual?.swashHeld&&manual.swashReleaseTime===undefined;
 const origin=releasing?manual.swashHeld.travel:(manual?.depositOrigin??0);
 const rx=x+ux*origin,rz=z+uz*origin;
 // A moved grain starts a new transport history on its new patch of bed.
 // Ordinary dry grains use their immutable substrate elevation, so camera
 // movement or an idle render cannot change a previous deposit.
 const base=sand?.base??sand;
 let anchorBed=manual?heightAt(rx,rz):g.baseH;
 if(!manual&&base?.depositedBed){
  let site=initialDrift.get(g);
  if(!site||site.bed!==base.depositedBed||site.relief!==base.aeolian||site.x!==rx||site.z!==rz){
   site={bed:base.depositedBed,relief:base.aeolian,x:rx,z:rz,h:base.driftHeight(rx,rz,base.depositedBed)};
   initialDrift.set(g,site);
  }
  anchorBed+=site.h;
 }
 const coast=sea.coastal,decay=coast?.waveDecayLen;
 if(g.exposureX!==rx||g.exposureZ!==rz||g.exposureDecay!==decay||g.exposureLand!==coast?.land){
  g.exposure=sea.coastalAttenuation?.(rx,rz);
  g.exposureX=rx;g.exposureZ=rz;g.exposureDecay=decay;g.exposureLand=coast?.land;
 }
 const datum=(sea.seaLevel??0)*(g.exposure?.tideFactor??1);
 const cumulative=(grain.mobility??1)*(sea.shoreDeposits?.displacement(anchorBed,thickness*(relativeDensity-1),g.exposure?.waveFactor??1,slopeX*ux+slopeZ*uz)??0);
 if(releasing&&recordRelease){
  manual.depositOrigin=origin;manual.depositAtRelease=cumulative;
  manual.swashReleaseTime=sea.time;
 }
 const rest=manual?Math.max(-DEPOSIT_REACH,Math.min(DEPOSIT_REACH,origin+cumulative-(releasing?cumulative:(manual.depositAtRelease??0)))):cumulative;
 const px=x+ux*rest,pz=z+uz*rest;
 const bed=heightAt(px,pz),water=sea.height(px,pz);
 let stroke=(grain.mobility??1)*swashTravel(grain,bed,water,datum);
 if(stroke>0&&heightAt(px+ux*stroke,pz+uz*stroke)>water){
  let lo=0,hi=stroke;
  for(let i=0;i<6;i++){
   const m=(lo+hi)/2;
   if(heightAt(px+ux*m,pz+uz*m)<=water)lo=m;else hi=m;
  }
  stroke=lo;
 }
 let travel=rest+stroke;
 // When a handled piece comes to rest, take up its new wash continuously.
 if(manual?.swashHeld){
  const t=Math.min(1,Math.max(0,(sea.time-(manual.swashReleaseTime??sea.time))/.45));
  travel+=(manual.swashHeld.travel-travel)*(1-t*t*(3-2*t));
  if(recordRelease&&t===1){delete manual.swashHeld;delete manual.swashReleaseTime;}
 }
 return travel;
}

// A reversal can bring the centre back to its origin while the grain
// is still turning. Drawing, collision and footing need the same pose.
export const hasBedPose=p=>!!(p?.travel||p?.rotation||p?.angle);

// The whole shell (including its spire) has one pivot.
const upright={x:0,y:0,z:0,w:1};
export function bedloadPose(load,sea,land,sand,manual,stock){
 const {group:g,grain,parts,pose}=load;
 const x=g.x+(manual?.dx??0),z=g.z+(manual?.dz??0);
 const {ux,uz,length,thickness}=grain;
 const carried=manual?.swashHeld&&(manual.held||!manual.sleeping);
 const heightAt=(px,pz)=>bedloadHeight(land,sand,px,pz);
 const body=(sea?.stones??sea?.previewShingle)?.body(g);
 const travel=body?.travel??grainTravel(g,sea,land,sand,manual,true);
 const depth=g.deposit?(body?.thickness??thickness*remaining(g.deposit,stock)):thickness;
 const q=pose.rotation=body?.rotation??(depth!==thickness?upright:undefined);
 pose.hidden=g.deposit&&(body?body.dormant:depth<resolved);
 const scale=g.deposit?depth/thickness:1;
 pose.revision=body?.revision;
 pose.lift=body?.lift??0;
 pose.skipper=body?.skipper;
 const rolled=!body&&!manual&&grain.stone?sea?.stones?.rollingDistance?.(g):undefined;
 const angle=body?.angle??grainRoll(grain,rolled??travel);
 if(!q&&!travel&&!angle)return pose.identity();
 // bindBedload owns the source lobes for the lifetime of this shape.
 // Position, bed and lift can change independently of orientation. Keep
 // covariance axes in the pivot frame until that frame actually rotates.
 const {slopeX,slopeZ}=grain;
 const cache=load.projection;
 const rigid=!body?.mat&&!body?.gel&&!g.deposit;
 const reuse=rigid&&cache&&cache.slopeX===slopeX&&cache.slopeZ===slopeZ&&
  (q?cache.quat&&q.x===cache.x&&q.y===cache.y&&q.z===cache.z&&q.w===cache.w:
   !cache.quat&&angle===cache.angle&&cache.ux===ux&&cache.uz===uz);
 let restBottom,rotatedBottom;
 if(reuse){
  restBottom=cache.rest;rotatedBottom=cache.bottom;
 }else{
  const c=q?1:Math.cos(angle),s=q?0:Math.sin(angle),pivot=parts[0].source;
  const height=(x,y,z)=>y-slopeX*x-slopeZ*z;
  restBottom=rotatedBottom=Infinity;
  for(const {source:e,rotated:v} of parts){
   const rise=g.deposit?(scale-1)*(e.elevation-pivot.elevation):0;
   rotate(v,0,e.cx-pivot.cx,e.cy-pivot.cy+rise,e.cz-pivot.cz,ux,uz,c,s,q);
   rotate(v,3,e.ax,e.ay,e.az,ux,uz,c,s,q);
   rotate(v,6,e.bx,e.by,e.bz,ux,uz,c,s,q);
   // Deposition and depletion change the thickness along the material
   // normal, including when the piece is tilted in a hand.
   rotate(v,9,e.nx*scale,e.ny*scale,e.nz*scale,ux,uz,c,s,q);
   // A short-lived compression spreads laterally at fixed volume.
   if(body?.gel&&body.squeeze>.001){
    const h=1-body.squeeze,r=1/Math.sqrt(h);
    for(let i=3;i<12;i+=3){v[i]*=r;v[i+1]*=h;v[i+2]*=r;}
   }
   restBottom=Math.min(restBottom,height(e.cx-pivot.cx,e.cy-pivot.cy,e.cz-pivot.cz)
     -Math.hypot(height(e.ax,e.ay,e.az),height(e.bx,e.by,e.bz),height(e.nx,e.ny,e.nz)));
   rotatedBottom=Math.min(rotatedBottom,height(v[0],v[1],v[2])
     -Math.hypot(height(v[3],v[4],v[5]),height(v[6],v[7],v[8]),height(v[9],v[10],v[11])));
  }
  if(rigid){
   const t=load.projection??={};
   t.quat=!!q;t.x=q?.x;t.y=q?.y;t.z=q?.z;t.w=q?.w;
   t.angle=angle;t.ux=ux;t.uz=uz;t.slopeX=slopeX;t.slopeZ=slopeZ;
   t.rest=restBottom;t.bottom=rotatedBottom;
  }else load.projection=null;
 }
 pose.travel=travel;pose.angle=angle;
 pose.dx=body?.dx??ux*travel;pose.dz=body?.dz??uz*travel;
 if(carried)pose.bedRise=manual.swashHeld.bedRise??0;
 else if(manual?.onSand&&body&&sea?.stones?.bed)
  pose.bedRise=sea.stones.bed(x+pose.dx,z+pose.dz)-(g.baseH+manual.dy+(g.seat??0));
 else if(body)pose.bedRise=(body.floor??heightAt(body.px,body.pz))-g.baseH-(manual?.dy??0)-(manual?g.seat??0:0);
 else pose.bedRise=heightAt(x+pose.dx,z+pose.dz)-heightAt(x,z);
 pose.dy=carried?manual.swashHeld.dy:pose.bedRise+restBottom-rotatedBottom+pose.lift;
 if(body?.mat&&parts.length>1)stretchFold(body,load);
 return pose;
}

export function bindBedload(tile,g){
 const pose={travel:0,dx:0,dy:0,dz:0,angle:0,bedRise:0,identity(){this.bedRise=this.travel=this.dx=this.dy=this.dz=this.angle=0;return this;}};
 const load={group:g,grain:g.grain,pose,parts:[],stamp:-1};
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  const part={source:e,load,rotated:new Float64Array(12)};
  load.parts.push(part);
  e.movingPart=part;
 }
 for(const i of g.itemIndices)tile.items[i].load=load;
 g.load=load;
 return load;
}

export function writeMovingPart(geometry,index,load,part){
 const e=part.source,v=part.rotated,p=load.pose,center=load.parts[0].source,a=geometry.attributes;
 if(p.hidden){
  a.propAxisA.setXYZ(index,0,0,0);a.propAxisB.setXYZ(index,0,0,0);a.propAxisC.setXYZ(index,0,0,0);
  return;
 }
 if(hasBedPose(p)){
  if(part.proxy){
   // Use the original load's pivot and contact lift, even for merged strokes.
   const {ux,uz}=load.grain,c=Math.cos(p.angle),s=Math.sin(p.angle),q=p.rotation;
   rotate(v,0,e.cx-center.cx,e.cy-center.cy,e.cz-center.cz,ux,uz,c,s,q);
   rotate(v,3,e.ax,e.ay,e.az,ux,uz,c,s,q);
   rotate(v,6,e.bx,e.by,e.bz,ux,uz,c,s,q);
   rotate(v,9,e.nx,e.ny,e.nz,ux,uz,c,s,q);
  }
  a.propCenter.setXYZ(index,center.cx+p.dx+v[0],center.cy+p.dy+v[1],center.cz+p.dz+v[2]);
  a.propAxisA.setXYZ(index,v[3],v[4],v[5]);a.propAxisB.setXYZ(index,v[6],v[7],v[8]);a.propAxisC.setXYZ(index,v[9],v[10],v[11]);
 }else{
  a.propCenter.setXYZ(index,e.cx,e.cy,e.cz);
  a.propAxisA.setXYZ(index,e.ax,e.ay,e.az);a.propAxisB.setXYZ(index,e.bx,e.by,e.bz);a.propAxisC.setXYZ(index,e.nx,e.ny,e.nz);
 }
}
