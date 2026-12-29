// Imagined litter community. Metres, seconds and linear reflectance.
// Rooted colonies, crawlers and scavengers share one light response.
import {subtidal,pelagicNight,bedSupply,marineCover,standingCrop,extension} from './subtidal.js';
import {blocked,barriers} from '../wildlife-barriers.js';
import {nightLight} from '../coastal-climate.js';
import {wrackCenter} from '../coastal-props.js';

const ink=[.022,.019,.032],plum=[.097,.017,.048],blue=[.017,.026,.049];
export const decomposers=[
 {id:'ink-horn',name:'Ink horn',form:'horn',length:.145,width:.092,height:.184,color:ink,
  note:'A single black crescent rises from each root. Look for tiny hooks coming through black mats and much taller horns in sheltered litter.'},
 {id:'porcelain-cap',name:'Porcelain cap',form:'cap',length:.145,width:.126,height:.123,color:[.875,.815,.815],
  note:'A pale fungus with two round spore pits and a short, nearly horizontal mouth. The mouth can slant either way and narrows when the pits grow close together. Each cap grows on its own stalk. Some spread into fans, others lean to one side or swell into uneven bells.'},
 {id:'wine-fan',name:'Wine fan',form:'fan',length:.12,width:.083,height:.19,color:plum,
  note:'A slime mold that raises a branching wine-colored fan tipped with silver spore sacs.'},
 {id:'black-mat',name:'Black mat',form:'mat',length:.26,width:.182,height:.024,color:blue,aggregate:true,
  note:'A bacterial mat. Rippling rings of violet and deep rose stain rotting tissue and damp litter. The visible patch represents a colony.'},
 {id:'black-worm',name:'Black worm',form:'thread',length:.137,width:.012,height:.012,color:[.017,.013,.022],pace:.135,axial:true,
  note:'A plain, legless black thread. A wave of bends pushes against the ground, taking it through damp litter toward scraps.'},
 {id:'shroud-worm',name:'Shroud worm',form:'worm',length:.115,width:.023,height:.054,color:[.74,.717,.706],pace:.028,pairs:2,
  note:'A black litter worm with a ruff of white folds. Bristles grip the ground while the soft rear trails behind.'},
 {id:'coal-grub',name:'Coal grub',form:'grub',length:.071,width:.04,height:.042,color:[.047,.042,.054],pace:.043,pairs:3,
  note:'A charcoal scavenger with a high, arched back. Feels its way through scraps on six small feet.'},
 {id:'forktail',name:'Forkneck',form:'fork',length:.196,width:.044,height:.035,color:ink,pace:.142,pairs:4,
  note:'Two faint blue-gray stripes run along the dark back. Eight feet skitter between stops as the flexible neck sweeps a forked sensory tip over the ground.'},
 {id:'wedge',name:'Wedge',form:'peak',length:.84,width:.405,height:1.52,color:[.028,.018,.032],pace:.30,
  hip:.232,shoulder:.48,brow:.782,bill:[.336,-.143,.041,.031,.036,-.65],crown:.224,arm:.295,leg:.02,
  note:'A triangular brow projects over the open throat. Short legs carry it in a rolling walk. It stoops low to reach carrion.'},
 {id:'belfry',name:'Belfry',form:'crest',length:.95,width:.54,height:1.86,color:blue,pace:.235,
  hip:.196,shoulder:.438,brow:.677,bill:[.283,-.019,.094,.078,.109,0],crown:.328,arm:.355,leg:.022,
  note:'A tall crest, broad muzzle and heavy ringed hands. Usually the slowest of the four large scavengers.'},
 {id:'crook',name:'Crook',form:'hook',length:.51,width:.334,height:2.08,color:[.023,.019,.041],pace:.42,
  hip:.505,shoulder:.729,brow:.9,bill:[.102,-.096,.027,.083,.027,.09],crown:.104,arm:.45,leg:.012,
  note:'The tallest scavenger has a hooked bill, long shins and paired tines on each wrist. It folds almost double to feed.'},
 {id:'hollow-cheek',name:'Hollow cheek',form:'round',length:.63,width:.32,height:1.38,color:[.034,.019,.034],pace:.355,
  hip:.236,shoulder:.465,brow:.817,bill:[.157,-.027,.091,.057,.09,.03],crown:.18,arm:.272,leg:.014,
  note:'A silver eye nearly fills the round head. Short forked hands hang below a narrow waist.'},
 {id:'cowl-slug',name:'Cowl slug',form:'cowl',cohort:2,length:.098,width:.034,height:.095,
  color:[.87,.847,.826],pace:.026,pedal:true,
  note:'A tall black foot carries a smooth ivory shell. Shallow folds follow the curve of the shell as the slug bends to feed. Two black eyes sit wide apart on one cheek, each with a white pupil.'}
];
export const nightById=new Map(decomposers.map(s=>[s.id,s]));
export const nightCohort=Math.max(...decomposers.map(s=>s.cohort??1));
// Keep the original land survey independent of the subtidal census.
export const nightCommunity=new Map([...nightById,...subtidal.map(s=>[s.id,s]),[pelagicNight.id,pelagicNight]]);
export const marineCohort=Math.max(...subtidal.map(s=>s.cohort));
export const waterCohort=pelagicNight.cohort;
export const nightId=id=>id==='indigo-film'?'black-mat':id;
export const darkness=nightLight;

