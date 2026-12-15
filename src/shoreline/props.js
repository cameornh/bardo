import * as T from 'three';
import {random} from './model.js';
import {sampleSurface} from './surface.js';
import {light} from './shaders.js';

export function makeTexture(){
 const n=512,rng=random(156),buf=new Uint8Array(n*n*4),m=new Float32Array(n*n);
 function octave(size){
  const a=Float32Array.from({length:size*size},rng);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   let x=i*size/n,y=j*size/n;
   const k=x|0,l=y|0,b=(k+1)%size,c=(l+1)%size;
   x-=k;y-=l;x=x*x*(3-2*x);y=y*y*(3-2*y);
   m[j*n+i]=(1-y)*(a[l*size+k]*(1-x)+a[l*size+b]*x)+y*(a[c*size+k]*(1-x)+a[c*size+b]*x);
  }
 }
 octave(9);
 for(let i=0;i<n*n;i++){buf[4*i]=255*m[i];buf[4*i+3]=rng()*256;}
 octave(61);for(let i=0;i<n*n;i++)buf[4*i+1]=255*m[i];
 // Periodic circular pores with a heavy tail of small sizes.
 for(let k=0;k<2100;k++){
  const x=rng()*n,y=rng()*n,r=1.4+6*rng()**3;
  for(let i=Math.floor(x-r);i<=x+r;i++)for(let j=Math.floor(y-r);j<=y+r;j++){
   const q=4*(((j+n)%n)*n+(i+n)%n)+2;
   buf[q]=Math.max(buf[q],Math.max(0,255*(1-((i-x)**2+(j-y)**2)/(r*r))));
  }
 }
 const t=new T.DataTexture(buf,n,n);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipMapLinearFilter;t.needsUpdate=true;return t;
}
function boulder(seed){
 const g=new T.IcosahedronGeometry(1,39),p=g.attributes.position;
 const rng=random(543+Math.floor(seed*138)),planes=[];
 // Intersect rounded weathered volumes with individual fracture planes.
 // Vary bedding tilt and aspect so the silhouettes read differently.
 for(let k=0;k<11;k++){
  const theta=k*2.399+seed,y=rng()*1.6-.64,t=Math.sqrt(1-y*y);
  planes.push([t*Math.cos(theta),y,t*Math.sin(theta),.78+.31*rng()]);
 }
 const exponent=2.12+.92*rng(),tilt=.29*Math.cos(seed);
 for(let i=0;i<p.count;i++){
  const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
  let k=1/Math.pow(Math.abs(a)**exponent+Math.abs(b)**exponent+Math.abs(c)**exponent,1/exponent);
  for(const [x,y,z,h] of planes){
   const cut=h/Math.max(.01,a*x+b*y+c*z),d=Math.max(0,.14-Math.abs(cut-k));
   k=Math.min(k,cut)-d*d/.56;
  }
  k*=1+.064*Math.cos(a*4.1+seed+c)*Math.sin(b*3.68-c*2.4)+.023*Math.sin(7*a+9*b)*Math.cos(c*8+seed)
   +.009*Math.cos(c*21+b*15)*Math.sin(15*a+b*9)+.004*Math.sin(36*b+29*c+2*a);
  const y=Math.min(b*k*(.81+.095*Math.sin(seed))+tilt*a+.08*c,.88+.08*Math.cos(seed)-tilt*a+.24*c+.035*Math.cos(a*6+c));
  p.setXYZ(i,(a*k*(1-.13*b)+.086*b*Math.cos(seed))*(1.04+.10*Math.sin(seed)),y,c*k*.97);
 }
 g.computeVertexNormals();return g;
}
const rockVS=`
varying vec3 wp,norm,local;
varying float layer,damp;
uniform vec4 coats[24];
uniform float moisture[24],radius;
uniform int count;
void main(){
 local=position;
 vec3 axis=normalize(local);
 float depth=0.,wet=0.;
 for(int i=0;i<24;i++){
  if(i>=count)break;
  float fraction=coats[i].w*exp(-41.*max(0.,1.-dot(axis,coats[i].xyz)));
  depth+=fraction;wet+=fraction*moisture[i];
 }
 damp=wet/max(.000001,depth);
 // The integral of this narrow angular lobe is about 2*pi*r*r/41.
 layer=min(radius*.2,depth);
 wp=(modelMatrix*vec4(local+axis*(layer/radius),1.)).xyz;
 norm=normalize(mat3(modelMatrix)*normal);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;
const rockFS=light+`
varying vec3 wp,norm,local;
varying float layer,damp;
uniform float wetRock,radius,stoneType;
void main(){
 vec3 P=local*radius,N=normalize(norm),V=normalize(cameraPosition-wp),H=normalize(V+sun);
 vec3 w=pow(abs(normalize(local)),vec3(2.));
 float a=dot(w,vec3(fb(P.zy*.51),fb(P.xz*.53),fb(P.xy*.56)));
 vec4 grain=texture(detail,P.zy*1.19)*w.x+texture(detail,P.xz*1.37)*w.y+texture(detail,P.xy*1.52)*w.z;
 float chips=dot(w,vec3(fb(P.zy*4.4),fb(P.xz*5.1),fb(P.xy*4.7)));
 float seam=abs(P.y+P.z*.27+.17*P.x-.09*fb(P.xz)+.014*sin(19.*P.x));
 float pits=smoothstep(.54,.8,grain.g+.35*(chips-.5))*.20+smoothstep(.44,.78,grain.b)*.17;
 vec3 buff=mix(vec3(.53,.535,.533),vec3(.745,.672,.551),stoneType);
 vec3 stone=buff+vec3(.24*(a-.5)+.314*(grain.a-.5)+.175*(chips-.5)-pits);
 stone+=vec3(.095*exp(-seam*77.)-.111*exp(-abs(seam-.014)*290.));
 float base=sand(wp.xz).x;
 float wet=max(wetRock*.29,1.-smoothstep(-.018,.041,wp.y-base-sea(wp.xz).x-.042*wetRock-.022*(a-.53)));
 stone*=1.-wet*.39;
 // Abrupt little tongues of sand break away along the thin margin. The
 // displaced mesh also participates in the light's depth pass.
 float thickness=layer*1000.;
 float coverage=smoothstep(.12,.9,thickness+.88*(grain.a-.5)+.65*(chips-.5));
 vec3 sediment=mix(vec3(.86,.746,.576),vec3(.626,.458,.33),damp)+
  vec3(.36*(grain.a-.5)+.08*(chips-.5)-.19*smoothstep(.85,.97,grain.g));
 stone=mix(stone,sediment,coverage);
 float shadow=shade(wp,N);
 N=normalize(N+(.32-.19*coverage)*vec3(grain.g-.5,grain.b-.155,grain.a-.5));
 vec3 c=illuminate(stone,N,shadow);
 c*=.54+.46*smoothstep(-.018,.084,wp.y-base);
 c+=shadow*pow(max(dot(N,H),0.),32.)*(.064+.32*wet)*(1.-coverage);
 c+=wet*.25*sky(reflect(-V,N))*pow(1.-max(0.,dot(N,V)),4.);
 gl_FragColor=vec4(c,1.);
}`;
export function rocks(scene,uniforms,hands){
 const meshes=hands.rocks.map(r=>{
  const g=boulder(r.id*1.87+.5),coats=Array.from({length:24},()=>new T.Vector4());
  const u={...uniforms,moisture:{value:new Float32Array(24)},stoneType:{value:[.26,.92,.37,.58,.77][r.id]},coats:{value:coats},count:{value:0},wetRock:{value:0},radius:{value:r.r}};
  const mesh=new T.Mesh(g,new T.ShaderMaterial({uniforms:u,vertexShader:rockVS,fragmentShader:rockFS}));
  mesh.userData.shadowVS=rockVS;mesh.scale.setScalar(r.r);scene.add(mesh);return mesh;
 });
 return {meshes,update(){
  hands.rocks.forEach((r,i)=>{
   const m=meshes[i],u=m.material.uniforms;
   m.position.set(r.x,r.y,r.z);m.quaternion.fromArray(r.rotation);
   u.count.value=r.coats.length;u.wetRock.value=r.wet;
   r.coats.forEach((c,k)=>{
    u.coats.value[k].set(c.n.x,c.n.y,c.n.z,41*c.amount/(2*Math.PI*r.r**2));
    u.moisture.value[k]=c.wet;
   });
   uniforms.stones.value[i].set(r.x,r.z,Math.max(.0001,r.hydraulicRadius));
  });
 }};
}
export function shells(scene,uniforms,defines,hands){
 const verts=[],index=[],colors=[],ids=[],objects=hands.debris;
 const pebbles=new T.IcosahedronGeometry(1,4).attributes.position;
 objects.forEach(({stone,r,tint},id)=>{
  if(stone){
   const k=.22+.4*tint;
   for(let i=0;i<pebbles.count;i++){
    const a=pebbles.getX(i),b=pebbles.getY(i),c=pebbles.getZ(i);
    const f=r*(1+.089*Math.sin(a*4+id)*Math.cos(b*5+2*c));
    index.push(ids.length);verts.push(a*f,b*f*.68+r*.26,c*f*.76);
    colors.push(k,k*.915,k*.80);ids.push(id);
   }
   return;
  }
  const start=ids.length,steps=24,bands=7;
  const color=[[.96,.87,.74],[.65,.5,.41],[.35,.3,.29],[.93,.79,.65],[.94,.9,.845]][Math.floor(5*tint)];
  for(let j=0;j<=bands;j++)for(let i=0;i<=steps;i++){
   const u=i/steps,v=j/bands,t=(u-.5)*2.3,flute=.5+.5*Math.cos(26*u*Math.PI);
   const dx=Math.sin(t)*v*r*(.84+.04*flute),dz=(Math.cos(t)*v-.5)*r*1.2;
   const h=r*(.035+.29*Math.sin(v*Math.PI)**.76*(1-(2*u-1)**2)+.035*flute*v)+.0015;
   verts.push(dx,h,dz);ids.push(id);
   colors.push(...color.map(c=>c*(.81+.24*flute)*(j===5 ? .71:1)));
   if(i&&j){const q=start+j*(steps+1)+i;index.push(q-steps-2,q-1,q,q-steps-2,q,q-steps-1);}
  }
 });
 const g=new T.BufferGeometry();
 for(const [key,data,size] of [['position',verts,3],['pigment',colors,3],['objectId',ids,1]])g.setAttribute(key,new T.Float32BufferAttribute(data,size));
 g.setIndex(index);
 const poses=new T.DataTexture(new Float32Array(8*objects.length),2,objects.length,T.RGBAFormat,T.FloatType);
 const vs=`uniform sampler2D soil,water,poses;
 ${sampleSurface}
 uniform vec2 span;attribute float objectId;attribute vec3 pigment;
 varying vec3 wp,base;
 varying float depth,foam;varying vec3 stoneNormal;
 float height(vec2 p){return surfaceAt(.5+p/span).x;}
 void main(){
 vec4 pose=texelFetch(poses,ivec2(0,int(objectId)),0);
 vec4 motion=texelFetch(poses,ivec2(1,int(objectId)),0);
 vec2 center=pose.xz,ex=vec2(.024,0.);
 vec2 slope=vec2(height(center+ex)-height(center-ex),height(center+ex.yx)-height(center-ex.yx))/.048;
 vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
 vec3 u=normalize(vec3(1.,slope.x,0.));
 float a=pose.w;
 vec2 d=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xz;
 wp=pose.xyz+u*d.x+cross(u,n)*d.y+n*(position.y+motion.x*d.y);
 vec4 s=surfaceAt(.5+wp.xz/span);
 depth=max(0.,s.x+s.y-wp.y);foam=s.z;
 base=pigment;
 vec3 sn=vec3(position.x,(position.y-.002)*1.28,position.z*1.2);
 vec2 sxz=mat2(cos(a),sin(a),-sin(a),cos(a))*sn.xz;
 stoneNormal=motion.y>.5?normalize(u*sxz.x+cross(u,n)*sxz.y+n*sn.y):vec3(0.);
 vec3 projected=wp;
 #ifndef SHADOW_PASS
 // Water and beach share one opaque mesh. Draw the submerged part through
 // a short refracted path only if it is still above the actual sand.
 if(wp.y>s.x&&s.y>.0002&&depth>0.){
  vec3 ray=normalize(cameraPosition-wp);
  projected+=vec3(ray.x*.68,max(.42,ray.y),ray.z*.68)*(depth+.003)/max(.42,ray.y);
 }
 #endif
 gl_Position=projectionMatrix*viewMatrix*vec4(projected,1.);
 }`;
 const fs=light+`varying vec3 wp,base;varying float depth,foam;varying vec3 stoneNormal;
 void main(){
  vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));if(n.y<0.)n=-n;
  if(dot(stoneNormal,stoneNormal)>.25){
   vec4 grit=texture(detail,(wp.xz+wp.y*vec2(.63,.74))*3.4);
   n=normalize(mix(n,stoneNormal,.77)+.22*(grit.gba-vec3(.5,.15,.5)));
  }
  vec3 c=illuminate(base,n,shade(wp,n));
  float h=sea(wp.xz).x;
  if(h>.0001&&depth>.0){
   if(sand(wp.xz).x>wp.y||depth>.22||foam>.67)discard;
   c=mix(c,vec3(.32,.31,.26),1.-exp(-depth*9.));
   c=mix(c,vec3(.7,.69,.65),foam*.69);
  }
  gl_FragColor=vec4(c,1.);
 }`;
 const m=new T.Mesh(g,new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms:{...uniforms,poses:{value:poses}},defines,side:T.DoubleSide}));
 m.frustumCulled=false;m.userData.shadowVS='#define SHADOW_PASS\n'+vs;scene.add(m);
 let last=-1;
 return {mesh:m,dispose(){poses.dispose();},update(){
  if(last===Math.floor(hands.stepIndex/6))return;
  last=Math.floor(hands.stepIndex/6);
  objects.forEach((o,i)=>poses.image.data.set([o.x,o.y,o.z,o.angle,.32*Math.sin(o.roll),o.stone?1:0],8*i));
  poses.needsUpdate=true;
 }};
}
