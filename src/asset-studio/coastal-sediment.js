// The survey and edited bed use the same sediment in metres. Each vertex of a
// triangular lattice supplies one independently transformed patch of Gaussian
// relief. Shared vertices keep pigment and slope continuous between triangles.
// Adapted from the stochastic mapping in Heitz & Neyret (HPG 2018).
export const coastalSedimentGLSL = /* glsl */`
 vec4 sedimentPatch(sampler2D atlas, ivec2 cell, vec2 local, vec2 dx, vec2 dy){
  float angle=6.2831853*landHash(cell);
  vec2 axis=vec2(cos(angle),sin(angle));
  mat2 frame=mat2(axis,vec2(-axis.y,axis.x));
  float bits=floor(landHash(cell+ivec2(413,-621))*16777216.);
  vec2 offset=vec2(mod(bits,4096.),floor(bits/4096.))/4096.;
  vec4 sampleValue=textureGrad(atlas,frame*local+offset,frame*dx,frame*dy)
                  -vec4(.5214,.5,.5,.5009);
  sampleValue.gb=sampleValue.gb*frame;
  return sampleValue;
 }

 vec4 sedimentGrains(sampler2D atlas,vec2 world,vec2 dx,vec2 dy,float pitch){
  // One texture period per patch diameter at most. Patch interiors therefore
  // cannot contain long runs of the same underlying texture either.
  vec2 uv=world/pitch;
  vec2 lattice=vec2(uv.x-.57735027*uv.y,1.15470054*uv.y);
  ivec2 cell=ivec2(floor(lattice));
  vec2 f=fract(lattice);
  ivec2 corner=ivec2(0);
  if(f.x+f.y>1.){corner=ivec2(1);f=1.-f;}
  vec3 weights=vec3(1.-f.x-f.y,f);
  weights=max(vec3(0.),weights);
  weights=weights*weights*(3.-2.*weights);
  // Preserve contrast for zero-mean, approximately independent grain samples.
  weights*=inversesqrt(dot(weights,weights));
  vec2 local=vec2(f.x+.5*f.y,.8660254*f.y)*(1.-2.*float(corner.x));
  vec2 stepX=vec2(1.,0.)*(1.-2.*float(corner.x));
  vec2 stepY=vec2(.5,.8660254)*(1.-2.*float(corner.x));
  dx/=pitch;dy/=pitch;
  return weights.x*sedimentPatch(atlas,cell+corner,local,dx,dy)
        +weights.y*sedimentPatch(atlas,cell+ivec2(1-corner.x,corner.y),local-stepX,dx,dy)
        +weights.z*sedimentPatch(atlas,cell+ivec2(corner.x,1-corner.y),local-stepY,dx,dy);
 }

 void shadeCoastalSediment(sampler2D atlas,vec2 world,vec2 dx,vec2 dy,float span,
                           vec2 wind,float shore,float waterDepth,float wetness,float mobility,
                           vec3 grain,float flecks,inout vec3 base,inout vec3 normal){
  const vec2 inland=vec2(.422618,.906308),alongshore=vec2(.906308,-.422618);
  float along=dot(world,alongshore);
  float wash=smoothstep(-8.,0.,shore)*(1.-smoothstep(13.,28.,shore));
  float broad=mix(landNoise(vec2(along*.071,shore*.116)),.5,smoothstep(1.6,8.,span));
  float bend=mix(landNoise(world*.31+vec2(17.,-8.)),.5,smoothstep(.55,2.8,span));
  // Water winnows pale sand and leaves discontinuous, shore-parallel dark lags.
  // Vary their position and width over metres, retaining long bare stretches.
  float deposit=landNoise(vec2(along*.32,shore*2.7+2.1*broad+.55*bend));
  float lag=wash*smoothstep(.32,.69,broad)*smoothstep(.53,.86,deposit)
           *(1.-smoothstep(.055,.35,span));
  float mixture=.65*(broad-.5)+.35*(bend-.5)*(1.-smoothstep(.3,2.,span));
  base*=vec3(1.)+mixture*vec3(.18,.25,.34)-lag*vec3(.22,.21,.18);

  float submerged=smoothstep(.04,.42,waterDepth)*(1.-smoothstep(-2.,9.,shore));
  float drift=(1.-wetness)*smoothstep(.05,.55,mobility);
  float relief=clamp(grain.x/1.4,0.,2.);
  float drape=drift*(1.-smoothstep(.09,.48,span));
  if(drape>.001){
   vec2 crosswind=vec2(-wind.y,wind.x);
   vec2 bed=vec2(dot(world,wind)*.95,dot(world,crosswind)*4.3+1.8*bend);
   vec3 ribbon=landNoiseSlope(bed);
   // Thin, pale drifts leave warmer coarse pockets between them. Low
   // sun catches their crosswind relief while overhead light keeps it subtle.
   base*=vec3(1.)+(ribbon.x-.56)*vec3(.23,.29,.37)*drape;
   vec2 driftSlope=(wind*.95*ribbon.y+crosswind*4.3*ribbon.z)*.014;
   normal=normalize(normal-vec3(driftSlope.x,0.,driftSlope.y)*drape*relief);
  }
  float rippleCover=smoothstep(.30,.72,.62*broad+.38*bend);
  float ripple=rippleCover*(1.-smoothstep(.014,.063,span))*relief;
  if(ripple*(drift+submerged)>.0001){
   // Blend two fixed phase fields by amplitude. Interpolating wavenumbers
   // against large world coordinates would make ripples swim as the tide rises.
   vec3 warp=landNoiseSlope(world*.92+vec2(1.7,9.3));
   float bendPhase=6.*warp.x+2.9*bend;
   vec2 windGrad=wind+5.52*warp.yz/32.,waveGrad=inland+5.52*warp.yz/43.;
   float air=32.*dot(world,wind)+bendPhase,sea=43.*dot(world,inland)+bendPhase;
   vec2 slope=.11*drift*windGrad*(cos(air)+.19*cos(2.*air))+.17*submerged*waveGrad*cos(sea);
   normal=normalize(normal-vec3(slope.x,0.,slope.y)*ripple);
  }
  float pitch=clamp(.17*grain.z,.12,.60);
  float resolved=1.-smoothstep(.045,.24,span/pitch);
  if(resolved>0. && (relief>0.||flecks>0.)){
   vec4 g=sedimentGrains(atlas,world,dx,dy,pitch);
   float mark=(.45*relief*g.r+flecks*1.15*g.a)*resolved;
   // Fine dark inclusions are sparse in the dune, concentrated along swash
   // lags. The filtered atlas integrates them out at viewing distance.
   float inclusions=smoothstep(.08,.24,-g.r)*(.085+.12*bend+.22*lag)*resolved;
   base*=vec3(1.)+mark*vec3(.94,1.,1.07)
        -vec3(1.,.96,.84)*inclusions*min(1.,relief);
   vec2 slope=g.gb*(1.65*relief*resolved*(1.-.52*wetness));
   normal=normalize(normal-vec3(slope.x,0.,slope.y));
  }
 }`;
