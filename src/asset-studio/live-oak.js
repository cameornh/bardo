import {Vector3} from 'three';
import {randomSequence} from './family.js';
import {makeSegment,mountOnCapsule,addRibbon,addDab,axisVec,worldDirToLocal} from './coastal-flora.js';

const up=new Vector3(0,1,0);
const radial=(a,h)=>new Vector3(Math.cos(a),h,Math.sin(a));
const clamp=t=>Math.max(0,Math.min(1,t));
const on=(s,t)=>s.tip.clone().addScaledVector(s.dir,(t-1)*s.length);
const azimuth=v=>Math.atan2(v.z,v.x);

// Interception of windblown fragments on exposed bark. At constant
// humidity the fraction of occupied sites tends to arrival/(arrival+loss).
// Roughness increases with branch girth. Vertical axes shed fragments.
export function epiphyteCover(radius,vertical,humidity){
 const shelf=Math.sqrt(Math.max(0,1-vertical*vertical));
 const roughness=clamp((radius-.11)/.19);
 const arrival=1.9*roughness*shelf*shelf*clamp(humidity);
 const loss=.24+.86*(1-clamp(humidity))+.52*(1-shelf);
 return arrival/(arrival+loss);
}

function drape(s,humidity,rng,free){
 const {dir,length,radius,section}=s;
 const down=worldDirToLocal(dir,up).negate();
 const cover=epiphyteCover(radius,dir.y,humidity);
 if(!cover)return;
 const bays=Math.ceil(free*length/.96);
 for(let i=0;i<bays;i++){
  if(rng()>=cover)continue;
  // A colony straddles the axis. Its loose ends follow gravity from
  // either side, limited by clearance above the local root plane.
  const t=(i+.2+.6*rng())/bays,fall=(1.22+2.34*rng())*humidity;
  const count=5+Math.floor(5*rng());
  for(let j=0;j<count;j++){
   const u=free*(t+.72*((j+.5)/count-.5)/bays);
   const a=azimuth(down)+(j%2?1:-1)*(1.05+.69*rng());
   const root=mountOnCapsule(section,u*length,a);
   const len=Math.min(on(s,u).y-radius-.16,fall*(.28+.9*rng()));
   if(len<.18)continue;
   const normal=radial(a,0);
   addRibbon(section,'drape-'+i+'-'+j,root,down,normal,len,.046+.032*rng(),
    .21*(rng()-.5),.87,'spanish-moss',.81,.86);
  }
 }
}

