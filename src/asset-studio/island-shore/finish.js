import {reliefGLSL} from './offshore-stelae.js';
import {bearingGLSL} from './bearing-view.js';
import {MAX_CONTACTS} from './bed-pores.js';
import {sampleBands} from './bands.js';
import {runupGLSL} from './film-grid.js';
import {turfGLSL} from './shell-bed.js';

// Sampling is explicit on devices without OES_texture_float_linear. Fade
// toward native sediment and whitewater before reaching the survey boundary.
const shared=`
uniform sampler2D shoreMinerals;
uniform float shoreAmount;
${runupGLSL}
`;
const pores=`
 uniform int poreCount;
 uniform vec4 poreDraw[${MAX_CONTACTS}];
 float drawnFilm(vec2 xz){
  float sum=0.;
  for(int i=0;i<poreCount;i++){
   vec4 p=poreDraw[i];
   vec2 d=xz-p.xy;
   sum+=p.w*exp(-dot(d,d)*p.z);
  }
  return clamp(sum,-1.,1.);
 }
`;
const sediment=`
 if(heave.x>0.){
  float slurry=smoothstep(0.,.009,heave.x);
  seepFilm=max(seepFilm,slurry);
  base*=1.-slurry*.09;
 }
 float quartz=shoreAmount*(1.-smoothstep(15.,26.,dShore))*(1.-smoothstep(15.,37.,camDist));
 if(quartz>.001){
  vec2 bedUV=p.xz;
  mat2 spin=mat2(.77,.638,-.638,.77);
  vec2 warp=textureGrad(shoreMinerals,bedUV*.137,bedDx*.137,bedDy*.137).rg-.5;
  vec4 speck=textureGrad(shoreMinerals,spin*bedUV*1.43+warp*.042,spin*bedDx*1.43,spin*bedDy*1.43);
  vec4 fining=textureGrad(shoreMinerals,bedUV*3.77+.3,bedDx*3.77,bedDy*3.77);
  vec4 grit=textureGrad(shoreMinerals,transpose(spin)*bedUV*.54+warp*.036,transpose(spin)*bedDx*.54,transpose(spin)*bedDy*.54);
  vec3 wash=runup(bedUV+warp*.038).gba;
  float dark=max(0.,wash.x-SeEff);
  float sheen=smoothstep(.0001,.005,wash.z);
  float fleck=(speck.a-.5)*.60+(fining.a-.5)*.48+(grit.a-.5)*.44;
  float lag=smoothstep(.1,.75,wash.x)*(1.-smoothstep(.76,.98,wash.x));
  fleck+=.16*(grit.g-.5)+.12*(speck.r-.5)-lag*(.046+.10*grit.g);
  // Larger broken grains survive at a normal standing distance. The finer
  // octaves take over near the ground without a camera-locked grain pass.
  vec4 lagSand=textureGrad(shoreMinerals,spin*bedUV*.192+warp*.029,spin*bedDx*.192,spin*bedDy*.192);
  fleck+=.59*(lagSand.a-.5)+.15*(lagSand.g-.5);
  float mineral=smoothstep(.72,.94,lagSand.a)*.28+smoothstep(.80,.985,grit.a)*.38;
  base*=mix(vec3(1.),max(vec3(.18),vec3(1.26,1.14,.96)+fleck-mineral+.105*warp.x)*
    (1.-vec3(.25,.30,.36)*dark),quartz);
  n=normalize(n+vec3(speck.a-.5,0.,fining.a-.5)*.17*quartz*(1.-.84*sheen));
  // A high water table leaves damp sand even when there's no longer
  // a smooth, reflective sheet. Retain rain and the native ground moisture.
  seepFilm=max(seepFilm,quartz*sheen);
  if(poreCount>0){
   float draw=drawnFilm(bedUV+warp*.012)*quartz*(1.-flooded);
   // Recessed menisci reduce both surface gloss and wet-sand darkening.
   seepFilm=mix(seepFilm,step(draw,0.),abs(draw));
   base*=1.+max(SeEff,wash.x)*(max(0.,draw)*vec3(.38,.44,.51)+min(0.,draw)*.14);
  }
 }
`;
const froth=`
 // Use the resolved bed/obstacle contact for the leading edge, even away
 // from the survey. Only the thin trailing foam depends on stored history.
 float washAmount=shoreAmount*shoal*(1.-submerged)*(1.-smoothstep(.04,.17,span));
 if(washAmount>.001&&contactDepth<.42){
  vec2 at=surface.xz-surfaceDrift*.38;
  vec2 warp=vec2(lace,pocket)-.5;
  float pores=textureLod(shoreMinerals,at*.63+warp*.046,max(0.,log2(323.*span))).b;
  float grain=textureLod(shoreMinerals,mat2(.62,.785,-.785,.62)*at*3.3,max(0.,log2(1690.*span))).b;
  float rim=1.-smoothstep(.016,.068+.023*warp.x+span*.36,contactDepth);
  vec3 track=runup(surface.xz+warp*.058).gba;
  float tail=track.y*(1.-smoothstep(.065,.42,contactDepth));
  float clumps=smoothstep(.19,.59,tail*.92+warp.y*.42+warp.x*.38);
  float bubbles=1.-.88*smoothstep(.21,.76,pores)-.30*grain;
  float foamCover=clamp((rim*.87+(1.-rim)*(.38*tail+.62*clumps))*bubbles,0.,.96);
  aerated=max(aerated,foamCover*washAmount);
 }
`;
function replace(source,anchor,addition){
 if(!source.includes(anchor))throw new Error('Missing shoreline shader input '+anchor);
 return source.replace(anchor,addition+anchor);
}
export function attachFinish(material,uniforms,water){
 Object.assign(material.uniforms,uniforms);
 let source=material.fragmentShader;
 if(water){
  source=replace(source,'float depth=10.;','float contactDepth=10.;\n');
  source=replace(source,'depth=max(.04,surface.y-', 'contactDepth=max(0.,surface.y-cameraPosition.y-dot(viewMatrix[1].xyz,bed));\n');
  source=replace(source,'return saltWater*vec2(breakerWash',froth);
 }else{
  material.vertexShader=bearingGLSL+material.vertexShader.replace('worldPosition=islandPoint();',
   'worldPosition=islandPoint();if(rimCount>0)worldPosition.y+=displacedBed(worldPosition.xz).x;');
  source=bearingGLSL+pores+replace(source,'vec3 bedNormal=n;',`
   vec3 heave=vec3(0.);
   if(rimCount>0&&camDist<28.){
    heave=displacedBed(p.xz);
    n=normalize(n+n.y*vec3(heave.y,0.,heave.z));
   }
  `);
  source=replace(source,'// Organic humus accumulation',sediment);
 }
 material.vertexShader=sampleBands(material.vertexShader);
 material.fragmentShader=shared+sampleBands(source);
 material.needsUpdate=true;
}

