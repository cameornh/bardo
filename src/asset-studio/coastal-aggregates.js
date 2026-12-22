// Read-only signs of local stocks. A splat represents optical thickness over
// part of a floc or disturbed bed, never a countable bacterium or burrower.
import {Vector3} from 'three';
import {columnGLSL} from './coastal-water-column.js';
import {siteHash as hash} from './coastal-microhabitat.js';

export const AGGREGATE_LIMIT=2048;
const {sin,cos,PI}=Math;
const film=[.95,.89,.71],straw=[.68,.54,.28],glass=[.66,.82,.77];
const detritus=[.23,.124,.032],olive=[.35,.31,.089],rust=[.46,.18,.053];
const furrow=[.12,.075,.043],sand=[.63,.49,.31],quartz=[.97,.88,.66],silt=[.39,.29,.19];

// Tangent frame in world space. The two supplied axes are standard deviations.
// The renderer projects the third, normal to both, with its own thickness.
function footprint(p,bed,time,rows,ellipsoid){
 const {size,x,z,yaw}=p,ground=p.s.bed;
 const pitch=.34*sin(p.phase+.37*time);
 const X=new Vector3(cos(yaw),0,sin(yaw)),Y=new Vector3(),N=new Vector3();
 if(ground){
  const h=.24*size;
  N.set(bed.height(x-h,z)-bed.height(x+h,z),2*h,bed.height(x,z-h)-bed.height(x,z+h)).normalize();
  X.y=-(N.x*X.x+N.z*X.z)/N.y;
  X.normalize();
  Y.crossVectors(N,X);
 }else{
  N.set(-sin(yaw),0,cos(yaw));
  X.multiplyScalar(cos(pitch)).setY(sin(pitch));
  Y.crossVectors(N,X);
 }
 // Volume scattering has no preferred outward face. Use the sky hemisphere
 // for diffuse irradiance, leaving bed grains oriented along their bank.
 const normal=ground?N:new Vector3();
 return (u,v,w,angle,length,radius,color,tau)=>{
  const cx=x+size*(u*X.x+v*Y.x+(ground?0:w*N.x));
  const cz=z+size*(u*X.z+v*Y.z+(ground?0:w*N.z));
  const cy=ground?bed.height(cx,cz)+w*size:p.y+size*(u*X.y+v*Y.y);
  const c=cos(angle),s=sin(angle),a=length*size,b=radius*size;
  const e=ellipsoid(rows,cx,cy,cz,
   a*(c*X.x+s*Y.x),a*(c*X.y+s*Y.y),a*(c*X.z+s*Y.z),
   b*(c*Y.x-s*X.x),b*(c*Y.y-s*X.y),b*(c*Y.z-s*X.z),
   ground?.22:.92,...color,tau,1,1,.96,0,0,ground?.005:.034);
  if(e){e.bedAligned=true;e.micro=true;e.aggregate=normal;}
 };
}

