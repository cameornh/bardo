import * as T from 'three';
import {random,strand} from './model.js';
import {sampleSurface} from './surface.js';

// Analytic projection of 3D Gaussian grains. Axis-aligned world covariance
// for settled fragments, vertically elongated covariance for falling packets.
export function grains(scene,uniforms,defines){
 const count=17000,capacity=count+18000,rng=random(88);
 const geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2);
 geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);
 const poses=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4);
 const sizes=new T.InstancedBufferAttribute(new Float32Array(4*capacity),4);
 geo.setAttribute('pose',poses);geo.setAttribute('sigma',sizes);
 for(let i=0;i<count;i++){
  const x=(rng()-.5)*10;
  const width=.053+.25*(.5+.5*Math.cos(7*x+Math.sin(11*x)));
  const old=rng()<.21+.13*Math.sin(x*4.51);
  const z=strand(x)+(old?1.67+width*(rng()+rng()-1)+.041*Math.sin(x*14):rng()*4-.5);
  const size=.0008+.0021*rng()**6;
  poses.setXYZW(i,x,.0007,z,0);
  sizes.setXYZW(i,size*1.35,size*.57,size*(.57+.47*rng()),rng());
 }
 const material=new T.ShaderMaterial({uniforms,defines,transparent:true,depthWrite:false,vertexShader:`
 uniform sampler2D soil,water;uniform vec2 span,viewport;
 uniform vec4 grip;uniform vec3 sun;
 uniform mat4 shadowVP;uniform highp sampler2DShadow shadowDepth;
 ${sampleSurface}
 attribute vec4 pose,sigma;
 varying vec2 q;varying vec4 pigment;varying vec3 grainSample;
 void main(){
  vec3 p=pose.xyz;
  if(pose.w<.5)p.y+=surfaceAt(.5+p.xz/span).x;
  bool carried=pose.w>2.5;
  if(carried)p+=grip.xyz+vec3(0.,.35*grip.w,0.);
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
  vec3 color=pose.w<.5?mix(vec3(.356,.28,.18),vec3(1.,.948,.81),smoothstep(.51,.66,sigma.w)):
   mix(vec3(.898,.791,.612),vec3(.597,.436,.304),pose.w-(carried?3.:1.))*(.81+.34*sigma.w);
  vec3 sc=(shadowVP*vec4(p+vec3(0.,.007,0.),1.)).xyz*.5+.5;
  float lit=texture(shadowDepth,sc);
  if(carried){
   vec3 radial=normalize(p-grip.xyz);
   vec3 n=normalize(mix(radial,vec3(0.,1.,0.),smoothstep(.08,.39,radial.y)));
   lit*=smoothstep(-.45,.9,dot(n,sun));
  }
  color*=mix(vec3(.47,.55,.66),vec3(1.1,1.04,.98),lit);
  pigment=vec4(color*sh,alpha*.89);
  grainSample=vec3(pose.xz*2.7+q*sigma.x*3.4,pose.w);
 }`,fragmentShader:`varying vec2 q;varying vec4 pigment;varying vec3 grainSample;
 uniform sampler2D detail;
 void main(){
  float r=dot(q,q);
  if(r>6.6)discard;
  float grit=0.;
  if(grainSample.z>.5)grit=(texture(detail,grainSample.xy).a-.5)*.54;
  gl_FragColor=vec4(pigment.rgb+grit,pigment.a*exp(-.5*r));
 }`});
 const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;scene.add(mesh);
 let previousGrip=null;
 return hands=>{
  let j=count;
  function emit(g,carried=false){
   const {x,y,z}=g;
   const size=Math.cbrt(g.amount)*.54;
   for(let i=0;i<9&&j<capacity;i++,j++){
    const a=2.4*i+g.spin,gap=i?size*(1.13+.125*i):0;
    const t=i ? .086+.011*i:(carried ? .26:.52);
    poses.setXYZW(j,x+gap*Math.cos(a),y+gap*Math.cos(3*a),z+gap*Math.sin(a),(carried?3:1)+g.wet);
    sizes.setXYZW(j,size*t,size*t*(1+.19*Math.abs(g.vy??0)),size*t,i?(g.spin*.824+i*.381)%1:.39+.22*((g.spin*2.73)%1));
   }
  }
  // A supported scoop is rigid in hand space. Only its translation
  // changes, so upload its local covariance data once per lift.
  if(hands.grip){
   if(previousGrip!==hands.grip)for(const g of hands.grip.particles)emit(g,true);
   else j+=9*hands.grip.particles.length;
  }
  const first=previousGrip===hands.grip?j:count;
  previousGrip=hands.grip;
  for(const g of hands.grains)emit(g);
  geo.instanceCount=j;
  if(j>first)for(const buffer of [poses,sizes]){
   buffer.clearUpdateRanges();buffer.addUpdateRange(4*first,(j-first)*4);buffer.needsUpdate=true;
  }
 };
}
