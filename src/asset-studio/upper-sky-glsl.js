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
vec3 polarLight(vec3 d){
 vec3 col=vec3(0.);
 if(magnetic.z+magnetic.w<.0001)return col;
 vec2 ray=vec2(dot(d.xz,vec2(-magneticNorth.y,magneticNorth.x)),dot(d.xz,magneticNorth)*magnetic.y);
 float t=upperAir.x;
 // Integrate thin, folded sheets across the magnetic east-west direction.
 // Green oxygen below diffuse red oxygen with a short violet lower fringe.
 if(magnetic.z>0.){
  for(int i=0;i<18;i++){
   float h=97.+float(i)*8.;
   vec2 p=ray*layerRange(d.y,h);
   float x=p.x-.54*t+.09*(h-105.);
   float arc=magnetic.x+58.*sin(.010*x+.07*t)+95.*(skyNoise(vec2(x*.012,t*.021))-.5);
   float delta=p.y-arc-.16*(h-100.);
   float height=(h-97.)/138.;
   float w=16.+26.*height;
   float folds=bell(delta/w)+.47*bell((delta-95.-27.*sin(x*.045+.16*t))/(w+9.));
   float rays=skyNoise(vec2(.19*x,.14*t));
   float striae=.18+.74*rays+.94*pow(skyNoise(vec2(x*.061,t*.086)),2.);
   float wave=.30+.84*skyNoise(vec2(x*.007,.044*t));
   vec3 tint=vec3(.045,.96,.38)*exp(-height*4.8)+vec3(.26,.025,.087)*smoothstep(.1,.9,height)
    +vec3(.19,.045,.31)*bell(height/.048);
   col+=tint*folds*striae*wave*.155*(1.-smoothstep(.68,1.,height));
  }
  col*=magnetic.z;
 }
 if(magnetic.w>0.){
  // A separate equatorward, narrow mauve arc with intermittent green rays.
  // Keep ray spacing coherent along the magnetic field through the layer.
  float u=ray.x/max(.13,abs(ray.y)-.12*d.y);
  float comb=skyNoise(vec2(23.*u-.13*t,7.2));
  float fenceLight=pow(comb,4.)*(.42+.58*skyNoise(vec2(5.*u,.046*t)));
  for(int i=0;i<12;i++){
   float h=97.+float(i)*13.;
   vec2 p=ray*layerRange(d.y,h);
   float delta=p.y-(magnetic.x-402.+.19*(h-140.)+14.*sin(.006*p.x+.032*t));
   float ribbon=bell((h-205.)/33.)*(bell(delta/10.)+.16*bell(delta/34.));
   float fence=fenceLight*bell((h-134.)/38.)*bell((delta-16.)/13.);
   col+=magnetic.w*(vec3(.074,.023,.113)*ribbon+vec3(.021,.32,.096)*fence);
  }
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
  return red*emission.z*level*(family<1.5?.31:.13);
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
 if(z<0.)return turret*emission.z;
 float grow=smoothstep(z-.07,z+.055,phase*2.5);
 float edge=smoothstep(0.,.075,z)*(1.-smoothstep(.86,1.,z));
 vec3 col=vec3(0.);
 if(family<3.5){
  // Descending streamer bundles and diffuse red crowns.
  for(int j=0;j<7;j++){
   float id=float(j)+seed;
   float v=z+.14*sin(id*8.2);
   float u=x-(float(j)-3.)*4.25-1.3*sin(id*27.)-1.55*(1.-v)*sin(v*7.+id);
   u+=.62*(skyNoise(vec2(id,v*13.))-.5);
   float comb=skyNoise(vec2(u*3.1+id,v*3.));
   float crown=bell((v-.73)/.19)*(bell(u/1.9)*(.28+comb)+.23*bell(u/4.));
   float strands=bell(u/(.85+1.18*(1.-v)))*(.038+.69*pow(comb,3.));
   col+=(red*crown+mix(vec3(.35,.035,.53),red,smoothstep(.11,.57,v))*strands)*
    smoothstep(.01,.21,v)*(1.-smoothstep(.89,1.,v));
  }
  grow=smoothstep(.57-z,.68-z,phase*3.);
 }else{
  // Upward, widening and splitting channels. Gigantic jets change colour
  // as the discharge climbs out of the dense blue-emitting layer.
  float u=x-1.8*z*sin(seed+z*4.)-.46*skyNoise(vec2(z*18.,seed));
  float w=.4+z*z*(top-base)*.18;
  float detail=skyNoise(vec2(8.*u/w+seed,z*7.));
  float rays=bell(u/w)*(.18+1.5*detail*detail)+.26*bell(u/(2.*w))+.85*bell(u/.34)*(1.-z);
  col=mix(blue,red,smoothstep(39.,67.,h))*rays;
 }
 return (turret+col*edge*grow*mix(1.,bell(p.y/(family<3.5?9.:4.)),overhead))*emission.z;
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
 return col*upperAir.w*smoothstep(0.,.035,sun.y)*smoothstep(0.,.025,d.y);
}
`;
