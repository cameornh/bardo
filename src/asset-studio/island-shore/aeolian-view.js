import {DataTexture,DataUtils,HalfFloatType,RGBAFormat,LinearFilter,Vector2} from 'three';
import {SAND_SIDE,SAND_METRES} from '../wind-sand.js';
import {COUNT,STEP,PERIOD,GRAIN_STEP} from './aeolian.js';
import {gridVertexGLSL} from './terrain-grid.js';

import {TerrainSurvey,atlasSize,side,surveyGLSL} from './terrain-survey.js';

const span=COUNT*STEP,half=DataUtils.toHalfFloat;
// Unused alpha rows above the periodic transport tile cover the whole
// 65 m draw radius, including up to half a page of camera translation.
const maskSize=side-SAND_SIDE-1,maskStep=.625;

// Pack the world window (RG), periodic impact bed (B) and transported
// layer (A) into one linearly filtered sampler. Periodic layers duplicate
// their first row and column at the end to wrap interpolation at the seam.
export class AeolianView{
 constructor(u,renderer){
  const tex=this.field=new DataTexture(new Uint16Array(side*side*4),side,side,RGBAFormat,HalfFloatType);
  tex.minFilter=tex.magFilter=LinearFilter;
  this.origin=new Vector2();this.heading=new Vector2();
  tex.needsUpdate=true;
  this.survey=new TerrainSurvey(renderer,u,tex);
  this.mask=new Vector2();
  Object.assign(u,{screenOrigin:{value:this.mask},driftOrigin:{value:this.origin},bedHeading:{value:this.heading}});
 }
 update(sand,eye,land){
  this.updateTransport(sand,eye);
  this.survey.update(land,eye);
 }
 updateTransport(sand,eye){
  const bed=sand?.aeolian;
  if(!bed)return;
  const a=Math.floor(eye.x/span)-1,b=Math.floor(eye.z/span)-1;
  const full=this.bed!==bed||this.fineVersion!==bed.version||a!==this.a||b!==this.b;
  const out=this.field.image.data;
  if(this.bed!==bed){
   this.bed=bed;this.version=undefined;
   this.heading.set(bed.wx,bed.wz);
  }
  if(this.ripples!==bed.ripples){
   this.ripples=bed.ripples;
   for(let j=0;j<=PERIOD;j++)for(let i=0;i<=PERIOD;i++)
    out[4*(j*side+i)+2]=half(bed.ripples[(j%PERIOD)*PERIOD+i%PERIOD]);
  }
  if(full){
   if(this.a!==a||this.b!==b||this.screens!==bed.screens){
    this.screens=bed.screens;
    this.mask.set((a+1.5)*span-(maskSize-1)*maskStep/2,(b+1.5)*span-(maskSize-1)*maskStep/2);
    for(let j=0;j<maskSize;j++)for(let i=0;i<maskSize;i++){
     const k=4*((j+SAND_SIDE+1)*side+i);
     out[k+3]=half(bed.screens?.exposure(this.mask.x+i*maskStep,this.mask.y+j*maskStep)??1);
    }
   }
   this.a=a;this.b=b;this.fineVersion=bed.version;this.origin.set(a*span,b*span);
   for(let j=0;j<3;j++)for(let i=0;i<3;i++){
    const page=bed.page(a+i,b+j);
    for(let y=0;y<COUNT;y++){
     let k=((j*COUNT+y)*side+i*COUNT)*4;
     for(let x=0;x<COUNT;x++,k+=4){
      const l=x+y*COUNT;
      out[k]=half(page.relief[l]);out[k+1]=half(page.mobile[l]);
     }
    }
   }
  }else if(this.version===sand.version)return;
  if(this.version!==sand.version){
   this.version=sand.version;
   for(let j=0;j<=SAND_SIDE;j++){
    const row=j*side*4;
    for(let i=0;i<=SAND_SIDE;i++)
     out[row+i*4+3]=half(sand.transportHeight(i*SAND_METRES/SAND_SIDE,j*SAND_METRES/SAND_SIDE));
   }
  }
  // One contiguous upload avoids synchronizing each changed row with
  // previous draws that still read the transport texture.
  this.field.needsUpdate=true;
 }
 dispose(){this.survey.dispose();this.field.dispose();}
}

export const packedHeightGLSL=`
 uniform vec2 screenOrigin;
 float sandHeight(vec2 p){
  vec2 q=fract(coastalBedPoint(p)/${SAND_METRES.toFixed(1)})*${SAND_SIDE}.;
  vec2 m=(p-screenOrigin)/${maskStep};
  float exposure=1.;
  if(all(greaterThanEqual(m,vec2(0.)))&&all(lessThan(m,vec2(${maskSize-1}.))))
   exposure=textureLod(sandBed,(m+vec2(.5,${SAND_SIDE+1}.5))/${atlasSize},0.).a;
  return exposure*textureLod(sandBed,(q+.5)/${atlasSize},0.).a;
 }
`;

