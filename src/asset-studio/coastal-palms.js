// Panhandle fan palms. Dimensions are metres. Rib counts group adjacent real
// plications into ribbons so the editable crown stays within the studio budget.
import {Quaternion, Vector3} from 'three';
import {randomSequence} from './family.js';

const up = new Vector3(0, 1, 0);
const golden = Math.PI * (3 - Math.sqrt(5));
const profiles = {
 'saw-palmetto': {name:'Saw palmetto', latin:'Serenoa repens', fan:.65, stalk:.74, span:3.75, ribs:13, costa:0, droop:.20, web:.19},
 'cabbage-palm': {name:'Coastal cabbage palm', latin:'Sabal palmetto', fan:1.32, stalk:1.10, span:3.65, ribs:17, costa:.55, droop:.91, web:.18},
 'dwarf-palmetto': {name:'Dwarf palmetto', latin:'Sabal minor', fan:.81, stalk:.93, span:3.45, ribs:14, costa:.09, droop:.29, web:.24},
 'needle-palm': {name:'Needle palm', latin:'Rhapidophyllum hystrix', fan:.64, stalk:.83, span:3.36, ribs:9, costa:0, droop:.18, web:.21}
};
export const palmProfiles = Object.freeze(profiles);
const polar = (yaw, elevation) => new Vector3(Math.cos(yaw)*Math.cos(elevation), Math.sin(elevation), Math.sin(yaw)*Math.cos(elevation));

