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

// The relief is cut into the field before ray intersection. Distances
// are in head units, so outlines, raised stones and recesses turn with
// the skull and change the profile and the geometric surface normals.
float fretLine(vec2 p,vec2 a,vec2 b){
 vec2 u=b-a;
 return length(p-a-u*clamp(dot(p-a,u)/dot(u,u),0.,1.));
}
float fretBox(vec2 p,vec2 b){
 vec2 q=abs(p)-b;
 return length(max(q,0.))+min(0.,max(q.x,q.y));
}
vec2 browSpace(vec2 yz,vec4 eye,float design){
 float v=floor(design);
 float z=v==7.?.119:v==10.?.14:v==11.?.122:v==9.?.145:v==5.?.115:v==4.?.127:v==2.?.15:.155;
 // Keep the plaque clear of the actual orbital opening.
 z=max(z,eye.x+orbitRadius(design)+.031);
 return yz-vec2(0.,z);
}
float browArt(vec2 p,float design){
 float v=floor(design);
 vec2 a=vec2(abs(p.x),p.y);
 if(v==0.||v==2.||v==6.||v==9.){
  // Profile in an oval setting. A brow ridge runs out to a stepped
  // nose, lips, chin, curled ear and the three fins of the crown.
  p*=vec2(.86,.93);
  float brow=length(p-vec2(-.006,.003))-.026;
  float face=min(brow,fretBox(p-vec2(.004,-.012),vec2(.018,.014))-.003);
  face=min(face,fretLine(p,vec2(.016,.011),vec2(.03,-.006))-.005);
  face=max(face,-fretLine(p,vec2(.013,-.016),vec2(.032,-.014))+.0028);
  face=max(face,.0048-length(p-vec2(.012,.005)));
  face=min(face,abs(length(p-vec2(-.026,-.008))-.01)-.0035);
  for(int j=0;j<3;j++){
   float t=float(j);
   face=min(face,fretLine(p,vec2(.005-.013*t,.021-.004*t),vec2(.009-.022*t,.037-.008*t))-.004);
  }
  float setting=abs(length(p*vec2(.84,1.))-.046)-.003;
  return min(face,setting);
 }
 if(v==1.||v==4.||v==8.||v==11.){
  // An elongated swimming effigy, with a curled tail, split fins
  // and a single socket. A second course follows the belly.
  if(v==1.||v==11.)p.x=-p.x;
  float body=length((p-vec2(.019,.001))*vec2(.35,1.))-.016;
  body=min(body,length(p-vec2(.058,.005))-.018);
  body=max(body,.005-length(p-vec2(.061,.009)));
  body=min(body,fretLine(p,vec2(.032,.009),vec2(.006,.028))-.005);
  body=min(body,fretLine(p,vec2(.011,.009),vec2(-.009,.024))-.004);
  body=min(body,fretLine(p,vec2(-.019,0.),vec2(-.055,-.008))-.006);
  float tail=abs(length(p-vec2(-.058,.008))-.016)-.0045;
  body=min(body,max(tail,min(p.x+.058,.01-p.y)));
  float line=abs(p.y+.032-.015*pow(a.x/.079,2.))-.003;
  return min(body,max(line,a.x-.081));
 }
 // Mirrored stepped hooks supporting a central diamond.
 vec2 q=a-vec2(.063,.002);
 q.y+=.18*q.x;
 float curl=max(abs(fretBox(q,vec2(.039,.021)))-.004,min(q.y+.003,-.004-q.x));
 curl=min(curl,fretLine(q,vec2(.004,-.021),vec2(.004,.002))-.0045);
 curl=min(curl,fretLine(q,vec2(.004,.002),vec2(.021,.002))-.0045);
 float jewel=a.x+abs(a.y)*.72-.016;
 return min(curl,jewel);
}
float maskField(vec3 p,vec3 tag,vec4 bone,vec4 eye,out vec3 pattern){
 vec2 top=browSpace(p.yz,eye,tag.y);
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
 if(p.x>.015 && abs(top.y)<.069 && p.y<.139){
  float art=browArt(top,tag.y);
  float height=.0046*(1.-smoothstep(-.0025,.001,art))-.0017*(1.-smoothstep(.001,.004,abs(art-.002)));
  d-=height*smoothstep(.015,.061,p.x);
 }
 // Taper from the cheek toward the mouth, then flare into the dental arch.
 float neck=clamp((-z-.065)/(h-.103),0.,1.);
 bridge+=.019*abs(2.*neck-1.)+.016*(1.-neck);
 vec3 stem=p-vec3(.043+.019*neck,0.,-.452*h);
 d=seaMeld(d,seaBox(stem,vec3(.068,bridge,.47*h),.046),.033);
 vec3 arch=vec3(p.x-.075+.038*t*t,max(0.,p.y-bone.w),archZ);
 d=seaMeld(d,seaBox(arch,vec3(.06,.033,.032),.028),.024);
 // A narrow return of exposed tissue at the root of the teeth.
 vec3 gum=arch-vec3(.041,0.,-.011);
 float lining=seaBox(gum,vec3(.023,.02,.006),.0054);
 float margin=max(d-lining,min(-arch.z-.012,.006-arch.y));
 d=seaMeld(d,lining,.003);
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
 pattern=vec3(d-lens,nares,margin);
 return -seaMeld(-min(d,lens),nares,.005);
}


