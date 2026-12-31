// Open Gulf boundary. Mass uses the same normalized units as regional prey.
// Passage durations and fluxes are simulation parameters, not census estimates.
export const passages={
 'cownose-ray':{prey:'bayScallops',start:72,end:311,temp:18,stay:156,gap:95,size:.065,typical:.8/3,
  // Gulf adults search sand as well as shell beds. These are encounter
  // coefficients in model stock units, not stomach-content percentages.
  benthos:{prey:'sandAmphipods',typical:.08,effort:.62}},
 'spanish-mackerel':{prey:'baitfish',start:64,end:324,temp:21,stay:126,gap:138,size:.045,typical:.25}
};

export function bottomFood(eco,route){
 const food=route.benthos;
 return food&&eco?.barrierWildlife&&eco.resources?.[food.prey]!=null?food:null;
}
// A mixed ration can also sample particles carried by the same water.
export const secondaryFood=(eco,r)=>r.suspension??bottomFood(eco,r);
export const gulfPassages={
 ...passages,
 bluefish:{prey:'baitfish',start:71,end:288,temp:17,stay:172,gap:44,size:.025,typical:.19,
  pursuit:{length:.31,gape:.38}},
 'gulf-flounder':{prey:'baitfish',start:54,end:309,temp:16,stay:264,gap:60,size:.013,typical:.21,
  ambush:{length:.32,gape:.36}},
 'brief-squid':{prey:'baitfish',start:65,end:330,temp:17,stay:80,gap:42,size:.016,typical:.25},
 'gulf-menhaden':{prey:'phytoplankton',start:57,end:319,temp:16,stay:260,gap:52,size:.011,typical:.21,
  suspension:{prey:'plankton',typical:.39,effort:.46}},
 'striped-mullet':{prey:'bedDiatoms',start:43,end:321,temp:14,stay:340,gap:48,size:.019,typical:.25,
  grazing:{reach:.021},benthos:{prey:'sedimentFood',typical:2,effort:.34}},
 spot:{prey:'clamWorms',start:96,end:310,temp:17,stay:183,gap:58,size:.0045,typical:.018,
  probing:{length:.18,reach:.048,depth:.018},benthos:{prey:'sandAmphipods',typical:.038,effort:.55,depth:.007}},
 'atlantic-croaker':{prey:'clamWorms',start:74,end:302,temp:16,stay:167,gap:54,size:.008,typical:.018,
  probing:{length:.235,reach:.058,depth:.018},benthos:{prey:'sandAmphipods',typical:.038,effort:.39,depth:.007}}
};

// The feeding tube reaches a fraction of body length below the bed.
// Unresolved prey depths have an exponential distribution. Visible prey
// use their actual depth and the remaining reach from the moving jaw.
export function accessiblePrey(route,food){
 const p=route.probing;
 return p?-Math.expm1(-p.length*p.reach/(food.depth??p.depth)):1;
}

// Shares are multiples of the average 48 m stretch, not extra animals.
// Only resolved neighbours exchange. Coarsened shares return to the pool.
export function schoolShare(c,key){
 if(!c?.mass || (key && !key.startsWith('gulf:')))return 0;
 return c.schools?.[key]??c.remainder??1;
}
