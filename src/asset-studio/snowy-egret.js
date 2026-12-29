import {notice,obscured} from './animal-attention.js';
import {billLandmarks} from './beach-birds.js';
import {waders} from './coastal-waders.js';

export const egret={id:'snowy-egret',guild:'snowyEgrets',commonName:'Snowy egret',
 scientific:'Egretta thula',group:'Shallow-water wader',scaleRangeCm:[56,66]};
const diet=waders[egret.guild];
const water=(ctx,x,z)=>ctx.waterHeightAtFn?.(ctx.sea,ctx.land,x,z)??ctx.seaLevel;
const reach=a=>diet.wade*a.len*(a.sizeScale??1);
const awake=hour=>hour>=5.5&&hour<19.5;

// The mean-tide transect defines a territory. Prospect nearby elevations
// at the current tide, both when surveying a new patch and while living in it.
function shallows(land,sea,x,z,limit,phase){
 let best,score=Infinity;
 for(let i=0;i<=24;i++){
  const r=i===0?0:i<=8?.8:i<=16?2.7:6;
  const theta=i*Math.PI/4+phase;
  const u=x+r*Math.cos(theta),v=z+r*Math.sin(theta),h=land.height(u,v);
  const d=sea-h;
  if(d<diet.minDepth||d>limit)continue;
  const cost=Math.abs(d+diet.flat)+.006*r;
  if(cost<score){score=cost;best={x:u,z:v,h};}
 }
 return best;
}

export function surveyEgret(land,point,along,rng,add,sea,bay=true){
 const level=land.climate.seaLevelOffset,axis=along+(rng()-.5)*24;
 let flat,bank;
 for(let d=bay?205:-8;d<=(bay?294:46);d++){
  const [x,z]=point(land,d,axis),h=land.height(x,z),y=h-level;
  const err=Math.abs(y-diet.flat);
  if(err<.16&&(!flat||err<flat.err))flat={x,z,h,err};
  if(y>.38&&(!bank||y<bank.h-level))bank={x,z,h};
 }
 if(!flat||!bank)return;
 const len=.56+.10*rng(),height=.21*len,phase=6.28*rng();
 const site=awake(land.climate.solarHour)&&shallows(land,sea,flat.x,flat.z,reach({len}),phase)||bank;
 add({speciesId:egret.id,guild:egret.guild,commonName:egret.commonName,scientific:egret.scientific,
  len,height,width:.195*len,wingSpan:1.66*len,color:[.92,.916,.885],accent:[.95,.59,.061],
  rank:rng(),lifeStage:'adult',sex:rng()<.5?'F':'M',maxAge:16*365*24,
  x:site.x,z:site.z,y:site.h+.34*len+.38*height,bedY:site.h,homeX:flat.x,homeZ:flat.z,
  homeAlong:axis,bankX:bank.x,bankZ:bank.z,flatSite:site===bank?null:site,phase,
  state:site===bank?'roosting':'watching the shallows'});
}

export function inWadingRange(a,p,ctx){
 const depth=water(ctx,a.x,a.z)-ctx.land.height(a.x,a.z);
 const surface=water(ctx,p.x,p.z),bed=ctx.land.height(p.x,p.z);
 const planted=a.bipedRig?.motion?.feet.some(f=>f.plant);
 return planted&&!a.airborne&&depth>=diet.minDepth&&depth<=reach(a)&&p.y>=bed&&p.y<=surface&&
  surface-bed<=reach(a)&&p.y>=a.y-(a.bipedRig.legH+.38*a.height+.10*a.len)*(a.sizeScale??1);
}

export function huntShallows(a,dt,ctx,placed,consume,exposure){
 const rig=a.bipedRig,intent=rig?.intent;
 if(!intent||dt<=0)return;
 const {land,seaLevel,time}=ctx,hx=a.homeX??a.x,hz=a.homeZ??a.z;
 const sun=awake(land.climate.solarHour),limit=reach(a),L=a.len*(a.sizeScale??1);
 const alarm=ctx.stimuli?.senseThreat(a,null,seaLevel),flee=alarm?.threat>.18;
 const flooded=water(ctx,a.x,a.z)-land.height(a.x,a.z)>limit;
 const phase=(a.phase??0)+time*.14;
 if(!(a.surveyAt>time)||Math.abs(seaLevel-a.surveyLevel)>.025){
  a.flatSite=shallows(land,seaLevel,hx,hz,limit,phase);
  a.surveyAt=time+1.3;a.surveyLevel=seaLevel;
 }
 const rest=!sun||!a.flatSite||a.satiation>.83;
 let tx=rest?a.bankX??hx:a.flatSite.x,tz=rest?a.bankZ??hz:a.flatSite.z;
 if(flee){
  tx=a.x+4*(a.x-(alarm.threatX??a.x-Math.cos(a.yaw)));
  tz=a.z+4*(a.z-(alarm.threatZ??a.z-Math.sin(a.yaw)));
 }
 let prey;
 if(!flee&&!placed&&!rest&&!flooded&&!a.airborne&&!(a.feedTimer>0||a.digestUntil>time)){
  const {eye}=billLandmarks(a);
  let best=4*L;
  for(const p of ctx.nearList?.('shrimp',a)??ctx.shrimp??[]){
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
   if(consume(a,prey,.16,ctx))a.state='swallowing shrimp';
  }
 }
 // Never use a predicted position to award a catch. The shared bird
 // controller closes the remaining gap and unfolds the neck on later steps.
 if(prey)a.strikeY=(a.strikeY??a.bedY)+(prey.y-(a.strikeY??a.bedY))*(-Math.expm1(-dt*14));
 const dx=tx-a.x,dz=tz-a.z,r=Math.hypot(dx,dz);
 const flight=flee||flooded||(!prey&&r>(a.airborne?1.1:5));
 const strideLimit=.53*L;
 const speed=Math.min(flight?3.8:strideLimit,2*r);
 intent.order={heading:r>.02?Math.atan2(dz,dx):a.yaw,speed,flight,strideLimit,
  vx:speed*dx/(r||1),vz:speed*dz/(r||1),vy:Math.max(-1.5,Math.min(1.5,2*(seaLevel+1.15-a.y)))};
 if(!(a.state==='swallowing shrimp'&&a.digestUntil>time))
  a.state=flee?'flushing':flight?'crossing the flat':rest?'heading to the bank':prey?'stalking shrimp':'watching the shallows';
 if(rest&&!flight&&r<.18)a.state='roosting';
 a.stateLabel=a.state;
}
