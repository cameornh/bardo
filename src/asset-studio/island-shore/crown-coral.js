// Imagined gorgonian. One rooted colony with independently breakable fans.
// The same curved branches, without living tissue, form stranded bundles.
import {randomSequence} from '../family.js';
import {antlerGrowth} from './tidal-antlers.js';
import {crownCoral,antlerCoral} from '../coastal-bed-stocks.js';
import {Vector3} from 'three';
import {crownGrowth,cutting} from './crown-growth.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az} from '../coastal-climate.js';
import {barrierCell,inletOffset} from '../barrier-geology.js';
import {WindSand} from '../wind-sand.js';
import {hitchClearance,windCord} from './reed-binding.js';
import {joinedRadiusScale,propRadiusSquared} from './timber-surface.js';

const tau=2*Math.PI;
const sectionOverlap=2.03,radialScale=joinedRadiusScale(sectionOverlap);
const shankFraction=.056,standHeight=1.04;
// Survey the undisturbed wind deposits, including in unloaded tiles.
// Later digging must move the loose stock without rerolling its origin.
const deposits=new WeakMap();
export function originalBed(land){
 if(!land.sandMaterial)return land;
 let bed=deposits.get(land);
 if(!bed){
  bed=new WindSand(land);
  bed.prepareCoast(land.sandMaterial);
  deposits.set(land,bed);
 }
 return bed;
}

function channel(land,x,z,d){
 const along=ax*(x+land.x)+az*(z+land.z);
 return along-barrierCell(along,land.coastProfile[3]).inlet-inletOffset(d);
}

export function coralRandom(land,tx,tz,lamp){
 let n=(Math.imul(tx,1597334677)^Math.imul(tz,3812015801)^land.seed^(lamp?0x2741de:0xc09a1))>>>0;
 n=Math.imul(n^(n>>>16),2246822519);
 return randomSequence((n^(n>>>13))>>>0);
}

export function coralSite(land,x0,z0,width,random,lamp,groups){
 const rank=random();
 const site=candidate(land,x0,z0,width,random,lamp,groups,rank);
 if(!site||!lamp||land.coastVersion!==1)return site;
 // Thin clusters by local priority. Compare eligible terrain, independent
 // of load order and later movement. Reserve the full footprint of each
 // tile since competing driftwood may shift a stand within it.
 const separation=80,reach=Math.ceil(separation/width);
 for(let j=-reach;j<=reach;j++)for(let i=-reach;i<=reach;i++){
  if(!i&&!j||Math.hypot(Math.max(0,Math.abs(i)-1),Math.max(0,Math.abs(j)-1))*width>=separation)continue;
  const rng=coralRandom(land,x0/width+i,z0/width+j,true),other=rng();
  if(other>rank||other===rank&&(i>0||!i&&j>0))continue;
  if(candidate(land,x0+i*width,z0+j*width,width,rng,true,null,other))return;
 }
 return site;
}

// A crown needs a nearly level footing over the same 30 cm baseline
// on a surveyed face as on the original height field.
export const crownSlope=.076/.3;
export function crownHabitat(offshore,depth){
 return offshore>=crownCoral.offshore[0]&&offshore<=crownCoral.offshore[1]&&
  depth>=crownCoral.depth[0]&&depth<=crownCoral.depth[1];
}
export function crownSite(x,y,z,random){
 return {x,y,z,a:random()*tau,h:crownCoral.span*(.88+.4*random()),lamp:false,bank:false};
}

function candidate(land,x0,z0,width,random,lamp,groups,rank){
 // Keep the early, unprofiled coast at its original stock size and
 // density. On the barrier coast thin the same habitat lottery on both
 // shores, independent of the living reef's draw.
 const large=lamp&&land.coastVersion===1;
 const draw=rank*(large?10:1);
 const banks=lamp&&draw<=.5&&land.barrierRunup&&land.coastProfile&&Math.abs(channel(land,x0+width/2,z0+width/2,0))<62;
 if(!banks&&draw>(lamp?.105:.34))return;
 const datum=land.climate?.seaLevelOffset??0,bed=lamp?originalBed(land):land;
 const attempts=banks?40:lamp?26:9;
 for(let i=0;i<attempts;i++){
  const x=x0+width*(.08+.84*random()),z=z0+width*(.08+.84*random());
  const d=land.shoreDistance(x,z),y=bed.height(x,z);
  let bank=false;
  if(lamp){
   if(y<datum+.22||y>datum+1.55)continue;
   if(banks&&d>26&&d<241){
    // Follow either edge of the meandering throat. Check the water
    // itself so a high ridge beside a channel doesn't count as a bank.
    const off=channel(land,x,z,d),toward=Math.sign(off)*Math.min(11,Math.abs(off));
    bank=Math.abs(off)<33&&land.height(x-ax*toward,z-az*toward)<datum-.08;
   }
   if(!bank&&(d<3||d>26||draw>.105||y<datum+.29))continue;
   // Test the full bearing surface. A level point in a narrow hollow
   // is insufficient when the outer cuttings stand on opposite slopes.
   const span=large?3*shankFraction*standHeight:.1;
   const dx=bed.height(x+span,z)-bed.height(x-span,z),dz=bed.height(x,z+span)-bed.height(x,z-span);
   if(Math.hypot(dx,dz)>(large?.1*span:.010))continue;
   if(large){
    let relief=0;
    for(let k=0;k<8;k++){
     const angle=k*tau/8;
     relief=Math.max(relief,Math.abs(bed.height(x+span*Math.cos(angle),z+span*Math.sin(angle))-y));
    }
    if(relief>.05*span)continue;
   }
   if(groups?.some(g=>(g.timber||g.outcrop||g.grain?.stone)&&Math.hypot(g.x-x,g.z-z)<g.r+(large?.46:.24)))continue;
  }else{
   if(!crownHabitat(-d,datum-y)||
     Math.hypot(land.height(x+.3,z)-y,land.height(x,z+.3)-y)/.3>crownSlope)continue;
   return crownSite(x,y,z,random);
  }
  const a=random()*tau,h=(large?standHeight:.298)*(.88+.4*random());
  return {x,y,z,a,h,lamp,bank};
 }
}