export const aeolianGLSL=gridVertexGLSL+`
 uniform vec2 driftOrigin,bedHeading;
 float islandRelief(vec2 p,vec2 eye){
  float d=length(p-eye);
  if(d>=17.)return 0.;
  vec2 field=textureLod(sandBed,((p-driftOrigin)/${STEP}+.5)/${atlasSize},0.).rg;
  float h=field.r*(1.-smoothstep(9.,17.,d));
  if(d<5. && field.g>0.){
   vec2 uv=vec2(dot(p,bedHeading),dot(p,vec2(-bedHeading.y,bedHeading.x)));
   vec2 q=fract(uv/${GRAIN_STEP*PERIOD}.)*${PERIOD}.;
   h+=field.g*textureLod(sandBed,(q+.5)/${atlasSize},0.).b*(1.-smoothstep(2.25,5.,d));
  }
  return h;
 }
`;

// landEye is shared by the main, reflection and shadow cameras. These
// functions are also used by the plant and animal contact shaders.
export const islandBedGLSL=aeolianGLSL+surveyGLSL+`
 float islandBase(vec2 p,float h){
  if(!granular)return h;
  return h+islandRelief(p,landEye)+sandHeight(p)*(1.-smoothstep(25.,65.,length(p-landEye)));
 }
 float islandSample(vec2 p,float s){return islandBase(p,islandNode(p,s).x);}
 float islandVertex(vec2 p,float s,vec2 eye){
  float h=islandSample(p,s);
  vec3 m=islandParent(p,s,eye);
  if(m.z>0.)h=mix(h,.5*(islandSample(p-m.xy,s)+islandSample(p+m.xy,s)),m.z);
  return h;
 }
`;

// Drag, wind relief and hand edits all displace one surface. The finely
// tessellated edit patch supplies its own monotone cubic displacement.
export const islandTerrainGLSL=`
 attribute vec2 gridStep;
 uniform vec2 landEye;
 uniform bool shorePatch;
 ${islandBedGLSL}
 vec3 islandPoint(){
  vec2 p=shorePatch?position.xz:islandGridPoint(position.xz,gridStep.x);
  float h=shorePatch?islandBase(p,landHeight(p)):islandVertex(p,gridStep.x,landEye);
  float d=length(p-landEye);
  if(granular&&d<65.)h+=(shorePatch?position.y:localSurface(p).x)*(1.-smoothstep(25.,65.,d));
  return vec3(p.x,h,p.y);
 }
`;

export const islandGroundVertex=islandTerrainGLSL+`
 varying vec3 worldPosition;
 varying vec2 duneSlope;
 uniform bool clipWaves;
 uniform vec2 clipHeights;
 uniform int coastalOverlay;
 void main(){
  worldPosition=islandPoint();
  vec2 p=worldPosition.xz;
  float d=length(p-landEye);
  worldPosition.y*=1.-smoothstep(55.,240.,cameraPosition.y)*smoothstep(300.,850.,d);
  gl_Position=rasterClip(projectionMatrix*viewMatrix*vec4(worldPosition,1.));
  editSlope=duneSlope=vec2(0.);
  standCover=0.;
  vCoastalA=vec4(1.,1.,1.,0.);
  vCoastalB=vec4(0.);
  // Keep a complete halo of vertices for triangles crossing the frustum.
  float pad=gridStep.x*3.+5.;
  if((clipWaves&&worldPosition.y<clipHeights.x-.5)||gl_Position.w< -pad||
     abs(gl_Position.x)>max(0.,gl_Position.w)+pad*(1.+projectionMatrix[0][0]))return;
  float h;
  if(shorePatch){
   h=landHeight(p);
   duneSlope=(h-vec2(landHeight(p+vec2(.3,0)),landHeight(p+vec2(0,.3))))/.3;
  }else{
   vec3 node=islandNode(p,gridStep.x);
   h=node.x;duneSlope=node.yz;
  }
  if(coastalOverlay==0&&h<coastalClimateA.x-.6){
   vCoastalB.w=landShoreDist(p);
  }else{
   CoastalField cf=sampleCoastalField(p,h,length(duneSlope));
   vCoastalA=vec4(cf.moisture,cf.salinity,cf.windExposure,cf.saltSpray);
   vCoastalB=vec4(cf.sandMobility,cf.organicMatter,cf.rosemaryInhibition,cf.d);
  }
  if(d<17.&&granular){
   vec2 dx=vec2(mix(.038,.16,smoothstep(2.,6.,d)),0.);
   duneSlope+=vec2(islandRelief(p-dx,landEye)-islandRelief(p+dx,landEye),
                   islandRelief(p-dx.yx,landEye)-islandRelief(p+dx.yx,landEye))/(2.*dx.x);
  }
 }
`;
