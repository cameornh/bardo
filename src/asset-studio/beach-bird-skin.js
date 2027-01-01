// Body coordinates in bill-to-tail lengths. Feather tracts live on the posed
// surface so a turn or a probing stroke carries the markings with the head.
// CPU counterpart of the shaped surface below for one pointer ray. o is
// the closest point in unit covariance space, d points towards the viewer.
import {throatDepth} from './wader-neck.js';
const join=(a,b,k)=>Math.min(a,b)-.25*Math.max(0,k-Math.abs(a-b))**2/k;
export function beachBirdDepth({tag,frame,pose},o,d){
 if(tag[3]===-11.75)return throatDepth(tag,o,d);
 const part=tag[0],plover=+(tag[1]===1||tag[1]===3||tag[1]===5),r2=o.lengthSq();
 if(part===0){
  const [x,y,growth]=frame,[ca,sa,ct,st]=pose;
  const radius=.132+((plover?.118:.097)-.132)*growth;
  const cx=.5*(x-.218),cy=.4*y,sx=.312+cx,sy=.156+Math.abs(cy);
  const dx=sx*d.x,dy=sy*d.y,dz=.154*d.z;
  const step=.87/Math.hypot(dx,dy,dz),nx=x-.107,ny=y-.019;
  let depth=Math.sqrt(Math.max(0,2.58-r2));
  for(let i=0;i<=32;i++){
   const px=cx+sx*o.x+dx*depth,py=cy+sy*o.y+dy*depth,pz=.154*o.z+dz*depth;
   const aft=Math.min(1,Math.max(0,-3*px))**2;
   const belly=Math.hypot((px+.038)*(.696-.17*growth),(py-.054*aft)*(1+.29*aft),pz*(1.045+.32*aft))-.157;
   const f=(px-x)*ca+pz*sa;
   const head=Math.hypot(.927*(f*ct+(py-y)*st),(py-y)*ct-f*st,1.134*(pz*ca-(px-x)*sa))-radius;
   const t=Math.min(1,Math.max(0,((px-.107)*nx+(py-.019)*ny)/Math.max(.0001,nx*nx+ny*ny)));
   const neck=Math.hypot(px-.107-t*nx,py-.019-t*ny,pz)-(.127+(.797*radius-.127)*t);
   const h=join(join(belly,neck,.074),head,.048+.01*plover);
   if(h<(i===32?.00064:.00022))return depth;
   depth-=h*step;
   if(depth< -1.61)break;
  }
  return -Infinity;
 }
 if(part===9){
  const u=.29**2-1,vv=1+u*d.x*d.x,t=-u*o.x*d.x/vv;
  const dt=Math.sqrt((.935-r2-u*o.x*o.x)/vv+t*t);
  const hit=Math.min(t+dt,Math.abs(d.x)<.0001?5:(Math.sign(d.x)-o.x)/d.x);
  return hit>=t-dt&&Math.abs(o.x+hit*d.x)<=1.001?hit:-Infinity;
 }
 const k=part===11?.988:part===8?.94:part===6?.86:part===1||part===2||part===10?.78:0;
 if(!k)return r2<=1?Math.sqrt(1-r2):-Infinity;
 // The tapered section has a cubic boundary. Bracket the visible root
 // between the minimum and the end of the lobe, as in the shader.
 const a=-k*d.x**3,b=1-3*k*o.x*d.x*d.x,c=k*d.x*(1-3*o.x*o.x),f=r2-1+k*o.x*(1-o.x*o.x);
 const disc=b*b-3*a*c;
 if(disc<=0)return -Infinity;
 let lo=b>=0?-c/(b+Math.sqrt(disc)):(-b+Math.sqrt(disc))/(3*a);
 let hi=Math.abs(d.x)<.0001?1.34:Math.min(1.34,(Math.sign(d.x)-o.x)/d.x);
 const field=t=>((a*t+b)*t+c)*t+f;
 if(Math.abs(o.x+lo*d.x)>1||field(lo)>0)return -Infinity;
 for(let i=0;i<10;i++){
  const mid=.5*(lo+hi);
  if(field(mid)<0)lo=mid;else hi=mid;
 }
 return .5*(lo+hi);
}

