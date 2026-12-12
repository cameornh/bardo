// An angular map of cumulative warm-air exposure. Each channel stops at a
// different physical distance. Rotation only changes the lookup direction.
import {DataTexture, RGBAFormat, LinearFilter, RepeatWrapping} from 'three';

const columns=32, rows=17;
export const liveMirageGain=5;
export const pathEnds=[12,32,80,192];
const quadrature=pathEnds.flatMap((end,i)=>{
 const start=i?pathEnds[i-1]:0,count=2+i,step=(end-start)/count;
 return Array.from({length:count},(_,j)=>({t:start+(j+.5)*step,step,store:j===count-1}));
});
const directions=Array.from({length:columns*rows},(_,i)=>{
 const az=(i%columns)*2*Math.PI/columns;
 const s=2*Math.floor(i/columns)/(rows-1)-1,y=s*Math.abs(s),r=Math.sqrt(1-y*y);
 return [r*Math.cos(az),y,r*Math.sin(az)];
});

// Heat above a mild-air baseline, in units of 20 Celsius degrees. The
// temperature response is artistic; the integral is measured along the ray.
export function warmAir(celsius){return Math.max(0,Math.min(5,(celsius-12)/20));}

export class ThermalSightlines{
 constructor(trackHot=false){
  this.data=new Uint8Array(columns*rows*4);
  this.texture=new DataTexture(this.data,columns,rows,RGBAFormat);
  this.texture.magFilter=this.texture.minFilter=LinearFilter;this.texture.wrapS=RepeatWrapping;
  this.texture.needsUpdate=true;this.nextUpdate=-Infinity;
  if(trackHot){
   this.hotData=new Uint8Array(this.data.length);
   this.hotTexture=new DataTexture(this.hotData,columns,rows,RGBAFormat);
   this.hotTexture.magFilter=this.hotTexture.minFilter=LinearFilter;
   this.hotTexture.wrapS=RepeatWrapping;this.hotTexture.needsUpdate=true;
   this.probe={hot:0};
  }
 }
 update(x,y,z,time,state,sample,dynamic=false){
  const moved=Math.hypot(x-this.x,y-this.y,z-this.z);
  if(moved<10 && state===this.state && (time<this.nextUpdate || (!dynamic&&moved<.4)))return false;
  this.state=state;this.x=x;this.y=y;this.z=z;this.nextUpdate=time+.18;
  let offset=0,changed=false,hotChanged=false;this.hasHot=false;
  for(const [dx,dy,dz] of directions){
   let heatMetres=0,hotMetres=0;
   for(const {t,step,store} of quadrature){
    if(this.probe)this.probe.hot=0;
    heatMetres+=step*sample(x+t*dx,y+t*dy,z+t*dz,this.probe);
    if(this.probe)hotMetres+=step*this.probe.hot;
    if(store){
     const value=Math.round(255*(-Math.expm1(-heatMetres/65)));
     if(value!==this.data[offset]){this.data[offset]=value;changed=true;}
     if(this.probe){
      const hot=Math.round(255*(-Math.expm1(-hotMetres/42)));
      if(hot)this.hasHot=true;
      if(hot!==this.hotData[offset]){this.hotData[offset]=hot;hotChanged=true;}
     }
     offset++;
    }
   }
  }
  if(hotChanged)this.hotTexture.needsUpdate=true;
  if(changed)this.texture.needsUpdate=true;return changed||hotChanged;
 }
 dispose(){this.texture.dispose();this.hotTexture?.dispose();}
}

export const thermalPathGLSL=`
 uniform sampler2D uThermalPaths;
 vec4 pathColumns(vec3 d){
  float az=dot(d.xz,d.xz)>1e-10?atan(d.z,d.x):0.;
  float el=sign(d.y)*sqrt(abs(d.y));
  return textureLod(uThermalPaths,vec2(az*.1591549431+.5/32.,(.5+(el*.5+.5)*16.)/17.),0.);
 }
 float pathWarmth(vec4 c,float metres){
  if(metres<=12.)return c.x*smoothstep(4.,12.,metres);
  if(metres<=32.)return mix(c.x,c.y,(metres-12.)/20.);
  if(metres<=80.)return mix(c.y,c.z,(metres-32.)/48.);
  return mix(c.z,c.w,clamp((metres-80.)/112.,0.,1.));
 }
 // Track a moving patch of air in world coordinates. Beyond the patch,
 // adjacent silhouettes share a phase even when their depths differ greatly.
 vec2 thermalEddies(vec3 eye,vec3 ray,float metres,float time){
  vec3 p=eye+ray*min(65.,metres*.7);
  float a=dot(p,vec3(.42,.71,.13))+.68*time;
  float b=dot(p,vec3(-.17,1.41,.51))-.91*time;
  float c=dot(p,vec3(.71,.37,-.29))+.37*time;
  return vec2(.22*sin(b+.9*sin(c))+.12*sin(a-c),.62*sin(a+1.2*sin(b))+.38*sin(c-.7*sin(a)));
 }`;
