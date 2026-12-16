import {sampleBands} from './bands.js';
import {EXTENT} from './swash.js';

// Sampling is explicit on devices without OES_texture_float_linear. Fade
// toward native sediment and whitewater before reaching the survey boundary.
const shared=`
uniform highp sampler2D runupField;
uniform sampler2D shoreMinerals;
uniform float shoreAmount;
uniform vec2 runupCenter;

vec4 runup(vec2 p){
 vec2 uv=(p-runupCenter)/${EXTENT}.;
 float edge=max(abs(uv.x),abs(uv.y));
 if(edge>=.49)return vec4(0.);
 ivec2 size=textureSize(runupField,0);
 vec2 x=(uv+.5)*vec2(size)-.5;
 ivec2 i=ivec2(x);
 vec2 s=fract(x);
 vec4 a=mix(texelFetch(runupField,i,0),texelFetch(runupField,i+ivec2(1,0),0),s.x);
 vec4 b=mix(texelFetch(runupField,i+ivec2(0,1),0),texelFetch(runupField,i+ivec2(1),0),s.x);
 return mix(a,b,s.y)*(1.-smoothstep(.36,.49,edge));
}
`;
const sediment=`
 float quartz=shoreAmount*(1.-smoothstep(15.,26.,dShore))*(1.-smoothstep(15.,37.,camDist));
 if(quartz>.001){
  vec2 bedUV=p.xz;
  mat2 spin=mat2(.77,.638,-.638,.77);
  vec2 warp=textureGrad(shoreMinerals,bedUV*.137,bedDx*.137,bedDy*.137).rg-.5;
  vec4 speck=textureGrad(shoreMinerals,spin*bedUV*1.43+warp*.042,spin*bedDx*1.43,spin*bedDy*1.43);
  vec4 fining=textureGrad(shoreMinerals,bedUV*3.77+.3,bedDx*3.77,bedDy*3.77);
  vec4 grit=textureGrad(shoreMinerals,transpose(spin)*bedUV*.54+warp*.036,transpose(spin)*bedDx*.54,transpose(spin)*bedDy*.54);
  vec3 wash=runup(bedUV+warp*.038).gba;
  vec2 surveyEdge=abs(bedUV-runupCenter);
  float local=1.-smoothstep(5.5,7.6,max(surveyEdge.x,surveyEdge.y));
  float dark=wash.x*(1.-SeEff*.74);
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
  float film=max(sheen,max(rainWet*rainPatch,.18*SeEff+.28*wash.x));
  seepFilm=mix(seepFilm,film,local*quartz);
  base*=1.+quartz*local*SeEff*(1.-flooded)*(1.-sheen)*(1.-.73*wash.x)*vec3(.69,.54,.35);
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
 }else source=replace(source,'// Organic humus accumulation',sediment);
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
 mat.vertexShader='varying float vStone;\n'+replace(mat.vertexShader,'vFade=fade;','vStone=propEco.y;\n');
 // Keep the full local ray for marked stones at either projection distance.
 mat.vertexShader=mat.vertexShader.replace('if(z<nearDepth+8.*depthExtent)', 'if(propEco.y< -1.5||z<nearDepth+8.*depthExtent)');
 let source=sampleBands(mat.fragmentShader);
 source=replace(source,'r2/=1.+mark',`
    if(vStone<-.5&&shoreAmount>0.){
     vec2 chip=grainOffset*mat2(1.8,-.7,.7,1.8);
     float face=max(max(abs(chip.x),abs(chip.y))*.49,abs(chip.x+chip.y)*.29);
     r2*=mix(1.,.91+.21*face+.20*mark,shoreAmount);
    }
 `);
 source=replace(source,'float dust=filteredSandDust',`
    if(vStone<-.5&&shoreAmount>0.){
     vec2 localStone=vBrushUV.xy+grainOffset*max(vBrushUV.zw,vec2(.08));
     vec4 chip=texture2D(shoreMinerals,localStone*1.37);
     float pore=smoothstep(.28,.91,chip.b);
     float layer=smoothstep(.56,.75,chip.g+.22*(chip.r-.5));
     painted*=mix(vec3(1.),vec3(.95,.91,.88)+layer*vec3(.34,.32,.28)
                  +.38*(chip.a-.5)-.48*pore,shoreAmount);
     normal=normalize(normal+shoreAmount*.21*vec3(chip.g-.5,0.,chip.a-.5));
    }
    if(vStone< -1.5 && closeView){
     vec3 local=normalize(closest+toEye*surfaceDepth);
     float aa=clamp(length(fwidth(local))*.45,.0007,.07),scratch=0.;
     int row=int(-vStone-1.5);
     for(int j=0;j<textureSize(stoneStrokes,0).x;j+=2){
      vec4 start=texelFetch(stoneStrokes,ivec2(j,row),0);
      if(start.w==0.)break;
      vec4 end=texelFetch(stoneStrokes,ivec2(j+1,row),0);
      vec3 d=end.xyz-start.xyz;
      vec3 q=start.xyz+d*clamp(dot(local-start.xyz,d)/max(1.e-9,dot(d,d)),0.,1.);
      float dist=length(local-normalize(q));
      float width=start.w*(.82+.55*mark);
      scratch=max(scratch,end.w*min(1.,width/aa)*(1.-smoothstep(width-aa,width+aa,dist)));
     }
     float fleck=coastalMark(local.xy*31.+local.z*8.);
     painted=mix(painted,vec3(.84,.78,.68)+mark*.18,scratch*clamp(.82+fleck*.66,.28,1.));
    }
 `);
 mat.fragmentShader='varying float vStone;uniform highp sampler2D stoneStrokes;uniform sampler2D shoreMinerals;uniform float shoreAmount;\n'+source;
 mat.needsUpdate=true;
}
