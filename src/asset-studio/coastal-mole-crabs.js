import {crabRates} from './coastal-crab-budget.js';

// Normalized biomass per accelerated shore hour. Both plankton pools
// support tissue growth. Rejected material settles back onto the bed.

export const moleYield=.55,moleFeedingCost=.15;

// The narrow swash zone intercepts only a fraction of regional suspended sediment.
export const swashClearing=.72*.08;

export function moleCrabRates(N,temperature,meals,catches){
 return crabRates('moleCrabs',N,temperature,meals,catches,moleYield,moleFeedingCost,.008,.075);
}