const clamp=v=>Math.max(0,Math.min(1,v));

// Sample the surrounding skyline and use local organic cover as a proxy
// for understory shade. Re-sample after moving, never from the camera.
export function microhabitat(land,x,z,y){
 const e=land.environment?.(x,z,y);
 const litter=e?.organicMatter??0;
 const field=barriers(land);
 let horizon=0;
 for(const [u,v] of [[1,0],[0,1],[-1,0],[0,-1]]){
  const slope=Math.max((land.height(x+.65*u,z+.65*v)-y)/.65,(land.height(x+5*u,z+5*v)-y)/5,0);
  // Probe above the litter, including roofs made from moved wood,
  // stones or packed sand. The four rays sample different quadrants.
  const roof=blocked(field,x,y+.016,z,x+u*1.25,y+2.5,z+v*1.25,.001);
  horizon+=.25*(roof?1:slope/Math.sqrt(1+slope*slope));
 }
 const shade=clamp(horizon+.84*litter+.28*Math.max(0,1-(e?.windExposure??1)));
 return {shade,soil:e?.moisture,organic:litter,shadeX:x,shadeZ:z};
}

// Rank measures individual light sensitivity. Both the number over
// threshold and the rate of search rise as residual light falls.
export function excitation(a,night,scent=0){
 if(!night)return 0;
 const shelter=a.shade??0;
 const local=night+(1-night)*shelter*Math.min(1,3*night);
 const access=.52+.23*(a.organic??0)+.41*shelter+.6*scent;
 const emerge=clamp((local*access-(a.threshold??0))/.13);
 return local*emerge;
}

// Standing water excludes terrestrial colonies. Where a survey has
// soil data it includes the freshwater lens and organic water storage.
export function growthConditions(patch,bed,level,climate,film){
 const soil=patch.soil??clamp((1.5-bed+level)/.85);
 const wet=clamp((bed-level+.02)/.145)*clamp(soil*1.7+(patch.organic??0)+.3*(patch.shade??0));
 const substrate=film==null?1:clamp((film-.11)*2.6);
 return wet*substrate*clamp((climate?.relativeHumidity??.72)*1.48);
}

// Night residents outlast a visit to the sector. Retain position,
// substrate and tissue without archiving any terrain or lighting caches.
export function restingRoot(a){
 const {x,z,yaw,threshold,color,homeAlong,matKey,onFilm,nightGrowth,mealMass}=a;
 return {x,z,yaw,threshold,color,homeAlong,matKey,onFilm,nightGrowth,mealMass,
  ...(a.jet?{y:a.y,phase:a.phase,station:a.station}:{}),
  ...(!a.sessile?{homeX:a.homeX,homeZ:a.homeZ,roam:a.roam}:{})};
}

function body(s,x,z,bed,height,homeAlong){
 return {speciesId:s.id,commonName:s.name,scientific:'Imagined species',guild:'decomposers',
  decomposer:true,axial:s.axial,pace:s.pace,sessile:!s.pace,skipNursery:true,
  lifeStage:'adult',age:0,wingSpan:0,x,y:bed+(s.axial?0:.5*height),z,bedY:bed,
  homeX:x,homeZ:z,homeAlong,height,accent:[.61,.65,.71],densityKgM3:s.density??(s.hip?185:610),
  ...(s.jet?{jet:true}:{}),...(s.subtidal?{subtidal:true}:{})};
}

