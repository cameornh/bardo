import {shoreCare,caregiver,ternMeeting,covers} from './shorebird-families.js';
import {provisionChick} from './coastal-reproduction.js';
import {notice} from './animal-attention.js';
import {createBipedRig,stepBipedIK} from './coastal-kinematics.js';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const ease=(a,b,rate,dt)=>a+(b-a)*(-Math.expm1(-rate*dt));
function choose(a){
 // Reproducible per individual and decision, independent of frame count.
 a.broodSeed=(Math.imul(1664525,a.broodSeed??((a.natalSite.start||1)*1717+(a.natalIndex??a.id??0)*19391))+1013904223)>>>0;
 return a.broodSeed/4294967296;
}

export function growNestling(a,age){
 const {plan,parent}=a.natalSite;
 a.plumageAge=age;
 const fledge=plan.flight??plan.young;
 const t=clamp(age/fledge,0,1), y=t*t*(3-2*t);
 a.growth=t;a.len=plan.hatch+(plan.grown-plan.hatch)*y;
 a.width=a.len*(.32+(parent.width/parent.len-.32)*y);
 a.height=a.len*(.31+(parent.height/parent.len-.31)*y);
 // Wing length lags body mass. Florida gulls fledge with about 81% of their final wing.
 const w=clamp((age/fledge-.16)/1.19,0,1),wing=w*w*(3-2*w);
 a.wingSpan=a.len*.52+(plan.grown*parent.wingSpan/parent.len-a.len*.52)*wing;
 const rig=a.bipedRig;
 if(rig){
  rig.legH=a.len*(a.speciesId==='royal-tern'?.19:.235);
  for(const leg of rig.legs){
   leg.hipSide=leg.side*a.width*.28;leg.hipFwd=-a.height*.05;leg.legH=rig.legH;
   leg.L1=rig.legH*.68;leg.L2=rig.legH*.76;leg.swingLift=rig.legH*.36;
  }
 }
}

const labels={
 creche:'walking to the tern crèche',
 hatching:'pushing free of the shell',exploring:'investigating the sand',pecking:'picking at grains and wrack',
 following:'following the attending adult',begging:'reaching up to solicit food',crouching:'lying low at an alarm',
 resting:'settling into the scrape',preening:'working a bill through the flank feathers',
 exercising:'testing growing flight feathers',gathering:'joining a broodmate','seeking-dry-ground':'scrambling toward higher sand'
};

function chooseBout(a,land,sea,adult,sites){
 const nest=a.natalSite,r=choose(a);
 const profile=nest.care&&shoreCare[a.guild];
 const mobile=profile&&a.plumageAge>=profile.leave;
 const range=profile&&!mobile ? .11 : .18+2.2*(a.growth||0);
 const sibling=nest.children?.find(c=>c!==a&&c.alive!==false&&!c.carried);
 a.boutTime=1.2+choose(a)*3.6;
 const group=mobile&&ternMeeting(a,sites,land,sea);
 if(group&&Math.hypot(a.x-group.x,a.z-group.z)>.45){
  a.bout='creche';a.boutX=group.x;a.boutZ=group.z;
 }else if(mobile&&a.plumageAge>=nest.plan.flight&&r<.45){
  // Dependent fledglings can make short flights to a nearby family roost.
  const px=adult.roostX??adult.homeX,pz=adult.roostZ??adult.homeZ;
  const dry=Number.isFinite(px)&&Number.isFinite(pz)&&land.height(px,pz)>(sea?.height?.(px,pz)??0);
  a.bout='exploring';a.boutX=dry?px:nest.x;a.boutZ=dry?pz:nest.z;
 }else if(mobile&&profile.food==='self'&&r<.5){
  // Plover chicks walk to the feeding flat themselves.
  a.bout='exploring';a.boutX=adult.homeX;a.boutZ=adult.homeZ;
 }else if(r<.38){
  a.bout='exploring';
  // Sample walkable habitat from the home territory; never send a chick foraging at sea.
  const angle=choose(a)*2*Math.PI,radius=range*Math.sqrt(choose(a));
  const x=(group?.x??nest.x)+radius*Math.cos(angle),z=(group?.z??nest.z)+radius*Math.sin(angle);
  const safe=land.height(x,z)>(sea?.height?.(x,z)??-Infinity);
  a.boutX=safe?x:nest.x;a.boutZ=safe?z:nest.z;
 }else if(r<.50&&sibling){a.bout='gathering';a.companion=sibling;}
 else if(r<.68)a.bout='pecking';
 else if(r<.80)a.bout='preening';
 else if(r<.91&&a.growth>.56)a.bout='exercising';
 else if(r>.93&&adult.alive!==false&&!adult.airborne&&Math.hypot(adult.x-nest.x,adult.z-nest.z)<range*2)a.bout='following';
 else a.bout='resting';
}

