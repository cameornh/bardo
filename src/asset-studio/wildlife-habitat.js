import {shelfCuts} from './intertidal-settlement.js';
import {prepareAeolianBed} from './island-shore/aeolian.js';
import {activeShelterChanges} from './animal-shelter.js';
import {bindBarriers,setBarriers} from './wildlife-barriers.js';
import {RollingStones} from './island-shore/stones.js';
import {Pools} from './island-shore/pools.js';
// Snapshot the external forcing once per biology tick. The worker samples the
// same wave frames, edited bed, moving perches and rigid-body stimuli as the scene.
import {Wetland,plantedCrowns} from './wetland.js';
import {plantScreen} from './plant-sight.js';
import {nectarGuilds,mothHosts} from './coastal-phenology.js';
import {WindSea,SpectralBand} from './ocean.js';
import {ShoreBreak} from './shore-break.js';
import {ShoreDeposits} from './shore-deposits.js';
import {WindSand} from './wind-sand.js';
import {SandTerrain} from './sand-terrain.js';
import {unpackPerchSurface,CoastalPropsView,standingStock} from './coastal-props.js';

const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));

// Nearby animals often sample exactly the same burrow, stem or foot position.
// A collision in the table only costs a lookup. Always compare the original
// double coordinates before reusing a value.
function cachedSurface(read,count=8192){
 const xs=new Float64Array(count).fill(NaN),zs=new Float64Array(count);
 const values=new Float64Array(count),epochs=new Uint32Array(count);
 let epoch=1;
 const sample=(x,z)=>{
  // Bed nodes fall on multiples of 1/8 m. Fold in the high hash bits
  // so they can use the entire table even when their low bits are zero.
  const hash=Math.imul(Math.floor(x*512),73856093)^Math.imul(Math.floor(z*512),19349663);
  const i=(hash^(hash>>>16))&(count-1);
  if(epochs[i]!==epoch||xs[i]!==x||zs[i]!==z){
   values[i]=read(x,z);xs[i]=x;zs[i]=z;epochs[i]=epoch;
  }
  return values[i];
 };
 sample.invalidate=()=>{if(++epoch>0xffffffff){epochs.fill(0);epoch=1;}};
 return sample;
}
export function habitatPlanting(garden){
 const {marshAssets:assets,habitatTravel,nestCare}=garden.fauna.sim;
 if(!garden.props||!assets)return null;
 return {
  regionalPalms:!!garden.land?.regionalPalms,
  varyPlantTraits:!!garden.land?.varyPlantTraits,
  formation:garden.view?.sand?.aeolian?.formation,
  assets:assets.map(a=>({id:a.id,name:a.name,speciesId:a.speciesId,ecology:{palmRole:a.ecology?.palmRole},
   // Pollinators need flower positions even when bird nesting is disabled.
   screen:nestCare||(habitatTravel&&(nectarGuilds[a.speciesId]||mothHosts.has(a.speciesId)))||['scrub','woodland','wetland'].includes(a.ecology?.guild)?plantScreen(a):undefined,
   parts:a.parts?.filter(p=>p.id==='base-0'||p.id==='tip-0'||p.id==='tussock-0').map(p=>({id:p.id,radius:p.stamps?.[0]?.size?.[0],transform:{position:p.transform?.position}}))})),
  placed:(garden.reeds?.placed??[]).map(p=>({...p,speciesId:assets[p.variant]?.speciesId}))
 };
}