export function rootSite(id,root,land,height,level=land.climate.seaLevelOffset){
 const {x,z,homeAlong}=root,bed=land.height(x,z);
 const site={...body(nightCommunity.get(id),x,z,bed,height,homeAlong),...root,...microhabitat(land,x,z,bed)};
 site.activity=site.subtidal?bedActivity(site,darkness(land.climate),level-(site.jet?site.y-.5*height:bed)):excitation(site,darkness(land.climate));
 if(site.subtidal){
  site.visibility=site.nightGrowth;
  site.emerged=!!site.activity&&site.visibility>.035;
 }
 return site;
}

export function seedNight(land,point,mid,rng,add,bay,eco,key){
 const datum=land.climate.seaLevelOffset,night=darkness(land.climate);
 const litter=Math.max(0,(eco?.foodAt?.('detritusPool',key)??1)-.05);
 const reserve=litter/(.26+litter);
 // Stratify the exposed island between surf and bay. A baseline
 // recruitment weight keeps open ground eligible alongside wrack,
 // vegetated depressions, dune slopes and sheltered organic soil.
 const sites=[];
 let total=0;
 for(let j=0;j<14;j++){
  const along=mid+46*(rng()-.5),wrack=wrackCenter(along,datum);
  const d=j<2?(bay?242:wrack)+7*(rng()-.5):(bay?136:wrack)+(j-2+rng())/12*(bay?143:136-wrack);
  const [x,z]=point(land,d,along),y=land.height(x,z);
  if(y<datum+.08)continue;
  const habitat=microhabitat(land,x,z,y);
  total+=.36+habitat.shade+habitat.organic+.32*(habitat.soil??0)+.63*Math.exp(-Math.abs(d-wrack)/4);
  sites.push({x,z,along,habitat,total});
 }
 if(!sites.length)return;
 const choose=()=>{
  const q=rng()*total;
  return sites.find(p=>p.total>=q);
 };
 const tall=decomposers.filter(s=>s.hip);
 const visitor=tall[Math.floor(rng()*tall.length)];
 const horn=nightById.get('ink-horn');
 function seed(s,site,x,z,mat){
  const bed=land.height(x,z);
  if(bed<datum+.04)return;
  // The survey weights recruitment sites. A rooted individual may
  // land on the other side of a shadow or the edge of a wet hollow.
  const patch=s.pace?site.habitat:microhabitat(land,x,z,bed);
  const rank=rng(),tint=.92+.16*rng(),threshold=.025+.92*rng();
  const activity=excitation({...patch,threshold},night);
  const sessile=!s.pace;
  const conditions=sessile?growthConditions(patch,bed,datum,land.climate,mat?.nightGrowth):1;
  const vigor=activity*(sessile?reserve*Math.sqrt(conditions):1);
  // Log spacing gives small shoots and exceptional tall fruiting
  // bodies across the strand. Site quality sets a ceiling, food pays
  // for extension up to it. A mat supplies a narrow rooting area.
  const fertility=clamp(.2+patch.organic+.61*patch.shade+.39*reserve);
  const scale=s===horn?.105*Math.pow(31+132*fertility**2,rng())*(mat?.39:1):.87+.26*rng();
  const height=s.height*scale;
  const a={...body(s,x,z,bed,height,site.along),rank,threshold,...patch,
   len:s.length*scale,width:s.width*scale,color:s.color.map(k=>k*tint),
   activity,visibility:vigor,emerged:vigor>.035,nightGrowth:vigor,
   state:vigor?'emerging':'dormant',stateLabel:vigor?'emerging from litter':'dormant'};
  if(s.aggregate)a.matKey=key+':'+x+':'+z;
  if(mat)a.onFilm=mat.matKey;
  add(a);
  return a;
 }
 for(const s of decomposers){
  if(s.hip&&s!==visitor)continue;
  // A sector budget of independent recruits. Resample the habitat
  // and position for every root, including successive fruiting bodies.
  const count=s.hip||s.axial?1:s.pace?2:2+Math.floor(rng()*3);
  for(let i=0;i<count;i++){
   const site=choose(),spread=s.hip?4:s.pairs?.94:1.7;
   const x=site.x+spread*(rng()-.5),z=site.z+spread*(rng()-.5);
   const a=seed(s,site,x,z);
   // Spore arrival uses the survey patch, then growth uses the
   // sampled root. Keep the survey stream stable across older saves.
   if(a?.matKey&&rng()<.32+.38*site.habitat.shade){
    seed(horn,site,x+a.width*.24*(rng()-.5),z+a.width*.24*(rng()-.5),a);
   }
  }
 }
}