export function growLiveOak(tree,seed,young){
 const rng=randomSequence(seed^0xafb62),moss=randomSequence(seed^0x61a3ed);
 const turn=rng()*Math.PI*2,jitter=()=>rng()-.5;
 const {radius:R,height:H}=tree;
 const asset={id:'example-'+tree.id+(young?'-young':''),speciesId:tree.id,
  name:tree.name+(young?' · young':''),spacing:.06,duration:3,parts:[],
  ecology:{guild:'woodland',scientificName:tree.scientificName,maxRenderDist:360,conform:.03,
   canopyHeight:H,canopyRadius:young?tree.youngRadius:R,sprayLeafLength:tree.leafLength,canopyTint:[.082,.14,.042],
   branchingSprays:true}};
 function segment(id,label,start,dir,len,r,parent){
  const s=makeSegment(id,label,start,dir,len,r,parent?.section.id??'ground','scrub-bark',
   12600*(r/.12)**3,1050*(r/.12)**2,25000*(r/.12)**2);
  // The live stem solver resolves EI/L from the placed cross section.
  // Keep the editable spring values for isolated rigid previews.
  s.section.joint.bending='section';
  asset.parts.push(s.section);
  return s;
 }

 // Flushes fan out from a few nodes per axis. Interior shoots seek
 // openings overhead, exposed tips spread laterally and droop.
 function flush(s,nodes,extent,from,apical){
  const {section,dir,length}=s;
  const local=v=>worldDirToLocal(dir,v),sky=local(up);
  const phase=turn+6.28*rng();
  for(let i=0;i<nodes;i++){
   const t=from+(1-from)*(i+.77)/nodes,base=on(s,t);
   const a=i*2.39996+phase+.62*jitter(),spread=extent*(.78+.34*rng());
   const radialDist=Math.hypot(base.x,base.z)/R;
   const elevation=apical?.87-.73*radialDist+.92*jitter():1.26+.76*jitter();
   const tone=rng();
   for(let k=0;k<9;k++){
    // Low interior foliage is self-pruned. Only shoots with a route
    // up into a gap persist underneath the crown.
    const minRise=clamp((.47*H-base.y)/spread)*1.7-.48;
    const h=Math.max(minRise,elevation+1.37*jitter()-(k%3===2?.33:0));
    const shoot=radial(a+(k-4)*.25+.24*jitter(),h).addScaledVector(dir,.56);
    const axis=local(shoot),angle=azimuth(axis);
    const root=mountOnCapsule(section,t*length+.08*jitter(),angle);
    const len=spread*(.79+.45*rng());
    addRibbon(section,'leaf-'+i+'-'+k,root,axis,sky,len,.096+.041*rng(),
     .16-.55*t+.39*jitter(),.25,tree.leafMaterial,1.1,.53,.57*jitter());
    const c=tone+.49*jitter();
    section.marks.at(-1).color=c>.93?'#98a363':c>.65?'#738750':c>.36?'#566f46':c>.12?'#4e694a':'#415937';
   }
  }
  const shelter=clamp(1-on(s,.5).y/H);
  drape(s,.53+.43*shelter,moss,from);
  if(young||!apical)return;
  for(let k=0;k<3;k++){
   const a=phase+k*2.4,root=mountOnCapsule(section,length,a,.64);
   function dab(id,axis,len,width,material,color){
    addDab(section,id+'-'+k,root,local(axis),sky,len,width,.04,.17,material);
    section.marks.at(-1).color=color;
   }
   dab('bloom',radial(a,-2.7),.21+.08*rng(),.09,'sea-oat-plume','#b3ac55');
   for(const [phase,c] of [['green','#93a244'],['ripe','#8c542d']]){
    dab('fruit-'+phase+'-cup',radial(a,-.8),.062,.79,'scrub-bark','#76603a');
    dab('fruit-'+phase+'-nut',radial(a,-.8),.097,.41,'sea-oat-plume',c);
   }
  }
 }
 // A sapling retains a dominant leader. As the crown opens, the same
 // scaffold divides much lower. Cross sections narrow through each fork.
 const trunk=segment('trunk',tree.name+' trunk',new Vector3(),axisVec(turn,.08+.1*rng()),
  H*(young?.67:.44),young?.235:.77);
 for(let i=0;i<9;i++){
  const a=turn+2.39996*i+.22*jitter(),r=trunk.radius;
  const h=r*(1.18+1.21*rng()),run=r*(1.32+1.5*rng());
  const delta=radial(a+.28*jitter(),-(h+.16*r)/run);
  addRibbon(trunk.section,'flare-'+i,mountOnCapsule(trunk.section,h,a),
   worldDirToLocal(trunk.dir,delta),up,run*delta.length(),.11+.053*rng(),-.16,0,'scrub-bark');
 }
 flush(trunk,young?9:10,young?2.8:3.7,.87,false);
 for(let i=0;i<tree.limbs;i++){
  const f=i/(tree.limbs-1),a=turn+2*Math.PI*(i*2%tree.limbs)/tree.limbs+.34*jitter(),bend=(rng()<.5?-1:1);
  const mount=(young?.32:.46)+(young?.59:.51)*f+.052*jitter();
  const rise=young?.46+.86*f:.13+.62*f+.27*jitter();
  const branch=segment('limb-'+i,'Scaffold limb',on(trunk,mount),radial(a,rise),
   R*(young?.24:.355+.052*jitter()),trunk.radius*(.47-.103*f),trunk);
  const crotch=on(branch,.53+.4*rng());
  const leader=segment('fork-'+i+'-0','Ascending fork',crotch,
   radial(a-bend*(1.04+.5*jitter()),1.33+.86*jitter()),
   H*(young?.22:.327+.035*jitter()),branch.radius*.54,branch);
  let elbow=branch;
  if(!young){
   // Gravity draws the long lateral course down below the ascending
   // fork. Limit droop by ground clearance before the tips turn up.
   const extent=R*(.292+.06*jitter());
   const fall=Math.min(branch.tip.y-1.42,extent*(.39-.51*f+.43*jitter()));
   elbow=segment('crook-'+i,'Spreading limb',branch.tip,radial(a+bend*(.52+.35*jitter()),-fall/extent),
    Math.hypot(extent,fall),branch.radius*.75,branch);
  }
  const tip=segment('fork-'+i+'-1','Returning fork',elbow.tip,
   radial(a-bend*(.39+.46*jitter()),.72+.6*f+.64*jitter()),
   R*(young?.21:.263+.05*jitter()),elbow.radius*.54,elbow);
  flush(leader,young?6:11,young?1.74:3.04,.19,true);
  flush(tip,young?7:11,young?1.87:3.05,.35,true);
  if(!young)flush(elbow,6,3.26,.62,false);
  // Branchlets intercept fragments before they reach the bark.
  // Sample only the unoccupied span below the first flush.
  drape(branch,.53+.43*clamp(1-on(branch,.5).y/H),moss,1);
 }
 return asset;
}
