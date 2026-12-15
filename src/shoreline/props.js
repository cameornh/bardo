import * as T from 'three';
import {random,strand} from './model.js';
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
 const g=new T.IcosahedronGeometry(1,32),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
  const k=(1+.13*Math.sin(3*a+seed)*Math.cos(3*c-1.4)*Math.cos(b*3)+.039*Math.sin(a*9+b*7)*Math.cos(c*5+seed)+
   .014*Math.cos(c*21+b*15)*Math.sin(15*a+b*9)+.006*Math.sin(36*b+29*c+2*a))/
   ((Math.abs(a)**2.4+Math.abs(b)**2.4+Math.abs(c)**2.4)**(1/2.4));
  // Intersect the weathered volume with tilted fracture faces.
  const y=Math.min(b*k*(.79+.085*Math.sin(seed))+.15*a*Math.sin(seed+1.),
   .74-.28*a*Math.cos(seed)+.15*c,.88+.39*c+.16*a);
  p.setXYZ(i,a*k*(1-.15*b)+.12*b*Math.cos(seed),y,c*k*.91);
 }
 g.computeVertexNormals();return g;
}
const rockVS=`
varying vec3 wp,norm,local;
void main(){
 local=position;wp=(modelMatrix*vec4(position,1.)).xyz;
 norm=normalize(mat3(modelMatrix)*normal);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;
const rockFS=light+`
varying vec3 wp,norm,local;
uniform float wetRock,radius;
uniform vec4 coats[24];
uniform int count;
void main(){
 vec3 P=local*radius,N=normalize(norm),V=normalize(cameraPosition-wp),H=normalize(V+sun);
 // Cross three projections to avoid long painted streaks on the end faces.
 vec3 w=abs(normalize(local));w/=dot(w,vec3(1.));
 float a=dot(w,vec3(fb(P.zy*.59),fb(P.xz*.86),fb(P.xy*.61)));
 vec4 grain=texture(detail,P.zy*1.32)*w.x+texture(detail,P.xz*1.37)*w.y+texture(detail,P.xy*1.52)*w.z;
 float chips=dot(w,vec3(fb(P.zy*4.4),fb(P.xz*5.1),fb(P.xy*4.7)));
 float crack=1.-smoothstep(.002,.022,abs(P.y+P.z*.27-.09*fb(P.xz)+.02*sin(19.*P.x)));
 vec3 stone=mix(vec3(.32,.31,.295),vec3(.81,.765,.681),smoothstep(.18,.84,a+.4*(chips-.5)));
 stone+=vec3(.085*crack+.29*(grain.a-.5)+.25*(chips-.5)-.28*smoothstep(.68,.89,grain.g));
 float coat=0.;
 for(int i=0;i<24;i++){
  if(i>=count)break;
  coat+=coats[i].w*exp(-27.*(1.-dot(normalize(local),coats[i].xyz)));
 }
 float wet=max(wetRock*.6,smoothstep(-.025,.012,sand(wp.xz).x+sea(wp.xz).x-wp.y));
 stone*=1.-wet*.31;
 stone=mix(stone,vec3(.79,.69,.525)+.25*(grain.a-.5),smoothstep(.11,.68,coat*(.6+grain.a)));
 float shadow=shade(wp,N);
 N=normalize(N+.17*vec3(grain.g-.5,grain.b-.2,grain.a-.5));
 vec3 c=illuminate(stone,N,shadow);
 c*=.56+.44*smoothstep(-.02,.08,wp.y-sand(wp.xz).x);
 c+=shadow*pow(max(dot(N,H),0.),32.)*(.1+.36*wet);
 c+=wet*.34*sky(reflect(-V,N))*pow(1.-max(0.,dot(N,V)),4.);
 gl_FragColor=vec4(c,1.);
}`;
export function rocks(scene,uniforms,hands){
 const meshes=hands.rocks.map(r=>{
  const g=boulder(r.id*1.87+.5),coats=Array.from({length:24},()=>new T.Vector4());
  const u={...uniforms,coats:{value:coats},count:{value:0},wetRock:{value:0},radius:{value:r.r}};
  const mesh=new T.Mesh(g,new T.ShaderMaterial({uniforms:u,vertexShader:rockVS,fragmentShader:rockFS}));
  mesh.scale.setScalar(r.r);scene.add(mesh);return mesh;
 });
 return {meshes,update(){
  hands.rocks.forEach((r,i)=>{
   const m=meshes[i],u=m.material.uniforms;
   m.position.set(r.x,r.y,r.z);m.quaternion.fromArray(r.rotation);
   u.count.value=r.coats.length;u.wetRock.value=r.wet;
   r.coats.forEach((c,k)=>u.coats.value[k].set(c.n.x,c.n.y,c.n.z,c.amount/(r.r**2*.00056)));
   uniforms.stones.value[i].set(r.x,r.z,r.r);
  });
 }};
}
export function shells(scene,uniforms){
 const rng=random(477),verts=[],index=[],colors=[],anchor=[];
 function shell(x,z,r,az){
  const a=Math.cos(az),b=Math.sin(az),start=verts.length/3,steps=32,bands=8;
  const tint=[ [.96,.87,.74],[.65,.5,.41],[.35,.3,.29],[.93,.79,.65],[.94,.9,.845] ][Math.floor(5*rng())];
  for(let j=0;j<=bands;j++)for(let i=0;i<=steps;i++){
   const u=i/steps,v=j/bands,t=(u-.5)*2.3,flute=.5+.5*Math.cos(26*u*Math.PI);
   const dx=Math.sin(t)*v*r*(.84+.04*flute),dz=(Math.cos(t)*v-.5)*r*1.2;
   const h=r*(.035+.29*Math.sin(v*Math.PI)**.76*(1-(2*u-1)**2)+.035*flute*v)+.0015;
   verts.push(x+a*dx-b*dz,h,z+a*dz+b*dx);anchor.push(x,z);
   colors.push(...tint.map(c=>c*(.81+.24*flute)*(j===5 ? 0.71:1)));
   if(i&&j){const q=start+j*(steps+1)+i;index.push(q-steps-2,q-1,q,q-steps-2,q,q-steps-1);}
  }
 }
 for(let i=0;i<148;i++){
  const x=(rng()-.5)*10,z=strand(x)+1.55+(rng()-.5)*(rng()<.53 ? 0.38:3.9);
  shell(x,z,.012+rng()**2*.042,rng()*6.28);
 }
 const g=new T.BufferGeometry();
 for(const [key,data,size] of [['position',verts,3],['pigment',colors,3],['centerXZ',anchor,2]])g.setAttribute(key,new T.Float32BufferAttribute(data,size));
 g.setIndex(index);
 const vs=`uniform sampler2D soil;uniform vec2 span;attribute vec2 centerXZ;attribute vec3 pigment;
 varying vec3 wp,base;
 float height(vec2 p){return texture(soil,.5+p/span).x;}
 void main(){
 vec2 d=position.xz-centerXZ,ex=vec2(.02,0.);
 vec2 slope=vec2(height(centerXZ+ex)-height(centerXZ-ex),height(centerXZ+ex.yx)-height(centerXZ-ex.yx))/.04;
 // Rotate rigid shell fans onto the local tangent when a cut passes below.
 vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
 vec3 u=normalize(vec3(1.,slope.x,0.));
 wp=vec3(centerXZ.x,height(centerXZ),centerXZ.y)+u*d.x+cross(u,n)*d.y+n*position.y;
 base=pigment;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`;
 const fs=light+`varying vec3 wp,base;void main(){
 vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));if(n.y<0.)n=-n;
 gl_FragColor=vec4(illuminate(base,n,shade(wp,n)),1.);}`;
 const m=new T.Mesh(g,new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms,side:T.DoubleSide}));
 m.userData.shadowVS=vs;scene.add(m);return m;
}
