import * as T from 'three';
import {random,strand} from './model.js';

// Analytic projection of 3D Gaussian grains. Axis-aligned world covariance
// for settled fragments, vertically elongated covariance for falling packets.
export function grains(scene,uniforms){
 const count=17000,capacity=count+18000,rng=random(88);
 const geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2);
 geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);
 const poses=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4);
 const sizes=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4);
 geo.setAttribute('pose',poses);geo.setAttribute('sigma',sizes);
 for(let i=0;i<count;i++){
  const x=(rng()-.5)*10;
  const width=.053+.25*(.5+.5*Math.cos(7*x+Math.sin(11*x)));
  const old=rng()<.37+.25*Math.sin(x*4.51);
  const z=strand(x)+(old?1.67+width*(rng()+rng()-1)+.041*Math.sin(x*14):rng()*4-.5);
  const size=.0009+.0039*rng()**6;
  poses.setXYZW(i,x,.0007,z,0);
  sizes.setXYZW(i,size*1.35,size*.57,size*(.57+.47*rng()),rng());
 }
 const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:`
 uniform sampler2D soil;uniform vec2 span,viewport;
 attribute vec4 pose,sigma;
 varying vec2 q;varying vec4 pigment;
 void main(){
  vec3 p=pose.xyz;
  if(pose.w<.5)p.y+=texture(soil,.5+p.xz/span).x;
  vec4 v=viewMatrix*vec4(p,1.);float z=max(.01,-v.z);
  mat3 r=transpose(mat3(viewMatrix));
  float f=projectionMatrix[1][1]*viewport.y*.5/z;
  vec3 a=(r*vec3(1.,0.,v.x/z))*sigma.xyz*f,b=(r*vec3(0.,1.,v.y/z))*sigma.xyz*f;
  float A=dot(a,a),B=dot(a,b),C=dot(b,b);
  float alpha=sqrt(max(0.,A*C-B*B)/max(1e-9,(A+.22)*(C+.22)-B*B));
  A+=.22;C+=.22;
  float t=sqrt(A);
  mat2 L=mat2(t,B/t,0.,sqrt(max(.001,C-B*B/A)));
  q=position.xy*2.6;
  gl_Position=projectionMatrix*v;
  gl_Position.xy+=2.*(L*q)*gl_Position.w/viewport;
  // First-order real SH, warm sand bounce below and a cool skylight above.
  vec3 d=normalize(cameraPosition-p);
  vec3 sh=.282095*vec3(3.34,3.37,3.43)+.488603*(d.y*vec3(.16,.21,.33)+d.x*vec3(.17,.13,.075)-d.z*vec3(.13,.14,.15));
  vec3 color=pose.w<.5?mix(vec3(.21,.156,.1),vec3(1.,.948,.81),smoothstep(.51,.66,sigma.w)):
   mix(vec3(.89,.77,.6),vec3(.48,.35,.25),pose.w-1.)*(.84+.32*sigma.w);
  pigment=vec4(color*sh,alpha*.93);
 }`,fragmentShader:`varying vec2 q;varying vec4 pigment;
 void main(){gl_FragColor=vec4(pigment.rgb,pigment.a*exp(-.5*dot(q,q)));}`});
 const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;scene.add(mesh);
 return hands=>{
  let j=count;
  for(const g of hands.grains){
   const size=Math.min(.022,Math.cbrt(g.amount)*.5);
   for(let i=0;i<9&&j<capacity;i++,j++){
    const a=2.4*i+g.spin,gap=i?size*(1.5+.14*i):0,t=i ? 0.19+.015*i:.78;
    poses.setXYZW(j,g.x+gap*Math.cos(a),g.y+gap*Math.cos(3*a),g.z+gap*Math.sin(a),1+g.wet);
    sizes.setXYZW(j,size*t,size*t*(1+.19*Math.abs(g.vy)),size*t,i/9);
   }
  }
  geo.instanceCount=j;
  if(j>count)for(const buffer of [poses,sizes]){
   buffer.clearUpdateRanges();buffer.addUpdateRange(4*count,(j-count)*4);buffer.needsUpdate=true;
  }
 };
}
