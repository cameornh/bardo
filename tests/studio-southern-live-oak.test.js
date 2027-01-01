import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Line3,Box3} from 'three';
import {newStudioLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {stemFlexure} from '../src/asset-studio/island-shore/plant-pull.js';
import {growHammockTree} from '../src/asset-studio/hammock-trees.js';
import {epiphyteCover} from '../src/asset-studio/live-oak.js';
import {liveOak,recruitWoodland} from '../src/asset-studio/woodland-edge.js';
import {reedPartMatrix} from '../src/asset-studio/reed-stand.js';
import {crownSource,crownCut,survivingCrown} from '../src/asset-studio/crown-budget.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';

function survey(asset){
 const branches=new Map(),crown=new Box3();
 let mossLength=0;
 for(const part of asset.parts){
  const mat=reedPartMatrix(part),r=part.stamps[0].size[0],L=2*part.stamps[0].size[1];
  const start=new Vector3().applyMatrix4(mat),end=new Vector3(0,L,0).applyMatrix4(mat);
  const parent=branches.get(part.joint.parentId);
  if(parent){
   assert.ok(parent.r>r);
   const nearest=parent.axis.closestPointToPoint(start,true,new Vector3());
   assert.ok(nearest.distanceTo(start)<1e-6,part.id);
  }else assert.equal(part.id,'trunk');
  branches.set(part.id,{r,axis:new Line3(start,end)});
  assert.ok(part.marks.length<126);
  for(const m of part.marks){
   const root=new Vector3(...m.root).applyMatrix4(mat);
   const axis=new Vector3(...m.axis).transformDirection(mat);
   const tip=root.clone().addScaledVector(axis,m.length);
   if(m.materialId==='spanish-moss'){
    assert.ok(axis.y<-.999&&tip.y>.08);
    mossLength+=m.length;
   }
   if(m.materialId==='oak-leaf')crown.expandByPoint(tip);
  }
 }
 const span=crown.getSize(new Vector3());
 return {mossLength,aspect:Math.max(span.x,span.z)/crown.max.y,crown,branches};
}

test('an upright young tree opens into a low forked crown with clearance beneath the shoots',()=>{
 const grow=(s,young=false)=>survey(growHammockTree(liveOak,s,young));
 for(const seed of [2187,1,733,3191,842,4253,560,23,37,104]){
  const old=grow(seed),sapling=grow(seed,true);
  assert.deepEqual(old,grow(seed));
  assert.ok(old.aspect>1.35&&old.aspect>sapling.aspect*1.4);
  assert.ok(old.branches.get('trunk').axis.end.y<sapling.branches.get('trunk').axis.end.y);
  assert.ok(old.crown.min.y>0&&old.mossLength>0);
  assert.ok(sapling.mossLength<.15*old.mossLength);
  const lateral=old.branches.get('crook-0').axis;
  assert.ok(lateral.end.y<lateral.start.y);
  assert.ok(old.branches.get('fork-0-1').axis.end.y>lateral.end.y);
 }
});

test('horizontal rough bark retains a larger share of fragments under humid cover',()=>{
 const full=epiphyteCover(.35,0,.93);
 assert.ok(full>epiphyteCover(.15,0,.93));
 assert.ok(full>epiphyteCover(.35,0,.51));
 assert.ok(full>epiphyteCover(.35,.83,.93));
 assert.equal(epiphyteCover(.35,1,.9),0);
 assert.equal(epiphyteCover(.4,.2,0),0);
});

test('close and intermediate sprays follow the same live limb through detail changes',()=>{
 const tree=growHammockTree(liveOak,2187,false);
 const saved=JSON.stringify(tree);
 const bounds=[];
 for(const lod of [0,1]){
  const g=crownGeometry(tree,[],lod,null,false,true);
  g.computeBoundingBox();
  bounds.push(g.boundingBox.clone());
  assert.ok(g.attributes.position.count/4<(lod?12500:36000));
  if(!lod){
   // The live distance hierarchy fits the full pose. Remove a single
   // supported hank before fitting, just as for a cut in the scene.
   const source=crownSource(g,true,true);
   const part=tree.parts.findIndex(p=>p.marks.some(m=>m.materialId==='spanish-moss'));
   const hinge=tree.parts[part].marks.findIndex(m=>m.materialId==='spanish-moss');
   const removed=source.layers.flat().filter(row=>row.part===part&&row.hinge===hinge);
   assert.ok(removed.length>1);
   const cut=survivingCrown(source,(p,h)=>p===part&&h===hinge?null:p);
   assert.equal(cut.count,source.count-removed.length);
   assert.equal(source.count,g.attributes.position.count/4);
   assert.ok(crownCut(cut,75,.3,291,0,0).length<crownCut(cut,500,.1,291,0,0).length);
  }
  g.dispose();
 }
 assert.ok(bounds[0].max.distanceTo(bounds[1].max)<1);
 assert.ok(bounds[0].min.distanceTo(bounds[1].min)<1);
 assert.equal(JSON.stringify(tree),saved);
});

test('material stiffness and placement scale set the flexure of a supporting bough',async()=>{
 const library=newStudioLibrary();
 installCoastalMaterials(library,true);
 const wood=library.materials.find(m=>m.id==='scrub-bark');
 const K=(r,L,m=wood)=>stemFlexure({},r,L,m).stiffness;
 const k=K(.1,2);
 assert.equal(K(.2,2),16*k);
 assert.equal(K(.1,4),k/2);
 assert.equal(K(.1,2,{...wood,youngModulus:wood.youngModulus/2}),k/2);

 const tree=growHammockTree(liveOak,2187,false);
 const instance={id:'oak',assetId:tree.id,transform:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}};
 library.assets.push(tree);
 library.world.instances=[instance];
 const sim=await StudioPhysics.create(library,'world',null,9.81,null,null,true);
 try{
  sim.prepareShoreReference();
  const tip=p=>new Vector3(0,p.stamps[0].size[1]*2,0);
  const rest=tree.parts.map(p=>tip(p).applyMatrix4(reedPartMatrix(p)));
  const pose=speed=>{
   sim.wind={speed,heading:65,turbulence:.25};
   for(let i=0;i<250;i++)sim.step();
   return tree.parts.map(p=>{
    const r=sim.get(instance.id,p.id);
    assert.ok(!r.jointBroken);
    return tip(p).applyMatrix4(r.matrix);
   });
  };
  const distance=(a,b)=>Math.max(...a.map((p,i)=>p.distanceTo(b[i])));
  const quiet=pose(0),gust=pose(22),after=pose(0);
  assert.ok(distance(quiet,rest)<.6);
  assert.ok(distance(quiet,gust)>.04);
  assert.ok(distance(quiet,after)<distance(quiet,gust));
 }finally{sim.dispose();}
});

