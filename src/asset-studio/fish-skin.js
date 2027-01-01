import {sectionProfiles,filefishProfile} from './fish-form.js';

const profiles=sectionProfiles.slice().sort((a,b)=>a.id-b.id);
const count=profiles[0].sections.length;
export const fishUniforms={
 fishSections:{value:new Float32Array(profiles.flatMap(p=>p.sections.flat()))},
 fishFaces:{value:new Float32Array(profiles.flatMap(p=>[p.gill,...p.jaw,p.upper[0]]))},
};

export const fishGLSL=/* glsl */`
 uniform vec4 fishSections[${profiles.length*count}];
 uniform vec4 fishFaces[${profiles.length}];

 float fishCurve(vec4 b,float t){
  float s=1.-t;
  return dot(b,vec4(s*s*s,3.*s*s*t,3.*s*t*t,t*t*t));
 }
 vec2 fishHash(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.xx+v.yz)*v.zy);
 }
 float fishNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(fishHash(i).x,fishHash(i+vec2(1.,0.)).x,f.x),
             mix(fishHash(i+vec2(0.,1.)).x,fishHash(i+1.).x,f.x),f.y);
 }
 float fishSpots(vec2 uv,float size){
  vec2 h=fishHash(floor(uv));
  return 1.-smoothstep(size*.58,size,length(fract(uv)-.5-.56*(h-.5))*(.79+.46*h.x));
 }
 vec3 fishPaint(int id,vec3 color,vec4 back,vec3 p,float y,float side){
  float u=p.x;
  vec2 uv=p.xy;
  vec2 seed=vec2(fract(back.w)*7.36,fract(back.w)*11.11);
  vec4 face=fishFaces[id];
  // Pigment lives in the unbent body frame. Fine scale rows catch the
  // light on the shoulder and disappear under minification.
  float line=.012*sin(u*5.6)+.015;
  float grain=coastalMark(uv*vec2(1.83,1.35));
  vec3 belly=vec3(.807,.798,.702);
  if(id==8)belly=vec3(.79,.624,.31);
  if(id==4)belly=vec3(.95,.704,.164);
  if(id==6&&back.w>1.5){
   back.rgb=vec3(.026,.1,.202);
   belly=vec3(.73,.31,.065);
  }
  color=mix(color,back.rgb,smoothstep(.03,1.02,y+.095*grain));
  color=mix(color,belly,smoothstep(.01,.91,-y+.09*grain));
  if(id==0){
   float field=smoothstep(.24,.48,u)*smoothstep(-.32,.24,y+.46*smoothstep(.58,.83,u)+.2*grain);
   float dots=fishSpots(uv*vec2(32.,39.)+vec2(y*.16,.41*sin(u*18.))+seed,.248);
   color=mix(color,vec3(.014,.018,.012),field*dots);
  }else if(id==1){
   float field=smoothstep(.175,.29,u)*(1.-smoothstep(.64,.768,u))*(1.-smoothstep(.41,.707,abs(y)));
   color=mix(color,vec3(.86,.441,.045),field*fishSpots(uv*vec2(22.,34.)+vec2(.16*cos(84.*uv.y),.21*sin(u*19.))+seed,.252));
   line=.019-.025*smoothstep(.34,.59,u);
  }else if(id==14){
   // Dark pigment around the base of each pectoral fin.
   vec2 spot=(uv-vec2(.244,-.011))*vec2(.89,1.34);
   color=mix(vec3(.009,.019,.023),color,smoothstep(.012,.025,length(spot)+.002*grain));
   line=.009-.012*smoothstep(.29,.74,u);
  }else if(id==2||id==13){
   // Ragged patches and pale speckling on the eyed side of flatfish.
   vec2 q=uv+seed+.009*grain;
   q+=.031*vec2(fishNoise(q*21.),fishNoise(q*18.+4.3));
   float sand=.46*fishNoise(q*13.)+.32*fishNoise(q*32.)+.22*fishNoise(q*85.)+.12*grain;
   color=mix(vec3(.048,.031,.014),vec3(.462,.342,.181),smoothstep(.23,.76,sand));
   color*=.66+.60*fishNoise(q*164.);
   color+=vec3(.24,.205,.17)*smoothstep(.76,.95,fishNoise(q*98.));
   if(id==13){
    // Ocelli lie on the same flexible surface as the background scales.
    // The pair straddles the lateral line ahead of the unpaired spot.
    vec2 mark=uv+.0028*vec2(grain,fishNoise(q*77.)-.5);
    float rim=min(length(vec2(mark.x-.392,abs(mark.y-.009)-.104)),length(mark-vec2(.651,.011)));
    float aa=.0018+.57*fwidth(u);
    color=mix(color,vec3(.67,.54,.313),.85*(1.-smoothstep(.038-aa,.038+aa,rim)));
    color=mix(color,vec3(.037,.022,.013),.94*(1.-smoothstep(.028-aa,.028+aa,rim)));
   }
   color=mix(vec3(.78,.73,.63),color,smoothstep(-.24,.065,side));
   if(side<0.)return color;
   line=0.;
  }else if(id==3){
   float spot=length((uv-vec2(.817,.018))*vec2(1.,1.12));
   color=mix(color,vec3(.835,.626,.369),1.-smoothstep(.016,.022,spot));
   color=mix(color,vec3(.015,.01,.008),1.-smoothstep(.012,.015,spot));
  }else if(id==5||id==6){
   float bars=smoothstep(-.1,.97,cos(uv.x*(id==5?61.:72.)+sin(uv.y*15.)*.35));
   color*=1.-bars*.54*smoothstep(.16,.267,u)*smoothstep(-.81,-.19,y);
   if(id==5){
    color=mix(color,vec3(.745,.528,.143),.57*smoothstep(.36,.94,cos((uv.y-line)*193.))*smoothstep(.18,.3,u));
    color*=.13+.87*smoothstep(.017,.026,length(uv-vec2(.276,.056)));
   }
  }else if(id==8){
   // Broken olive saddles and darker flecks are pigment in the same
   // continuous flank. No extra splats, height offsets or contact bumps.
   vec2 q=uv+seed;
   float cloud=fishNoise(q*vec2(13.,17.))-.5;
   float weave=fishNoise(q*39.)-.5;
   float bands=cos(32.*u+2.7*y+sin(y*5.+seed.y)+3.*cloud+seed.x);
   float saddle=smoothstep(.21,.96,bands+weave)*smoothstep(-.72,.45,y+cloud);
   float flecks=fishSpots((q+.021*vec2(weave,cloud))*vec2(27.,34.),.245)*
    smoothstep(-.27,.19,fishNoise(q*22.)-.38);
   float mask=smoothstep(.13,.33,u)*(1.-smoothstep(.78,.86,u));
   color*=1.+.39*cloud+.16*weave;
   color=mix(color,vec3(.09,.068,.022),mask*(.51*saddle+.27*flecks));
   color=mix(color,vec3(.115,.074,.018),.66*(1.-smoothstep(.032,.058,
    length((uv-vec2(.59,.049))*vec2(1.,1.1))+.028*cloud+.012*weave)));
   float mouth=uv.y-mix(face.w,face.z,clamp(u/face.y,0.,1.));
   color*=1.-.67*(1.-smoothstep(.001,.004,abs(mouth)))*(1.-smoothstep(.031,face.y,u));
   color*=1.-.51*exp(-abs(u-face.x+.14*uv.y)*380.)*(1.-smoothstep(.03,.049,abs(uv.y)));
   return color;
  }else if(id==12){
   // Pigment follows the bent flank, fading below the lateral line.
   float phase=164.*(u+.49*uv.y+.038*uv.y*uv.y)+seed.x;
   float bars=smoothstep(.37,.94,cos(phase+.23*grain))*(1.-smoothstep(1.1,3.1,fwidth(phase)));
   float extent=smoothstep(.26,.35,u)*(1.-smoothstep(.72,.85,u))*smoothstep(-.3,.29,y);
   color=mix(color,vec3(.107,.121,.103),.42*extent*bars);
   float d=length(uv-vec2(.266,.055))+.0017*grain;
   color=mix(vec3(.013,.018,.014),color,smoothstep(.021,.027,d));
  }else if(id==11||id==15){
   // Dark opercular shoulder mark and a line of diminishing flank spots.
   vec2 ink=uv+.005*vec2(grain,fishNoise(uv*83.)-.5);
   float marks=id==15?length(ink-vec2(.25,.046))-.016:length(ink-vec2(.291,.049))-.024;
   if(id==11)for(int j=0;j<6;j++){
    float t=float(j);
    float x=.355+.053*t+.004*cos(2.2*t);
    marks=min(marks,length(ink-vec2(x,.048-.0045*t+.004*sin(t*2.1)))-(.011-.00115*t));
   }
   float aa=max(.001,fwidth(u)*.72);
   color=mix(color,vec3(.023,.036,.033),1.-smoothstep(-aa,aa,marks));
   float gape=back.w*(1.-smoothstep(.02,face.y,u));
   float lip=abs(uv.y-mix(face.w,face.z,clamp(u/face.y,0.,1.)));
   color=mix(color,vec3(.142,.055,.042),(1.-smoothstep(.014*gape,.014*gape+aa,lip))*gape);
  }else if(id==10){
   // Fine longitudinal pigment follows the scale rows, narrowing toward
   // the caudal peduncle. Filter it away below the pixel footprint.
   float row=(uv.y-.008*sin(u*4.))*47./(1.-.55*smoothstep(.5,.84,u));
   float lineWeight=(1.-smoothstep(.16,.52,fwidth(row)))*smoothstep(.2,.28,u);
   float field=(1.-smoothstep(.64,1.,abs(y)))*(1.-smoothstep(.76,.865,u));
   color*=1.-.34*lineWeight*field*smoothstep(.1,.96,cos(row*6.2831853+.31*grain));
  }else if(id==9){
   // Broken brass chevrons on the upper flank, in scale coordinates.
   float row=uv.y*138.+seed.y;
   float slant=(u-.73*uv.y+.007*sin(row))*128.+seed.x;
   float band=smoothstep(.19,.32,u)*(1.-smoothstep(.68,.805,u))*smoothstep(-.34,.27,y);
   float dash=smoothstep(-.18,.64,cos(slant))*(.5+.5*sin(row+sin(slant*.5)));
   color=mix(color,vec3(.25,.125,.036),band*dash*.82);
  }else if(id==7){
   color=mix(color,vec3(.852,.899,.906),.87*(1.-smoothstep(.01,.023,abs(uv.y+.007)))*smoothstep(.17,.22,u));
  }
  vec2 scales=uv*vec2(66.,88.)*(id==3?.77:1.);
  scales.x+=.5*mod(floor(scales.y),2.);
  float arc=abs(length((fract(scales)-vec2(.29,.5))*vec2(1.,.84))-.56);
  float fade=1.-smoothstep(.16,.72,fwidth(u)*68.);
  color*=1.+.096*grain-.155*fade*(1.-smoothstep(.016,.117,arc))*smoothstep(face.x,face.x+.04,u);
  color*=1.-.18*exp(-abs(uv.y-line)*590.)*smoothstep(face.x,.34,u);
  color*=1.-.44*smoothstep(.795,.86,u);
  if(id==13)return color; // Unbroken camouflage across the snout.
  float gill=uv.x-face.x+.048*pow(abs(y+.098),1.7);
  float cheek=(1.-smoothstep(.64,.94,abs(y)))*smoothstep(.06,.13,u);
  color*=1.+cheek*(.27*exp(-abs(gill+.005)*213.)-.62*exp(-abs(gill)*405.)-.31*exp(-abs(gill+.054+.022*y)*369.));
  float jaw=uv.y-mix(face.w,face.z,clamp(uv.x/face.y,0.,1.))-.004*sin(uv.x*54.);
  color*=1.-.875*(1.-smoothstep(.001,.0049,abs(jaw)))*(1.-smoothstep(face.y-.005,face.y+.007,uv.x));
  return color;
 }

 // Intersect an articulated elliptical cross section in the covariance ray
 // frame. Solve both roots, since a bend can put a second span in front.
 void fishBody(vec3 closest,vec3 eye,mat3 axes,vec3 size,vec4 data,vec4 bend,vec4 back,
               out float depth,inout vec3 pigment,out vec3 normal){
  int id=int(data.x),base=id*${count};
  float bodyDepth=id==8?data.z:1.;
  float ratio=id==8?${filefishProfile.ratio}:data.z;
  vec3 scale=size*vec3(-1.,1./bodyDepth,1.)/data.y;
  vec3 o=closest*scale+vec3(.433,0.,0.),v=eye*scale;
  vec2 stretch=vec2(1.,1./ratio);
  vec2 lateral=(id==2||id==13)?vec2(1.,0.):vec2(0.,1.);
  vec3 hit=vec3(0.),grad=vec3(0.);
  float radius=0.,midline=0.;
  depth=-4.;
  for(int i=0;i<${count-1};++i){
   vec4 l=fishSections[base+i],r=fishSections[base+i+1];
   vec2 curve;
   if(id==8){
    // The last three joints start behind the rigid head and trunk.
    vec2 t=clamp((vec2(l.x,r.x)-.668)/.057,0.,3.);
    curve=bend.x*min(t,1.)+(bend.y-bend.x)*clamp(t-1.,0.,1.)+
     (bend.z-bend.y)*max(t-2.,0.);
    l.x-=bend.w*t.x/3.;
    r.x-=bend.w*t.y/3.;
   }else curve=vec2(fishCurve(bend,l.x),fishCurve(bend,r.x));
   if(o.x+1.6*abs(v.x)<l.x||o.x-1.6*abs(v.x)>r.x)continue;
   float dx=r.x-l.x;
   vec2 center=vec2(l.y,0.)+lateral*curve.x;
   vec2 dc=vec2(r.y,0.)+lateral*curve.y-center;
   float t0=(o.x-l.x)/dx,dt=v.x/dx;
   vec2 a=(o.yz-center-dc*t0)*stretch,b=(v.yz-dc*dt)*stretch;
   float k=r.z-l.z+l.w;
   float A=dot(b,b)+l.w*dt*dt,B=dot(a,b)-.5*dt*(k-2.*l.w*t0),C=dot(a,a)-l.z-t0*(k-l.w*t0);
   float D=B*B-A*C;
   if(D<0.)continue;
   float root=sqrt(D);
   // Stable root near a cone generator.
   float q=-B-(B<0.?-root:root);
   vec2 roots=vec2(abs(A)>1e-12?q/A:-5.,abs(q)>1e-14?C/q:-5.);
   for(int j=0;j<2;j++){
    float d=roots[j],t=t0+d*dt;
    if(t<-.0001||t>1.0001||d<=depth||abs(d)>1.6)continue;
    depth=d;
    vec2 local=(a+b*d);
    hit=vec3(o.x+v.x*d,local/stretch);
    radius=max(.0001,length(local));
    midline=mix(l.y,r.y,t);
    grad.yz=local*stretch;
    grad.x=-(dot(grad.yz,dc)+.5*(k-2.*l.w*t))/dx;
   }
  }
  if(depth< -2.)discard;
  normal=normalize(axes*vec3(-grad.x,grad.y/bodyDepth,grad.z));
  pigment=fishPaint(id,pigment,back,hit+vec3(0.,midline,0.),hit.y/radius,hit.z/(radius*ratio));
 }
 void fishDetail(vec3 o,vec3 v,mat3 axes,vec3 size,vec4 data,vec4 lo,vec4 hi,
                 out float depth,inout vec3 pigment,out vec3 normal){
  if(data.w == -7.){
   float b=dot(o,v),d=b*b+1.-dot(o,o);
   if(d<0.)discard;
   depth=sqrt(d)-b;
   vec3 p=o+v*depth;
   normal=normalize(axes*(p/size));
   float r=length(p.xy-(data.x>=8.?lo.xy:vec2(0.)));
   if(data.x!=8.&&data.x!=13.)pigment*=.82+.18*p.y;
   pigment=mix(pigment,vec3(.014,.012,.009),smoothstep(.774,.909,r));
   pigment=mix(vec3(.003,.004,.005),pigment,smoothstep(.52,.6,r));
   return;
  }
  // Thin fin sheets are double-sided. Use a finite half thickness for
  // grazing rays so an edge-on membrane does not grow into a solid lobe.
  depth=clamp(-o.z/(abs(v.z)<.0001?.0001:v.z),-1.42,1.42);
  vec3 q=o+v*depth;
  float t=.5+.5*q.x;
  if(abs(q.x)>1.||abs(q.z)>.38)discard;
  // Resolve the round tip of a standing pectoral without a cusp.
  // The rays originate below the web and branch towards its free edge.
  bool upright=data.y==5.;
  float section=upright?1.-sqrt(max(0.,1.-t)):t;
  float a=fishCurve(lo,section),b=fishCurve(hi,section);
  float s=(q.y-a)/(abs(b-a)<.0001?.0001:b-a);
  if(s<0.||s>1.)discard;
  if(upright){
   float width=(q.y-.5*(a+b))*size.y;
   float angle=atan(width,2.*size.x*(t+.12));
   float ray=angle*data.z/1.05;
   float split=smoothstep(.42,.83,t);
   float phase=6.28318*ray;
   float ribs=mix(cos(phase),-cos(2.*phase),split)*(1.-smoothstep(.22,.65,fwidth(ray)));
   if(t>1.-.012*(1.-ribs))discard;
   normal=normalize(axes*vec3(.04*ribs,.085*ribs+.08*(s-.5),v.z<0.?-1.:1.));
   float freckle=fishNoise(q.xy*vec2(6.,11.));
   pigment*=(.52+.27*freckle+.13*ribs)*(.83+.24*t);
   return;
  }
  bool fan=data.y==1.,pec=data.y==2.;
  bool fork=fan&&(data.x==1.||data.x==4.||data.x==5.||data.x==7.);
  float fanRay=fork?t/(.36+.64*t+.08*s):t/(.72+.28*s);
  float ray=(fan?fanRay:pec?s:data.y==3.?s+t*.3:t-.114*s)*data.z;
  float ribs=cos(ray*6.28318)*(1.-smoothstep(.19,.67,fwidth(ray)));
  if(!pec&&s>1.-(fan?.005:.014)*(1.-ribs))discard;
  // Root-to-edge coordinate has opposite handedness on the two fringes.
  float mirror=data.x==13.&&data.y==4.&&b<a?-1.:1.;
  normal=normalize(axes*vec3(.065*ribs,mirror*.12*(s-.5),v.z<0.?-1.:1.));
  pigment*=.696+.212*ribs+.39*s+.145*coastalMark(q.xy*.152);
  if(fan) pigment*=.75+.49*smoothstep(.01,.9,s);
  if(pec) pigment*=.76+.46*t;
  if(data.x==0.&&(fan||data.z>19.))pigment*=1.-.83*fishSpots(q.xy*vec2(5.,3.),.216);
  if(data.x==2.||data.x==13.)pigment*=.52+.82*fishNoise(q.xy*vec2(21.,8.))+.48*coastalMark(q.xy*.109);
  if(data.x==1.&&data.y==4.&&data.z>13.)pigment+=vec3(.19,.258,.27)*smoothstep(.32,.6,t);
  pigment*=1.-.39*smoothstep(.914,.997,s);
 }
`;
