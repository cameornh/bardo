import test from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import {Scene,Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,resolveEffectiveLand} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {collectHand} from '../src/asset-studio/island-shore/animal-contact.js';
import {alertNeighbors} from '../src/asset-studio/island-shore/handling-memory.js';
import {stepSketch} from '../src/asset-studio/sketch-fauna/behavior.js';
import {sketchById} from '../src/asset-studio/sketch-fauna/residents.js';
import {trackRoof,shelterChanges} from '../src/asset-studio/shelter-geometry.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {Shelters} from '../src/asset-studio/animal-shelter.js';
import {bindBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {occupiedRock} from '../src/asset-studio/wildlife-camera.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';

await R.init();
const box=R.ColliderDesc.cuboid;
function resident(speciesId,x,z,id=1){
 const s=sketchById.get(speciesId),len=s.length,height=len*s.height;
 return {id,speciesId,x,z,y:height/2,bedY:0,homeX:x,homeZ:z,emerged:true,visibility:1,alive:true,
  len,width:s.width*len,height,sizeScale:1,yaw:0,speed:0,gait:0,fear:0};
}
function beach(t,agents,land={height:()=>0,shoreDistance:()=>-500,climate:{seaLevelOffset:0}}){
 const world=new R.World({x:0,y:0,z:0}),physics={bodies:new Map()};
 t.after(()=>world.free());
 const put=(x,y,z,shape)=>{
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z));
  physics.bodies.set(body.handle,{body,colliders:[world.createCollider(shape,body)]});
  return body;
 };
 const shelters=new Shelters(),ctx={time:0,land,shelters,seaLevel:-.1};
 // No naturally generated buildings in this experiment.
 shelters.tile=()=>[];
 const advance=n=>{
  world.propagateModifiedBodyPositionsToColliders();
  bindBarriers(land,physics);
  for(let i=0;i<n;i++){
   ctx.time+=.05;
   shelters.begin({agents},land,ctx.seaLevel,ctx.edits);
   for(const a of agents)stepSketch(a,.05,ctx,false);
  }
 };
 return {world,put,physics,advance,ctx};
}

test('a roof on two supports attracts a nearby forager and releases it when lifted',t=>{
 const a=resident('mudbean',-.32,0);
 const {put,advance}=beach(t,[a]);
 for(const z of [-.13,.13])put(0,.036,z,box(.15,.036,.018));
 const roof=put(0,.09,0,box(.16,.018,.16));
 advance(1);
 assert.equal(a.state,'seeking cover');
 assert.ok(a.x>-.32&&a.x<-.30);
 advance(43);
 assert.equal(a.refuge?.kind,'built');
 const {x,y,z}=a;
 assert.ok(Math.abs(x)<.16&&Math.abs(z)<.1);
 advance(10);
 assert.deepEqual([a.x,a.y,a.z],[x,y,z]);
 roof.setTranslation({x:0,y:.13,z:0},true);
 advance(5);
 assert.equal(a.state,'scurrying away');
 assert.equal(a.refuge,null);
 assert.ok(Math.hypot(a.x-x,a.z-z)>.06&&a.y===y);
});

test('a sealed entrance and a low lid prevent entry, a smaller animal can crawl through',t=>{
 const a=resident('mudbean',-.33,0);
 const {put,advance}=beach(t,[a]);
 put(0,.08,0,box(.12,.01,.13));
 put(-.2,.1,0,box(.002,.1,1));
 advance(20);
 assert.ok(!a.refuge&&!a.coverGoal);
 const b=resident('mudbean',-.24,0),c=resident('pink-thread',-.16,0,2);
 const low=beach(t,[b,c]);
 low.put(0,.024,0,box(.09,.01,.09));
 low.advance(65);
 assert.ok(!b.refuge);
 assert.equal(c.refuge?.kind,'built');
});

