// Fine, sheltered sediment is inferred from retained organics and low
// mobility. Salt and saturation are fractions, not concentrations in ppt.
const sat=x=>Math.max(0,Math.min(1,x));
export function marshShare({salinity,moisture,organicMatter,sandMobility,windExposure}){
 const mud=sat(organicMatter/.51)*sat(1-sandMobility*4)*sat((.90-windExposure)/.53);
 return .87*mud*sat((moisture-.40)/.42)*sat((salinity-.13)/.2)*sat((1.04-salinity)/.24);
}

// One draw per burrow, shared carrying capacity. A live colony keeps
// its species allocation through weather, changes of tide and reloads.
export function bankFiddler(land,x,z,sex,size,roll,prior){
 const h=land.height(x,z);
 const marsh=prior??(roll<marshShare(land.environment(x,z,h)));
 if(!marsh)return;
 const width=(sex==='M'?.016:.012)+size*(sex==='M'?.014:.009);
 return {speciesId:'gulf-marsh-fiddler',commonName:'Gulf marsh fiddler crab',scientific:'Minuca longisignalis',
  width,height:width*.49,len:width*(sex==='M'?.66:.74),burrowRadius:width*.85,
  color:[.135+.06*size,.15+.045*size,.132],accent:[.87,.54+.19*size,.25+.22*size]};
}
