import {faceFinish,budOffset,distalBit,leafFacesGLSL,cuticleGLSL,bladeFrameGLSL,veinGLSL} from './leaf-faces.js';
import {terminalSpray,taperedWood} from './terminal-sprays.js';
import {flutedWood,branchingSpray} from './woodland-form.js';
import {projectionGLSL} from './vertex-wobble.js';
import {leafCohort,leafLifeGLSL,packLeafTraits} from './coastal-leaf-life.js';
import {coastalStudy,usesCoastalCurves} from './coastal-curves.js';
import {columnGLSL} from './coastal-water-column.js';
import {seasonalMarks,plantWindow,growthOnDay,seasonVertex} from './coastal-phenology.js';
import {coastalDustGLSL} from './coastal-brush.js';
import * as T from 'three';
import {pixelScale} from './gaussian-budget.js';
import {crownSource,crownCut,survivingCrown,writeCrownCuts} from './crown-budget.js';
import {crownFootprint,fitStands} from './stand-lod.js';
import {ReedTransparency} from './reed-transparency.js';
import {waveHeight} from './wave-surface.js';
import {medium} from './water-optics.js';
import {visibleCanopyTiles,canopyFadeGLSL} from './canopy-rings.js';
import {CanopyStream} from './canopy-stream.js';
import {REED_TILE} from './wetland.js';
import {CoastalGroundContact} from './coastal-ground-contact.js';
import {reedRootCache} from './reed-root-cache.js';
import {groundGridTriangleHeight,wetlandSurfaceGLSL,wetlandSurfaceUniforms} from './wetland-surface.js';
import {crownScale} from './coastal-succession.js';
import {COASTAL_SPECIES,SPECIES_BY_ID} from './coastal-flora.js';
import {

 cameraCoarseningFactor,
 fitCovarianceEllipsoids,
 fnvTiles,
 horizonStandsForCell,
 isPrimaryCoastalMark,
 lodRangesForMaxDist
} from './coastal-lod.js';
import {padSurface} from './prickly-pear.js';
import {markProfile,ribbonWidth} from './gaussian-marks.js';
import {MAX_ACTIVE_CROWNS,instancedReed,crownTransform,plantedCrown,reedPartMatrix} from './reed-stand.js';

const fineEnd=18,nearEnd=52,farEnd=280;

function emptyLobeGeometry(){
 const g=new T.InstancedBufferGeometry();
 g.setIndex([]);
 for(const [key,n] of [['position',3],['along',3],['sideways',3],['quadLod',4],['tint',3],['foliageOptics',3],['skin',4],['leafRoot',4],['leafAxis',3]])
  g.setAttribute(key,new T.Float32BufferAttribute([],n));
 g.instanceCount=0;
 return g;
}

function horizonQuadGeometry(){
 const g=new T.InstancedBufferGeometry();
 g.setIndex([0,1,2,0,2,3]);
 const zeros3=new Float32Array(12),zeros4=new Float32Array(16),roots=new Float32Array(16).fill(-1);
 for(let i=0;i<4;i++){roots[i*4]=0;roots[i*4+1]=0;roots[i*4+2]=0;}
 g.setAttribute('position',new T.Float32BufferAttribute(zeros3,3));
 g.setAttribute('along',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));
 g.setAttribute('sideways',new T.Float32BufferAttribute([1,0,0,1,0,0,1,0,0,1,0,0],3));
 g.setAttribute('quadLod',new T.Float32BufferAttribute([-1,-1,0,0.82,1,-1,0,0.82,1,1,0,0.82,-1,1,0,0.82],4));
 g.setAttribute('tint',new T.Float32BufferAttribute([1,1,1,1,1,1,1,1,1,1,1,1],3));
 g.setAttribute('foliageOptics',new T.Float32BufferAttribute([0.26,0.85,0.80,0.26,0.85,0.80,0.26,0.85,0.80,0.26,0.85,0.80],3));
 g.setAttribute('skin',new T.Float32BufferAttribute(zeros4,4));
 g.setAttribute('leafRoot',new T.Float32BufferAttribute(roots,4));
 g.setAttribute('leafAxis',new T.Float32BufferAttribute(zeros3,3));
 g.instanceCount=0;
 return g;
}

function covarianceGeometry(asset,materials,compact){
 const species=asset.speciesId??asset.id?.replace(/^example-/,'');
 const ellipsoids=fitCovarianceEllipsoids(asset,materials,id=>plantWindow(species,id),compact);
 if(!ellipsoids.length)return emptyLobeGeometry();
 const positions=[],axes=[],sides=[],quadLods=[],colors=[],optics=[],roots=[],hingeAxes=[],skins=[],indices=[];
 for(const e of ellipsoids){
  const first=positions.length/3;
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   positions.push(...e.center);
   axes.push(...e.axis);
   sides.push(...e.width);
   quadLods.push(x,y,e.densityScale??1,e.soft);
   colors.push(...e.tint);
   optics.push(e.translucency,e.ao,e.thirdRatio,e.season??0);
   skins.push(0,0,0,0);
   roots.push(0,0,0,-1);
   hingeAxes.push(0,0,0);
  }
  indices.push(first,first+1,first+2,first,first+2,first+3);
 }
 const g=new T.InstancedBufferGeometry();g.setIndex(indices);
 for(const [key,data,n] of [['position',positions,3],['along',axes,3],['sideways',sides,3],['quadLod',quadLods,4],['tint',colors,3],['foliageOptics',optics,4],['skin',skins,4],['leafRoot',roots,4],['leafAxis',hingeAxes,3]])
  g.setAttribute(key,new T.Float32BufferAttribute(data,n));
 g.instanceCount=0;return g;
}

export function crownGeometry(asset,materials,lod,study=null,compact=false,live=false){
 if(lod!==0)study=null;
 let curves=0;
 if(lod===3)return horizonQuadGeometry();
 const coastalCrown=asset.parts.some(p=>p.marks?.length>1);
 if(lod===2&&coastalCrown)return covarianceGeometry(asset,materials,compact);
 const species=asset.speciesId??asset.id?.replace(/^example-/,'');
 const coarse=lod===2;
 const positions=[],axes=[],sides=[],quadLods=[],colors=[],optics=[],roots=[],hingeAxes=[],skins=[],indices=[],secondaryIndices=[];
 const matMap=new Map(materials.map(m=>[m.id,m]));
 const terminal=asset.ecology?.terminalSprays;
 const finish=terminal?faceFinish(matMap.get(asset.ecology.sprayMaterial)):0;
 const color=id=>new T.Color(matMap.get(id)?.color??'#778349');

 // Estimate crown vertical span for subtle basal self-occlusion gradient without altering
 // single-segment diagnostic shapes (where crownSpan is tiny or single part).
 let crownTop=0.5;
 for(const p of asset.parts){
  const m=reedPartMatrix(p),stem=p.stamps[0],L=2*stem.size[1];
  const tip=new T.Vector3(0,L,0).applyMatrix4(m);
  crownTop=Math.max(crownTop,tip.y);
 }
 const useAO=coastalCrown;
 const useTint=useAO;

 for(const [index,p] of asset.parts.entries()){
  const m=reedPartMatrix(p),stem=p.stamps[0],length=2*stem.size[1];
  const cohort=live&&leafCohort(asset,p);
  const children=asset.parts.filter(part=>part.joint?.parentId===p.id);
  const child=children.length===1?asset.parts.indexOf(children[0]):-1;
  const parent=asset.parts.findIndex(part=>part.id===p.joint?.parentId);
  function lobe(start,end,width,side,tint,hinge=null,translucency=0,thick=0.56,fadeAt=0,growTo=1,blade=0){
   const y=hinge?.mount??(start.y+end.y)*.5;
   const atBase=parent>=0&&(child<0||y<length*.5),neighbor=atBase?parent:child;
   const distance=atBase?y:length-y;
   const blend=neighbor<0?0:.5*(1-Math.min(1,Math.max(0,distance/(.36*length))))**2;
   const from=start.clone().applyMatrix4(m),to=end.clone().applyMatrix4(m);
   const axis=to.clone().sub(from).multiplyScalar(coastalCrown?.54:.64);
   if(axis.lengthSq()<1e-9)return;
   const across=side.clone().transformDirection(m).multiplyScalar(width);
   const center=from.lerp(to,.5),first=positions.length/3;
   const distanceAlong=cohort&&hinge?start.distanceTo(hinge.origin)+end.distanceTo(hinge.origin):0;
   const age=cohort?cohort(hinge?.mark,hinge?Math.min(1,distanceAlong/(2*hinge.mark.length)):T.MathUtils.clamp(.5*(start.y+end.y)/length,0,1)):0;
   const ao=coastalCrown?(.72+.24*Math.min(1,Math.max(0,center.y/crownTop))):1.0;
   const extra=hinge?.emergence?budOffset(center,hinge.emergence)
    :blade&&finish?finish-(blade===2?distalBit:0):0;
   for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    positions.push(...center.toArray());axes.push(...axis.toArray());sides.push(...across.toArray());
    roots.push(...(hinge?.root??[0,0,0]),hinge?.index??-1);hingeAxes.push(...(hinge?.side??[0,0,0]));
    if(terminal)hingeAxes.push(extra);
    skins.push(Math.max(0,neighbor),blend,atBase?index:Math.max(0,child),index);
    quadLods.push(x,y,fadeAt,growTo);colors.push(...tint.toArray());if(live)colors.push(age);optics.push(translucency,ao,thick,hinge?.season??0);
   }
   const target=coastalCrown&&lod===0&&fadeAt>0.005?secondaryIndices:indices;
   target.push(first,first+1,first+2,first,first+2,first+3);
  }
  // Negative thickness identifies a cross-section. Its two quad coordinates
  // carry the radial offset instead of a Gaussian support corner.
  function surface(tint,hinge,trans,fade){
   return (path,steps,ringSize)=>{
    const target=fade>.005?secondaryIndices:indices;
    study.sweep(path,steps,ringSize,({point,tangent,side,radius},t,x,z)=>{
     const y=hinge?.mount??point.y,base=parent>=0&&(child<0||y<length*.5),other=base?parent:child;
     const blend=other<0?0:.5*(1-T.MathUtils.clamp((base?y:length-y)/(.36*length),0,1))**2;
     const center=point.clone().applyMatrix4(m),id=positions.length/3;
     positions.push(...center.toArray());
     axes.push(...tangent.clone().transformDirection(m).multiplyScalar(.01).toArray());
     sides.push(...side.clone().transformDirection(m).multiplyScalar(radius).toArray());
     roots.push(...(hinge?.root??[0,0,0]),hinge?.index??-1);hingeAxes.push(...(hinge?.side??[0,0,0]));
     skins.push(Math.max(0,other),blend,base?index:Math.max(0,child),index);
     quadLods.push(x,z,fade,1.18);
     colors.push(...tint.clone().multiplyScalar(.82+.18*t+(ringSize<=3?.06*x:0)).toArray());
     if(live)colors.push(cohort?cohort(hinge?.mark,t):0);
     optics.push(trans,.72+.24*T.MathUtils.clamp(center.y/crownTop,0,1),ringSize<=3?-1:-2,hinge?.season??0);
     return id;
    },target);
   };
  }
  const right=new T.Vector3(1,0,0),up=new T.Vector3(0,1,0);
  const cane=color(stem.materialId),basalTone=useTint?cane.clone().multiplyScalar(.82):cane;
  const isWoody=stem.materialId==='pine-bark'||stem.materialId==='scrub-bark'||stem.materialId==='palm-trunk';
  const sections=coastalCrown?(lod===1?(isWoody?2:3):(isWoody?4:5)):(coarse?2:lod===1?4:10);
  const stemBaseW=coastalCrown&&lod===1?(isWoody?1.06:1.18):1.0;
  const stemGrow=coastalCrown?(lod===0?(isWoody?1.06:1.18):lod===1?1.12:1.0):1.0;
  const pad=p.id.startsWith('pad-')&&p.marks.find(mark=>mark.id.startsWith('cladode-face-'));
  const branching=asset.ecology?.branchingSprays;
  if(terminal)taperedWood(p,length,stem.size[0],lod,lobe);
  else if(branching)flutedWood(p,length,stem.size[0],lod,lobe);
  else if(pad)padSurface(pad,p.marks.find(mark=>mark.id.startsWith('areole-field-')),lod,lobe);
  else if(!study?.stem({length,right,up,radius:stem.size[0],emit:surface(cane,null,0,0)}))for(let k=0;k<sections;k++){
   const t=(k+.5)/sections;
   lobe(up.clone().multiplyScalar(length*k/sections),up.clone().multiplyScalar(length*(k+1)/sections),
    stem.size[0]*(isWoody?(.64-.05*t):(.57-.13*t))*stemBaseW,right,cane.clone().lerp(basalTone,(1-t)*.55),null,0,.56,0,stemGrow);
  }
  if(!lod&&!branching&&!terminal)for(const mark of p.marks){
   if(!mark.id.startsWith('leaf-'))continue;
   const y=mark.root[1],r=stem.size[0];
   lobe(up.clone().multiplyScalar(Math.max(0,y-.42*r)),up.clone().multiplyScalar(y+.42*r),
    r*.72,right,cane.clone().lerp(basalTone,.35),null,0,.58,coastalCrown?0.35:0,1);
  }
  for(const [j,mark] of seasonalMarks(species,p).entries()){
   if(pad&&(mark===pad||mark.id.startsWith('areole-field-')))continue;
   const isDab=mark.kind==='dab';
   const spike=mark.id.startsWith('spikelet')||mark.id.startsWith('oat-')||mark.id.startsWith('panicle-');
   const isWoodyLeaf=mark.materialId==='oak-leaf'||mark.materialId==='pine-needle'||mark.materialId==='myrtle-leaf'||mark.materialId==='rosemary-needle';
   const primary=branching||terminal||mark.seasonHinge!==undefined||isPrimaryCoastalMark(mark,j);
   if(coastalCrown){
    if(lod===1&&!primary)continue;
   }else{
    if(coarse&&(spike?j%3!==0:j%2!==0)||lod===1&&spike&&j%2!==0)continue;
   }
   const secondaryFade=0.14+0.80*(((j*0.381966011+0.17)%1));
   const root=new T.Vector3(...mark.root),axis=new T.Vector3(...mark.axis),normal=new T.Vector3(...mark.up);
   const side=axis.clone().cross(normal).normalize(),profile=markProfile(mark),tint=mark.color?new T.Color(mark.color):color(mark.materialId);
   const markMat=matMap.get(mark.materialId);
   const rough=markMat?.roughness??0.7;
   const hinge={origin:root,mark,season:plantWindow(species,mark.id),index:mark.seasonHinge??j,mount:root.y,root:root.clone().applyMatrix4(m).toArray(),side:side.clone().transformDirection(m).toArray()};
   if(terminal&&(mark.materialId===asset.ecology.sprayMaterial||mark.seasonHinge!=null)){
    terminalSpray(hinge,axis,normal,side,tint,asset.ecology.sprayLeafLength,lod,lobe,m);
    continue;
   }
   if(branching&&branchingSpray(hinge,axis,normal,side,tint,asset.ecology.sprayLeafLength,lod,lobe))continue;
   if(isDab){
    const tangent=axis.clone().addScaledVector(normal,.48*mark.curl).normalize();
    const n=side.clone().cross(tangent).normalize();
    const tip=root.clone().addScaledVector(tangent,mark.length);
    const trans=coastalCrown?(rough<0.55?0.26:0.16):0.0;
    const baseScale=coastalCrown&&lod===1?1.08:0.76;
    const halfW=mark.length*mark.width*baseScale;
    const fadeAt=coastalCrown&&lod===0&&!primary?secondaryFade:0;
    const growTo=coastalCrown?(lod===0?(primary?1.42:1.0):1.18):1.0;
    lobe(root,tip,halfW,side,tint.clone().multiplyScalar(.96+.08*Math.cos(j*1.7)),hinge,trans,.58,fadeAt,growTo);
    if(!lod&&mark.width>.48){
     lobe(root,tip,halfW*.58,n,tint.clone().multiplyScalar(.92),hinge,trans,.58,coastalCrown?0.45:0,1);
    }
    continue;
   }
   const curve=t=>root.clone().addScaledVector(axis,mark.length*t).addScaledVector(normal,mark.length*mark.curl*.48*t*t);
   const leafLength=asset.ecology?.sprayLeafLength;
   if(leafLength&&isWoodyLeaf&&mark.id.startsWith('leaf-')){
    // One flexible shoot per hinge. Alternate leaves along its bent
    // axis, grouping neighbours into a single lobe on longer shoots.
    // The fitted distance levels sample these same lobes.
    const count=lod?3:Math.max(3,Math.min(7,Math.ceil(mark.length/leafLength)));
    const fade=primary?0:secondaryFade;
    const blade=Math.min(.44*mark.length,Math.max(leafLength,1.65*mark.length/count));
    const end=1-.61*blade/mark.length;
    lobe(root,curve(end),.008,side,cane,hinge,0,.8,fade,1);
    for(let k=0;k<count;k++){
     const t=end*(.19+.81*k/(count-1)),phase=j*2.4+k*2.92;
     const across=side.clone().multiplyScalar(Math.cos(phase)).addScaledVector(normal,Math.sin(phase));
     const petiole=curve(t);
     const tip=curve(t+.66*blade/mark.length).addScaledVector(across,k===count-1?0:.76*blade);
     const width=blade*mark.width*(lod?1.24:1);
     const edge=axis.clone().cross(across).normalize();
     lobe(petiole,tip,width,edge,tint,hinge,.33,.37,fade,1.31);
    }
    continue;
   }
   const narrowMark=isWoodyLeaf||mark.materialId==='rush-stem'||mark.id.startsWith('areole-')||mark.id.startsWith('plate-')||mark.id.startsWith('buttress-');
   const divisions=coastalCrown?(lod===1?(spike||isWoodyLeaf||narrowMark?1:2):(spike||isWoodyLeaf||narrowMark?2:3)):(coarse?2:spike?(lod?1:3):lod?5:9);
   const lanes=lod||spike||(coastalCrown&&narrowMark)?[0]:[-1,0,1];
   const ribbon=(t,lane)=>{
    const w=mark.length*mark.width*(.045+.955*ribbonWidth(t,...profile));
    return curve(t).addScaledVector(side,lane*.56*w).addScaledVector(normal,Math.abs(lane)*.14*w);
   };
   // A peeling marginal fibre moves and tears with its blade.
   if(mark.edgeFibres&&!lod){
    const sign=j%2?1:-1,t=.3+.51*((j*.618+.13)%1);
    let start=ribbon(t,sign*1.32);
    const anchor=start.clone(),coils=5.4+2.7*((j*.414+.55)%1);
    for(let i=1;i<=9;i++){
     const u=i/9,a=u*coils,L=mark.length;
     const end=anchor.clone().addScaledVector(side,sign*L*(.036*u+.017*Math.sin(a)))
      .addScaledVector(normal,L*.021*(1-Math.cos(a))).addScaledVector(axis,L*(.112*u+.018*Math.sin(a)));
     lobe(start,end,L*.0019,side,new T.Color('#e1d4ae'),hinge,.13,.88,.45,1);
     start=end;
    }
   }
   const trans=coastalCrown?(spike?0.52:(rough<0.60?0.36:0.46)):0.0;
   if(study&&!spike){
    const fade=primary?0:secondaryFade;
    if(study.leaf({mark,emit:surface(tint,hinge,trans,fade),
     stroke:(a,b,w,side,value)=>lobe(a,b,w,side,tint.clone().multiplyScalar(value),hinge,trans,.56,fade,1.18)})){
     curves++;continue;
    }
   }
   if(spike&&!lod){
    const grain=curve(.77),tip=curve(1);
    const spFade=coastalCrown?(primary?0.55:secondaryFade):0;
    lobe(grain,tip,mark.length*mark.width*.83,side,tint.clone().multiplyScalar(.74+.14*Math.cos(j*2.4)),hinge,trans,.56,spFade,1);
    lobe(tip,curve(1.16),mark.length*.008,side,tint.clone().lerp(cane,.24),hinge,trans,.56,spFade,1);
   }
   const singleLaneTarget=coastalCrown&&lod===1?(compact==='fitted'?1.27:1.56):1.0;
   const broadCenterMatch=0.56/0.31;
   for(let k=0;k<divisions;k++)for(const lane of lanes){
    const t=(k+.5)/divisions;
    const laneMult=lanes.length===1?(coastalCrown?.56*singleLaneTarget:.53):.31;
    const width=mark.length*mark.width*(.045+.955*ribbonWidth(t,...profile));
    const shade=tint.clone().multiplyScalar((.80+.20*t)*(lane<0?.84:lane>0?1.01:1.19));
    if(spike)shade.lerp(cane,.19*(1-t));
    const across=side.clone().addScaledVector(normal,lane*.22).normalize();
    let fadeAt=0,growTo=1;
    if(coastalCrown){
     if(lod===0){
      const isCenterPrimary=primary&&lane===0;
      if(isCenterPrimary){
       fadeAt=0;
       growTo=lanes.length===1?1.56:broadCenterMatch*1.48;
      }else{
       fadeAt=lane!==0?Math.min(0.88,0.22+0.36*(k/Math.max(1,divisions-1))):secondaryFade;
       growTo=1.0;
      }
     }else if(lod===1){
      fadeAt=0;
      growTo=1.18;
     }
    }
    lobe(ribbon(k/divisions,lane),ribbon((k+1)/divisions,lane),width*laneMult,across,shade,hinge,trans,.56,fadeAt,growTo);
   }
  }
 }
 const primaryCount=indices.length;
 const allIndices=secondaryIndices.length?indices.concat(secondaryIndices):indices;
 const g=new T.InstancedBufferGeometry();g.setIndex(allIndices);
 for(const [key,data,n] of [['position',positions,3],['along',axes,3],['sideways',sides,3],['quadLod',quadLods,4],['tint',colors,live?4:3],['foliageOptics',optics,4],['skin',skins,4],['leafRoot',roots,4],['leafAxis',hingeAxes,terminal?4:3]])
  g.setAttribute(key,new T.Float32BufferAttribute(data,n));
 g.userData.primaryIndexCount=coastalCrown&&lod===0?primaryCount:0;
 g.userData.fullIndexCount=allIndices.length;
 if(study)g.userData.curves=curves;
 g.instanceCount=0;return g;
}

 const expandSection=`
  vec3 radial=normalize(cross(width,axis))*length(width);
  world+=width*quadLod.x+radial*quadLod.y;
  if(foliageOptics.z< -1.5)width=width*quadLod.y-radial*quadLod.x;
 `;
