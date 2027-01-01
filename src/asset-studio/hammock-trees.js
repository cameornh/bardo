import {Vector3} from 'three';
import {randomSequence} from './family.js';
import {makeSegment,mountOnCapsule,addRibbon,axisVec,worldDirToLocal} from './coastal-flora.js';
import {growLiveOak} from './live-oak.js';
import {liveOak} from './woodland-edge.js';

const up=new Vector3(0,1,0);
const radial=(angle,rise)=>new Vector3(Math.cos(angle),rise,Math.sin(angle));

// The stem solver owns the leader and main boughs. Each spring on a
// bough supports a leafy shoot, including its terminal bud if present.
export function growHammockTree(tree,seed,young){
 if(tree===liveOak)return growLiveOak(tree,seed,young);
 const rng=randomSequence(seed^0x19fbc);
 const buds=randomSequence(seed^0x6115c);
 const turn=rng()*Math.PI*2,jitter=()=>rng()-.5;
 const asset={id:'example-'+tree.id+(young?'-young':''),speciesId:tree.id,
  name:tree.name+(young?' · young':''),spacing:.06,duration:3,parts:[],
  ecology:{guild:'woodland',scientificName:tree.scientificName,maxRenderDist:360,conform:.03,
   canopyHeight:tree.height,canopyRadius:tree.radius,sprayLeafLength:tree.leafLength,
   terminalSprays:true,sprayMaterial:tree.leafMaterial,canopyTint:[.044,.102,.031]}};
 function segment(id,label,start,dir,len,r,parent='ground'){
  const s=makeSegment(id,label,start,dir,len,r,parent,'scrub-bark',
   6200*(r/.12)**3,550*(r/.12)**2,14600*(r/.12)**2);
  s.section.joint.bending='section';
  asset.parts.push(s.section);
  return s;
 }
 function flush(s,heading,reach,leader=false){
  const {section,dir,length}=s;
  const local=v=>worldDirToLocal(dir,v),sky=local(up);
  // Laterals arise in short flushes. Low limbs reach sideways towards
  // open sky, while shoots on the leader radiate around the whole axis.
  const nodes=leader?14:young?11:17;
  const from=leader?.63:.19;
  for(let i=0;i<nodes;i++){
   const t=from+(1-from)*(i+.5+.51*jitter())/nodes;
   const yaw=heading+(leader?i*2.39996:(i%2?1:-1)*(1.15+.72*jitter()));
   const tone=rng();
   let terminal,extension=0;
   for(let j=0;j<4;j++){
    const a=yaw+.32*(j-1.5)+.37*jitter();
    const h=leader?.31+1.35*rng():-.41+.23*t+.69*j+.66*jitter();
    const v=radial(a,h).addScaledVector(dir,.22+.86*t*t);
    const axis=local(v),angle=Math.atan2(axis.z,axis.x);
    const root=mountOnCapsule(section,t*length+.06*jitter(),angle);
    const scale=leader?1-.48*t**8:1-.29*t**5;
    const span=reach*(.8+.39*rng())*scale;
    const curl=.14+.33*rng();
    addRibbon(section,'leaf-'+i+'-'+j,root,axis,sky,span,
     .74*tree.leafLength/span,curl,.24,tree.leafMaterial,1.45,.34);
    const m=section.marks.at(-1);
    const pigment=tone+.4*jitter();
    m.color=pigment<.2?'#23432a':pigment<.56?'#30532b':pigment<.86?'#405f2b':'#516f30';
    const outward=leader?v.y/v.length():v.dot(radial(heading,0))/v.length();
    const gain=span*(.5+.5*outward);
    if(gain>extension){terminal=m;extension=gain;}
   }
   // Competing buds in the flush share a growing tip. Greater extension
   // towards the outside of the crown favours flowering. The upper two
   // thirds of the branch can reach light below the next tier.
   const exposure=(t-from)/(1-from);
   if(!young&&exposure>1/3&&buds()<extension/reach)
    terminal.terminalCohort=Math.floor(4*buds());
  }
 }
 const trunk=segment('trunk',tree.name+' leader',new Vector3(),axisVec(turn,.026+.03*rng()),
  tree.height-.64,young?.127:.229);
 flush(trunk,turn,1.36,true);
 for(let i=0;i<tree.limbs;i++){
  const t=(i+.4+.37*jitter())/tree.limbs;
  const az=turn+2.39996*i+.37*jitter();
  const mount=.117+.757*t;
  const start=trunk.tip.clone().addScaledVector(trunk.dir,(mount-1)*trunk.length);
  // Strong apical dominance. Older lower branches reach further and
  // flatten out as their load increases. The top rounds off gently.
  const spread=Math.sqrt(1-.91*t**2.55);
  const reach=tree.radius*spread*(.93+.15*jitter());
  const rise=(young?.62:.39)+.47*t+.16*jitter();
  const span=Math.min(reach*.72,(tree.height-start.y-.8)/rise);
  const branch=segment('limb-'+i,'Ascending bough',start,radial(az,rise),
   span*Math.hypot(1,rise),trunk.radius*(.41-.21*t),'trunk');
  flush(branch,az,reach*.52);
 }
 return asset;
}