export function habitatInput(view,physics,wind){
 const {garden,sea,camera,firstPerson}=view,{land,weather,fauna,props}=garden;
 const st=physics.sandTerrain;
 const sand=st&&{version:st.version,editBounds:st.editBounds,tiles:st.tiles,bed:st.base.bed,driftVersion:st.base.version,depositedBed:st.base.depositedBed};
 if(st?.shoreBed)sand.shoreBed=st.shoreBed;
 let water=null;
 if(sea){
  water={...pick(sea,['time','tideRate','speed','heading','wx','wz','seaLevel','ripples','crests','pastCrests']),coast:sea.coastal&&pick(sea.coastal,['waveDecayLen']),
   bands:sea.bands.map(b=>pick(b,['cos','sin','metres','mix','hz','frames','swell','swellAmplitude','orbitalGain'])),
   pools:sea.pools?.snapshot(),stones:sea.stones?.snapshot(),breaks:!!sea.shoreBreak,bedHeight:!!sea.bedHeight,deposits:sea.shoreDeposits&&pick(sea.shoreDeposits,['tick','mix','previous','current'])};
  if(sea.shoreBreak)water.bands[1].incidentWind=sea.shoreBreak.incidentWind();
 }
 const perches=[];
 for(const a of fauna.sim.agents)if(a.perch?.read){
  const s=a.perch.read();
  perches.push([a.id,s?.shape??(s?{x:s.x,y:s.y,z:s.z}:null),a.perch.readWood?.()]);
 }
 const bodies=[];
 for(const [id,r] of physics.bodies??[]){
  const b=r.body;if(!b||b.isFixed())continue;
  const v=b.linvel();if(Math.hypot(v.x,v.y,v.z)>.45)bodies.push([id,b.translation(),v]);
 }
 const broken=[],cuts=[];
 function damage(id,key,r){
  if(key==='base-0'&&r.jointBroken)broken.push(id);
  else if((fauna.sim.nestCare||key==='tussock-0'||fauna.sim.habitatTravel)&&(r.jointBroken||r.sawn))cuts.push([id,key,!!r.jointBroken,!!r.sawn]);
 }
 for(const [id,v] of physics.stand?.active??[])for(const r of v.records)damage(id,r.part.id,r);
 for(const [id,v] of physics.stand?.parked??[])for(const [key,r] of v.saved)damage(id,key,r);
 const edits=[];
 for(const map of [props?.settledEdits,props?.dynamicGroups])for(const [id,g] of map??[]){
  if(g.g?.grain||g.parcel||g.onSand||g.swashHeld||g.dx||g.dz||g.depositOrigin!==undefined){
   const edit=pick(g,['dx','dz','swashHeld','swashReleaseTime','held','sleeping','onSand','parcel','depositOrigin','depositAtRelease']);
   // A dislodged shell's live pose also owns an identity() method. Only
   // the numeric transform belongs in the trial's worker snapshot.
   if(physics.shore&&g.swashHeld)edit.swashHeld=pick(g.swashHeld,['travel','dx','dy','dz','angle','bedRise']);
   edits.push([id,edit]);
  }
 }
 const barriers=fauna.sim.habitatTravel?bindBarriers(land,physics):null;
 const shelterEdits=fauna.sim.habitatTravel&&fauna.sim.sketchWildlife?activeShelterChanges(fauna.sim,props,land,st):undefined;
 return {shelfCuts:fauna.sim.habitatTravel?shelfCuts(props):undefined,barriers,shelterEdits,seed:land.seed,barrierRunup:land.barrierRunup,climate:land.climate,wind,weather:weather&&pick(weather,['mode','pressureHpa','rainIntensity','rainRateMmHr','cloudCover','stormDarkness','surfaceWetness','fogDensity','visibilityM','airTemperature','windSpeed']),
  windBed:st?.base.aeolian?.history.state,impacts:st?.base.aeolian?.ripples,
  water,sand,perches,bodies,broken,cuts,edits,liveShore:!!physics.shore,aim:view.aimedGrab?.(),
  strandFragments:props?.strandFragments?.size?props.strandFragments:undefined,canopy:garden.reeds?.avgCanopyIntact??1,player:firstPerson?{x:camera.position.x,y:camera.position.y,z:camera.position.z}:null};
}

