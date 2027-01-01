import {shellFrame} from './barnacle-form.js';

export const lidFraction=a=>a.crested?.116:.178;

// Long axis runs from the ligament to the growing lip. Rotate the upper
// valve around its hinge, including its centre, for drawing and contact.
export function valves(a){
 const {u,v,n,pos,h,r}=shellFrame(a);
 // Seat the cup on its actual tangent plane. Even on level rock the
 // lowest point moves toward the hinge as the lip turns upward.
 const tilt=.107,cos=Math.cos(tilt),sin=Math.sin(tilt),lid=lidFraction(a),half=.5-lid;
 const contact=Math.hypot(r*sin,half*h*cos);
 const hinge=pos(-.88,(contact-.88*r*sin)/h+.92*half*cos,0);
 const valve=(tilt,rise,w,thickness,side)=>{
  const x=u.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(n,Math.sin(tilt));
  const y=x.clone().cross(v);
  const center=hinge.clone().addScaledVector(x,.88*r).addScaledVector(y,rise*h);
  return {center,x,y,z:v,l:r,h:thickness*h,w:w*a.width,side};
 };
 return [valve(tilt,-.92*half,.5,half,-1),valve(tilt+.143*a.openness,.92*lid,.497,lid,1)];
}

// Store the pit on the valve in the same flared coordinates used by
// oysterField. One upper-valve channel per shell at this resolution.
export function pitPosition(a,angle){
 const x=.71*Math.cos(angle);
 const y=a.crested?.71*Math.sin(angle)*Math.max(.68,.95+.10*x)+.065*Math.sin(2.8*x+a.phase)
  :.71*Math.sin(angle)*Math.max(.53,.867+.264*x)+.14*Math.sin(2.8*x+a.phase)+.07*a.rank*x;
 return {x,y};
}

export function drawOyster(a,width,out,oval){
 const pair=valves(a);
 function lobe({center:p,x,z,l,h,w},color,rough){
  const e=oval(out,p.x,p.y,p.z,x.x*l,x.y*l,x.z*l,z.x*w,z.y*w,z.z*w,h/w,
   ...color,1,.055,a.wet,rough,0,0,0);
  if(e){e.micro=true;e.bedAligned=true;}
  return e;
 }
 for(const s of pair){
  const e=lobe(s,a.hostShell?[.059,.063,.077]:a.byssus?[.22,.15,.077]:[.54,.46,.37],a.byssus?.39:.63);
  if(e&&a.byssus)e.materialId='shell-calc';
  if(e&&width>5){
   // The integer encodes direction, the fractional part half the
   // penetration fraction. Unworked valves retain their original sign.
   const pit=s.side>0&&a.bore;
   const tag=a.hostShell?1.75*s.side:a.byssus?1.5*s.side:pit?2+Math.round(512*(1+pit.angle/Math.PI))+.5*Math.min(1,pit.depth/pit.thickness):s.side;
   e.valve=[a.crested?a.rank+2:a.rank,a.phase,tag,-11.5];
  }
 }
 if(width>5){
  const [cup,lid]=pair;
  const center=cup.center.clone().lerp(lid.center,.58);
  lobe({...cup,center,l:.68*cup.l,w:.54*cup.w,h:.119*a.height},[.14,.066,.044],.34);
 }
}

