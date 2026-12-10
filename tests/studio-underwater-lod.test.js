import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {reduceProps,reduceActors} from '../src/asset-studio/gaussian-budget.js';
import {waterDetail,waterScale,WATER_REACH} from '../src/asset-studio/coastal-water-column.js';

const water={under:true,level:0};

test('water detail tracks the submerged camera and leaves shallow views from air intact',()=>{
 const view={garden:{},beachDetail:{},sea:{height:()=>.2,seaLevel:0},sand:{height:()=>-2}};
 assert.deepEqual(waterDetail(view,{y:.1}),water);
 assert.equal(waterDetail(view,{y:.3}).under,false);
 assert.equal(waterDetail(view,{y:-3}).under,false);
 assert.equal(waterDetail({...view,beachDetail:null},{y:-1}),null);
 assert.equal(waterScale(water,WATER_REACH*.25,-1),1);
 assert.equal(waterScale(water,WATER_REACH*.625,-1),.5);
 assert.equal(waterScale(water,WATER_REACH,-1),0);
 assert.equal(waterScale(water,50,1),1);
 assert.equal(waterScale({...water,under:false},50,-1),1);
});

test('generated seafloor assets simplify with range and keep their living attachment points',()=>{
 const land=new Wetland(2187),seen=new Set();
 for(const [x,z] of [[2,-8],[3,-8],[4,-7],[-3,-8]]){
  const tile=coastalPropsForTile(land,x,z);
  for(const item of tile.items){
   const id=item.materialId;
   if(!item.anchor||item.y>=-.7||seen.has(id))continue;
   seen.add(id);
   const rows=item.anchor.indices.map(i=>tile.ellipsoids[i]);
   const at=(d,scale=400)=>reduceProps(rows,{x:item.x,y:item.y,z:item.z+d},scale,false,water);
   assert.equal(at(.3).length,rows.length,id);
   let previous=rows.length;
   for(const d of [3,8,15,20,23]){
    const cut=at(d);
    assert.ok(cut.length>0&&cut.length<=previous,id);
    previous=cut.length;
    for(const e of cut){
     if(!e.benthic)continue;
     const source=rows.find(r=>r.benthic?.[3]===e.benthic[3]&&r.grassRoot===e.grassRoot);
     assert.ok(source,id);
     for(const [k,axis] of ['cx','cy','cz'].entries()){
      assert.ok(Math.abs(e[axis]-e.benthic[k]-source[axis]+source.benthic[k])<1e-8,id);
     }
    }
   }
   if(rows.length>1)assert.ok(previous<rows.length,id);
   assert.ok(at(8,1600).length>=at(8,100).length,id);
  }
 }
 for(const id of ['sea-whip','seagrass-bed','manatee-grass','shoal-grass','limestone-ledge',
  'sea-sponge','pen-shell','live-sand-dollar','benthic-algae'])assert.ok(seen.has(id),id);
});

test('underwater fauna lose distant detail while their full pose remains intact',()=>{
 const rows=Array.from({length:20},(_,i)=>({cx:i*.02,cy:-2,cz:0,ax:.03,ay:0,az:0,
  sx:0,sy:.04,sz:0,soft:.1,density:.8,r:.4,g:.6,b:.7}));
 const owners=rows.map(()=>rows),original=structuredClone(rows);
 const count=(z,medium)=>reduceActors(rows,owners,{x:0,y:-2,z},1600,[],medium).length;
 assert.equal(count(2,water),rows.length);
 assert.ok(count(20,water)<count(20,null));
 assert.equal(count(24,water),1);
 assert.deepEqual(rows,original);
});

test('surfacing restores detail gradually and merged sediment follows the bed slope',()=>{
 const partial=waterScale(water,WATER_REACH,-.125);
 assert.equal(partial,.5);
 const anchor={slopeX:.2,slopeZ:-.1};
 const rows=Array.from({length:8},(_,i)=>({anchor,cx:i*.1,cy:-2+i*.02,cz:0,
  ax:.03,ay:0,az:0,bx:0,by:.02,bz:0,nx:0,ny:0,nz:.01,
  deposit:[-.006,.02,.001,-2],r:.4,g:.5,b:.6}));
 for(const scale of [1,120]){
  const cut=reduceProps(rows,{x:0,y:-2,z:5},scale,false,water);
  assert.ok(cut.length<rows.length);
  for(const e of cut){
   for(const [i,k] of ['a','b','n'].entries()){
    assert.ok(Math.abs(e.deposit[i]-(e[k+'y']-.2*e[k+'x']+.1*e[k+'z']))<1e-9);
   }
   assert.ok(Math.abs(e.deposit[3]+2)<1e-9);
  }
 }
});
