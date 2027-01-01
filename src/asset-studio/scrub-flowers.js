import {Vector3} from 'three';
import {randomSequence} from './family.js';
import {makeSegment,mountOnCapsule,addRibbon,addDab,axisVec,worldDirToLocal} from './coastal-flora.js';

const {sin,cos,PI}=Math,turn=2*PI,golden=2.399963229728653;
const up=new Vector3(0,1,0);
const radial=(a,y=0)=>new Vector3(cos(a),y,sin(a));

function plant(spec,scale,tint){
 return {id:'example-'+spec.id,speciesId:spec.id,name:spec.name,spacing:.05,duration:3,parts:[],
  ecology:{guild:'scrub',scientificName:spec.scientificName,maxRenderDist:114,conform:.36,
   naturalScale:scale,canopyTint:tint}};
}

// A rosette of leaves folds out from a short stem. Younger, inner blades
// stand upright. Flexible outer ones gradually arch back toward the sand.
export function growYucca(spec,seed,young){
 const rng=randomSequence(seed),start=rng()*turn;
 const asset=plant(spec,.39,[.19,.31,.23]);
 const root=makeSegment('root','Rosette',new Vector3(0,-.21,0),up,.55,.107,'ground','herb-stem',940,23,2200);
 const s=root.section;
 asset.parts.push(s);
 const count=young?28:51;
 const greens=['#608052','#648e76','#567664','#537963','#66845e','#547463'];
 for(let i=0;i<count;i++){
  const t=i/count,a=start+golden*i+.17*rng();
  const y=.285+.256*t;
  const angle=.43+1.10*t+.18*(rng()-.5);
  const L=(1.19+.52*sin(PI*t)-.57*t**6)*(.89+.18*rng());
  const dir=radial(a).multiplyScalar(cos(angle)).addScaledVector(up,sin(angle));
  const margin=.051+.016*rng();
  addRibbon(s,'leaf-'+i,mountOnCapsule(s,y,a),dir,up,L,margin,-.54+.39*t,.27-.12*t,
   'glaucous-blade',.82,.64,.43*(rng()-.5));
  const blade=s.marks.at(-1);
  blade.color=i<3?'#9b8851':greens[Math.floor(rng()*greens.length)];
  if(t<.82)blade.edgeFibres=true;
 }
 if(young){
  asset.id+='-young';
  asset.name+=' (young rosette)';
  return asset;
 }
 const shaft=makeSegment('stalk','Flower stalk',root.tip,axisVec(start,.054),4.27,.048,
  'root','herb-stem',860,28,1710);
 asset.ecology.flowerHeight=shaft.tip.y;
 asset.parts.push(shaft.section);
 for(let j=0;j<14;j++){
  const phi=start+golden*j,t=j/14;
  addRibbon(shaft.section,'bract-'+j,mountOnCapsule(shaft.section,shaft.length*(.24+.74*t),phi),
   axisVec(phi,.37+.26*t),up,.47-.31*t,.125,-.24,.22,'glaucous-blade');
  shaft.section.marks.at(-1).color='#919250';
 }
 // Shorter upper sprays narrow the panicle. Each nodding flower has two
 // alternating whorls of three tepals surrounding its own central style.
 function bells(branch,angle,n,terminal){
  const {section:s,length,dir}=branch;
  const local=v=>worldDirToLocal(dir,v);
  for(let i=0;i<n;i++){
   const t=(i+1)/n,az=angle+i*golden;
   const along=length*(terminal?.872+.128*t:.23+.77*t);
   const node=mountOnCapsule(s,along,az);
   const bud=terminal&&t>.44;
   const axis=bud?axisVec(az,.33):radial(az,-1.05-1.42*rng()).normalize();
   const r=(.139+.056*rng())*(bud?.69:1);
   for(let k=0;k<6;k++){
    const a=k*turn/6+az,outer=k%2===0;
    const flank=new Vector3(1,0,0).cross(axis);
    if(flank.lengthSq()<.01)flank.set(0,0,1).cross(axis);
    flank.normalize().applyAxisAngle(axis,a);
    const v=axis.clone().addScaledVector(flank,bud?.177:outer?.57:.46);
    addRibbon(s,'bloom-tepal-'+i+'-'+k,node,local(v),local(flank),r*(outer?1:.95),
     bud?.22:.304,bud?-.18:-.36,.23,'sea-rocket-bloom',1.21,.09);
    s.marks.at(-1).color=bud?'#c2cc86':outer?'#ebe9c9':'#fffbe6';
   }
   addDab(s,'bloom-style-'+i,node,local(axis),up,r*.77,.134,0,.11,'herb-stem');
   s.marks.at(-1).color='#bbc16c';
  }
 }
 for(let i=0;i<6;i++){
  const t=i/6,a=start+golden*i;
  const base=shaft.tip.clone().addScaledVector(shaft.dir,-shaft.length*(.455-.32*t));
  const branch=makeSegment('spray-'+i,'Spray '+(i+1),base,axisVec(a,1.03-.35*t),
   .86-.4*t,.025,'stalk','herb-stem',240,9,650);
  asset.parts.push(branch.section);
  bells(branch,a,7-Math.floor(3*t),false);
 }
 bells(shaft,start,7,true);
 return asset;
}

