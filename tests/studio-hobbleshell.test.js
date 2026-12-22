import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {reduceGaussians} from '../src/asset-studio/gaussian-budget.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {stepSketch} from '../src/asset-studio/sketch-fauna/behavior.js';
import {shellFit,shellSurface} from '../src/asset-studio/sketch-fauna/shell.js';
import {drawSketch} from '../src/asset-studio/sketch-fauna/forms.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';

function pose(a,lod){
 let legs=0,low=Infinity;
 drawSketch(a,a.len,1,lod===2,lod===1,[],(_,x,y)=>{
  low=Math.min(low,y);
  return {};
 },()=>legs++);
 return {legs,low};
}

test('each shell settles on its sole without feet at every detail level, then pushes off and tucks back in',()=>{
 const ctx={time:1,land:{height:()=>0},seaLevel:-1};
 for(let form=0;form<4;form++){
  const a={speciesId:'hobbleshell',id:form+1,shellForm:form,shellSeed:2187+form,
   x:0,z:0,y:.15,bedY:0,homeX:0,homeZ:0,len:.285,height:.285*.92,sizeScale:1,
   burstTime:2,phase:0,gait:0,fear:0,yaw:0};
  stepSketch(a,.025,ctx,false);
  assert.equal(a.state,'resting');
  assert.ok(a.retracted);
  for(const lod of [0,1,2]){
   const {legs,low}=pose(a,lod);
   assert.equal(legs,0);
   assert.ok(Math.abs(low)<.012,`form ${form} at detail ${lod} touches sand at ${low}`);
  }
  a.burstTime=0;
  stepSketch(a,.025,ctx,false);
  assert.ok(a.footExtension>0&&a.footExtension<1);
  stepSketch(a,.085,ctx,false);
  assert.ok(!a.retracted&&pose(a,2).legs>0);
  for(let i=0;i<60;i++)stepSketch(a,.025,ctx,false);
  assert.equal(a.footExtension,0);
  assert.equal(pose(a,2).legs,0);
 }
});

test('weathered cases predate the player without changing other shore finds or historical beaches',()=>{
 const land=new Wetland(2187);
 const tile=(live,imagined)=>coastalPropsForTile(land,-1,-3,null,true,live,imagined);
 const first=tile(true,true),again=tile(true,true),standard=tile(true,false);
 assert.ok(!tile(false,true).groups.some(g=>g.emptyShell));
 const g=first.groups.at(-1);
 assert.ok(g.emptyShell&&g.grain&&!g.fixed);
 const {form,seed}=g.emptyShell;
 const codes=new Set(shellSurface(form,seed,1).map(row=>row.etch[0]));
 const marks=first.ellipsoids.filter(e=>e.etch);
 assert.ok(marks.length>100&&marks.every(e=>codes.has(e.etch[0])));
 const distant=[];
 reduceGaussians(marks,1,distant);
 assert.equal(distant.length,1);
 assert.ok(!distant[0].etch&&!distant[0].shellBend);
 assert.ok(marks.every(e=>e.etch&&e.shellBend));
 assert.deepEqual(g.emptyShell,again.groups.at(-1).emptyShell);
 assert.equal(g.id,standard.groups.length);
 const sites=items=>items.map(i=>[i.materialId,i.x,i.y,i.z]);
 assert.deepEqual(sites(first.items.slice(0,-1)),sites(standard.items));
 assert.equal(first.items.at(-1).materialId,'empty-hobbleshell');
});

