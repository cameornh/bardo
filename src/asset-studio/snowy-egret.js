import {fishers} from './fishing-bill.js';
import {surveyFisher} from './surface-fishers.js';
import {notice,obscured} from './animal-attention.js';
import {billLandmarks} from './beach-birds.js';
import {waders} from './coastal-waders.js';

export const egret={id:'snowy-egret',guild:'snowyEgrets',commonName:'Snowy egret',
 scientific:'Egretta thula',group:'Shallow-water wader',scaleRangeCm:[56,66],
 bodyHeight:.21,width:.195,span:1.66,legs:.34,color:[.92,.916,.885],accent:[.95,.59,.061],
 surveySalt:18359,searchLengths:4,bucket:'shrimp',food:'shrimp',submerged:true,watch:'watching the shallows'};
export const turnstone={id:'ruddy-turnstone',guild:'ruddyTurnstones',commonName:'Ruddy turnstone',
 scientific:'Arenaria interpres',group:'Wash-line shorebird',scaleRangeCm:[21,25],
 bodyHeight:.305,width:.302,span:2.21,legs:.17,color:[.199,.129,.083],accent:[.91,.187,.026],
 surveySalt:77387,wrack:true,searchLengths:11,stride:.82,bucket:'hoppers',food:'wrack crustacean',submerged:false,watch:'searching the wash line'};
export const semipalmated={id:'semipalmated-plover',guild:'semipalmatedPlovers',commonName:'Semipalmated plover',
 scientific:'Charadrius semipalmatus',group:'Tidal flat shorebird',scaleRangeCm:[16,19],
 bodyHeight:.306,width:.296,span:2.18,legs:.18,color:[.183,.138,.098],accent:[.83,.27,.041],
 surveySalt:79757,searchLengths:10,stride:1.04,bucket:'hoppers',food:'beach hopper',submerged:false,watch:'watching the wet margin'};
export const willet={id:'willet',guild:'willets',commonName:'Willet',
 scientific:'Tringa semipalmata',group:'Tidal flat shorebird',scaleRangeCm:[33,39],
 bodyHeight:.28,width:.292,span:1.99,legs:.23,color:[.42,.373,.304],accent:[.155,.181,.189],
 surveySalt:61987,bayOnly:true,searchLengths:9,bucket:'fiddlers',food:'fiddler crab',submerged:false,watch:'searching the exposed flat'};
export const heron={id:'great-blue-heron',guild:'greatBlueHerons',commonName:'Great blue heron',
 scientific:'Ardea herodias',group:'Shallow-water wader',scaleRangeCm:[103,129],
 bodyHeight:.233,width:.22,span:1.64,legs:.38,upperLeg:.47,lowerLeg:.58,color:[.222,.292,.366],accent:[.91,.476,.049],
 surveySalt:71909,searchLengths:4.6,stride:.23,bucket:'forageFish',food:'fish',submerged:true,watch:'waiting for fish'};
export const tidalHunters={...fishers,[heron.guild]:heron,[egret.guild]:egret,[willet.guild]:willet,[turnstone.guild]:turnstone,[semipalmated.guild]:semipalmated};
export const wadingBirds=Object.fromEntries(Object.values(tidalHunters).map(b=>[b.id,b]));
const water=(ctx,x,z)=>ctx.waterHeightAtFn?.(ctx.sea,ctx.land,x,z)??ctx.seaLevel;
const reach=a=>waders[a.guild].wade*a.len*(a.sizeScale??1);
const awake=hour=>hour>=5.5&&hour<19.5;

// The mean-tide transect defines a territory. Prospect nearby elevations
// at the current tide, both when surveying a new patch and while living in it.
const bankProfile={minDepth:-Infinity,flat:.05,radii:[.8,2.7,6,10,16,24]};
function dryBank(land,sea,bank){
 if(land.height(bank.x,bank.z)>=sea)return bank;
 return shallows(land,sea,bank.x,bank.z,0,0,bankProfile)??bank;
}
const feedingRadii=[.8,2.7,6];
function shallows(land,sea,x,z,limit,phase,diet,preferred=diet.flat){
 const radii=diet.radii??feedingRadii;
 let best,score=Infinity;
 for(let i=0;i<=radii.length*8;i++){
  const r=i===0?0:radii[(i-1)>>3];
  const theta=i*Math.PI/4+phase;
  const u=x+r*Math.cos(theta),v=z+r*Math.sin(theta),h=land.height(u,v);
  const d=sea-h;
  if(d<diet.minDepth||d>limit)continue;
  const cost=Math.abs(d+preferred)+.006*r;
  if(cost<score){score=cost;best={x:u,z:v,h};}
 }
 return best;
}

