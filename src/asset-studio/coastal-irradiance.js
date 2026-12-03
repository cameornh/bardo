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
 const direct=clearDirect*(1-intercepted);
 const skylight=clearDiffuse*((1-covered)+covered/(1+.20*tau));
 const scattered=clearDirect*intercepted*.68/(1+.21*tau);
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

// Approximate synodic phase and local sky direction in the studio's east/up/north frame.
// Anchor old saves to the calendar once. Solar lighting edits and the
// annual calendar wrap must never teleport a running orbit.
export function lunarClockHours(c){
 return c.lunarHours??((c.dayOfYear-1)*24+c.solarHour);
}
export function coastalMoon(c,ecoHours=0){
 const rad=Math.PI/180,turn=2*Math.PI;
 const days=(lunarClockHours(c)+ecoHours)/24;
 const phase=((days+4.2)/29.530588%1+1)%1;
 const latitude=c.latitude*rad,decl=23.4*rad*Math.sin(turn*(days+1.5)/27.32166);
 const hourAngle=turn*(days%1-.5-phase);
 const meridian=Math.cos(decl)*Math.cos(hourAngle);
 const y=Math.sin(latitude)*Math.sin(decl)+Math.cos(latitude)*meridian;
 return {moonDirection:[-Math.cos(decl)*Math.sin(hourAngle),y,
  Math.cos(latitude)*Math.sin(decl)-Math.sin(latitude)*meridian],
  illumination:.5-.5*Math.cos(turn*phase),phase};
}

export function surfaceIlluminant(solar,sunColor,lunar,weather){
 const moon=lunar.moonDirection;
 if(solar.elevationDeg>0||moon[1]<=0)return {direction:solar.sunDirection,color:sunColor,lunar:false};
 const twilight=clamp(-solar.elevationDeg/4);
 const flux=.052*twilight*lunar.illumination**1.5*(1-Math.exp(-6*moon[1]))*(1-.7*(weather?.fogDensity??0));
 return {direction:moon,color:[.84*flux,.93*flux,flux],lunar:true};
}
