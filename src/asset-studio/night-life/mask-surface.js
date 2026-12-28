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

// The solid and the mosaic share the same centre lines. Sweep
// a stepped section over each socket in units of animal height.
float browWidth(vec4 bone){return bone.x*.87;}
vec2 browSpine(float t,vec4 eye,float height,float design){
 float cut=mod(floor(design),4.);
 float k=2.*t-1.;
 float z=eye.x+height*.72+.076+eye.w*eye.y*k*.68;
 if(cut<1.)z+=.015-.048*k*k;                      // twin high arches
 else if(cut<2.)z+=.018*cos(6.2831853*t)-.019*t; // dipping saddle
 else if(cut<3.)z+=.014-.029*abs(k)-.017*t*t;    // folded crest
 else z+=.018*sin(6.2831853*t)-.033*k*k;          // swept wings
 return vec2(.108-.062*t*t,z);
}
float ridge(vec2 section,float end){
 float foot=length(vec3(section*vec2(.91,.77),end))-.018;
 float bead=length(vec3(section-vec2(.017,0.),end))-.009;
 return seaMeld(foot,bead,.005);
}
const float orbitStep=.014;
vec2 maskRibs(vec3 p,vec4 bone,vec4 eye,float height,float design){
 vec2 radius=vec2(eye.z,height);
 float arc=(length(orbitCoord(p.yz,eye)/radius)-1.)*sqrt(radius.x*radius.y);
 float x=abs(p.y),width=browWidth(bone),u=min(x/width,1.);
 float orbit=ridge(vec2(p.x-.114+.043*u*u,arc-orbitStep),0.);
 float brow=ridge(p.xz-browSpine(u,eye,height,design),max(x-width,0.));
 return vec2(orbit,brow);
}
float bridgeKeel(vec3 p,vec4 eye,float height,float design){
 float joint=browSpine(0.,eye,height,design).y;
 float t=clamp(p.z/joint,0.,1.);
 vec2 section=vec2(p.x-.119+.017*t*t+.019*(1.-smoothstep(-.026,.02,p.z)),p.y);
 return max(max(-.032-p.z,p.z-joint),dot(abs(section),vec2(.69,.85))-.014);
}

