import * as T from 'three';
import {Illumination} from 'astronomy-engine';
import stars from '../sand-lab/bright-stars.json' with {type:'json'};
import {starColor} from '../sand-lab/night-sky-model.js';
import {STAR_COVARIANCE_GLSL} from '../sand-lab/star-gaussians.js';
import {equatorial,skyDate,skyFrame,lunarClockHours} from './coastal-astronomy.js';
import {cloudSkyGLSL} from './coastal-clouds.js';

const planets={Mercury:.7,Venus:.48,Mars:1.36,Jupiter:.82,Saturn:1.04,Uranus:.04,Neptune:-.22};
export const planetNames=Object.freeze(Object.keys(planets));
export function starVector(ra,dec){
 const a=ra*Math.PI/180,b=dec*Math.PI/180;
 return [Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)];
}
// J2000 galactic north and centre. The diffuse component is a model of
// unresolved light, with a broad bulge and extinction along the dust lane.
export const galaxyGLSL=`
 uniform mat3 equatorToSky;
 float galacticDust(vec3 p){
  vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(skyNoise(p.xy+i.z*vec2(71.,53.)),skyNoise(p.xy+(i.z+1.)*vec2(71.,53.)),f.z);
 }
 vec3 galaxy(vec3 d){
  float darkness=moonParams.w*(1.-smoothstep(.01,.43,moonParams.x*smoothstep(-.02,.45,moonDir.y)));
  if(darkness<.001||d.y<.01)return vec3(0.);
  vec3 p=transpose(equatorToSky)*d;
  float b=dot(p,vec3(-.867666,-.198076,.455984));
  if(abs(b)>.62)return vec3(0.);
  float core=max(0.,dot(p,vec3(-.054876,-.873437,-.483835)));
  float dust=galacticDust(p*14.)*.56+galacticDust(p*39.)*.29+galacticDust(p*113.)*.15;
  float lane=b+.09*(dust-.5);
  float disk=exp(-abs(b)*10.)*(.55+.7*dust);
  float bulge=pow(core,12.)*exp(-b*b*23.);
  vec3 glow=vec3(.011,.015,.023)*disk+vec3(.038,.031,.026)*bulge;
  return glow*darkness*smoothstep(.015,.4,d.y)*(1.-smoothstep(.4,.62,abs(b)))
    *(1.-.8*exp(-lane*lane*540.)*smoothstep(.24,.65,dust));
 }`;

const vertexShader=`
 attribute vec3 equatorial, hue;
 attribute float magnitude;
 uniform mat3 equatorToSky;
 uniform vec2 pixels;
 uniform float seconds,night,planet;
 uniform vec3 moonDir;
 uniform vec4 moonParams;
 varying vec2 q;
 varying vec3 light,dir;
 ${STAR_COVARIANCE_GLSL}
 void main(){
  dir=equatorToSky*equatorial;
  vec3 d=mat3(viewMatrix)*dir;
  if(d.z>=-.01||dir.y<=0.||dot(dir,moonDir)>.99955){
   gl_Position=vec4(2.,2.,2.,1.);return;
  }
  float air=1./(dir.y+.025);
  float glare=moonParams.x*smoothstep(0.,.45,moonDir.y)*(.95+2.5*pow(max(0.,dot(dir,moonDir)),10.));
  float mag=magnitude+.19*max(0.,air-1.)+glare+5.*(1.-night);
  float vis=1.-smoothstep(5.6,6.95,mag);
  float seed=dot(equatorial,vec3(294.3,513.7,806.1));
  float t=seconds*(1.+.35*sin(seed));
  float scint=(1.-.97*planet)*(.06+.16*smoothstep(1.,6.,air))*(.65+.35*smoothstep(1.,5.,mag));
  float pulse=scint*(sin(8.4*t+seed)*.56+sin(15.1*t+2.7*seed)*.29+sin(24.4*t+seed*.6)*.15);
  vec2 focal=.5*pixels*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  vec3 cov=starCovariance(d,focal);
  float a=sqrt(cov.x),b=cov.y/a,c=sqrt(max(.000001,cov.z-b*b));
  q=position.xy*7.;
  vec2 offset=vec2(a*q.x,b*q.x+c*q.y)*(1.+.86*(1.-smoothstep(-1.,5.,mag))+.42*pulse);
  #ifdef PLANET_RADIUS
   offset*=PLANET_RADIUS;
  #endif
  vec4 clip=projectionMatrix*vec4(d,0.);
  clip.xy+=offset*2./pixels*clip.w;
  #ifdef ISLAND_BACKGROUND
   clip.z=clip.w;
  #else
   clip.z=.9999*clip.w;
  #endif
  gl_Position=clip;
  light=mix(vec3(1.),hue,.62)*vis*night*(1.+pulse)*min(2.,.058*exp2(.68*(5.-mag)));
  #ifdef CHROMATIC_SCINTILLATION
   float colorPulse=scint*smoothstep(1.5,7.,air)*(sin(11.7*t+seed)+.47*sin(18.8*t-seed));
   light*=vec3(1.+colorPulse,1.,1.-colorPulse);
  #endif
 }`;
