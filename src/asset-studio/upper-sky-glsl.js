import {sheetCount} from './polar-light.js';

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
// Shared sheet parameters and smooth emission profile in polar-light.js.
// The sky additionally resolves filaments, folds and individual pickets.
uniform vec4 polarSheets[${3*sheetCount}],polarShear;
float curtainDistance(float u,float t,float phase){
 float a=3.1*u+.036*t+phase;
 float b=7.6*u-.047*t+1.7*sin(a)+phase*1.81;
 return 52.*sin(a)+24.*cos(b)+7.*sin(2.45*b+.065*t)+2.8*sin(32.*u+.11*t+2.*sin(b));
}
vec3 polarLight(vec3 d){
 vec3 col=vec3(0.);
 if(magnetic.z+magnetic.w<.0001)return col;
 float east=dot(d.xz,vec2(-magneticNorth.y,magneticNorth.x));
 float y=d.y,t=upperAir.x,field=dot(d.xz,magneticNorth)*magnetic.y+.18*y;
 float bearing=atan(east,sqrt(field*field+.016*y*y+.0001));
 // Roll the footprint on the 105 km shell. Field-aligned filaments above
 // it keep their original bearing. No division by elevation at the horizon.
 vec2 delta=105.*vec2(east,field)-polarShear.xy*y;
 float radius=polarShear.z*y;
 float spin=polarShear.w*exp(-dot(delta,delta)/(radius*radius+.000001));
 float c=cos(spin),sn=sin(spin);
 vec2 bend=mat2(c-1.,sn,-sn,c-1.)*delta/105.;
 east+=bend.x;field+=bend.y;
 float u=atan(east,sqrt(field*field+.17*y*y+.0001));
 for(int i=0;i<${3*sheetCount};i+=3){
  vec4 geom=polarSheets[i],form=polarSheets[i+1],spectrum=polarSheets[i+2];
  float thermal=spectrum.w,level=mix(magnetic.z,magnetic.w,thermal);
  if(level<=0.)continue;
  float k=field+east*geom.z,along=abs(k),phi=form.z;
  float r=magnetic.x+geom.y+form.y*curtainDistance(u,t,phi);
  float q=(r+.18*geom.x)*y-(geom.x-.0000785*r*r)*k;
  float h=q*k*inversesqrt(k*k+.0004);
  float patchLight=.5+.31*sin(4.2*u+phi+.043*t)+.19*cos(8.7*u-1.2*phi-.033*t);
  float strength=level*geom.w*(.11+1.22*patchLight*patchLight+.42*thermal);
  float wind=bearing+.008*t+phi;
  float f=wind+.028*sin(15.*wind-.18*t)+.006*sin(56.*wind+.17*t);
  float curl=skyNoise(vec2(f*19.,3.+t*.07));
  float lace=skyNoise(vec2(f*65.,t*.12));
  float ray=skyNoise(vec2(f*187.,7.+t*.15));
  float fiber=max(.08,1.03+form.w*(.65*(curl-.5)+.72*(lace-.5)+.79*(ray-.5)));
  float width=form.x*y+(8.+5.*thermal)*along;
  float hem=bell(q/width);
  float tail=bell((q-31.*k)/(1.55*width+(19.+28.*lace)*along))*smoothstep(-width,width,h);
  float high=bell((q-108.*k)/(2.8*width+61.*along));
  float mist=bell(q/(3.6*width+27.*along));
  float g=(1.-thermal)*((.215*hem+.161*tail)*fiber+.028*mist);
  float a=spectrum.x*.128*high*mix(1.,fiber,.21);
  float v=spectrum.y*.063*high*mix(1.,fiber,.65);
  float core=thermal*(.16*hem+.04*mist)*fiber;
  float fence=thermal*.145*smoothstep(.36,.84,curl)*ray*ray*ray*bell((q+58.*k)/(6.*y+23.*along));
  col+=strength*(vec3(.105,1.,spectrum.z)*g+vec3(1.,.037,.096)*a+
   vec3(.68,.08,1.)*v+vec3(.87,.48,1.)*core+vec3(.13,1.,.48)*fence);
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
 // An observer crossing the sprite layer can only see its upper part
 // against the sky. Keep the projected footprint in front of the eye.
 float shell=family<3.5?max(mid,mix(cameraPosition.y*.001,top,.45)):mid;
 vec2 p=d.xz*layerRange(d.y,shell)-center;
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
   float u=x-(float(j)-3.)*2.55-2.7*(rnd.x-.5);
   if(abs(u)>9.)continue;
   float w=.41+.73*rnd.z;
   float path=u+dy*(rnd.x-.48)*8.+.46*(skyNoise(vec2(id,z*19.))-.5);
   float veil=bell(path/(w*2.65))*bell((dy-.04)/.165);
   float head=bell(path/w)*bell((dy-.018)/.103);
   float fit=.12+.88*rnd.y;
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
 return .24*(turret+col*edge*grow*mix(1.,bell(p.y/4.),overhead))*emission.z;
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
// Overlapping spectral lobes. Keep a pearly core, a warm inner lip and a
// diffuse cool tail even at grazing emergence (large angular dispersion).
vec3 iceLobe(float a){
 return vec3(1.,.96,.89)*bell(a)+vec3(.72,.30,.085)*bell((a+.75)*1.25)
  +vec3(.10,.28,.50)*bell((a-.96)*.83);
}
// A horizontal column conserves the axial component of both rays. Its
// axis is perpendicular to the horizontal scattering vector. In the
// transverse plane we see a 60 degree prism with a skew-dependent index.
float tangentChord(float rho2){
 float n2=1.31*1.31-1.;
 return .5*(sqrt(3.*(rho2+n2))-sqrt(max(0.,3.*rho2-n2)));
}
// Lock a prism face parallel to the ground for the faint upper Parry arcs.
// Projected sun altitude is measured from the horizontal scattering vector.
float parryPath(float alpha,float beta,float normal,float rho){
 float incidence=alpha-normal;
 float eta=rho/sqrt(rho*rho+.7161);
 float inside=asin(sin(incidence)*eta);
 float outSin=sin(1.04719755-inside)/eta;
 float exitAngle=normal+1.04719755-asin(clamp(outSin,-1.,1.));
 return smoothstep(0.,.55,cos(incidence))*(1.-smoothstep(.91,1.,abs(outSin)))*
  bell((beta-exitAngle)*rho/.013);
}
vec3 columnLight(vec3 d,vec3 sun,float chord,float az){
 vec2 m=(d.xz-sun.xz)/max(.000001,length(d.xz-sun.xz));
 float sh=dot(m,sun.xz),rho2=sh*sh+sun.y*sun.y;
 float rho=sqrt(max(.000001,rho2));
 float tangent=(chord-tangentChord(rho2))/.014;
 float parry=parryPath(atan(sun.y,sh),atan(d.y,dot(m,d.xz)),2.617994,rho)
            +parryPath(atan(sun.y,sh),atan(d.y,dot(m,d.xz)),1.570796,rho);
 vec3 col=(.042*iceLobe(tangent)+vec3(.025*parry))*smoothstep(.239,.56,rho2);
 // Outer envelope of the column side-to-end paths. The maximum change
 // in squared axial projection is the larger eigenvalue of ss' - dd'.
 float crossXZ=sun.x*d.z-sun.z*d.x;
 float diff=d.y*d.y-sun.y*sun.y;
 float extremum=.5*(diff+sqrt(diff*diff+4.*crossXZ*crossXZ));
 col+=.014*iceLobe((extremum-.7161)/.021)*(1.-smoothstep(.82,1.32,az));
 // External reflection from a tilted side face (helic arcs). Its normal
 // bisects the rays and is 60 degrees from vertical.
 float helic=abs(d.y-sun.y)-.5*chord;
 col+=vec3(.009*bell(helic/.010)*smoothstep(.09,.55,chord));
 return col;
}
vec3 crystalLight(vec3 d,vec3 sun){
 if(upperAir.w<=0.||d.y<=0.||sun.y<=0.)return vec3(0.);
 float az=acos(clamp(dot(d.xz,sun.xz)/max(.00001,length(d.xz)*length(sun.xz)),-1.,1.));
 float elevation=asin(min(1.,d.y)),da=elevation-asin(min(1.,sun.y));
 float chord=length(d-sun);
 // Patchy suspended crystals, continuous through the azimuth seam and
 // across the zenith. Even a complete parhelic circle varies in intensity.
 vec2 p=d.xz*(2.6/(d.y+.52))+vec2(.005,-.003)*upperAir.x;
 float layer=.68*skyNoise(p)+.32*skyNoise(2.7*p+5.);
 float path=mix(.09,1.,smoothstep(.21,.71,layer+.12*upperAir.w));
 float aligned=mix(.22,1.,smoothstep(.23,.73,skyNoise(p*.73+3.)));
 float pillar=bell(az/.017)*bell(da/.14)*(1.-smoothstep(.05,.24,sun.y));
 float circle=bell(da/.009)*(.006+.012*bell(az/.82)+.016*bell((az-2.0944)/.044));
 vec3 plates=vec3(circle)+vec3(1.,.91,.75)*pillar*.135;
 vec3 arcs=plateAngles(sun.y,1.31);
 float a=az-arcs.x;
 float dog=bell(da/.029)*(1.-smoothstep(.64,.76,sun.y));
 plates+=dog*(.265*iceLobe(a/.015)+vec3(.071*bell((a-.041)/.062)));
 // Evaluate angular spread after refraction. Limit the arc length as
 // the ray approaches total internal reflection, without a hard endpoint.
 if(arcs.y>0.){
  float span=1.-smoothstep(.942,1.,arcs.y);
  plates+=.064*iceLobe((elevation-asin(arcs.y))/.022)*bell(az/.76)*span;
 }
 if(arcs.z>0.){
  plates+=.059*iceLobe((asin(arcs.z)-elevation)/.022)*bell(az/.93)*smoothstep(0.,.23,arcs.z);
 }
 vec3 halo=.017*iceLobe((chord-.379)/.015)+.006*iceLobe((chord-.779)/.023);
 vec3 col=path*(halo+columnLight(d,sun,chord,az))+(.28+.72*path)*(plates*(.62+.38*aligned));
 return col*upperAir.w*smoothstep(0.,.035,sun.y)*smoothstep(0.,.025,d.y);
}
`;