// One composite flower head per fork, with a terminal disc, a ring of
// strap-shaped rays, and a persistent cup around each spent floret.
function button(branch,angle,rng){
 const {section:s,length:L}=branch;
 const cap=(a,phi)=>mountOnCapsule(s,L,a,phi);
 const radius=.079+.024*rng();
 // Put the nectar-bearing disc first for contact and sight queries.
 addDab(s,'bloom-disc',cap(0,.01),up,radial(angle),.042,.87,0,.07,'dune-bloom-gold');
 s.marks.at(-1).color='#d58d10';
 const rays=13+Math.floor(5*rng());
 for(let i=0;i<rays;i++){
  const a=angle+turn*(i+.12*rng())/rays;
  addRibbon(s,'ray-'+i,cap(a,1.17),radial(a,.18+.24*rng()),up,radius*(.87+.18*rng()),
   .211,-.61+.44*rng(),.36,'dune-bloom-gold',1.46,.157,.26*(rng()-.5));
  s.marks.at(-1).color=i%3?'#ffcd1d':'#ffbb09';
 }
 for(let i=0;i<17;i++){
  const a=angle+i*golden,r=Math.sqrt((i+.5)/17);
  const node=cap(a,1.34*r),axis=axisVec(a,.88*r);
  addDab(s,'bloom-floret-'+i,node,axis,radial(a),.045-.008*r,.236,0,.08,'dune-bloom-gold');
  s.marks.at(-1).color=i%4?'#ffb80b':'#e8960c';
  // Overlap the pale walls of neighbouring pits. The shorter dark
  // centres and the surrounding sides share the old floret's mount.
  addDab(s,'fruit-base-'+i,node,axis,radial(a),.037,.34,0,.08,'sea-oat-plume');
  s.marks.at(-1).color='#83562c';
  for(let j=0;j<3;j++){
   const wall=radial(a+turn*j/3);
   addDab(s,'fruit-wall-'+i+'-'+j,node,axis.clone().addScaledVector(wall,.185),wall,
    .048,.188,0,.08,'sea-oat-plume');
   s.marks.at(-1).color=j?'#c3a467':'#ad8848';
  }
 }
}

export function growHoneycombhead(spec,seed){
 const asset=plant(spec,.266,[.33,.412,.135]),rng=randomSequence(seed),angle=turn*rng();
 const stem=makeSegment('root','Main stem',new Vector3(0,-.13,0),axisVec(angle,.056),2.92,.031,
  'ground','herb-stem',341,14,722);
 function shoot(branch,n,leafSize,az){
  const {section:s,length:L}=branch;
  asset.parts.push(s);
  for(let i=0;i<n;i++){
   const a=az+golden*i,t=(i+.89)/(n+1);
   const length=leafSize*(1.17-.65*t)*(.84+.28*rng());
   addRibbon(s,'leaf-'+i,mountOnCapsule(s,L*t,a),radial(a,.33+1.22*t),up,length,.085,
    -.73+.36*t,.39,'woolly-leaf',.95,.32,.53*(rng()-.5));
   s.marks.at(-1).color=i%3?'#557737':'#839245';
  }
  button(branch,az,rng);
 }
 asset.ecology.flowerHeight=stem.tip.y;
 shoot(stem,21,.47,angle);
 for(let i=0;i<6;i++){
  const a=angle+i*golden,t=i/6;
  const base=stem.tip.clone().addScaledVector(stem.dir,-stem.length*(.73-.46*t));
  const arm=makeSegment('arm-'+i,'Branch '+(i+1),base,axisVec(a,.48+.24*rng()),
   1.76-1.04*t+.28*rng(),.025,'root','herb-stem',102,5,312);
  shoot(arm,8,.28,a);
  for(let sign of [-1,1]){
   const phi=a+sign*(.93+.49*rng());
   const fork=arm.tip.clone().addScaledVector(arm.dir,-arm.length*(sign<0?.57:.37));
   const twig=makeSegment('twig-'+i+'-'+(sign+1)/2,'Lateral shoot',fork,axisVec(phi,.49+.43*rng()),
    arm.length*(sign<0?.49:.37)*(.87+.26*rng()),.025,arm.section.id,'herb-stem',43,2,158);
   shoot(twig,4,.15,phi);
  }
 }
 return asset;
}
