// Magnetic coordinates in km. The GPU resolves the fine rays. For diffuse
// light, integrate the same folded curtains with their mean filament density
// over the entire upper hemisphere, independent of the view or its exposure.
import {MathUtils,Vector4} from 'three';
import {shBasis} from '../sh.js';
import {poleward} from './upper-atmosphere.js';

const directions=[];
const count=1024;
const bell=x=>Math.exp(-x*x);
const {sin,cos,abs,atan2}=Math;
const {smoothstep}=MathUtils;

// Each sheet supplies three vec4s to both the sky and diffuse integration.
// Geometry in km, cross-field slope and relative intensity. Width, fold
// scale, phase and ray contrast. Spectrum and fraction of thermal emission.
// Keep the independent subauroral trigger, but run its narrow mauve sheet
// and green pickets through the same projection, folds and vertical profile.
export const sheetCount=5;
// A local shear travels along the equatorward part of the oval, rolling
// the foot of a curtain while the fine rays keep their field alignment.
export function polarShear(space,time,out=new Vector4()){
 const {phase=0,kp=5,flow=.32,offset}=space;
 const drift=phase+.25*kp+1.35*flow+.011*time;
 return out.set(90*sin(drift),111*offset+12+19*sin(.038*time),
  49+38*flow+9*cos(drift*1.65),
  (1.4+flow)*smoothstep(kp,1,5)*(.68+.49*cos(time*.031+phase-2)));
}
export function polarSheets(space,out=new Float32Array(sheetCount*12)){
 const {kp=5,flow=.32,offset,phase=0}=space;
 const active=smoothstep(kp,1,8),storm=smoothstep(kp,5.5,9);
 const far=smoothstep(offset,1,5),soft=far*(1-.55*flow);
 const fold=(.36+.55*active+.63*flow)*(1-.66*soft);
 const rays=(.25+.46*active+.4*flow)*(1-.7*soft);
 const red=.16+.64*soft+.96*storm;
 const violet=.22+.58*flow+.18*active;
 const twist=phase+.25*kp+1.35*flow;
 function sheet(i,base,range,slope,gain,width,bend,phi,contrast,rose,blue,cyan,thermal=0){
  const n=i*12;
  out[n]=base;out[n+1]=range;out[n+2]=slope;out[n+3]=gain;
  out[n+4]=width;out[n+5]=bend;out[n+6]=phi;out[n+7]=contrast;
  out[n+8]=rose;out[n+9]=blue;out[n+10]=cyan;out[n+11]=thermal;
 }
 sheet(0,104,0,.19,1,6+16*soft,fold,twist,rays,red,violet,.28+.29*flow);
 sheet(1,111,87+48*flow,-.38,.58+.32*flow,10+23*soft,.87*fold,twist+3.9,.77*rays,red*1.2,.6*violet,.24);
 sheet(2,99,286,.45,.42+.34*active,18+20*soft,1.65*fold,twist+8.8,.44*rays,red*.78,.25*violet,.14);
 sheet(3,115,-63-32*flow,-.57,.17+.55*flow,5+12*soft,.67*fold,twist+13.2,1.16*rays,red*.94,1.3*violet,.63);
 sheet(4,201,-405,.08,1,4,.115,twist+21,.08,.09,1,.52,1);
 return out;
}

// Angle around the field line in radians. The phase shear bunches folds
// together and opens long, quieter stretches between them.
export function curtainDistance(u,t,phase){
 const a=3.1*u+.036*t+phase;
 const b=7.6*u-.047*t+1.7*sin(a)+phase*1.81;
 return 52*sin(a)+24*cos(b)+7*sin(2.45*b+.065*t)+2.8*sin(32*u+.11*t+2*sin(b));
}

