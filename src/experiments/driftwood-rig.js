import {Quaternion,Vector3} from 'three';

const up=new Vector3(0,1,0);
const wood=[
  [[-.02,.21,-.32],[0,.20,.17],.0217],
  [[0,.20,.17],[.06,.13,.36],.0192],
  [[-.02,.21,-.29],[-.21,.035,-.39],.0180],
  [[-.02,.21,-.26],[.17,.03,-.32],.0161],
  [[.014,.18,.21],[-.12,.025,.29],.0149],
  [[.04,.15,.31],[.21,.025,.41],.0136]
];
// A fork on the lower limbs keeps the loose central stem just above the
// sand. Each displayed limb uses the endpoints of its actual capsule.
export function driftwoodRig(sim,origin){
  const {R,world}=sim;
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...origin.toArray()).setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(.18));
  const limbs=wood.map(([start,end,radius])=>{
    const a=new Vector3(...start),b=new Vector3(...end),d=b.clone().sub(a),length=d.length(),mid=a.clone().lerp(b,.5);
    const rot=new Quaternion().setFromUnitVectors(up,d.normalize());
    const collider=world.createCollider(R.ColliderDesc.capsule(length/2,radius).setTranslation(...mid.toArray()).setRotation(rot).setDensity(420).setFriction(.78),body);
    return {a,b,radius,collider};
  });
  (sim.freeRodProps??=new Set()).add(body);
  const points=[];
  // A riding turn crosses under the wood. The releasable hitch joins two
  // points of cord to one another. No constraint attaches them to the fork.
  for(let i=0;i<4;i++)points.push([-.052-(3-i)*.038,.08+i*.034,-.062]);
  for(let i=0;i<=20;i++){
    const angle=Math.PI-i*3*Math.PI/20;
    points.push([.051*Math.cos(angle)-.008,.202+.051*Math.sin(angle),-.061+.115*i/20]);
  }
  for(let i=1;i<=5;i++)points.push([.043+.021*i,.202-.033*i,.054+.009*i]);
  const rod=sim.addRod({points:points.map(p=>new Vector3(...p).add(origin).toArray()),radius:.009,endRadius:.029,lineDensity:.12,endMass:.065,
    selfContact:true,extensionLimit:.035,damping:2,bend:110,twist:12,stretch:2e-7,friction:.83});
  rod.tie(4,17,.018);
  return {R,rod,body,limbs,remove(){sim.removeRod(rod);sim.freeRodProps.delete(body);if(body.isValid())world.removeRigidBody(body);}};
}

const delta=new Vector3(),site=new Vector3(),vel=new Vector3();
// An implicit spring grab stays compliant and applies torque at the picked
// point. The same drag target is used by the pointer and the regression test.
export function pullRig(rig,grab,dt){
  if(!grab){rig.rod.grab=null;return;}
  const {target}=grab;
  if(grab.kind==='cord'){
    rig.rod.grab=grab;
  }else{
    const b=rig.body;site.copy(grab.local).applyQuaternion(b.rotation()).add(b.translation());
    vel.copy(b.velocityAtPoint(site));
    delta.subVectors(target,site).multiplyScalar(160).addScaledVector(vel,-18);
    delta.multiplyScalar(b.mass()*dt/(1+18*dt+160*dt*dt));
    b.applyImpulseAtPoint(delta,site,true);
  }
}