// Preserve the island's distribution, physical anchors, masses and burial.
// Only mark the existing mineral families, never a live encrusting animal.
export function markStones(tile){
 for(const g of tile.groups??[])if(g.grain?.stone)for(const i of g.indices)tile.ellipsoids[i].shoreStone=true;
 for(const item of tile.items){
  if(!['coquina-rock','pebble-dark','pebble-quartz'].includes(item.materialId))continue;
  for(const index of item.anchor?.indices??[])tile.ellipsoids[index].shoreStone=true;
 }
}
export function attachStoneFinish(mat,uniforms){
 Object.assign(mat.uniforms,uniforms);
 const varyings='varying float vStone;flat varying float vBlock;\n';
 mat.vertexShader=varyings+replace(mat.vertexShader,'vFade=fade;',`
  vStone=benthicStroke.w<-.5&&propEco.x>0.&&propEco.x<.5?propEco.x:min(propEco.y,0.);
  vBlock=propEco.y<-.5&&propEco.x<=-3.?-3.-propEco.x:-1.;
 `);
 // Plane clipping and contact marks need the local eye and ray even when
 // the footprint would normally use the cheaper tangent projection.
 mat.vertexShader=replace(mat.vertexShader,'if(useRay){',`
  useRay=useRay||vBlock>=0.||vStone< -1.5;
 `);
 // For clipped Gaussians these three varyings hold the inverse-transpose
 // frame, so a changing view or wrist rotation cannot rotate the grain.
 mat.vertexShader=replace(mat.vertexShader,'gl_Position=vec4(ndc,0.,1.);',`
   if(vBlock>=0.){
    vSurfNorm=gradients[0];vDomeNormal=gradients[1];vFrontOffset=gradients[2];
    vBrushUV=vec4(lA,lB,lC,fract(dot(tint,vec3(11.,23.,7.))));
   }
 `);
 let source=sampleBands(mat.fragmentShader);
 source=replace(source,'vec2 grainOffset=',`
    vec3 facet=vec3(0.),rockP=vec3(0.),origin=vec3(0.);
    float fresh=0.,edgeWear=0.;
    vec4 bedding=vec4(0.);
    if(vBlock>=0.){
     int base=int(vBlock);
     vec4 header=rockPlane(base);
     int count=int(header.x);
     bedding=rockPlane(base+count+1);
     origin=header.yzw;
     float nearT=1.e6,farT=-1.e6;
     vec3 runner=vec3(0.);float gap=1.e6;
     for(int i=1;i<=count;i++){
      vec4 f=rockPlane(base+i);
      float dir=dot(f.xyz,toEye),side=f.w-dot(f.xyz,closest);
      if(abs(dir)<1.e-6){if(side<0.)discard;continue;}
      float t=side/dir;
      if(dir<0.)farT=max(farT,t);
      else if(t<nearT){
       runner=facet;gap=nearT-t;
       facet=f.xyz;nearT=t;
      }else if(t-nearT<gap){runner=f.xyz;gap=t-nearT;}
      if(farT>nearT)discard;
     }
     fresh=step(2.,dot(facet,facet));
     edgeWear=1.-smoothstep(.0,.135,gap);
     facet=normalize(facet+runner*(.35*edgeWear));
     surfaceDepth=nearT;
     rockP=closest+toEye*nearT;
     r2*=.38;
    }
 `);
 source=replace(source,'float dust=filteredSandDust',`
    if(vBlock>=0.){
     vec3 metric=origin+rockP*vBrushUV.xyz;
     // Blend in the material frame so pores stay round on steep faces.
     vec3 weight=abs(facet/vBrushUV.xyz);
     weight*=weight;weight*=weight;
     weight/=dot(weight,vec3(1.));
     vec3 q=metric+vBrushUV.w;
     vec4 grain=weight.z*texture2D(shoreMinerals,q.xy*1.94)
               +weight.x*texture2D(shoreMinerals,q.yz*1.94)
               +weight.y*texture2D(shoreMinerals,q.xz*1.94);
     vec2 warp=grain.rg-.5;
     vec2 uv=q.xy+vec2(.57,-.83)*q.z;
     vec4 grit=texture2D(shoreMinerals,(uv+.007*warp)*5.1);
     vec4 shell=texture2D(shoreMinerals,mat2(.76,-.84,.32,1.8)*uv*2.68+.026*warp);
     // Fossil hash and solution pits interrupt the eroded laminae. Use
     // the block's bedding coordinate, including on the newly exposed cut.
     vec2 strata=vec2(metric.x+.34*metric.y,metric.z+.016*warp.x+.003*warp.y);
     float bed=texture2D(shoreMinerals,strata*vec2(.81,4.2)+vBrushUV.w).r-.5;
     float pits=smoothstep(.35,.86,grain.b+.27*grit.b+.35*warp.x);
     float flecks=smoothstep(.27,.91,shell.b+.51*(grit.g-.5)+.22*bed);
     float seam=smoothstep(.57,.87,texture2D(shoreMinerals,strata*vec2(.62,4.1)+warp*.018).g+.32*warp.x);
     vec3 albedo=vBaseCol*(.92+.55*warp.x+.39*bed+.33*fresh-.18*edgeWear);
     albedo*=1.+shoreAmount*(.54*(grit.a-.5)+.29*warp.y-.62*pits+.27*(shell.g-.5)-.32*seam);
     painted=mix(albedo,vec3(.72,.61,.46),shoreAmount*flecks*.54);
     vec3 relief=vec3(shell.g-grit.r,grain.g-shell.r,grit.g-.5);
     normal=normalize(mat3(vSurfNorm,vDomeNormal,vFrontOffset)*
       (facet+.115*rockP+(.27+.18*pits)*relief*shoreAmount));
     if(bedding.z<0.){
      carvedStone(rockP,facet,bedding,grain.rgb,edgeWear,
       mat3(vSurfNorm,vDomeNormal,vFrontOffset),vBaseCol,painted,normal);
     }else if(bedding.z>0.){
      // Erosion picks out softer strata across joint boundaries. Resolve
      // shell debris at a finer scale than the bands, in the rock frame.
      vec3 beach=surface-vec3(0.,benthicDatum,0.);
      float h=dot(bedding,vec4(rockP,1.));
      float lift=texture2D(shoreMinerals,beach.xz*.34).r-.5;
      float lamina=h+.052*lift+.007*warp.y;
      vec2 section=vec2(.73*beach.x-.48*beach.z,lamina);
      float stratum=texture2D(shoreMinerals,section*vec2(.13,1.07)).g;
      float line=texture2D(shoreMinerals,section*vec2(.41,3.8)).r;
      float eroded=(1.-smoothstep(.19,.44,.63*stratum+.37*line))*(1.-abs(normal.y));
      vec2 gravel=q.xy+q.z*vec2(.25,1.35);
      vec4 hashGrain=texture2D(shoreMinerals,gravel*.68);
      vec4 gritFine=texture2D(shoreMinerals,gravel*vec2(.27,.58)+.015*warp);
      float chips=gritFine.a+.27*shell.b+.26*(hashGrain.a-.5);
      float bits=smoothstep(.65,.84,chips);
      float pores=smoothstep(.54,.81,hashGrain.b+.67*(.53-gritFine.a)+.18*grain.b);
      float wetting=1.-smoothstep(.15,.72,beach.y+.14*lift+.063*warp.x);
      vec3 chalk=mix(albedo*vec3(1.14,1.03,.90),vec3(.97,.889,.78),.93*bits);
      chalk*=clamp(.79+.51*stratum+.54*(line-.5)+1.37*(hashGrain.a-.5)+.72*(gritFine.a-.5)-.69*pores-.77*eroded,.12,1.68);
      chalk*=mix(vec3(1.),vec3(.45,.52,.57),wetting*(1.-.63*fresh));
      float cover=ledgeTurf(beach)*(.94+.36*eroded-.42*max(0.,normal.y));
      float stain=smoothstep(.25,.62,cover+.41*warp.x+.19*(grit.a-.5))*(1.-fresh);
      vec3 moss=mix(vec3(.072,.042,.016),vec3(.123,.212,.018),
        smoothstep(.15,.91,cover+.61*lift+.26*warp.x));
      float redTurf=smoothstep(.34,.65,.53+.32*sin(beach.x*3.45-beach.z*1.2)+.23*sin(beach.z*6.3)-.55*beach.y);
      moss=mix(moss,vec3(.101,.027,.042),.84*redTurf);
      moss*=.32+.88*hashGrain.g+.72*grit.a-.49*pits;
      painted=mix(painted,mix(chalk,moss,.91*stain),shoreAmount);
      normal=normalize(normal+vec3(.0,.74*(stratum-line),.0)*shoreAmount*(1.-abs(normal.y)));
     }
    }else if(vStone<-.5&&shoreAmount>0.){
     vec3 q=closeView?closest+toEye*surfaceDepth:vec3(uvG,surfaceDepth);
     vec4 chip=texture2D(shoreMinerals,(q.xy+q.z*.53)*.19);
     painted*=.94+.28*(chip.g-.5)+.45*(chip.a-.5)-.29*chip.b;
    }
    if(vStone< -1.5 && closeView){
     vec3 local=vBlock>=0.?rockP:normalize(closest+toEye*surfaceDepth);
     float aa=clamp(length(fwidth(local))*.45,.0007,.07),scratch=0.;
     int row=int(-vStone-1.5);
     for(int j=0;j<textureSize(stoneStrokes,0).x;j+=2){
      vec4 start=texelFetch(stoneStrokes,ivec2(j,row),0);
      if(start.w==0.)break;
      vec4 end=texelFetch(stoneStrokes,ivec2(j+1,row),0);
      vec3 d=end.xyz-start.xyz;
      vec3 q=start.xyz+d*clamp(dot(local-start.xyz,d)/max(1.e-9,dot(d,d)),0.,1.);
      float dist=length(local-(vBlock>=0.?q:normalize(q)));
      float width=start.w*(.82+.55*mark);
      scratch=max(scratch,end.w*min(1.,width/aa)*(1.-smoothstep(width-aa,width+aa,dist)));
     }
     float fleck=coastalMark(local.xy*31.+local.z*8.);
     painted=mix(painted,vec3(.84,.78,.68)+mark*.18,scratch*clamp(.82+fleck*.66,.28,1.));
    }
 `);
 // On a sediment-coated bearing surface, a positive spare channel
 // carries the contact radius. Packed grains and isolated flecks fade
 // into the usual airborne dust above the foot. Texture coordinates are
 // local to the section so the grains travel with a lifted surface.
 source=replace(source,'dust=rootDustAmount*',`
    if(vFinish==0.&&vStone>0.&&vStone<.5&&gap<3.*vStone){
     vec3 local=closeView?closest+toEye*surfaceDepth:vec3(uvG,surfaceDepth);
     vec2 uv=vec2((local.y+.64*local.z)*vStone,gap);
     vec4 grit=texture2D(shoreMinerals,uv*.69);
     float coarse=texture2D(shoreMinerals,uv*.13).r-.5;
     float height=gap/vStone+1.2*coarse+.34*mark;
     float packedSand=1.-smoothstep(.10,1.20,height);
     float scattered=(1.-smoothstep(.46,2.5,height))*smoothstep(.53,.74,grit.a+.12*mark);
     dust=max(dust,shoreAmount*clamp(packedSand*(.98+1.35*(grit.a-.5))+scattered,0.,1.));
    }
 `);
 mat.fragmentShader=varyings+`
 ${turfGLSL}
 ${reliefGLSL}
 uniform highp sampler2D stoneStrokes,rockPlanes;
 uniform sampler2D shoreMinerals;uniform float shoreAmount;
 vec4 rockPlane(int index){return texelFetch(rockPlanes,ivec2(index%256,index/256),0);}
 `+source;
 mat.needsUpdate=true;
}
