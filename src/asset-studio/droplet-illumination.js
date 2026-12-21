// Direct sunlight incident on a scattering volume, before angular scattering.
// Distances in km. The air column supplies local extinction at 550 nm.
// Molecular density and boundary haze decay separately with height.
import {spectralBands,integrateSpectrum} from './spectral-optics.js';
import {phaseResponse,phaseTableWidth} from './photometeors.js';
import * as T from 'three';

const bands=spectralBands(48);
const radius=6371;
const layers=17,top=8,width=phaseTableWidth;
export const dropHeight=i=>top*(i/(layers-1))**2;

// Positive distance along the solar ray to a spherical shell dh above us.
// Using plane-parallel 1/sin(elevation) all the way to the horizon would
// suppress the entire spectrum, even in perfectly clear molecular air.
function range(r,mu,dh){
 const v=dh*(2*r+dh);
 return v/(Math.sqrt((r*mu)**2+v)+r*mu);
}
export function airLength(mu,height,scale){
 const r=radius+height,end=range(r,mu,14*scale);
 let sum=0;
 // Simpson integration on a quadratic distance grid resolves both the
 // dense first kilometre and long paths through the thin upper atmosphere.
 const steps=32;
 for(let i=1;i<=steps;i++){
  const t=i/steps,s=end*t*t;
  const y=(2*r*mu+s)*s;
  const rise=y/(Math.sqrt(r*r+y)+r);
  sum+=(i===steps?1:i%2?4:2)*t*Math.exp(-rise/scale);
 }
 return Math.exp(-height/scale)*sum*2*end/(3*steps);
}

export function solarPath({sunY,pressure=1013.25,haze=0,volcanicAod=0,source=1},height=0){
 const mu=Math.min(1,Math.max(0,sunY)),h=Math.max(0,height);
 // An elevated layer has a much shorter grazing path than surface haze.
 const boundary=z=>z>h?range(radius+h,mu,z-h):0;
 return {
  source:sunY>0?Math.max(0,source):0,
  gas:airLength(mu,h,8)*Math.max(0,pressure)/1013.25,
  aerosol:airLength(mu,h,1.2)*Math.max(0,haze),
  sulfate:(boundary(24)-boundary(16))/8*Math.max(0,volcanicAod)
 };
}

export function transmission(path,nm){
 const ratio=550/nm;
 // Rayleigh extinction in km^-1 for wavelength in micrometres. Ångström
 // exponents are representative assumptions for wet marine and finer haze.
 return Math.exp(-path.gas*.00124062*(1000/nm)**4
  -path.aerosol*ratio**.85-path.sulfate*ratio**1.5);
}
export function incident(path,nm){
 // Relative Planck spectrum at the top of the atmosphere, normalized once
 // at 550 nm. Never renormalize after extinction or after a wavelength cut.
 const c=14387769/5778;
 return path.source*(550/nm)**5*Math.expm1(c/550)/Math.expm1(c/nm)*transmission(path,nm);
}
export function dropletRadiance(path,angle,fine=0,visibility=1){
 return integrateSpectrum(bands,nm=>incident(path,nm)*visibility*
  ((1-fine)*phaseResponse(0,angle,nm)+fine*phaseResponse(1,angle,nm)));
}

// Store signed color matching weights. Clipping per wavelength introduces
// false green and blue light in a strongly attenuated beam.
let kernel;
function angularKernel(){
 if(kernel)return kernel;
 const data=new Float32Array(2*bands.length*width*4);
 for(let row=0;row<2;row++)for(const [i,{nm,rgb}] of bands.entries()){
  for(let x=0;x<width;x++){
   const f=phaseResponse(row,27+34*x/(width-1),nm);
   const k=((row*bands.length+i)*width+x)*4;
   for(let c=0;c<3;c++)data[k+c]=rgb[c]*f;
  }
 }
 kernel=data;
 return kernel;
}
function irradiance(input,data){
 for(let i=0;i<layers;i++){
  const path=solarPath(input,dropHeight(i));
  for(let j=0;j<bands.length;j++)data[i*bands.length+j]=incident(path,bands[j].nm);
 }
}

