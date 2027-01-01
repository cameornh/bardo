import {Vector3} from 'three';
import {randomSequence} from './family.js';
import {makeSegment,mountOnCapsule,addRibbon,addDab,axisVec,worldDirToLocal} from './coastal-flora.js';
import {liveOak} from './woodland-edge.js';

const up=new Vector3(0,1,0);
const radial=(angle,rise)=>new Vector3(Math.cos(angle),rise,Math.sin(angle));

// The wind solver resolves the leader, primary boughs and oak forks.
// Each ribbon on a woody axis represents a spray of evergreen leaves.
// Fallen leaves use individual blade lengths, independent of this grouping.
export function growHammockTree(tree,seed,young){
 const oak=tree===liveOak,rng=randomSequence(seed^(oak?0xafb62:0x19fbc));
 const turn=rng()*Math.PI*2,jitter=()=>rng()-.5;
 const asset={id:'example-'+tree.id+(young?'-young':''),speciesId:tree.id,
  name:tree.name+(young?' · young':''),spacing:.06,duration:3,parts:[],
  ecology:{guild:'woodland',scientificName:tree.scientificName,maxRenderDist:360,conform:.03,
   canopyHeight:tree.height,canopyRadius:tree.radius,sprayLeafLength:tree.leafLength,canopyTint:oak?[.088,.14,.044]:[.034,.105,.048]}};
 function segment(id,label,start,dir,len,r,parent='ground'){
  const s=makeSegment(id,label,start,dir,len,r,parent,'scrub-bark',
   6200*(r/.12)**3,550*(r/.12)**2,14600*(r/.12)**2);
  asset.parts.push(s.section);
  return s;
 }
 function spray(s,from,extent){
  const {section,dir,length}=s;
  const local=v=>worldDirToLocal(dir,v),sky=local(up);
  const count=oak?13:11;
  for(let i=0;i<count;i++){
   const t=from+(1-from)*(i+.72)/count,a=i*2.39996+turn+.48*jitter();
   const base=mountOnCapsule(section,t*length,a);
   // The last flush is short, leaving the terminal bud in the light.
   const scale=extent*(.82+.32*rng())*(1-(oak?.72:.84)*t**4);
   addRibbon(section,'wood-'+i,base,local(radial(a,.61)),sky,.85*scale,.047,.07,.12,'scrub-bark');
   for(let k=0;k<(oak?7:8);k++){
    const az=a+(k%2?1:-1)*(.19+.18*k+.23*jitter());
    const axis=radial(az,(oak?.26:.29)+.72*jitter()).addScaledVector(dir,.41-.6*t*t);
    const root=mountOnCapsule(section,t*length+.055*jitter(),az);
    addRibbon(section,'leaf-'+i+'-'+k,root,local(axis),sky,scale*(.68+.57*rng()),
     (oak?.16:.21)+.045*rng(),(oak?-.19:-.36)+.22*jitter(),oak?.3:.23,tree.leafMaterial,
     oak?1.08:1.34,oak?.37:.47,jitter()*1.32);
    const c=rng();
    section.marks.at(-1).color=oak?(c>.84?'#84964e':c<.37?'#485e38':'#587445')
     :(c>.94?'#896340':c>.78?'#608350':c>.34?'#35633a':'#264934');
   }
  }
  if(young)return;
  const dab=(id,angle,axis,len,width,material,color)=>{
   addDab(section,id,mountOnCapsule(section,length,angle,.6),local(axis),sky,len,width,.03,.17,material);
   section.marks.at(-1).color=color;
  };
  if(oak){
   for(let k=0;k<4;k++){
    const a=turn+k*2.4;
    dab('bloom-'+k,a,radial(a,-2.7),.21+.08*rng(),.09,'sea-oat-plume','#b3ac55');
    for(const [phase,c] of [['green','#93a244'],['ripe','#8c542d']]){
     dab('fruit-'+phase+'-cup-'+k,a,radial(a,-.8),.062,.79,'scrub-bark','#76603a');
     dab('fruit-'+phase+'-nut-'+k,a,radial(a,-.8),.097,.41,'sea-oat-plume',c);
    }
   }
  }else{
   // Terminal cups, followed by a single erect aggregate of follicles.
   for(let k=0;k<9;k++){
    const a=k*2.4,rise=.46+.17*k;
    const root=mountOnCapsule(section,length,a,.63);
    addRibbon(section,'bloom-tepal-'+k,root,local(radial(a,rise)),sky,.227-.005*k,.49,.49,.12,
     'sea-rocket-bloom',1.12,.24,.13*jitter());
    section.marks.at(-1).color=k<5?'#fff7df':'#fffce9';
   }
   dab('bloom-heart',0,up,.15,.37,'dune-bloom-gold','#d7bb65');
   for(const [phase,c] of [['green','#869c49'],['ripe','#986247']]){
    dab('fruit-'+phase+'-cone',0,up,.192,.43,'sea-oat-plume',c);
    for(let k=0;k<5;k++)dab('fruit-'+phase+'-seed-'+k,k*2.4,radial(k*2.4,2+k*.7),
     .097+.016*k,.19,'berry-pulp',phase==='green'?c:'#cf3026');
   }
  }
 }
 const trunk=segment('trunk',tree.name+' trunk',new Vector3(),axisVec(turn,oak?.16:.035),
  oak?2.98:tree.height-.42,oak?.39:.215);
 spray(trunk,oak?.81:.74,oak?1.97:1.18);
 for(let i=0;i<tree.limbs;i++){
  const t=(i+.35)/tree.limbs;
  const az=turn+(oak?2*Math.PI/tree.limbs:2.39996)*i+.32*jitter();
  const start=trunk.tip.clone().addScaledVector(trunk.dir,-trunk.length*(oak?.49:.79)*(1-t));
  const rise=oak?.05+.43*t+.28*jitter():.42+.45*t+.21*jitter();
  const span=oak?3.3+.84*jitter():tree.radius*(1-.76*t)*(.94+.21*jitter());
  const branch=segment('limb-'+i,'Bough',start,radial(az,rise+(young?.23:0)),
   span,oak?.206-.066*t:.113-.065*t,'trunk');
  spray(branch,oak?.46:.18,oak?1.24:1.33-.49*t);
  if(oak)for(let j=0;j<2;j++){
   const root=branch.tip.clone().addScaledVector(branch.dir,j?0:-.55*span);
   const fork=segment('fork-'+i+'-'+j,'Oak fork',root,radial(az+(j?-.53:1.28)+.31*jitter(),j?.59:1.31),
    (j?2.37:2.65)+.69*jitter(),.089,branch.section.id);
   spray(fork,.24,1.47);
  }
 }
 return asset;
}
