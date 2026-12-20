import {CatmullRomCurve3,Matrix3,Matrix4,Quaternion,Triangle,Vector3} from 'three';
import {sweep} from './coastal-curves.js';

const xyz=p=>new Vector3().fromArray(p);
export function shapePoints(points,simplify,limit=64){
 const result=[points[0]];
 let leastChange=Infinity,leastIndex=1;
 for(let i=1;i<points.length-1;i++){
  if(simplify){
   // Retain corners and deliberate pressure changes during decimation.
   const before=xyz(points[i]).sub(xyz(points[i-1])).normalize();
   const after=xyz(points[i+1]).sub(xyz(points[i])).normalize();
   const bend=1-before.dot(after);
   const widthError=Math.abs(points[i][3]-.5*(points[i-1][3]+points[i+1][3]));
   if(bend+widthError<leastChange){
    leastChange=bend+widthError;
    leastIndex=i;
   }
   if(points[i].slice(4).some((v,k)=>v!==(points[i-1][4+k]??1)||v!==(points[i+1][4+k]??1))||i%2===0||bend>.18||widthError>.12)result.push(points[i]);
  }else{
   result.push(points[i].map((v,k)=>k>=3?v:.5*v+.25*(points[i-1][k]+points[i+1][k])));
  }
 }
 result.push(points.at(-1));
 if(result.length>limit){
  // Reserve room for the next sample even on a very jagged stroke.
  result.splice(leastIndex,1);
 }
 return result;
}

// Points are in metres in the attachment frame. Transport the cross-section
// with the tangent, so an inflection never changes which face is uppermost.
export function curveSurface(mark){
 const {points,radius,section,twist,flatten,taper}=mark;
 // Interpolate each connected run independently. A disconnected end
 // must never steer the spline or the end cap of its former neighbour.
 if(mark.segments?.some(e=>e.cut)){
  const out={positions:[],normals:[],lobes:[],indices:[]};
  let start=0;
  const last=points.length-1;
  for(let end=0;end<=last;end++){
   if(end<last&&!mark.segments[end].cut)continue;
   if(end>start){
    const firstWidth=1-taper*start/last;
    const span=curveSurface({...mark,segments:null,points:points.slice(start,end+1),
     directors:mark.directors?.slice(start,end),radius:radius*firstWidth,
     taper:taper*(end-start)/last/firstWidth,twist:twist*(end-start)/last});
    const shift=out.positions.length/3;
    for(const id of span.indices)out.indices.push(id+shift);
    for(let i=0;i<span.lobes.length;i+=2)out.lobes.push((start+(end-start)*span.lobes[i])/last,span.lobes[i+1]);
    out.positions.push(...span.positions);out.normals.push(...span.normals);
   }
   start=end+1;
  }
  return out;
 }
 const path=new CatmullRomCurve3(points.map(xyz));
 const tube=section==='tube',sides=tube?10:3;
 const steps=Math.max(8,4*(points.length-1),Math.ceil(Math.abs(twist)/12));
 const positions=[],normals=[],lobes=[],indices=[];
 const axis=new Vector3(1,0,0),side=new Vector3(0,0,1),transport=new Quaternion();
 function frame(t){
  const tangent=path.getTangent(t);
  if(tangent.lengthSq()<1e-10)tangent.copy(axis);
  side.applyQuaternion(transport.setFromUnitVectors(axis,tangent)).normalize();
  axis.copy(tangent);
  const lateral=side.clone();
  if(mark.directors){
   const u=Math.max(0,Math.min(mark.directors.length-1,t*(points.length-1)-.5)),i=Math.floor(u);
   lateral.copy(mark.directors[i]).lerp(mark.directors[Math.min(i+1,mark.directors.length-1)],u-i);
   lateral.addScaledVector(axis,-lateral.dot(axis));
   if(lateral.lengthSq()<1e-10)lateral.copy(side);
   lateral.normalize();
  }
  lateral.applyAxisAngle(axis,twist*t*Math.PI/180);
  const up=lateral.clone().cross(axis);
  const u=t*(points.length-1),i=Math.min(points.length-2,Math.floor(u));
  const width=points[i][3]+(u-i)*(points[i+1][3]-points[i][3]);
  return {point:path.getPoint(t),lateral,up,r:radius*width*Math.max(.01,1-taper*t)};
 }
 sweep(frame,steps,sides,({point,lateral,up,r},t,x,y)=>{
  const id=positions.length/3;
  const height=1-.96*flatten;
  const position=point.clone().addScaledVector(lateral,r*x).addScaledVector(up,r*y*height);
  const normal=tube?lateral.clone().multiplyScalar(x).addScaledVector(up,y/height):up.clone().addScaledVector(lateral,.36*x*height);
  positions.push(...position.toArray());normals.push(...normal.normalize().toArray());lobes.push(t,x);
  return id;
 },indices);
 if(tube){
  for(let j=1;j<sides-1;j++){
   const end=steps*sides;
   indices.push(0,j+1,j,end,end+j,end+j+1);
  }
 }
 return {positions,normals,lobes,indices};
}

