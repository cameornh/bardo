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

 // Isotropic gradient noise and its spatial derivative. Each corner has a
 // circular support. There are no rows of zero slope baked into a deposit.
 vec3 sedimentCorner(ivec2 cell,vec2 delta){
  float h=landHash(cell)*4.;
  vec2 gradient=vec2(abs(h-2.)-1.,abs(mod(h+3.,4.)-2.)-1.);
  gradient=normalize(gradient);
  float r=max(0.,.5-dot(delta,delta)),r2=r*r,r3=r2*r;
  float g=dot(gradient,delta);
  return vec3(r3*r*g,r3*(r*gradient-8.*g*delta));
 }

 vec3 sedimentNoise(vec2 p){
  const float skew=.366025404,unskew=.211324865;
  ivec2 cell=ivec2(floor(p+dot(p,vec2(skew))));
  vec2 a=p-vec2(cell)+float(cell.x+cell.y)*unskew;
  ivec2 stepCell=a.x>a.y?ivec2(1,0):ivec2(0,1);
  return 70.*(sedimentCorner(cell,a)
             +sedimentCorner(cell+stepCell,a-vec2(stepCell)+unskew)
             +sedimentCorner(cell+ivec2(1),a-1.+2.*unskew));
 }

 void shadeCoastalSediment(sampler2D atlas,vec2 world,float height,vec2 dx,vec2 dy,float span,
                           vec2 wind,float shore,float waterDepth,float wetness,float mobility,
                           vec3 grain,float flecks,inout vec3 base,inout vec3 normal){
  const vec2 inland=vec2(.422618,.906308),alongshore=vec2(.906308,-.422618);
  #ifdef SHORE_VOLUME
   vec2 vertical=vec2(dFdx(height),dFdy(height));
   vec3 weights=normal*normal;
   weights*=weights;
   weights/=max(.0001,weights.x+weights.y+weights.z);
  #endif
  float wash=smoothstep(-8.,0.,shore)*(1.-smoothstep(13.,28.,shore));
  float broad=sedimentNoise(world*.082).x*(1.-smoothstep(1.6,8.,span));
  vec3 bend=sedimentNoise(world*.29+vec2(17.,-8.))*(1.-smoothstep(.55,2.8,span));
  base*=1.+(.57*broad+.28*bend.x)*vec3(.13,.17,.21);

  // Swash sorts heavy grains into discontinuous lags. As the bed dries,
  // exposed sand drifts over them. Let that transition move with the tide.
  float swash=wash*smoothstep(.21,.80,wetness+.22*broad);
  float dry=(1.-wetness)*smoothstep(.05,.55,mobility)*(1.-smoothstep(.08,.48,swash));
  float submerged=smoothstep(.04,.42,waterDepth);
  #ifdef ISLAND_HORIZON
   // On an exposed wet flat the last runup leaves a sorted skin.
   // Laminae follow the coast, fragment around patches of coarse grains
   // and disappear as the capillary fringe dries or the bed is flooded.
   float exposed=swash*(1.-submerged)*(1.-smoothstep(.03,.17,span));
   if(exposed>.001){
    vec2 uv=vec2(dot(world,alongshore),shore);
    vec3 washLine=sedimentNoise(uv*vec2(.61,7.2)+vec2(broad,1.62*bend.x));
    float striae=smoothstep(.08,.65,washLine.x+.38*bend.x);
    base*=1.-exposed*striae*vec3(.15,.17,.18);
    normal=normalize(normal-vec3(inland.x,0.,inland.y)*(.024*washLine.z*exposed));
   }
   // As the tide falls the moist bed retains its oscillatory ripple
   // slopes until the lighter, windborne dry layer covers them.
   submerged=max(submerged,.78*exposed);
  #endif
  float relief=clamp(grain.x/1.4,0.,2.);
  float lag=0.;
  if(swash>.001 && span<.55){
   vec2 washCoords=vec2(dot(world,alongshore)*.46,shore*1.15);
   float streak=sedimentNoise(washCoords+vec2(.72*broad,1.25*bend.x)).x;
   lag=swash*smoothstep(.06,.58,streak)*(.52+.38*broad)*(1.-smoothstep(.09,.55,span));
   base*=1.-lag*vec3(.22,.21,.18);
  }

  if(submerged>.001 && span<.40){
   // Mineral streaks and trapped organic fines gather in low pockets.
   float mottling=sedimentNoise(world*1.24+bend.x).x;
   vec3 grit=sedimentNoise(world*6.7+vec2(mottling,broad));
   float fine=1.-smoothstep(.018,.095,span);
   float pockets=smoothstep(.06,.68,.46*broad+.64*mottling+.45*grit.x*fine);
   base*=1.-submerged*(1.-smoothstep(.14,.40,span))*
    (pockets*vec3(.34,.28,.32)+fine*grit.x*.13);
   // Resolve embedded chips only where the bed can support their scale.
   float crust=pockets*fine*submerged;
   if(crust>.001){
    vec3 chips=sedimentNoise(world*21.+grit.x*.53);
    float shells=smoothstep(.17,.54,chips.x);
    base*=1.-crust*(.16+.61*shells)*vec3(.95,.89,1.);
    normal=normalize(normal-vec3(chips.y,0.,chips.z)*(.052*crust*relief));
   }
   normal=normalize(normal-vec3(grit.y,0.,grit.z)*(.023*fine*submerged*relief));
  }
  float drape=dry*(1.-smoothstep(.09,.48,span));
  if(drape>.001){
   vec2 crosswind=vec2(-wind.y,wind.x);
   vec2 bed=vec2(dot(world,wind)*.86,dot(world,crosswind)*1.7);
   vec3 drift=sedimentNoise(bed+vec2(.57*broad,.96*bend.x));
   base*=1.+drift.x*vec3(.068,.084,.105)*drape;
   vec2 driftSlope=.86*wind*drift.y+(1.7*crosswind+.96*.29*bend.yz)*drift.z;
   normal=normalize(normal-vec3(driftSlope.x,0.,driftSlope.y)*(.008*drape*relief));
  }

  // Close ripples grow in patches. Random spacing, phase and curved crests
  // prevent a single sinusoid from running the length of the beach.
  float ripple=smoothstep(-.18,.46,.62*broad+.38*bend.x)*(1.-smoothstep(.014,.063,span))*relief;
  #ifdef ISLAND_HORIZON
   ripple*=1.34;
  #endif
  if(ripple*(dry+submerged)>.0001){
   vec2 axis=submerged>dry?inland:wind;
   vec2 tangent=vec2(-axis.y,axis.x);
   float k=submerged>dry?5.8:4.4;
   vec3 crest=sedimentNoise(vec2(dot(world,tangent)*1.5,dot(world,axis)*k)+vec2(0.,1.3*bend.x));
   // Only one medium has exposed ripple relief at a time. Fade through its
   // transition so a change of direction cannot imprint two crossing trains.
   vec2 slope=tangent*1.5*crest.y+(axis*k+1.3*.29*bend.yz)*crest.z;
   normal=normalize(normal-vec3(slope.x,0.,slope.y)*(.008*ripple*abs(dry-submerged)));
  }
  float pitch=clamp(.17*grain.z,.12,.60);
  float resolved=1.-smoothstep(.045,.24,span/pitch);
  if(resolved>0. && (relief>0.||flecks>0.)){
   vec4 g=sedimentGrains(atlas,world,dx,dy,pitch);
   vec3 slope=vec3(g.g,0.,g.b);
   #ifdef SHORE_VOLUME
    // Keep the top continuous with the beach. Turn the same grain atlas
    // up steep sides and undercuts instead of stretching it into stripes.
    g*=weights.y;slope*=weights.y;
    if(weights.x>.001){
     vec4 side=sedimentGrains(atlas,vec2(height,world.y),vec2(vertical.x,dx.y),vec2(vertical.y,dy.y),pitch);
     g+=weights.x*side;slope.yz+=weights.x*side.gb;
    }
    if(weights.z>.001){
     vec4 side=sedimentGrains(atlas,vec2(world.x,height),vec2(dx.x,vertical.x),vec2(dy.x,vertical.y),pitch);
     g+=weights.z*side;slope.xy+=weights.z*side.gb;
    }
   #endif
   float mark=(.45*relief*g.r+flecks*1.15*g.a)*resolved;
   // Fine dark inclusions are sparse in the dune, concentrated along swash
   // lags. The filtered atlas integrates them out at viewing distance.
   float inclusions=smoothstep(.08,.24,-g.r)*(.145+.06*bend.x+.22*lag+.38*submerged)*resolved;
   base*=vec3(1.)+mark*vec3(.94,1.,1.07)
        -vec3(1.,.96,.84)*inclusions*min(1.,relief);
   normal=normalize(normal-slope*(1.65*relief*resolved*(1.-.52*wetness)));
  }
 }`;
