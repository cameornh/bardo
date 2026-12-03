import {wrackLoad} from './coastal-detritus.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';

// Eight equal-area habitat classes span the two coasts, shallow/deep beds
// and flushing/retentive bottoms. Interpolate their histories at the bed,
// so even an unvisited stretch experiences every storm in order. These
// fractions describe rooting space. Blades are counted in the marine budget.
const habitats=Array.from({length:8},(_,i)=>({
 bay:i>=4,depth:i&2?4:.5,retention:i&1
}));
const unit=x=>Math.min(1,Math.max(0,x));
const mix=(a,b,t)=>a+(b-a)*t;
export const initialMeadow=(cover=1)=>habitats.map(()=>cover);

export function scourMeadow(eco,h,f){
 const scour=Math.max(0,f.waveEnergy-3)/5.5*Math.max(0,(f.windSpeed-14)/22)**2;
 if(!scour)return eco.meadowCover;
 const onshore=f.onshoreWindMs/f.windSpeed;
 let sum=0;
 for(const [i,bed] of habitats.entries()){
  // Shorter fetch in the bay, with offshore winds reversing the lee.
  // Deeper water damps the orbital motion reaching the roots.
  const fetch=bed.bay ? .77-.18*onshore : 1.23+.18*onshore;
  const depth=Math.max(.1,bed.depth+f.tide.effectiveDatumM);
  const stress=fetch*(1.3-.6*bed.retention)*Math.exp(.17*(3-depth));
  eco.meadowBeds[i]*=Math.exp(-h*.052*scour*stress);
  sum+=eco.meadowBeds[i];
 }
 return sum/habitats.length;
}

export function regrowMeadow(eco,h,spread){
 let sum=0;
 for(const [i,bed] of habitats.entries()){
  // Dimmer deep beds spread more slowly. Retention helps fragments settle.
  const rate=spread*(1.2-.4*(bed.depth-.5)/3.5)*(.88+.24*bed.retention);
  const gain=-Math.expm1(-h/24*.026*rate);
  eco.meadowBeds[i]+=(1-eco.meadowBeds[i])*gain;
  sum+=eco.meadowBeds[i];
 }
 eco.meadowCover=sum/habitats.length;
}

export function meadowAt(eco,sector,bedY,along,waveFactor){
 if(typeof sector!=='string'||!eco.meadowBeds||eco.meadowCover===1)return eco.meadowCover;
 const bay=sector.startsWith('bay:');
 const position=along??(Number(sector.split(':')[1])+.5)*FAUNA_SECTOR_M;
 if(!Number.isFinite(position))return eco.meadowCover;
 // Use the existing alongshore deposition pattern as a retention proxy.
 const r=wrackLoad(eco.seed,position);
 const deep=Number.isFinite(bedY)?unit((-bedY-.5)/3.5):.5;
 const shelter=Number.isFinite(waveFactor)?unit((1-waveFactor)/.35):Number(bay);
 const b=eco.meadowBeds;
 const gulf=mix(mix(b[0],b[1],r),mix(b[2],b[3],r),deep);
 const lagoon=mix(mix(b[4],b[5],r),mix(b[6],b[7],r),deep);
 return mix(gulf,lagoon,shelter);
}