// Intersect the same swept triangles used for drawing, including twist,
// nonuniform parent transforms, both faces of a ribbon and both tube ends.
export function hitCurve(ray,geometry,matrix,root,dir,up,side){
 const transform=matrix.clone().multiply(new Matrix4().makeBasis(dir,up,side).setPosition(root));
 const local=ray.clone().applyMatrix4(transform.clone().invert());
 const tri=new Triangle(),hit=new Vector3(),index=geometry.index.array;
 let nearest=null;
 for(let i=0;i<index.length;i+=3){
  tri.setFromAttributeAndIndices(geometry.attributes.position,index[i],index[i+1],index[i+2]);
  if(!local.intersectTriangle(tri.a,tri.b,tri.c,false,hit))continue;
  hit.applyMatrix4(transform);
  const distance=hit.distanceTo(ray.origin);
  if(!nearest||distance<nearest.distance)nearest={point:hit.clone(),distance,normal:tri.getNormal(new Vector3()).applyNormalMatrix(new Matrix3().getNormalMatrix(transform))};
 }
 return nearest;
}

export function updateCurveSize(m){
 const span=Math.max(...m.points.map(p=>Math.hypot(p[0],p[1],p[2])));
 m.length=Math.max(.035,Math.min(4,span));
 m.width=Math.max(.04,Math.min(.9,m.radius/m.length));
}

export function readSection($){
 const rod=$('curve-physics')?.value==='xpbd'?{rodModel:'xpbd',rodMount:$('curve-mount').value,rodEndMass:+$('curve-load').value,rodFriction:+$('curve-friction').value}:{};
 return {...rod,section:$('curve-section').value,radius:+$('curve-radius').value,
  twist:+$('curve-twist').value,flatten:+$('curve-flatten').value,taper:+$('curve-taper').value,
  flex:+$('mark-flex').value};
}

export function editPoints($,mark){
 if($('curve-physics')){
  $('curve-physics').value=mark.rodModel??'cantilever';$('curve-physics').onchange?.();
  $('curve-mount').value=mark.rodMount??'clamp';
  $('curve-load').value=mark.rodEndMass??0;$('curve-friction').value=mark.rodFriction??.45;
 }
 const list=$('curve-point');
 const prev=list.value;
 list.replaceChildren(...mark.points.map((_,i)=>new Option('Point '+(i+1),String(i))).slice(1));
 list.value=String(Math.min(mark.points.length-1,+prev||1));
 list.onchange=()=>{
  const point=mark.points[+list.value];
  for(const [i,name] of ['x','y','z','width','bend','strength'].entries())$('curve-'+name).value=Number((point[i]??1).toFixed(5));
 };
 list.onchange();
 for(const key of ['section','radius','twist','flatten','taper']){
  const input=$('curve-'+key);
  input.value=mark[key];input.oninput?.();
 }
}

export function editCurve($,mark,action){
 const points=mark.points.map(p=>p.slice()),index=+$('curve-point').value;
 if(!index||!points[index])return null;
 for(const [i,key] of ['x','y','z','width','bend','strength'].entries()){
  const el=$('curve-'+key);
  if(!el.reportValidity())return null;
  points[index][i]=+el.value;
 }
 const result={...mark,...readSection($),points:action?shapePoints(points,action==='simplify'):points};
 if($('curve-physics')?.value==='cantilever'){
  for(const key of ['rodModel','rodMount','rodEndMass','rodFriction'])delete result[key];
 }
 if(result.points.some((p,i)=>i&&xyz(p).distanceTo(xyz(result.points[i-1]))<.0001))return null;
 updateCurveSize(result);
 return result;
}
