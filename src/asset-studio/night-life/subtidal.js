// Marine members of the night community. Heights include a full-grown
// crown. Densities are effective wet mass per body-envelope volume.
export const subtidal=[
 {id:'giltjaw',name:'Giltjaw',form:'mask',length:.52,width:.48,height:1.61,
  color:[.064,.035,.192],pace:.28,hip:.225,shoulder:.419,brow:.799,
  arm:.288,leg:.022,density:1160,
  note:'A midnight-blue scavenger with a turquoise skull. Look for long mournful faces, low brows over a broad bite, or a split crown above a curling grin. Gold coats the moving pupils and the cutting edges of the teeth. It stoops to feed and quickens after failing prey.'},
 {id:'pearl-rake',name:'Pearl rake',form:'rake',length:.157,width:.067,height:.053,
  color:[.143,.058,.127],pace:.082,pairs:4,leg:.039,density:1125,
  note:'A low scavenger under a flared, ribbed shield. Two ivory combs sweep down to the mouth. Eight pointed feet brace against the current and a tapered, flexible fan trails behind. Several rakes can feed from the same fall.'},
 {id:'dusk-cup',name:'Dusk cup',form:'cup',length:.184,width:.184,height:.205,color:[.229,.055,.221],
  note:'A hollow, pleated fungus that widens from a plum stalk into a thin rose-lilac lip. Light passes through the folded rim. The cup dwindles when the tide exposes its bed.'},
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

// Each skull family shares one arc between the sculpted jaw, the
// individual incisors and the bite. Width and rise vary within a family.
export function maskProfile(rank=.5){
 const form=Math.min(2,Math.floor(rank*3));
 const span=[.158,.216,.185][form]+.009*Math.sin(47*rank);
 const chin=[.249,.181,.214][form]+.009*Math.cos(28*rank);
 const count=[5,8,6][form];
 const rise=[-.012,.017,.066][form]+.006*Math.sin(26*rank);
 const eyeHeight=[.047,.026,.048][form]+.006*Math.cos(21*rank);
 const sockets=[eyeHeight,span*[.457,.487,.49][form],span*[.302,.335,.284][form],[-.36,.38,.04][form]];
 return {span,chin,count,form,sweep:.038,toothSpan:span*[.663,.877,.914][form],eyeHeight,rise,sockets};
}
export function incisor(m,i){
 const t=2*i/(m.count-1)-1;
 return [.112-m.sweep*t*t,-m.chin+m.rise*t*t,m.toothSpan*t];
}
export const toothRadius=.024;

// A separate survey samples the volume above a patch of seabed.
export const pelagicNight={id:'mourning-bell',name:'Mourning bell',form:'bell',cohort:4,
 subtidal:true,jet:true,pace:.23,density:1001,length:.166,width:.105,height:.105,color:[.061,.076,.201],
 note:'A midnight-blue swimmer with a fluted mantle and two trailing feelers. It squeezes water through its skirt, coasts between strokes and intercepts sinking carrion with a small forward mouth.'};
