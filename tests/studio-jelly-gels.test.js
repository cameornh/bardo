import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {gelDeposits,gels} from '../src/asset-studio/island-shore/gels.js';

const blue='wrack-gel'; // Stable material id in old links.
test('the three tints are distinct and muted, and bare sargassum never produces spring gel',()=>{
 for(const {tint} of Object.values(gels)){
  assert.ok(Math.max(...tint)<.6);
  assert.ok(Math.min(...tint)>.1);
 }
 const [red,green,blueChannel]=gels[blue].tint;
 assert.ok(blueChannel>green&&green>red);
 const g={indices:[0],itemIndices:[0],baseH:.3,wrackSector:'gulf:0',wrackBank:true};
 gelDeposits([g],[{materialId:'sargassum-wrack'}],[{cx:0,cz:0,ax:1,az:0,bx:0,bz:.01}],
  {height:()=>.3},0,()=>0,()=>assert.fail('a wrack mat emitted gel'));
 const land=new Wetland(2187);
 let bells=0;
 for(let x=-4;x<=4;x++)for(let z=-3;z<=3;z++){
  const {groups}=coastalPropsForTile(land,x,z,undefined,true,true);
  for(const p of groups)if(p.matCenter&&p.grain.gel===blue){
   assert.ok(['moon-jelly','sea-nettle'].includes(p.gelSource));
   assert.ok(p.baseH>=.14&&p.baseH<=.72);
   bells++;
  }
 }
 assert.ok(bells>0);
});

function strand(speciesId,shoreGels=true){
 const ecology=new CoastalEcologySim({shoreGels});
 ecology.reset(2187,{dayOfYear:220});
 const ctx={ecology,land:{height:()=>1},seaLevel:0,windX:0,windZ:0};
 const v={speciesId,x:0,z:0,homeX:0,homeZ:0,size:.1,yaw:.7,phase:0,visibility:1,rank:0,
  presence:1,hand:1,dry:179,state:'stranded',surface:0,bed:1,vx:0,vz:0};
 const publisher=new WildlifeState(),receiver=new WildlifeState();
 receiver.apply(publisher.encode(ecology));
 stepVisitors([v],1,{...ctx,seaLevel:2});
 assert.equal(v.dry,0);
 assert.ok(!ecology.jellyStrandings?.length);
 stepVisitors([v],1,ctx);
 v.dry=179;
 stepVisitors([v],1,ctx);
 assert.equal(v.state,'dried');
 stepVisitors([v],1,ctx);
 return receiver.apply(publisher.encode(ecology));
}

test('only a terminal, funded jellyfish stranding leaves one physical deposit across worker and tile reloads',()=>{
 assert.equal(strand('moon-jelly',false).jellyStrandings,undefined);
 assert.deepEqual(strand('portuguese-man-o-war').jellyStrandings,[]);
 for(const id of ['moon-jelly','sea-nettle']){
  const ecology=strand(id);
  assert.equal(ecology.jellyStrandings.length,1);
  const [event]=ecology.jellyStrandings;
  assert.equal(event.speciesId,id);
  const land=new Wetland(2187),sea={seaLevel:0};
  const stones=sea.stones=new RollingStones(sea,(x,z)=>land.height(x,z),0,0);
  const props=Object.assign(Object.create(CoastalPropsView.prototype),{ecology,tiles:new Map(),cuts:new Map(),
   settledEdits:new Map(),view:{islandShore:true,spectralOptics:true,sea}});
  const key=Math.floor(event.x/REED_TILE)+','+Math.floor(event.z/REED_TILE);
  const tile=props._loadTile(key,land),before=tile.groups.length;
  const spent=ecology.energyFlow.withdrawn;
  props.syncJellyStrandings(land,null,stones);
  props.syncJellyStrandings(land,null,stones);
  assert.equal(tile.groups.length,before+7);
  assert.equal(stones.local.size,7);
  const center=tile.groups[before+3];
  assert.ok(center.matCenter&&center.grain.gel===blue&&center.gelSource===id);
  assert.deepEqual([center.x,center.z],[event.x,event.z]);
  assert.equal(tile.ellipsoids.filter(e=>e.jellyRing&&e.anchor.id>=before).length,id==='moon-jelly'?4:0);
  props.tiles.clear();
  const restored=props._loadTile(key,land);
  assert.equal(restored.groups.length,tile.groups.length);
  for(const g of restored.groups.slice(before))assert.equal(stones.body(g),stones.body(tile.groups[g.id]));
  assert.equal(ecology.energyFlow.withdrawn,spent);
 }
});

test('a gel transect aims at the current sand surface before and after starting physics',()=>{
 const g={x:1,z:1,baseH:.4,grain:{gel:blue},matCenter:true,matNormal:0,itemIndices:[0]};
 const tile={groups:[g],items:[{x:1,y:.42,z:1}]};
 const view={sea:{seaLevel:0},sand:{height:()=>.61}};
 const props=Object.assign(Object.create(CoastalPropsView.prototype),{tiles:new Map([['0,0',tile]]),view});
 const target=()=>props.strandView({shoreDistance:()=>3},[1,0,1],blue).target;
 assert.ok(Math.abs(target()[1]-.63)<1e-6);
 view.sea.stones={body:()=>({})};
 assert.ok(Math.abs(target()[1]-.63)<1e-6);
 view.sea.stones.body=()=>({px:3,pz:4,floor:.48,lift:.01,thickness:.02});
 assert.deepEqual(target(),[3,.5,4]);
});
