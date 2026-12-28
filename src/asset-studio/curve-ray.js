import {projectionGLSL} from './vertex-wobble.js';
import {studioSpectralGLSL} from './spectral-studio-light.js';
import {finishIndex} from './spectral-optics.js';
import * as T from 'three';
import {pigmentColor} from './surface-pigment.js';
import {spline,strokeFrame} from './curve-tree.js';
import {reflectedSurfaceClip} from './wave-surface.js';

// Finite line sweep. End balls close each conical envelope. The soft mode
// integrates a Gaussian along each segment projected perpendicular to the
// viewing ray, so subdivision does not add a bright spot at every joint.
export function rayNodes(mark){
 const path=spline(mark.points),n=mark.points.length-1;
 const steps=n*Math.min(6,Math.floor(64/n));
 return Array.from({length:steps+1},(_,i)=>{
  const t=i/steps,j=Math.min(n-1,Math.floor(t*n)),p=path.getPoint(t);
  const width=T.MathUtils.lerp(mark.points[j][3],mark.points[j+1][3],t*n-j);
  return new T.Vector4(p.x,p.y,p.z,mark.radius*width*Math.max(.01,1-t*mark.taper));
 });
}
const erf=x=>Math.sign(x)*Math.sqrt(1-Math.exp(-1.27323954*x*x));
export function traceCurve(ray,nodes){
 const d=ray.direction;
 let distance=Infinity,normal,opacity=0;
 for(let i=0;i<nodes.length;i++){
  const q=nodes[i],r=q.w,p=ray.origin.clone().sub(q);
  const b=p.dot(d),c=p.lengthSq()-r*r;
  function root(A,B,C,u,v,axis){
   const delta=B*B-A*C;
   if(delta<0||Math.abs(A)<1e-10)return;
   for(const t of [(-B-Math.sqrt(delta))/A,(-B+Math.sqrt(delta))/A]){
    const s=u+v*t;
    if(t<=0||t>=distance||s<0||s>1)continue;
    distance=t;normal=p.clone().addScaledVector(d,t).addScaledVector(axis,-s).normalize();
   }
  }
  root(1,b,c,0,0,d);
  if(!i)continue;
  const prev=nodes[i-1],axis=new T.Vector3().subVectors(prev,q),dr=prev.w-r;
  const L=axis.lengthSq()-dr*dr,h=p.dot(axis)+r*dr,k=d.dot(axis);
  if(L>1e-10)root(1-k*k/L,b-k*h/L,c-h*h/L,h/L,k/L,axis);
  const sigma=(prev.w+r)/6,span=Math.sqrt(Math.max(0,axis.lengthSq()-k*k));
  const along=(p.dot(axis)-b*k)/Math.max(span,1e-9);
  const radial=Math.max(0,p.lengthSq()-b*b-along*along);
  const mass=span<.001*sigma?axis.length()/sigma*Math.exp(-.5*along**2/sigma**2):
   1.25331*axis.length()/span*(erf((span-along)/(.707107*2*sigma))+erf(along/(.707107*2*sigma)));
  opacity+=mass*Math.exp(-.5*radial/sigma**2);
 }
 return normal?{distance,normal,point:ray.at(distance,new T.Vector3()),opacity:1-Math.exp(-opacity)}:null;
}
export function pickVolume(ray,geometry,matrix){
 const frame=matrix.clone().multiply(geometry.userData.frame);
 const hit=traceCurve(ray.clone().applyMatrix4(frame.clone().invert()),geometry.userData.nodes);
 if(hit){
  hit.point.applyMatrix4(frame);hit.distance=hit.point.distanceTo(ray.origin);
  hit.normal.applyNormalMatrix(new T.Matrix3().getNormalMatrix(frame));
 }
 return hit;
}

