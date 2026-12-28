import * as T from 'three';
import {projectionGLSL} from '../vertex-wobble.js';
import {SLOTS,STROKES} from './rock-contact.js';

// A single additive batch. Project the covariance of a moving point
// (isotropic core plus velocity over the shutter) into the camera plane.
const vertexShader=`
 attribute vec3 origin,velocity;
 attribute float age;
 varying vec2 offset;
 varying float heat;
 void main(){
  vec3 p=origin+age*velocity-vec3(0.,4.905*age*age,0.);
  vec3 v=(modelViewMatrix*vec4(p,1.)).xyz;
  vec3 streak=mat3(modelViewMatrix)*(velocity-vec3(0.,9.81*age,0.))*.005;
  vec4 clip=rasterClip(projectionMatrix*vec4(v,1.));
  vec3 x=vec3(1.,0.,v.x/max(.001,-v.z)),y=vec3(0.,1.,v.y/max(.001,-v.z));
  vec2 d=vec2(dot(x,streak),dot(y,streak));
  float s=pow(.0016*(1.-.54*age/.16),2.);
  float a=sqrt(s*dot(x,x)+d.x*d.x),b=(s*dot(x,y)+d.x*d.y)/a;
  float c=sqrt(max(1.e-10,s*dot(y,y)+d.y*d.y-b*b));
  offset=position.xy*3.;
  clip.xy+=vec2(a*offset.x,b*offset.x+c*offset.y)*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  heat=1.-age/.16;
  gl_Position=clip;
 }`;
const fragmentShader=`
 varying vec2 offset;
 varying float heat;
 void main(){
  float r=dot(offset,offset);
  float glow=exp(-.5*r)*heat;
  gl_FragColor=vec4(mix(vec3(1.,.29,.06),vec3(1.,.96,.75),heat*heat),glow);
 }`;

export class RockView{
 constructor(view){
  this.facets={value:new T.DataTexture(new Float32Array(1024),256,1,T.RGBAFormat,T.FloatType)};
  this.facets.value.needsUpdate=true;
  this.shapes=[];this.origins=[];this.bedding=[];
  this.texture=new T.DataTexture(null,2*STROKES,SLOTS,T.RGBAFormat,T.FloatType);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geometry.setIndex([0,1,2,0,2,3]);
  for(const [name,d] of [['origin',3],['velocity',3],['age',1]])
   geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(d*48),d));
  this.mesh=new T.Mesh(geometry,new T.ShaderMaterial({uniforms:view.uniforms,vertexShader:projectionGLSL(view.uniforms)+vertexShader,fragmentShader,
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
  this.mesh.visible=this.mesh.frustumCulled=false;
  view.scene.add(this.mesh);
 }
 // Packed atlas of active planes. The swash clock only changes poses,
 // so reuse the atlas until the visible set or a fracture actually changes.
 upload(geometry,rows){
  const ids=geometry.attributes.propEco;
  let count=0,size=0,changed=false;
  for(let i=0;i<rows.length;i++){
   const planes=rows[i].planes;
   if(!planes)continue;
   if(this.shapes[count]!==planes||this.bedding[count]!==rows[i].bedding)changed=true;
   this.bedding[count]=rows[i].bedding;
   this.origins[count]=rows[i].mineralOrigin;
   this.shapes[count++]=planes;
   ids.setX(i,-3-size);
   size+=2+planes.length;
  }
  this.shapes.length=this.origins.length=this.bedding.length=count;
  if(!changed)return;
  const height=2**Math.ceil(Math.log2(Math.max(1,size/256)));
  if(this.facets.value.image.height<height){
   this.facets.value.dispose();
   this.facets.value=new T.DataTexture(new Float32Array(1024*height),256,height,T.RGBAFormat,T.FloatType);
  }
  const data=this.facets.value.image.data;
  let j=0;
  for(const [i,planes] of this.shapes.entries()){
   data[j]=planes.length;
   const o=this.origins[i];
   for(let k=0;k<3;k++)data[j+k+1]=o?.[k]??0;
   j+=4;
   for(const [x,y,z,d,fresh] of planes){
    const k=(fresh?2:1)/Math.hypot(x,y,z);
    data[j++]=x*k;data[j++]=y*k;data[j++]=z*k;data[j++]=d*k;
   }
   for(let k=0;k<4;k++)data[j++]=this.bedding[i]?.[k]??0;
  }
  this.facets.value.needsUpdate=true;
 }
 update(rocks){
  const {mesh,texture}=this;
  mesh.visible=!!rocks?.flashes.length;
  if(!rocks)return;
  if(this.marks!==rocks.marks||this.revision!==rocks.marks.revision){
   this.marks=rocks.marks;this.revision=rocks.marks.revision;
   texture.image.data=rocks.marks.data;texture.needsUpdate=true;
  }
  if(!mesh.visible)return;
  const g=mesh.geometry,{origin,velocity,age}=g.attributes;
  g.instanceCount=rocks.flashes.length;
  rocks.flashes.forEach(({p,v,time},i)=>{
   origin.setXYZ(i,p.x,p.y,p.z);velocity.setXYZ(i,v.x,v.y,v.z);age.setX(i,rocks.time-time);
  });
  origin.needsUpdate=velocity.needsUpdate=age.needsUpdate=true;
 }
 dispose(){
  this.facets.value.dispose();this.texture.dispose();this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();
 }
}
