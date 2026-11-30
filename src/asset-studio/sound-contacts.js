// Only enabled on the audible studio simulation. The reed world keeps its own hook queue.
export class ImpactContacts{
 constructor(sim,report){
  this.sim=sim;this.report=report;this.queue=new sim.R.EventQueue(true);this.recent=new Map();
  for(const r of sim.bodies.values())for(const c of r.colliders)this.watch(c);
 }
 watch(c){
  c.setActiveEvents(c.activeEvents()|this.sim.R.ActiveEvents.COLLISION_EVENTS);
 }
 drain(){
  const sim=this.sim;let budget=20;
  this.queue.drainCollisionEvents((a,b,started)=>{
   if(!started||budget<=0)return;
   const ca=sim.world.getCollider(a),cb=sim.world.getCollider(b);
   if(!ca||!cb)return;
   const ba=ca.parent(),bb=cb.parent();if(!ba||!bb)return;
   const hi=Math.max(ba.handle,bb.handle),lo=Math.min(ba.handle,bb.handle);
   const key=lo+'/'+hi;
   if(sim.time-(this.recent.get(key)??-Infinity)<.11)return;
   budget--;
   let impulse=0,point;
   sim.world.contactPair(ca,cb,manifold=>{
    for(let i=0;i<manifold.numContacts();i++)impulse+=Math.abs(manifold.contactImpulse(i));
    if(!point&&manifold.numSolverContacts())point=manifold.solverContactPoint(0);
   });
   const mass=Math.min(ba.isDynamic()?Math.max(.005,ba.mass()):Infinity,bb.isDynamic()?Math.max(.005,bb.mass()):Infinity);
   // Normalize by moving mass to suppress resting contact chatter at every scale.
   if(!point||!Number.isFinite(mass)||impulse<.025||impulse/mass<.09)return;
   this.recent.set(key,sim.time);
   if(this.recent.size>128)this.recent.delete(this.recent.keys().next().value);
   const sizeOf=(body,collider)=>body.isDynamic()?Math.cbrt(body.mass()/Math.max(1,collider.soundMaterial?.density??1200)):Infinity;
   const material=(ba.isDynamic()?ca:cb).soundMaterial??sim.groundMaterial;
   const other=(ba.isDynamic()?cb:ca).soundMaterial??sim.groundMaterial;
   this.report({point,material,other,
    size:Math.min(sizeOf(ba,ca),sizeOf(bb,cb)),
    level:Math.min(1,Math.log1p(impulse/Math.sqrt(mass))*.27)});
  });
 }
 dispose(){
  for(const r of this.sim.bodies.values())for(const c of r.colliders)if(c.isValid())c.setActiveEvents(c.activeEvents()&~this.sim.R.ActiveEvents.COLLISION_EVENTS);
  this.queue.free();
 }
}
