import {orbitRadii} from './subtidal.js';

export const maskGLSL=/* glsl */`
// The three families share a nasal arch, a ring of bone around each
// orbit and the actual dental arc. Within a family the vault, cheek
// arch and the space cut away under it change independently.
float orbitRadius(float design){
 const float heights[${orbitRadii.length}]=float[${orbitRadii.length}](${orbitRadii.join(',')});
 return heights[int(floor(design))];
}
vec2 orbitCoord(vec2 yz,vec4 eye){
 float u=abs(yz.x)-eye.y;
 return vec2(u,yz.y-eye.x-u*eye.w);
}
float maskField(vec3 p,vec3 tag,vec4 bone,vec4 eye,out vec3 pattern){
 p.y=abs(p.y);
 float w=bone.x,h=bone.y,z=p.z;
 float v=floor(tag.y),t=min(1.12,p.y/bone.w);
 float archZ=z+h-.035-bone.z*t*t;
 vec3 vault=p-vec3(-.023,0.,.054);
 vec3 cheek=p-vec3(.038,.78*w,-.051);
 float d,bridge;
 if(v<4.){
  // High domes, weeping cheekbones and a stepped frontal crest.
  float flare=v==3.?-.33:v==1.?.24:.07;
  float breadth=w+clamp(vault.z,-.108,.097)*flare;
  if(v==2.){
   d=seaBox(vault,vec3(.132,breadth,.135),.102);
   d=seaMeld(d,seaBox(p-vec3(.002,0.,.168),vec3(.089,.078,.056),.028),.016);
  }else{
   d=seaOval(vault,vec3(.148,breadth,v==0.?.181:.158));
  }
  cheek.z+=(v==1.?.34:v==3.?-.64:.16)*cheek.y;
  cheek.y-=(v==0.?.33:-.12)*cheek.z;
  d=seaMeld(d,seaOval(cheek,vec3(.069,v==3.?.081:.055,v==0.?.08:.05)),.035);
  bridge=(v==0.?.49:v==2.?.66:.348)*w;
 }else if(v<8.){
  // A buttress under each brow. Some arches curl under the temples
  // while the outer edge of a swept brow flares up past the vault.
  if(v==6.)d=seaOval(vault,vec3(.152,w,.166));
  else{
   vault.y-=(v==7.?.29:.04)*vault.z;
   d=seaBox(vault,vec3(.132,w-.01,v==7.?.103:.121),v==7.?.065:.092);
   if(v==4.)d=seaMeld(d,seaOval(p-vec3(.002,0.,.143),vec3(.114,.119,.066)),.038);
  }
  vec3 brow=p-vec3(.08,eye.y,eye.x+.062);
  brow.z-=brow.y*eye.w;
  d=seaMeld(d,seaBox(brow,vec3(.046,w*.49,.033),v==7.?.013:.032),.029);
  cheek.z-=(v==6.?-.53:.22)*cheek.y;
  d=seaMeld(d,seaBox(cheek,vec3(.065,.06,v==6.?.061:.037),v==4.?.017:.033),.032);
  bridge=w*(v==5.?.74:v==7.?.63:.545);
 }else{
  // Lift the entire zygomatic arch from the maxilla to the outer
  // socket. On open arches the outer strut returns to the last tooth.
  vault.y+=vault.z*(v==11.?.36:v==9.?-.22:.09);
  if(v==9.)d=seaBox(vault,vec3(.133,w,.158),.086);
  else d=seaOval(vault,vec3(.148,w,v==8.?.167:.139));
  cheek.z-=cheek.y*(v==8.?.65:v==11.?-.19:.34);
  d=seaMeld(d,seaOval(cheek,vec3(.072,w*.394,v==11.?.061:.038)),.026);
  if(v==10.||v==9.){
   vec3 strut=p-vec3(.025,bone.w+.009,-.081);
   strut.y-=.35*strut.z;
   d=seaMeld(d,seaOval(strut,vec3(.037,.018,.064)),.018);
  }
  bridge=w*(v==8.?.581:v==11.?.641:.356);
 }
 // Taper from the cheek toward the mouth, then flare into the dental arch.
 float neck=clamp((-z-.065)/(h-.103),0.,1.);
 bridge+=.019*abs(2.*neck-1.)+.016*(1.-neck);
 vec3 stem=p-vec3(.043+.019*neck,0.,-.452*h);
 d=seaMeld(d,seaBox(stem,vec3(.068,bridge,.47*h),.046),.033);
 vec3 arch=vec3(p.x-.067+.038*t*t,max(0.,p.y-bone.w),archZ);
 d=seaMeld(d,seaBox(arch,vec3(.055,.033,.032),.028),.024);
 // Raise and hollow the orbits in one frame. A separate lining behind
 // the nasal aperture keeps the neck out of view at a glancing angle.
 float height=orbitRadius(tag.y);
 vec3 a=vec3(p.x-.131,orbitCoord(p.yz,eye));
 d=seaMeld(d,seaOval(a+vec3(.059,0.,0.),vec3(.059,eye.z+.024,height+.026)),.019);
 float socket=seaOval(a,vec3(.089,eye.z*1.065,height));
 d=-seaMeld(-d,socket,.01);
 float lens=seaOval(a+vec3(.075,0.,0.),vec3(.04,eye.z*.95,height*.932));
 vec3 nose=p-vec3(.132,.009,-.057);
 nose.y+=.217*nose.z;
 float nares=seaOval(nose,vec3(.093,.022-.11*clamp(nose.z,-.04,.04),.045));
 pattern=vec3(d-lens,nares,0.);
 return -seaMeld(-min(d,lens),nares,.005);
}

// Irregular courses of stone, fitted in face coordinates. Lay the eye
// surrounds as concentric rings with an integer number of stones per
// turn. Elsewhere the courses follow the brow and the arc of the teeth.
// All markings affect albedo or the surface normal, never emitted light.
vec3 tileHash(vec2 id,float seed){
 vec3 p=fract(vec3(id,seed)*vec3(.1031,.103,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.xxy+p.yzz)*p.zyx);
}
vec3 maskInlay(vec3 p,vec4 bone,vec4 eye,float design,float pixel,inout vec3 g,vec3 mineral){
 float v=floor(design),seed=fract(design)*93.5+v;
 float size=.0074+.0011*sin(seed*6.);
 float detail=1.-smoothstep(.24,.93,pixel/size);
 float side=p.y<0.?-1.:1.;
 float x=abs(p.y),y=p.z;
 vec2 bowl=orbitCoord(p.yz,eye);
 float h=orbitRadius(design);
 vec2 radius=vec2(eye.z,h);
 vec2 local=bowl/radius;
 float arc=(length(local)-1.)*sqrt(h*eye.z);
 float bite=y+bone.y-.035-bone.z*pow(min(1.12,x/bone.w),2.);
 float jaw=1.-smoothstep(-.142,-.039,y);
 // Interpolate the bends alone. Blending in the jaw's vertical offset
 // folds the coordinate system and stretches stones across the cheeks.
 float course=y+mix(.145*x-.008*cos(29.*x),bite-y-bone.y+.035,jaw);
 float u=p.y+side*smoothstep(.082,.18,x)*.63*(.117-p.x);
 vec2 uv=vec2(u,course)/size;
 // Slightly uneven cuts, shared by the two stones meeting along a seam.
 uv+=.098*sin(uv.yx*.83+uv.xy*.41)+.12*sin(uv.yx*.47-uv.xy*.253);
 bool ring=arc<.032 && p.x>.027 && x>.012;
 if(ring){
  float angle=atan(local.y,local.x+.00001)/6.2831853+.5;
  uv.y=arc/size;
  float n=max(8.,floor(6.2831853*(.5*(h+eye.z)/size+floor(uv.y)+.5)));
  uv.x=angle*n+side*7.;
 }
 float row=floor(uv.y);
 uv.x+=tileHash(vec2(11.,row),seed).x;
 vec3 pick=tileHash(floor(uv),seed);
 vec2 edge=fract(uv)-.5;
 // Select an inlay by the centre of the tessera. The left and right
 // motifs match, while the mineral and the cut of each stone differ.
 vec2 c=vec2(x,y)-size*vec2(side*edge.x,edge.y);
 float brow=c.y-eye.x-h-.006-.039*smoothstep(.0,.092,c.x);
 float band=brow+.048*c.x/bone.x;
 float style=floor(fract(design)*5.);
 float key=style<.5?.038:style<1.5?.031:.026;
 vec2 centre=vec2(c.x,brow-key);
 float medallion=length(centre*vec2(.95,1.15));
 float path=abs(band-.016);
 if(style<.5){
  // Inset lozenge and a stepped double fret.
  medallion=abs(centre.x)+abs(centre.y);
  path=abs(band-.007-.01*floor(3.*abs(fract(c.x/.088)-.5)));
 }else if(style<1.5){
  path=abs(band-.013-.011*sin(48.*c.x));
 }else if(style<2.5){
  medallion=abs(centre.x)*.48+abs(centre.y)*1.36;
  path=abs(length(vec2(c.x-.085,band-.01))-.025);
 }else if(style<3.5){
  medallion=abs(centre.x-.075)+abs(centre.y+.028);
  path=abs(abs(band-.017)-.012);
 }else{
  // Fold the two wings down to meet at the tip of a central chevron.
  medallion=abs(centre.y+.025-.78*centre.x)+.35*centre.x;
  path=abs(band-.011+.014*cos(59.*c.x));
 }
 float ink=0.,shell=0.;
 if(ring){
  ink=row<0.?.72:(row==2.?.14+.26*step(2.,style):0.);
  shell=row==1.?.09+.17*step(style,2.):0.;
 }else if(brow>-.036 && p.x>-.015){
  ink=path<.005?.73:0.;
  shell=abs(path-.01)<.004?.38:0.;
  if(medallion<.034){
   ink=medallion>.022||medallion<.008?.88:0.;
   shell=ink>0.?0.:.75;
   if(style>3.5){
    ink=medallion<.021?.83:.32;
    shell=medallion>.021?.59:0.;
   }
  }
 }else{
  float curl=abs(c.y+.099+.024*cos(c.x*31.));
  float rim=abs(bite-.012-size*edge.y);
  if(bite<.056){
   ink=rim<.005?.43:0.;
   shell=abs(rim-.011)<.004?.24:0.;
  }else if(c.x>.047 && curl<.006)ink=.38;
 }
 // Celadon, jade, turquoise and occasional pale chips in a dark binder.
 vec3 base=mix(vec3(.055,.454,.568),vec3(.14,.524,.333),.5+.5*sin(seed));
 base=mix(base,mineral,.25);
 vec3 stone=mix(base,vec3(.187,.606,.59),pick.x*.46);
 stone*=.77+.43*pick.y;
 stone=mix(stone,vec3(.508,.673,.55),.68*smoothstep(.8,1.,pick.z));
 stone=mix(stone,vec3(.683,.711,.533),shell);
 stone=mix(stone,vec3(.018,.092,.111),ink);
 float seam=max(abs(edge.x),abs(edge.y));
 float aa=clamp(pixel/size,.018,.42);
 float joint=smoothstep(.454-.47*aa,.49+.47*aa,seam);
 stone=mix(stone,vec3(.036,.137,.127),joint*.35);
 vec2 tilt=(pick.xy-.5)*.066+edge*smoothstep(.357,.5,seam)*.25;
 if(ring){
  vec2 r=normalize(local+vec2(.0001));
  tilt=mat2(-r.y,r.x,r.x,r.y)*tilt;
  tilt.x*=side;
 }
 g=normalize(g)+detail*vec3(0.,tilt);
 return mix(base*.958,stone,detail);
}
`;