test('a worker death leaves one matching loose shell through save, stream, pickup and release',t=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({sketchWildlife:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 sim.sketchWildlife=sim.spectralWildlife=true;sim.ecology=eco;sim.spawn(land);
 const a=sim.agents.find(a=>a.speciesId==='hobbleshell'&&a.sectorIdx===0);
 assert.ok(a.retracted);
 const {x,z,shellSeed:seed,shellForm:form,yaw}=a,len=a.len*a.sizeScale;
 a.age=a.maxAge;
 const graph=new WildlifeState();
 const worker=new DecisionWorld({state:structuredClone(graph.encode({sim,eco})),seed:land.seed,
  climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,
  props:{assets:[],placed:[]},barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x,z}}},{},{speed:2,x:1,z:1});
 for(let tick=1;tick<=2;tick++)worker.step({...input,liveShore:true,dt:.05,tick});
 graph.apply(structuredClone(worker.graph.encode(worker.root)));
 assert.ok(!sim.agents.includes(a));
 assert.deepEqual(eco.emptyHobbleshells,[{serial:1,x,z,len,yaw,form,seed}]);
 const saved=eco.snapshot();
 eco.restore(saved);
 assert.deepEqual(eco.emptyHobbleshells,saved.emptyHobbleshells);
 const sea={seaLevel:0,height:()=>0};
 const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
 const props=new CoastalPropsView({scene:new Scene(),uniforms:{},islandShore:{},spectralOptics:true,sketchWildlife:true,sea},'');
 t.after(()=>props.dispose());
 props.land=land;props.ecology=eco;
 const key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
 const tile=props._loadTile(key,land),before=tile.groups.length,spent=eco.energyFlow.withdrawn;
 props.syncEmptyShells(land,null,stones);
 props.syncEmptyShells(land,null,stones);
 assert.equal(tile.groups.length,before+1);
 const body=stones.body(tile.groups[before]);
 assert.ok(body);
 props.tiles.clear();
 const reloaded=props._loadTile(key,land),g=reloaded.groups[before];
 assert.equal(reloaded.groups.length,before+1);
 assert.equal(stones.body(g),body);
 assert.equal(eco.energyFlow.withdrawn,spent);
 const e=reloaded.ellipsoids[g.indices[0]];
 const point=new Vector3(e.cx,e.cy,e.cz);
 assert.equal(props.beginGrab(point,.008,g),1);
 assert.ok(g.manual.held);
 props.moveGrab(point.add(new Vector3(0,.25,0)));
 assert.ok(g.manual.dy>.20);
 props.endGrab();
 assert.ok(!g.manual.held);
});

test('fine growth lines use the same mantle coordinates through changes of pose and detail',()=>{
 const patterns=new Set();
 for(let form=0;form<4;form++)for(const seed of [2187,5419]){
  const {phase,style,paths}=shellFit(form,seed);
  assert.ok(paths.length>=4);
  patterns.add(style);
  for(const lod of [0,1,2]){
   const rows=shellSurface(form,seed,lod);
   for(const {p:[x,y,z],etch} of rows){
    const [center,frame]=new Float32Array(etch);
    assert.deepEqual([center,frame],etch);
    assert.equal(Math.floor(frame/2097152),style);
    const decode=k=>(k-256)/320;
    assert.ok(Math.abs(decode(-center%512)-x-.096*Math.cos(phase))<=1/640+1e-9);
    assert.ok(Math.abs(decode(Math.floor(-center/512)%512)-y-.109)<=1/640+1e-9);
    const depth=Math.floor(-center/262144)+64*(Math.floor(frame/8192)%8);
    assert.ok(Math.abs(decode(depth)-z-.07*Math.sin(phase))<=1/640+1e-9);
   }
  }
  const live={id:seed,speciesId:'hobbleshell',shellForm:form,shellSeed:seed,x:0,z:0,y:0,yaw:0,phase:0,gait:0,retracted:true};
  const read=()=>{
   const out=[];
   drawSketch(live,.3,1,true,true,out,rows=>{const row={};rows.push(row);return row;},()=>{});
   return out.map(r=>r.etch);
  };
  const markings=read();
  live.yaw=1.73;live.x=142;live.z=-58;
  assert.deepEqual(read(),markings);
  assert.deepEqual(markings,shellSurface(form,seed,2).map(r=>r.etch));
 }
 assert.ok(patterns.size>=4);
});