function marineSnow({seed,amount,phase},detail,put){
 // A persistent spine of porous fragments, with strands of different
 // lengths curling away from it. Grazing thins only the coating. Index
 // each strand independently so changing stocks cannot reshuffle the floc.
 const cover=amount*amount;
 for(let i=0;i<7;i++){
  const k=seed+2300*i;
  const x=(i-3)*.089+.035*(hash(k)-.5);
  const y=.068*sin(12*x+phase)+.081*(hash(k+1)-.5);
  const z=.063*cos(9*x-phase)+.067*(hash(k+2)-.5);
  const theta=hash(k+3)*PI;
  if(!detail){
   put(x,y,z,theta,.056,.042,olive,.7);
   put(x,y,z,theta,.083,.071,film,cover*1.5);
   continue;
  }
  put(x,y,z,theta,.043,.026,olive,.85);
  put(x,y,z,theta,.072,.052,film,cover*.43);
  for(let j=0;j<9*detail;j++){
   const h=k+10+j*7;
   put(x+.088*(hash(h)-.5),y+.079*(hash(h+1)-.5),z+.09*(hash(h+2)-.5),
    theta+hash(h+3),.009+.022*hash(h+4),.004+.008*hash(h+5),j%3?detritus:rust,.7+hash(h+6));
  }
  for(let j=0;j<6;j++){
   const h=k+100+j*350;
   const a=2*PI*(j+hash(h))/6,L=.062+.19*hash(h+1)**2;
   const dz=(hash(h+2)-.5)*.26,bend=hash(h+3)-.5;
   const dx=L*cos(a),dy=L*sin(a);
   put(x+.48*dx,y+.48*dy,z+.48*dz,a,.38*L,.008+.014*hash(h+4),j%3?film:glass,.48*cover);
   // A strand is a chain of narrow, overlapping covariance axes, with a
   // sparse fringe of much smaller flakes. Taper the loose ends.
   if(detail>.08){
    for(let m=0;m<5;m++){
     const t=(m+.5)/5,offset=L*bend*4*t*(1-t),slope=4*bend*(1-2*t);
     put(x+t*dx-offset*sin(a),y+t*dy+offset*cos(a),z+t*dz,
      a+Math.atan(slope),.128*L*Math.hypot(1,slope),.0014-.00073*t,
      j%2?film:straw,Math.min(1,(detail-.08)*3)*cover*1.54);
    }
   }
   const count=detail*(4+31*cover);
   for(let n=0;n<count;n++){
    const b=h+6+n*9,t=hash(b)*(n%6===0?1.32:1),offset=L*bend*4*t*(1-t);
    const r=.00105+.0066*hash(b+1)**3,spread=.014+.086*hash(b+2)**2;
    const fleck=hash(b+8);
    const u=x+t*dx-offset*sin(a)+spread*(hash(b+3)-.5);
    const v=y+t*dy+offset*cos(a)+spread*(hash(b+4)-.5);
    const w=z+t*dz+spread*(hash(b+5)-.5);
    put(u,v,w,a+4*bend*(1-2*t),r*(1+hash(b+6)*1.48),r,
     fleck<.08?olive:fleck<.26?straw:film,amount*(1.35+hash(b+7)*1.85)*Math.min(1,count-n));
   }
  }
 }
}

function sediment({seed,amount},detail,put){
 // Sparse, wandering feeding traces. The low diffuse trough and asymmetric
 // ridge read at a distance, with displaced light and dark grains up close.
 for(let i=0;i<4;i++){
  const k=seed+i*3000,angle=hash(k)*PI;
  const c=cos(angle),s=sin(angle),span=.24+.28*hash(k+1);
  const bearing=2*PI*hash(seed+17)+2.4*i+.6*(hash(k+5)-.5);
  const x0=(.045+.27*hash(k+6))*cos(bearing),y0=(.055+.23*hash(k+3))*sin(bearing);
  const phase=hash(k+4)*2*PI;
  const weight=Math.min(1,amount*(2.1-.38*i));
  const steps=detail?16:4;
  for(let j=0;j<steps;j++){
   const t=(j+.5)/steps,x=span*(t-.5);
   const y=.042*sin(6*t+phase)+.014*cos(13*t-phase);
   const u=x0+c*x-s*y,v=y0+s*x+c*y;
   const a=angle+Math.atan2(.252*cos(6*t+phase)-.182*sin(13*t-phase),span);
   const h=k+20+145*j,r=.008+.006*hash(h);
   const strength=weight*(.45+.55*sin(t*PI))*(.55+.45*hash(h+1));
   if(!detail){
    put(u,v,.003,a,span/6,.023,furrow,.62*strength);
    continue;
   }
   put(u,v,.002,a,span/22,r*1.25,furrow,1.3*strength);
   put(u,v,.0024,a,span/26,r*.42,furrow,.91*strength);
   put(u-sin(a)*r*1.4,v+cos(a)*r*1.4,.004,a,span/24,r*.88,quartz,.87*strength);
   const count=detail*(6+8*hash(h+2));
   for(let n=0;n<count;n++){
    const b=h+3+9*n,along=.038*(hash(b)-.5);
    const across=(hash(b+1)<.36?-1:1)*r*(.64+2.6*hash(b+2)**2);
    const rad=.00155+.0037*hash(b+3)**2;
    put(u+along*cos(a)-across*sin(a),v+along*sin(a)+across*cos(a),.005+.004*hash(b+4),
     a+PI*hash(b+5),rad*(1+.8*hash(b+6)),rad,n%4===0?silt:n%3?quartz:sand,
     (.92+1.5*hash(b+7))*strength*Math.min(1,count-n));
   }
  }
 }
}

