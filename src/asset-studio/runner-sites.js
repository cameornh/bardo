import {meadowSite} from './submerged-cover.js';
import {randomSequence} from './family.js';
import {REED_TILE} from './wetland.js';

// The same jittered lattice and seed stream serve hand contact, resident
// animals and drawing. No camera distance or thinning enters this survey.
export const SIDE=144, STEP=REED_TILE/SIDE;
export const siteSeed=(land,i,j)=>land.seed^Math.imul(i,0x1f123bb5)^Math.imul(j,0x5f356495);
export function recruit(land,i,j,cell,seed){
 const rng=randomSequence(seed);
 const x=(i+.08+.84*rng())*STEP,z=(j+.08+.84*rng())*STEP;
 const bed=land.height(x,z);
 if(bed>=-.22||bed<=-3.4)return null;
 const habitat=meadowSite(land,x,z,bed);
 if(rng()>=habitat.cover)return null;
 habitat.runnerLength=.38+.26*rng();
 return {x,z,bed,cell,seed:seed^0x6b818ab3,habitat,heights:[]};
}

const ramp=x=>Math.min(1,Math.max(0,x))**2*(3-2*Math.min(1,Math.max(0,x)));
// One expansion and one senescence per leaf cycle, five cycles per year.
// Use this for animal contact and the CPU blade solver alike.
export function leafScale(day,age,biomass){
 const green=ramp(age/.28)*(1-ramp((age-.72)/.28));
 return biomass*(.79+.21*Math.cos((day-221)*.017214))*(.31+.69*green);
}
