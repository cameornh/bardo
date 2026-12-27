import * as T from 'three';
import {SURF_COLUMNS,SURF_STEP,foamTravel} from './shore-break.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from './coastal-climate.js';

import {shoreProfileAtlas,PROFILE_SEGMENTS,PROFILE_GAIN_STEPS} from './shore-profile.js';

export const shoreFrameGLSL=`
 uniform sampler2D surfSections,surfProfile;
 uniform vec2 surfWindow;
 const vec2 shoreAxis=vec2(.906308,-.422618),shoreNormal=vec2(.422618,.906308);
 void foldShore(inout vec3 p,inout vec3 du,inout vec3 dv,float spacing,float edgeWeight,out float detail){
  detail=0.;
  if(surfWindow.y<=0.)return;
  float column=dot(p.xz,shoreAxis)/${SURF_STEP}.-surfWindow.x;
  if(column<0.||column>=${SURF_COLUMNS-1}.)return;
  int i=int(floor(column));float u=fract(column),c=dot(p.xz,shoreNormal);
  // Finish the handoff inside the refined cells. A lone folded vertex on the
  // outer grid would otherwise spread its white lip over its entire triangle fan.
  float dist=length(p.xz-cameraPosition.xz),fade=1.-smoothstep(34.,54.,dist);
  if(fade<=0.)return;
  for(int k=0;k<2;k++){
   vec4 l=texelFetch(surfSections,ivec2(i,k),0),r=texelFetch(surfSections,ivec2(i+1,k),0);
   if(max(l.z,r.z)<=0.)continue;
   if(l.y==0.)l.xy=r.xy;if(r.y==0.)r.xy=l.xy;
   vec4 s=mix(l,r,u),ds=(r-l)/${SURF_STEP}.;
   float q=(c-s.x)/s.y;if(q<=-1.||q>=2.)continue;
   // A plunging lip doubles back within a fraction of the half-width. A cell
   // that cannot resolve this turn hands its slope and foam to the pixel shader.
   float weight=fade*edgeWeight*smoothstep(3.,13.,s.y/max(.0001,spacing));
   detail=max(detail,weight);
   if(weight<=0.)continue;
   float index=(q+1.)*${PROFILE_SEGMENTS/3}.;int tap=min(${PROFILE_SEGMENTS-1},int(index));
   vec4 curve=mix(texelFetch(surfProfile,ivec2(tap,0),0),texelFetch(surfProfile,ivec2(tap+1,0),0),index-float(tap));
   vec2 profile=curve.xy,deriv=curve.zw;
   vec2 offset=weight*s.y*s.zw*profile;
   vec2 along=weight*((ds.y*s.zw+s.y*ds.zw)*profile-s.zw*deriv*(ds.x+q*ds.y));
   vec2 normal=weight*s.zw*deriv;
   vec2 dx=shoreAxis.x*along+shoreNormal.x*normal,dz=shoreAxis.y*along+shoreNormal.y*normal;
   p+=vec3(shoreNormal.x*offset.x,offset.y,shoreNormal.y*offset.x);
   du+=vec3(shoreNormal.x*dx.x,dx.y,shoreNormal.y*dx.x);
   dv+=vec3(shoreNormal.x*dz.x,dz.y,shoreNormal.y*dz.x);
  }
 }
 void foldShore(inout vec3 p,inout vec3 du,inout vec3 dv){
  float unused;foldShore(p,du,dv,0.,1.,unused);
 }`;

// The texture holds coefficients along each crest, never a height map. In
// particular its forward deformation can reverse the horizontal Jacobian.
export class ShoreBreakView{
 constructor(uniforms){
  this.data=new Float32Array(SURF_COLUMNS*5*4);
  this.texture=new T.DataTexture(this.data,SURF_COLUMNS,5,T.RGBAFormat,T.FloatType);
  this.texture.needsUpdate=true;
  uniforms.surfSections={value:this.texture};
  this.profile=new T.DataTexture(shoreProfileAtlas(),PROFILE_SEGMENTS+1,PROFILE_GAIN_STEPS+2,T.RGBAFormat,T.FloatType);
  this.profile.needsUpdate=true;uniforms.surfProfile={value:this.profile};
  this.window=new T.Vector2();uniforms.surfWindow={value:this.window};
 }
 update(sea,eye,refine){
  const field=sea.shoreBreak;
  if(!field||sea.speed<.1||Math.abs(field.land.shoreDistance(eye.x,eye.z))>200){this.window.y=0;return;}
  const start=Math.floor((ax*eye.x+az*eye.z)/SURF_STEP)-(SURF_COLUMNS-1)/2;
  const dirty=!this.window.y||start!==this.window.x||this.field!==field||this.time!==sea.time||
   this.speed!==sea.speed||this.heading!==sea.heading||this.tide!==sea.seaLevel||this.bed!==sea.bedHeight;
  this.heading=sea.heading;
  this.window.set(start,1);this.field=field;this.time=sea.time;this.speed=sea.speed;this.tide=sea.seaLevel;this.bed=sea.bedHeight;
  for(let j=0;j<SURF_COLUMNS;j++){
   const i=start+j,section=dirty?field.section(i):null;
   if(dirty)for(let past=0;past<3;past++){
    const e=section.history[past],row=2+((section.cycle-past)%3+3)%3;
    const offset=4*(row*SURF_COLUMNS+j),impact=.15*e.duration;
    const age=sea.time-e.peak-impact;
    let x=e.start+impact*e.speed+.86*e.width,w=e.width;
    if(e.fan){
     const t=Math.max(0,age);
     // Encode the local runup relative to the deep-water reference
     // used by historical beaches. Keep this texture at five rows.
     w+=.24*e.fan*t/(1+t);
     x+=foamTravel(e.speed,e.fan,t)-Math.sqrt(9.81*w)*.72*t/(1+.15*t);
    }
    this.data.set([x,age,w,e.strength],offset);
   }
   for(let k=0;k<2;k++){
    const n=4*(k*SURF_COLUMNS+j);
    if(dirty){const s=section.rows[k];if(s)this.data.set(s,n);else this.data.fill(0,n,n+4);}
    if(!j)continue;
    const prev=n-4;
    if(!(this.data[n+2]>0||this.data[prev+2]>0))continue;
    const a=i*SURF_STEP,c=this.data[n+1]?this.data[n]:this.data[prev],prevC=this.data[prev+1]?this.data[prev]:c;
    const x=ax*a+nx*c,z=az*a+nz*c,px=ax*(a-SURF_STEP)+nx*prevC,pz=az*(a-SURF_STEP)+nz*prevC;
    if(Math.hypot(x-eye.x,z-eye.z)>60)continue;
    const w=Math.max(this.data[n+1],this.data[prev+1])*2.05;
    refine(Math.min(x,px)-nx*w,Math.max(x,px)+nx*w,Math.min(z,pz)-nz*w,Math.max(z,pz)+nz*w);
   }
  }
  if(dirty)this.texture.needsUpdate=true;
 }
 dispose(){this.texture.dispose();this.profile.dispose();}
}
