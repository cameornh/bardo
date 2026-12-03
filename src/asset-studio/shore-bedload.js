// A shallow swash sheet displaces loose bed material as it climbs the beach.
// Solve its local excursion from the live water head. Evaluating an absolute
// pose lets an infinite procedural coast keep moving through tile evictions.
import {INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';

export const MAX_SWASH_TRAVEL=1.35;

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
 return Math.sign(stroke)*MAX_SWASH_TRAVEL*Math.tanh(run/MAX_SWASH_TRAVEL);
}

function rotate(out,index,x,y,z,ux,uz,c,s){
 // Roll about the horizontal axis perpendicular to travel (omega x up).
 const along=x*ux+z*uz,delta=(c-1)*along+s*y;
 out[index]=x+ux*delta;out[index+1]=c*y-s*along;out[index+2]=z+uz*delta;
}

function bedloadHeight(land,sand,x,z){
 return sand?.height?.(x,z)??(land.faunaHeight?.(x,z)??land.height(x,z))+(sand?.offset(x,z)??0);
}

// Use the same excursion for the rolled geometry and animals sensing its motion.
export function grainTravel(g,sea,land,sand,manual,recordRelease=false){
 const grain=g.grain;
 const x=g.x+(manual?.dx??0),z=g.z+(manual?.dz??0);
 const bed=g.baseH+(manual?.dy??0);
 if(!sea)return 0;
 const carried=manual?.swashHeld&&(manual.held||!manual.sleeping);
 const tide=sea.seaLevel??0;
 const datum=tide===0?0:tide*(sea.coastalAttenuation?.(x,z)?.tideFactor??1);
 const water=carried?0:sea.height(x,z);
 let travel=carried?manual.swashHeld.travel:swashTravel(grain,bed,water,datum);
 const {ux,uz}=grain;
 const heightAt=(px,pz)=>bedloadHeight(land,sand,px,pz);
 // Keep the leading edge on the wet side of raised banks and sand edits.
 if(!carried&&travel>0&&heightAt(x+ux*travel,z+uz*travel)>water){
  let lo=0,hi=travel;
  for(let i=0;i<6;i++){
   const m=(lo+hi)/2;
   if(heightAt(x+ux*m,z+uz*m)<=water)lo=m;else hi=m;
  }
  travel=lo;
 }
 // When a handled piece comes to rest, take up its new wash continuously.
 if(!carried&&manual?.swashHeld){
  if(recordRelease)manual.swashReleaseTime??=sea.time;
  const t=Math.min(1,Math.max(0,(sea.time-(manual.swashReleaseTime??sea.time))/.45));
  travel+=(manual.swashHeld.travel-travel)*(1-t*t*(3-2*t));
  if(recordRelease&&t===1){delete manual.swashHeld;delete manual.swashReleaseTime;}
 }
 return travel;
}

// The whole shell (including its spire) has one pivot and one bed contact.
export function bedloadPose(load,sea,land,sand,manual){
 const {group:g,grain,parts,pose}=load;
 const x=g.x+(manual?.dx??0),z=g.z+(manual?.dz??0);
 const {ux,uz,length,thickness}=grain;
 const carried=manual?.swashHeld&&(manual.held||!manual.sleeping);
 const heightAt=(px,pz)=>bedloadHeight(land,sand,px,pz);
 const travel=grainTravel(g,sea,land,sand,manual,true);
 if(!travel)return pose.identity();
 const rollFraction=Math.min(1,2.1*(thickness/length)**1.3);
 const angle=travel*rollFraction/(.5*Math.sqrt(length*thickness));
 const c=Math.cos(angle),s=Math.sin(angle),pivot=parts[0].source;
 let restBottom=Infinity,rotatedBottom=Infinity;
 for(const {source:e,rotated:v} of parts){
  rotate(v,0,e.cx-pivot.cx,e.cy-pivot.cy,e.cz-pivot.cz,ux,uz,c,s);
  rotate(v,3,e.ax,e.ay,e.az,ux,uz,c,s);
  rotate(v,6,e.bx,e.by,e.bz,ux,uz,c,s);
  rotate(v,9,e.nx,e.ny,e.nz,ux,uz,c,s);
  const {slopeX,slopeZ}=grain;
  const height=(x,y,z)=>y-slopeX*x-slopeZ*z;
  restBottom=Math.min(restBottom,height(e.cx-pivot.cx,e.cy-pivot.cy,e.cz-pivot.cz)
    -Math.hypot(height(e.ax,e.ay,e.az),height(e.bx,e.by,e.bz),height(e.nx,e.ny,e.nz)));
  rotatedBottom=Math.min(rotatedBottom,height(v[0],v[1],v[2])
    -Math.hypot(height(v[3],v[4],v[5]),height(v[6],v[7],v[8]),height(v[9],v[10],v[11])));
 }
 pose.travel=travel;pose.angle=angle;pose.dx=ux*travel;pose.dz=uz*travel;
 pose.bedRise=carried?(manual.swashHeld.bedRise??0):heightAt(x+pose.dx,z+pose.dz)-heightAt(x,z);
 pose.dy=carried?manual.swashHeld.dy:pose.bedRise+restBottom-rotatedBottom;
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
 if(p.travel){
  a.propCenter.setXYZ(index,center.cx+p.dx+v[0],center.cy+p.dy+v[1],center.cz+p.dz+v[2]);
  a.propAxisA.setXYZ(index,v[3],v[4],v[5]);a.propAxisB.setXYZ(index,v[6],v[7],v[8]);a.propAxisC.setXYZ(index,v[9],v[10],v[11]);
 }else{
  a.propCenter.setXYZ(index,e.cx,e.cy,e.cz);
  a.propAxisA.setXYZ(index,e.ax,e.ay,e.az);a.propAxisB.setXYZ(index,e.bx,e.by,e.bz);a.propAxisC.setXYZ(index,e.nx,e.ny,e.nz);
 }
}
