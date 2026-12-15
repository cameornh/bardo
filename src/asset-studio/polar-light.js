// Magnetic coordinates in km. The GPU resolves the fine rays. For diffuse
// light, integrate the same folded curtains with their mean filament density
// over the entire upper hemisphere, independent of the view or its exposure.
import {MathUtils} from 'three';
import {shBasis} from '../sh.js';
import {poleward} from './upper-atmosphere.js';

const directions=[];
const count=768;
const bell=x=>Math.exp(-x*x);
const {sin,cos,abs,atan2}=Math;
const {smoothstep}=MathUtils;

// Distance along the field at the 105 km green lower edge. The two folds
// move at different rates. Keep in sync with curtainDistance in upper-sky-glsl.
export function curtainDistance(u,t,i){
 const a=3.7*u+.043*t+i*3.8;
 const b=8.3*u-.059*t+1.3*sin(a)+i*7;
 return i*105+37*sin(a)+22*cos(b)+8*sin(2.8*b+.07*t)+3*sin(33*u+.1*t+2*sin(b));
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
 const coeff=new Float32Array(27);
 for(const {y,east,north,basis} of directions){
  const k=north*Math.sign(latitude)+.18*y,u=atan2(east,abs(k));
  const along=abs(k),range=111*offset;
  let green=0,red=0,violet=0,core=0,veil=0,fence=0;
  if(aurora>0)for(let i=0;i<2;i++){
   const r=range+curtainDistance(u,time,i);
   const q=(r+18.9)*y-105*k+.0000785*r*r*k;
   const h=q*Math.sign(k);
   const strength=aurora*(i?.44:1)*(.63+.28*sin(5*u+.08*time+3*i));
   const base=5*y+7*along;
   const band=bell((h-23*along)/(9*y+36*along))*smoothstep(h,-1.8*base,base);
   // Average out sub-degree rays before projecting the large-scale light.
   green+=strength*.91*(.21*bell(q/base)+.137*band);
   red+=strength*.95*.046*bell((h-87*along)/(16*y+68*along));
   violet+=strength*.5*bell((h+base)/(.62*base));
  }
  if(steve>0){
   const q=(range-402+25.2+5*sin(3.1*(u-.006*time)))*y-205*k;
   core=.955*steve*bell(q/(3.2*y+12*along));
   veil=.955*steve*bell(q/(14*y+35*along));
   fence=.07*steve*bell((q*Math.sign(k)+58*along)/(5*y+25*along));
  }
  // Angular quadrature of linear radiance. Below the horizon contributes zero.
  const w=2*Math.PI/count*smoothstep(y,0,.09);
  const r=w*(.09*green+red+.022*violet+.128*core+.023*veil+.015*fence);
  const g=w*(green+.10*red+.002*violet+.070*core+.007*veil+.112*fence);
  const b=w*(.48*green+.32*red+.029*violet+.148*core+.044*veil+.055*fence);
  for(let j=0;j<9;j++){
   coeff[3*j]+=basis[j]*r;
   coeff[3*j+1]+=basis[j]*g;
   coeff[3*j+2]+=basis[j]*b;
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
    abs(this.aurora-aurora)<.001&&abs(this.steve-steve)<.001)return;
  this.tick=tick;this.offset=offset;this.sign=Math.sign(latitude);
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
