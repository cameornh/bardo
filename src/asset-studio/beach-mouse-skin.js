// A bounded surface inside the projected body Gaussian, in local mm.
// The other covariances use the same head and ground frames as the coat.
export const beachMouseGLSL=/* glsl */`
 vec3 mouseFace(vec3 p,vec4 frame,float yaw){
  p.xy-=frame.xy;
  float c=cos(yaw),s=sin(yaw);
  p.xz=vec2(c*p.x+s*p.z,c*p.z-s*p.x);
  return vec3(dot(p.xy,frame.zw),p.y*frame.z-p.x*frame.w,p.z);
 }
 float mouseUnion(float a,float b,float k){
  float w=max(0.,k-abs(a-b));
  return min(a,b)-.25*w*w/k;
 }
 float mouseField(vec3 p,vec4 frame,float lift,vec3 steps){
  vec3 q=mouseFace(p,frame,steps.z);
  vec3 b=p-vec3(-12.,19.+lift,0.);
  // The full hindquarters narrow and drop towards the forelimbs.
  float shoulder=smoothstep(-19.,17.,p.x);
  b.y+=3.75*shoulder;
  b.z*=1.+.24*shoulder;
  float rump=length(b*vec3(.605,.974,1.))-16.75;
  // Fold each thigh into the hindquarters down to the hock. A smooth
  // join keeps the buff flank continuous over the flexing thigh.
  vec3 thigh=p-vec3(-18.,13.4+lift,0.);
  vec3 ratio=vec3(.61,.663,1.);
  float left=length((thigh-vec3(steps.x*.51,0.,-9.6))*ratio);
  float right=length((thigh-vec3(steps.y*.51,0.,9.6))*ratio);
  rump=mouseUnion(rump,min(left,right)-6.92,5.7);
  float neck=length((p-vec3(9.,17.2+lift,0.))*vec3(.774,.977,1.))-12.66;
  float head=length(q*vec3(.80,.978,1.))-10.92;
  // The bridge slopes down continuously into the whisker pad.
  float snout=length((q-vec3(11.7,-2.57,0.))*vec3(.698,1.07,1.))-.81*(9.62-.247*(q.x-11.7));
  float pad=length((vec3(q.xy,abs(q.z))-vec3(16.13,-3.55,2.27))*vec3(.84,1.09,1.))-3.87;
  return mouseUnion(mouseUnion(rump,neck,10.),mouseUnion(head,mouseUnion(snout,pad,2.1),4.),7.4);
 }
 vec3 mouseCoat(vec3 p,vec4 frame,vec4 pose,vec3 n,float yaw){
  vec3 q=mouseFace(p,frame,yaw);
  float seed=pose.y,head=smoothstep(9.,20.,p.x);
  vec3 b=p-vec3(-12.,19.+pose.x,0.);
  // Brush short hairs toward the rump and away from the muzzle. Use
  // two local coordinates so neither the top nor the sides smear.
  vec3 r=mix(b,q,head);
  vec2 uv=vec2(r.x-.18*r.y+.067*r.z,r.y*.86+r.z*.59+.006*r.x*r.x);
  vec2 top=vec2(r.x+.146*r.z,r.z-.062*r.y);
  float blend=smoothstep(.42,.89,abs(n.y));
  float nap=barbNoise(uv*vec2(.59,1.18)+seed*81.);
  vec2 scale=vec2(2.35,10.9);
  float fur=mix(barbNoise(uv*scale+1.2*nap),barbNoise(top*scale+nap),blend);
  float fleck=barbNoise((uv+top*.43)*vec2(1.43,4.2)+seed);
  float grain=pose.z*(.19*nap+.64*fur+.39*fleck);
  float edge=mix(b.y+5.42-.087*b.x,q.y+3.6-.133*q.x,head);
  float mask=smoothstep(-1.23,1.38,edge+2.1*grain+.86*nap);
  float saddle=smoothstep(.18,.94,n.y+.19*nap+.17*grain);
  vec3 guard=mix(vec3(.42,.277,.152),vec3(.213,.145,.089),saddle);
  guard*=.84+.25*seed;
  float orbit=length((q.xy-vec2(5.19,2.07))*vec2(.9,1.));
  float cheek=1.-smoothstep(1.,4.4,abs(q.y+2.6+.028*q.x*q.x));
  guard=mix(guard,vec3(.607,.463,.292),cheek*.65*head);
  guard*=1.-head*.69*(1.-smoothstep(2.95,4.21,orbit+.17*nap));
  vec3 milk=vec3(.82,.786,.708);
  vec3 color=mix(milk,guard,mask);
  float lip=length((vec2(q.x,q.y)-vec2(18.,-5.44))*vec2(.18,1.82));
  color*=1.-.68*head*(1.-smoothstep(.32,.99,lip));
  return color*max(.41,1.+grain*mix(.50,1.27,mask));
 }
 void beachMouseSurface(vec3 o,vec3 d,mat3 axes,vec3 size,vec3 data,vec4 frame,vec4 pose,
                         out float depth,inout vec3 color,out vec3 normal){
  float mid=-dot(o,d);
  vec3 nearPoint=o+mid*d;
  float r2=dot(nearPoint,nearPoint);
  if(data.x==0.){
   vec3 center=vec3(3.,20.+pose.x,0.);
   vec3 scale=size*1000.;
   vec3 dir=d*scale;
   vec3 steps=vec3(data.y,pose.w,data.z);
   float rate=.84/length(dir);
   depth=mid+sqrt(max(0.,2.58-r2));
   vec3 p=center+scale*(o+d*depth);
   for(int i=0;i<32;i++){
    float h=mouseField(p,frame,pose.x,steps);
    if(h<.025)break;
    depth-=h*rate;
    if(depth<mid-1.61)discard;
    p=center+scale*o+dir*depth;
   }
   float h=mouseField(p,frame,pose.x,steps);
   if(h>.079)discard;
   vec3 e=vec3(.032,0.,0.);
   vec3 n=normalize(vec3(mouseField(p+e.xyz,frame,pose.x,steps),mouseField(p+e.yxz,frame,pose.x,steps),
                         mouseField(p+e.zyx,frame,pose.x,steps))-h);
   color=mouseCoat(p,frame,pose,n,data.z);
   normal=normalize(axes*n);
   return;
  }
  if(data.x==3.){
   // Capped tail sections overlap at their end discs. Keep a constant
   // cross-section down each shaft so the tail never looks beaded.
   float ratio=size.y/size.x,cap=max(.0,1.-ratio);
   float aa=max(.000001,dot(d.yz,d.yz));
   float b=dot(o.yz,d.yz),h=b*b-aa*(dot(o.yz,o.yz)-1.);
   if(h<0.)discard;
   depth=(-b+sqrt(h))/aa;
   vec3 p=o+d*depth;
   if(abs(p.x)>cap){
    vec3 off=o-vec3(sign(p.x)*cap,0.,0.);
    off.x/=ratio;
    vec3 ray=vec3(d.x/ratio,d.yz);
    float norm=dot(ray,ray);
    b=dot(ray,off);
    h=b*b-norm*(dot(off,off)-1.);
    if(h<0.)discard;
    depth=(-b+sqrt(h))/norm;
    p=off+ray*depth;
   }else p.x=0.;
   color=mix(color,vec3(.375,.244,.152),smoothstep(.29,.79,p.y)*(.33+.66*data.z)*(1.-smoothstep(.67,1.12,data.y)));
   normal=normalize(axes*p);
   return;
  }
  if(r2>=1.)discard;
  depth=mid+sqrt(1.-r2);
  vec3 p=o+d*depth;
  if(data.x==2.){
   // Concave pinna, dark concha, a raised warm rim and sparse pale fur.
   vec3 inner=vec3(.045*data.y,.076,.755);
   vec3 q=(p-inner)*vec3(1.20,1.205,.927);
   bool inside=dot(q,q)<1.;
   if(inside){
    vec3 v=d*vec3(1.20,1.205,.927);
    float b=dot(q,v),h=b*b-dot(v,v)*(dot(q,q)-1.);
    depth-=(b+sqrt(max(0.,h)))/dot(v,v);
    p=o+d*depth;
    normal=normalize(axes*((inner-p)*vec3(1.44,1.452,.86)/size));
   }else normal=normalize(axes*(p/size));
   float rim=smoothstep(.84,.99,length(p.xy));
   float grain=barbNoise(p.xy*vec2(35.,49.));
   vec3 innerTint=mix(vec3(.089,.039,.027),vec3(.49,.247,.178),smoothstep(-.63,.82,p.y+.22*p.x*data.y));
   float ridge=1.-smoothstep(.01,.098,abs(p.x*data.y-.3+.52*p.y-.39*p.y*p.y));
   color=inside?innerTint*(1.+.41*ridge):mix(vec3(.19,.115,.073),vec3(.50,.32,.219),rim);
   color*=1.+.31*grain;
  }else{
   if(data.x==4.){
    float nostril=length((vec2(abs(p.z),p.y)-vec2(.59,.09))*vec2(5.8,4.));
    color*=1.-.72*(1.-smoothstep(.37,1.,nostril))*smoothstep(.24,.68,p.x);
   }
   normal=normalize(axes*(p/size));
  }
 }
`;