test('two claimants cannot reserve the same body space or enter through a sand ridge',t=>{
 const a=resident('mudbean',-.28,0),b=resident('mudbean',.28,0,2);
 const {put,advance}=beach(t,[a,b]);
 put(0,.09,0,box(.13,.01,.16));
 advance(40);
 assert.ok(a.refuge&&b.refuge);
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=a.width*.95);
 const c=resident('petal-mite',-.31,0);
 const ridge=beach(t,[c],{height:x=>Math.abs(x+.2)<.02?.19:0});
 ridge.put(0,.072,0,box(.12,.01,.12));
 ridge.advance(1);assert.ok(!c.coverGoal);
});

test('rising water drives a mite uphill even when its first step is still wet',t=>{
 const a=resident('petal-mite',-.22,0);
 const {put,advance,ctx}=beach(t,[a],{height:x=>.07*x});
 put(0,.09,0,box(.12,.01,.12));
 advance(45);
 assert.ok(a.refuge);
 const x=a.x;
 ctx.seaLevel=.07*x+.005;
 advance(5);
 assert.equal(a.state,'scurrying away');
 assert.ok(a.x>x);
});

test('a worm finds moved driftwood and stays on the sand when the log leaves',t=>{
 const a=resident('pink-thread',0,-.155);
 const {advance,ctx}=beach(t,[a]);
 const log={cx:0,cy:.113,cz:0,ax:.26,ay:0,az:0,bx:0,by:.04,bz:0,nx:0,ny:0,nz:.06};
 const st={tile:{ellipsoids:[log]},g:{indices:[0],timber:true,x:5,z:0},dx:-5,dz:0};
 const props={dynamicGroups:new Map([['tile:1',st]]),settledEdits:new Map([['tile:1',{x:0,z:0}]])};
 assert.equal(shelterChanges(props,ctx.land,null,()=>false).size,0);
 props.dynamicGroups.clear();
 ctx.edits=shelterChanges(props,ctx.land);
 advance(80);
 assert.equal(a.refuge?.kind,'wood');
 const {x,y,z}=a;
 props.settledEdits.clear();
 ctx.edits=shelterChanges(props,ctx.land);
 advance(5);
 assert.equal(a.state,'scurrying away');
 assert.ok(Math.hypot(a.x-x,a.z-z)>.01&&a.y===y);
});

test('built sand arches use the actual floor below the crown and respond to collapse',t=>{
 const a=resident('petal-mite',-.24,0);
 const bed={height:()=>0},st={base:{},height:()=>0,version:0};
 const land=resolveEffectiveLand(bed,{sandTerrain:st});
 const {advance,physics}=beach(t,[a],land);
 st.shoreBed={id:'sand',version:1,islands:[{material:{id:'sand'},cached:true,radius:.1,
  bounds:{minX:-.1,maxX:.1,minZ:-.1,maxZ:.1},packets:[{radius:.1,position:{x:0,y:.18,z:0},group:{wet:.8}}]}]};
 physics.sandTerrain=st;
 advance(55);
 assert.ok(a.refuge&&a.y<.012);
 st.shoreBed={version:2,islands:[]};
 advance(1);
 assert.equal(a.state,'scurrying away');
});

test('a rolling stone updates its cover with no visible props tile',t=>{
 const a=resident('petal-mite',-.22,0);
 const {advance,ctx}=beach(t,[a]);
 const stones=new RollingStones({},()=>0,0,0),props={view:{sea:{stones}}};
 const tile={ellipsoids:[{cx:0,cy:.08,cz:0,ax:.13,ay:0,az:0,bx:0,by:0,bz:.12,nx:0,ny:.024,nz:0,
  planes:[[1,0,0,1],[-1,0,0,1],[0,1,0,1],[0,-1,0,1],[0,0,1,1],[0,0,-1,1]]}]};
 const g={id:0,x:0,z:0,baseH:0,indices:[0],grain:{stone:'coquina-rock',
  length:.26,thickness:.048,ux:1,uz:0,slopeX:0,slopeZ:0,relativeDensity:2.35}};
 const body=stones.track(g,'0,0');
 trackRoof(body,tile,g);
 body.floor=0;body.revision++;
 ctx.edits=shelterChanges(props,ctx.land);
 advance(55);
 assert.equal(a.refuge?.kind,'rock');
 body.dx=body.px=.5;body.revision++;
 ctx.edits=shelterChanges(props,ctx.land);
 advance(2);
 assert.equal(a.state,'scurrying away');
 assert.ok(a.x<.15);
});

