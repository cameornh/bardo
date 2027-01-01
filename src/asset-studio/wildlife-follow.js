import {groups} from './wildlife-presence.js';
import {dorsalRig} from './lined-seahorse.js';
import {wavePose} from './raft-motion.js';
import {displayBedOffset,shellBedOffset} from './fauna-contact.js';

// Follow one existing individual. The worker publishes in place. A replacement
// in the same habitat slot, including a later school visit, is a new subject.
function resident(sim,a){
 const visit=a.visit;
 return ()=>{
  if(a.alive===false||a.kind&&a.present===false||a.visit!==visit||visit!=null&&(a.consumedVisit===visit||a.presence<=0))return;
  if(sim.agents.includes(a))return a;
  for(const r of sim.sectorRecords?.values()??[])
   if(r.shellBed?.includes(a)||r.raftAnimals?.includes(a)||r.encrusters?.includes(a)||groups.some(group=>r[group]?.includes(a)))return a;
 };
}

export function poseLag(a,lag){
 if(!(lag>0)||a.motor||a.carried||a.haulId||a.probe||a.prevSimX==null)return 0;
 const d2=(a.x-a.prevSimX)**2+(a.y-a.prevSimY)**2+(a.z-a.prevSimZ)**2;
 return d2<1?Math.min(lag,1):0;
}

// Return the same ground correction for a new close-up and every subsequent
// observation. The camera sees the rendered sand while the animal walks on
// the physical bed. Never add either displacement to the simulation.
export function subjectHeight(a,p,physical,bed){
 if(a.sandShell||a.reefMobile)return p.y+shellBedOffset(a,physical,bed)+(a.infauna?.5*a.burial:a.siphons?.19*a.len:0);
 if(a.carried||a.falling||a.arrow||dorsalRig(a))return p.y;
 if(a.onPerch)return p.y+(a.perch?.displayOffset?.()??0);
 const floor=bed.height(p.x,p.z),scale=a.sizeScale??1;
 if(a.hermit?.home)return floor+.5*a.hermit.home.len;
 if(a.pumping!=null||a.browse||a.urchin)return p.y+floor-a.bedY;
 if(a.bedAnimal&&!a.worm)return floor+.5*a.height*scale;
 if(a.decomposer&&a.sessile)return floor+.5*a.height*a.nightGrowth;
 if(a.speciesId==='coquina-clam')return floor+.22*a.len*scale-(a.burrowDepth??0);
 const ground=physical.height(p.x,p.z);
 return p.y+displayBedOffset(floor,ground,p.y-ground,Math.max(.004,a.size??0,.5*(a.len??0)*scale));
}

// Translate the original view without inheriting turns, bobbing of the head
// or changes to the model's level of detail. Observe actual camera movement
// so a click, a hand gesture or a change of settings keeps the view attached.
export function followWildlife(view,shot){
 const {camera,controls,garden}=view,{sim}=garden.fauna;
 const read=shot.track??(shot.subject&&resident(sim,shot.subject));
 if(!read)return null;
 const eye=camera.position.clone(),aim=controls.target.clone();
 const offset=eye.clone().sub(aim);
 const pose=a=>a.motor?wavePose(a,view.sea):a;
 const bias=shot.subject&&!shot.grounded?aim.clone().sub(pose(shot.subject)):null;
 const delta=aim.clone();
 function follow(){
  if(view.firstPerson||view.garden!==garden||sim!==garden.fauna.sim||
   eye.distanceToSquared(camera.position)>1e-14||aim.distanceToSquared(controls.target)>1e-14)return false;
  const a=read();
  if(!a||!Number.isFinite(a.x+a.y+a.z))return false;
  const t=poseLag(a,sim.poseLag);
  aim.copy(pose(a));
  if(t)aim.lerp(delta.set(a.prevSimX,a.prevSimY,a.prevSimZ),t);
  const bed=garden.fauna.groundContact,physical=sim.land??garden.land;
  if(bed?.land&&shot.grounded)aim.y=subjectHeight(a,aim,physical,bed);
  else if(bias)aim.add(bias);
  eye.copy(aim).add(offset);
  if(bed?.land)eye.y=Math.max(eye.y,bed.height(eye.x,eye.z)+.034);
  if(eye.equals(camera.position)&&aim.equals(controls.target))return true;
  controls.target.copy(aim);
  camera.position.copy(eye);
  controls.update();
  eye.copy(camera.position);
  return true;
 }
 follow.subject=shot.subject;
 return follow;
}