export const ecoFloraGLSL=`
 vec3 applyEcoFlora(vec3 col,vec3 sitePos){
  if(abs(ecoFloraA.x-1.)<.001&&abs(ecoFloraA.y-1.)<.001&&ecoFloraA.z<.001&&ecoFloraA.w<.001&&dot(ecoFloraB,ecoFloraB)<.0001)return col;
  float lum=dot(col,vec3(.299,.587,.114));
  float isEvergreen=smoothstep(.26,.11,lum)*smoothstep(-.01,.04,col.g-col.r*.85);
  float isRosy=smoothstep(.015,.08,min(col.r-col.g,col.b-col.g*.72));
  float isBloom=clamp(smoothstep(.04,.16,col.b-col.g)+smoothstep(.08,.22,col.r-col.b)*smoothstep(.16,.38,lum),0.,1.);
  float herb=clamp(1.-isEvergreen-isRosy*.65,0.,1.);
  float vigor=mix(ecoFloraA.x,ecoFloraA.y,smoothstep(.55,-.15,sitePos.y));
  float stress=clamp(ecoFloraA.z*.62+ecoFloraA.w*.68,0.,1.)*herb;
  vec3 outC=col*(.88+.14*clamp(vigor,.45,1.45));
  vec3 cured=vec3(dot(outC,vec3(.36,.42,.22)))*vec3(1.18,1.04,.74);
  outC=mix(outC,cured,stress*.42);
  float springF=clamp(ecoFloraB.x,0.,1.),autumnF=clamp(ecoFloraB.z,0.,1.),winterF=clamp(ecoFloraB.w,0.,1.);
  outC=mix(outC,outC*vec3(.92,1.12,.94),springF*herb*.32);
  outC=mix(outC,outC*vec3(1.16,1.02,1.14)+vec3(.025,.005,.04),springF*isBloom*.45);
  outC=mix(outC,outC*vec3(1.12,.96,.78),autumnF*herb*.34);
  outC=mix(outC,outC*vec3(1.24,.82,1.18)+vec3(.035,0.,.025),autumnF*isRosy*.65);
  vec3 straw=vec3(dot(outC,vec3(.38,.44,.18)))*vec3(1.22,1.08,.76);
  outC=mix(outC,straw,winterF*herb*.58);
  outC=mix(outC,outC*.78,winterF*isBloom*.45);
  return clamp(outC,vec3(0.),vec3(1.5));
 }
`;

// The same filtered, plant-local wind matrices drive full strokes and
// progressive splats in all passes. Transform the covariance axes too.
const reducedWindGLSL=`
 bool worldPose=skin.w<-.5 && skin.z<-.5;
 if(skin.w<-.5 && abs(skin.z)>.5){
  int row=int(abs(skin.z))-1;
  mat3 frame=basisAt(row);
  vec3 shift=texelFetch(poses,ivec2(3,row),0).xyz;
  if(leafRoot.w>=0.){
   int prior=int(leafRoot.w);
   float t=-1.-skin.w;
   frame=frame*(1.-t)+basisAt(prior)*t;
   shift=mix(shift,texelFetch(poses,ivec2(3,prior),0).xyz,t);
  }
  world=frame*world+shift;axis=frame*axis;width=frame*width;
 }
`;