const up=new Vector3(0,1,0);
const across=a=>new Vector3(Math.cos(a),0,Math.sin(a));

function emitSkeleton(g,tree,base,side,h,random,segment,item,rows){
 const species=g.coral.colony.speciesId===antlerCoral.id?antlerCoral:crownCoral;
 const white=species===antlerCoral;
 const c=g.coral,normal=side.clone().cross(up);
 const yAxis=c.shed?tree.end.clone().sub(tree.base).normalize():up;
 const xAxis=new Vector3(yAxis.y,-yAxis.x,0).normalize();
 const zAxis=xAxis.clone().cross(yAxis);
 const point=p=>{
  const d=p.clone().sub(tree.base);
  return base.clone().addScaledVector(side,h*d.dot(xAxis)).addScaledVector(up,h*d.dot(yAxis)).addScaledVector(normal,h*d.dot(zAxis));
 };
 const tint=.85+.24*random(),rose=.155+.097*random();
 let patch;
 function tissue(a,b,radius,col,phase=0,mouth){
  segment(...a.toArray(),...b.toArray(),radius,white?[.82,1,.98]:col,.53,9,1.65);
  const e=rows.at(-1);
  e.polyp=.34+.65*random();e.section=patch.id;
  if(mouth)e.benthic=[e.cx-mouth.x,e.cy-mouth.y,e.cz-mouth.z,7+phase];
 }
 function polyp(tip,dir){
  if(c.shed)return;
  const size=(.029+random()*.015)*(white?Math.min(h,1.25):h),phase=random();
  const stem=tip.clone().addScaledVector(dir,.51*size);
  const mouth=stem.clone().addScaledVector(dir,.16*size);
  const tangent=dir.clone().cross(normal).normalize(),cross=dir.clone().cross(tangent);
  tissue(tip,stem,.37*size,[1.24,.32,.20]);
  tissue(stem,mouth,.32*size,[.41,.065,.036]);
  for(let i=0;i<8;i++){
   const a=tau*(phase+i/8),length=size*(.83+.28*random());
   const ray=tangent.clone().multiplyScalar(Math.cos(a)).addScaledVector(cross,Math.sin(a));
   const elbow=mouth.clone().addScaledVector(ray,.57*length).addScaledVector(dir,.25*length);
   const end=mouth.clone().addScaledVector(ray,length).addScaledVector(dir,(.5+.40*random())*length);
   tissue(mouth,elbow,.163*size,[1.5,.44,.29],phase,mouth);
   tissue(elbow,end,.117*size,[1.62,.74,.54],phase,mouth);
  }
 }
 let far=0;
 function grow(branch,parent){
  const steps=Math.max(3,Math.ceil(branch.length*h/(white?.085:.045)));
  // The portion in contact with the winding has a straight load axis.
  // Beyond the first fork the original crown determines every bend.
  const bearing=branch===tree&&g.footprint;
  let a=point(branch.base);
  for(let i=1;i<=steps;i++){
   const tip=bearing?branch.base.clone().lerp(branch.end,i/steps):branch.at(i/steps).p;
   const b=point(tip),profile=branch.at((i-.5)/steps);
   // Select similarly gauged stock through the shank. Leave the palm
   // free to flare out to its natural width at the first fork.
   const gauge=branch===tree&&c.gauge;
   let width=h*profile.width;
   if(bearing)width=gauge;
   else if(gauge)width=gauge+Math.max(0,width-gauge)*Math.max(0,3*i/steps-2);
   const thickness=gauge||h*profile.depth;
   const dir=b.clone().sub(a),length=dir.length();
   const v=Math.min(1,.18+1.2*b.distanceTo(base)/h);
   const shade=white?[(.43+.56*v)*tint,.55+.46*v,.46+.54*v]:[(1.15+.43*v)*tint,rose+.13*v,.11+.135*v];
   segment(...a.toArray(),...b.toArray(),width,shade,.68,white?85:40,sectionOverlap);
   const e=rows.at(-1),w=dir.clone().cross(normal).normalize().multiplyScalar(width);
   const n=w.clone().cross(dir).normalize().multiplyScalar(thickness);
   if(bearing){
    e.radialScale=radialScale;
    w.multiplyScalar(radialScale);n.multiplyScalar(radialScale);
   }
   [e.bx,e.by,e.bz]=w.toArray();[e.nx,e.ny,e.nz]=n.toArray();
   // Every cross-section is a possible fracture and heat boundary.
   const mass=length*width*thickness*840*1.38;
   patch={id:c.sections.length,parent,mass,area:Math.PI*(width+thickness)*length,
    lobes:[rows.length-1],origin:a.toArray()};
   if(c.lamp)patch.moisture=.026; // The stranded cuttings start air-dry.
   parent=patch.id;c.sections.push(patch);
   e.boundR=length*.84+width+thickness;e.section=patch.id;
   g.mass+=mass;
   far=Math.max(far,b.distanceTo(base)+width);
   if(branch.feedingNodes?.includes(i)){
    const outward=side.clone().multiplyScalar(i%2?1:-1);
    polyp(b.clone().addScaledVector(outward,.88*width),outward);
    patch.mouth=true;
   }
   if(i===steps&&!branch.children.length){
    polyp(b,dir.normalize());
    patch.mouth=true;
   }
   a=b;
  }
  for(const child of branch.children)grow(child,parent);
 }
 grow(tree,-1);
 for(const k of c.sections){
  const e=rows[k.lobes[0]];
  k.index=item({x:e.cx,y:e.cy,z:e.cz,r:Math.sqrt(k.area/Math.PI),materialId:species.id,label:species.name});
 }
 g.r=far;
 const end=point(tree.end),stem=end.sub(base);
 g.shaft={cut:!!c.gauge,axis:stem.clone().normalize().toArray(),length:stem.length(),r:c.gauge||1.33*h*tree.at(.18).depth};
}