export function surveyWader(bird,land,point,along,rng,add,sea,bay,flats,wrackAt){
 const diet=waders[bird.guild];
 if(diet.aerial)return surveyFisher(bird,land,point,along,rng,add,sea,bay);
 // Prospect the same physical terraces as the surface fauna, regardless
 // of occupancy. Pick a transect independently where none were surveyed.
 const level=land.climate.seaLevelOffset,t=rng();
 const half=diet.halfBand??.16;
 const plots=flats?.filter(s=>Math.abs(s.h-level-diet.flat)<half);
 const plot=plots?.[Math.floor(t*plots.length)];
 const axis=plot?.a??along+(t-.5)*24;
 // Where drift accumulates, prospect the same strand as the litter
 // fauna. Never consult the current list of visible prey to place a bird.
 const line=bird.wrack?wrackAt?.(land,axis,sea):undefined;
 let flat=plot,bank;
 for(let d=bay?205:-8;d<=(bay?294:46);d++){
  const [x,z]=point(land,d,axis),h=land.height(x,z),y=h-level;
  const delta=Math.abs(y-diet.flat),err=line==null?delta:Math.abs(line-d);
  if(!plot&&delta<half&&(!flat||err<flat.err))flat={x,z,h,err};
  if(y>.38&&(!bank||y<bank.h-level))bank={x,z,h};
 }
 if(!flat||!bank)return;
 const [min,max]=bird.scaleRangeCm;
 const len=min*.01+(max-min)*.01*rng(),height=bird.bodyHeight*len,phase=6.28*rng();
 const roost=dryBank(land,sea,bank);
 // Store the bank selected at mean tide. Use the nearest dry landing
 // during a flood without shifting the territory on each visit.
 const site=awake(land.climate.solarHour)&&shallows(land,sea,flat.x,flat.z,diet.wade*len,phase,diet,bird.wrack?flat.h-sea:diet.flat)||roost;
 add({speciesId:bird.id,guild:bird.guild,commonName:bird.commonName,scientific:bird.scientific,
  len,height,width:bird.width*len,wingSpan:bird.span*len,color:bird.color.slice(),accent:bird.accent.slice(),
  rank:rng(),lifeStage:'adult',sex:rng()<.5?'F':'M',maxAge:16*365*24,
  x:site.x,z:site.z,y:site.h+bird.legs*len+.38*height,bedY:site.h,homeX:flat.x,homeZ:flat.z,
  homeAlong:axis,bankX:bank.x,bankZ:bank.z,flatSite:site===roost?null:site,phase,
  state:site===roost?'roosting':bird.watch});
}

export function inWadingRange(a,p,ctx){
 const bird=tidalHunters[a.guild],diet=waders[a.guild];
 const depth=water(ctx,a.x,a.z)-ctx.land.height(a.x,a.z);
 const surface=water(ctx,p.x,p.z),bed=ctx.land.height(p.x,p.z);
 const planted=a.bipedRig?.motion?.feet.some(f=>f.plant);
 if(!planted||a.airborne||depth<diet.minDepth||depth>reach(a)||surface-bed>reach(a)||p.y<bed)return false;
 if(bird.submerged){
  if(p.y>surface)return false;
 }else{
  // A surface feeder can only pick an exposed animal still on the flat.
  // Ground support is sampled over the crab's footprint on uneven sand.
  const height=(p.height??p.width)*(p.sizeScale??1);
  const support=p.bedY??bed;
  if(p.falling||p.y<surface||surface-bed<diet.minDepth||p.y-support>1.5*height||
     p.alertStage===3||p.burrowDepth>0||p.state==='burrowed')return false;
 }
 return p.y>=a.y-(a.bipedRig.legH+.38*a.height+.10*a.len)*(a.sizeScale??1);
}