// Uncut plants use the ordinary row. A cut part has a spare angle row
// mapping each surviving leaf anchor to its fragment's exact pose. Both
// the visible and shadow passes use the same table.
const poseSectionGLSL=`
 int base=int(growthPose.y),row=base+int(skin.w);
 int table=int(texelFetch(poses,ivec2(1,row),0).w)-1;
 if(leafRoot.w<0.&&table>=0){gl_Position=vec4(2.);return;}
 int owner=row;
 if(table>=0)owner=int(texelFetch(angles,ivec2(int(leafRoot.w),table),0).r);
 mat3 frame=basisAt(owner);vec3 shift=texelFetch(poses,ivec2(3,owner),0).xyz;
 if(table<0&&skin.y>0.&&texelFetch(poses,ivec2(3,base+int(skin.z)),0).w>.5){
  int next=base+int(skin.x);
  frame=frame*(1.-skin.y)+basisAt(next)*skin.y;
  shift=mix(shift,texelFetch(poses,ivec2(3,next),0).xyz,skin.y);
 }
 if(leafRoot.w>=0.){
  float angle=texelFetch(angles,ivec2(int(leafRoot.w),row),0).r;
  if(angle>9.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float co=cos(angle),si=sin(angle);
  world=leafRoot.xyz+rotateLeaf(world-leafRoot.xyz,co,si);axis=rotateLeaf(axis,co,si);width=rotateLeaf(width,co,si);
 }
 world=frame*world+shift;axis=frame*axis;width=frame*width;
`;

 const reedVertex=wetlandSurfaceGLSL+`
 #if defined(WRITE_PROJECTION) || defined(READ_PROJECTION)
 uniform ivec2 projectionSpan;
 ivec2 projectionCell(){
  int i=projectionSpan.x+gl_InstanceID*projectionSpan.y+gl_VertexID/4;
  return ivec2(i%1024,i/1024);
 }
 #endif
 #ifdef WRITE_PROJECTION
 uniform vec2 projectionSize;
 flat out vec4 centerBlend,axisSoft,widthRatio,conic;
 #endif
 #ifdef READ_PROJECTION
 uniform highp sampler2D projectedCenter,projectedAxis,projectedWidth,projectedShape;
 #endif
 uniform vec4 marineAir;
 attribute vec3 along,sideways;attribute vec4 leafAxis;
 ${leafFacesGLSL}
 attribute vec4 tint;attribute vec4 foliageOptics,growthPose;
 #ifndef REED_RANGE_ONLY
  uniform vec3 rootSandColor;
  varying vec4 vRootSand;varying float vDustSpan;
 #endif
 ${seasonVertex}
 #ifdef ISLAND_GRID
  attribute vec4 rootDelta;
  #define leafSite rootDelta.yzw
  #define rootLift rootDelta.x
 #else
  attribute float rootDelta;
  #define rootLift rootDelta
 #endif
 attribute vec4 quadLod,skin,leafRoot,site,siteTrait,siteSlope;
 #ifdef LIVE_FIRE
 uniform int scarCount;
 uniform vec3 burnedRoots[12];
 #endif
 uniform bool coastalResolveAir;uniform bool continuousCanopy;uniform float minCrownRange;
 // Share exactly complementary weights across each pair of tiers.
 float standWeight(float limit,float d){limit=max(limit,minCrownRange);return smoothstep(limit*.69,limit,d);}
 float skylineWeight(float d){return smoothstep(190.,310.,d);}
 uniform vec2 viewport,clipHeights;uniform float reedWindTime,reedWindAmp,lodSpeedScale,hazeDensity;uniform vec4 horizonWind,ecoFloraA,ecoFloraB;uniform int reedWaterSide;uniform bool reedMirrorPass;uniform sampler2D poses,angles;
 #if defined(CRISP_FOLIAGE) && REED_LOD < 2
 varying vec3 vBrush;
 #endif
 varying vec2 gaussian;varying vec3 worldPoint;varying float coverageScale,reedDepth,vSoft;
 #if !defined(REED_RANGE_ONLY) && !defined(REED_LIGHT_VERT)
 varying vec3 dye,normalW,vOptics;varying float haze;
 #endif
 #ifdef REED_LIGHT_VERT
 varying vec3 vLit;
 #if REED_LOD < 2
  varying vec4 vCuticle;
 #endif
 #endif
 vec3 turn(vec3 v,float c,float s){return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
 vec3 rotateLeaf(vec3 v,float c,float s){return c*v+cross(leafAxis.xyz,v)*s+leafAxis.xyz*dot(leafAxis.xyz,v)*(1.-c);}
 mat3 basisAt(int row){return mat3(texelFetch(poses,ivec2(0,row),0).xyz,texelFetch(poses,ivec2(1,row),0).xyz,texelFetch(poses,ivec2(2,row),0).xyz);}
 float perceptualFade(float t){return t<=0.?0.:-log(max(.045,1.-.95*clamp(t,0.,1.)))/2.9957323;}
${ecoFloraGLSL}
${leafLifeGLSL}
 void main(){
  #if defined(CURVE_STUDY) && REED_LOD == 0
   bool swept=foliageOptics.z<0.;
  #else
   const bool swept=false;
  #endif

  float distanceToRoot=length(cameraPosition-site.xyz);
  #ifndef REED_RANGE_ONLY
   vec3 nW,dCol,optics;
  #endif
  #if REED_LOD == 3
   float tIn=perceptualFade(smoothstep(220.,355.,distanceToRoot));
   float tOut=perceptualFade(1.-smoothstep(760.,1150.,distanceToRoot));
   if(continuousCanopy){
    bool localStand=rootLift>0.;
    tIn=localStand?standWeight(rootLift,distanceToRoot):skylineWeight(distanceToRoot);
    tOut=1.-skylineWeight(distanceToRoot);
    ${canopyFadeGLSL}
   }
   float organ=organGrowth(skin.x,site.xz);
   float hIntact=clamp(horizonWind.w,.22,1.);
   float effHalfH=growthPose.y*mix(.42,1.,hIntact);
   float effRadXZ=growthPose.x*mix(.58,1.,hIntact);
   float floorDensity=continuousCanopy&&rootLift>0. ? .035 : .15;
   float blend=organ*organ*tIn*tOut*max(floorDensity,growthPose.z)*mix(.42,1.,hIntact);
   if(blend<=.001||effRadXZ<=.00001){gl_Position=vec4(2.,2.,2.,1.);return;}
   vec2 leanVec=vec2(siteSlope.x,siteSlope.y)+horizonWind.xy*horizonWind.z;
   vec3 world=site.xyz+vec3(horizonWind.x*horizonWind.z*effHalfH*.4,(effHalfH-growthPose.y)*.45,horizonWind.y*horizonWind.z*effHalfH*.4);
   vec3 axis=vec3(leanVec.x*effHalfH,effHalfH,leanVec.y*effHalfH);
   vec3 width=vec3(cos(site.w),0.,sin(site.w))*effRadXZ;
   #ifdef ISLAND_GRID
    // Wind shears a rooted stand in proportion to stem height. Both
    // horizontal axes describe the spread of roots, independent of lean.
    vec3 third=vec3(width.z,0.,-width.x)*siteSlope.z;
   #else
    vec3 third=normalize(cross(axis,width))*length(width)*siteSlope.z;
   #endif
   float reach=3.*(length(axis)+length(width));
   if(reedWaterSide<0 && world.y-reach>clipHeights.y){gl_Position=vec4(2.,2.,2.,1.);return;}
   vSoft=clamp(siteSlope.w,.20,.94);
   #ifndef REED_RANGE_ONLY
    nW=normalize(mix(normalize(cross(width,axis)),vec3(0.,1.,0.),.35*vSoft));
    vec3 pigment=siteTrait.yzw;
    // A remote mixed stand keeps its blades when the flower heads fade.
    if(skin.x<0.)pigment=mix(skin.yzw,pigment,organGrowth(-skin.x,site.xz));
    dCol=applyEcoFlora(pigment,site.xyz);
    #ifdef ISLAND_GRID
     // Distant stands span the full range of retained leaf ages.
     dCol=(ageLeaf(dCol,.22,site.xz)+ageLeaf(dCol,.55,site.xz)+ageLeaf(dCol,.86,site.xz))/3.;
    #endif
    optics=vec3(.26,siteTrait.x,siteSlope.z);
   #endif
  #else
   if(reedWaterSide<0 && site.y>clipHeights.y+.65){gl_Position=vec4(2.,2.,2.,1.);return;}
   #ifdef READ_PROJECTION
    ivec2 cell=projectionCell();
    vec4 mark=texelFetch(projectedCenter,cell,0);
    float blend=mark.w;
    if(blend<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec4 majorAxis=texelFetch(projectedAxis,cell,0);
    vec3 world=mark.xyz,axis=majorAxis.xyz,width=texelFetch(projectedWidth,cell,0).xyz;
    vSoft=majorAxis.w;
   #else
   float maxRange=siteTrait.w>1.?siteTrait.w:${farEnd.toFixed(1)};
   float treeF=clamp((maxRange-195.)/175.,0.,1.);
   float effDist=distanceToRoot*lodSpeedScale;
   float dFine=mix(6.5,12.,treeF);
   float d01Lo=mix(11.5,23.,treeF),d01Hi=mix(19.,38.,treeF);
   float d12Lo=mix(28.,58.,treeF),d12Hi=mix(46.,94.,treeF);
   float t01=smoothstep(d01Lo,d01Hi,effDist);
   float t12=smoothstep(d12Lo,d12Hi,effDist);
   float tOut=perceptualFade(1.-smoothstep(maxRange*.68,maxRange,distanceToRoot));
   if(continuousCanopy){
    float localWeight=maxRange<310.?standWeight(maxRange,distanceToRoot):0.;
    tOut=(1.-localWeight)*(1.-skylineWeight(distanceToRoot));
   }
   float widthGrow=1.;
   #if REED_LOD == 0
    float detailProg=reedMirrorPass?1.:smoothstep(dFine,d01Lo,effDist);
    float fineVis=quadLod.z>.005?perceptualFade(1.-smoothstep(max(0.,quadLod.z-.24),min(1.,quadLod.z+.08),detailProg)):1.;
    if(quadLod.z<=.005)widthGrow=mix(1.,quadLod.w,detailProg);
    float blend=(1.-t01)*fineVis;
    vSoft=0.;
   #elif REED_LOD == 1
    widthGrow=mix(1.,quadLod.w,smoothstep(d01Hi,d12Lo,effDist));
    float blend=t01*(1.-t12);
    vSoft=.14*t12;
   #else
    float blend=t12*tOut*max(.08,quadLod.z);
    vSoft=quadLod.w;
    if(continuousCanopy&&skin.w<-.5){blend=t01*tOut*skin.x;vSoft=skin.y;}
   #endif
   if(blend<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
   vec3 world=position,axis=along,width=sideways*widthGrow;float size=growthPose.x;
   #if REED_LOD == 2
    if(continuousCanopy&&skin.w<-.5)world=leafRoot.xyz;
   #endif
   if(projectionMatrix[3][3]<.5&&abs(projectionMatrix[0][2])<.01&&abs(projectionMatrix[1][2])<.01){
    vec4 siteV=viewMatrix*vec4(site.xyz,1.);
    // A root can be outside the view while the camera is under a limb.
    float siteRad=4.2*size+1.8;
    #ifdef ISLAND_GRID
     siteRad=max(siteRad,(length(world)+length(axis)+length(width))*size+1.8);
    #endif
    float siteZ=-siteV.z;
    if(siteZ<-siteRad){gl_Position=vec4(2.,2.,2.,1.);return;}
    float effDepth=max(0.,siteZ);
    if(any(greaterThan(abs(siteV.xy),(effDepth+siteRad)/abs(vec2(projectionMatrix[0][0],projectionMatrix[1][1]))+siteRad))){
     gl_Position=vec4(2.,2.,2.,1.);return;
    }
   }
   float growth=organGrowth(foliageOptics.w,site.xz);
   if(growth<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
   #if defined(ISLAND_GRID) && REED_LOD < 2
    if(leafAxis.w>1.)world-=(1.-growth)*budVector(leafAxis.w);
   #endif
   axis*=growth;width*=growth;
   float c=cos(site.w),s=sin(site.w);
   #if REED_LOD < 2
    if(growthPose.y>=0.){
     ${poseSectionGLSL}
    }
    if(growthPose.z<.5){
     if(foliageOptics.y<.98){
      float seedA=fract(sin(dot(site.xz,vec2(127.1,311.7)))*43758.5453);
      float seedB=fract(seedA*17.31);
      float scaleXZ=.88+.24*seedA,scaleY=.90+.20*seedB;
      world.xz*=scaleXZ;axis.xz*=scaleXZ;width.xz*=scaleXZ;
      world.y*=scaleY;axis.y*=scaleY;width.y*=scaleY;
     }
     world=site.xyz+turn(world,c,s)*size;axis=turn(axis,c,s)*size;width=turn(width,c,s)*size;
     float relH=max(0.,world.y-site.y);
     if(useWetlandSurface){
      float latDist=length(world.xz-site.xz);
      float effConform=siteSlope.w;
      if(latDist>.65&&relH<.45)effConform=max(effConform,smoothstep(.65,1.35,latDist)*(1.-smoothstep(.18,.45,relH)));
      if(effConform<=.01){
       world.y+=(sandPatchActive && granular && wetlandLocalEdited(site.xz))?wetlandVertexSand(site.xz):rootLift;
      }else{
       float hSurf=landHeight(world.xz);
       world.y+=(hSurf-landHeight(site.xz))*effConform+wetlandSurfaceDelta(world.xz,hSurf);
      }
     }else if(siteSlope.w>.01){
      world.y+=((world.x-site.x)*siteSlope.x+(world.z-site.z)*siteSlope.y)*siteSlope.w;
     }
     float sway=.05*reedWindAmp*sin(reedWindTime*2.1+site.x*.45+site.z*.37);
     world.xz+=siteTrait.yz*(relH*relH*.13+relH*sway);
    }
   #else
    ${reducedWindGLSL}
    if(!worldPose){
    float intactF=clamp(growthPose.y,.14,1.);
    float hCollapse=clamp(growthPose.z,.22,1.);
    if(foliageOptics.y<.98){
     float seedA=fract(sin(dot(site.xz,vec2(127.1,311.7)))*43758.5453);
     float seedB=fract(seedA*17.31);
     float scaleXZ=.88+.24*seedA,scaleY=.90+.20*seedB;
     world.xz*=scaleXZ;axis.xz*=scaleXZ;width.xz*=scaleXZ;
     world.y*=scaleY;axis.y*=scaleY;width.y*=scaleY;
    }
    world.y*=hCollapse;axis.y*=hCollapse;width.y*=hCollapse;
    float radialF=mix(.52,1.,intactF);
    width.xz*=radialF;axis.xz*=radialF;
    world=site.xyz+turn(world,c,s)*size;axis=turn(axis,c,s)*size;width=turn(width,c,s)*size;
    float relH=max(0.,world.y-site.y);
    if(useWetlandSurface){
     float effConform=siteSlope.w;
      if(effConform<=.01){
       world.y+=(sandPatchActive && granular && wetlandLocalEdited(site.xz))?wetlandVertexSand(site.xz):rootLift;
      }else{
       float hSurf=landHeight(world.xz);
       world.y+=(hSurf-landHeight(site.xz))*effConform+wetlandSurfaceDelta(world.xz,hSurf);
      }
    }else if(siteSlope.w>.01){
     world.y+=((world.x-site.x)*siteSlope.x+(world.z-site.z)*siteSlope.y)*siteSlope.w;
    }
    float sway=.05*reedWindAmp*sin(reedWindTime*2.1+site.x*.45+site.z*.37);
    world.xz+=siteTrait.yz*(relH*relH*.13+relH*sway);
    if(skin.z==0.){world.xz+=siteTrait.yz*relH*.22;axis.xz+=siteTrait.yz*(.24*length(axis));}
    blend*=mix(.34,1.,intactF);
    }
   #endif
   #endif
   #if defined(CURVE_STUDY) && REED_LOD == 0
    if(swept){${expandSection}}
   #endif
   vec3 third=normalize(cross(axis,width))*length(width)*foliageOptics.z;
   float reach=3.*(length(axis)+length(width));
   if(!swept && reedWaterSide<0 && world.y-reach>clipHeights.y){gl_Position=vec4(2.,2.,2.,1.);return;}
   if(!swept && reedMirrorPass && world.y+reach<clipHeights.x-.012){gl_Position=vec4(2.,2.,2.,1.);return;}
   #ifndef REED_RANGE_ONLY
    nW=normalize(cross(width,axis));
    #if REED_LOD == 2
     if(vSoft>.35){
      vec3 outUp=normalize(vec3(world.x-site.x,max(.35,world.y-site.y),world.z-site.z));
      nW=normalize(mix(nW,outUp,.55*vSoft));
     }
    #endif
    float vit=siteTrait.x>0.?siteTrait.x:1.;
    vec3 vitShift=mix(vec3(1.06,1.00,.84),vec3(.96,1.03,.97),clamp((vit-.7)/.45,0.,1.))*clamp(vit,.80,1.14);
    vec3 hueTint=vec3(1.+siteSlope.z*.55,1.+siteSlope.z*.20,1.-siteSlope.z*.60);
    dCol=applyEcoFlora(tint.rgb*(abs(vit-1.)<.001?vec3(1.):vitShift)*hueTint,site.xyz);
    optics=vec3(foliageOptics.xy,0.);
    #ifdef ISLAND_GRID
     #if REED_LOD < 2
      if(leafAxis.w<0.)exposedFace(leafAxis.w,dot(nW,cameraPosition-world)>0.,dCol,optics);
     #endif
     dCol=ageLeaf(dCol,tint.w,site.xz);
    #endif
    #ifdef LIVE_FIRE
    #if REED_LOD < 2
    if(growthPose.y>=0.){
     float scorch=texelFetch(poses,ivec2(0,int(growthPose.y)+int(skin.w)),0).w;
     dCol=mix(dCol,vec3(.018,.011,.006),scorch);
    }
    #endif
    // Compare root identities, not individual swaying leaf positions.
    for(int j=0;j<scarCount;j++){
     vec3 root=burnedRoots[j];
     vec2 separation=site.xz-root.xy;
     if(dot(separation,separation)<.0001){
      float damage=root.z*(1.-.69*smoothstep(.07,.9,world.y-site.y));
      dCol=mix(dCol,vec3(.022,.012,.008),damage);
      break;
     }
    }
    #endif
   #endif
  #endif
  vec4 v=viewMatrix*vec4(world,1.);float z=-v.z;
  if(swept)z=max(.035,z);
  else if(z<.035||any(greaterThan(abs(v.xy),(z+reach)/vec2(projectionMatrix[0][0],projectionMatrix[1][1])+reach))){
   gl_Position=vec4(2.,2.,2.,1.);return;
  }
  vec2 off=vec2(0.);
  vec3 local=vec3(0.);
  float ewa=1.;
  gaussian=vec2(0.);
  #ifndef REED_RANGE_ONLY
   #if REED_LOD == 3
    vec3 bedNormal=vec3(0.,1.,0.);
   #else
    vec3 bedNormal=vec3(-siteSlope.x,1.,-siteSlope.y);
   #endif
   vDustSpan=0.;
  #endif
  if(!swept){
  mat3 basis=mat3(viewMatrix)*mat3(axis,width,third);
  vec3 px=vec3(1.,0.,v.x/z)*basis*(.5*projectionMatrix[0][0]*viewport.x/z);
  vec3 py=vec3(0.,1.,v.y/z)*basis*(.5*projectionMatrix[1][1]*viewport.y/z);
  #ifdef READ_PROJECTION
   vec4 shape=texelFetch(projectedShape,cell,0);
   float a=shape.x,b=shape.y,minor=shape.z;ewa=shape.w;
  #else
   float xx=dot(px,px),yy=dot(py,py),xy=dot(px,py);
   float a=sqrt(xx+.24),b=xy/a;
   float minor=sqrt(max(.005,yy+.24-b*b));
   #ifdef CRISP_FOLIAGE
    float minCoverage=.07;
   #else
    float minCoverage=.16;
   #endif
   ewa=clamp(sqrt(max(0.,xx*yy-xy*xy)/max(.0001,(xx+.24)*(yy+.24)-xy*xy)),minCoverage,1.);
  #endif
  #ifdef WRITE_PROJECTION
   centerBlend=vec4(world,blend);
   axisSoft=vec4(axis,vSoft);
   widthRatio=vec4(width,foliageOptics.z);
   conic=vec4(a,b,minor,ewa);
   gl_Position=vec4((vec2(projectionCell())+.5)*2./projectionSize-1.,0.,1.);
   gl_PointSize=1.;
   return;
  #endif
  #ifdef CRISP_FOLIAGE
   float softC=clamp(vSoft,0.,1.);
   float kurtC=mix(.75,.04,softC);
   float cutC=mix(.045,.018,softC);
   float gBound=sqrt((-1.+sqrt(1.-8.*kurtC*log(cutC)))/(2.*kurtC))+.04;
   #if REED_LOD < 2
   gBound*=1.22;
   #endif
   gaussian=quadLod.xy*gBound;
  #else
   gaussian=quadLod.xy*2.8;
  #endif
  off=vec2(a*gaussian.x,b*gaussian.x+minor*gaussian.y);
  // Conditional mean of the ellipsoid along the pixel ray. Its far end can
  // pass behind a solid even when the centre of a long blade is in front.
  local=px*(gaussian.x/a)+(py-px*(b/a))*(gaussian.y/minor);
  #ifndef REED_RANGE_ONLY
   vec3 hAxes=bedNormal*mat3(axis,width,third);
   vec2 hScreen=vec2(dot(hAxes,px)/a,dot(hAxes,py-px*(b/a))/minor);
   float gy=hScreen.y/minor,gx=(hScreen.x-b*gy)/a;
   float unresolved=max(0.,dot(hAxes,hAxes)-dot(hScreen,hScreen));
   vDustSpan=sqrt(unresolved+.25*(gx*gx+gy*gy));
  #endif
  }
  worldPoint=world+mat3(axis,width,third)*local;
  #ifndef REED_RANGE_ONLY
   float bedY=growthPose.w-dot(worldPoint.xz-site.xz,bedNormal.xz);
   vRootSand.w=worldPoint.y-bedY;
   float dry=smoothstep(.025,.52,bedY-marineAir.w);
   vRootSand.rgb=mix(dCol,rootSandColor,dry);
  #endif
  #if defined(CRISP_FOLIAGE) && REED_LOD < 2
   vec2 fibreUV=position.xy*.71+position.z*.4+site.xz*.147+local.xy*vec2(length(along)*2.1,length(sideways)*6.5);
   float grain=mix(.86,.48,clamp(foliageOptics.x*2.,0.,1.));
   if(leafAxis.w>1.)grain*=.32;
   vBrush=vec3(fibreUV,grain);
   ${bladeFrameGLSL}
  #endif
  vec4 anchor=rasterClip(projectionMatrix*v),clip=anchor;clip.xy+=off*2./viewport*clip.w;vec4 pointClip=projectionMatrix*viewMatrix*vec4(worldPoint,1.);
  reedDepth=pointClip.w;clip.z=pointClip.z/max(.03,reedDepth)*clip.w;gl_Position=swept?anchor:clip;
  #ifdef CRISP_FOLIAGE
   #ifndef REED_RANGE_ONLY
    float hazeV=1.-exp(-distanceToRoot*.00028*max(1.,hazeDensity));
   #endif
  #else
   #ifndef REED_RANGE_ONLY
    float hazeV=optics.y>.99&&optics.x<.01?1.-exp(-distanceToRoot*.0014*max(1.,hazeDensity)):1.-exp(-distanceToRoot*.00065*max(1.,hazeDensity));
   #endif
  #endif
  #ifndef REED_RANGE_ONLY
   if(cameraPosition.y>=marineAir.w&&worldPoint.y>=marineAir.w){
    float h=max(0.,.0005*(cameraPosition.y+worldPoint.y-2.*marineAir.w));
    float extinction=marineAir.x+marineAir.y*exp(-h/max(.001,marineAir.z));
    hazeV=1.-(1.-hazeV)*exp(-distanceToRoot*.001*extinction);
   }
  #endif
  #ifndef REED_RANGE_ONLY
   if(coastalResolveAir)hazeV=0.;
  #endif
  #ifdef REED_LIGHT_VERT
   vec3 nL=normalize(nW);
   vec3 sunD=normalize(sunDirection);
   vec3 viewDir=normalize(cameraPosition-worldPoint);
   vec3 nFace=faceforward(nL,-viewDir,nL);
   float ndl=max(0.,dot(nFace,sunD));
   float wrapLight=.5*dot(nL,sunD)+.5;
   float trans=optics.x,ao=optics.y;
   vec3 diffuseEnv=.5*(env(nL,1.)+env(-nL,1.))*ao;
   float backLit=pow(max(0.,dot(viewDir,-sunD)),2.4)*trans*(.45+.55*wrapLight);
   vec3 sunSpec=sunColor*pow(max(0.,dot(nFace,normalize(sunD+viewDir))),26.)*(.04+.08*(1.-trans));
   #if REED_LOD == 3
    float sunOcc=1.;
   #elif defined(HAS_FAST_SUN_SHADOW)
    float sunOcc=distanceToRoot>max(shadowParams.y,shadowParams.z)+18.?1.:mix(.32,1.,sampleSolidShadowFast(worldPoint,nFace));
   #else
    float sunOcc=mix(.32,1.,sampleSolidShadow(worldPoint,nFace));
   #endif
    sunOcc*=cloudBeam(worldPoint);
   vec3 lit=dCol*(diffuseEnv+sunColor*(ndl*(.34+.28*wrapLight)+backLit*.52)*sunOcc);
    float finish=optics.z;
    ${cuticleGLSL}
   #ifdef STUDIO_RETRO
    #ifdef LIVE_FIRE
    if(studioHeadlamp.w>0.||studioLampCount>0){
     vec3 glint,unused;
     vec3 lamp=studioIrradiance(worldPoint,nFace,viewDir,.62,glint,0.,unused);
    #else
    if(studioHeadlamp.w>0.){
     vec3 glint,unused;
     vec3 lamp=cameraIrradiance(worldPoint,nFace,viewDir,.62,glint,0.,unused);
    #endif
     lit+=dCol*lamp+.035*glint;
    }
   #endif
   vLit=mix(lit,hazeColor,hazeV);
   vec3 dustLight=rootSandColor*(diffuseEnv+sunColor*sunOcc*(.20+.51*max(0.,sunD.y)));
   vRootSand.rgb=mix(vLit,mix(dustLight,hazeColor,hazeV),dry);
  #elif !defined(REED_RANGE_ONLY)
   normalW=nW;dye=dCol;vOptics=optics;haze=hazeV;
  #endif
  coverageScale=blend*smoothstep(.035,.08+reach,z)*ewa;
 }`;

