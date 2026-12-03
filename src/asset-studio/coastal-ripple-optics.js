// Short gravity waves below the mesh spacing. The same optical normal bends
// sunlight and the view ray. Amplitudes are slopes, wavelengths are in metres.
export const coastalRippleOptics = /* glsl */`
 uniform vec4 shoreRipple; // wind direction, slope amplitude, sea time
 vec2 filteredRippleSlope(vec2 p,float longHeight,float footprint){
  vec2 wind=shoreRipple.xy,side=vec2(-wind.y,wind.x);
  vec2 q=vec2(dot(p,wind),dot(p,side));
  float t=shoreRipple.w;
  // Crossing wave packets disperse at different rates. Each packet fans
  // laterally, and steepens near its crest at the second harmonic.
  float bend=1.12*sin(dot(q,vec2(.26,.51))-.54*t)+.72*sin(dot(q,vec2(-.43,.18))+.39*t)+.64*longHeight;
  vec2 a=vec2(.98,.20),b=vec2(.82,-.57),c=vec2(.50,.866);
  vec3 phase=vec3(4.65*dot(a,q)-6.75*t+bend,
                  6.11*dot(b,q)-7.74*t-.83*bend+1.7,
                  8.16*dot(c,q)-8.95*t+.49*bend+3.2);
  vec3 visibility=exp(-.10*footprint*footprint*vec3(21.6,37.3,66.6));
  vec3 waves=visibility*(cos(phase)+.18*visibility*visibility*cos(2.*phase));
  float packet=.5+.5*sin(dot(q,vec2(.57,-.31))-.63*t);
  vec2 s=a*waves.x*(.56+.58*packet)+b*waves.y*(.96-.48*packet)+.38*c*waves.z;
  // Metre-scale chop bridges the shortest resolved swell and the ripples.
  s+=exp(-.54*footprint*footprint)*(.65*a*cos(dot(q,vec2(1.8,.53))-4.29*t+.52*bend)
    +.42*b*cos(dot(q,vec2(2.3,-1.15))-5.02*t-.44*bend));
  // Short crossing packets close the gaps between the long focuses.
  // Filter their slopes identically for the surface and projected light.
  vec2 crossA=vec2(.24,-.971),crossB=vec2(.91,.415);
  vec2 packetPhase=sin(vec2(dot(q,vec2(3.6,1.7)),dot(q,vec2(-1.9,4.8)))-vec2(5.7,7.1)*t+bend);
  s+=exp(-14.*footprint*footprint)*(
    (.98+.39*packetPhase.y)*crossA*cos(11.3*dot(q,crossA)-10.53*t+.91*bend+packet+1.36*packetPhase.x)
   +(.87-.42*packetPhase.x)*crossB*cos(14.1*dot(q,crossB)-11.76*t-1.24*bend+1.18*packetPhase.y));
  if(footprint<.12){
   float fine=exp(-310.*footprint*footprint);
   s+=fine*.21*(a*cos(dot(q,vec2(53.,11.))-23.4*t+bend)+b*cos(dot(q,vec2(64.,-28.))-26.8*t-bend));
  }
  return (wind*s.x+side*s.y)*shoreRipple.z;
 }
 vec2 shoreRippleSlope(vec2 p,float h){return filteredRippleSlope(p,h,.10);}`;
