// Joined lobes retain a cross-section at both anatomical endpoints. Limit the
// overlap by chord width so slender toes and antennae keep their lengths.
export function jointExtent(halfLength, radius) {
 return 1 + Math.min(.29, .56 * radius / Math.max(.00001, halfLength));
}

// Length, width and height in metres for animals anchored to a site.
// For a long flexible body the last entry is the span of a folded torso.
const sites={
 mice:[.09,.035,.041],spiders:[.027,.017,.009],snakes:[1.1,.026,.028,.29],bees:[.013,.005,.0055],'mining-bee':[.0107,.00375,.00355],'southeastern-blueberry-bee':[.0155,.0056,.0057],'american-sand-wasp':[.018,.0052,.0052],'sweat-bee':[.008,.0027,.0028],'eastern-pondhawk':[.041,.0049,.0058],'water-strider':[.011,.00165,.00143],backswimmer:[.014,.0045,.00386],'common-buckeye':[.021,.0038,.0044],
 'gulf-fritillary':[.025,.0036,.004],'saltmarsh-moth':[.019,.0047,.005],
 'coffee-bean-snail':[.012,.00552,.00672],'saltmarsh-isopod':[.016,.00224,.00256],
 'diving-beetle':[.024,.012,.0072],'giant-water-bug':[.045,.0198,.0081],
 'wrack-springtail':[.0027,.00072,.00059],'carrion-beetle':[.016,.0095,.0049],
 'rove-beetle':[.0066,.00136,.001],'beach-earwig':[.021,.00378,.00256],'wrack-isopod':[.012,.0056,.0036],'beach-darkling-beetle':[.0064,.00342,.0024],'seaside-grasshopper':[.035,.008,.010],'american-bird-grasshopper':[.048,.010,.012],'sand-field-cricket':[.021,.009,.009],'marsh-conehead':[.039,.009,.012]
};

// Visitors carry a radius or half-length. These are equivalent body axes
// per unit size, excluding thin fins, arms, tails and trailing filaments.
const visitors={
 bluefish:[2,.244,.424],'gulf-menhaden':[2,.248,.576],'scaled-sardine':[2,.21,.492],'striped-mullet':[2,.28,.38],spot:[2,.267,.59],'gulf-flounder':[2,.893,.157],'atlantic-croaker':[2,.246,.49],'cownose-ray':[.91,1.94,.191],'spanish-mackerel':[2,.22,.34],'brief-squid':[1.64,.44,.40],
 'moon-jelly':[1.92,1.92,.34],'sea-nettle':[1.92,1.92,.64],'portuguese-man-o-war':[1.96,.63,.64]
};

export const insectScale=a=>(a.adult===false?.62:1)*(.96+.04*(a.voice??1));
// Nominal locomotor length. Swimming strokes use span even for a flat disc.
export const bodyLength=a=>a.len??(a.size==null?sites[a.kind]?.[0]??.023:a.kind&&!visitors[a.speciesId]?a.size:2*a.size);

// A conservative search radius only. Actual contact still uses posed parts.
export function contactReach(a){
 return Math.max(a.skate?1.54*bodyLength(a)*(a.sizeScale??1):0,a.stride?.extent??0,a.bell?.extent??0,1.5*(a.hermit?.home?.len??0),
  Math.max(bodyLength(a)*1.2,a.width??0,a.kind?0:a.height??0,a.wingSpan??0)*(a.sizeScale??1));
}

export function dimensions(a,folded=false){
 const length=bodyLength(a),scale=a.sizeScale??1;
 if(a.len!=null)return {l:length*scale,w:(a.width??.35*length)*scale,h:(a.height??.3*length)*scale};
 const site=sites[a.kind];
 if(site){
  // Site height can be a flower stalk. Only a measured body height counts.
  const k=scale*(a.size??site[0])/site[0]*(a.voice!=null?insectScale(a):1);
  return {l:k*(folded&&site[3]||site[0]),w:k*site[1],h:k*site[2]};
 }
 const shape=visitors[a.speciesId];
 const k=scale*a.size;
 if(shape)return {l:k*shape[0],w:k*shape[1],h:k*shape[2]};
 return {l:length*scale,w:(a.width??.35*length)*scale,h:(a.height??.3*length)*scale};
}

// Bulk density (kg/m³) applies to the equivalent ellipsoid. Extending a
// limb, pulsing a bell or folding up to enter cover cannot change its mass.
export function animalMass(a,size=dimensions(a)){
 // Wet tissue accumulated inside an unexpanded shell already has inertia.
 if(a.displacedVolume!=null)return a.densityKgM3*a.displacedVolume;
 return (a.densityKgM3??1000)*Math.PI/6*size.l*size.w*size.h+(a.provision?.mass??0)+(a.hermit?.home?.mass??0)+
  (a.shellCycle?.built??0)+(a.shellCycle?.eggKg??0);
}

export function spinePoint(a,t,length){
 return [-t*length,0,.078*length/1.1*Math.sin(t*11)*Math.sin(t*12+(a.phase??0))];
}
