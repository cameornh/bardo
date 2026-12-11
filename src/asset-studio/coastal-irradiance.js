// Horizontal shortwave irradiance (W/m²). A two-stream approximation returns
// part of the intercepted beam to the diffuse sky. These are rendering model
// coefficients, not measured transmissivities for Shell Island.
import {shBasis} from '../sh.js';

const clamp=x=>Math.max(0,Math.min(1,x));
export function partitionDaylight(clearDirect,clearDiffuse,sinElevation,column){
 const f=clamp((column.cover-.08)/.83);
 const covered=f*f*(3-2*f);
 const tau=column.extinction*column.depth*.46;
 const intercepted=covered*(1-Math.exp(-tau/Math.max(.065,sinElevation)));
 // Mean optical depth of the extra ice veil over the unobstructed sky.
 // Its directional pattern is sampled separately by the cloud shadow map.
 const iceLoss=column.remnantIce ? (1-intercepted)*-Math.expm1(-.17*column.remnantIce/Math.max(.13,sinElevation)) : 0;
 const direct=clearDirect*(1-intercepted-iceLoss);
 const skylight=clearDiffuse*((1-covered)+covered/(1+.20*tau));
 const scattered=clearDirect*intercepted*.68/(1+.21*tau)+clearDirect*iceLoss*.62;
 return {direct,diffuse:skylight+scattered,scattered};
}

// Keep the angular sky distribution in SH. Scale its horizontal cosine
// integral to the diffuse budget and mix nearly neutral cloud-scattered light
// into the clear sky chromaticity in proportion to its contribution.
const up=shBasis([0,1,0]);
const luma=[.2126,.7152,.0722];
export function balanceSkylight(sh,solar,nightFill=0){
 const sky=[0,0,0];
 for(let i=0;i<9;i++)for(let k=0;k<3;k++){
  sky[k]+=sh[i*3+k]*up[i]*(i===0?1:i<4?2/3:.25);
 }
 const luminance=sky.reduce((v,x,k)=>v+luma[k]*x,0);
 const neutral=[.96,1.003,1.085];
 const scatter=solar.cloudDiffuseWm2/Math.max(.001,solar.diffuseWm2);
 const target=solar.diffuseWm2/900+nightFill;
 for(let k=0;k<3;k++){
  const chroma=sky[k]/Math.max(.001,luminance);
  const scale=target*(chroma*(1-scatter)+neutral[k]*scatter)/Math.max(.001,sky[k]);
  for(let i=0;i<9;i++)sh[i*3+k]*=scale;
 }
}

export {coastalMoon,lunarClockHours} from './coastal-astronomy.js';

export function surfaceIlluminant(solar,sunColor,lunar,weather){
 const moon=lunar.moonDirection;
 if(solar.elevationDeg>0||moon[1]<=0)return {direction:solar.sunDirection,color:sunColor,lunar:false};
 const twilight=clamp(-solar.elevationDeg/4);
 const flux=.052*twilight*lunar.illumination**1.5*(1-Math.exp(-6*moon[1]))*(1-.7*(weather?.fogDensity??0));
 return {direction:moon,color:[.84*flux,.93*flux,flux],lunar:true};
}
