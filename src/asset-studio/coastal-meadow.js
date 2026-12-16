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

// Track the fraction of available bed light intercepted by attached algae.
// Suspended sediment already limits photosynthesis. Storm turbidity alone
// must not count as a second loss of leaf area after the film washes off.
// New stretches inherit the untracked meadow's history.
// The transmission range and daylight hours are model parameters.
export function supportedCanopy(eco,key,h,bedLight,transmission){
 const cell=key===null?null:eco.foodPatches.seagrassHealth?.cells[key];
 const previous=cell?.shade??eco.meadowShade;
 const deficit=unit((.49-transmission)/.16);
 const hours=deficit>previous?48:72;
 const shade=previous+(deficit-previous)*-Math.expm1(-h*unit(bedLight)/hours);
 if(cell)cell.shade=shade;
 else if(key===null)eco.meadowShade=shade;
 // Brief shading can draw on stored reserves. Existing excess leaves
 // return to the bed through normal shedding as growth slows.
 return 1-.85*unit((shade-.12)/.55);
}

export function scourMeadow(eco,h,f){
 const scour=Math.max(0,f.waveEnergy-3)/5.5*Math.max(0,(f.windSpeed-14)/22)**2;
 // Mobile mineral fraction of each bottom, separate from organic sediment.
 // Solve lift*(1-suspended) - settling*suspended over this interval.
 const onshore=f.onshoreWindMs/Math.max(.01,f.windSpeed);
 const energy=Math.max(0,f.waveEnergy-1.35);
 let sum=0;
 for(const [i,bed] of habitats.entries()){
  // Shorter fetch in the bay, with offshore winds reversing the lee.
  // Deeper water damps the orbital motion reaching the roots.
  const fetch=bed.bay ? .77-.18*onshore : 1.23+.18*onshore;
  const depth=Math.max(.1,bed.depth+f.tide.effectiveDatumM);
  const stress=fetch*(1.3-.6*bed.retention)*Math.exp(.17*(3-depth));
  const lift=.085*energy*stress*(1-.65*eco.meadowBeds[i]);
  const settling=.095+.085*bed.retention;
  const rate=lift+settling;
  eco.suspendedBed[i]+=(lift/rate-eco.suspendedBed[i])*-Math.expm1(-rate*h);
  eco.meadowBeds[i]*=Math.exp(-h*.052*scour*stress);
  sum+=eco.meadowBeds[i];
 }
 return sum/habitats.length;
}

export function regrowMeadow(eco,h,spread){
 let sum=0;
 for(const [i,bed] of habitats.entries()){
  // Dimmer deep beds spread more slowly. Retention helps fragments settle.
  const rate=spread*Math.exp(-eco.suspendedBed[i]*(.98-eco.cycles.waterTurbidity)*.35*bed.depth)*(1.2-.4*(bed.depth-.5)/3.5)*(.88+.24*bed.retention);
  const gain=-Math.expm1(-h/24*.026*rate);
  eco.meadowBeds[i]+=(1-eco.meadowBeds[i])*gain;
  sum+=eco.meadowBeds[i];
 }
 eco.meadowCover=sum/habitats.length;
}

export function meadowAt(eco,sector,bedY,along,waveFactor){
 return sample(eco,eco.meadowBeds,eco.meadowCover,sector,bedY,along,waveFactor);
}

export function suspensionAt(eco,sector,bedY,along,waveFactor){
 return sample(eco,eco.suspendedBed,undefined,sector,bedY,along,waveFactor);
}

function sample(eco,b,fallback,sector,bedY,along,waveFactor){
 const positionKnown=typeof sector==='string';
 const position=along??(positionKnown?(Number(sector.split(':')[1])+.5)*FAUNA_SECTOR_M:NaN);
 if(!positionKnown||!Number.isFinite(position))return fallback??b.reduce((a,v)=>a+v,0)/b.length;
 const bay=sector.startsWith('bay:');
 // Use the existing alongshore deposition pattern as a retention proxy.
 const r=wrackLoad(eco.seed,position);
 const deep=Number.isFinite(bedY)?unit((-bedY-.5)/3.5):.5;
 const shelter=Number.isFinite(waveFactor)?unit((1-waveFactor)/.35):Number(bay);
 const gulf=mix(mix(b[0],b[1],r),mix(b[2],b[3],r),deep);
 const lagoon=mix(mix(b[4],b[5],r),mix(b[6],b[7],r),deep);
 return mix(gulf,lagoon,shelter);
}