export const beachBirdGLSL=/* glsl */`
 float birdJoin(float a,float b,float k){
  float w=max(0.,k-abs(a-b));
  return min(a,b)-.25*w*w/k;
 }
 vec3 birdFace(vec3 v,vec4 r){
  float x=dot(v.xz,r.xy);
  return vec3(dot(vec2(x,v.y),r.zw),v.y*r.z-x*r.w,v.z*r.x-v.x*r.y);
 }
 float birdField(vec3 p,vec3 skull,vec4 r,float radius,float growth,float plover){
  // The high rump narrows more sharply than the full, rounded breast.
  float aft=clamp(-p.x*3.,0.,1.);
  vec3 belly=p+vec3(.038,-.054*aft*aft,0.);
  belly.x*=mix(.696,.526,growth);
  belly.y*=1.+.29*aft*aft;
  belly.z*=1.045+.32*aft*aft;
  float trunk=length(belly)-.157;
  vec3 head=birdFace(p-skull,r)*vec3(.927,1.,1.134);
  vec3 start=vec3(.107,.019,0.),axis=skull-start;
  float t=clamp(dot(p-start,axis)/max(.0001,dot(axis,axis)),0.,1.);
  float neck=length(p-start-t*axis)-mix(.127,radius*.797,t);
  return birdJoin(birdJoin(trunk,neck,.074),length(head)-radius,.048+.01*plover);
 }
 float barbHash(vec2 v){
  vec3 q=fract(v.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
 }
 float barbNoise(vec2 v){
  vec2 p=floor(v),q=fract(v);
  q=q*q*(3.-2.*q);
  return mix(mix(barbHash(p),barbHash(p+vec2(1.,0.)),q.x),
   mix(barbHash(p+vec2(0.,1.)),barbHash(p+1.),q.x),q.y)-.5;
 }
 // Offset rows of rounded, pale-fringed coverts. Dark centres break up
 // into paired spots during the sanderling's molt.
 vec3 birdCoverts(vec2 uv,vec3 ground,float summer,float plover,float seed){
  vec2 grid=uv*vec2(16.,27.);
  float fibre=barbNoise(uv*vec2(131.,490.)+seed);
  grid+=vec2(.58*barbNoise(grid*.55),.41*barbNoise(grid*.69+23.7))+.112*fibre;
  float fine=1.-smoothstep(.22,.82,max(fwidth(grid.x),fwidth(grid.y)));
  float tooth=barbNoise(uv*vec2(127.,225.)+seed);
  grid+=.082*vec2(tooth,sin(grid.x*.86+seed)+.42*tooth);
  float row=floor(grid.y);
  float t=fract(grid.y)-.5;
  grid.x+=.5*mod(row,2.)+.81*t*t;
  float u=fract(grid.x);
  float id=barbHash(floor(grid)+seed);
  float edge=1.-smoothstep(.015,.105,u+.028*tooth);
  float shaft=exp(-abs(t)*42.)*smoothstep(.11,.32,u);
  float spot=smoothstep(.035,.165,u)*(1.-smoothstep(.16,.47,abs(t)+.08*tooth));
  vec3 col=ground*(.72+.45*id+.16*shaft+.27*tooth+.32*fibre);
  col=mix(col,vec3(.051,.037,.024),spot*(1.-plover)*summer*(.53+.40*id));
  col=mix(col,vec3(.701,.666,.593),edge*mix(.42,.128,plover));
  col*=.69+.31*smoothstep(.0,.13,1.-u);
  return mix(ground,col,fine);
 }
 vec3 birdPlumage(vec3 p,vec3 skull,vec4 r,float radius,vec3 data,vec4 frame,vec3 back,bool willet,bool brokenBand,bool turnstone,bool shortBill){
  float plover=data.y,summer=data.z,adult=frame.z,seed=frame.w;
  vec3 cream=vec3(.797,.789,.746);
  vec3 black=mix(vec3(.168,.094,.052),vec3(.013,.009,.008),summer);
  if(shortBill)black=mix(vec3(.082,.055,.036),vec3(.012,.009,.008),summer);
  if(brokenBand)black=mix(back*.62,vec3(.019,.014,.012),summer);
  vec3 rust=vec3(.399,.176,.062);
  if(!willet&&!turnstone)back=mix(back,rust,summer*(1.-plover)*.76);
  vec3 q=birdFace(p-skull,r)/radius;
  vec2 uv=vec2(p.x+.37*p.z,p.y+.54*p.z);
  float grain=barbNoise(uv*vec2(87.,185.)+seed)+.58*barbNoise(uv*vec2(211.,394.));
  vec2 scalp=vec2(q.x+.52*q.z,q.y+.34*q.z);
  float fleck=barbNoise(scalp*vec2(11.,25.)+seed)+.64*barbNoise(scalp*vec2(29.,59.));
  float down=1.-adult;
  vec3 color=cream;
  float mantle=smoothstep(.002,.047,p.y-.102*p.x+grain*.017-.052*max(0.,-p.x));
  float bib=smoothstep(.076,.168,p.x);
  vec3 cape=birdCoverts(vec2(p.x,.15*atan(abs(p.z),p.y)),back,summer,plover,seed);
  color=mix(color,cape,mantle*(1.-bib));
  if(turnstone){
   // The bib wraps around the crop, dipping on either side of
   // the breast. The centre of the throat stays pale as it extends.
   vec3 axis=normalize(skull-vec3(.109,.01,0.));
   float along=dot(p-vec3(.109,.01,0.),axis);
   float saddle=abs(p.z)+.011*grain;
   float edge=along+.61*saddle+.015*grain;
   float breastBand=smoothstep(.054,.084,edge)*(1.-smoothstep(.123,.16,along-.53*saddle));
   color=mix(color,mix(vec3(.077,.055,.039),vec3(.013,.012,.012),summer),breastBand*smoothstep(.012,.088,p.x));
  }else if(willet){
   // Transverse bars follow the curve from the breast to the flanks.
   // In basic plumage the pale grey breast has little visible barring.
   float chest=smoothstep(-.13,.034,p.x)*smoothstep(-.134,.038,p.y+grain*.016);
   float v=p.y+.36*p.x*p.x+.52*p.z*p.z;
   float bar=smoothstep(.08,.63,sin(v*312.+3.5*grain+seed));
   float fine=1.-smoothstep(.002,.011,fwidth(v));
   color=mix(color,back,chest*.58);
   color=mix(color,vec3(.087,.071,.055),summer*chest*bar*fine*.49);
  }else if(plover>.5){
   // A single breast band descends from behind each shoulder across
   // the white chest. Lay it perpendicular to the extending throat.
   vec3 start=vec3(.109,.01,0.);
   vec3 n=normalize(skull-start);
   float band=dot(p-start,n)-.041-.36*abs(p.z)+.016*grain;
   float bibMask=smoothstep(.016,.112,p.x)*(1.-smoothstep(.037,.053,abs(band)));
   if(brokenBand){
    // Two tapered side patches leave the throat and chest continuous.
    float side=smoothstep(.062,.095,abs(p.z)+.009*grain);
    bibMask*=side*(1.-smoothstep(.146,.221,p.x+.013*grain));
   }
   color=mix(color,black,bibMask);
  }else{
   float shoulder=length((p.xy-vec2(.087,.016))*vec2(.74,1.));
   color=mix(color,vec3(.049,.045,.041),smoothstep(.098,.135,abs(p.z))*(1.-smoothstep(.016,.046,shoulder+.012*grain)));
   color=mix(color,mix(rust,vec3(.064,.036,.017),smoothstep(.15,.59,grain)),summer*bib*smoothstep(-.1,.039,p.y+grain*.034));
  }
  float face=1.-smoothstep(.85,1.26,length(q*vec3(.88,.84,.91)));
  float crown=q.y+.099*fleck;
  float brow=.428+.026*q.x+.07*q.x*q.x;
  float eyeLine=q.y-.113+.127*q.x+.051*fleck;
  vec3 hood=cream;
  if(turnstone){
   float cap=smoothstep(.35,.59,crown-.23*q.x);
   float ear=1.-smoothstep(.11,.27,abs(eyeLine+.18*min(0.,q.x)));
   float bridle=1.-smoothstep(.065,.22,abs(q.x-.29-.61*q.y+.09*fleck));
   hood=mix(cream,back,(1.-summer)*smoothstep(-.54,.38,crown));
   hood=mix(hood,back,cap*(1.-.72*summer));
   hood=mix(hood,black,max(ear,max(cap*smoothstep(.024,.5,fleck)*summer,
     bridle*(1.-smoothstep(-.2,.02,q.y)))));
  }else if(willet){
   face=1.-smoothstep(.65,1.64,length(q*vec3(.88,.84,.91)));
   hood=mix(cream,back,smoothstep(-.84,.68,crown-.22*q.x));
   hood=mix(hood,cream,.56*(1.-smoothstep(.035,.18,abs(eyeLine-.22))));
   hood=mix(hood,vec3(.088,.083,.076),.52*(1.-smoothstep(.05,.17,abs(eyeLine))));
  }else if(plover>.5){
   float cap=smoothstep(brow,brow+.079,crown);
   hood=mix(cream,back,cap);
   hood=mix(hood,black,cap*smoothstep(.21,.48,q.x)*(1.-smoothstep(.568,.716,q.x)));
   float cheek=smoothstep(-.43,-.16,q.y)*(1.-smoothstep(-.1,.57,q.x));
   hood=mix(hood,back,cheek*(1.-smoothstep(.146,.347,q.y)));
   float stripe=1.-smoothstep(.06,.147,abs(eyeLine));
   if(shortBill){
    float mask=1.-smoothstep(.117,.224,abs(eyeLine+.045+.063*fleck));
    hood=mix(hood,black,mask*smoothstep(-.78,-.29,q.x));
    float browLine=abs(eyeLine-.226+.054*fleck);
    hood=mix(hood,cream,(1.-smoothstep(.055,.146,browLine))*smoothstep(-.54,.204,q.x));
   }else if(brokenBand){
    float ear=length(vec2((q.x+.19)*1.65,eyeLine*4.7))-.18*fleck;
    hood=mix(hood,black,1.-smoothstep(.54,.86,ear));
   }else hood=mix(hood,black,stripe*smoothstep(-.62,.3,q.x)*(1.-smoothstep(.74,.91,q.x)));
  }else{
   float cap=smoothstep(.08,.66,crown-.22*q.x);
   hood=mix(cream,back,cap);
   hood=mix(hood,vec3(.104,.094,.076),.59*(1.-smoothstep(.033,.23,abs(eyeLine))));
   hood=mix(hood,mix(rust,vec3(.062,.043,.022),smoothstep(.041,.56,fleck)),summer*(.73+.2*fleck));
  }
  float orbital=length(q.xy-vec2(.246,.127));
  hood=mix(hood,cream,.62*(1.-smoothstep(.17,.205,orbital)));
  hood=mix(hood,vec3(.034,.023,.017),1.-smoothstep(.143,.169,orbital));
  color=mix(color,hood*(1.+.23*fleck),face);
  float mottling=barbNoise(vec2(p.x+p.z*.26,p.y*.9+p.z)*53.+seed)+.65*grain;
  color=mix(color,mix(vec3(.643,.48,.285),vec3(.084,.054,.025),smoothstep(.06,.49,mottling)),
    down*smoothstep(-.075,.064,p.y)*(.91-.72*face*(1.-smoothstep(.12,.47,q.y))));
  return color*(1.+.206*grain);
 }
 uniform vec3 featherTint;
 void beachBirdSurface(vec3 o,vec3 d,mat3 axes,vec3 size,vec3 data,vec4 frame,vec4 pose,
                       out float depth,inout vec3 color,out vec3 normal){
  float part=data.x;
  // Form 2 uses the narrow sanderling skull and a different plumage.
  bool willet=data.y==2.,brokenBand=data.y==3.,turnstone=data.y==4.,shortBill=data.y==5.;
  if(brokenBand||shortBill)data.y=1.;
  if(willet||turnstone)data.y=0.;
  if(part==0.){
   vec3 skull=vec3(frame.xy,0.);
   vec3 center=vec3(.5*(frame.x-.218),.4*frame.y,0.);
   float radius=mix(.132,mix(.097,.118,data.y),frame.z);
   vec3 scale=vec3(.312+center.x,.156+abs(center.y),.154);
   vec3 D=d*scale;
   float stepScale=.87/length(D);
   float t=-dot(o,d);
   depth=t+sqrt(max(0.,2.58-dot(o+t*d,o+t*d)));
   vec3 p=center+scale*(o+depth*d);
   // Bounded march inside the projected Gaussian only. Armature and
   // eye positions are supplied by the same pose used for the bill.
   for(int j=0;j<32;j++){
    float h=birdField(p,skull,pose,radius,frame.z,data.y);
    if(h<.00022)break;
    depth-=h*stepScale;
    if(depth<t-1.61)discard;
    p=center+scale*o+depth*D;
   }
   float a=birdField(p,skull,pose,radius,frame.z,data.y);
   if(a>.00064)discard;
   vec3 e=vec3(.00045,0.,0.);
   vec3 n=vec3(birdField(p+e.xyz,skull,pose,radius,frame.z,data.y),
               birdField(p+e.yxz,skull,pose,radius,frame.z,data.y),
               birdField(p+e.zyx,skull,pose,radius,frame.z,data.y))-a;
   normal=normalize(axes*n);
   color=birdPlumage(p,skull,pose,radius,data,frame,color,willet,brokenBand,turnstone,shortBill)*featherTint;
   return;
  }
  // The folded wing is broad at the wrist and narrows into projecting
  // primaries. Both bill halves taper from their shared hinge.
  bool taper=part==1.||part==2.||part==8.||part==6.||part==10.||part==11.;
  float mid=-dot(o,d);
  vec3 p=o+d*mid;
  float r2=dot(p,p);
  if(part==9.){
   // A long near-cylindrical tarsus keeps its width into the toes.
   vec3 u=vec3(.29,1.,1.),z=o*u,v=d*u;
   float t=-dot(z,v)/dot(v,v),b=dot(z+t*v,z+t*v);
   if(b>.935)discard;
   float dt=sqrt((.935-b)/dot(v,v));
   depth=min(t+dt,abs(d.x)<.0001?5.:(sign(d.x)-o.x)/d.x);
   if(depth<t-dt)discard;
   p=o+d*depth;
   if(abs(p.x)>1.001||abs(o.x)>1.&&abs(d.x)<.0001)discard;
   normal=normalize(axes*(p*u*u/size));
   color*=.97+.056*sin(67.*p.x);
   if(data.y<0.&&data.z>0.){
    // The proximal scales carry dark pigment. The transition follows
    // the curved shank, retaining the editable base colour of the foot.
    float edge=1.-2.*data.z+.047*p.y+.014*sin(8.*p.z);
    color*=mix(vec3(.014,.030,.35),vec3(1.),smoothstep(edge-.054,edge+.059,p.x));
   }
  }else if(taper){
   // Section area is (1-x²)(1-kx). Find the minimum of the
   // resulting cubic along the ray before bracketing its front root.
   float k=part==11.?.988:part==8.?.94:part==6.?.86:.78;
   float a=-k*d.x*d.x*d.x,b=1.-3.*k*p.x*d.x*d.x;
   float c=k*d.x*(1.-3.*p.x*p.x),f=r2-1.+k*p.x*(1.-p.x*p.x);
   float disc=b*b-3.*a*c;
   if(disc<=0.)discard;
   float low=b>=0.?-c/(b+sqrt(disc)):(-b+sqrt(disc))/(3.*a);
   if(abs(p.x+low*d.x)>1.||((a*low+b)*low+c)*low+f>0.)discard;
   float high=abs(d.x)<.0001?1.34:min(1.34,(sign(d.x)-p.x)/d.x);
   for(int i=0;i<10;i++){
    float u=.5*(low+high);
    if(((a*u+b)*u+c)*u+f>0.)high=u;else low=u;
   }
   depth=mid+.5*(low+high);
   p=o+d*depth;
   normal=normalize(axes*(vec3(p.x+.5*k*(1.-3.*p.x*p.x),p.yz)/size));
  }else{
   if(r2>=1.)discard;
   depth=mid+sqrt(1.-r2);
   p=o+d*depth;
   normal=normalize(axes*(p/size));
  }
  if(shortBill&&(part==1.||part==2.)){
   float base=1.-smoothstep(-.165,.16,p.x+.066*barbNoise(p.xy*19.));
   color=mix(color,vec3(.91,.275,.034),base*(.57+.4*data.z));
  }
  if(part==8.){
   float v=atan(p.y,abs(p.z));
   float grain=barbNoise(p.xy*vec2(27.,38.)+frame.w);
   vec2 uv=vec2(-p.x*.28,.081*v+.027*p.x-.013*p.x*p.x);
   // Irregular chestnut coverts separated by dark scapulars. The
   // rufous tracts recede in basic plumage, leaving pale feather edges.
   vec3 mantle=willet?color:mix(color,vec3(.387,.196,.081),data.z*(1.-data.y)*.78);
   if(turnstone){
    float blotch=barbNoise(uv*vec2(15.,21.)+frame.w)+.21*grain;
    mantle=mix(vec3(.038,.027,.021),mix(color,vec3(.518,.154,.039),data.z),
                smoothstep(-.23,.15,blotch));
   }
   color=birdCoverts(uv,mantle,data.z,data.y,frame.w);
   float pinion=smoothstep(.16,.39,p.x+.067*grain-.16*p.y);
   float stripe=fract(v*2.25+.44*p.x+.025*grain);
   color=mix(color,vec3(.046,.038,.033)*(.86+.27*grain)+.091*smoothstep(.82,.99,stripe),pinion);
   if(!willet&&data.y<.5)color=mix(color,vec3(.028),.83*(1.-smoothstep(.064,.282,length((p.xy-vec2(-.741,-.21))*vec2(1.85,.73))+.057*grain)));
  }else if(part==4.){
   color=mix(color,vec3(.052,.047,.044),smoothstep(.38,.57,p.x)*(1.-smoothstep(.44,.74,abs(p.z))));
  }else if(part==5.||part==6.){
   float fine=barbNoise(p.xy*vec2(31.,19.)+frame.w);
   float stripe=willet?1.-smoothstep(.25,.41,abs(p.y+.21+.041*fine)):
    1.-smoothstep(.072,.205,abs(p.y+.32+.041*fine));
   float tip=part==6.?smoothstep(.13,.95,p.x):0.;
   color=birdCoverts(p.xy*vec2(.231,.134),color,data.z,data.y,frame.w);
   color=mix(color,vec3(.049,.044,.043),max(tip,1.-smoothstep(-.74,-.35,p.y)));
   color=mix(color,vec3(.82,.817,.782),stripe*(1.-tip));
   color*=.89+.11*smoothstep(.04,.19,fract(p.x*7.+p.y*.31+.03*fine));
  }else if(part==7.)color*=.67+.45*smoothstep(-.4,.36,p.y);
  else if(part==1.)color*=1.-.87*(1.-smoothstep(.076,.147,length((p.xy-vec2(-.42,.13))*vec2(.44,1.))));
  if(part==12.){
   // The facial markings follow the rounded crown around to the bill.
   float grain=barbNoise(p.xy*vec2(26.,44.));
   float y=p.y+.13*p.x+.047*grain;
   float cheek=smoothstep(.14,.49,abs(p.z));
   float brow=1.-smoothstep(.014,.103,abs(y-.419+.068*p.x*p.x));
   float line=1.-smoothstep(.022,.184,abs(y-.136));
   color=mix(color,vec3(.63,.599,.525),.64*brow*cheek*smoothstep(-.54,-.2,p.x));
   color=mix(color,vec3(.041,.044,.050),.86*line*cheek*smoothstep(-.52,.15,p.x));
   color=mix(color,vec3(.646,.619,.56),1.-smoothstep(-.52,-.15,y));
   color*=featherTint;
  }
  if(part==10.&&data.y<0.){
   if(data.y==-3.){
    // Swept cap, split at the white median stripe above the bill.
    float border=min(.49-p.x,min(p.y-.12-.34*p.x,abs(p.z)-.28-.52*p.x));
    color=mix(color,frame.rgb,smoothstep(-.069,.069,border));
   }else if(data.y==-4.){
    // Pigment at the base of a vane fades along the barbs.
    color=mix(frame.rgb,color,smoothstep(-.55,.23,p.x+.22*abs(p.y)));
   }else if(data.y==-5.){
    // The yellow patch follows the taper of the breast. Break its
    // edge along the barbs and keep the median underside pale.
    float grain=barbNoise(p.xy*vec2(19.,32.));
    vec2 q=(p.xy+vec2(.684,.036))*vec2(3.38,1.95);
    float flank=smoothstep(.28,.63,abs(p.z));
    float patchWeight=1.-smoothstep(.56,1.22,length(q)+.12*grain);
    float streak=sin(19.*p.y+8.*p.x+.48*grain);
    color=mix(color,vec3(.198,.142,.088),.54*flank*smoothstep(.41,.99,streak)*(1.-smoothstep(.8,1.45,length(.69*q))));
    color=mix(color,frame.rgb,patchWeight*flank);
   }
   // The sign of the boundary selects a pale tip or a pale base.
   if(data.y==-2.&&data.z!=0.){
    float x=p.x+.041*abs(p.y)+.035*barbNoise(p.xy*vec2(16.,23.));
    float aa=.048+min(.135,fwidth(p.x)*.65);
    color=mix(color,vec3(.81,.805,.766),smoothstep(-aa,aa,sign(data.z)*(x-data.z)));
   }
   // Fine barbs deflect the normal across each vane. Their direction
   // follows the shaft as it turns. Filter them out at a distance.
   vec2 uv=vec2(p.x-.27*abs(p.y),p.y+.39*p.z)*size.xy*vec2(360.,1290.);
   float fine=1.-smoothstep(.45,2.,max(fwidth(uv.x),fwidth(uv.y)));
   vec3 slope=vec3(0.,barbNoise(uv),barbNoise(uv+8.3));
   normal=normalize(normal+axes*slope*(.22*fine));
  }
  if((part>=4.&&part<=8.)||part==10.)color*=featherTint;
 }
`;