// Quantize the saved rank for decisions shared between the
// relief and the stone cutter, including near a change in handedness.
float maskSeed(float design){
 return min(4095.,floor(fract(design)*4096.+.5));
}
// The crest grows out of both arches. Keep the handedness of the
// individual for the figure, even though the supporting skull mirrors.
const float profileCut=0.,fishCut=1.,scrollCut=2.;
float crestCut(float v){
 if(v==0. || v==2. || v==6. || v==9.)return profileCut;
 if(v==1. || v==4. || v==8. || v==11.)return fishCut;
 return scrollCut;
}
vec2 crestOrigin(float y,vec4 eye,float height,float design){
 float cut=crestCut(floor(design));
 float joint=browSpine(0.,eye,height,design).y;
 float z=min(joint+.045,.186);
 if(cut==fishCut)z=min(max(joint+.055,eye.x+height+.098),.193);
 if(cut==scrollCut)z=min(max(joint+.047,eye.x+height+.093),.205);
 return vec2(.120-2.9*y*y,z-1.2*y*y);
}
float carvedProfile(vec3 q){
 // Rounded cranium, projecting nose, chin and a hollow ear.
 float d=seaOval(q-vec3(0.,-.012,.012),vec3(.035,.039,.040));
 d=seaMeld(d,seaBox(q-vec3(.005,.009,-.011),vec3(.028,.028,.030),.014),.009);
 vec3 nose=q-vec3(.009,.038,.005);
 nose.y+=.55*nose.z;
 d=seaMeld(d,seaBox(nose,vec3(.022,.011,.014),.008),.006);
 vec3 ear=q-vec3(.025,-.024,-.003);
 d=seaMeld(d,length(ear)-.017,.004);
 d=max(d,.009-length(ear-vec3(.013,0.,0.)));
 // Cut the socket and mouth into the volume, including the lip.
 d=-seaMeld(-d,length(q-vec3(.032,.013,.015))-.013,.003);
 return max(d,-seaBox(q-vec3(.031,.033,-.017),vec3(.018,.017,.004),.004));
}
float carvedFish(vec3 q){
 // Join a full belly to a forked tail and a raked dorsal fin.
 float d=seaOval(q-vec3(0.,.013,0.),vec3(.034,.065,.030));
 vec3 tail=q-vec3(0.,-.065,0.);
 tail.z=abs(tail.z)+.56*tail.y-.014;
 d=seaMeld(d,seaOval(tail,vec3(.015,.028,.010)),.008);
 vec3 fin=q-vec3(0.,-.009,.026);
 fin.y+=.87*fin.z;
 d=seaMeld(d,seaBox(fin,vec3(.014,.019,.017),.008),.007);
 float gill=length(q.yz-vec2(.055,.005))-.030;
 d=max(d,.0045-length(vec2(q.x-.030,gill)));
 return -seaMeld(-d,length(q-vec3(.026,.048,.006))-.010,.003);
}
float carvedScroll(vec3 q){
 // Round the edges of the bars and leave open slots between their
 // returns. The two feet share the central cut stone.
 q.y=abs(q.y);
 float d=seaBox(q-vec3(0.,.048,-.022),vec3(.022,.043,.008),.006);
 d=min(d,seaBox(q-vec3(0.,.082,0.),vec3(.022,.009,.030),.006));
 d=min(d,seaBox(q-vec3(0.,.056,.022),vec3(.022,.035,.009),.006));
 d=min(d,seaBox(q-vec3(0.,.03,.012),vec3(.022,.009,.018),.006));
 d=min(d,seaBox(q-vec3(0.,.044,.001),vec3(.022,.023,.007),.006));
 float edge=.84*q.y+.48*abs(q.z+.01);
 return seaMeld(d,max(edge-.015,abs(q.x)-.032+.64*edge),.004);
}
// The vault rises behind the openwork, tying the figures back
// into the same bone as both brows even on short, sloping skulls.
float crownVault(vec3 p,vec4 eye,float height,float design){
 float z=crestOrigin(0.,eye,height,design).y;
 p-=vec3(.039,0.,z-.022);
 return seaOval(p,vec3(.066,.117,.070));
}
float crestField(vec3 p,vec4 eye,float height,float design){
 float cut=crestCut(floor(design));
 p.xz-=crestOrigin(p.y,eye,height,design);
 if(maskSeed(design)<2048.)p.y=-p.y;
 if(cut==profileCut)return carvedProfile(p);
 if(cut==fishCut)return carvedFish(p);
 return carvedScroll(p);
}

// Continue the crest into an open curl around the temple.
const float curlRadius=.023;
vec3 curlCentre(vec4 bone,vec4 eye,float height,float design){
 vec2 tip=browSpine(1.,eye,height,design);
 return vec3(tip.x,browWidth(bone),tip.y-curlRadius);
}
float templeTurn(vec3 q){
 float r=length(q.yz);
 float cut=min(-q.y,q.z-.001);
 float wrap=max(length(vec2(q.x+.46*q.y,r-curlRadius))-.013,cut);
 float tip=length(q-vec3(.004,-.006,-.020))-.013;
 return seaMeld(wrap,tip,.007);
}

