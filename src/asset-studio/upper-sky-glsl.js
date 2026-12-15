// Sky radiance in linear space. Emission is behind the existing cloud
// transmission. Nearby ice is forward scattered after the cloud composite.
export const upperSkyGLSL=`
uniform vec4 upperAir; // time, visual darkness, airglow, near-surface crystals
uniform vec4 magnetic; // poleward distance to lower oval (km), hemisphere, aurora, STEVE
uniform vec2 magneticNorth;
uniform vec4 burnStart,burnAxis; // meteor origin / light, tangent / swept radians
uniform vec4 discharge; // horizontal position (km), base, top
uniform vec4 emission; // family, age fraction, level, seed
float bell(float x){return exp(-x*x);}
float layerRange(float y,float h){
 // Positive root for intersection with a spherical emission layer.
 float r=6371.+cameraPosition.y*.001;
 float b=r*y;
 return max(0.,sqrt(max(0.,b*b+(6371.+h-r)*(6371.+h+r)))-b);
}
vec3 oxygenGlow(vec3 d){
 float km=layerRange(d.y,94.);
 vec2 p=d.xz*km;
 float t=upperAir.x*.024;
 float wave=dot(p,vec2(.029,.054))+3.*skyNoise(p*.006)+t;
 float ripple=.80+.14*sin(wave)+.06*sin(wave*1.7-t);
 float path=inversesqrt(.029+d.y*d.y);
 float red=inversesqrt(.077+d.y*d.y);
 return upperAir.z*(vec3(.00046,.0023,.00138)*path*ripple+
  vec3(.00155,.00021,.00014)*red*(.36+.64*skyNoise(d.xz*layerRange(d.y,250.)*.002)));
}
// Project through tilted sheets along the magnetic field. q is the signed
// miss distance at the hem. A soft vertical profile keeps the long, fine
// field-aligned rays continuous even when seen nearly edge-on.
float curtainDistance(float u,float t,float i){
 float a=3.7*u+.043*t+i*3.8;
 float b=8.3*u-.059*t+1.3*sin(a)+i*7.;
 return i*105.+37.*sin(a)+22.*cos(b)+8.*sin(2.8*b+.07*t)+3.*sin(33.*u+.1*t+2.*sin(b));
}
vec3 polarLight(vec3 d){
 vec3 col=vec3(0.);
 if(magnetic.z+magnetic.w<.0001)return col;
 float east=dot(d.xz,vec2(-magneticNorth.y,magneticNorth.x));
 float k=dot(d.xz,magneticNorth)*magnetic.y+.18*d.y;
 float along=abs(k),y=d.y,t=upperAir.x,u=atan(east,max(.0001,along));
 if(magnetic.z>0.){
  for(int j=0;j<2;j++){
   float i=float(j);
   float wind=u+.009*t+4.*i;
   float f=wind+.021*sin(17.*wind-.27*t)+.008*sin(53.*wind+.21*t);
   float fold=skyNoise(vec2(f*29.,3.+t*.09));
   float r=magnetic.x+curtainDistance(u,t,i)+5.*(fold-.5);
   float q=(r+18.9)*y-105.*k+.0000785*r*r*k;
   float h=q*sign(k);
   float ray=skyNoise(vec2(f*219.,7.+t*.15));
   float lace=skyNoise(vec2(f*89.,t*.13));
   float fiber=mix(.91,.19+.68*ray*ray+.54*lace+.74*fold*fold,smoothstep(.08,.51,magnetic.z));
   float strength=magnetic.z*(j==0?1.:.44)*(.63+.28*sin(5.*u+.08*t+3.*i));
   float base=5.*y+7.*along;
   float hem=bell(q/base);
   float height=9.*y+(20.+32.*lace)*along;
   float green=.21*hem+.137*bell((h-23.*along)/height)*smoothstep(-1.8*base,base,h);
   float oxygen=.046*bell((h-87.*along)/(16.*y+68.*along));
   col+=strength*(vec3(.09,1.,.48)*green*fiber+vec3(1.,.10,.32)*oxygen*(.44+.56*fiber)
     +vec3(.022,.002,.029)*bell((h+base)/(.62*base))*lace);
  }
 }
 if(magnetic.w>0.){
  // Faint white-mauve ribbon, independent patches of much lower green
  // pickets. Both converge along the same field at the magnetic zenith.
  float q=(magnetic.x-402.+25.2)*y-205.*k;
  float x=u-.006*t,swirl=skyNoise(vec2(x*4.,2.2+.026*t));
  q+=y*(5.*sin(3.1*x)+4.*swirl-2.);
  float w=3.2*y+12.*along;
  float core=bell(q/w);
  float veil=bell(q/(14.*y+35.*along));
  float marble=skyNoise(vec2(x*18.+q*.025,4.+.12*t));
  vec3 ribbon=vec3(.128,.070,.148)*core*(.91+.18*marble)+vec3(.023,.007,.044)*veil;
  float gate=smoothstep(.36,.84,skyNoise(vec2(x*6.3,5.61+.041*t)));
  float picket=skyNoise(vec2(x*137.+swirl*6.,3.71+t*.105));
  float h=q*sign(k)+(48.+21.*marble)*along;
  float fence=gate*pow(picket,3.)*bell(h/(5.*y+(13.+24.*swirl)*along));
  col+=magnetic.w*(ribbon*(.49+.93*swirl)+vec3(.015,.112,.055)*fence);
 }
 return col;
}
vec3 meteorLight(vec3 d){
 if(burnStart.w<=0.||dot(d,burnStart.xyz)<.85)return vec3(0.);
 float a=atan(dot(d,burnAxis.xyz),dot(d,burnStart.xyz));
 float across=dot(d,cross(burnStart.xyz,burnAxis.xyz));
 float width=clamp(fwidth(across)*.68,.00065,.0028);
 float lag=burnAxis.w-a;
 float wake=exp(-max(lag,0.)*20.)*smoothstep(-width,0.,a)*(1.-smoothstep(0.,width,lag*-1.));
 float core=bell(across/width)*wake;
 float head=bell(length(vec2(across,lag))/(width*2.));
 return burnStart.w*(vec3(.72,.89,1.)*(head+core)+vec3(.14,.25,.19)*bell(across/(4.*width))*wake);
}
vec3 upperFlash(vec3 d){
 if(emission.z<=0.)return vec3(0.);
 float family=emission.x,phase=emission.y,seed=emission.w;
 vec2 center=discharge.xy-cameraPosition.xz*.001;
 float rangeKm=length(center);
 vec2 axis=center/max(.00001,rangeKm);
 float base=discharge.z,top=discharge.w;
 vec3 red=vec3(1.,.056,.034),blue=vec3(.062,.18,1.);
 if(family<2.5){
  vec2 p=d.xz*layerRange(d.y,.5*(base+top))-center;
  float r=length(p);
  // Lightning EMP wavefront intersecting the lower ionosphere.
  float wave=90.+phase*299.792;
  float ring=sqrt(max(0.,wave*wave-8100.));
  float level=family<1.5?bell((r-ring)/13.)+.19*bell((r-ring)/29.):bell(r/36.);
  return red*emission.z*level*(family<1.5?.068:.036);
 }
 float side=dot(d.xz,vec2(-axis.y,axis.x));
 float along=dot(d.xz,axis);
 if(along<-.01&&rangeKm>15.)return vec3(0.);
 float h=rangeKm*d.y/max(.0001,along)+.001*cameraPosition.y+.0000785*rangeKm*rangeKm;
 float x=side*rangeKm/max(.0001,along);
 // Near overhead, the base and crown overlap in projection.
 float overhead=1.-smoothstep(.08,.33,rangeKm/top);
 float mid=mix(base,top,.66);
 vec2 p=d.xz*layerRange(d.y,mid)-center;
 h=mix(h,mid,overhead);
 x=mix(x,p.x,overhead);
 float z=(h-base)/(top-base);
 if(abs(x)>39.||z>1.)return vec3(0.);
 // At long range the parent storm is beyond the local volume. Resolve
 // its illuminated turret at the same world position and altitude as the
 // jet foot, with a broader, dimmer spread in the outflow underneath.
 vec3 turret=vec3(0.);
 if(family>3.5&&h<base+3.&&rangeKm>35.){
  vec2 q=vec2(x,h)+seed;
  float mass=.55*skyNoise(q*.52)+.30*skyNoise(q*1.36)+.15*skyNoise(q*4.2);
  float cap=base-2.9+3.1*bell(x/5.)+1.6*(mass-.42);
  float shape=bell(x/19.)*smoothstep(-.4,.4,cap-h)*smoothstep(cap-8.,cap-2.,h);
  float inner=bell(x/6.)*bell((h-base+1.3)/2.6);
  turret=vec3(.22,.32,.71)*(.34+mass)*(.22*shape+inner*.56)*smoothstep(35.,80.,rangeKm);
 }
 if(z<0.)return turret*emission.z*.24;
 float grow=smoothstep(z-.07,z+.055,phase*2.5);
 float edge=smoothstep(0.,.075,z)*(1.-smoothstep(.86,1.,z));
 vec3 col=vec3(0.);
 if(family<3.5){
  // Sparse groups of streamers. Forks share the parent channel up to a
  // seeded split, then diverge and fade at different heights. All offsets
  // are tied to this discharge, never to the frame clock or camera.
  for(int j=0;j<7;j++){
   float id=seed+17.31*float(j);
   vec3 rnd=fract(sin(vec3(id,id+5.,id+18.))*vec3(153.7,239.1,92.3));
   float y0=.56+.19*rnd.y;
   float dy=z-y0;
   float u=x-(float(j)-3.)*4.7-4.5*(rnd.x-.5);
   if(abs(u)>9.)continue;
   float w=.52+1.04*rnd.z;
   float path=u+dy*(rnd.x-.48)*8.+.46*(skyNoise(vec2(id,z*19.))-.5);
   float veil=bell(path/(w*2.65))*bell((dy-.04)/.165);
   float head=bell(path/w)*bell((dy-.018)/.103);
   float fit=.32+.68*rnd.y;
   float age=phase-.075*rnd.x;
   col+=red*fit*(.10*veil+.48*head)*smoothstep(0.,.08,age);
   for(int branch=0;branch<5;branch++){
    float s=id+float(branch)*14.77;
    vec3 v=fract(sin(vec3(s,s+2.,s+3.))*123.7);
    float fork=max(0.,abs(dy)-.02-.115*v.x);
    float axisU=path+w*(v.y-.5)+fork*(v.z-.5)*15.;
    axisU+=(.20+fork*1.72)*(skyNoise(vec2(s,z*35.))-.5);
    float width=.15+.16*v.y+.16*head;
    float filament=bell(axisU/width)+.13*bell(axisU/(width*2.8));
    float extent=dy>0.?.10+.17*v.y:.19+.49*v.x;
    float front=3.25*age-abs(dy);
    float fade=(1.-smoothstep(.32*extent,extent,abs(dy)))*smoothstep(-.02,.02,front);
    filament*=1.+1.9*bell(front/.036);
    col+=mix(vec3(.31,.057,.57),red,smoothstep(-.39,-.14,dy))*fit*
      filament*fade*(.12+.22*v.z)*(1.+1.8*smoothstep(.04,.27,abs(dy)))*(.46+.54*skyNoise(vec2(s,z*27.)));
   }
  }
  grow=1.; // Each streamer now has its own onset and advancing head.
 }else{
  // Upward, widening and splitting channels. Gigantic jets change colour
  // as the discharge climbs out of the dense blue-emitting layer.
  float u=x-1.8*z*sin(seed+z*4.)-.46*skyNoise(vec2(z*18.,seed));
  float w=.4+z*z*(top-base)*.18;
  float detail=skyNoise(vec2(8.*u/w+seed,z*7.));
  float rays=bell(u/w)*(.18+1.5*detail*detail)+.26*bell(u/(2.*w))+.85*bell(u/.34)*(1.-z);
  col=mix(blue,red,smoothstep(39.,67.,h))*rays;
 }
 return .24*(turret+col*edge*grow*mix(1.,bell(p.y/(family<3.5?9.:4.)),overhead))*emission.z;
}
vec3 upperRadiance(vec3 d){
 if(upperAir.y<=0.||d.y<=0.)return vec3(0.);
 float horizon=smoothstep(.0,.09,d.y);
 return (oxygenGlow(d)+polarLight(d)+meteorLight(d)+upperFlash(d))*upperAir.y*horizon;
}
vec3 plateAngles(float s,float n){
 float q=n*n-s*s,k=.5*sqrt(q/max(.000001,1.-s*s));
 return vec3(k<1.?2.*asin(min(1.,k))-1.04719755:-4.,
  n*n-1.+s*s<=1.?sqrt(n*n-1.+s*s):-4.,q<=1.?sqrt(max(0.,1.-q)):-4.);
}
vec3 crystalLight(vec3 d,vec3 sun){
 if(upperAir.w<=0.||d.y<=0.||sun.y<=0.)return vec3(0.);
 float az=acos(clamp(dot(d.xz,sun.xz)/max(.00001,length(d.xz)*length(sun.xz)),-1.,1.));
 float da=asin(d.y)-asin(sun.y);
 float angle=acos(clamp(dot(d,sun),-1.,1.));
 float pillar=bell(az/.014)*bell(da/.14)*(1.-smoothstep(.05,.24,sun.y));
 float circle=bell(da/.009)*.075;
 vec3 col=vec3(circle+pillar*.65+.064*bell((angle-.80285)/.014)+.10*bell((angle-.384)/.012));
 for(int i=0;i<3;i++){
  vec3 arcs=plateAngles(sun.y,1.306+.005*float(i));
  float a=az-arcs.x;
  float dog=(bell(a/.014)+.31*bell((a-.045)/.06))*bell(da/.031);
  float vertical=bell((d.y-arcs.y)/.0048)*bell(az/.84);
  float horizontal=bell((d.y-arcs.z)/.011)*bell(az/1.04);
  col[i]+=1.35*dog+.53*vertical+.59*horizontal;
 }
 return .34*col*upperAir.w*smoothstep(0.,.035,sun.y)*smoothstep(0.,.025,d.y);
}
`;