// A colony may extend beyond the tile containing its founder.
const placementReach=1.1+Math.max(...COASTAL_SPECIES.map(s=>s.spreadRadius));
function invalidatePlacement(reeds,x,z){
 for(let i=Math.floor((x-placementReach)/REED_TILE);i<=Math.floor((x+placementReach)/REED_TILE);i++)
  for(let j=Math.floor((z-placementReach)/REED_TILE);j<=Math.floor((z+placementReach)/REED_TILE);j++){
   const key=i+','+j;
   reeds.tiles.delete(key);
   reeds.macroTiles.delete(key);
   reeds.canopy?.pending.delete('m'+key);
  }
}

export class WetlandReeds{
 constructor(view,lighting){
  this.liveShore=!!view.islandShore;
  this.balanced=!!view.balancedBeach;
  this.detail=view.beachDetail;
  this.streamCanopy=view.streamCanopy;
  this.curves=view.coastalCurves?coastalStudy('coastal'):null;
  this.poses=new T.DataTexture(new Float32Array(16),4,1,T.RGBAFormat,T.FloatType);
  this.angles=new T.DataTexture(new Float32Array(1),1,1,T.RedFormat,T.FloatType);
  this.uniforms={
   ...wetlandSurfaceUniforms(),
   ...view.oceanView.uniforms,
   ...view.uniforms,
   sunDirection:view.uniforms.sunDirection??{value:new T.Vector3(-.6,1,.5).normalize()},
   sunColor:view.uniforms.sunColor??{value:new T.Color(1.1,1.02,.88)},
   marineAir:{value:new T.Vector4()},
   hazeColor:view.uniforms.hazeColor??{value:new T.Color(.38,.45,.48)},
   hazeDensity:view.uniforms.hazeDensity??{value:1},
   coastalWater:view.oceanView.uniforms?.coastalWater??{value:new T.Vector4(0,10.5,0,0)},
   rootDustAmount:{value:1},coastalResolveAir:{value:false},
   rootSandColor:view.groundMaterial?.uniforms?.color??{value:new T.Color(0xe8dec8)},
   reedWindTime:{value:0},
   reedWindAmp:{value:0},
   coastalDay:{value:155},coastalHour:{value:12},
   continuousCanopy:{value:!!this.detail},minCrownRange:{value:0},lodSpeedScale:{value:1},
   horizonWind:{value:new T.Vector4(0,0,0,1)},
   leafNutrients:{value:new T.Vector2(.65,.55)},
   ecoFloraA:{value:new T.Vector4(1,1,0,0)},
   ecoFloraB:{value:new T.Vector4(0,0,0,0)},
   angles:{value:this.angles},
   poses:{value:this.poses},
   reedWaterSide:{value:0},
   reedUnderwater:{value:false},
   reedMirrorPass:{value:false}
  };
  this.frustum=new T.Frustum();this.vp=new T.Matrix4();this.bounds=new T.Box3();
  this.tiles=new Map();this.macroTiles=new Map();this.horizonTiles=new Map();
  this.disturbedSites=new Map();this._lastSandVersion=0;
  this.group=new T.Scene();
  const hasLightingSun=lighting.includes('sunDirection');
  const hasFastShadow=hasLightingSun&&lighting.includes('sampleSolidShadowFast');
  if(view.stormElectricity){
   this.uniforms.scarCount={value:0};
   this.uniforms.burnedRoots={value:Array.from({length:12},()=>new T.Vector3())};
  }
  const fastDefine=(view.stormElectricity?'#define LIVE_FIRE 1\n':'')+(hasFastShadow?'#define HAS_FAST_SUN_SHADOW 1\n':'');
  this.transparency=new ReedTransparency(this.group,this.uniforms,projectionGLSL(this.uniforms)+(this.liveShore?'#define ISLAND_GRID 1\n':'')+(this.curves?'#define CURVE_STUDY 1\n':'')+reedVertex,waveHeight,fastDefine+lighting+medium+coastalDustGLSL+`
   #if defined(CRISP_FOLIAGE) && REED_LOD < 2
   vec3 botanicalDye(vec3 color){
    ${veinGLSL}
    return color*exp2(reedMark*vBrush.z*vec3(.94,.79,.66));
   }
   #else
   vec3 botanicalDye(vec3 color){return color;}
   #endif
   uniform bool reedUnderwater;
   uniform vec3 hazeColor;
   varying vec4 vRootSand;varying float vDustSpan;uniform float rootDustAmount;
   float rootPigment(){
    #if defined(CRISP_FOLIAGE) && REED_LOD < 2
     float mark=reedMark;
    #else
     float mark=0.;
    #endif
    return rootDustAmount*filteredSandDust(vRootSand.w,vDustSpan,mark);
   }
   ${hasLightingSun?'':'uniform vec3 sunDirection,sunColor;'}
   ${hasLightingSun?columnGLSL:''}
   vec3 waterToEye(vec3 lit){
    if(!reedUnderwater)return lit;
    vec3 path=worldPoint-cameraPosition;
    ${hasLightingSun?`if(columnState.w>.5)return coastalSightPath(lit,cameraPosition,normalize(path),length(path),
     env(vec3(0,1,0),1.),sunColor,sunDirection,cloudBeam(cameraPosition+normalize(path)*(.5*min(length(path),waterReach))));`:''}
    return inWater(lit,length(path));
   }
   #ifdef REED_LIGHT_VERT
   varying vec3 vLit;
   #if REED_LOD < 2
    varying vec4 vCuticle;
   #endif
   vec3 reedLight(){
    vec3 lit=botanicalDye(vLit);
    #if REED_LOD < 2
     if(vCuticle.z>0.){
      float nh=max(0.,1.-.5*dot(vCuticle.xy,vCuticle.xy));
      lit+=sunColor*(vCuticle.z*pow(nh,vCuticle.w));
     }
    #endif
    lit=mix(lit,botanicalDye(vRootSand.rgb),rootPigment());
    return waterToEye(lit);
   }
   #else
   varying vec3 vOptics;
   vec3 reedLight(){
    vec3 n=normalize(normalW);
    vec3 coated=botanicalDye(mix(dye,vRootSand.rgb,rootPigment()));
    ${hasLightingSun?`
    vec3 sunD=normalize(sunDirection);
    vec3 viewDir=normalize(cameraPosition-worldPoint);
    vec3 nFace=faceforward(n,-viewDir,n);
    float ndl=max(0.,dot(nFace,sunD));
    float wrapLight=.5*dot(n,sunD)+.5;
    float trans=vOptics.x,ao=vOptics.y;
    vec3 diffuseEnv=.5*(env(n,1.)+env(-n,1.))*ao;
    float backLit=pow(max(0.,dot(viewDir,-sunD)),2.4)*trans*(.45+.55*wrapLight);
    vec3 sunSpec=sunColor*pow(max(0.,dot(nFace,normalize(sunD+viewDir))),26.)*(.04+.08*(1.-trans));
    #if REED_LOD == 3
     float sunOcc=1.;
    #elif defined(HAS_FAST_SUN_SHADOW)
     float sunOcc=length(worldPoint-cameraPosition)>max(shadowParams.y,shadowParams.z)+18.?1.:mix(.32,1.,sampleSolidShadowFast(worldPoint,nFace));
    #else
     float sunOcc=mix(.32,1.,sampleSolidShadow(worldPoint,nFace));
    #endif
    sunOcc*=cloudBeam(worldPoint);
    vec3 lit=coated*(diffuseEnv+sunColor*(ndl*(.34+.28*wrapLight)+backLit*.52)*sunOcc);
    float finish=vOptics.z;
    ${cuticleGLSL}
   #ifdef STUDIO_RETRO
    #ifdef LIVE_FIRE
    if(studioHeadlamp.w>0.||studioLampCount>0){
     vec3 glint,unused;
     vec3 lamp=studioIrradiance(worldPoint,nFace,viewDir,.62,glint,0.,unused);
    #else
    if(studioHeadlamp.w>0.){
     vec3 glint,unused;
     vec3 lamp=cameraIrradiance(worldPoint,nFace,viewDir,.62,glint,0.,unused);
    #endif
     lit+=coated*lamp+.035*glint;
    }
   #endif
    lit=mix(lit,hazeColor,haze);`:`
    vec3 lit=coated*(.5*(env(n,1.)+env(-n,1.))+.42+.32*abs(dot(n,normalize(vec3(-.6,1.,.5)))));
    lit=mix(lit,vec3(.38,.45,.48),haze);`}
    return waterToEye(lit);
   }
   #endif`,hasLightingSun,hasLightingSun?(fastDefine+lighting):'');
  this.transparency.coastal=this.detail;
 }
 // When resolving over the scene, keep foreground foliage in the depth
 // buffer for subsequent foam, spray and weather draws.
 draw(renderer,camera,side,underwater=false,base=null,skipHorizon=false,writeReedDepth=!!base){
  this.uniforms.reedMirrorPass.value=!!skipHorizon;
  const saved=(side<0||skipHorizon)?[]:null;
  if(saved){
   const topWaveY=this.uniforms.clipHeights?.value?.y??0;
   for(const mesh of this.group.children){
    if(!mesh.visible)continue;
    const ud=mesh.userData,g=mesh.geometry;
    if(ud.horizon){
     mesh.visible=false;saved.push({mesh,visible:true});
    }else if(side<0){
     const maxWaterY=topWaveY+((ud.conform||0)>0?0.55:0.20);
     if(ud.rootYs&&ud.fullCount!==undefined){
      let lo=0,hi=ud.fullCount;
      while(lo<hi){
       const mid=(lo+hi)>>>1;
       if(ud.rootYs[mid]<=maxWaterY)lo=mid+1;
       else hi=mid;
      }
      if(lo===0){
       mesh.visible=false;saved.push({mesh,visible:true});
      }else if(lo<g.instanceCount){
       saved.push({mesh,instanceCount:g.instanceCount});
       g.instanceCount=lo;
      }
     }else if((ud.minRootY??-Infinity)>maxWaterY){
      mesh.visible=false;saved.push({mesh,visible:true});
     }
    }else if(skipHorizon&&ud.lod===0&&g.userData.primaryIndexCount>0&&g.drawRange.count>g.userData.primaryIndexCount){
     saved.push({mesh,drawCount:g.drawRange.count});
     g.setDrawRange(0,g.userData.primaryIndexCount);
    }
   }
  }
  try{
   this.transparency.draw(renderer,camera,side,underwater,base,writeReedDepth);
  }finally{
   this.uniforms.reedMirrorPass.value=false;
   if(saved){
    for(const s of saved){
     if(s.visible!==undefined)s.mesh.visible=s.visible;
     if(s.instanceCount!==undefined)s.mesh.geometry.instanceCount=s.instanceCount;
     if(s.drawCount!==undefined)s.mesh.geometry.setDrawRange(0,s.drawCount);
    }
   }
  }
 }
 macroSites(full){
  const tile=full.filter(c=>(this.speciesMeta[c.variant]?.specMax??farEnd)>=(this.detail||this.balanced?120:150)&&
   this.placed.every(p=>Math.hypot(p.x-c.x,p.z-c.z)>1.1));
  if(this.detail)this.stands.set(tile,this.standsFor(full));
  return tile;
 }
 standsFor(tile){
  let stands=this.stands.get(tile);
  if(!stands){
   const rows=this.placed.length?tile.filter(c=>this.placed.every(p=>Math.hypot(p.x-c.x,p.z-c.z)>1.1)):tile;
   stands=fitStands(rows,this.speciesMeta);
   this.stands.set(tile,stands);
  }
  return stands;
 }

 startCanopy(){
  let worker;
  try{
   worker=new Worker(new URL('./canopy-worker.js',import.meta.url),{type:'module'});
   this.canopy=new CanopyStream(worker,this.assets,({horizon,key},rows)=>{
    if(horizon)this.horizonTiles.set(key,rows);
    else if(rows.stands){
     this.stands.set(rows.sites,rows.stands);
     this.macroTiles.set(key,rows.sites);
    }else this.macroTiles.set(key,this.macroSites(rows));
    this.canopyReady++;
   },()=>{
    this.canopy=null;
    this.canopyReady=1;
    this.streamCanopy=false;
    this.signature=undefined;
   },this.detail?this.speciesMeta.map(({specMax,guild,footprint,footprints})=>({specMax,guild,footprint,footprints})):null);
  }catch{
   worker?.terminate();
   this.streamCanopy=false;
  }
 }

 configure(assets,materials,placements){
  this.stands=new WeakMap();
  this.clear();this.instances=placements;this.assets=assets;this.placed=placements.map(p=>plantedCrown(p,assets.findIndex(a=>a?.id===p.assetId)));
  this.placedSet=new Set(this.placed);
  this.markIndices=assets.map(a=>a?.parts.map(p=>new Map(p.marks.map((mark,i)=>[mark.id,i]))));
  const columns=Math.max(1,...assets.flatMap(a=>a?.parts.map(p=>p.marks.length)??[]));
  const rows=this.detail?.compactMidrange?1:Math.max(1,this.placed.reduce((sum,site)=>sum+assets[site.variant].parts.length,0)+(MAX_ACTIVE_CROWNS+Math.max(3,assets.length*2))*Math.max(0,...assets.map(a=>a?.parts.length??0)));
  this.poses.dispose();this.poses.image={data:new Float32Array(rows*16),width:4,height:rows};this.poses.needsUpdate=true;
  this.angles.dispose();this.angles.image={data:new Float32Array(columns*rows),width:columns,height:rows};this.angles.needsUpdate=true;
  this.pickBounds=assets.map(a=>!instancedReed(a)?0:a.parts.reduce((max,p)=>Math.max(max,
   Math.hypot(...p.transform.position)+2*p.stamps[0].size[1]+Math.max(.1,...p.marks.map(m=>m.length))),4));
  this.inverseParts=assets.map(a=>instancedReed(a)?a.parts.map(p=>reedPartMatrix(p).invert()):[]);
  this.speciesMeta=assets.map(a=>{
   if(!a?.parts?.length)return {specMax:farEnd,conform:0,ranges:lodRangesForMaxDist(farEnd),halfH:1,radius:2};
   const authoredRange=a.ecology?.maxRenderDist??farEnd;
   const conform=a.ecology?.conform??0;

   let minY=Infinity,maxY=-Infinity,maxXZ=0.2;
   const p0=new T.Vector3(),p1=new T.Vector3(),rootV=new T.Vector3(),axisV=new T.Vector3();
   for(const p of a.parts){
    const m=reedPartMatrix(p),stem=p.stamps[0],L=2*stem.size[1];
    p0.set(0,0,0).applyMatrix4(m);p1.set(0,L,0).applyMatrix4(m);
    minY=Math.min(minY,p0.y,p1.y);maxY=Math.max(maxY,p0.y,p1.y);
    maxXZ=Math.max(maxXZ,Math.hypot(p0.x,p0.z),Math.hypot(p1.x,p1.z));
    for(const mk of p.marks||[]){
     rootV.fromArray(mk.root);axisV.fromArray(mk.axis);
     p0.copy(rootV).addScaledVector(axisV,mk.length).applyMatrix4(m);
     minY=Math.min(minY,p0.y);maxY=Math.max(maxY,p0.y);
     maxXZ=Math.max(maxXZ,Math.hypot(p0.x,p0.z));
    }
   }
   const halfH=(minY+maxY)*0.5;
   const radius=Math.hypot(maxXZ,(maxY-minY)*0.5)+0.35;
   // Scale the outer fade distance by crown height. Keep the
   // longer range of trees, tall shrubs and the kilometre-scale stands.
   const specMax=this.balanced?Math.min(authoredRange,Math.max(60,48*(maxY-minY))):authoredRange;
   const spread=this.liveShore?2*(a.ecology?.canopyRadius??0):0;
   return {specMax,conform,spread,guild:a.ecology?.palmRole==='regional'?'scrub':SPECIES_BY_ID.get(a.speciesId??a.id?.replace(/^example-/,''))?.guild??a.ecology?.guild,ranges:lodRangesForMaxDist(specMax),halfH,radius};
  });
  for(const [variant,a] of assets.entries()){
   if(!instancedReed(a))continue;
   const meta=this.speciesMeta[variant];
   for(let lod=0;lod<3;lod++){
    // Fit the Gaussian hierarchy from the complete authored strokes, including
    // secondary leaves. The closest render can still use its animated sweeps.
    const fit=this.detail&&lod===1;
    const geo=lod===2&&meta.source?horizonQuadGeometry():crownGeometry(a,materials,fit?0:lod,
     !fit&&this.curves&&usesCoastalCurves(a)?this.curves:null,this.balanced,this.liveShore);
    if(fit&&geo.attributes.position.count){
     meta.source=crownSource(geo,true,this.detail.compactMidrange);
     meta.footprints=meta.source.layers.map(layer=>crownFootprint(geo,true,layer[0].season));
     geo.dispose();continue;
    }
    if(lod===2&&this.detail&&!meta.source)meta.footprint=crownFootprint(geo);
    const hasCoreSibling=lod===0&&geo.userData.primaryIndexCount>0&&geo.userData.primaryIndexCount<geo.userData.fullIndexCount;
    const mesh=new T.Mesh(geo,null);
    mesh.userData={variant,subVariant:0,hasSub:false,lod,hasCoreSibling,conform:meta.conform,activeVisible:true,minRootY:-Infinity,fullCount:0,rootYs:null};
    mesh.frustumCulled=false;this.group.add(mesh);
    if(hasCoreSibling){
     const coreGeo=geo.clone();
     if(geo.userData.curves)coreGeo.userData={...geo.userData};
     coreGeo.setDrawRange(0,geo.userData.primaryIndexCount);
     coreGeo.userData.primaryIndexCount=geo.userData.primaryIndexCount;
     coreGeo.userData.fullIndexCount=geo.userData.primaryIndexCount;
     const coreMesh=new T.Mesh(coreGeo,null);
     coreMesh.userData={variant,subVariant:0,hasSub:false,lod:0,lod0Core:true,conform:meta.conform,activeVisible:true,minRootY:-Infinity,fullCount:0,rootYs:null};
     coreMesh.frustumCulled=false;this.group.add(coreMesh);
    }
   }
  }
  if(assets.some(a=>a?.ecology)){
   const horizonMesh=new T.Mesh(horizonQuadGeometry(),null);
   horizonMesh.userData={variant:-1,subVariant:0,hasSub:false,lod:3,horizon:true,activeVisible:false,minRootY:-Infinity};
   horizonMesh.frustumCulled=false;this.group.add(horizonMesh);
  }
  if(this.streamCanopy)this.startCanopy();
 }
 uploadPoses(sim,camera){
  if(!sim){
   if(this.lastPhysics){this.filtered?.clear();this.lastPhysics=null;this.lastSimSteps=-1;this.lastTime=undefined;this.cachedSlots=null;this.cachedSlotsKey='';}
   this.emptySlots??=new Map();this.cachedSlotsKey='';return this.emptySlots;
  }
  const stand=sim.stand;
  const activeCount=stand?.active.size??0,parkedCount=stand?.parked.size??0;
  if(this.lastPhysics===sim&&this.lastWindSteps===stand?.windWorld?.steps&&this.lastSimSteps===sim.steps&&this.lastTime===sim.time&&
    this.lastActiveCount===activeCount&&this.lastParkedCount===parkedCount&&this.cachedSlots){
   return this.cachedSlots;
  }
  if(this.lastPhysics!==sim){this.filtered=new Map();this.lastPhysics=sim;this.lastTime=undefined;}
  this.filtered??=new Map();
  const dt=Math.max(0,sim.time-(this.lastTime??sim.time));
  const windSteps=stand?.windWorld?.steps;
  const windDt=stand?.windRunner?.active?(windSteps-(this.lastWindSteps??windSteps))/120:dt;
  this.lastWindSteps=windSteps;
  this.lastTime=sim.time;this.lastSimSteps=sim.steps;this.lastActiveCount=activeCount;this.lastParkedCount=parkedCount;
  const localAlpha=-Math.expm1(-dt/.055),windAlpha=-Math.expm1(-Math.max(0,windDt)/.055);
  const slots=this.slotsMap??=new Map();slots.clear();
  const mat=this.poseMat??=new T.Matrix4(),tmpMat=this.poseTmpMat??=new T.Matrix4(),liveKeys=this.liveKeys??=new Set();liveKeys.clear();
  const states=this.poseStates??=[];states.length=0;
  if(stand?.samples)for(const s of stand.samples)states.push(s);
  if(stand?.active)for(const s of stand.active.values())states.push(s);
  if(stand?.parked)for(const s of stand.parked.values())if(Math.hypot(s.site.x-camera.x,s.site.z-camera.z)<farEnd+45)states.push(s);
  let rows=0;
  for(const state of states)rows+=this.assets[state.site.variant].parts.length;
  let nextRow=rows;
  for(const state of states)if(state.cut||state.batches)rows+=state.records.size??state.records.length;
  if(rows>this.poses.image.height)for(const tex of [this.poses,this.angles]){
   const channels=tex===this.poses?16:tex.image.width;
   const height=this.detail?.compactMidrange?2**Math.ceil(Math.log2(rows)):rows;
   tex.dispose();tex.image={width:tex.image.width,height,data:new Float32Array(channels*height)};
  }
  const previous=this.sectionSources;
  this.sectionSources=new Map();
  let count=0,slotsKey='';
  for(const state of states){
   const alpha=state.inverse?windAlpha:localAlpha;
   const site=state.site,parts=this.assets[site.variant].parts,owner=state.inverse?stand.windWorld:sim;
   const sample=state.saved?stand.sample(site):null;
   const base=count,source=(state.cut||state.batches)&&this.speciesMeta[site.variant].source;
   let signature='';
   slots.set(site.id,count);
   slotsKey+=(slotsKey?'|':'')+site.id+'='+count;
   for(const [j,p] of parts.entries()){
    const saved=state.saved?.get(p.id);
    const record=saved??(sample?stand.windWorld.get(sample.site.id,p.id):owner.get(site.id,p.id));
    const matrix=record?.matrix??reedPartMatrix(p);
    mat.multiplyMatrices(matrix,this.inverseParts[site.variant][j]);
    if(state.inverse)mat.premultiply(state.inverse);
    if(sample&&!saved){(this.poseScaleTmp??=new T.Vector3()).setScalar(site.size);tmpMat.makeRotationY(site.yaw).scale(this.poseScaleTmp).setPosition(site.x,site.y,site.z);mat.premultiply(sample.inverse).premultiply(tmpMat);}
    const key=site.id+':'+p.id,prior=this.filtered.get(key);
    if(prior)for(let i=0;i<16;i++)prior[i]+=(mat.elements[i]-prior[i])*alpha;
    const pose=prior??mat.elements;
    liveKeys.add(key);if(!prior)this.filtered.set(key,pose.slice());
    this.poses.image.data.set(pose,16*count);
    this.poses.image.data[16*count+3]=record?.scorch??0;
    const table=record?.sawn?nextRow++:-1;
    this.poses.image.data[16*count+7]=table+1;
    this.poses.image.data[16*count+15]=Number(!record?.jointBroken);
    const image=this.angles.image,offset=image.width*count;
    image.data.fill(0,offset,offset+p.marks.length);
    if(source&&table>=0)signature+='|'+j;
    const owners=table>=0?new Map():null;
    if(owners)image.data.fill(count,image.width*table,image.width*table+p.marks.length);
    for(const h of saved?.hinges??(sample?stand.windWorld:owner).paintedHinges.parts.get(record?.key)??[]){
     const column=this.markIndices[site.variant][j].get(h.mark.id);
     image.data[offset+column]=h.severed?10:h.angle;
     if(source&&h.severed)signature+='!'+j+'.'+column;
     if(!owners||h.severed)continue;
     const fragment=saved?state.records.get(h.owner):h.owner;
     if(!fragment||fragment===record)continue;
     if(!owners.has(fragment)){
      const slot=owners.size?nextRow++:table;
      owners.set(fragment,slot);
      tmpMat.multiplyMatrices(fragment.matrix,this.inverseParts[site.variant][j]);
      this.poses.image.data.set(tmpMat.elements,16*slot);
     }
     image.data[image.width*table+column]=owners.get(fragment);
     if(source)signature+='+'+column+'='+(owners.get(fragment)-base);
    }
    count++;
   }
   if(signature){
    slotsKey+=signature;
    let entry=previous?.get(site.id);
    if(entry?.source!==source||entry.signature!==signature){
     const image=this.angles.image;
     const reduced=survivingCrown(source,(part,hinge)=>{
      const row=base+part,table=this.poses.image.data[16*row+7]-1;
      if(hinge<0)return table>=0?null:part;
      if(image.data[image.width*row+hinge]>9)return null;
      return table>=0?image.data[image.width*table+hinge]-base:part;
     });
     entry={source,signature,reduced};
    }
    this.sectionSources.set(site.id,entry);
   }
  }
  for(const key of this.filtered.keys())if(!liveKeys.has(key))this.filtered.delete(key);
  if(count){this.poses.needsUpdate=true;this.angles.needsUpdate=true;}
  this.cachedSlots=slots;this.cachedSlotsKey=slotsKey;
  return slots;
 }
 resetDisturbances(){
  this.disturbedSites.clear();
  this.horizonTiles.clear();
  this._lastSandVersion=0;
  this._lastHorizonSandVersion=-1;
  this.signature=undefined;
 }
 _ensureDisturbed(site){
  let d=this.disturbedSites.get(site.id);
  if(!d){
   d={site,x:site.x,z:site.z,dy:0,vy:0,lx:0,lz:0,vlx:0,vlz:0,sleeping:false,uprooted:false};
   this.disturbedSites.set(site.id,d);
  }
  return d;
 }
 disturb(ev,land,sandTerrain=null){
  if(!ev||!land)return;
  const reach=ev.reach||1.4,rad=reach+1.6;
  const tx0=Math.floor((ev.point.x-rad)/REED_TILE),tx1=Math.floor((ev.point.x+rad)/REED_TILE);
  const tz0=Math.floor((ev.point.z-rad)/REED_TILE),tz1=Math.floor((ev.point.z+rad)/REED_TILE);
  const scanList=(list)=>{
   for(const s of list||[]){
    const dist=Math.hypot(s.x-ev.point.x,s.z-ev.point.z);
    if(dist>rad)continue;
    const d=this._ensureDisturbed(s);
    d.sleeping=false;
    if(ev.kind==='impulse'){
     const fall=Math.exp(-dist/Math.max(0.45,reach*0.45));
     const nx=dist>1e-4?(s.x-ev.point.x)/dist:0,nz=dist>1e-4?(s.z-ev.point.z)/dist:0;
     const kick=Math.min(3.2,Math.sqrt(Math.max(100,ev.force||1200)/900))*fall/Math.sqrt(Math.max(0.4,s.size||1));
     d.vlx+=nx*kick*4.2;d.vlz+=nz*kick*4.2;
     d.vy=Math.max(d.vy,0.45*kick);
    }
   }
  };
  scanList(this.placed);
  for(let tz=tz0;tz<=tz1;tz++)for(let tx=tx0;tx<=tx1;tx++){
   const key=tx+','+tz;let tile=this.tiles.get(key);
   if(!tile&&this.assets?.length){tile=land.crowns(tx,tz,this.assets).filter(c=>this.placed.every(p=>Math.hypot(p.x-c.x,p.z-c.z)>1.1));this.tiles.set(key,tile);}
   scanList(tile);
  }
  this.signature=undefined;
 }
 stepDisturbed(dt,land,sandTerrain=null){
  if(sandTerrain&&sandTerrain.version!==this._lastSandVersion){
   this._lastSandVersion=sandTerrain.version;
   const check=(list)=>{
    for(const s of list||[]){
     if(Math.abs(sandTerrain.offset(s.x,s.z))>0.015){
      this._ensureDisturbed(s).sleeping=false;
     }
    }
   };
   check(this.visible);check(this.placed);
   for(const tile of this.macroTiles.values())check(tile);
  }
  if(!this.disturbedSites.size)return false;
  let moved=false;
  for(const d of this.disturbedSites.values()){
   if(d.sleeping)continue;
   const off=sandTerrain?sandTerrain.offset(d.x,d.z):0;
   d.vy-=9.81*dt;d.dy+=d.vy*dt;
   if(d.dy<=off){
    d.dy=off;
    d.vy=d.vy<-0.45?-d.vy*0.14:0;
   }
   let targetLx=0,targetLz=0;
   if(sandTerrain&&off<-0.075){
    d.uprooted=true;
    const gx=(sandTerrain.offset(d.x+0.25,d.z)-sandTerrain.offset(d.x-0.25,d.z))/0.5;
    const gz=(sandTerrain.offset(d.x,d.z+0.25)-sandTerrain.offset(d.x,d.z-0.25))/0.5;
    const gm=Math.hypot(gx,gz)||1;
    const lean=Math.min(0.45,(-off-0.07)*2.2);
    targetLx=(-gx/gm)*lean;targetLz=(-gz/gm)*lean;
   }
   const k=26,damp=6.5;
   d.vlx+=(-k*(d.lx-targetLx)-damp*d.vlx)*dt;
   d.vlz+=(-k*(d.lz-targetLz)-damp*d.vlz)*dt;
   d.lx+=d.vlx*dt;d.lz+=d.vlz*dt;
   if(d.vy===0&&Math.abs(d.dy-off)<1e-3&&Math.hypot(d.lx-targetLx,d.lz-targetLz)<0.008&&Math.hypot(d.vlx,d.vlz)<0.02){
    d.dy=off;d.lx=targetLx;d.lz=targetLz;d.vlx=0;d.vlz=0;d.sleeping=true;
   }
   moved=true;
  }
  return moved;
 }
 update(land,eye,wind,time,view,extDt=undefined,sandTerrain=undefined){
  const camera=eye.position,stand=view.activePhysics?.stand;
  if(this.uniforms.scarCount){
   const scars=view.activePhysics?.materialWorld?.fire?.scars;
   const roots=this.uniforms.burnedRoots.value;
   let n=0;
   if(scars?.size){
    const distance=s=>(s.x-camera.x)**2+(s.z-camera.z)**2;
    const near=scars.size>roots.length?[...scars.values()].sort((a,b)=>distance(a)-distance(b)):scars.values();
    for(const s of near){
     roots[n++].set(s.x,s.z,s.blackening);
     if(n===roots.length)break;
    }
   }
   this.uniforms.scarCount.value=n;
  }
  const activeSand=sandTerrain!==undefined?sandTerrain:(view.activePhysics?.sandTerrain||null);
  if(!view.activePhysics&&this.disturbedSites.size>0)this.resetDisturbances();
  this.uniforms.coastalDay.value=land.climate?.dayOfYear??155;
  this.uniforms.coastalHour.value=land.climate?.solarHour??12;
  const now=typeof performance!=='undefined'?performance.now():0;
  const rawDt=this.lastFrameMs!==undefined?Math.min(0.12,Math.max(0.004,(now-this.lastFrameMs)*0.001)):0.016;
  const dt=extDt!==undefined?extDt:rawDt;
  this.lastFrameMs=now;
  const wSpdNow=Math.max(0,wind?.speed||0);
  const clockDt=this._lastWindClock!==undefined&&time>=this._lastWindClock?Math.min(0.12,time-this._lastWindClock):0;
  this._lastWindClock=time;
  this._windPhase=(this._windPhase??0)+clockDt*Math.min(1.6,wSpdNow/6.8);
  this.uniforms.reedWindTime.value=this._windPhase;
  this.uniforms.reedWindAmp.value=Math.min(1,wSpdNow/5.5);
  if(this.stepDisturbed(dt,land,activeSand))this.signature=undefined;
  let instSpeed=0;
  if(this.prevCamPos){
   const moveDist=this.prevCamPos.distanceTo(camera);
   eye.getWorldDirection(this.currCamDir);
   const angCos=Math.max(-1,Math.min(1,this.prevCamDir.dot(this.currCamDir)));
   instSpeed=(moveDist+2.5*Math.acos(angCos))/rawDt;
   this.prevCamDir.copy(this.currCamDir);
  }else{
   this.prevCamPos=new T.Vector3();
   this.prevCamDir=new T.Vector3();
   this.currCamDir=new T.Vector3();
   eye.getWorldDirection(this.prevCamDir);
   this.currCamDir.copy(this.prevCamDir);
  }
  this.prevCamPos.copy(camera);
  this.smoothSpeed=(this.smoothSpeed??0)+(instSpeed-(this.smoothSpeed??0))*(1-Math.exp(-rawDt/0.14));
  // At the beach pixel budget, start the existing continuous transitions
  // earlier. Camera speed still modulates them independently.
  // Above nominal quality, extend articulated geometry sublinearly.
  // Projected Gaussian budgets continue to scale across the full slider.
  const quality=this.detail?this.detail.distance/100:this.balanced?1/2.8:1;
  const speedScale=cameraCoarseningFactor(this.smoothSpeed)/(quality>1?1+.12*Math.log(quality):quality);
  const pad=this.balanced?1.5*Math.max(1,speedScale):2.5;
  // Spending five times the samples per projected area saturates
  // overlapping grass strokes. Let the extra budget grow logarithmically.
  const gain=quality>1?Math.sqrt((1+Math.log(quality))/quality):1;
  const pixels=this.detail?gain*pixelScale(view,eye)/cameraCoarseningFactor(this.smoothSpeed):0;
  const pixelBucket=Math.round(pixels/12);
  if(this.pixelBucket!==pixelBucket){this.pixelBucket=pixelBucket;this.signature=undefined;}
  this.uniforms.lodSpeedScale.value=speedScale;
  // The inner tiles contain every individual crown through 120 metres.
  const minRange=this.detail?Math.min(115,1.15*this.detail.distance):0;
  this.uniforms.minCrownRange.value=minRange;

  let moved=false;
  for(const [i,site] of this.placed.entries()){
   const t=this.instances[i].transform,pos=t.position,yaw=t.rotation[1]*Math.PI/180;
   if(site.x!==pos[0]||site.y!==pos[1]||site.z!==pos[2]||site.yaw!==yaw||site.size!==t.scale[1]){
    if(site.x!==pos[0]||site.z!==pos[2]){
     invalidatePlacement(this,site.x,site.z);
     invalidatePlacement(this,pos[0],pos[2]);
     site.bedY=land.height(pos[0],pos[2]);
     site.slopeX=(land.height(pos[0]+.4,pos[2])-site.bedY)/.4;
     site.slopeZ=(land.height(pos[0],pos[2]+.4)-site.bedY)/.4;
    }
    [site.x,site.y,site.z]=pos;site.yaw=yaw;site.size=t.scale[1];moved=true;
   }
  }
  if(moved)this.signature=undefined;
  // All splats on an upright plant share the same triangle under its root.
  if(!this.liveShore&&this.detail?.compactMidrange&&(this.contactCache?.land!==land||this.contactCache.ex!==camera.x||this.contactCache.ez!==camera.z)){
   this.contactCache=reedRootCache(land,camera.x,camera.z);
  }
  let rootHeight;
  if(this.liveShore&&view.sand?.aeolian){
   const contact=this.rootContact??=new CoastalGroundContact();
   contact.update(land,camera,view.sand);
   rootHeight=site=>{
    const d=Math.hypot(site.x-camera.x,site.z-camera.z);
    if(d>=180)return 0;
    const t=Math.max(0,(d-72)/108);
    return (contact.height(site.x,site.z)-(site.terrainY??land.height(site.x,site.z)))*(1-t*t*(3-2*t));
   };
   rootHeight.outsideDrift=site=>Math.max(Math.abs(site.x-camera.x),Math.abs(site.z-camera.z))>75;
  }else rootHeight=this.detail?.compactMidrange&&this.contactCache?this.contactCache.refresh(view.sand):reedRootSampler(land,view.sand,camera.x,camera.z);
  const driftChanged=this.lastDrift!==view.sand||this.lastDriftVersion!==view.sand?.version;
  this.lastDrift=view.sand;this.lastDriftVersion=view.sand?.version;
  const slots=this.uploadPoses(view.activePhysics,camera);
  const windDmgByVar=stand?.windDamageByVariant?.(!!this.detail)??null;
  const wSpd=wind?.speed??0,wRad=((wind?.heading??0)*Math.PI)/180;
  let avgIntact=1;
  if(windDmgByVar?.length){
   let sumInt=0,nInt=0;
   for(const wd of windDmgByVar){if(wd){sumInt+=0.5*(wd.intactFrac+wd.heightScale);nInt++;}}
   if(nInt>0)avgIntact=Math.max(0.22,Math.min(1,sumInt/nInt));
  }
  this.avgCanopyIntact=avgIntact;
  this.uniforms.horizonWind.value.set(Math.cos(wRad),Math.sin(wRad),Math.min(0.45,Math.max(0,wSpd-3.5)*0.022),avgIntact);
  const speedBucket=Math.round(speedScale*10);
  const slotsKey=this.cachedSlotsKey??'';
  const dmgSig=(activeSand?.version??0)+','+(stand?.windWorld?.broken??0)+','+(stand?.persistentDamage?.size??0);
  const windKey=Math.round(wSpd*2)+','+Math.round((wind?.heading??0)/10);
  const windChanged=this.lastWindKey!==windKey;
  this.lastWindKey=windKey;
  const day=Math.floor(this.uniforms.coastalDay.value);
  const climateKey=day+','+(land.climate?.precipitation??0)+','+(land.climate?.seaLevelOffset??0)+','+(this.succession?.revision??0);
  eye.updateMatrixWorld();
  this.lastUpdateCam??=new T.Matrix4();
  this.lastUpdateProj??=new T.Matrix4();
  // Accumulate small deliveries while stationary to amortize instance uploads.
  const publish=this.canopyReady>0&&(this.canopyReady>=96||!this.canopy?.pending.size);
  // Visibility already includes a padded frustum and overlapping LOD bands.
  // Reuse membership for small motion, tracking displacement from the last
  // cull rather than the previous frame so slow pans still refresh.
  const last=this.lastUpdateCam.elements,current=eye.matrixWorld.elements;
  const sameCamera=eye.matrixWorld.equals(this.lastUpdateCam);
  // The ground mesh follows the camera even between membership refreshes.
  const gridMoved=this.lastRootX!==camera.x||this.lastRootZ!==camera.z;
  this.lastRootX=camera.x;
  this.lastRootZ=camera.z;
  const withinPad=this.balanced&&Math.hypot(current[12]-last[12],current[13]-last[13],current[14]-last[14])<(this.detail ? .62 : .45)&&
   Math.hypot(current[8]-last[8],current[9]-last[9],current[10]-last[10])<.019;
  const sameView=!moved&&this.signature!==undefined&&this.lastSpeedBucket===speedBucket&&this.lastSlotsKey===slotsKey&&
    this.lastDmgSig===dmgSig&&this.lastClimateKey===climateKey&&(sameCamera||withinPad&&!publish)&&eye.projectionMatrix.equals(this.lastUpdateProj);
  if(!publish&&sameView){
   // Keep root contact current even on a pan back to the last cull position.
   if(windChanged)refreshCanopy(this,land,windDmgByVar,stand);
   if(gridMoved||driftChanged)refreshReedRoots(this.group.children,rootHeight,!gridMoved);
   return;
  }
  this.lastUpdateCam.copy(eye.matrixWorld);
  this.lastUpdateProj.copy(eye.projectionMatrix);
  this.lastSpeedBucket=speedBucket;this.lastSlotsKey=slotsKey;this.lastDmgSig=dmgSig;this.lastClimateKey=climateKey;

  const cx=Math.floor(camera.x/REED_TILE),cz=Math.floor(camera.z/REED_TILE);
  this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));
  this.canopyReady=0;
  const missing=[];
  const keep=[],macroKeep=[],horizonKeep=[],innerMax=120,macroMax=395;
  const innerRad=Math.ceil((innerMax+6)/REED_TILE),outerRad=Math.ceil((macroMax+6)/REED_TILE);
  const hasMacro=this.assets.some(a=>(a?.ecology?.maxRenderDist??farEnd)>=150);
  const activeRad=hasMacro?outerRad:innerRad;
  if(camera.y<480&&camera.y>-macroMax)for(let j=-activeRad;j<=activeRad;j++)for(let i=-activeRad;i<=activeRad;i++){
   const x=cx+i,z=cz+j;
   this.bounds.min.set(x*REED_TILE-4,-6,z*REED_TILE-4);this.bounds.max.set((x+1)*REED_TILE+4,16,(z+1)*REED_TILE+4);
   const dist=this.bounds.distanceToPoint(camera);
   if(dist>macroMax||(dist>innerMax&&!hasMacro)||!this.frustum.intersectsBox(this.bounds))continue;
   const key=x+','+z;
   if(dist<=innerMax){
    let tile=this.tiles.get(key);
    if(!tile){tile=land.crowns(x,z,this.assets).filter(c=>this.placed.every(p=>Math.hypot(p.x-c.x,p.z-c.z)>1.1));this.tiles.set(key,tile);}
    keep.push({x,z,key,tile});
   }else{
    let tile=this.macroTiles.get(key);
    if(!tile){
     const full=this.tiles.get(key);
     if(!full&&this.canopy){missing.push({x,z,key,dist,horizon:false});continue;}
     tile=this.macroSites(full??land.crowns(x,z,this.assets));
     this.macroTiles.set(key,tile);
    }
    macroKeep.push({x,z,key,tile});
   }
  }
  const hasHorizonMesh=this.group.children.some(m=>m.userData.horizon);
  if(hasHorizonMesh&&typeof land.environment==='function'&&(this.detail||camera.y<950)){
   visibleCanopyTiles(this,land,camera,!!this.detail,job=>{
    const {x,z,key,stride,continuous}=job;
    let tile=this.horizonTiles.get(key);
    if(!tile&&this.canopy){missing.push(job);return;}
    if(!tile){tile=horizonStandsForCell(land,x,z,continuous,stride);this.horizonTiles.set(key,tile);}
    horizonKeep.push({...job,tile});
   });
  }
  this.canopy?.request(missing,land,this.placed);
  const dirQuant=[Math.round(this.currCamDir.x*16),Math.round(this.currCamDir.y*16),Math.round(this.currCamDir.z*16)].join(',');
  const macroHash=fnvTiles(macroKeep),horizonHash=fnvTiles(horizonKeep);
  const signature=[camera.x,camera.y,camera.z].map(v=>Math.floor(v)).join(',')+'/'+dirQuant+'/'+fnvTiles(keep)+'/'+macroHash+'/'+horizonHash+'/'+speedBucket+'/'+slotsKey+'/'+dmgSig+'/'+climateKey;
  if(signature===this.signature){
   // Membership is quantized, but the rendered grid slides
   // continuously under the camera. Keep its root offsets in sync.
   if(windChanged)refreshCanopy(this,land,windDmgByVar,stand);
   refreshReedRoots(this.group.children,rootHeight,false);
   return;
  }
  const onlyDelivery=sameView&&publish&&!!this.canopy;
  if(!onlyDelivery)this.standVisibility=new WeakMap();
  const updateMacro=!onlyDelivery||this.macroHash!==macroHash;
  const updateHorizon=!onlyDelivery||(this.detail&&updateMacro)||this.horizonHash!==horizonHash;
  this.macroHash=macroHash;
  this.horizonHash=horizonHash;
  this.signature=signature;
  if(onlyDelivery){
   if(windChanged&&!updateMacro)refreshCanopy(this,land,windDmgByVar,stand);
   if(gridMoved||driftChanged)refreshReedRoots(this.group.children,rootHeight,!gridMoved);
  }
  for(const key of this.tiles.keys()){const [x,z]=key.split(',').map(Number);if(Math.abs(cx-x)>innerRad||Math.abs(cz-z)>innerRad)this.tiles.delete(key);}
  for(const key of this.macroTiles.keys()){const [x,z]=key.split(',').map(Number);if(Math.abs(cx-x)>outerRad||Math.abs(cz-z)>outerRad)this.macroTiles.delete(key);}

