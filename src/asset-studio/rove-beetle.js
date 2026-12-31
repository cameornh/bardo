import {wrackHunter} from './wrack-hunter.js';
import {roveFrame} from './hopper-frame.js';
import {roveShape,rovePose} from './rove-form.js';

const sat=x=>Math.max(0,Math.min(1,x));

// Larval forage develops as stranded weed ages. Small beetles search
// damp folds and lose access as the strand dries out or floods.
export function roveFit(age,moisture){
 return sat(5*age)*sat(2.7*(1-age))*sat((moisture-.09)*7)*sat((.84-moisture)*4);
}

export const {sites:roveSites,step:stepRoves,draw:drawRoves}=wrackHunter({
 kind:'rove-beetle',commonName:'Rove beetle',scientific:'Cafius bistriatus',
 prefix:'rove',group:'roveBeetles',fit:roveFit,limit:16,minSize:.0055,variation:.0022,
 pace:3.16,reach:.464,traits:()=>({}),body:roveFrame,pose:rovePose,shape:roveShape
});