export function huntShallows(a,dt,ctx,placed,consume,exposure){
 const rig=a.bipedRig,intent=rig?.intent;
 const bird=tidalHunters[a.guild],diet=waders[a.guild];
 if(!intent||dt<=0)return;
 const {land,seaLevel,time}=ctx,hx=a.homeX??a.x,hz=a.homeZ??a.z;
 const sun=awake(land.climate.solarHour),limit=reach(a),L=a.len*(a.sizeScale??1);
 const alarm=ctx.stimuli?.senseThreat(a,null,seaLevel),flee=alarm?.threat>.18;
 const flooded=water(ctx,a.x,a.z)-land.height(a.x,a.z)>limit;
 const phase=(a.phase??0)+time*.14;
 if(!(a.surveyAt>time)||Math.abs(seaLevel-a.surveyLevel)>.025){
  a.flatSite=shallows(land,seaLevel,hx,hz,limit,phase,diet,bird.wrack?land.height(hx,hz)-seaLevel:diet.flat);
  a.roostSite=dryBank(land,seaLevel,{x:a.bankX??hx,z:a.bankZ??hz});
  a.surveyAt=time+1.3;a.surveyLevel=seaLevel;
 }
 const rest=!sun||!a.flatSite||a.satiation>.83;
 const goal=rest?a.roostSite??{x:a.bankX??hx,z:a.bankZ??hz}:a.flatSite;
 let tx=goal.x,tz=goal.z;
 if(flee){
  tx=a.x+4*(a.x-(alarm.threatX??a.x-Math.cos(a.yaw)));
  tz=a.z+4*(a.z-(alarm.threatZ??a.z-Math.sin(a.yaw)));
 }
 let prey;
 if(!flee&&!placed&&!rest&&!flooded&&!a.airborne&&!(a.feedTimer>0||a.digestUntil>time)){
  const {eye}=billLandmarks(a);
  let best=bird.searchLengths*L;
  for(const p of ctx.nearList?.(bird.bucket,a)??ctx[bird.bucket]??[]){
   if(!diet.diet[p.guild]||!p.emerged||p.isPlaced||p.carried||p.alive===false||p.visibility<=.05)continue;
   const gap=Math.hypot(p.x-a.x,p.z-a.z);
   if(gap>=best||!inWadingRange(a,p,ctx))continue;
   const cost=gap/Math.max(.01,exposure(p,ctx.ecology,a.guild));
   if(cost>=best||obscured(land,eye,p.x,p.y,p.z))continue;
   best=cost;prey=p;
  }
  if(prey){
   notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.9,time,.7);
   tx=prey.x;tz=prey.z;
   if(consume(a,prey,.16,ctx))a.state='swallowing '+bird.food;
  }
 }
 // Never use a predicted position to award a catch. The shared bird
 // controller closes the remaining gap and unfolds the neck on later steps.
 if(prey)a.strikeY=(a.strikeY??a.bedY)+(prey.y-(a.strikeY??a.bedY))*(-Math.expm1(-dt*14));
 const dx=tx-a.x,dz=tz-a.z,r=Math.hypot(dx,dz);
 const flight=flee||flooded||(!prey&&r>(a.airborne?1.1:5));
 const strideLimit=(bird.stride??.53)*L;
 const speed=Math.min(flight?3.8:strideLimit,2*r);
 intent.order={heading:r>.02?Math.atan2(dz,dx):a.yaw,speed,flight,strideLimit,
  vx:speed*dx/(r||1),vz:speed*dz/(r||1),vy:Math.max(-1.5,Math.min(1.5,2*(seaLevel+1.15-a.y)))};
 if(!(a.state==='swallowing '+bird.food&&a.digestUntil>time))
  a.state=flee?'flushing':flight?'crossing the flat':rest?'heading to the bank':prey?'stalking '+bird.food:bird.watch;
 if(rest&&!flight&&r<.18)a.state='roosting';
 a.stateLabel=a.state;
}