  const waterDatum=view.sea?.seaLevel??(land.climate?.seaLevelOffset||0);
  const sp=this.cullSphere??=new T.Sphere();
  const inView=(x,y,z,r,d)=>{
   if(d<(this.detail?2:15))return true;
   const pad=r+Math.max(1.5,d*0.045);
   sp.center.set(x,y,z);sp.radius=pad;
   if(this.frustum.intersectsSphere(sp))return true;
   if(y>=waterDatum+16.)return false;
   sp.center.set(x,2*waterDatum-y,z);
   return this.frustum.intersectsSphere(sp);
  };

  const nVariants=this.assets.length;
  let nearByVar=this.nearByVar;
  if(!onlyDelivery||!nearByVar){
   nearByVar=this.nearByVar=Array.from({length:nVariants},()=>[]);
   const nearVisible=[...this.placed];
   for(const s of this.placed)nearByVar[s.variant]?.push(s);
   for(const t of keep)for(const s of t.tile){
    nearVisible.push(s);nearByVar[s.variant]?.push(s);
   }
   this.visible=nearVisible;
  }
  const macroByVar=Array.from({length:nVariants},()=>[]);
  if(updateMacro)for(const t of macroKeep)for(const s of t.tile){
   if(macroByVar[s.variant])macroByVar[s.variant].push(s);
  }
  for(const mesh of this.group.children){
   const {lod,variant,horizon,hasCoreSibling,lod0Core}=mesh.userData,g=mesh.geometry;
   if(onlyDelivery&&(horizon?!updateHorizon:lod!==2||!updateMacro))continue;
   // Distant deliveries cannot change a variant with no distant individuals,
   // unless this update removes its last previously delivered individuals.
   if(!horizon&&lod===2){
    const hasMacro=macroByVar[variant].length>0;
    if(onlyDelivery&&!hasMacro&&!mesh.userData.hadMacro)continue;
    mesh.userData.hadMacro=hasMacro;
   }
   if(horizon){
    const rows=[];
    if(this.detail)for(const t of [...keep,...macroKeep]){
     if(Math.hypot((t.x+.5)*REED_TILE-camera.x,(t.z+.5)*REED_TILE-camera.z)>310+2*REED_TILE)continue;
     let visible=this.standVisibility.get(t.tile);
     if(!visible){
      visible=[];
      for(const r of this.standsFor(t.tile)){
       if(r.season&&!growthOnDay(r.season,day,r.x,r.z)&&!growthOnDay(r.season,day+1,r.x,r.z))continue;
       const d=Math.hypot(r.x-camera.x,r.y-camera.y,r.z-camera.z);
       if(d>Math.max(r.range,minRange)*.69-2&&d<312&&inView(r.x,r.y,r.z,3*Math.max(r.radXZ,r.halfH),d))visible.push(r);
      }
      this.standVisibility.set(t.tile,visible);
     }
     for(const r of visible)rows.push(r);
    }
    for(const t of horizonKeep)for(const r of t.tile){
     const d=Math.hypot(r.x-camera.x,r.y-camera.y,r.z-camera.z);
     if(d>(this.detail?t.ring.from-10:210)&&d<t.ring.end+10&&inView(r.x,r.y,r.z,Math.max(r.radXZ,r.halfH)*1.45,d)){r.stride=t.stride;rows.push(r);}
    }
    if(!g.attributes.site||g.attributes.site.count<rows.length){
     const capacity=2**Math.ceil(Math.log2(Math.max(32,rows.length)));
     g.setAttribute('site',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
     g.setAttribute('growthPose',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
     g.setAttribute('siteTrait',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
     g.setAttribute('siteSlope',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
     g.setAttribute('skin',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
     g.setAttribute('rootDelta',new T.InstancedBufferAttribute(new Float32Array(capacity*(this.liveShore?4:1)),this.liveShore?4:1));
     delete g._maxInstanceCount;
    }
    g.attributes.rootDelta.needsUpdate=true;
    let minRootY=Infinity;
    const hasDist=this.disturbedSites.size>0;
    const sandVer=activeSand?.version??0;
    for(let j=0;j<rows.length;j++){
     const r=rows[j];
     const bedOffset=sandVer>0?activeSand.offset(r.x,r.z):0;
     // Keep cached samples rooted as succession changes canopy size.
     const scale=this.detail?crownScale(this.succession,r.guild,r.x,r.z):1;
     let ry=r.bedY+(r.y-r.bedY)*scale+bedOffset;
     let radXZ=r.radXZ*scale,halfH=r.halfH*scale,dens=r.density??0.65;
     if(hasDist){
      let nearestDist=6.25,uprootSum=0,dropDy=0;
      for(const d of this.disturbedSites.values()){
       const dist2=(d.x-r.x)*(d.x-r.x)+(d.z-r.z)*(d.z-r.z);
       if(dist2<nearestDist){
        nearestDist=dist2;dropDy=d.dy;
        if(d.uprooted)uprootSum=Math.max(uprootSum,0.55);
       }
      }
      if(nearestDist<6.25){
       ry+=dropDy-bedOffset;
       if(uprootSum>0){halfH*=0.62;dens*=0.65;}
      }
     }
     if(ry<minRootY)minRootY=ry;
     g.attributes.skin.setXYZW(j,r.season??0,r.blade?.[0]??0,r.blade?.[1]??0,r.blade?.[2]??0);
     g.attributes.rootDelta.setX(j,r.range??-r.stride);
     g.attributes.site.setXYZW(j,r.x,ry,r.z,r.yaw);
     g.attributes.growthPose.setXYZW(j,radXZ,halfH,dens,r.bedY+bedOffset);
     g.attributes.siteTrait.setXYZW(j,r.ao,r.rgb[0],r.rgb[1],r.rgb[2]);
     if(this.liveShore)g.attributes.rootDelta.setXYZW(j,g.attributes.rootDelta.getX(j),r.leafSite?.[0]??0,packLeafTraits(r.leafSite),r.leafSite?.[2]??0);
     g.attributes.siteSlope.setXYZW(j,r.leanX,r.leanZ,r.thickRatio,r.soft??0.88);
    }
    g.attributes.skin.needsUpdate=true;
    g.attributes.site.needsUpdate=g.attributes.growthPose.needsUpdate=g.attributes.siteTrait.needsUpdate=g.attributes.siteSlope.needsUpdate=true;
    g.instanceCount=rows.length;
    mesh.userData.activeVisible=rows.length>0;
    mesh.userData.minRootY=minRootY;
    mesh.visible=rows.length>0;
    continue;
   }
   const meta=this.speciesMeta[variant];
   const specMax=meta.specMax,conform=meta.conform,ranges=meta.ranges;
   let rows=[];let minDist=Infinity;
   const visit=s=>{
    const d=Math.hypot(s.x-camera.x,s.y-camera.y,s.z-camera.z);
    const eff=d*speedScale;
    if(lod===0){
     if(hasCoreSibling){if(eff>=ranges.d01Lo+1.5)return;}
     else if(lod0Core){if(eff<ranges.d01Lo+1.5||eff>=ranges.d01Hi+pad)return;}
     else{if(eff>=ranges.d01Hi+pad)return;}
    }
    else if(lod===1){if(eff<=ranges.d01Lo-pad||eff>=ranges.d12Hi+pad)return;}
    else{if(eff<=(meta.source?ranges.d01Lo:ranges.d12Lo)-pad||d>=Math.max(specMax,minRange)+2.5)return;}
    if(!this.placedSet.has(s)&&!inView(s.x,s.y+meta.halfH*s.size,s.z,meta.radius*s.size,d))return;
    if(d<minDist)minDist=d;
    s._successionScale=this.placedSet.has(s)?1:crownScale(this.succession,meta.guild,s.x,s.z);
    if(lod===2&&meta.source){
     // Measure broad canopies across their full spread. Fitting only
     // the bounding radius merges neighbouring fans into large discs.
     const span=Math.max(.12,meta.radius-.35,meta.spread??0)*s.size*s._successionScale;
     // Contact poses include the site transform. Wind samples are local.
    s._worldPose=slots.has(s.id);
    const sample=!s._worldPose&&windDmgByVar?.[variant]?.intactFrac===1?stand.sample(s):null;
    s._windBase=slots.get(s._worldPose?s.id:sample?.site.id);
    const source=s._worldPose?this.sectionSources?.get(s.id)?.reduced??meta.source:meta.source;
    s._cut=crownCut(source,span*pixels/Math.max(.1,d),d/Math.max(specMax,minRange),day,s.x,s.z);
     if(!s._cut.length)return;
    }
    rows.push(s);
   };
   for(const s of nearByVar[variant])visit(s);
   if(lod===2)for(const s of macroByVar[variant])visit(s);
   const sandVer=activeSand?.version??0;
   for(let j=0;j<rows.length;j++){
    const r=rows[j];
    const d=this.disturbedSites.get(r.id);
    const summary=stand?.crownSummary?.(r.id,!!this.detail)??null;
    r._summary=summary;
    r._disturbed=d;
    r._sy=r.y+(d?d.dy:(summary?.dropY??(sandVer>0?activeSand.offset(r.x,r.z):0)));
   }
   if(rows.length>1)rows.sort((a,b)=>a._sy-b._sy);
   // Sort roots once, then expand into contiguous runs of instances. The
   // same per-site terrain contact and pose apply to every lobe in a run.
   if(lod===2&&meta.source){
    const sites=rows;rows=[];
    for(const site of sites)for(let k=0;k<site._cut.length;k++)rows.push(site);
   }
   if(!g.attributes.site||g.attributes.site.count<rows.length){
    const capacity=2**Math.ceil(Math.log2(Math.max(16,rows.length)));
    g.setAttribute('site',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    g.setAttribute('growthPose',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    g.setAttribute('siteTrait',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    g.setAttribute('siteSlope',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    delete g._maxInstanceCount;
   }
   if(!g.attributes.rootDelta||g.attributes.rootDelta.count<rows.length)
    g.setAttribute('rootDelta',new T.InstancedBufferAttribute(new Float32Array(g.attributes.site.count*(this.liveShore?4:1)),this.liveShore?4:1));
   if(!mesh.userData.rootYs||mesh.userData.rootYs.length<rows.length){
    mesh.userData.rootYs=new Float32Array(Math.max(16,rows.length));
   }
   g.attributes.rootDelta.needsUpdate=true;
   if(lod===2&&meta.source)writeCrownCuts(g,rows);
   mesh.userData.rootSites=rows;mesh.userData.driftRuns=null;
   const rootYs=mesh.userData.rootYs;
   let minRootY=Infinity;
   const windDmg=windDmgByVar?.[variant]??null;
   for(let j=0;j<rows.length;j++){
    const r=rows[j];
    const d=r._disturbed;
    const summary=r._summary;
    const sy=r._sy;
    rootYs[j]=sy;
    if(j&&r===rows[j-1]){
     const a=g.attributes;
     a.rootDelta.copyAt(j,a.rootDelta,j-1);
     copySite(a.site,j);copySite(a.growthPose,j);copySite(a.siteTrait,j);copySite(a.siteSlope,j);
     continue;
    }
    g.attributes.rootDelta.setX(j,conform>.01?0:rootHeight(r,lod));
    if(sy<minRootY)minRootY=sy;
    g.attributes.site.setXYZW(j,r.x,sy,r.z,r.yaw);
    if(lod===2){
     writeCanopyPose(g,j,r,land,windDmg,specMax);
    }else{
     const active=slots.has(r.id),sample=active?null:stand?.sample(r);
     g.attributes.growthPose.setXYZ(j,r.size*(r._successionScale??1),slots.get(active?r.id:sample?.site.id)??-1,Number(active));
     g.attributes.siteTrait.setXYZW(j,r.vitality??1,(r.leanX??0)+(d?.lx??0),(r.leanZ??0)+(d?.lz??0),specMax);
    }
    const bedY=(r.bedY??r.y)+(sandVer>0?activeSand.offset(r.x,r.z):0);
    g.attributes.growthPose.setW(j,bedY);
    if(this.liveShore){
     const soil=r.leafSite;
     g.attributes.rootDelta.setXYZW(j,g.attributes.rootDelta.getX(j),soil?.[0]??0,packLeafTraits(soil),soil?.[2]??0);
    }
    g.attributes.siteSlope.setXYZW(j,r.slopeX??0,r.slopeZ??0,r.hueShift??0,conform);
   }
   g.attributes.site.needsUpdate=g.attributes.growthPose.needsUpdate=g.attributes.siteTrait.needsUpdate=g.attributes.siteSlope.needsUpdate=true;
   g.instanceCount=rows.length;
   mesh.userData.fullCount=rows.length;
   if(g.userData.primaryIndexCount){
    if(lod0Core){
     g.setDrawRange(0,g.userData.primaryIndexCount);
    }else{
     g.setDrawRange(0,minDist*speedScale>=ranges.d01Lo?g.userData.primaryIndexCount:g.userData.fullIndexCount);
    }
   }
   mesh.userData.activeVisible=rows.length>0;
   mesh.userData.minRootY=minRootY;
   mesh.userData.minDist=minDist;
   mesh.visible=rows.length>0;
  }
 }
 pick(ray,nearest,sim,includeMarks){
  const p=new T.Vector3(),q=new T.Vector3(),end=new T.Vector3(),start=new T.Vector3(),hit=new T.Vector3(),matrix=new T.Matrix4();
  for(const site of this.visible??[]){
   if(!this.inverseParts[site.variant]?.length)continue;
   const dOff=this.disturbedSites.get(site.id)?.dy??0;
   const effSite=dOff?{...site,y:site.y+dOff}:site;
   p.set(effSite.x,effSite.y+effSite.size,effSite.z);
   const bound=sim?.shore||this.liveShore?this.pickBounds[site.variant]+1:4;
   if(ray.distanceSqToPoint(p)>bound*bound*effSite.size*effSite.size&&!sim?.stand?.active.has(effSite.id)&&!sim?.stand?.parked.has(effSite.id))continue;
   const asset=this.assets[effSite.variant];
   for(const [j,part] of asset.parts.entries()){
    const r=sim?.get(effSite.id,part.id),s=part.stamps[0];
    if(sim?.stand)sim.stand.pose(effSite,part,matrix);
    else matrix.multiplyMatrices(crownTransform(effSite),reedPartMatrix(part));
    start.set(0,0,0).applyMatrix4(matrix);end.set(0,2*s.size[1],0).applyMatrix4(matrix);
    const d2=ray.distanceSqToSegment(start,end,hit,q);
    const accept=(d2,radius,mark=null)=>{
     if(d2>radius*radius)return;
     // Aim at the near bark surface. A small hand centred on a pine
     // axis can disappear entirely inside the trunk.
     if(!mark&&(sim?.shore||this.liveShore)){
      const front=Math.sqrt(Math.max(0,(radius-.03)**2-d2));
      hit.addScaledVector(ray.direction,-Math.min(hit.distanceTo(ray.origin),front));
     }
     const distance=hit.distanceTo(ray.origin);if(nearest&&nearest.distance<=distance)return;
     nearest={point:hit.clone(),normal:hit.clone().sub(q).normalize(),distance,partId:part.id,mark,materialId:mark?.materialId??s.materialId,
      instanceId:effSite.id,reedSite:effSite,assetName:asset.name,assetId:this.placed.some(s=>s.id===effSite.id)?asset.id:undefined};
    };
    if(!r?.sawn&&!sim?.stand?.parked.get(effSite.id)?.saved.get(part.id)?.sawn)accept(d2,(r?.field?.shapes?.[0]?.radius??s.size[0])*effSite.size+.03);
    if(!includeMarks)continue;
    const sample=r?null:sim?.stand?.sample(effSite);
    const hinges=r?sim.paintedHinges.parts.get(r.key):sim?.stand?.parked.get(effSite.id)?.saved.get(part.id)?.hinges??sim?.stand?.windWorld?.paintedHinges.parts.get(sample?.site.id+':'+part.id);
    let pose=matrix;
    const transform=v=>v.applyMatrix4(pose);
    for(const mark of part.marks){
     if(growthOnDay(plantWindow(asset.speciesId??asset.id?.replace(/^example-/,''),mark.id),this.uniforms.coastalDay.value,effSite.x,effSite.z,this.uniforms.coastalHour.value)<.04)continue;
     const hinge=hinges?.find(h=>h.mark.id===mark.id);
     if(hinge?.severed)continue;
     const owner=r?.sawn?hinge?.owner:sim?.stand?.parked.get(effSite.id)?.records?.get(hinge?.owner);
     pose=owner?.matrix??matrix;
     const root=new T.Vector3(...mark.root);
     if(ray.distanceSqToPoint(transform(start.copy(root)))>(1.8*mark.length*effSite.size)**2)continue;
     const angle=hinge?.angle??0;
     const along=new T.Vector3(...mark.axis),up=new T.Vector3(...mark.up),side=along.clone().cross(up).normalize();
     along.applyAxisAngle(side,angle);up.applyAxisAngle(side,angle);
     if(mark.kind==='dab'){
      const tangent=along.clone().addScaledVector(up,.48*mark.curl).normalize();
      transform(end.copy(root).addScaledVector(tangent,mark.length));
      accept(ray.distanceSqToSegment(start,end,hit,q),Math.max(.025,effSite.size*mark.length*mark.width*.7),mark);
      continue;
     }
     const profile=markProfile(mark);
     for(let k=1;k<=4;k++){
      const t=k/4;
      transform(end.copy(root).addScaledVector(along,mark.length*t).addScaledVector(up,mark.length*mark.curl*.48*t*t));
      const width=effSite.size*mark.length*mark.width*ribbonWidth(t-.125,...profile);
      accept(ray.distanceSqToSegment(start,end,hit,q),Math.max(.015,width),mark);start.copy(end);
     }
    }
   }
  }
  return nearest;
 }
  clear(){
   this.contactCache=null;
   this.canopy?.dispose();this.canopy=null;this.canopyReady=0;
   this.transparency.projection?.dispose();this.transparency.projection=null;for(const mesh of this.group.children)mesh.geometry.dispose();this.group.clear();this.tiles.clear();this.macroTiles?.clear();this.horizonTiles?.clear();this.visible=[];this.filtered?.clear();this.disturbedSites?.clear();this._lastSandVersion=0;this.signature=undefined;}
  drawShadows(renderer,shadowCamera,maxDistWorld=Infinity){
   if(!this.group.children.length)return;
   if(!this.shadowMaterials){
    const mkShadow=(withSkin)=>new T.ShaderMaterial({
     uniforms:this.uniforms,
     colorWrite:false,depthWrite:true,depthTest:true,side:T.DoubleSide,
     vertexShader:(this.liveShore?'#define ISLAND_GRID 1\n':'')+wetlandSurfaceGLSL+`
      attribute vec3 along,sideways,growthPose;attribute vec4 leafAxis,foliageOptics;
      ${leafFacesGLSL}
      ${seasonVertex}
      attribute vec4 quadLod,skin,leafRoot,site,siteTrait,siteSlope;
      uniform float reedWindTime,reedWindAmp;
      uniform sampler2D poses,angles;
      varying vec2 vG;
      vec3 turn(vec3 v,float c,float s){return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
      vec3 rotateLeaf(vec3 v,float c,float s){return c*v+cross(leafAxis.xyz,v)*s+leafAxis.xyz*dot(leafAxis.xyz,v)*(1.-c);}
      mat3 basisAt(int row){return mat3(texelFetch(poses,ivec2(0,row),0).xyz,texelFetch(poses,ivec2(1,row),0).xyz,texelFetch(poses,ivec2(2,row),0).xyz);}
      void main(){
       float size=growthPose.x;
       if(projectionMatrix[3][3]>.5){
        vec4 sClip=projectionMatrix*viewMatrix*vec4(site.xyz,1.);
        float span=4.2;
        #ifdef ISLAND_GRID
         span=max(span,length(position)+length(along)+length(sideways));
        #endif
        vec2 padClip=vec2(abs(projectionMatrix[0][0]),abs(projectionMatrix[1][1]))*(span*size+2.5);
        if(any(greaterThan(abs(sClip.xy),vec2(1.)+padClip))){
         gl_Position=vec4(2.,2.,2.,1.);vG=vec2(9.);return;
        }
       }
       vec3 world=position,axis=along,width=sideways;
       ${withSkin?'':'if(skin.w<-.5)world=leafRoot.xyz;'}
       float growth=organGrowth(foliageOptics.w,site.xz);
       if(growth<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
       #ifdef ISLAND_GRID
        if(leafAxis.w>1.)world-=(1.-growth)*budVector(leafAxis.w);
       #endif
       axis*=growth;width*=growth;
       float c=cos(site.w),s=sin(site.w);
       ${withSkin?`if(growthPose.y>=0.){
        ${poseSectionGLSL}
       }
       if(growthPose.z<.5){
        if(foliageOptics.y<.98){
         float seedA=fract(sin(dot(site.xz,vec2(127.1,311.7)))*43758.5453);
         float seedB=fract(seedA*17.31);
         float scaleXZ=.88+.24*seedA,scaleY=.90+.20*seedB;
         world.xz*=scaleXZ;axis.xz*=scaleXZ;width.xz*=scaleXZ;
         world.y*=scaleY;axis.y*=scaleY;width.y*=scaleY;
        }
        world=site.xyz+turn(world,c,s)*size;axis=turn(axis,c,s)*size;width=turn(width,c,s)*size;
        float relH=max(0.,world.y-site.y);
        if(siteSlope.w>.01){
         world.y+=((world.x-site.x)*siteSlope.x+(world.z-site.z)*siteSlope.y)*siteSlope.w;
        }
        if(useWetlandSurface&&granular){
         world.y+=wetlandVertexSand(site.xz);
        }
        float sway=.05*reedWindAmp*sin(reedWindTime*2.1+site.x*.45+site.z*.37);
        world.xz+=siteTrait.yz*(relH*relH*.13+relH*sway);
       }`:`
       ${reducedWindGLSL}
       if(!worldPose){
       float intactF=clamp(growthPose.y,.14,1.);
       float hCollapse=clamp(growthPose.z,.22,1.);
       if(foliageOptics.y<.98){
        float seedA=fract(sin(dot(site.xz,vec2(127.1,311.7)))*43758.5453);
        float seedB=fract(seedA*17.31);
        float scaleXZ=.88+.24*seedA,scaleY=.90+.20*seedB;
        world.xz*=scaleXZ;axis.xz*=scaleXZ;width.xz*=scaleXZ;
        world.y*=scaleY;axis.y*=scaleY;width.y*=scaleY;
       }
       world.y*=hCollapse;axis.y*=hCollapse;width.y*=hCollapse;
       float radialF=mix(.52,1.,intactF);
       width.xz*=radialF;axis.xz*=radialF;
       world=site.xyz+turn(world,c,s)*size;axis=turn(axis,c,s)*size;width=turn(width,c,s)*size;
       float relH=max(0.,world.y-site.y);
       if(siteSlope.w>.01){
        world.y+=((world.x-site.x)*siteSlope.x+(world.z-site.z)*siteSlope.y)*siteSlope.w;
       }
       if(useWetlandSurface&&granular){
        world.y+=wetlandVertexSand(site.xz);
       }
       float sway=.05*reedWindAmp*sin(reedWindTime*2.1+site.x*.45+site.z*.37);
       world.xz+=siteTrait.yz*(relH*relH*.13+relH*sway);
       if(skin.z==0.){world.xz+=siteTrait.yz*relH*.22;axis.xz+=siteTrait.yz*(.24*length(axis));}
       }`}
       vG=quadLod.xy*1.35;
       if(foliageOptics.z<0.){${expandSection} vG=vec2(0.);}
       vec3 wPos=world+axis*vG.x+width*vG.y;
       gl_Position=projectionMatrix*viewMatrix*vec4(wPos,1.);
      }`,
     fragmentShader:'varying vec2 vG;void main(){if(dot(vG,vG)>1.45)discard;gl_FragColor=vec4(0.);}'
    });
    this.shadowMaterials=[mkShadow(true),mkShadow(false)];
   }
   const nearShadow=maxDistWorld<=22.0;
   const saved=[];
   for(const mesh of this.group.children){
    if(!mesh.visible)continue;
    if(mesh.userData.horizon){
     mesh.visible=false;saved.push({mesh,visible:true});
     continue;
    }
    const minDist=mesh.userData.minDist??0;
    if(minDist>maxDistWorld+6.0||(nearShadow&&!this.detail&&mesh.userData.lod===2)){
     mesh.visible=false;saved.push({mesh,visible:true});
     continue;
    }
    const g=mesh.geometry;
    if(g.instanceCount>0){
     const origMat=mesh.material;
     const entry={mesh,mat:origMat};
     if(mesh.userData.lod===0&&g.userData.primaryIndexCount&&g.drawRange.count!==g.userData.primaryIndexCount){
      entry.drawStart=g.drawRange.start;
      entry.drawCount=g.drawRange.count;
      g.setDrawRange(0,g.userData.primaryIndexCount);
     }
     saved.push(entry);
     mesh.material=this.shadowMaterials[mesh.userData.lod<2?0:1];
    }
   }
   try{
    if(saved.some(s=>s.mat))renderer.render(this.group,shadowCamera);
   }finally{
    for(const s of saved){
     if(s.visible)s.mesh.visible=true;
     if(s.mat!==undefined)s.mesh.material=s.mat;
     if(s.drawCount!==undefined)s.mesh.geometry.setDrawRange(s.drawStart,s.drawCount);
    }
   }
  }
  dispose(){this.clear();this.poses.dispose();this.angles.dispose();this.transparency.dispose();this.shadowMaterials?.forEach(m=>m.dispose());this.group.removeFromParent();}
 }

function copySite(attr,j){
 const a=attr.array,i=4*j;
 a[i]=a[i-4];a[i+1]=a[i-3];a[i+2]=a[i-2];a[i+3]=a[i-1];
}

function writeCanopyPose(g,j,r,land,windDmg,specMax){
 const summary=r._summary,d=r._disturbed;
 // The pose texture already contains bend and shortening. Applying the
 // aggregate again would shrink every lobe when Play is pressed.
 if(r._windBase!=null)windDmg=null;
 const wExp=r._windExp??(r._windExp=(land.windExposure?land.windExposure(r.x,r.z):1.0));
 const expW=Math.max(0.35,Math.min(1.35,wExp));
 const wIntact=windDmg?1-(1-windDmg.intactFrac)*expW:1;
 const wHeight=windDmg?1-(1-windDmg.heightScale)*expW:1;
 const intactFrac=Math.max(0.14,Math.min(1.0,(summary?.intactFrac??1)*(d?.uprooted?0.65:1)*wIntact));
 const heightScale=Math.max(0.22,Math.min(1.0,(summary?.heightScale??1)*(d?.uprooted?0.72:1)*wHeight));
 const lx=(r.leanX??0)+(d?.lx??0)+(summary?.tiltX??0)+(windDmg?.leanX??0)*expW;
 const lz=(r.leanZ??0)+(d?.lz??0)+(summary?.tiltZ??0)+(windDmg?.leanZ??0)*expW;
 g.attributes.growthPose.setXYZ(j,r.size*(r._successionScale??1),intactFrac,heightScale);
 g.attributes.siteTrait.setXYZW(j,r.vitality??1,lx,lz,specMax);
}

function refreshCanopy(reeds,land,damage,stand){
 for(const mesh of reeds.group.children){
  const {rootSites,lod,variant}=mesh.userData;
  if(lod!==2||!rootSites?.length)continue;
  const g=mesh.geometry,limit=reeds.speciesMeta[variant].specMax;
  for(let j=0;j<rootSites.length;j++){
   const r=rootSites[j];
   if(j&&r===rootSites[j-1]){
    copySite(g.attributes.growthPose,j);copySite(g.attributes.siteTrait,j);
    continue;
   }
   r._summary=stand?.crownSummary?.(r.id,!!reeds.detail);
   writeCanopyPose(g,j,r,land,damage?.[variant],limit);
  }
  g.attributes.growthPose.needsUpdate=g.attributes.siteTrait.needsUpdate=true;
 }
}

function refreshReedRoots(meshes,sample,driftOnly){
 for(const mesh of meshes){
  const {rootSites,lod}=mesh.userData;
  if(!rootSites?.length||mesh.userData.conform>.01)continue;
  const delta=mesh.geometry.attributes.rootDelta;
  let dirty=false;
  let runs=mesh.userData.driftRuns;
  if(!driftOnly||!runs){
   runs=mesh.userData.driftRuns=[];
   for(let j=0;j<rootSites.length;){
    const first=j,site=rootSites[j++];
    while(j<rootSites.length&&rootSites[j]===site)j++;
    if(!sample.outsideDrift(site))runs.push(first,j);
    if(driftOnly)continue;
    const value=Math.fround(sample(site,lod));
    if(value!==delta.getX(first)){for(let k=first;k<j;k++)delta.setX(k,value);dirty=true;}
   }
  }
  if(driftOnly)for(let j=0;j<runs.length;j+=2){
   const first=runs[j],end=runs[j+1],value=Math.fround(sample(rootSites[first],lod));
   if(value!==delta.getX(first)){for(let k=first;k<end;k++)delta.setX(k,value);dirty=true;}
  }
  if(dirty)delta.needsUpdate=true;
 }
}

export function reedRootSampler(land,sand,ex,ez){
 const fade=(d,a,b)=>{const t=Math.max(0,Math.min(1,(d-a)/(b-a)));return 1-t*t*(3-2*t);};
 const drift=(x,z)=>sand?.transportHeight?.(x,z)*fade(Math.hypot(x-ex,z-ez),25,65)||0;
 // Adjacent roots share grid vertices. Keep exact coordinates and discard
 // the cache at the end of this update, including when the grid slides.
 const columns=new Map();
 const grid={height(x,z){
  let column=columns.get(x);
  if(!column)columns.set(x,column=new Map());
  let h=column.get(z);
  if(h===undefined){h=land.height(x,z)+drift(x,z);column.set(z,h);}
  return h;
 }};
 const sample=({x,z,terrainY},lod)=>{
  const d=Math.hypot(x-ex,z-ez);
  if(d>=180)return 0;
  const span=Math.max(Math.abs(x-ex),Math.abs(z-ez));
  if(span<=4.5||(lod<2&&span<10.5))return drift(x,z);
  const base=terrainY??land.height(x,z);
  return (groundGridTriangleHeight(grid,ex,ez,x,z)-base)*fade(d,72,180);
 };
 sample.outsideDrift=({x,z})=>Math.abs(x-ex)>75||Math.abs(z-ez)>75;
 return sample;
}
