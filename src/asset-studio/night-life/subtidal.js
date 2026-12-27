// Marine members of the night community. Heights include a full-grown
// crown. Densities are effective wet mass per body-envelope volume.
export const subtidal=[
 {id:'giltjaw',name:'Giltjaw',form:'mask',length:.52,width:.48,height:1.61,
  color:[.064,.035,.192],pace:.28,hip:.225,shoulder:.419,brow:.799,
  arm:.288,leg:.022,density:1160,
  note:'A midnight-blue scavenger in a turquoise skull mask. Some have long faces and swept cheekbones, others wear broad scalloped crowns. Its gold pupils turn toward movement. It lumbers along the bottom, quickens after a failing animal and folds down to feed with its gold teeth.'},
 {id:'pearl-rake',name:'Pearl rake',form:'rake',length:.157,width:.067,height:.053,
  color:[.196,.028,.089],pace:.082,pairs:4,density:1125,
  note:'Eight little feet brace against the current while a train of opal plates trails behind. A pair of gold hooks combs the bottom for organic scraps. Several rakes can feed from the same fall.'},
 {id:'dusk-cup',name:'Dusk cup',form:'cup',length:.184,width:.184,height:.205,color:[.229,.055,.221],
  note:'A wine-purple fungus that opens like a flute from the sediment. A ring of pale spore pearls follows the fluted lip. The cup dwindles when the tide exposes its bed.'},
 {id:'star-lace',name:'Star lace',form:'lace',length:.35,width:.32,height:.023,color:[.041,.082,.18],aggregate:true,
  note:'Colonies of bacteria spread along branching veins on the seabed. Silver-blue beads mark the growing ends of the film. A thin violet stain fades back into the sand by morning.'}
].map(s=>({...s,cohort:3,subtidal:true}));

const clamp=v=>Math.min(1,Math.max(0,v));
export const marineCover=(height,depth)=>clamp(depth/height);
export function bedSupply(eco,key){
 const food=Math.max(0,(eco?.foodAt?.('sedimentFood',key)??1)-.02);
 const oxygen=Math.max(0,(eco?.foodAt?.('marineOxygen',key)??1)-.02);
 return food/(.18+food)*oxygen/(.16+oxygen);
}

// Live extension is proportional to feeding surface (.18 + .82 t)
// and vacant space (1 - t), against a constant tissue loss rate.
// Use the positive equilibrium for a previously unseen mature bed.
export const loss=.053,extension=.39,baseArea=.18;
export const feedingArea=t=>baseArea+(1-baseArea)*t;
export function standingCrop(gain){
 if(!(gain>0))return 0;
 const b=(1-2*baseArea)*gain-loss;
 return 2*baseArea*gain/(Math.sqrt(b*b+4*(1-baseArea)*baseArea*gain*gain)-b);
}

// One inherited set of proportions for the drawing and biting edge.
// The flared jaw follows a shallow arc. The number of teeth depends on
// the width available, so new teeth do not crowd into a narrow face.
export function maskProfile(rank=.5){
 const form=Math.min(2,Math.floor(rank*3));
 const span=[.159,.211,.186][form]+.015*Math.sin(47*rank);
 const chin=[.254,.193,.224][form]+.012*Math.cos(28*rank);
 const count=Math.round(32*span);
 return {span,chin,count,form,sweep:.038,toothSpan:.828*span,eyeHeight:.047+.012*Math.cos(21*rank),tilt:.04+.065*Math.sin(31*rank),rise:.023+.029*rank};
}
export function incisor(m,i){
 const t=2*i/(m.count-1)-1;
 return [.112-m.sweep*t*t,-m.chin+m.rise*t*t,m.toothSpan*t];
}
export const toothRadius=.024;
