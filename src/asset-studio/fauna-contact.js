import {Quaternion,Vector3} from 'three';

// Both sculpting and wind transport can move a stationary animal's foothold.
function outside(b,x,z,r){
 return b&&(x<b.x0-r||x>b.x1+r||z<b.z0-r||z>b.z1+r);
}

// A stationary foot still needs every change to the wind bed and the
// geological profile. Local cuts and piles affect only overlapping probes.
// Keep the two sets of stamps disjoint when a pile moves onto or off a foot.
export function bedRevision(land,x,z,r=0){
 const sand=land?._sandTerrainRef;
 if(x!==undefined&&sand&&(!sand.version||outside(sand.editBounds,x,z,r))&&
    (!sand.shoreBed?.islands?.length||outside(sand.shoreBed.bounds,x,z,r)))
  return -1-(sand.base?.version??0)-(land.barrierRevision??0);
 return (sand?.version??0)+(sand?.shoreBed?.version??0)+(sand?.base?.version??0)+(land?.barrierRevision??0);
}

export function digging(a){
 if(a.carried)return false;
 return (a.pumping!=null&&a.bed<a.bedY)||((a.stride||a.bedAnimal)&&a.burrowDepth>0)||a.state==='burrowing'||a.state==='burrowed'||a.state==='buried-resting'||a.state==='excavating'||
  (a.speciesId==='mole-crab'&&a.state==='filter-feeding')||
  (a.speciesId==='coquina-clam'&&a.state==='resting'&&a.burrowDepth>0);
}

// Project the three covariance axes used by the fauna shader onto the bed
// normal. Check the actual support point too, in case it crosses a mesh seam.
function penetration(e,bed,gx,gz){
 const {ax,ay,az,sx,sy,sz,cx,cy,cz}=e;
 let x=ay*sz-az*sy,y=az*sx-ax*sz,z=ax*sy-ay*sx;
 const len=Math.sqrt(x*x+y*y+z*z);
 const r=Math.max(.0001,Math.sqrt(sx*sx+sy*sy+sz*sz)*Math.max(.05,e.thirdRatio));
 if(len>1e-6){const k=r/len;x*=k;y*=k;z*=k;}
 else{x=z=0;y=r;}
 const a=ay-gx*ax-gz*az,b=sy-gx*sx-gz*sz,c=y-gx*x-gz*z;
 const h=Math.sqrt(a*a+b*b+c*c);
 if(h<1e-9)return bed.height(cx,cz)-cy;
 const dx=(ax*a+sx*b+x*c)/h,dz=(az*a+sz*b+z*c)/h;
 return Math.max(bed.height(cx,cz)+h,bed.height(cx-dx,cz-dz)+(ay*a+sy*b+y*c)/h)-cy;
}

export function displayBedOffset(floor,physicalHeight,gap,radius){
 const weight=Math.min(1,Math.max(0,1-(gap-radius)/.14));
 return (floor-physicalHeight)*weight;
}

// Map soft-bottom residents as whole bodies, leaving rock contacts alone. The pointer applies the inverse
// translation for occlusion and the hand. Burial stays physical.
export function shellBedOffset(a,physical,bed){
 if((a.pumping!=null||a.browse)&&!a.carried&&!a.falling&&bed&&physical)return bed.height(a.x,a.z)-a.bedY;
 if(!(a.sandShell||a.byssus&&!a.hostShell||a.reefMobile&&!a.tile)||a.carried||!physical||!bed||physical===bed)return 0;
 const y=physical.height(a.x,a.z);
 return displayBedOffset(bed.height(a.x,a.z),y,a.y-y,.5*a.len);
}

// The displayed sand and the support solver can agree at the centre
// while differing by a whole shin at the edges. Measure both slopes at
// stance scale and rotate the solved pose rigidly around the bed point.
// This transform belongs to display and pointer space only.
export function stanceProjection(a,physical,bed,shift){
 const feet=a.stride?.feet;
 if(!physical||!bed||physical===bed||a.carried||a.falling||a.stride?.onAxis||
    !feet?.some(f=>f.plant)||feet.some(f=>f.anchor))return;
 const {x,z}=a,d=a.len*a.sizeScale;
 const normal=s=>new Vector3(s.height(x-d,z)-s.height(x+d,z),2*d,
  s.height(x,z-d)-s.height(x,z+d)).normalize();
 const from=normal(physical),to=normal(bed);
 if(from.distanceToSquared(to)<1e-10)return;
 const rotation=new Quaternion().setFromUnitVectors(from,to);
 const inverse=rotation.clone().invert();
 const pivot=new Vector3(x,a.bedY+shift,z);
 const rotate=p=>p.sub(pivot).applyQuaternion(rotation).add(pivot);
 const undo=p=>p.sub(pivot).applyQuaternion(inverse).add(pivot);
 return {rotation,rotate,undo};
}

export function projectSegments(out,start,frame){
 if(!frame)return;
 const t=new Vector3();
 for(let i=start;i<out.length;i++){
  const e=out[i];
  frame.rotate(t.set(e.cx,e.cy,e.cz));
  e.cx=t.x;e.cy=t.y;e.cz=t.z;
  t.set(e.ax,e.ay,e.az).applyQuaternion(frame.rotation);
  e.ax=t.x;e.ay=t.y;e.az=t.z;
  t.set(e.sx,e.sy,e.sz).applyQuaternion(frame.rotation);
  e.sx=t.x;e.sy=t.y;e.sz=t.z;
 }
}

export function seatPose(out,start,a,physical,bed,position=a,dimensions=a,incubating=false){
 if(start===out.length||!bed||!physical)return;
 const floor=bed.height(position.x,position.z);
 const physicalHeight=physical.height(position.x,position.z);
 const gap=position.y-physicalHeight;
 const radius=Math.max(.004,a.size||0,.5*Math.max(dimensions.width||0,dimensions.len||0));
 const near=incubating||position.y-floor<radius*2+.1||gap<radius*2+.1;
 let shift=near&&!out[start].bedAligned?displayBedOffset(floor,physicalHeight,gap,radius):0;
 const clam=out[start].coquina&&!a.carried;
 if(near&&!digging(a)&&!(clam&&a.burrowDepth>.002)){
  // Walkers with no jump or swim phase need a planted contact even when
  // the physical envelope includes a safety margin wider than their legs.
  // An incubating bird settles with its clutch even if the wider support
  // used for landing still rests on the rim of an excavation.
  if(incubating||clam||(!a.carried&&!a.airborne&&(a.speciesId==='ghost-crab'||a.guild==='fiddlerCrabs'||a.speciesId==='fiddler-crab'||a.guild==='hermitCrabs'||a.speciesId==='hermit-crab')))shift=-Infinity;
  const d=Math.min(.05,radius);
  const gx=(bed.height(position.x+d,position.z)-bed.height(position.x-d,position.z))/(2*d);
  const gz=(bed.height(position.x,position.z+d)-bed.height(position.x,position.z-d))/(2*d);
  for(let i=start;i<out.length;i++){
   shift=Math.max(shift,penetration(out[i],bed,gx,gz));
  }
 }
 // One translation preserves joints. Never feed display LOD back into AI.
 let skin;
 for(let i=start;i<out.length;i++){
  const e=out[i];
  e.bedAligned=true;
  e.cy+=shift;
  skin??=e.trunk;
 }
 if(skin)skin.y+=shift;
}
