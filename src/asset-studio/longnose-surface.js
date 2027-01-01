import {meld,sectionDepth} from './sea-surface-math.js';

const {max,min,sqrt,hypot,abs}=Math;
export const shieldTag=-25;

// Forward, lateral and up in carapace lengths. Draw the back of an
// ellipsoid out into a pear by reducing both cross radii towards the
// nose. A pair of shallow grooves separates the domed chambers.
function station(t){
 const k=sqrt(max(.09,1.63*(1.045-t)));
 const r=sqrt(max(0,4*t*(1-t)));
 return {width:.395*k*r,height:.223*k*r,axis:.008+.126*t*t,k};
}
function groove(w,k){
 const x=(abs(w)/k-.102)*30;
 return .015/(1+x*x);
}
export function shellSection(x,sine=0){
 const {width,height,axis,k}=station(x+.47);
 const w=width*sine;
 const y=axis-groove(w,k),h=height*sqrt(max(0,1-sine*sine));
 return {x,w,y,h};
}
// From the eye ridge forward the two halves narrow together, then
// diverge at the tips. The centre of each section also supplies the
// physical picking spans.
export function rostrum(t){
 return {x:.29+.324*t,w:.043-.088*t*(1-t)+.009*t,y:.091+.07*t,r:.106-.102*t};
}
function shellDistance(form,x,w,y){
 const t=x+.47,{axis,k}=station(t);
 const back=.21*k*(hypot(2*t-1,w/(.395*k),(y-axis+groove(w,k))/(.223*k))-1);
 const tip=rostrum(min(1,max(0,(x-.29)/.324)));
 return meld(back,hypot(x-tip.x,abs(w)-tip.w,y-tip.y)-tip.r,.048);
}
function linkDistance({tag,frame},x,w,y){
 const u=min(.5,max(-.5,x));
 return hypot(x-u,w,y)-tag[1]-(u+.5)*(frame[0]-tag[1]);
}
export function shieldDepth(form,o,ray,a,b,c){
 const L=form.tag[0];
 return form.tag[3]===shieldTag
  ?sectionDepth(shellDistance,form,o,ray,a/L,b/L,c/L,.69,.0015)
  :sectionDepth(linkDistance,form,o,ray,a/L,b/L,c/L,.81);
}

export const shieldGLSL=/* glsl */`
 float shieldField(vec3 p){
  float t=p.x+.47;
  float k=sqrt(max(.09,1.63*(1.045-t)));
  float x=(abs(p.y)/k-.102)*30.;
  float h=p.z+.015/(1.+x*x)-.008-.126*t*t;
  float back=.21*k*(length(vec3(2.*t-1.,p.y/(.395*k),h/(.223*k)))-1.);
  float u=clamp((p.x-.29)/.324,0.,1.);
  vec3 point=vec3(.29+.324*u,.043-.088*u*(1.-u)+.009*u,.091+.07*u);
  float fork=length(vec3(p.x,abs(p.y),p.z)-point)-(.106-.102*u);
  return seaMeld(back,fork,.048);
 }
 // Two scales of olive and umber pigment inside the moving shell.
 // The grain follows local co-ordinates through the joints. Roughness,
 // rather than a painted light patch, gives the exposed horn its sheen.
 vec3 chitinPigment(vec3 p,vec4 tag,vec4 frame,vec4 aux,vec3 color,float pixel,inout vec2 finish){
  bool shield=tag.w== -25.;
  float scale=shield?1.:frame.y;
  float u=p.x+.5;
  vec3 q=p*scale+frame.z;
  float broad=seaCloud(10.*q);
  float grain=coastalMark(2.7*(q.xy+q.z*vec2(.37,.83)));
  float fine=coastalMark(8.3*(q.xz+q.y*vec2(-.45,.78)));
  float resolved=1.-smoothstep(.003,.019,pixel*scale);
  float dust=seaCloud(q*102.)-.5;
  float dye=.7*(broad-.5)+.33*grain+(.25*fine+.62*dust)*resolved;
  if(shield){
   float edge=p.z-.008-.126*(p.x+.47)*(p.x+.47);
   float rim=smoothstep(-.108,-.052,edge+.019*grain);
   color=mix(vec3(.357,.221,.107),color,rim);
   color=mix(color,vec3(.33,.193,.067),smoothstep(.41,.625,p.x));
   finish.x+=.054*rim;
  }else{
   float tip=smoothstep(.12,1.,u);
   color=mix(color,aux.rgb,tip);
   dye*=1.-tip*frame.w;
   finish.x-=.12*tip*frame.w;
  }
  finish.x+=.075*grain+.145*resolved*dust;
  return color*clamp(1.+dye*1.08,.46,1.75)+vec3(.11,.091,.061)*smoothstep(.42,.88,dye);
 }`;