test('occupied cobbles contain existing residents, survive save, and lift in worker and local play',t=>{
 const land=new Wetland(2187,undefined,null,1,1.65);
 const sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim({sketchWildlife:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 const physics={},props=new CoastalPropsView({scene:new Scene(),uniforms:{},spectralOptics:true,islandShore:true,sketchWildlife:true,activePhysics:physics},'');
 t.after(()=>props.dispose());
 props.land=land;physics.shore={props};
 sim.assignSupport=(...args)=>props.assignSupport(...args);
 sim.smallBedWildlife=sim.speciesCare=sim.sketchWildlife=sim.spectralWildlife=sim.habitatTravel=true;
 sim.spawn(land,eco);
 const origin={x:0,z:0};
 const locations=()=>sim.agents.filter(a=>a.refuge?.gap!=null).map(a=>[a.speciesId,a.x,a.y,a.z,a.refuge.key,a.refuge.index]).sort();
 const initial=locations();
 for(const kind of ['shell','sponge','rock'])assert.ok(sim.agents.some(a=>a.refuge?.kind===kind),kind);
 sim.restorePopulation(sim.populationSnapshot(),land,eco);
 assert.deepEqual(locations(),initial);
 const site=occupiedRock(sim,origin);
 assert.ok(site&&occupiedRock(sim,origin,site.key).key!==site.key);
 const a=sim.agents.find(a=>a.refuge?.key===site.key);
 const {x,y,z,id}=a;
 const [key,i]=site.key.split(':'),tile=coastalPropsForTile(land,...key.split(',').map(Number),null,true,true,true);
 props.tiles.set(key,tile);
 const g=tile.groups[i],e=tile.ellipsoids[g.indices[0]];
 const point=new Vector3(e.cx,e.cy+.025,e.cz);
 props.beginGrab(point,.09,g);
 assert.ok(props.hand.some(h=>h.st.g===g));
 const aimed=[];
 collectHand(sim,a,.01,aimed,a);
 assert.ok(aimed.some(h=>h.animal===a));
 a.carried=false;
 const hand=[];
 collectHand(sim,point,.11,hand);
 assert.ok(!a.carried);
 alertNeighbors(sim,point,.11,false);
 assert.ok(!a.releaseAlarm);
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const wind={speed:2,x:1,z:1};
 props.moveGrab(point.clone().add(new Vector3(0,.5,0)));
 const input=habitatInput({garden:{land,props,fauna:{sim}}},physics,wind);
 for(let k=0;k<10;k++){
  sim.step(.05,land,wind,null,eco,physics);
  worker.step(structuredClone({...input,dt:.05,tick:k+1}));
 }
 const b=worker.root.sim.agents.find(a=>a.id===id);
 for(const tenant of sim.agents.filter(a=>a.refuge?.door)){
  const copy=worker.root.sim.agents.find(a=>a.id===tenant.id);
  assert.deepEqual([copy.x,copy.y,copy.z,copy.refuge?.key],[tenant.x,tenant.y,tenant.z,tenant.refuge.key]);
 }
 assert.equal(a.state,'scurrying away');
 assert.ok(Math.hypot(a.x-x,a.z-z)>.03&&Math.abs(a.y-y)<.1);
 assert.deepEqual([a.x,a.y,a.z,a.state],[b.x,b.y,b.z,b.state]);
 const direct=[];
 collectHand(sim,a,.005,direct,a);
 assert.ok(direct.some(h=>h.animal===a));
});