// Extinction through the water column supplements terrain shadow.
// The astronomical gate still closes even in very deep water.
export function bedActivity(a,night,depth,scent=0){
 if(!night||depth<=0)return 0;
 const shade=1-(1-(a.shade??0))*Math.exp(-.24*depth);
 return excitation({...a,shade},night,scent)*marineCover(a.height,depth);
}

export function seedSubtidal(land,point,mid,rng,add,bay,eco,key,level=land.climate.seaLevelOffset){
 const datum=land.climate.seaLevelOffset,night=darkness(land.climate);
 const supply=bedSupply(eco,key);
 // Stratify by cross-shore distance. Datum sets the locations of
 // persistent beds. The moving tide controls their activity.
 const sites=[];
 for(let i=0;i<12;i++){
  const along=mid+46*(rng()-.5),u=(i+rng())/12;
  const [x,z]=point(land,bay?230+59*u:-7-112*u,along);
  const bed=land.height(x,z),depth=datum-bed;
  if(depth<.25)continue;
  const patch=microhabitat(land,x,z,bed);
  const weight=.33+patch.shade+patch.organic;
  sites.push({x,z,bed,along,patch,depth,weight});
 }
 if(!sites.length)return;
 for(const s of subtidal){
  const count=s.hip?1:s.pace?2:3;
  for(let i=0;i<count;i++){
   const scale=s.hip?.74+.56*rng():.66+.79*rng(),height=s.height*scale;
   // Weighted sampling without snapping points onto dry shoals.
   let site,best=Infinity;
   for(const p of sites){
    if(p.depth<height+.12)continue;
    const score=-Math.log(1-rng())/p.weight;
    if(score<best){best=score;site=p;}
   }
   if(!site)continue;
   const x=site.x+1.9*(rng()-.5),z=site.z+1.9*(rng()-.5),bed=land.height(x,z);
   if(datum-bed<height+.06)continue;
   const rank=rng(),tint=.88+.22*rng(),threshold=.04+.93*rng();
   const a={...body(s,x,z,bed,height,site.along),...microhabitat(land,x,z,bed),
    rank,threshold,len:s.length*scale,width:s.width*scale,color:s.color.map(v=>v*tint)};
   const activity=bedActivity(a,night,level-bed);
   const growth=s.pace?activity:standingCrop(extension*activity*supply/Math.cbrt(scale));
   add({...a,activity,visibility:growth,nightGrowth:growth,emerged:growth>.035,
    state:growth?s.pace?'searching':'feeding':'dormant',
    stateLabel:growth?s.pace?'searching the seabed':'mineralizing sediment':'dormant'});
  }
 }
}

export function seedWaterColumn(land,point,mid,rng,add,bay,level=land.climate.seaLevelOffset){
 const s=pelagicNight,night=darkness(land.climate);
 for(let i=0;i<3;i++){
  const along=mid+46*(rng()-.5),d=(i+rng())/3;
  const [x,z]=point(land,bay?230+59*d:-7-112*d,along);
  const bed=land.height(x,z),scale=.71+.64*rng(),height=s.height*scale;
  const span=level-bed-2*height;
  if(span<height)continue;
  const station=rng()**2,y=bed+height+span*station,phase=rng()*2*Math.PI,yaw=rng()*2*Math.PI;
  const a={...body(s,x,z,bed,height,along),...microhabitat(land,x,z,bed),y,phase,yaw,station,
   rank:rng(),threshold:.04+.9*rng(),len:s.length*scale,width:s.width*scale,color:s.color.slice()};
  const activity=bedActivity(a,night,level-y+.5*height);
  add({...a,activity,visibility:activity,nightGrowth:activity,emerged:activity>.035,
   state:activity?'searching':'dormant',
   stateLabel:activity?'searching the water column':'dormant'});
 }
}
