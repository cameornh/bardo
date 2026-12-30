import {sweepShellBeds,walker} from './clam-vault.js';
import {sweepHuts} from './island-shore/mound-huts.js';
import {sweepChambers} from './sketch-fauna/vault.js';
import {Euler,Vector3} from 'three';

import {resistance,settle} from './island-shore/pore-stress.js';

const {eye:EYE,radius:R,height:HEIGHT}=walker;
// Equivalent standing footprint and displaced volume for the walk camera.
const MASS=73, AREA=Math.PI*R*R;
function footing(walk,soil,p,bed,water,distance,dt){
 const start=Math.max(0,bed+EYE-p.y);
 if(!soil||p.y+dt*walk.speedY>bed+EYE&&!start)return false;
 const gravity=soil.law.gravity;
 const landing=walk.wasGrounded?0:Math.max(0,-walk.speedY-gravity*dt);
 const column=soil.load(walk,p.x,p.z,bed,water,R,MASS*(gravity+landing/.12)/AREA,distance);
 if(!column)return false;
 // Skip the airborne part of an impact. A planted foot on a slope can
 // penetrate at most the depth of sediment at the new horizontal site.
 const h=walk.speedY<0?Math.min(dt,Math.max(0,(bed+EYE-p.y)/-walk.speedY+dt)):dt;
 // Follow changes in the bearing surface between strides. A firmer
 // neighbouring column does not inherit the last footprint's depression.
 const previous=walk.drop??0;
 const result=settle(column,R,HEIGHT,Math.max(0,start-previous)+column.drop,-walk.speedY,1/MASS,AREA,h);
 walk.drop=column.drop;
 const depth=result.depth;
 p.y=bed+EYE-depth;
 walk.speedY=-result.speed;
 // Walking lifts the foot out of each footprint. Add the work of
 // refilling that void and moving both legs sideways to the gait load.
 const f=resistance(column,R,HEIGHT,depth);
 const stride=.72,ratio=result.penetration/stride;
 const drive=MASS*gravity*column.law.mu/AREA;
 walk.pace=result.penetration&&drive>0?drive/(drive+f.slide+2.6*(f.drag*Math.min(1,result.penetration/R)+f.refill*ratio*ratio)):1;
 soil.displace(walk,p.x,p.z,AREA,HEIGHT,result.penetration);
 return true;
}
export function travelMultiplier(keys){
 return keys.has('FastTravel')||keys.has('ShiftLeft')||keys.has('ShiftRight')?8:1;
}
export class StudioWalk {
 constructor(view,onContact){this.view=view;this.onContact=onContact;this.angle=new Euler(0,0,0,'YXZ');this.forward=new Vector3();this.speedY=0;}
 get enabled(){return !!this.saved;}
 enter(){
  if(this.enabled)return;
  const {camera,controls}=this.view;
  this.saved={position:camera.position.clone(),target:controls.target.clone()};
  this.angle.setFromQuaternion(camera.quaternion,'YXZ');this.angle.x=Math.max(-.55,Math.min(.55,this.angle.x));this.speedY=0;this.space=false;this.diving=false;this.waterborne=false;this.wasGrounded=false;this.stride=0;this.footSide=1;
  const {bed,water}=this.surfaces(camera.position);
  camera.position.y=Math.max(bed+EYE,Number.isFinite(water)?water+.14:-Infinity);
  if(this.view.islandShore&&this.saved.position.y<water-.2){
   // Join an underwater orbit view at depth when the swimmer fits.
   const start=camera.position.clone();
   camera.position.y=Math.max(bed+EYE,this.saved.position.y);
   sweepShellBeds(this.view.garden?.fauna?.sim?.sectorRecords,start,camera.position);
   this.diving=camera.position.y<water-.2;
  }
  this.view.firstPerson=true;controls.enabled=false;this.aim();
 }
 exit(){
  if(!this.enabled)return;
  const {camera,controls}=this.view;
  camera.position.copy(this.saved.position);controls.target.copy(this.saved.target);
  this.view.activePhysics?.shore?.soil?.release(this);
  this.pace=1;this.drop=0;
  this.view.firstPerson=false;controls.enabled=true;controls.update();this.saved=null;
 }
 surfaces(p){
  const v=this.view,sim=v.activePhysics;
  const bed=(sim?.sandTerrain??v.sand)?.height(p.x,p.z)??(v.sea?-40:sim?.cuts?.offset(p.x,p.z)??0);
  const water=v.sea?.height(p.x,p.z)??-Infinity;
  return {bed,water};
 }
 look(dx,dy){
  if(!this.enabled)return;
  this.angle.y-=dx*.0025;this.angle.x=Math.max(-1.53,Math.min(1.53,this.angle.x-dy*.0025));this.aim();
 }
 aim(){
  const {camera,controls}=this.view;
  camera.quaternion.setFromEuler(this.angle);camera.getWorldDirection(this.forward);
  controls.target.copy(camera.position).addScaledVector(this.forward,2);
 }
 step(dt,keys){
  const p=this.view.camera.position,yaw=this.angle.y;
  const strafe=Number(keys.has('KeyD'))-Number(keys.has('KeyA')),ahead=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
  const step=2.6*travelMultiplier(keys)*(this.pace??1)*dt/Math.max(1,Math.hypot(strafe,ahead));
  const fauna=this.view.garden?.fauna,agents=fauna?.sim?.agents;
  const parked=this.view.activePhysics?.beachHands?.parked?.animals;
  const from=this.previous??=new Vector3();
  from.copy(p);
  p.x+=(Math.cos(yaw)*strafe-Math.sin(yaw)*ahead)*step;p.z+=(-Math.sin(yaw)*strafe-Math.cos(yaw)*ahead)*step;
  const shore=this.view.islandShore&&this.view.garden?.land;
  const wall=sweepHuts(shore,from,p,EYE,HEIGHT,R);
  const contact=sweepChambers(agents,from,p,EYE,HEIGHT,R,fauna?.hand,parked)||wall;
  const shells=this.view.islandShore?fauna?.sim?.sectorRecords:null;
  const shell=sweepShellBeds(shells,from,p);
  const distance=contact||shell?Math.hypot(p.x-from.x,p.z-from.z):step*Math.hypot(strafe,ahead);
  from.copy(p);
  const {bed,water}=this.surfaces(p),jump=keys.has('Space'),waterborne=water>bed+.30&&p.y<water+.36;
  if(waterborne&&!this.waterborne&&this.speedY<-.75)this.onContact?.({x:p.x,y:water+.006,z:p.z},-this.speedY,true,'entry');
  this.waterborne=waterborne;
  const up=jump||keys.has('KeyE');
  if(!waterborne||up&&p.y>=water-.12)this.diving=false;
  const down=this.view.islandShore&&keys.has('KeyQ');
  if(waterborne&&down)this.diving=true;
  if(waterborne&&this.diving){
   // Deliberate swimming below the surface. At neutral buoyancy the
   // swimmer can stop at depth, with drag damping the last stroke.
   const rise=Number(up)-Number(down);
   this.speedY+=(2.4*rise-this.speedY)*(1-Math.exp(-9*dt));
  }else if(waterborne){
   const target=water+(jump ? .28 : .12);
   this.speedY+=(12*(target-p.y)-6*this.speedY)*dt;
  }else if(jump&&!this.space&&p.y<=bed+EYE+.035)this.speedY=4.8;
  else this.speedY-=9.81*dt;
  const speed=dt>0?distance/dt:0;
  const soil=this.view.activePhysics?.shore?.soil;
  const supported=!waterborne&&footing(this,soil,p,bed,water,distance,dt);
  if(!supported){
   this.drop=0;
   p.y+=this.speedY*dt;
   this.pace=1;
   soil?.release(this);
  }
  const ceiling=sweepHuts(shore,from,p,EYE,HEIGHT,R);
  const chamber=sweepChambers(agents,from,p,EYE,HEIGHT,R,fauna?.hand,parked);
  if(sweepShellBeds(shells,from,p)||chamber||ceiling)this.speedY=0;
  const grounded=p.y<=bed+EYE;
  if(grounded){
   if(!this.wasGrounded&&this.speedY<-.75){
    this.onContact?.({x:p.x,y:bed+.006,z:p.z},-this.speedY,false);
    this.view.activePhysics?.shore?.bedPores?.press(p.x,p.z,.115,720-360*this.speedY);
   }
   if(!supported){p.y=bed+EYE;this.speedY=Math.max(0,this.speedY);}
  }
  if((grounded||waterborne)&&distance>0){
   // Fast traversal covers more world distance with the same running/swimming gait.
   const gaitSpeed=Math.min(speed,5.4);
   this.stride+=gaitSpeed*dt;
   const strideLength=waterborne?1.25+.40*gaitSpeed:.57+.085*gaitSpeed;
   if(this.stride>=strideLength){
    this.stride%=strideLength;this.footSide*=-1;
    const wet=water>bed+.025;
    const reach=waterborne?.27:.09;
    const x=p.x+reach*this.footSide*Math.cos(yaw),z=p.z-reach*this.footSide*Math.sin(yaw);
    const localWater=wet?this.view.sea.height(x,z):-Infinity;
    const action=waterborne?(p.y<localWater-.08?'submerged-stroke':'surface-stroke'):(wet?'wade':'footfall');
    const y=action==='submerged-stroke'?p.y-.18:wet?localWater+.018:bed+.012;
    if(grounded&&!waterborne)this.view.activePhysics?.shore?.bedPores?.press(x,z,.085,720+95*gaitSpeed);
    this.onContact?.({x,y,z},gaitSpeed*(waterborne?.35:.36),wet,action);
   }
  }else if(!grounded||distance===0)this.stride=0;
  this.wasGrounded=grounded;
  this.space=jump;this.aim();
 }
}

