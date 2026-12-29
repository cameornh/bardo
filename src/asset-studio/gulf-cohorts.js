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
export const gulfPassages={
 ...passages,
 'brief-squid':{prey:'baitfish',start:65,end:330,temp:17,stay:80,gap:42,size:.016,typical:.25}
};

// Shares are multiples of the average 48 m stretch, not extra animals.
// Only resolved neighbours exchange. Coarsened shares return to the pool.
export function schoolShare(c,key){
 if(!c?.mass || (key && !key.startsWith('gulf:')))return 0;
 return c.schools?.[key]??c.remainder??1;
}
