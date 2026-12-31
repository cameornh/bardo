import {wrackHunter} from './wrack-hunter.js';
import {earwigFrame} from './hopper-frame.js';
import {earwigShape,earwigPose} from './earwig-form.js';

const sat=x=>Math.min(1,Math.max(0,x));

// A thin dry husk offers little cover. Newly stranded leaves need
// time for fly eggs to accumulate, while flooded edges exclude walkers.
export function earwigFit(age,moisture){
 return sat(4.6*age)*sat(3.2*(1-age))*sat((moisture-.047)*9)*sat((.71-moisture)*4);
}

export const {sites:earwigSites,step:stepEarwigs,draw:drawEarwigs}=wrackHunter({
 kind:'beach-earwig',commonName:'Beach earwig',scientific:'Anisolabis maritima',
 prefix:'earwig',group:'earwigs',fit:earwigFit,limit:16,minSize:.016,variation:.010,
 pace:2.55,reach:.362,traits:rng=>({curved:rng()<.5}),body:earwigFrame,pose:earwigPose,shape:earwigShape
});
