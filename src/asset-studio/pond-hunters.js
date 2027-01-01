import {pondSites} from './pond-visitors.js';
import {frame,hindLeg,backswimmerPose} from './backswimmer-body.js';

// Body proportions are fractions of adult length. Clearance for a
// hunting stroke, preferred depth (m) and cruising effort differ from
// the outline of the animal. An ambusher only rows to recover position.
export const rowers={
 backswimmer:{length:.011,spread:.004,clearance:1.5,room:3,depth:.106,range:.054,cruise:.56,pursuit:.38,wait:0,
  capacity:.055,reach:.112,pose:backswimmerPose,contacts:p=>[0,1,3,4].map(i=>p.legs[i].tip)},
 'diving-beetle':{length:.019,spread:.011,clearance:1.25,room:2,depth:.078,range:.05,cruise:.68,pursuit:.26,wait:0,
  capacity:.062,reach:.061,pose:hunterPose,contacts:p=>p.jaws.map(j=>j.tip),
  stroke:{arc:.69,reach:.74,hipY:-.036,hipZ:.195,hz:8,bladeArea:.051,ventY:.112,ventX:.47}},
 'giant-water-bug':{length:.034,spread:.021,clearance:.51,room:.92,depth:.026,range:.011,cruise:0,pursuit:.82,wait:1.8,
  capacity:.049,reach:.052,pose:hunterPose,contacts:p=>[p.legs[0].tip,p.legs[3].tip],
  stroke:{arc:.68,reach:.61,hipY:-.034,hipZ:.173,hz:5.6,bladeArea:.028,ventY:.05,ventX:.593}}
};

export function pondHunterSites(swales,rng,key){
 return [
  ...pondSites(swales,rng,key,'diving-beetle','Predaceous diving beetle','Dytiscidae',1.32,.74),
  ...pondSites(swales,rng,key,'giant-water-bug','Giant water bug','Belostomatidae',1.9,.86)
 ];
}

// The jaw and hook close by rotation. Pitch the entire chain below
// the head while closing, preserving each link's length.
function fold(point,x,y,z,pitch,links){
 const chain=[point(x,y,z)];
 let f=0;
 for(const [length,angle] of links){
  f+=length*Math.cos(angle);
  z+=length*Math.sin(angle);
  chain.push(point(x+f*Math.cos(pitch),y-f*Math.sin(pitch),z));
 }
 return chain;
}

export function hunterPose(a){
 const {point:p,head:h}=frame(a,a.size*(a.sizeScale??1)),s=a.oars;
 const legs=[],jaws=[],g=s.grip;
 for(const side of [-1,1]){
  const b=(x,y,z)=>p(x,y,side*z),face=(x,y,z)=>h(x,y,side*z);
  if(a.kind==='diving-beetle'){
   const [root,elbow,tip]=fold(face,.114,-.042,.061,.13,
    [[.068,.24-.52*g],[.043,-.75-.3*g]]);
   jaws.push({root,elbow,tip});
   legs.push({root:b(.23,-.053,.112),knee:b(.304,-.115,.261),
    foot:b(.466,-.128,.216),tip:b(.505,-.117,.162)});
  }else{
   // Hooked tibiae fold against the broad femur below the beak.
   const [root,knee,foot,tip]=fold(b,.256,-.041,.109,.09+.25*g,
    [[.291,.854+.19*g],[.248,-.34-.59*g],[.18,-2.275+.18*g]]);
   legs.push({root,knee,foot,tip});
  }
  legs.push({root:b(.075,-.061,.134),knee:b(.161,-.071,.325),
   foot:b(.137,-.107,.43),tip:b(.037,-.114,.467)},hindLeg(s,side,p));
 }
 return {point:p,head:h,legs,jaws};
}
