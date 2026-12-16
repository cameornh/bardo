import {Pools,CELL,key} from './pools.js';
import {weatherGrains,supportLoads,solidBed} from './structure.js';
import {struggle} from './struggle.js';
import {updateMounds} from './support.js';

// A new overwash record changes planting sites, not the asset library.
// Drop the old worker jobs by identity. CanopyStream ignores late replies.
export function refreshStormRoots(reeds){
 reeds.contactCache=null;
 reeds.tiles.clear();reeds.macroTiles.clear();reeds.horizonTiles.clear();
 reeds.canopy?.pending.clear();
 if(reeds.canopy)reeds.canopy.queue=[];
 reeds.stands=new WeakMap();
 reeds.signature=undefined;
}

export class ShoreCoupling{
 constructor(sim){
  this.sim=sim;this.sea=sim.pondSea;this.timer=0;this.weatherTime=0;
  const st=sim.sandTerrain,land=st.base.landscape,terrain=new Map();
  let barrier;
  this.pools=new Pools(this.sea,(x,z)=>{
   // The barrier profile is expensive and unchanged by local digs.
   // Cache only grid-aligned samples of that term. Drift, terrain edits
   // and new supporting grains are sampled again on each bed revision.
   if(!land||sim.matter.beds.size||x%CELL||z%CELL)
    return solidBed(st,x,z,sim.matter.groundHeight(sim,x,z));
   if(barrier!==land.barrierRevision){terrain.clear();barrier=land.barrierRevision;}
   const id=key(x/CELL,z/CELL);
   let y=terrain.get(id);
   if(y==null){y=land.height(x,z);terrain.set(id,y);}
   const bed=y+st.base.driftHeight(x,z)+st.offset(x,z)+(sim.cuts?.offset(x,z)||0);
   return solidBed(st,x,z,bed);
  });
  this.sea.pools=this.pools;
 }
 grabAnimals(grip,hand){this.release=struggle(grip,hand);}
 releaseAnimals(){this.release?.();this.release=null;}
 support(dt){
  const {matter,world}=this.sim;
  supportLoads(matter.capillary,(x,z)=>matter.groundHeight(this.sim,x,z),world.gravity.y,dt);
 }
 touch(p,speed,r=.15){
  const sea=this.sea;
  if(!p||speed<.09||sea.time-(this.lastTouch??-1)<.105)return;
  const level=sea.height(p.x,p.z);
  if(Math.abs(level-p.y)>r||this.pools.ground(p.x,p.z)>=level)return;
  sea.ripple(p.x,p.z,Math.min(.060,.008+.019*speed),false,3.5);
  this.lastTouch=sea.time;
 }
 step(dt){
  const sim=this.sim,c=sim.sphereGrip?.carrier,chunk=sim.heldChunk;
  if(c)this.touch(c.position,c.velocity.length(),.24);
  if(chunk){
   const v=chunk.body.linvel();
   this.touch(chunk.body.translation(),Math.hypot(v.x,v.y,v.z),chunk.cut.radius);
  }
  this.timer+=dt;this.weatherTime+=dt;
  if(this.timer<1/24-1e-8)return;
  if(this.weatherTime>=.16){
   weatherGrains(sim,this.weatherTime,this.pools);this.weatherTime=0;
   updateMounds(sim);
  }
  const st=sim.sandTerrain,version=st.version+','+st.base.version+','+(st.shoreBed?.version??0)+','+(st.base.landscape?.barrierRevision??0);
  this.pools.advance(this.timer,version!==this.version);
  this.timer=0;this.version=version;
 }
 dispose(){
  this.releaseAnimals();
  if(this.sea.pools===this.pools){
   delete this.sea.pools;
   for(const d of this.sea.drops)delete d.poolVolume;
  }
 }
}