test('an intervening survey cell cannot screen a large neighbouring crown',()=>{
 const soil={elevation:1.3,depthToWater:1.2,shoreDistance:102,moisture:.07,saltSpray:.052,salinity:.036,
  organicMatter:.65,sandMobility:.052,slope:.04,windDirX:1,windDirZ:0,windExposure:.3,rosemaryInhibition:0,duneCover:1};
 const land={seed:2187,environment:()=>soil,shoreDistance:()=>soil.shoreDistance};
 const trees=[];
 const light=recruitWoodland(land,0,0,420,trees,[0,null,1],liveOak);
 const q=trees.find(q=>q.x%14<3&&q.size>1.075&&q.x>40);
 assert.ok(q);
 const x=14*(Math.floor(q.x/14)-1)-.01;
 const receiver={x,z:q.z,size:.9,adult:true,speciesId:liveOak.id};
 const d=q.x-x;
 assert.ok(d<liveOak.radius*(q.size+receiver.size));
 const masked={...land,environment:(x,z)=>x===q.x&&z===q.z?soil:{...soil,duneCover:0}};
 const exposed=recruitWoodland(masked,0,0,14,[],[0,null,1],liveOak);
 assert.ok(light(receiver)<=exposed(receiver)&&exposed(receiver)<1);
 assert.equal(exposed({...receiver,adult:false}),1);
});
