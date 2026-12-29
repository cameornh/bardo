import {traitSampler} from '../individual-traits.js';

// Marine members of the night community. Heights include a full-grown
// crown. Densities are effective wet mass per body-envelope volume.
export const subtidal=[
 {id:'giltjaw',name:'Giltjaw',form:'mask',bodyMaterial:'midnight-hide',length:.52,width:.48,height:1.61,
  color:[.064,.035,.192],pace:.28,hip:.225,shoulder:.419,brow:.799,
  arm:.288,leg:.022,density:1160,
  note:'A scavenger with midnight-blue hide and a turquoise mosaic skull. Cinnabar lines the eye sockets and forms a thin red band along the gums. Raised brows meet beneath a carved face, a fish or paired scrolls. Look for ripples around the eyes, rings on the cheeks or a wavy line above the teeth. On the widest masks, a string of beads crosses the pear-shaped nose opening and carries a tapered stone drop. The gold pupils follow movement. The gold teeth tilt with the gumline and turn outward toward the cheeks. Each jaw has five to eight sockets, with gaps that vary from one animal to the next. It stoops to feed.'},
 {id:'pearl-rake',name:'Pearl rake',form:'rake',length:.157,width:.067,height:.053,
  color:[.143,.058,.127],pace:.082,pairs:4,leg:.039,density:1125,
  note:'A low scavenger under a flared, ribbed shield. Two ivory combs sweep down to the mouth. Eight pointed feet brace against the current and a tapered, flexible fan trails behind. Several rakes can feed from the same fall.'},
 {id:'dusk-cup',name:'Dusk cup',form:'cup',length:.184,width:.184,height:.205,color:[.229,.055,.221],
  note:'A hollow, pleated fungus with a plum stalk and a fluted rose-lilac lip. Look through the lip to see the outlines of the seabed bend. Light spreads through the thicker folds and the view fades into color. The cup dwindles when the tide exposes its bed.'},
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

export const orbitRadii=[.074,.072,.058,.077,.048,.045,.057,.044,.061,.048,.047,.055];
// Four skull structures per bite family. The orbital rim, mobile inlay
// and contact proxy all refer to the same tilted socket coordinates.
// span, chin, bite rise, tooth spread, eye level / spacing / width / slope
const skulls=[
 [.156,.226,-.021,.68, .033,.502,.311,-.11],
 [.164,.245,-.016,.68, .043,.479,.302,-.34],
 [.18, .218,-.008,.77, .031,.502,.329,-.03],
 [.151,.234,-.029,.63, .051,.468,.291,-.46],
 [.219,.187, .002,.85, .022,.484,.328, .14],
 [.211,.192, .011,.88, .032,.49, .333, .40],
 [.201,.213,-.015,.84, .041,.483,.316, .07],
 [.226,.184, .021,.85, .025,.51, .313, .54],
 [.176,.211, .052,.89, .041,.476,.308, .05],
 [.199,.226, .071,.88, .036,.51, .324,-.16],
 [.185,.219, .079,.93, .043,.502,.315, .16],
 [.207,.197, .054,.81, .026,.479,.289,-.26]
];
export function maskProfile(rank=.5){
 const code=clamp(rank)*skulls.length;
 const variant=Math.min(skulls.length-1,Math.floor(code)),form=Math.floor(variant/4);
 const [width,length,bend,spread,level,spacing,radius,slope]=skulls[variant];
 const span=width+.006*Math.sin(47*rank),chin=length+.008*Math.cos(28*rank);
 const slots=[5,8,6][form],rise=bend+.005*Math.sin(26*rank);
 const eyeHeight=level+.005*Math.cos(21*rank);
 const sockets=[eyeHeight,span*spacing,span*radius,slope];
 // Half-width to chin depth separates the broadest faces from the
 // longer ones, independent of body size. Roots sit inside the eye centres.
 const noseSpan=span>1.13*chin ? .9*sockets[1] : 0;
 // Leave a margin at the next integer when converting to Float32.
 const design=variant+Math.min(.99999,code-variant);
 // One independent developmental draw per socket, from the saved
 // phenotype. A missing tooth leaves its neighbours in their own slots.
 // A shared stream preserves the three original full-row reference
 // portraits. Every individual, including those three, uses the same rule.
 const draw=traitSampler(44,'giltjaw/teeth',rank),teeth=[];
 for(let i=0;i<slots;i++)if(.5+.5*draw()<.85)teeth.push(i);
 return {span,chin,noseSpan,slots,teeth,count:teeth.length,form,variant,design,sweep:.038,toothSpan:span*spread,eyeHeight,rise,sockets,orbit:orbitRadii[variant]};
}
const socketPosition=(m,i)=>2*m.teeth[i]/(m.slots-1)-1;
export function incisor(m,i){
 const t=socketPosition(m,i);
 return [.112-m.sweep*t*t,-m.chin+m.rise*t*t,m.toothSpan*t];
}
// Use the tangent of the continuous arch, even beside an empty socket.
// The outward normal in plan gives the face of the tooth. Their cross
// product carries the cutting edge down, perpendicular to the gumline.
export function incisorAxes(m,i,yaw,pitch){
 const t=socketPosition(m,i),dx=-2*m.sweep*t,dy=2*m.rise*t,dz=m.toothSpan;
 const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),v=Math.sin(pitch);
 function direction(x,y,z){
  const length=Math.hypot(x,y,z),f=x*u-y*v;
  return {x:(f*c-z*s)/length,y:(x*v+y*u)/length,z:(f*s+z*c)/length};
 }
 return {forward:direction(dz,0,-dx),side:direction(dx,dy,dz)};
}
export const toothRadius=.024;

// A separate survey samples the volume above a patch of seabed.
export const pelagicNight={id:'mourning-bell',name:'Mourning bell',form:'bell',cohort:4,
 subtidal:true,jet:true,pace:.23,density:1001,length:.166,width:.105,height:.105,color:[.061,.076,.201],
 note:'A drifting swimmer with two dark, bronze-rimmed eyes above a narrow mouth. Pale canals fork down a pleated blue skirt. The gills show through the thin folds and soften behind the thicker hood. Each contraction expels water, leaving two feelers trailing as it coasts toward sinking carrion.'};
