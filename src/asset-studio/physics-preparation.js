// Own a world only until Play (or a tool) takes it. A reset can happen
// while Rapier or a worker is loading, including during a second build.
export class PhysicsPreparation {
 constructor(build){this.build=build;}
 get ready(){return !!this.job?.world;}
 get building(){return !!this.job&&!this.ready;}
 prepare(){
  if(this.job)return this.job.done;
  const job=this.job={};
  const current=()=>this.job===job;
  job.done=this.build(current).then(world=>{
   if(!current()){world.dispose();return null;}
   job.world=world;
   return world;
  },error=>{
   if(!current())return null;
   this.job=null;
   throw error;
  });
  return job.done;
 }
 take(){
  if(!this.ready)return null;
  const {world}=this.job;
  this.job=null;
  return world;
 }
 reset(){
  const job=this.job;
  this.job=null;
  job?.world?.dispose();
 }
}