const fragmentShader=`
 varying vec2 q;
 varying vec3 light,dir;
 ${cloudSkyGLSL}
 void main(){
  gl_FragColor=vec4(light*exp(-.5*dot(q,q))*cloudSky(normalize(dir)).a,0.);
  #include <colorspace_fragment>
 }`;

function points(count,u,planet){
 const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry());
 g.instanceCount=count;
 for(const key of ['equatorial','hue','magnitude']){
  const size=key==='magnitude'?1:3;
  g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(count*size),size));
 }
 const m=new T.ShaderMaterial({uniforms:{...u,planet:{value:planet}},vertexShader,fragmentShader,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,depthTest:false,depthWrite:false});
 const mesh=new T.Mesh(g,m);
 mesh.frustumCulled=false;mesh.renderOrder=-999;
 mesh.onBeforeRender=renderer=>{
  const target=renderer.getRenderTarget();
  if(target)u.pixels.value.set(target.width,target.height);
  else renderer.getDrawingBufferSize(u.pixels.value);
 };
 return mesh;
}
export class CoastalStars{
 constructor(sky,u,chromatic=false,trackPlanets=false){
  this.u={...u,pixels:{value:new T.Vector2()},night:{value:0},seconds:{value:0}};
  this.stars=points(stars.length,this.u,0);
  if(chromatic)this.stars.material.defines={CHROMATIC_SCINTILLATION:1};
  this.planets=points(Object.keys(planets).length,this.u,1);
  this.trackPlanets=trackPlanets;
  if(trackPlanets)this.planets.material.defines={PLANET_RADIUS:'1.18'};
  const a=this.stars.geometry.attributes;
  stars.forEach(([ra,dec,mag,bv],i)=>{
   a.equatorial.setXYZ(i,...starVector(ra,dec));a.hue.setXYZ(i,...starColor(bv));a.magnitude.setX(i,mag);
  });
  sky.add(this.stars,this.planets);
 }
 update(c,atmosphere){
  const u=this.u;
  // The studio clamps the below-horizon light vector. Use true solar depression.
  u.moonParams.value.w=T.MathUtils.smoothstep(-atmosphere.solar.elevationDeg,8,18);
  u.night.value=atmosphere.nightVis*T.MathUtils.smoothstep(-atmosphere.solar.elevationDeg,2,13);
  this.stars.visible=this.planets.visible=u.night.value>.001;
  if(!this.stars.visible&&!this.trackPlanets)return;
  const hours=lunarClockHours(c);
  // Manual lighting edits may move the Sun independently of the Moon.
  const spin=c.solarHour-hours%24;
  if(hours===this.hours&&spin===this.spin&&c.latitude===this.latitude)return;
  this.hours=hours;this.spin=spin;this.latitude=c.latitude;
  const date=skyDate(hours),{matrix,observer}=skyFrame(date,c.latitude,spin);
  u.equatorToSky.value.fromArray(matrix);
  const a=this.planets.geometry.attributes;
  Object.entries(planets).forEach(([name,bv],i)=>{
   a.equatorial.setXYZ(i,...equatorial(name,date,observer));
   a.hue.setXYZ(i,...starColor(bv));a.magnitude.setX(i,Illumination(name,date).mag);
  });
  for(const attr of [a.equatorial,a.hue,a.magnitude])attr.needsUpdate=true;
 }
 // Read exactly the direction used for drawing, including any manual clock offset.
 planetAt(name){
  const i=planetNames.indexOf(name);
  if(i<0||this.hours===undefined)return null;
  const a=this.planets.geometry.attributes;
  const direction=new T.Vector3().fromBufferAttribute(a.equatorial,i).applyMatrix3(this.u.equatorToSky.value).normalize();
  const elevation=T.MathUtils.radToDeg(Math.asin(direction.y)),magnitude=a.magnitude.getX(i);
  const moon=this.u.moonDir.value,cosine=direction.dot(moon);
  const glare=this.u.moonParams.value.x*T.MathUtils.smoothstep(moon.y,0,.45)*(.95+2.5*Math.max(0,cosine)**10);
  const apparent=magnitude+.19*Math.max(0,1/(Math.max(0,direction.y)+.025)-1)+glare+5*(1-this.u.night.value);
  const status=elevation<=0?'below horizon':!this.planets.visible?'daylight':cosine>.99955?'behind Moon':
   apparent>=6.95?'too faint':apparent>4?'very faint':'above horizon';
  return {direction,elevation,magnitude,status};
 }
 dispose(){
  for(const mesh of [this.stars,this.planets]){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();}
 }
}
