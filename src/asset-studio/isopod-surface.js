import {sectionDepth} from './sea-surface-math.js';

export const plateTag=-26;

// Transverse shield. Local X runs across the back, Y points towards
// the tail. Unpitch in metres before normalizing the longitudinal axis.
// A rounded cross section with much shorter end bevels than an ellipsoid
// leaves room for the leg bases beneath the sides of adjacent segments.
export function plateDistance({tag,frame},x,y,z){
 const h=tag[2]/tag[0],c=Math.cos(frame[3]),s=Math.sin(frame[3]);
 const v=(c*y-s*h*z)/tag[1],u=c*z+s*y/h;
 const head=frame[0]===0;
 const a=x/(.99+(head?.116:frame[0]<4?.054:-.022)*v-.072*v*v);
 const height=u+.105*v*v+.07*a*a;
 const b=v-(head?-.066:.108)*(a*a-.35);
 const r=a*a+height*height;
 return (((r*r)**2+b**8)**.125-1)*Math.min(1,tag[1]);
}
export function plateDepth(form,o,front){
 return sectionDepth(plateDistance,form,o,front,1,form.tag[1],1,.55);
}

export const plateGLSL=/* glsl */`
 float plateField(vec3 p,vec4 tag,vec4 frame,out vec3 local){
  float h=tag.z/tag.x,c=cos(frame.w),s=sin(frame.w);
  float v=(c*p.y-s*h*p.z)/tag.y,u=c*p.z+s*p.y/h;
  bool head=frame.x==0.;
  float a=p.x/(.99+(head?.116:frame.x<4.?.054:-.022)*v-.072*v*v);
  float height=u+.105*v*v+.07*a*a;
  float b=v-(head?-.066:.108)*(a*a-.35);
  local=vec3(a,b,u);
  float r=a*a+height*height;
  vec2 d=vec2(r,b*b);
  d*=d;
  return (sqrt(sqrt(sqrt(dot(d,d))))-1.)*min(1.,tag.y);
 }
 // Pale islands in a branching dorsal network. Fold around the dorsal
 // midline before warping the cell boundaries, retaining a little
 // left/right variation. The pigment thins towards the pleon and rims.
 vec3 platePigment(vec3 p,vec4 frame,vec3 ink,float pixel){
  float station=frame.x;
  vec3 seed=vec3(frame.z*37.,station*7.,1.8);
  float grain=seaCloud(seed+p*26.)-.5;
  float mottling=seaCloud(seed+vec3(p.xy*9.7,p.z*3.))-.5;
  vec2 q=vec2(abs(p.x),p.y);
  float stain=seaCloud(vec3(q*2.7,frame.z*32.));
  float scale=station==0.?3.1:2.1+.48*sin(station*1.6);
  vec2 uv=vec2(q.x*3.1,(q.y-.38*sin(5.*q.x+.83*station)+q.x*.23)*scale);
  uv+=.82*vec2(stain,seaCloud(seed+vec3(q*3.,0.)))+seed.xy;
  uv+=vec2(.22*mottling+.13*grain,.34*mottling-.08*grain);
  vec2 cell=floor(uv),f=fract(uv),d=vec2(8.);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec2 n=vec2(i,j);
   vec2 delta=n+.12+.76*seaSeeds(vec3(cell+n,frame.z)).xz-f;
   float t=dot(delta,delta);
   d=vec2(min(d.x,t),min(d.y,max(d.x,t)));
  }
  float blur=.032+min(.34,pixel*2.1);
  float width=.072+.365*stain+.18*grain+.24*mottling;
  float gap=min(sqrt(d.y)-sqrt(d.x),q.x*2.9);
  float lines=1.-smoothstep(width-blur,width+blur,gap);
  float rear=smoothstep(1.,6.,station);
  float veil=mix(.0,.43,rear)+.4*(stain-.5)+.21*grain+.18*mottling;
  float mask=mix(veil,1.,lines*(1.-rear*.71))+.22*grain+.18*mottling;
  mask+=.11*smoothstep(1.,2.,station);
  float edge=smoothstep(.78,.98,abs(p.y)+.075*grain);
  float dorsal=smoothstep(.035,.613,p.z+.26*(stain-.5)+.07*grain);
  float fade=station==8.?.64:1.;
  vec3 base=vec3(.96,.829,.619)*(.94+.22*grain);
  return mix(base,ink,clamp(mask*(1.-edge)*dorsal*fade,0.,1.));
 }
`;
