import * as T from 'three';
import {coastalCovarianceFrame} from '../coastal-brush.js';
import {aerialVeilGLSL} from '../coastal-clouds.js';
import {reflectedSurfaceClip} from '../wave-surface.js';
import {sampleBands} from './bands.js';
import {loftGeometry} from './carved-solid.js';
import {displayedLobe} from './prop-contact.js';

// Rasterize the indexed boundary of a trimmed Gaussian instead of searching
// a deeply concave surface along every view ray. Positions are in its unit
// covariance frame. The hardware depth and shadow passes see the same cuts.
const vertexShader=coastalCovarianceFrame+aerialVeilGLSL+`
 attribute float access;
 uniform float hazeDensity;
 varying vec3 point,localP,localEye,stoneNormal;
 varying float ambientAccess,veil;
 void main(){
  mat3 axes=mat3(modelMatrix);
  point=(modelMatrix*vec4(position,1.)).xyz;
  localP=position;
  localEye=inverse(axes)*(cameraPosition-modelMatrix[3].xyz);
  stoneNormal=normalize(gaussianGradientFrame(axes)*normal);
  ambientAccess=access;
  veil=gaussianAerialVeil(distance(point,cameraPosition),hazeDensity);
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
 }`;
const body=`
 varying vec3 point,localP,localEye,stoneNormal;
 varying float ambientAccess,veil;
 uniform vec3 hazeColor;
 uniform sampler2D shoreMinerals;
 uniform vec3 stoneTint;
 void main(){
  if(clipWaves&&belowReflector(point))discard;
  // The same perspective covariance projection as an opaque mineral
  // lobe, now bounded by its actual first surface instead of 24 planes.
  vec3 ray=normalize(localP-localEye);
  vec3 closest=localP-ray*dot(ray,localP);
  float r2=.38*dot(closest,closest);
  if(exp(-.5*r2*(1.+.45*r2))<.22)discard;
  vec3 metric=localP*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
  vec2 uv=vec2(dot(metric,vec3(.74,.68,.11)),dot(metric,vec3(-.22,.27,.96)));
  // The mineral sample supplies only the grain of the stone.
  vec3 grain=texture2D(shoreMinerals,uv*2.2).rgb-.5;
  float mottling=texture2D(shoreMinerals,uv*.28).x-.5;
  vec3 n=normalize(stoneNormal+.114*grain);
  vec3 base=stoneTint*clamp(1.+.44*mottling+.34*grain.y+.19*grain.z,.61,1.29);
  float shadow=sampleSunShadow(point,n);
  vec3 lit=shadeOriented(base,n,point,vec4(.72,0.,1.,0.),shadow,0.);
  #ifdef COASTAL_FOCUS
   if(!clipWaves){
    float focus=suspendedSunlight(point,length(fwidth(point)),sunDirection);
    lit+=base*sunColor*max(-.58,focus*1.24)*max(0.,dot(n,normalize(sunDirection)))*shadow;
   }
  #endif
  gl_FragColor=vec4(mix(lit*ambientAccess*ambientAccess,hazeColor,veil),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

export class CarvedBoundaries {
 constructor(parent,uniforms,lighting){
  this.parent=parent;
  this.uniforms=uniforms;
  this.source=sampleBands(lighting+reflectedSurfaceClip+'\nuniform mat4 modelMatrix;\n'+body);
  this.active=new Map();this.moving=[];
  this.shadow=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
 }
 update(rows,eye){
  const keep=new Set();this.moving.length=0;
  for(const e of rows){
   const desc=e.carving;
   const d=Math.hypot(eye.x-e.cx,eye.y-e.cy,eye.z-e.cz)/e.bedding[0];
   const stride=desc.blank?1:d>14?8:d>7.5?4:d>4.7?2:1;
   let mesh=this.active.get(desc);
   if(!mesh){
    // Shore and lighting passes add their shared bindings after the first
    // survey. Inherit those references, including later replacements.
    const uniforms=Object.create(this.uniforms);
    uniforms.stoneTint={value:new T.Vector3(e.r,e.g,e.b)};
    const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:this.source});
    mesh=new T.Mesh(undefined,mat);
    mesh.userData.color=mat;
    mesh.matrixAutoUpdate=false;
    this.active.set(desc,mesh);this.parent.add(mesh);
   }
   if(mesh.userData.stride!==stride||mesh.userData.planes!==e.planes){
    mesh.geometry.dispose();
    mesh.geometry=loftGeometry(desc,stride,e.planes);
    mesh.userData.stride=stride;
    mesh.userData.planes=e.planes;
   }
   if(e.movingPart)this.moving.push({e,mesh});
   this.pose(mesh,e);
   keep.add(desc);
  }
  for(const [key,mesh] of this.active)if(!keep.has(key)){
   mesh.removeFromParent();mesh.geometry.dispose();mesh.userData.color.dispose();
   this.active.delete(key);
  }
 }
 pose(mesh,e){
  mesh.matrix.set(e.ax,e.bx,e.nx,e.cx,e.ay,e.by,e.ny,e.cy,e.az,e.bz,e.nz,e.cz,0,0,0,1);
  mesh.matrixWorldNeedsUpdate=true;
 }
 updateMoving(){
  const lobe={};
  for(const {mesh,e} of this.moving){
   mesh.visible=!e.movingPart.load.pose.hidden;
   this.pose(mesh,displayedLobe(e,lobe));
  }
 }
 shadows(on){
  for(const mesh of this.active.values())mesh.material=on?this.shadow:mesh.userData.color;
 }
 dispose(){this.update([]);this.shadow.dispose();}
}