export function polarIrradiance(space,time){
 const {aurora,steve,offset,latitude}=space;
 if(aurora+steve<.0001)return null;
 if(!directions.length)for(let i=0;i<count;i++){
  const y=(i+.5)/count,r=Math.sqrt(1-y*y),a=i*2.39996323;
  const x=r*cos(a),z=r*sin(a);
  directions.push({y,east:z*poleward.x-x*poleward.z,north:x*poleward.x+z*poleward.z,
   basis:shBasis([x,y,z]).slice(0,9)});
 }
 const coeff=new Float32Array(27),s=polarSheets(space),shear=polarShear(space,time);
 for(const {y,east,north,basis} of directions){
  // Blend from field azimuth to position on the emission layer near
  // magnetic zenith, where angular coordinates alone are singular.
  const field=north*Math.sign(latitude)+.18*y;
  const dx=east*105-shear.x*y,dz=field*105-shear.y*y;
  const spin=shear.w*Math.exp(-(dx*dx+dz*dz)/(shear.z**2*y*y+.000001));
  const c=cos(spin),sn=sin(spin);
  const ex=east+((c-1)*dx-sn*dz)/105,nz=field+(sn*dx+(c-1)*dz)/105;
  const u=atan2(ex,Math.sqrt(nz*nz+.17*y*y+.0001));
  let red=0,green=0,blue=0;
  for(let i=0;i<s.length;i+=12){
   const thermal=s[i+11],level=thermal?steve:aurora;
   if(!level)continue;
   const base=s[i],k=nz+ex*s[i+2],along=abs(k),phi=s[i+6];
   const r=111*offset+s[i+1]+s[i+5]*curtainDistance(u,time,phi);
   const q=(r+.18*base)*y-(base-.0000785*r*r)*k;
   const h=q*k/Math.sqrt(k*k+.0004);
   const patch=.5+.31*sin(4.2*u+phi+.043*time)+.19*cos(8.7*u-1.2*phi-.033*time);
   const strength=level*s[i+3]*(.11+1.22*patch*patch+.42*thermal);
   const width=s[i+4]*y+(8+5*thermal)*along;
   const hem=bell(q/width);
   const tail=bell((q-31*k)/(1.55*width+33*along))*smoothstep(h,-width,width);
   const high=bell((q-108*k)/(2.8*width+61*along));
   const mist=bell(q/(3.6*width+27*along));
   // Fine filaments and pickets average out over the solid angle of a
   // diffuse sample. Keep distinct oxygen and violet upper emission.
   const g=(1-thermal)*(.215*hem+.161*tail+.028*mist);
   const a=s[i+8]*.128*high,v=s[i+9]*.063*high;
   const core=thermal*(.16*hem+.04*mist);
   const fence=thermal*.011*bell((q+58*k)/(6*y+23*along));
   red+=strength*(.105*g+a+.68*v+.87*core+.13*fence);
   green+=strength*(g+.037*a+.08*v+.48*core+fence);
   blue+=strength*(s[i+10]*g+.096*a+v+core+.48*fence);
  }
  const w=2*Math.PI/count*smoothstep(y,0,.09);
  for(let j=0;j<9;j++){
   const factor=w*basis[j];
   coeff[3*j]+=factor*red;
   coeff[3*j+1]+=factor*green;
   coeff[3*j+2]+=factor*blue;
  }
 }
 return coeff;
}

export class PolarLighting{
 update(space,time,night,cover,fog,rain){
  const {aurora,steve,offset,latitude}=space;
  this.transmission=night*(1-.94*Math.min(1,cover)**2)*Math.exp(-2*fog-1.6*rain);
  if(!this.transmission||aurora+steve<.0001){this.sh=null;return;}
  // Slowly drifting folds only need new diffuse samples a few times a second.
  const tick=Math.floor(time*4);
  if(this.sh&&tick===this.tick&&abs(this.offset-offset)<.001&&this.sign===Math.sign(latitude)&&
    abs(this.phase-space.phase)<.001&&abs(this.kp-space.kp)<.001&&abs(this.flow-space.flow)<.001&&
    abs(this.aurora-aurora)<.001&&abs(this.steve-steve)<.001)return;
  this.tick=tick;this.offset=offset;this.sign=Math.sign(latitude);
  this.phase=space.phase;this.kp=space.kp;this.flow=space.flow;
  this.aurora=aurora;this.steve=steve;
  this.sh=polarIrradiance(space,tick/4);
 }
 addTo(env){
  if(!this.sh)return;
  // Match the exposure of the dark-adapted sky to the surface shader.
  const gain=2.35*this.transmission;
  for(let i=0;i<9;i++){
   env[i].x+=this.sh[3*i]*gain;
   env[i].y+=this.sh[3*i+1]*gain;
   env[i].z+=this.sh[3*i+2]*gain;
  }
 }
}
