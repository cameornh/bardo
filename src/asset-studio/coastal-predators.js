// Relative diet weights, prey length limits and patrol distances are simulation
// parameters. Length is in metres in the simulation and cm in the asset library.
export const predators = {
 'red-drum': {
  id:'red-drum', guild:'redDrum', commonName:'Red Drum', scientific:'Sciaenops ocellatus',
  scaleRangeCm:[38,68], width:.17, height:.27, color:[.46,.19,.085], accent:[.75,.57,.39],
  diet:{swimmingCrabs:.34,seagrassShrimp:.28,moleCrabs:.13,baitfish:.25},
  gape:.27, reach:3.5, patrol:12, winter:6, tidal:10, cruise:.42, lifespan:10950
 },
 'spotted-seatrout': {
  id:'spotted-seatrout', guild:'spottedSeatrout', commonName:'Spotted Seatrout', scientific:'Cynoscion nebulosus',
  scaleRangeCm:[30,55], width:.13, height:.21, color:[.14,.23,.21], accent:[.6,.68,.7],
  diet:{baitfish:.52,surfFish:.03,pinfish:.22,seagrassShrimp:.23},
  gape:.36, reach:5, patrol:16, winter:13, tidal:4, cruise:.61, lifespan:3650
 },
 'southern-flounder': {
  id:'southern-flounder', guild:'southernFlounder', commonName:'Southern Flounder', scientific:'Paralichthys lethostigma',
  scaleRangeCm:[27,48], width:.45, height:.083, color:[.21,.165,.087], accent:[.43,.36,.23],
  diet:{baitfish:.37,surfFish:.03,pinfish:.26,seagrassShrimp:.34},
  gape:.39, reach:1.65, patrol:11, winter:21, tidal:7, cruise:.22, lifespan:2555
 }
};
export const hunterSpecies = Object.values(predators).map(profile=>({
 ...profile, group:'Inshore Predator', perSector:1, baseCount:5, medium:'submerged'
}));

export function fitsGape(a,p,profile=predators[a.speciesId]){
 const span=Math.max(p.len??0,p.width??0)*(p.sizeScale??1);
 return span<=profile.gape*a.len*(a.sizeScale??1);
}

export function finishCapture(predator,prey,energyGain,time,foodClass=prey.guild){
 predator.digestUntil=time+2+energyGain*12;
 if(predators[predator.speciesId]){
  predator.lastCatchGuild=foodClass;
  predator.lastCatchTime=time;
 }
 prey.alive=false;
 prey.visibility=0;
 prey.deathCause='predation';
 predator.satiation=Math.min(1,(predator.satiation??.4)+energyGain);
 predator.energy=Math.min(1,predator.energy+energyGain*.35);
 predator.feedTimer=1.05;
 predator.captures=(predator.captures||0)+1;
}

export function patrolDistance(profile, day, tide, nurseryD, juvenile) {
 const winter=.5+.5*Math.cos((day-10)*2*Math.PI/365.25);
 const offshore=profile.patrol+profile.winter*winter-profile.tidal*Math.max(-.6,Math.min(.6,tide));
 return juvenile ? Math.min(-5,nurseryD+tide*2) : -offshore;
}