export function buildPalm(species, id, name, seed, options, {makeSegment, mountOnCapsule, addRibbon, addDab}){
 const profile = profiles[species], rng = randomSequence(seed);
 const saw = species === 'saw-palmetto', cabbage = species === 'cabbage-palm';
 const dwarf = species === 'dwarf-palmetto', needle = species === 'needle-palm';
 const maturity = Math.max(0, Math.min(1, options.maturity ?? (.8 + .2*rng())));
 const seedling = maturity < .19, adult = maturity >= (cabbage ? .70 : .63);
 const sex = needle ? (options.sex ?? (rng()<.5?'female':'male')) : 'bisexual';
 const size = (.89+.23*rng()) * (.24+.76*Math.sqrt(maturity));
 const phase = rng()*Math.PI*2, weathering = rng();
 const foliage = dwarf || (saw && rng()<.09) ? 'glaucous-blade' : 'palmetto-frond';
 const parts = [];
 function stem(id, label, start, axis, length, radius, parent, material, stiffness, damping, strength){
  const segment=makeSegment(id,label,start,axis,length,radius,parent,material,stiffness,damping,strength);
  parts.push(segment.section);
  return segment;
 }
 function rootedMark(host, fn, markId, at, az, dir, normal, length, width, curl, flex, mat, ...shape){
  const root=mountOnCapsule(host.section,at,az,at >= host.length ? .32 : null);
  fn(host.section,markId,root,dir,normal,length,width,curl,flex,mat,...shape);
 }
 function frond(crown,index,yaw,elevation,factor,old){
  const direction=polar(yaw,elevation), side=new Vector3(-Math.sin(yaw),0,Math.cos(yaw));
  const normal=side.clone().cross(direction).normalize();
  // Work in each leaf's own plane, even where its petiole hangs below horizontal.
  const inv=new Quaternion().setFromUnitVectors(up,direction).invert();
  normal.applyQuaternion(inv);side.applyQuaternion(inv);
  const len=profile.fan*factor, stalk=profile.stalk*factor;
  const rib=seedling?0:profile.costa*len;
  const mat=old?'reed-husk':foliage;
  const petiole=stem('petiole-'+index,'Fan petiole',crown.tip,direction,stalk+rib,.029*factor,
   crown.section.id,mat,cabbage?(adult?850:370):225,cabbage?(adult?92:39):18,cabbage?6800:3200);
  const n=seedling?(maturity<.095?1:2):Math.max(5,Math.round(profile.ribs*(adult?1:.74)));
  const skew=.10*(rng()-.5);
  // A fan is a continuous pleated blade for much of its radius. Use broad,
  // overlapping inner gores and let only the outer fingers separate.
  const twist=(rng()-.5)*.85, pitch=(old?-.08:.30)+.14*rng();
  side.applyAxisAngle(up,twist);normal.applyAxisAngle(up,twist);
  const middle=up.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(normal,Math.sin(pitch));
  const bladeNormal=normal.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(up,-Math.sin(pitch));
  if(!seedling)for(let g=0;g<5;g++){
   const u=(g-2)/2.5,angle=profile.span*.5*u;
   const axis=middle.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle)).normalize();
   const origin=stalk+rib*(1-Math.abs(u));
   const webLength=len*(dwarf?.54:needle?.68:.65)*(1-.18*Math.abs(u))-rib*.34*(1-Math.abs(u));
   rootedMark(petiole,addRibbon,'fan-web-'+g,origin,yaw,axis,bladeNormal,webLength,.57,
    -.35*profile.droop,.24,mat,1.35,.03,(g%2-.5)*.24);
  }
  for(let k=0;k<n;k++){
   const u=n===1?0:2*k/(n-1)-1;
   let angle=(seedling?.15:profile.span*.5)*u + skew*(1-u*u);
   if(dwarf && !seedling)angle+=Math.sign(u)*.085*(1-Math.abs(u));
   const fold=(k%2?.048:-.048)*(1-Math.abs(u)*.3);
   const bladeDir=middle.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle)).addScaledVector(bladeNormal,fold-.1*Math.abs(u)).normalize();
   const origin=stalk+rib*(1-Math.abs(u));
   const length=len*(1-.23*Math.abs(u))*(.96+.08*rng())-rib*.64*(1-Math.abs(u));
   const tilt=(k%2?.16:-.16)+skew;
   rootedMark(petiole,addRibbon,'fold-'+k,origin,Math.atan2(side.z,side.x)+(u<0?Math.PI:0),bladeDir,bladeNormal,
    length,seedling?.16:profile.web*(adult?1:1.2),-profile.droop*(old?1.3:1)*(.75+.25*rng()),old?.18:.31,mat,.83,.12,tilt);
  }
  if(saw&&!seedling)for(let k=0;k<8;k++){
   const sign=k%2?1:-1;
   rootedMark(petiole,addRibbon,'tooth-'+k,stalk*(.19+k*.094),Math.atan2(side.z,side.x)+(sign<0?Math.PI:0),
    side.clone().multiplyScalar(sign).addScaledVector(up,.42).normalize(),normal,.037,.095,0,.03,'reed-husk',.85,.93);
  }
 }
 function reproductiveStalk(crown,az){
  const axis=polar(az,needle?.34:dwarf?1.35:cabbage?.27:.48);
  const length=(needle?.18:dwarf?2.06:cabbage?1.64:.67)*size;
  const stalk=stem('spadix','Flower and fruit stalk',crown.tip,axis,length,cabbage?.054:.032,crown.section.id,'dune-culm',cabbage?640:140,cabbage?62:14,cabbage?7200:3200);
  // Leaves and fruits have different attachment points. The small drupe clusters
  // mount on short side branches, high above minor and inside the needle crown.
  const axes=[{branch:stalk,from:length*.6,to:length}];
  const branchCount=saw?1:dwarf?3:2;
  for(let i=0;i<branchCount;i++){
   const at=.57+.35*i/branchCount, a=az+i*golden;
   const start=crown.tip.clone().addScaledVector(axis,length*at);
   const branchAxis=polar(a,needle?.09:cabbage?-.31:.23);
   const span=(needle?.11:dwarf?.31:cabbage?.42:.25)*size*(1-.29*i/branchCount);
   const branch=stem('rachilla-'+i,'Fruit-bearing branch',start,branchAxis,span,cabbage?.035:.025,
    stalk.section.id,'dune-culm',28,2.4,2400);
   axes.push({branch,from:0,to:span});
  }
  for(const {branch,from,to} of axes){
   for(let k=0;k<(needle?6:9);k++){
    const t=(k+.55)/(needle?6:9),phi=phase+k*golden;
    const dir=polar(phi,.15-.58*t);
    for(const [prefix,color] of [['bloom',needle?'#bf995f':'#e5d9b0'],['fruit-green','#71804d'],['fruit-ripe',needle?'#804b36':'#333039']]){
     if(prefix!=='bloom'&&sex==='male')continue;
     const blossom=prefix==='bloom';
     const insertion=from+(to-from)*t;
     rootedMark(branch,addDab,prefix+'-'+k,insertion,phi,dir,up,
      (blossom?.050:needle?.043:.038)*size,blossom?.46:.58,-.05,.16,'dune-culm');
     branch.section.marks.at(-1).color=color;
    }
   }
  }
 }
 // Sabal first establishes a wide underground trunk. Once established, stem
 // extension and canopy height grow continuously through the juvenile stages.
 const extension = Math.max(0, (maturity-.43)/.57)**1.12;
 const tall = cabbage && extension>.05;
 const base = new Vector3(0,.012,0);
 const height = cabbage ? .19*size + extension*7.2*(.92+.16*rng())
                        : (needle?.37:dwarf?.19:.46)*size;
 const direction = polar(phase, saw ? .17+.14*rng() : needle?1.05+.24*rng():1.40+.15*rng());
 const count=tall?2:1;
 let crown;
 for(let i=0;i<count;i++){
  crown=stem(tall?['trunk-low','trunk-top'][i]:'caudex',tall?'Fibrous trunk':'Root crown',
   crown?.tip??base,tall?polar(phase,1.39+.16*i):direction,height/count,
   (cabbage?.175:needle?.116:saw?.080:.105)*size*(1-.045*i),crown?.section.id??'ground','palm-trunk',78000,7600,172000);
 }
 const crowns=[crown];
 if((needle||saw)&&adult){
  const axis=polar(phase+(needle?1.9:.81),needle?.92:.13);
  crowns.push(stem('offset','Basal offset',saw?crown.tip:base,axis,(needle?.48:.61)*size,
   .072*size,crown.section.id,'palm-trunk',3200,280,16500));
 }
 let index=0;
 for(const [c,host] of crowns.entries()){
  if(!seedling)for(let i=0;i<(needle?15:cabbage?14:7);i++){
   const a=phase+i*golden, t=.18+.77*i/(needle?15:cabbage?14:7);
   const radial=polar(a,needle?.28+.5*rng():.79);
   for(const sign of needle?[0]:[-1,1]){
    const dir=radial.clone().addScaledVector(new Vector3(-Math.sin(a),0,Math.cos(a)),sign*.48).normalize();
    rootedMark(host,addRibbon,(needle?'spine-':'sheath-')+i+'-'+(sign+1),host.length*t,a,dir,up,
      (needle?.16+.07*rng():cabbage?.31:.14)*size,needle?.045:.19,0,.04,'palm-trunk',1,.91);
    host.section.marks.at(-1).color=needle?'#322b25':'#867459';
   }
  }
  // The youngest, still-folded spear emerges from the growing point.
  if(!seedling)rootedMark(host,addRibbon,'emerging-spear',host.length,phase,
   polar(phase,1.38).applyQuaternion(new Quaternion().setFromUnitVectors(up,host.dir).invert()),polar(phase,0),
   profile.stalk*size*.89,.057,.05,.15,foliage,1,.82);
  const leaves=seedling?3:c?(saw?2:3):(cabbage?8:saw?6:7);
  for(let f=0;f<leaves;f++){
   const rank=(f+.5)/leaves, yaw=phase+c*1.37+f*golden+.15*(rng()-.5);
   const elev=(cabbage&&adult?-.56:-.05)+rank*(cabbage&&adult?1.97:1.44)+.15*(rng()-.5);
   frond(host,index++,yaw,elev,size*(c?.78:1)*(.86+.21*rng()),!options.live&&adult&&f===0&&weathering>.38);
  }
 }
 if(adult)reproductiveStalk(crown,phase+.87);
 return {id,name,spacing:tall?.11:.05,duration:3,parts,speciesId:species,palm:{scientificName:profile.latin,maturity,sex}};
}