export class WildlifeHabitat {
 constructor(land,props){
  this.land=land;this.formation=props?.formation;
  this.props=Object.assign(Object.create(CoastalPropsView.prototype),{view:{},tiles:new Map(),dynamicGroups:new Map(),settledEdits:new Map()});
  if(props)this.props.crownsForTile=(tx,tz,habitat=land)=>plantedCrowns(habitat,tx,tz,props.assets,props.placed);
 }
 bindPlanting(sim,planting){
  if(!planting)return;
  sim.assignSupport=(a,land,tiles)=>this.props.assignSupport(a,land,tiles);
  sim.marshAssets=planting.assets;sim.marshCrowns=this.props.crownsForTile;
  sim.marshPlaced=planting.placed;
 }
 apply(input,sim,eco){
  const {land,props}=this;
  land.setBarrierRunup(input.barrierRunup??0);
  land.setClimate(input.climate);land.surfaceWetness=input.weather?.surfaceWetness??0;
  const sand=input.sand,sandTerrain=sand&&(this.sand??=Object.create(SandTerrain.prototype));
  if(sand){
   Object.assign(sandTerrain,{tiles:sand.tiles,version:sand.version,editBounds:sand.editBounds});
   if(sand.shoreBed||sandTerrain.shoreBed)sandTerrain.shoreBed=sand.shoreBed;
   const base=sandTerrain.base??=Object.create(WindSand.prototype);
   Object.assign(base,{bed:sand.bed,version:sand.driftVersion,depositedBed:sand.depositedBed,landscape:land});
   if(this.formation)prepareAeolianBed(base,land,{formation:this.formation,stock:standingStock,
    survey:this.duneSurvey,source:this.formationSource});
   else base.aeolian=null;
   base.aeolian?.restore(input.windBed,input.impacts);
   // The worker owns a frozen bed for exactly this input. Terrain,
   // walkers and water all sample it. An authored/deposited bed can
   // also be requested explicitly and must bypass the live cache.
   if(!base.liveDrift){
    const drift=WindSand.prototype.driftHeight.bind(base);
    base.liveDrift=cachedSurface(drift,32768);
    base.driftHeight=(x,z,bed)=>bed===undefined||bed===base.bed?base.liveDrift(x,z):drift(x,z,bed);
   }
   base.liveDrift.invalidate();
  }
  const w=input.water,sea=w&&(this.sea??=Object.create(WindSea.prototype));
  if(w){
   // Only the bulk spectrum is constant within this forcing packet. Ripples,
   // wakes and same-tick animal splashes still go through WindSea.height.
   if(!Object.hasOwn(sea,'bulk'))sea.bulk=cachedSurface(WindSea.prototype.bulk.bind(sea));
   sea.bulk.invalidate();
   Object.assign(sea,pick(w,['time','tideRate','speed','heading','wx','wz','seaLevel','ripples','crests','pastCrests']),{coast:w.coast&&{...w.coast,land},bands:w.bands.map(b=>Object.assign(Object.create(SpectralBand.prototype),b)),
    shoreDeposits:w.deposits&&Object.assign(Object.create(ShoreDeposits.prototype),w.deposits)});
   if(w.stones)sea.stones=RollingStones.fromSnapshot(w.stones);
   else delete sea.stones;
   if(w.pools)sea.pools=Pools.fromSnapshot(w.pools);
   else delete sea.pools;
   if(w.bedHeight)sea.bedHeight??=(x,z)=>this.sand?.height(x,z)??land.height(x,z);
   else sea.bedHeight=null;
   if(w.breaks)sea.shoreBreak??=new ShoreBreak(sea,land);
   else sea.shoreBreak=null;
  }
  const support=new Map(input.perches.map(([id,s,wood])=>[id,{s,wood}]));
  for(const a of sim.agents)if(a.perch && support.has(a.id)){
   const {s:shape,wood}=support.get(a.id);
   if(wood)a.perch.readWood=()=>wood;
   const surface=Array.isArray(shape)?unpackPerchSurface(shape):shape;
   a.perch.read=()=>surface;
  }
  if(input.barriers!==undefined)this.barriers=input.barriers;
  if(sim.habitatTravel)setBarriers(land,this.barriers,sand?.shoreBed);
  const physics={shelfCuts:input.shelfCuts,shelterEdits:input.shelterEdits,barriers:this.barriers??null,sandTerrain,bodies:new Map(input.bodies.map(([id,p,v])=>[id,{body:{translation:()=>p,linvel:()=>v}}])),
   stand:{parked:new Map(input.broken.map(id=>[id,{saved:new Map([['base-0',{jointBroken:true}]])}]))},islandClock:{wildlife:this.spatial?.ready?this.spatial:null}};
  for(const [id,key,jointBroken,sawn] of input.cuts??[]){
   const stand=physics.stand.parked;
   if(!stand.has(id))stand.set(id,{saved:new Map()});
   stand.get(id).saved.set(key,{jointBroken,sawn});
  }
  // Every split adds exactly one child. Refresh just the affected cues.
  for(const [key,rows] of input.strandFragments??[])if(rows.size!==props.strandFragments?.get(key)?.size)
   props.sensoryGrains?.delete(key);
  if(props.strandFragments&&!input.strandFragments)props.sensoryGrains?.clear();
  props.strandFragments=input.strandFragments;
  props.view={sea,activePhysics:physics,islandShore:input.liveShore,spectralOptics:sim.spectralWildlife};props.dynamicGroups=new Map(input.edits);props.ecology=eco;
  if(props.crownsForTile)sim.movingGrainNear=(...args)=>props.movingGrainNear(...args);
  return {land,sea,physics};
 }
}
export function createHabitat(seed,climate,material,props,coastVersion,barrierRunup=0){
 const land=new Wetland(seed,climate,material,coastVersion,barrierRunup);
 land.regionalPalms=!!props?.regionalPalms;
 land.varyPlantTraits=!!props?.varyPlantTraits;
 // Exact-coordinate bed cache is invalidated when a new storm changes the profile.
 land.height=cachedSurface(land.height.bind(land),32768);
 land.shoreDistance=cachedSurface(land.shoreDistance.bind(land));
 return new WildlifeHabitat(land,props);
}