// Half-float output preserves dim secondary arcs. Each size has its own
// block of height rows. Hardware filtering interpolates angle and height.
function cpuTable(light,out){
 const angular=angularKernel();
 for(let row=0;row<2;row++)for(let h=0;h<layers;h++)for(let x=0;x<width;x++){
  let r=0,g=0,b=0;
  for(let i=0;i<bands.length;i++){
   const k=((row*bands.length+i)*width+x)*4,L=light[h*bands.length+i];
   r+=angular[k]*L;g+=angular[k+1]*L;b+=angular[k+2]*L;
  }
  const k=((row*layers+h)*width+x)*4;
  out[k]=T.DataUtils.toHalfFloat(r);out[k+1]=T.DataUtils.toHalfFloat(g);
  out[k+2]=T.DataUtils.toHalfFloat(b);out[k+3]=0x3c00;
 }
}
const fragment=`
 uniform sampler2D weights;
 uniform sampler2D illumination;
 void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  int row=p.y/${layers},h=p.y-row*${layers};
  vec3 sum=vec3(0.);
  for(int i=0;i<${bands.length};i++){
   sum+=texelFetch(weights,ivec2(p.x,row*${bands.length}+i),0).rgb
     *texelFetch(illumination,ivec2(i,h),0).r;
  }
  gl_FragColor=vec4(sum,1.);
 }`;

export class DropletLight {
 constructor(renderer){
  this.light=new Float32Array(bands.length*layers);
  if(!renderer?.extensions?.has('EXT_color_buffer_float')){
   this.backend='CPU';
   this.texture=new T.DataTexture(new Uint16Array(width*2*layers*4),width,2*layers,T.RGBAFormat,T.HalfFloatType);
   this.texture.magFilter=this.texture.minFilter=T.LinearFilter;
   return;
  }
  this.backend='WebGL2';
  this.target=new T.WebGLRenderTarget(width,2*layers,{type:T.HalfFloatType,depthBuffer:false});
  this.texture=this.target.texture;
  this.weights=new T.DataTexture(angularKernel(),width,2*bands.length,T.RGBAFormat,T.FloatType);
  this.weights.needsUpdate=true;
  this.beam=new T.DataTexture(this.light,bands.length,layers,T.RedFormat,T.FloatType);
  const material=new T.ShaderMaterial({name:'Incident droplet spectrum',depthTest:false,depthWrite:false,
   uniforms:{weights:{value:this.weights},illumination:{value:this.beam}},
   vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:fragment});
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),material);this.quad.frustumCulled=false;
  this.camera=new T.Camera();
 }
 update(renderer,input){
  irradiance(input,this.light);
  if(!this.target){
   cpuTable(this.light,this.texture.image.data);this.texture.needsUpdate=true;
   return;
  }
  this.beam.needsUpdate=true;
  const previous=renderer.getRenderTarget();
  try{
   renderer.setRenderTarget(this.target);renderer.render(this.quad,this.camera);
  }finally{renderer.setRenderTarget(previous);}
 }
 dispose(){
  if(!this.target){this.texture.dispose();return;}
  this.target.dispose();this.weights.dispose();this.beam.dispose();
  this.quad.geometry.dispose();this.quad.material.dispose();
 }
}

export const dropletLightGLSL=`
 uniform sampler2D incidentBow;
 vec3 dropletBow(float cosine,float fine,float altitudeKm){
  if(cosine>-.48||cosine<-.892)return vec3(0.);
  float t=(degrees(acos(clamp(-cosine,-1.,1.)))-27.)/34.;
  float x=(.5+${width-1}.*clamp(t,0.,1.))/${width}.;
  float y=(.5+${layers-1}.*sqrt(clamp(altitudeKm/${top}.,0.,1.)))/${layers*2}.;
  vec3 color=mix(texture2D(incidentBow,vec2(x,y)).rgb,texture2D(incidentBow,vec2(x,y+.5)).rgb,fine);
  return max(color,vec3(0.))*smoothstep(0.,.07,t)*(1.-smoothstep(.92,1.,t));
 }`;
