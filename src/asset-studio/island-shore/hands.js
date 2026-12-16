// The existing interaction code works on one selection at a time. Exchange
// only its bindings, never the world, solver state or the physical objects.
// Between steps the focused selection is always installed on the simulation.
export class BeachHands{
 constructor(sim,garden,sea){
  this.sim=sim;this.garden=garden;this.sea=sea;
  this.parked={};this.index=0;
  sim.beachHands=this;
  if(sea)sea.parkedHand=this.parked;
 }
 swap(){
  const {sim,garden,sea,parked:p}=this;
  function exchange(obj,key,name=key){
   if(!obj)return;
   const value=obj[key];obj[key]=p[name]??null;p[name]=value;
  }
  exchange(sim,'sphereGrip');exchange(sim,'heldChunk');exchange(sim,'heldDeposit');
  exchange(sim.sandTerrain,'heldCut');
  if(sim.sandTerrain)sim.sandTerrain.parkedCut=p.heldCut;
  exchange(sea,'held');exchange(sea,'grip');
  exchange(garden?.props,'hand','props');exchange(garden?.props,'links');
  exchange(garden?.fauna,'hand','animals');exchange(sim.shore,'release');
  this.index=1-this.index;
 }
 select(i){if(i!==this.index)this.swap();}
 // Always integrate in the same order, even when the camera changes hands.
 step(advance,dt){
  const {sim,parked}=this,index=this.index;
  this.focus=index;
  if(!parked.sphereGrip){
   if(sim.sphereGrip)advance(sim,dt);
  }else{
   try{
    this.select(0);
    if(sim.sphereGrip)advance(sim,dt);
    this.select(1);
    if(sim.sphereGrip)advance(sim,dt);
   }finally{this.select(index);}
  }
 }
 syncAnimals(){
  const fauna=this.garden?.fauna;
  if(!fauna?.sim)return;
  const a=[...(fauna.hand??[]),...(this.parked.animals??[])];
  fauna.sim.handSectors=a.length?new Set(a.map(item=>item.sector)):null;
  fauna.sim._lastStreamKey=null;
 }
}