// Pointer lock sends relative mouse motion to the canvas even without a button.
// A captured drag is a different browser mode and is illegal during pointer lock.
export function bindWalkMouse(canvas,walk,{onLocked,onUnlocked,controlDrag=false}){
 const doc=canvas.ownerDocument,events=new AbortController(),options={signal:events.signal};
 let hadLock=false,pending=false,retriedOnCanvas=false,drag=null;
 function request(){
  if(!walk.enabled||pending||doc.pointerLockElement||!canvas.requestPointerLock)return;
  pending=true;
  const refused=()=>{pending=false;};
  try{canvas.requestPointerLock()?.catch(refused);}catch{refused();}
 }
 function changed(){
  const locked=doc.pointerLockElement===canvas,wasLocked=hadLock;
  hadLock=locked;pending=false;
  if(locked){
   drag=null;
   if(walk.enabled)onLocked();else doc.exitPointerLock();
  }else if(wasLocked&&walk.enabled)onUnlocked();
 }
 doc.addEventListener('pointerlockchange',changed,options);
 doc.addEventListener('pointerlockerror',()=>{pending=false;},options);
 doc.addEventListener('mousemove',e=>{
  if(walk.enabled&&doc.pointerLockElement===canvas)walk.look(e.movementX,e.movementY);
 },options);
 canvas.addEventListener('pointerdown',e=>{
  if(!walk.enabled||doc.pointerLockElement)return;
  const primary=controlDrag&&e.ctrlKey&&e.button===0;
  if(!primary&&e.button!==2&&e.pointerType!=='touch')return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,mask:primary?1:2};
  // A canvas gesture may be accepted even when the checkbox gesture was refused.
  if((primary||e.button===2)&&!pending&&!retriedOnCanvas){retriedOnCanvas=true;request();}
 },options);
 doc.addEventListener('pointermove',e=>{
  if(!walk.enabled||doc.pointerLockElement||drag?.id!==e.pointerId)return;
  if(e.pointerType!=='touch'&&!(e.buttons&drag.mask)){drag=null;return;}
  walk.look(e.clientX-drag.x,e.clientY-drag.y);
  drag.x=e.clientX;drag.y=e.clientY;
 },options);
 const finish=e=>{if(drag?.id===e.pointerId)drag=null;};
 doc.addEventListener('pointerup',finish,options);
 doc.addEventListener('pointercancel',finish,options);
 doc.defaultView.addEventListener('blur',()=>{drag=null;},options);
 canvas.addEventListener('contextmenu',e=>{if(walk.enabled)e.preventDefault();},options);
 return {
  request,
  captureToolDrag(id){
   if(walk.enabled||doc.pointerLockElement||!canvas.isConnected)return;
   try{canvas.setPointerCapture(id);}
   catch(e){if(e.name!=='NotFoundError'&&e.name!=='InvalidStateError')throw e;}
  },
  release(){
   drag=null;hadLock=false;pending=false;retriedOnCanvas=false;
   if(doc.pointerLockElement===canvas)doc.exitPointerLock();
  },
  dispose(){events.abort();this.release();}
 };
}