export function growCrown(site,random,begin,segment,item,rows,bed){
 const {x,y,z,a,h,lamp}=site,root=new Vector3(x,y+(lamp?.002:-.008),z);
 const colony={id:x+','+z,speciesId:lamp?null:site.white?antlerCoral.id:crownCoral.id,x,y,z,h,bank:site.bank,viewAngle:a+Math.PI/2};
 function material(tree,base,side,scale,gauge=0){
  const g=begin(base.x,base.z,scale,0,!lamp);
  g.baseH=base.y;
  if(gauge&&bed)g.footprint={r:gauge,height:tree.length*scale};
  g.coral={colony,gauge,attached:!lamp,shed:lamp,lamp,sections:[]};
  g.sections=g.coral.sections;
  emitSkeleton(g,tree,base,side,scale,random,segment,item,rows);
  return g;
 }
 if(!lamp){
  const tree=site.white?antlerGrowth(site,random):crownGrowth(random);
  colony.mouths=tree.tips+(tree.feedingNodes?.length??0);
  return material(tree,root,across(a),h);
 }
 // Pack real cuttings about one central shaft. There is no bundle body.
 const radius=shankFraction*h,waist=.24*h;
 // Allow for the visible radius of the first flared section at the fork.
 const flare=Math.sqrt(propRadiusSquared)*radius;
 let clearance=Infinity;
 colony.arms=[];
 for(let i=0;i<7;i++){
  const tree=cutting(crownGrowth(random),random);
  const dir=across(a+tau*(i-1)/6);
  const base=root.clone().addScaledVector(dir,i?2*radius:0);
  // Each shaft has settled into the local relief under its own weight.
  if(bed)base.y=bed.height(base.x,base.z);
  // Choose stock with sufficient straight length to pass both turns
  // below the fork, including any difference in footing.
  const length=bed?hitchClearance(radius)+flare+root.y-base.y:0;
  const scale=Math.max(h*(.86+.21*random())/tree.extent,length/tree.length);
  const g=material(tree,base,dir,scale,radius);
  colony.arms.push(g.id);
  if(bed)clearance=Math.min(clearance,base.y+g.shaft.length-flare);
 }
 colony.cord=windCord(root,colony.viewAngle,radius,waist,begin,segment,item,rows,clearance);
}

export function withdrawn(e){
 if(e.spent||e.severed)return true;
 if(!e.polyp)return false;
 const c=e.anchor.coral;
 return c.shed||c.loss>=e.polyp;
}