// Invertible deformations of an irregular point lattice. The orbit
// courses wrap in angle. The rest bend with the jaw and the brow.
// Keeping the third coordinate lets a chip wrap over a cheek or a
// temple without smearing it into a long stripe at grazing incidence.
vec3 stoneHash(vec3 id,float seed){
 vec3 p=fract((id+seed)*vec3(.1031,.103,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.xxy+p.yzz)*p.zyx);
}
float courseShift(float x,float jaw,vec4 bone){
 float t=min(1.12,x/bone.w);
 return mix(.145*x-.008*cos(29.*x),-bone.z*t*t,jaw);
}
vec3 chipNormal(vec3 p,vec4 bone,vec4 eye,float design){
 vec2 e=vec2(.00089,-.00089);
 vec3 f,tag=vec3(1.,design,1.);
 vec3 g=e.xyy*maskField(p+e.xyy,tag,bone,eye,f)
       +e.yyx*maskField(p+e.yyx,tag,bone,eye,f)
       +e.yxy*maskField(p+e.yxy,tag,bone,eye,f)
       +e.xxx*maskField(p+e.xxx,tag,bone,eye,f);
 return g/max(length(g),.000001);
}
vec3 maskInlay(vec3 p,vec4 bone,vec4 eye,float design,float pixel,inout vec3 g,vec3 mineral){
 // Stable tile IDs even when the interpolator rounds adjacent pixels differently.
 float v=floor(design),seed=floor(fract(design)*4096.+.5)*(93.5/4096.)+v;
 float size=.0082+.00091*sin(seed*6.);
 float detail=1.-smoothstep(.26,.99,pixel/size);
 float side=p.y<0.?-1.:1.;
 float x=abs(p.y),y=p.z;
 vec2 radius=vec2(eye.z,orbitRadius(design));
 vec2 local=orbitCoord(p.yz,eye)/radius;
 float scale=sqrt(radius.x*radius.y);
 float arc=(length(local)-1.)*scale;
 bool ring=arc<.027 && p.x>.027 && x>.012;
 bool lower=y<-.068;
 float jaw=lower?1.:0.;
 vec3 pitch=vec3(1.22,1.03,.91)*size;
 vec3 u=vec3(p.xy,y+courseShift(x,jaw,bone))/pitch;
 float n=floor(6.2831853*scale/size+.5);
 if(ring)u.yz=vec2((atan(local.y,local.x+.000001)/6.2831853+.5)*n,arc/size);
 float best=1.e4,runner=1.e4;
 vec3 centre=vec3(0.),second=vec3(0.),pick=vec3(0.);
 // Nearest and next nearest seed define the facet and its bisector.
 // A row offset, shear and individual cuts break up four-way corners.
 for(int i=0;i<27;i++){
  vec3 cell=floor(u)+vec3(i%3,(i/3)%3,i/9)-1.;
  vec3 id=cell;
  if(ring)id.y=mod(id.y,n)+side*139.;
  vec3 rand=stoneHash(id,seed);
  vec3 q=cell+.5+(rand-.5)*vec3(.58,.58,ring?.27:.54);
  q.y+=.189*sin(cell.z*2.4+seed);
  vec3 d=q-u;
  float r=dot(d,d);
  if(r<best){
   runner=best;second=centre;
   centre=q;pick=stoneHash(id,seed+11.1);best=r;
  }else if(r<runner){runner=r;second=q;}
 }
 float edge=.5*(runner-best)/max(.0001,length(centre-second));
 vec3 c=centre*pitch;
 if(ring){
  float a=(centre.y/n-.5)*6.2831853;
  vec2 yz=vec2(cos(a),sin(a))*radius*(1.+centre.z*size/scale);
  c.yz=vec2(side*(yz.x+eye.y),yz.y+eye.x+yz.x*eye.w);
 }else c.z-=courseShift(abs(c.y),jaw,bone);
 // Use one geometric tangent plane at the seed for the entire cut.
 // Bevel only the narrow joints. The tilt of each cut is also fixed.
 vec3 smoothN=normalize(g);
 float bevel=1.-smoothstep(.004,.085,edge);
 vec3 plane=chipNormal(c,bone,eye,design);
 if(dot(plane,smoothN)<.25)plane=smoothN;
 plane=normalize(plane+.174*(pick-.5));
 vec3 chip=normalize(plane+bevel*.195*clamp((p-c)/size,-1.,1.));
 g=normalize(mix(smoothN,chip,detail));

 vec3 base=mix(vec3(.046,.421,.533),vec3(.118,.507,.336),.5+.5*sin(seed));
 base=mix(base,mineral,.25);
 vec3 stone=mix(base,vec3(.187,.606,.59),pick.x*.46);
 stone*=.69+.56*pick.y;
 stone=mix(stone,vec3(.508,.673,.55),.68*smoothstep(.79,1.,pick.z));
 float aa=clamp(pixel/size,.02,.48);
 stone=mix(stone,vec3(.028,.114,.11),.44*(1.-smoothstep(.0,.042+.28*aa,edge)));
 stone=mix(base*.965,stone,detail);
 vec3 dark=vec3(.017,.064,.072),ivory=vec3(.676,.698,.497);
 if(ring){
  stone=mix(stone,dark,centre.z<0.?.78:centre.z>2.?.38:0.);
  if(centre.z>1. && centre.z<2.)stone=mix(stone,ivory,.26);
 }else{
  float t=min(1.12,abs(c.y)/bone.w);
  float bite=c.z+bone.y-.035-bone.z*t*t;
  if(abs(bite-.014)<.005)stone=mix(stone,dark,.53);
  if(abs(bite-.025)<.004)stone=mix(stone,ivory,.27);
 }
 vec2 b=browSpace(p.yz,eye,design);
 if(p.x>.015 && abs(b.y)<.069 && x<.139){
  float art=browArt(b,design);
  float width=max(.00055,pixel*.64);
  float groove=1.-smoothstep(.001,.004+width,abs(art-.002));
  float cameo=1.-smoothstep(-width,width,art);
  stone=mix(stone,dark,.85*groove);
  stone=mix(stone,ivory*(.77+.26*pick.x),.84*cameo);
 }
 return stone;
}
`;