// One covariance per valve. Unequal flutes fan out from the umbo. Raised,
// interrupted growth lamellae perturb the surface normal as well as the lip.
// All marks are in shell coordinates, with the scene supplying illumination.
export const oysterGLSL=/* glsl */`
 vec4 oysterField(vec3 p,vec3 tag,float fine){
  float a=tag.y;
  vec2 q=p.xy;
  if(tag.x<0.){
   // The two sand profiles use the same hollow valve and closing
   // plane. Growth proceeds from a low umbo, or along a curved hinge.
   if(tag.x< -2.){
    bool narrow=tag.x< -3.;
    float z=sign(tag.z)*p.z;
    float rim,phase;
    if(narrow){
     q.y+=.23*q.x*q.x-.085;
     vec2 t=abs(q);
     rim=pow(pow(t.x,7.)+pow(t.y,3.),1./3.);
     phase=50.*q.x+7.*q.y+6.*q.y*q.y+.48*sin(11.*q.x+a);
    }else{
     q.x+=.095*q.y;
     q.x/=max(.47,1.-.34*q.y-.17*q.y*q.y);
     rim=length(q);
     phase=length(vec2(q.x+.16,q.y-1.07))*(76.+3.*a);
    }
    float rib=pow(.5+.5*cos(phase+.62*sin(.18*phase+a)),4.)*fine;
    float body=length(vec2(rim,.51*(z+.92-.019*rib)))-.94;
    float cavity=length(vec2(rim,.55*(z+1.09)))-.849;
    return vec4(max(max(body,-cavity),-z-.92),rim,phase,rib);
   }
   // Quahog. Each growth front expands away from the offset beak.
   // The two inner planes meet on closure, independent of relief.
   q.x+=.105*q.y;
   q.y-=.062*(1.-q.x*q.x)*sin(3.1*q.x+a*.09);
   float margin=length(q);
   float layer=length(q+vec2(.27,-.82))+.12*margin;
   float ring=layer*(62.+4.*a)+.65*sin(16.*layer)+.13*sin(8.*q.x);
   float ridge=pow(.5+.5*cos(ring),3.)*fine;
   float z=sign(tag.z)*p.z;
   float shell=length(vec2(margin,.514*(z+.92-.041*ridge)))-.94;
   float inner=length(vec2(margin,.535*(z+1.17)))-.819;
   return vec4(max(max(shell,-inner),-z-.92),margin,ring,ridge);
  }
  if(abs(tag.z)==1.5||abs(tag.z)==1.75){
   // A narrow umbo, rounded growing edge, radial cords and much finer
   // transverse growth lines. Fade closely spaced ribs at the hinge.
   bool hooked=abs(tag.z)==1.75;
   if(hooked)q.y-=.23*q.x*q.x-.105;
   q.y/=hooked?max(.31,.84+.48*q.x):max(.43,.88+.35*q.x);
   vec2 fan=vec2(1.08+q.x,q.y);
   float ring=length(fan);
   float cord=cos(((hooked?39.:64.)+14.*tag.x)*atan(fan.y,fan.x)+a+.31*q.y);
   float winter=ring*42.+a+.64*sin(q.y*5.);
   float rib=fine*smoothstep(.22,1.1,ring)*cord;
   float z=sign(tag.z)*p.z;
   float height=.074*rib+.018*fine*sin(winter);
   float shell=length(vec2(length(q)+.009*rib,.528*(z+.92-height)))-.94;
   return vec4(max(shell,-z-.92),ring,winter,rib);
  }
  bool crested=tag.x>1.;
  if(crested){
   tag.x-=2.;
   q.y-=.065*sin(2.8*q.x+a);
   q.y/=max(.68,.95+.10*q.x);
  }else{
   q.y-=.14*sin(2.8*q.x+a)+.07*tag.x*q.x;
   q.y/=max(.53,.867+.264*q.x);
  }
  float angle=atan(q.y,1.12+q.x);
  float rim=length(q);
  float f=angle*(18.+7.*tag.x)+a+1.5*q.x;
  float web=sin(f)+.56*sin(1.76*f+.7*a)+.27*sin(3.15*f-q.y);
  // Short folds curl up around the whole growing margin of the round cup.
  if(crested){
   float teeth=12.+floor(6.*tag.x);
   web=sin(teeth*atan(q.y,q.x)+a+.62*sin(5.*q.y))*smoothstep(.37,.9,rim);
  }
  float radial=rim+.036*web+.034*sin(4.*q.x+2.*q.y+a);
  float layer=length(vec2(.68*(q.x+.77),q.y))+.038*web;
  float curl=28.*layer+a+1.35*sin(7.*q.y+a);
  float flute=crested?web*1.55:web*smoothstep(-.88,.36,q.x);
  float lamella=pow(.5+.5*sin(curl),4.);
  // Both inner faces meet in the same plane when closed. Only the
  // outer shell grows ridges, so fluting cannot open a gap at the hinge.
  float z=sign(tag.z)*p.z;
  float relief=.115*flute+.068*sin(3.*q.y+a)+fine*.14*lamella;
  if(tag.z>=2.){
   float theta=((floor(tag.z)-2.)/512.-1.)*3.14159265;
   vec2 pit=.71*vec2(cos(theta),sin(theta));
   float d=length((q-pit)*vec2(1.,.58));
   relief-=fine*.60*fract(tag.z)*(1.-smoothstep(.009,.043,d));
  }
  float shell=length(vec2(radial,.528*(z+.92-relief)))-.94;
  return vec4(max(shell,-z-.92),layer,curl,flute);
 }
 void oysterSurface(vec3 o,vec3 ray,mat3 axes,vec3 size,vec3 tag,
                    out float depth,inout vec3 color,out vec3 normal){
  float pixel=max(length(dFdx(o)),length(dFdy(o)));
  float fine=1.-smoothstep(.018,.068,pixel);
  float mid=-dot(o,ray);
  vec3 q=o+mid*ray;
  float span=2.6-dot(q,q);
  if(span<=0.)discard;
  float radius=sqrt(span);
  depth=mid+radius;
  float eps=clamp(pixel*.34,.004,.022);
  vec4 sampleAt;
  for(int i=0;i<60;i++){
   sampleAt=oysterField(o+ray*depth,tag,fine);
   if(sampleAt.x<=eps)break;
   depth-=.32*sampleAt.x;
   if(depth<mid-radius)discard;
  }
  if(sampleAt.x>eps)discard;
  vec3 p=o+ray*depth;
  vec2 e=vec2(.008,-.008);
  vec3 n=normalize(e.xyy*oysterField(p+e.xyy,tag,fine).x+e.yyx*oysterField(p+e.yyx,tag,fine).x
                   +e.yxy*oysterField(p+e.yxy,tag,fine).x+e.xxx*oysterField(p+e.xxx,tag,fine).x);
  vec2 uv=p.xy+vec2(tag.x,tag.y);
  vec3 grain=texture2D(grainMap,uv*.54).rgb*2.-1.;
  float mark=coastalMark(uv*.17)+.21*grain.x;
  float band=sin(sampleAt.z+.64*mark)+.36*sin(sampleAt.z*2.31);
  if(tag.x<0.){
   if(tag.x< -2.){
    bool narrow=tag.x< -3.;
    float layer=sampleAt.z;
    float fronts=sin(.17*layer+.45*mark)+.5*sin(.43*layer+tag.y);
    float edge=smoothstep(.74,.94,sampleAt.y);
    vec3 coat;
    if(narrow){
     float rays=smoothstep(-.6,.84,sin(8.*p.y+.93*p.x+mark));
     float tip=smoothstep(.61,.96,abs(p.x)+.036*mark);
     coat=mix(vec3(.16,.071,.031),vec3(.614,.423,.175),
       clamp(.29+.46*rays+.13*fronts+.16*mark,0.,1.));
     coat=mix(coat,vec3(.79,.633,.446),.72*tip+.19*edge);
    }else{
     float growth=.51+.115*fronts+.17*mark-.43*edge;
     coat=mix(vec3(.537,.264,.086),vec3(.91,.803,.601),clamp(growth,0.,1.));
    }
    coat=mix(coat,vec3(.786,.698,.545),smoothstep(-.12,.20,-n.z*sign(tag.z)));
    color*=coat*(1.+fine*(.056*band+.089*grain.y))/
      (narrow?vec3(.39,.246,.116):vec3(.76,.568,.303));
    normal=normalize(axes*((n+fine*grain*.032)/size));
    return;
   }
   float line=sampleAt.z;
   float edge=smoothstep(.61,.95,sampleAt.y+.05*mark);
   vec3 coat=mix(vec3(.832,.751,.614),vec3(.414,.259,.128),
     clamp(.17+.122*sin(.22*line+mark)+.089*mark+.62*edge,0.,1.));
   if(n.z*sign(tag.z)<0.)coat=vec3(.788,.711,.619);
   color*=coat*(1.+.102*mark+fine*(.087*band+.084*grain.y))/vec3(.72,.618,.478);
   normal=normalize(axes*((n+fine*grain*.036)/size));
   return;
  }
  if(abs(tag.z)==1.5||abs(tag.z)==1.75){
   float lip=smoothstep(.76,.95,length(vec2(p.x,p.y/max(.43,.88+.35*p.x))));
   float tint=.42+.17*band+.22*mark+.17*tag.x+.07*sampleAt.w;
   vec3 coat=mix(vec3(.083,.054,.072),vec3(.352,.256,.103),clamp(tint,0.,1.));
   coat=mix(coat,vec3(.44,.288,.116),.71*lip);
   if(sign(tag.z)*p.z<-.89)coat=vec3(.477,.344,.251);
   if(abs(tag.z)==1.75){
    coat=mix(vec3(.021,.023,.031),vec3(.107,.091,.094),clamp(tint,0.,1.));
    coat=mix(coat,vec3(.18,.123,.074),.35*lip);
    if(sign(tag.z)*p.z<-.89)coat=vec3(.33,.201,.257);
    color*=coat*(1.+.12*grain.x*fine)/vec3(.059,.063,.077);
   }else color*=coat*(1.+.12*grain.x*fine)/vec3(.22,.15,.077);
   normal=normalize(axes*((n+fine*grain*.047)/size));
   return;
  }
  float ash=smoothstep(.12,.96,sampleAt.y+.15*band+.47*mark);
  vec3 shell=mix(vec3(.184,.133,.109),vec3(.76,.7,.58),ash);
  float violet=smoothstep(.43,.92,sin(5.*p.x+tag.y+sampleAt.w*.34)+mark*.78);
  shell=mix(shell,vec3(.27,.198,.246),violet*.62);
  shell=mix(shell,vec3(.91,.85,.72),smoothstep(.53,1.3,band+mark)*.71);
  if(tag.x>1.){
   float coat=smoothstep(-.36,1.1,band*.51+mark+.25*sampleAt.w);
   shell=mix(vec3(.78,.732,.646),vec3(.238,.253,.147),coat);
   shell=mix(shell,vec3(.94,.886,.795),smoothstep(.64,.91,length(p.xy)));
  }
  color*=shell*(1.+.33*mark+.22*grain.x*fine)/vec3(.54,.46,.37);
  normal=normalize(axes*((n+fine*grain*.105)/size));
 }
`;