// One continuous pear-shaped cut through the shell. The arch tapers
// at the bridge and flares out at its base and towards the front.
float nasalOpening(vec3 p){
 float h=(p.z+.057)/.045;
 float width=.029-.014*clamp(h,-1.,1.)+.046*(clamp(p.x,-.055,.15)-.12);
 float z=h<0.?-h*h:h;
 return (length(vec2(p.y/width,z))-1.)*.024;
}
float maskField(vec3 p,vec3 tag,vec4 bone,vec4 eye,out vec3 pattern){
 float lateral=p.y;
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
 vec3 arch=vec3(p.x-.075+.038*t*t,max(0.,p.y-bone.w),archZ);
 d=seaMeld(d,seaBox(arch,vec3(.06,.033,.032),.028),.024);
 // The crest and rolled sockets are part of the solid
 // before the eye sockets and nasal aperture are hollowed out.
 float height=orbitRadius(tag.y);
 vec2 ribs=maskRibs(p,bone,eye,height,tag.y);
 d=seaMeld(d,ribs.x,.019);
 d=seaMeld(d,ribs.y,.011);
 d=seaMeld(d,bridgeKeel(p,eye,height,tag.y),.008);
 if(mod(v,4.)<2.)d=seaMeld(d,templeTurn(p-curlCentre(bone,eye,height,tag.y)),.008);
 d=seaMeld(d,crownVault(p,eye,height,tag.y),.026);
 d=seaMeld(d,crestField(vec3(p.x,lateral,z),eye,height,tag.y),.005);
 // A narrow return of exposed tissue at the root of the teeth.
 vec3 gum=arch-vec3(.041,0.,-.011);
 float lining=seaBox(gum,vec3(.023,.02,.006),.0054);
 float margin=max(d-lining,min(-arch.z-.012,.006-arch.y));
 d=seaMeld(d,lining,.003);
 vec3 a=vec3(p.x-.131,orbitCoord(p.yz,eye));
 d=seaMeld(d,seaOval(a+vec3(.059,0.,0.),vec3(.059,eye.z+.024,height+.026)),.019);
 float socket=seaOval(a,vec3(.089,eye.z*1.065,height));
 d=-seaMeld(-d,socket,.01);
 float lens=seaOval(a+vec3(.075,0.,0.),vec3(.04,eye.z*.95,height*.932));
 pattern=vec3(d-lens,0.,margin);
 return -seaMeld(-min(d,lens),nasalOpening(p),.006);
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
const float socketRow=1.,browRow=2.,crownRow=3.,jawRow=4.,templeRow=5.;
vec2 rowOrigin(float x,float course,vec4 bone,vec4 eye,float design){
 float height=orbitRadius(design);
 if(course==browRow)return browSpine(min(x/browWidth(bone),1.),eye,height,design);
 if(course==crownRow)return crestOrigin(x,eye,height,design);
 float t=min(1.12,x/bone.w);
 return vec2(0.,course==jawRow?bone.z*t*t:.008*cos(29.*x)-.145*x);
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
// Mineral bands follow whole tiles, leaving the joints intact.
// Only the seed in the skull (c) and the seed in the cut (cell)
// enter these markings. No fragment position or viewing direction.
float band(float rows){
 return 1.-smoothstep(.25,.95,abs(rows));
}
vec3 stoneColour(vec3 stone,vec3 c,vec3 cell,vec3 pick,float course,float n,
                 float size,vec4 bone,vec4 eye,float design){
 vec3 deep=vec3(.021,.106,.124),pale=vec3(.514,.696,.542);
 float variation=floor(maskSeed(design)/1024.);
 float x=abs(c.y);
 if(course==crownRow){
  stone=mix(stone,vec3(.449,.667,.475),.30+.32*pick.y);
  if(crestCut(floor(design))==fishCut){
   // One curving lateral stripe continues out into the forked tail.
   float y=maskSeed(design)<2048.?-c.y:c.y;
   float lane=cell.z-1.1*sin(52.*y+.4);
   stone=mix(stone,deep,.41*band(lane));
   stone=mix(stone,pale,.28*band(lane+1.));
  }
 }else if(course==socketRow || course==templeRow || course==browRow){
  float wave=0.;
  if(course==socketRow && variation!=1.)wave=.81*cos(6.2831853*cell.y/n*5.+eye.w);
  float lane=cell.z-wave;
  stone=mix(stone,pale,(course==socketRow?.24:.35)*band(lane));
  stone=mix(stone,deep,(course==socketRow?.41:.54)*band(abs(lane)-2.));
 }else{
  if(course==jawRow){
   float t=min(1.12,x/bone.w);
   float rise=(variation==1. || variation==2.)?.0065*cos(9.424778*t):0.;
   float bite=c.z+bone.y-.035-bone.z*t*t-rise;
   if(abs(bite-.014)<.005)stone=mix(stone,deep,.46);
   if(abs(bite-.025)<.004)stone=mix(stone,pale,.23);
  }
  if(variation!=0. && c.x>.028){
   vec2 cheek=vec2(x-.78*bone.x,c.z+.053);
   float r=length(cheek)/size;
   stone=mix(stone,deep,.45*band(r-2.7));
   stone=mix(stone,pale,.27*band(r-1.42));
  }
 }
 return stone;
}
vec3 maskInlay(vec3 p,vec4 bone,vec4 eye,float design,float pixel,inout vec3 g,vec3 mineral){
 // Stable tile IDs even when the interpolator rounds adjacent pixels differently.
 float v=floor(design),seed=maskSeed(design)*(93.5/4096.)+v;
 float size=.0082+.00091*sin(seed*6.);
 float side=p.y<0.?-1.:1.;
 // Use the nearest exposed section to choose a chart. Eye and
 // temple rows wrap exactly once, the other rows span the skull.
 float x=abs(p.y),height=orbitRadius(design);
 vec2 ribs=maskRibs(p,bone,eye,height,design);
 float nearest=min(ribs.x,ribs.y);
 float course=p.z<-.068?jawRow:0.;
 if(nearest<.007)course=nearest==ribs.x?socketRow:browRow;
 vec3 curl=curlCentre(bone,eye,height,design);
 if(mod(v,4.)<2. && templeTurn(vec3(p.x,x,p.z)-curl)<min(nearest,.005))course=templeRow;
 if(crestField(p,eye,height,design)<min(.004,nearest))course=crownRow;
 bool ring=course==socketRow || course==templeRow;
 if(course==crownRow)size*=.72;
 float detail=1.-smoothstep(.26,.99,pixel/size);
 vec3 pitch=vec3(1.22,1.03,.91)*size;
 vec3 u=p/pitch;
 vec2 radius=course==templeRow?vec2(curlRadius):vec2(eye.z,height);
 float scale=sqrt(radius.x*radius.y);
 float n=floor(6.2831853*scale/size+.5);
 float offset=course==templeRow?0.:orbitStep;
 if(ring){
  vec2 local=(course==templeRow?vec2(x,p.z)-curl.yz:orbitCoord(p.yz,eye))/radius;
  float arc=(length(local)-1.)*scale;
  u.yz=vec2((atan(local.y,local.x+.000001)/6.2831853+.5)*n,(arc-offset)/size);
 }else u.xz-=rowOrigin(x,course,bone,eye,design)/pitch.xz;
 float stagger=(course==0. || course==jawRow)?0.:.5;
 u.z+=stagger;
 float best=1.e4,runner=1.e4;
 vec3 centre=vec3(0.),second=vec3(0.),pick=vec3(0.);
 // Nearest and next nearest seed define the facet and its bisector.
 // A row offset, shear and individual cuts break up four-way corners.
 for(int i=0;i<27;i++){
  vec3 cell=floor(u)+vec3(i%3,(i/3)%3,i/9)-1.;
  vec3 id=cell;
  if(ring)id.y=mod(id.y,n)+side*139.;
  if(stagger>0.)id.z+=course*23.;
  vec3 rand=stoneHash(id,seed);
  vec3 q=cell+.5+(rand-.5)*vec3(.58,.58,stagger>0.?.27:.54);
  q.y+=.189*sin(cell.z*2.4+seed);
  vec3 d=q-u;
  float r=dot(d,d);
  if(r<best){
   runner=best;second=centre;
   centre=q;pick=stoneHash(id,seed+11.1);best=r;
  }else if(r<runner){runner=r;second=q;}
 }
 float edge=.5*(runner-best)/max(.0001,length(centre-second));
 centre.z-=stagger;
 vec3 c=centre*pitch;
 if(ring){
  float a=(centre.y/n-.5)*6.2831853;
  vec2 yz=vec2(cos(a),sin(a))*radius*(1.+(offset+centre.z*size)/scale);
  c.yz=course==templeRow?vec2(side,1.)*(yz+curl.yz):vec2(side*(yz.x+eye.y),yz.y+eye.x+yz.x*eye.w);
 }else c.xz+=rowOrigin(abs(c.y),course,bone,eye,design);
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
 stone=stoneColour(stone,c,centre,pick,course,n,size,bone,eye,design);
 float aa=clamp(pixel/size,.02,.48);
 stone=mix(stone,vec3(.028,.114,.11),.44*(1.-smoothstep(.0,.042+.28*aa,edge)));
 return mix(base*.965,stone,detail);
}
`;
