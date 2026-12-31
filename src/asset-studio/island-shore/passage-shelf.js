import {gulfPassages} from '../gulf-cohorts.js';

// The survey is one of four comparable feeding grounds on a route.
// Each route samples a different offshore forage stream (bottom prey,
// schooling fish, small fry). Daily ration, maintenance and mean lifetime
// away are sensitivity parameters, not estimates of Gulf population size.
const grounds=4;
const rates={
 bluefish:{ration:.072,maintenance:.006,days:460},
 'gulf-flounder':{ration:.058,maintenance:.0047,days:740},
 'cownose-ray':{ration:.06,maintenance:.0048,days:900},
 'spanish-mackerel':{ration:.06,maintenance:.0053,days:365},
 'brief-squid':{ration:.12,maintenance:.009,days:90},
 'gulf-menhaden':{ration:.071,maintenance:.0062,days:495},
 'striped-mullet':{ration:.06,maintenance:.0048,days:950},
 spot:{ration:.06,maintenance:.0048,days:560},
 'atlantic-croaker':{ration:.06,maintenance:.0048,days:650}
};
export const tissueYield=.24;

export function openShelf(id,c){
 const {ration,maintenance,days}=rates[id];
 // An offshore food stream turns over one typical standing stock per
 // ground per quarter. Equate assimilated intake with losses to start
 // the regional history. Legacy saves already have some of it inshore.
 const supply=grounds*gulfPassages[id].typical/90;
 const steady=supply*(tissueYield/(maintenance+1/days)-1/ration);
 const mass=Math.max(0,steady-c.mass);
 c.shelf={mass,supply,opening:mass,imports:c.imports,exports:c.exports,
  food:0,waste:0,respiration:0,deaths:0};
}

export function advanceShelfStock(id,s,h){
 if(!s.mass||!h)return;
 const {ration,maintenance,days}=rates[id];
 // The smaller of encounter effort and incoming food limits intake.
 // Freeze the specific rate over the interval and integrate animal-time
 // so all three fluxes use exactly the same exposure.
 const intake=ration*s.supply/(s.supply+ration*s.mass);
 const growth=tissueYield*intake-maintenance-1/days;
 const dt=h/24;
 const exposure=s.mass*(growth?Math.expm1(growth*dt)/growth:dt);
 const food=exposure*intake,respired=exposure*maintenance,lost=exposure/days;
 s.mass+=tissueYield*food-respired-lost;
 s.food+=food;
 s.waste+=food*(1-tissueYield);
 s.respiration+=respired;
 s.deaths+=lost;
}

export function arrive(c,r,stock){
 // Split the mobile pool by relative feeding opportunity here and on
 // the other grounds. The same search response sets time spent feeding.
 const attraction=1.35*stock/(stock+.35);
 c.mass=c.shelf.mass*attraction/(grounds-1+attraction);
 c.shelf.mass-=c.mass;
 c.stay=r.stay*attraction;
}

export function shelfError(c){
 const s=c.shelf;
 if(!s)return 0;
 const net=(c.exports-s.exports)-(c.imports-s.imports);
 return Math.max(-s.mass,Math.abs(s.opening+net+s.food-s.waste-s.respiration-s.deaths-s.mass),
  Math.abs(s.food*(1-tissueYield)-s.waste));
}
