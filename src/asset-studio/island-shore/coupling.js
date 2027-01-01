import {ShoreWater} from './water-support.js';
import {initPores,strength,takeWater,wetMass} from './grain-bridges.js';
import {surveyFires} from './hearth.js';
import {SandBearing} from './sand-bearing.js';
import {BedPores} from './bed-pores.js';
import {Pools,CELL,key} from './pools.js';
import {weatherGrains,supportLoads,solidBed,BedGrid} from './structure.js';
import {releasedSculpt} from './handling-memory.js';
import {advanceSculpts} from './release-response.js';
import {struggle} from './struggle.js';
import {RockContacts} from './rock-contact.js';
import {trackRoof} from '../shelter-geometry.js';
import {advanceEdges} from './edge-contact.js';
import {surveyBedBody} from './bed-impact.js';
import {RollingStones} from './stones.js';
import {moveBed} from './bed-drift.js';
import {updateSupports} from './submerged-branches.js';
import {TimberWeather} from './timber-weather.js';
import {TimberSwash} from './timber-swash.js';
import {StrandBed} from './strand-bed.js';
import {restingWater} from './resting-water.js';
import {perchSurface,coastalPropsForTile,shelfRandom} from '../coastal-props.js';
import {SHELF_REACH} from './shell-bed.js';
import {occupied} from '../hermit-house.js';
import {seatShelf} from './shelf-flow.js';
import {REED_TILE} from '../wetland.js';
import {observeSettlement,trackMinerals} from './succession.js';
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
  sim.stand?.windWorld?.prepareShoreReference();
  this.grainStrength=strength;
  this.sim=sim;this.sea=sim.pondSea;this.timer=0;this.weatherTime=0;
  const st=sim.sandTerrain,land=st.base.landscape,terrain=new Map();
  const deposits=new BedGrid(CELL,CELL*.44);
  let barrier,relief,epoch=0;
  const surveyBed=(x,z,station)=>{
   // A local dig or moving grain changes the support, independently
   // of the wind deposit and geological base. Keep those layers separate.
   if(!land||x%CELL||z%CELL)
    return solidBed(st,x,z,sim.matter.groundHeight(sim,x,z),CELL*.44);
   const wind=st.base,fine=wind.aeolian;
   if(barrier!==land.barrierRevision||relief!==fine){
    terrain.clear();barrier=land.barrierRevision;relief=fine;epoch++;
   }
   // Stationary water columns can retain the survey directly. Moving
   // contacts still look up by position. Both follow the same revisions.
   let column=station?.terrain;
   if(!column||column.epoch!==epoch){
    const id=key(x/CELL,z/CELL);
    column=terrain.get(id);
    if(!column){
     if(terrain.size>=32768)terrain.clear();
     column={epoch,base:land.height(x,z),wind:NaN,height:0,fine:NaN,relief:0,site:wind.driftSite?.(x,z)};
     terrain.set(id,column);
    }
    if(station)station.terrain=column;
   }
   // The mobile transport layer and fine relief have independent clocks.
   // In particular, a restore can change only the finer field.
   const version=wind.version,fineVersion=fine?.version;
   if(column.wind!==version||version===undefined||column.fine!==fineVersion){
    if(fineVersion!==undefined&&wind.driftLayer){
     if(column.fine!==fineVersion)column.relief=fine.sample(x,z);
     column.height=column.base+(column.relief+(column.site?wind.driftAt(column.site):wind.driftLayer(x,z)));
    }else column.height=column.base+wind.driftHeight(x,z);
    column.wind=version;column.fine=fineVersion;
   }
   const cuts=sim.cuts;
   const cut=cuts?.surveyOffset?cuts.surveyOffset(x,z):cuts?.offset(x,z);
   let bed=column.height+st.offset(x,z)+(cut||0);
   if(sim.matter.beds?.size)for(const layer of sim.matter.beds.values())if(!layer.liquid)bed+=layer.sample(x,z);
   return deposits.sample(st,x,z,bed);
  };
  this.pools=new Pools(this.sea,(x,z)=>surveyBed(x,z),sim.groundMaterial);
  this.pools.surveyBed=surveyBed;
  this.sea.pools=this.pools;
  this.bedPores=new BedPores(sim);
  if(land?.barrierRunup&&land.sedimentAt&&sim.groundMaterial?.phase==='granular')this.soil=new SandBearing(sim);
 }
 startStones(land,x,z){
  this.stones=this.sea.stones=new RollingStones(this.sea,this.pools.ground,x,z);
  this.stones.motion.props=this.props;
  this.stones.motion.bedPores=this.bedPores;
  this.stones.motion.soil=this.soil;
  if(this.props?._loadTile){
   this.stones.motion.rocks=new RockContacts(this);
   if(this.sim.waterMaterial&&this.sim.materialWorld?.liquids)
    this.sea.shoreWater=new ShoreWater(this.sim,this.props);
   this.strandBed=new StrandBed(this.sim,this.props,perchSurface);
   this.timber=this.stones.motion.timber=new TimberSwash(this);
   if(this.props.view?.islandShore){
    this.timber.weather=this.props.timberWeather??=new TimberWeather(this,land);
    this.timber.weather.shore=this;
    this.props.signature=undefined;
   }
  }
  this.tiles=new Set();this.land=land;
  this.mineralBeds=new Map();this.spongeBeds=new Map();this.sedimentPlots=new Map();this.surveyedSites=null;
  this.trackShore(x,z,12);
  this.pools.basins=restingWater(land);
 }
 seat(id,tile,g,refit=false){
  if(g.stela)id+=':'+g.id;
  if(!g.formation||!this.strandBed||!refit&&this.pools.shelves?.has(id))return;
  seatShelf(this.pools,id,tile,g,(g.datum??0)+(this.land.barrierRunup??0));
 }
 trackShore(x,z,r){
  // Hand and water interactions also run in scenes with no strand tiles.
  if(!this.tiles||!this.land)return;
  const reach=r+SHELF_REACH;
  for(let j=Math.floor((z-reach)/REED_TILE);j<=Math.floor((z+reach)/REED_TILE);j++)
   for(let i=Math.floor((x-reach)/REED_TILE);i<=Math.floor((x+reach)/REED_TILE);i++){
    if(Math.max(Math.abs(x-(i+.5)*REED_TILE),Math.abs(z-(j+.5)*REED_TILE))>r+REED_TILE*.5&&
       !shelfRandom(this.land,i,j))continue;
    const id=key(i,j);if(this.tiles.has(id))continue;
    this.tiles.add(id);
    const tile=coastalPropsForTile(this.land,i,j,this.props?.crownsForTile,this.props?.view?.spectralOptics,true,this.props?.view?.sketchWildlife);
    if(this.props?.view?.sketchWildlife)trackMinerals(this,i+','+j,tile);
    for(const g of tile.groups){
     if(!g.indices.length||occupied(this.props?.ecology,g))continue;
     if(this.props?.view?.sketchWildlife)surveyBedBody(this,i+','+j,tile,g);
     if(g.outcrop){
      const name=i+','+j;
      this.stones.motion.rocks?.shelf(name,tile,g);
      this.seat(name,tile,g);
     }
     else if(g.timber||g.cord||g.shaft)this.timber?.track(i+','+j,g);
     else if(g.grain&&!g.wrackSector){
      const body=this.stones.track(g,i+','+j);
      if(this.props?.view?.sketchWildlife)trackRoof(body,tile,g);
     }
    }
   }
 }
 grabAnimals(grip,hand,placed,handler){
  this.release=struggle(grip,hand,placed,handler,this.escaping??=new Map(),(body,a)=>releasedSculpt(this,body,a),this);
 }
 releaseAnimals(){this.release?.();this.release=null;}
 // Newly excavated substrate has its own background moisture. Debit any
 // additional retained surface film once, before creating the hand colliders.
 liftSand(p,material,wet){
  const s=initPores(p,{material,wet}),{x,z}=p.position;
  const film=this.pools.liftFilm(x,z,p.volume/(2*p.radius),s.capacity-s.water);
  if(film)takeWater(p,film);
  wetMass(p);
 }
 support(dt,surface){
  const {matter,world}=this.sim;
  const ground=surface??((x,z,p)=>p.strandSeat??matter.groundHeight(this.sim,x,z));
  supportLoads(matter.capillary,ground,world.gravity.y,dt,world);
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
  if(this.escaping?.size)advanceSculpts(this,dt);
  if(c)this.touch(c.position,c.velocity.length(),.24);
  if(chunk){
   const v=chunk.body.linvel();
   this.touch(chunk.body.translation(),Math.hypot(v.x,v.y,v.z),chunk.cut.radius);
  }
  const other=sim.beachHands?.parked,hand=other?.sphereGrip?.carrier;
  if(hand)this.touch(hand.position,hand.velocity.length(),.24);
  if(other?.heldChunk){
   const {body,cut}=other.heldChunk,v=body.linvel();
   this.touch(body.translation(),Math.hypot(v.x,v.y,v.z),cut.radius);
  }
  this.timer+=dt;this.weatherTime+=dt;
  if(this.timer<1/24-1e-8)return;
  if(sim.matter.parts.size)weatherGrains(sim,this.timer,this.pools);
  if(this.weatherTime>=.16){
   this.weatherTime=0;
   updateMounds(sim);
   const bed=sim.sandTerrain.shoreBed;
   if(bed!==this.wallBed){this.wallBed=bed;this.pools.barriers(bed?.islands??[]);}
  }
  // Integrate loose props on the same clock as swash. A slow draw or
  // a paused camera must not accelerate a drop or skip bed contact.
  this.soil?.advance(this.timer);
  surveyFires(this);
  this.timber?.prepare(this.timer);
  this.props?.canopyWater?.(this.timer);
  const active=this.props?.dynamicGroups?.size||this.props?.cuts?.size||sim.bodies?.size||sim.chunks?.size||this.rigidSurfaces?.length;
  if(active&&this.props?.stepDynamic?.(this.timer,this.land,sim.sandTerrain))
   this.props.signature=undefined;
  const st=sim.sandTerrain,relief=st.base.aeolian;
  relief?.shelter(sim.stand);
  const version=st.version+','+st.base.version+','+(st.shoreBed?.version??0)+','+(st.base.landscape?.barrierRevision??0);
  let changed=version!==this.version||relief!==this.relief||relief?.version!==this.fineVersion;
  // Compression, excavation and other loose solids can move without a
  // wind step. A restored layer can also have the same version number.
  if(this.cuts!==sim.cuts||this.cutVersion!==sim.cuts?.version||this.mounds!==st.shoreBed)changed=true;
  this.cuts=sim.cuts;this.cutVersion=sim.cuts?.version;this.mounds=st.shoreBed;
  const layers=this.solidBeds??=[];
  let n=0;
  if(sim.matter.beds?.size)for(const bed of sim.matter.beds.values())if(!bed.liquid){
   const prior=layers[n]??={};
   if(prior.bed!==bed||prior.version!==bed.version||bed.version===undefined)changed=true;
   prior.bed=bed;prior.version=bed.version;n++;
  }
  if(n!==layers.length){layers.length=n;changed=true;}
  this.pools.basins=restingWater(this.land);
  if(this.timber&&this.land?.coastVersion===1)updateSupports(this);
  this.pools.advance(this.timer,changed);
  moveBed(this,this.timer);
  this.advanceFilm?.();
  this.bedPores.advance(this.timer);
  if(this.stones){
   this.props?.syncDeposits?.(this.land,st,this.stones);
   this.props?.syncEmptyShells?.(this.land,st,this.stones);
   const focus=this.pools.focus;
   if(focus&&focus!==this.lastFocus){this.trackShore(focus.x,focus.z,3);this.lastFocus=focus;}
   this.stones.advance(this.timer,changed);
   observeSettlement(this,this.timer);
   if(this.stones.motion.rocks)advanceEdges(this,this.timer);
  }
  this.sea.shoreWater?.step(this.timer);
  this.timer=0;this.version=version;this.relief=relief;this.fineVersion=relief?.version;
 }
 dispose(){
  this.releaseAnimals();
  if(this.props?.timberWeather?.shore===this){
   const props=this.props;
   for(const tile of props.tiles.values())for(const g of tile.groups)if(g.timber){
    for(const i of g.indices)delete tile.ellipsoids[i].patina;
   }
   props.timberWeather=new TimberWeather({props,sea:this.sea},this.land);
   props.signature=undefined;
  }
  for(const row of this.stones?.motion.rocks?.marks.rows??[])delete row.e.scratch;
  if(this.sea.parkedHand===this.sim.beachHands?.parked)delete this.sea.parkedHand;
  if(this.sea.stones===this.stones)delete this.sea.stones;
  if(this.sea.pools===this.pools){
   this.sea.shoreWater?.retire(true);
   delete this.sea.shoreWater;
   delete this.sea.pools;
   for(const d of this.sea.drops)delete d.poolVolume;
  }
 }
}
