import {Vector3,CatmullRomCurve3} from 'three';

// Lay out a slipped clove hitch on the developed surface of a cylinder.
// The diagonal rides over the standing end and both legs of a bight.
// These are initial positions only. Both ends are free from the first tick.
export function slippedHitch(base,angle,R,r){
 const radial=new Vector3(Math.cos(angle),0,Math.sin(angle));
 const side=new Vector3(-radial.z,0,radial.x),up=new Vector3(0,1,0);
 const path=[];
 function point(x,y,lift=0,extra=0){
  const a=x*r/R;
  path.push(base.clone().addScaledVector(up,(y+7.5)*r)
   .addScaledVector(radial,(R+r*lift)*Math.cos(a))
   .addScaledVector(side,(R+r*lift)*Math.sin(a)+extra*r));
 }
 function turn(x0,y0,x1,y1){
  const end=2*Math.PI*R/r+x1;
  for(let i=1;i<=24;i++){
   const t=i/24;
   point(x0+(end-x0)*t,y0+(y1-y0)*(.5-.5*Math.cos(Math.PI*t)));
  }
 }
 point(-6,-6.1,26,-4);point(-6,-5,19,-4);point(-6,-2,11,-3);
 point(-6,0,4,-2);point(-5,0);point(0,0);point(6,0);
 turn(6,0,-7,-3.1);
 point(-5,-2,1.1);point(-3,0,2.3);point(0,3,2.5);point(3,6,2.3);point(5,8,1.2);point(7,9);
 turn(7,9,-7,3);
 point(-4,3);point(0,3);point(5,3);
 point(6,3,2,1);point(6,2.6,5,4);point(6,3,6,7);
 point(6,4.5,6,8.4);point(6,6,6,7);point(6,6,5,4);point(6,6,2,1);
 point(5,6);point(0,6);point(-6,6);
 point(-7,6,4,-2);point(-7,4,8,-6);point(-7,0,11,-10);point(-7,-5.9,13,-15);
 const curve=new CatmullRomCurve3(path);
 curve.arcLengthDivisions=800;
 return curve.getSpacedPoints(Math.ceil(curve.getLength()/(2.17*r)));
}

// The loose path spans 15.1 radii vertically, plus a radius each side
// and room for the bends.
const gauge=.325,span=18;
export function hitchClearance(rad){
 return rad*span*gauge;
}

export function windCord(base,angle,rad,waist,begin,segment,item,rows,clearance=Infinity){
 const radius=rad*gauge;
 const start=base.clone();
 start.y+=Math.max(0,Math.min(waist-10*radius,clearance-base.y-span*radius));
 const points=slippedHitch(start,angle,3*rad+radius,radius);
 // Include both free tails in the broad phase, at any winding scale.
 const reach=points.reduce((r,p)=>Math.max(r,p.distanceTo(base)+radius),0);
 const g=begin(base.x,base.z,Math.max(.3,reach),0,false);g.baseH=base.y;
 g.cord={points:points.map(p=>p.toArray()),radius,strain:.082};
 g.sections=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],id=Math.floor((i-1)/9);
  const k=g.sections[id]??={id,parent:id-1,mass:0,lobes:[]};
  const mass=a.distanceTo(b)*Math.PI*radius**2*270;
  k.mass+=mass;k.lobes.push(rows.length);
  segment(...a.toArray(),...b.toArray(),radius*.87,[1.07,.89,.62],.9,15,1.52);
  rows.at(-1).twine=true;
  rows.at(-1).section=id;g.mass+=mass;
 }
 for(const k of g.sections){
  const e=rows[k.lobes[Math.floor(k.lobes.length/2)]];
  k.index=item({x:e.cx,y:e.cy,z:e.cz,r:rad*1.6,materialId:'reed-husk',label:'Reed cord'});
 }
 return g.id;
}