// Ochre films accumulate in irregular patches across the sand grains.
// No individual cell geometry. Fade the grain-scale coverage in by area.
function diatoms({seed,amount},detail,put){
 for(let i=0;i<15;i++){
  const k=seed+1073*i,a=hash(k+3)*PI*2,r=.39*hash(k+4)**.7;
  const x=r*cos(a),y=.75*r*sin(a),angle=.45*sin(a)+i*.09;
  const c=cos(angle),s=sin(angle),length=.052+.075*hash(k+2);
  put(x,y,.0018,angle,length,.041,i%3?olive:detritus,.68*amount);
  if(!detail)continue;
  const count=16+82*detail;
  for(let j=0;j<count;j++){
   const b=k+j*9+12,u=length*(hash(b)+hash(b+1)-1)*1.8;
   const v=.088*(hash(b+2)+hash(b+3)-1)+.019*sin(38*u+a);
   const rad=.0018+.012*hash(b+4)**3;
   put(x+c*u-s*v,y+s*u+c*v,.0022,angle+hash(b+5),rad*1.8,rad,
    hash(b+7)<.25?rust:j%4?olive:detritus,amount*(.42+.87*hash(b+6))*Math.min(1,count-j));
  }
 }
}

export function drawAggregates(patches,bed,time,rows,ellipsoid,record){
 // Reserve a coarse footprint for each site, then apportion the rest by
 // projected area. One full patch costs at most 364 base + 1533 fine
 // splats (7 nodes, 6 branches each, 5 strand segments, 35 flakes).
 const area=patches.reduce((sum,{width})=>sum+width*width,0);
 const budget=AGGREGATE_LIMIT-16*patches.length;
 for(const {p,width} of patches){
  const start=rows.length,put=footprint(p,bed,time,rows,ellipsoid);
  const share=budget*width*width/area;
  const fine=Math.min(1,(width/154)**2,(share-364)/1533);
  const blend=Math.max(0,Math.min(1,(width-10)/24,(share-364)/130));
  const shape=p.s.pool==='bedDiatoms'?diatoms:p.s.bed?sediment:marineSnow;
  function fade(weight){
   return weight===1?put:(x,y,z,a,l,r,c,t)=>put(x,y,z,a,l,r,c,t*weight);
  }
  if(width<6)put(0,0,.003,0,.19,.095,p.s.bed?furrow:film,(p.s.bed?.072:.48)*p.amount);
  else{
   if(blend<1)shape(p,0,fade(1-blend));
   if(blend>0)shape(p,fine,fade(blend));
  }
  record({speciesId:p.s.id,commonName:p.s.name,state:p.s.form},start,rows.length);
 }
}

export const suspendedLight=/* glsl */`
 uniform vec3 color;
 uniform float absorption,scattering,opacity,ior,submerged;
 ${columnGLSL}
 vec3 throughWater(vec3 lit,vec3 p){
  vec3 path=p-cameraPosition;
  return coastalSightPath(lit,cameraPosition,normalize(path),length(path),
   env(vec3(0,1,0),1.),sunColor,sunDirection,cloudBeam(p));
 }
`;

export const aggregateFragment=suspendedLight+/* glsl */`
 uniform mat4 projectionMatrix;
 varying vec2 vGaussian;
 varying vec4 vCore;
 varying vec3 vTint,vCenter,vRimWorld;
 varying float vDensity;
 void main(){
  float r2=dot(vGaussian,vGaussian);
  if(r2>9.)discard;
  float alpha=1.-exp(-vDensity*exp(-.5*r2));
  if(alpha<.003)discard;
  vec3 p=vCenter+vRimWorld,n=vCore.xyz;
  vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
  gl_FragDepth=clamp(.5+.5*clip.z/clip.w,0.,1.);
  bool floating=dot(n,n)<.5;
  if(floating)n=normalize(vec3(0.,1.,0.)+.86*normalize(cameraPosition-p));
  vec3 lit=shadeOriented(vTint,n,p,vec4(.96,0.,1.,0.),sampleSunShadow(p,n),floating?.35:0.);
  if(submerged>.5)lit=throughWater(lit,p);
  gl_FragColor=vec4(lit,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;