export function walkChick(a,dt,land,time,sea,threat=0,eco,sites){
 const nest=a.natalSite,adult=caregiver(a),age=a.growth??0;
 const profile=nest.care&&shoreCare[a.guild];
 const billOnly=profile&&(profile.food==='fish'||profile.food==='shellfish');
 const fledged=profile&&a.plumageAge>=nest.plan.flight;
 const rig=a.bipedRig??createBipedRig(a,land);
 const bed=land.height(a.x,a.z),water=sea?.height?.(a.x,a.z)??-Infinity;
 const adultDist=Math.hypot(adult.x-a.x,adult.z-a.z);
 const attending=profile?covers(adult,a,1.4+age*2.8):adult.alive!==false&&!adult.carried&&!adult.airborne&&adult.state!=='afloat'&&adultDist<1.4+age*2.8;
 a.boutTime=(a.boutTime??0)-dt;
 if(a.boutTime<=0)chooseBout(a,land,sea,adult,sites);
 a.satiation??=.4;
 a.fear=Math.max((a.fear||0)*Math.exp(-1.4*dt),threat);
 let state=a.bout,x=a.x,z=a.z,speed=0;
 if(water-bed>a.len*.36){
  state='seeking-dry-ground';
  x+=land.height(a.x+.25,a.z)-land.height(a.x-.25,a.z)+.012*(nest.x-a.x);
  z+=land.height(a.x,a.z+.25)-land.height(a.x,a.z-.25)+.012*(nest.z-a.z);
  speed=.32+age*.16;
  a.hatchProgress=1;
 }else if((a.hatchProgress??1)<1){
  state='hatching';a.hatchProgress=Math.min(1,a.hatchProgress+dt/2.2);
 }else if(a.fear>.35||adult.fear>.32&&adultDist<8||time<(a.familyAlarm??0))state='crouching';
 else if(shoreCare[a.guild]?.food!=='self'&&attending&&(!billOnly||adult.billMeal>0)&&time>=(a.askAgainAt??0)&&(a.satiation<.45||a.state==='begging'&&a.satiation<.78)){
  state=adultDist<.12+a.len*.48?'begging':'following';
 }
 if(state==='following'&&!attending)state='resting';
 if(state==='following'||state==='begging'){
  x=adult.x;z=adult.z;notice(a,adult.id,'parent',x,adult.y,z,.74,time,.9);
  if(state==='following')speed=.13+.28*age;
  else{
   // Solicitation has an energetic outcome only when the attending adult has food.
   const meal=provisionChick(adult,a,dt,eco,billOnly);
   if(!meal&&(a.begTime||0)>3){
    a.bout=state='pecking';a.boutTime=1.5+choose(a);a.askAgainAt=time+6+choose(a)*5;
   }
  }
 }else if(state==='gathering'||state==='exploring'||state==='creche'){
  const target=state==='gathering'?a.companion:null;
  if(target)notice(a,target.id,'broodmate',target.x,target.y,target.z,.48,time,.8);
  x=target?.x??a.boutX??a.x;z=target?.z??a.boutZ??a.z;
  if(Math.hypot(x-a.x,z-a.z)<a.len*(target?1.15:.4)){
   a.bout=state=target?'resting':'pecking';a.boutTime=1.6+2*choose(a);
  }else speed=state==='creche'?.38:.09+age*.24;
 }
 const range=Math.hypot(x-a.x,z-a.z);
 const flying=fledged&&speed>0&&range>(a.airborne ? .65 : 3.5);
 if(flying)speed=Math.min(4.2,range*1.6);
 if(profile&&!flying&&speed>0&&state!=='seeking-dry-ground'&&sea?.height){
  const ahead=Math.atan2(z-a.z,x-a.x);
  const px=a.x+.12*Math.cos(ahead),pz=a.z+.12*Math.sin(ahead);
  if(land.height(px,pz)<sea.height(px,pz)-a.len*.16){
   a.boutTime=0;speed=0;state='resting';
  }
 }
 if(shoreCare[a.guild]?.food==='self' && state==='pecking' && dt>0 && a.satiation<.78 && time>=(a.nextPeckMeal??0)){
  const key=a.foodSector??a.sectorKey;
  const fraction=eco?.seabirdBudgets?.[a.guild]?eco.feedLocal(a.guild,'beachHoppers',key,.000006,.05)
   :eco?.transfer('beachHoppers',a.guild,.000006,.35,undefined,key,0,true)??0;
  a.satiation+=fraction*.12;a.nextPeckMeal=time+3;
 }
 const steer=Math.hypot(x-a.x,z-a.z)>.001;
 const desired=steer?Math.atan2(z-a.z,x-a.x):(a.yaw||0);
 a.yaw??=desired;
 const delta=wrap(desired-a.yaw);
 a.turnVelocity=ease(a.turnVelocity||0,clamp(5*delta,-3.8,3.8),9,dt);
 const turn=a.turnVelocity*dt;
 a.yaw=wrap(a.yaw+(delta*turn>0&&Math.abs(turn)>Math.abs(delta)?delta:turn));
 a.speed=ease(a.speed||0,speed*Math.max(0,Math.cos(delta)),9,dt);
 a.vx=a.speed*Math.cos(a.yaw);a.vz=a.speed*Math.sin(a.yaw);
 a.x+=dt*a.vx;a.z+=dt*a.vz;
 a.bedY=land.height(a.x,a.z);
 const settle=['crouching','resting','hatching'].includes(state);
 a.sitPose=ease(a.sitPose||0,settle?1:0,5,dt);
 a.tucked=a.sitPose>.82;a.airborne=!!flying;a.onPerch=false;
 a.begTime=state==='begging'?(a.begTime||0)+dt:0;
 a.begPose=ease(a.begPose||0,state==='begging'?.65+.35*Math.sin(time*7):0,8,dt);
 a.preening=state==='preening';
 const look=a.preening?1.98+.16*Math.sin(time*4):.22*Math.sin(time*1.7+(a.natalIndex||0));
 a.headYaw=ease(a.headYaw||0,look,5,dt);
 a.wingPractice=ease(a.wingPractice||0,state==='exercising'?.83:0,3,dt);
 a.state=state;a.stateLabel=labels[state];
 const height=a.height||a.len*.31;
 const footY=a.bedY+rig.legH*(.97-.70*a.sitPose)+height*.32;
 if(fledged){
  const target=flying?Math.max(footY,water)+Math.min(1.4,range*.28):footY;
  a.y=Math.max(footY,a.y+clamp(target-a.y,-dt*2.5,dt*2));
  a.airborne=flying||a.y>footY+.05;
  if(a.airborne)a.stateLabel='flying between family feeding sites';
 }else a.y=footY;
 if(state==='seeking-dry-ground')a.y=Math.max(a.y,(sea.height(a.x,a.z))+a.len*.12);
 stepBipedIK(a,dt,land,a.vx,a.vz,a.speed,a.airborne,state==='pecking',time);
 if(a.wingPractice>.02){rig.wingFlap=.55*Math.sin(time*14);rig.wingOuterFlap=.62*Math.sin(time*14-.62);}
}