const vertexShader=`
varying vec3 eyeLocal,surface;
uniform mat4 mount;
void main(){
 mat4 frame=modelMatrix*mount;
 eyeLocal=(inverse(frame)*vec4(cameraPosition,1.)).xyz;
 surface=position;
 gl_Position=rasterClip(projectionMatrix*viewMatrix*frame*vec4(position,1.));
}`;
const fragment=`
uniform vec4 nodes[65],finishStroke;
uniform int segments;
uniform vec2 coat;uniform float retro,volumeMode,selectedStroke;
uniform vec3 pigment;
uniform mat4 mount,modelMatrix,projectionMatrix;
varying vec3 eyeLocal,surface;
float approxErf(float x){return sign(x)*sqrt(max(0.,1.-exp(-1.27323954*x*x)));}
void roots(float A,float B,float C,float u,float v,vec3 p,vec3 d,vec3 axis,inout float best,inout vec3 normalHit){
 float delta=B*B-A*C;
 if(delta<0.||abs(A)<1e-10)return;
 float h=sqrt(delta);
 for(int j=0;j<2;j++){
  float t=(-B+(j==0?-h:h))/A,s=u+v*t;
  if(t>0.&&t<best&&s>=0.&&s<=1.){best=t;normalHit=p+d*t-axis*s;}
 }
}
void main(){
 vec3 d=normalize(surface-eyeLocal),n=vec3(0.);
 float best=1e12,tau=0.;
 vec4 prev=nodes[0];
 for(int i=0;i<=64;i++){
  if(i>segments)break;
  vec4 q=nodes[i];
  vec3 p=eyeLocal-q.xyz;
  float r=q.w,b=dot(p,d),c=dot(p,p)-r*r;
  roots(1.,b,c,0.,0.,p,d,d,best,n);
  if(i==0)continue;
  vec3 axis=prev.xyz-q.xyz;
  float dr=prev.w-r,L=dot(axis,axis)-dr*dr,h=dot(p,axis)+r*dr,k=dot(d,axis);
  if(L>1e-10)roots(1.-k*k/L,b-k*h/L,c-h*h/L,h/L,k/L,p,d,axis,best,n);
  if(volumeMode>.5){
   float sigma=(prev.w+r)/6.,span=length(axis-k*d);
   float along=dot(p-b*d,axis-k*d)/max(span,1e-9);
   float radial=max(0.,dot(p-b*d,p-b*d)-along*along);
   float mass=span<.001*sigma?length(axis)/sigma*exp(-.5*along*along/(sigma*sigma)):
    1.25331*length(axis)/span*(approxErf((span-along)/(1.414214*sigma))+approxErf(along/(1.414214*sigma)));
   tau+=mass*exp(-.5*radial/(sigma*sigma));
  }
  prev=q;
 }
 if(best>1e11)discard;
 mat4 frame=modelMatrix*mount;
 vec3 world=(frame*vec4(eyeLocal+best*d,1.)).xyz;
 if(belowReflector(world))discard;
 vec4 clip=projectionMatrix*viewMatrix*vec4(world,1.);
 if(clip.w<=0.||clip.z< -clip.w||clip.z>clip.w)discard;
 gl_FragDepth=.5+.5*clip.z/clip.w;
 vec3 normalHit=normalize(transpose(inverse(mat3(frame)))*n);
 float alpha=volumeMode>.5?1.-exp(-tau):1.;
 if(alpha<.015)discard;
 vec3 color=mix(pigment,vec3(.15,.72,.84),.45*selectedStroke);
 gl_FragColor=vec4(shadeRetro(color,normalHit,world,finishStroke,retro),alpha*finishStroke.z);
 if(coat.x>.5)gl_FragColor.rgb=coatSurface(gl_FragColor.rgb,coat,eyeLocal+best*d,world,normalHit,normalize(frame[0].xyz),sampleSunShadow(world,normalHit));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function curveProxy(mark,material,uniforms,lighting){
 const geometry=new T.BoxGeometry(),unit=geometry.attributes.position.clone();
 const nodes=Array.from({length:65},()=>new T.Vector4());
 const frame=strokeFrame(mark);
 const shader=new T.ShaderMaterial({vertexShader:projectionGLSL(uniforms)+vertexShader,fragmentShader:lighting+studioSpectralGLSL+reflectedSurfaceClip+fragment,
  side:T.BackSide,transparent:true,uniforms:{...uniforms,mount:{value:frame},nodes:{value:nodes},segments:{value:0},
   pigment:{value:pigmentColor(new T.Color(material.color),mark.pigment)},selectedStroke:{value:0},volumeMode:{value:Number(mark.section==='volume')},
   coat:{value:new T.Vector2(finishIndex(material.structuralFinish),material.opticalScale??1)},retro:{value:material.retroreflection??0},finishStroke:{value:new T.Vector4(material.roughness,material.metallic,material.opacity,material.emission)}}});
 shader.name='Studio swept curve';
 function update(points){
  const data=rayNodes({...mark,points}),box=new T.Box3();
  geometry.userData={nodes:data,frame};
  shader.uniforms.segments.value=data.length-1;
  data.forEach((p,i)=>{
   nodes[i].copy(p);
   const center=new T.Vector3().copy(p);
   box.expandByPoint(center.clone().addScalar(-p.w));box.expandByPoint(center.addScalar(p.w));
  });
  const pos=geometry.attributes.position;
  const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
  for(let i=0;i<pos.count;i++)pos.setXYZ(i,...new T.Vector3().fromBufferAttribute(unit,i).multiply(size).add(center).toArray());
  pos.needsUpdate=true;
  geometry.boundingBox=box.applyMatrix4(frame);
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere());
 }
 return {geometry,shader,update};
}
