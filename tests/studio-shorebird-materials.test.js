import test from 'node:test';
import assert from 'node:assert/strict';
import {Color,Group,Ray,Scene,Vector3} from 'three';
import {CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {growCoastalFaunaAsset,installCoastalFaunaMaterials} from '../src/asset-studio/coastal-fauna-assets.js';
import {stepBipedIK} from '../src/asset-studio/coastal-kinematics.js';
import {birdMaterials} from '../src/asset-studio/organism-materials.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {exportAsset,importAsset} from '../src/asset-studio/asset-package.js';
import {newStudioLibrary,validateLibrary} from '../src/asset-studio/model.js';
import {installIslandFinishes} from '../src/asset-studio/spectral-presets.js';
import {StudioHistory} from '../src/asset-studio/studio-history.js';
import {PaintedView} from '../src/asset-studio/painted-view.js';
import {pigmentColor} from '../src/asset-studio/surface-pigment.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';

const species=['sanderling','snowy-plover','wilsons-plover','laughing-gull','royal-tern','american-oystercatcher'];
const ids=new Set(Object.values(birdMaterials));
const get=(list,id)=>list.find(item=>item.id===id);
const stampsAndMarks=part=>[...part.stamps,...part.marks];
const land={height:()=>0,climate:{dayOfYear:155}};

function olderLibrary(){
 const library=newStudioLibrary();
 library.world.coastVersion=1;
 installCoastalFaunaMaterials(library);
 for(const id of species)library.assets.push(growCoastalFaunaAsset(id,172,true));
 return validateLibrary(JSON.parse(JSON.stringify(library)));
}

test('the live palette covers every visible shorebird part through growth, gait, molting, gaping and reduced detail',t=>{
 const library=installIslandFinishes(olderLibrary());
 const fauna=new CoastalFaunaView({scene:new Scene(),uniforms:{},islandShore:true,liveStudio:true,library},'');
 t.after(()=>fauna.dispose());
 const {organismSurfaces:surfaces,hover}=fauna;
 for(const speciesId of species)for(const young of [false,true]){
  const len=young?.13:.34;
  const bird={speciesId,len,height:.34*len,width:.32*len,wingSpan:2.1*len,
   x:0,y:.34*len,z:0,yaw:.31,phase:.5,bedY:0,sex:'M',state:'walking',color:[.41,.45,.49],
   ...(young?{plumageAge:6,natalSite:{plan:{young:42}},begPose:.4}:{})};
  stepBipedIK(bird,1/60,land,0,0,0,false,false,.1);
  const sim={agents:[bird],seed:123,land,joinAnimals:true,shapedBeachBirds:fauna.sim.shapedBeachBirds,
   birdMaterials:fauna.sim.birdMaterials};
  for(const distance of [1,8,24]){
   land.climate.dayOfYear=young?160:22;
   hover.reset();
   const rows=collectFaunaEllipsoids(sim,{x:0,y:0,z:distance},68,[],null,hover.record,1,0,{gape:()=>.6});
   assert.ok(rows.length&&rows.every(r=>ids.has(r.materialId)),speciesId);
   if(distance>1)continue;
   assert.deepEqual(new Set(rows.map(r=>r.materialId)),ids);
   assert.equal(rows.filter(r=>r.materialId===birdMaterials.eye).length,2);
   assert.ok(rows.filter(r=>r.materialId===birdMaterials.bill).length>=2);
   assert.ok(rows.filter(r=>r.materialId===birdMaterials.leg).length>=10);
   for(const r of rows){
    if(r.bird&&['toe','leg','joint'].includes(r.bird.name))assert.equal(r.materialId,birdMaterials.leg);
    if(r.bird?.name==='thigh'||r.plumage)assert.equal(r.materialId,birdMaterials.feather);
   }
   // Oblique rays from both sides must pick the near surface, even with
   // the enclosing head lobe in front of the bill or eye centre.
   const bill=rows.filter(r=>r.materialId===birdMaterials.bill).at(-1);
   for(const sign of [-1,1]){
    const angle=bird.yaw+sign*1.38;
    const axis=new Vector3(Math.cos(angle),.06,Math.sin(angle)).normalize();
    const eye=rows.filter(r=>r.materialId===birdMaterials.eye).sort((a,b)=>sign*(b.cz-a.cz))[0];
    for(const part of [bill,eye]){
     const target=new Vector3(part.cx,part.cy,part.cz);
     // On a chick the cheek covers the jaw hinge. Aim at the exposed tip.
     if(part===bill)target.addScaledVector(new Vector3(part.ax,part.ay,part.az),.68);
     const ray=new Ray(target.add(axis),axis.clone().negate());
     const pick=hover.pick(ray,rows);
     assert.equal(pick?.materialId,part.materialId,speciesId+' '+part.materialId+' '+sign);
     assert.ok(pick.distance<1);
     const blocker={distance:pick.distance-.0001};
     assert.equal(hover.pick(ray,rows,blocker),blocker);
    }
   }
   for(const id of [birdMaterials.bill,birdMaterials.eye,birdMaterials.leg]){
    const list=structuredClone(library.materials);
    Object.assign(get(list,id),{roughness:.51,metallic:.12,color:'#00ffff'});
    const changed=structuredClone(rows),control=structuredClone(rows);
    surfaces.apply(list,changed);
    surfaces.apply(library.materials,control);
    for(const [i,r] of changed.entries()){
     if(r.materialId===id){
      assert.equal(r.r,0);assert.equal(r.rough,.51);assert.equal(r.metal,.12);
      assert.ok(control[i].r>0);
     }else assert.deepEqual(r,control[i]);
    }
   }
  }
 }
});

test('occlusion depends on the exposed surface even without labels and when the order reverses',()=>{
 const hover=new WildlifeHover({surfacePicking:true});
 const ray=new Ray(new Vector3(),new Vector3(0,0,1));
 const lobe=(cz,r)=>({cx:0,cy:0,cz,ax:r,ay:0,az:0,sx:0,sy:r,sz:0,thirdRatio:1,density:1,soft:.1});
 const back=lobe(1,.02),front=lobe(1.1,.2);
 for(const rows of [[front,back],[back,front]]){
  rows.forEach((owner,i)=>hover.record(owner,i,i+1));
  const hit=hover.pick(ray,rows);
  assert.equal(hit.animal,front);
  assert.ok(Math.abs(hit.distance-.9)<1e-8);
  const wall={distance:.8};
  assert.equal(hover.pick(ray,rows,wall),wall);
 }
});

test('live sculpts keep every original paint color while shedding borrowed shell, claw and hood swatches',()=>{
 const create=live=>exampleWorlds.find(e=>e.id==='wetland').create(null,551,{live});
 const live=validateLibrary(create(true)),snapshot=create(false);
 assert.ok(!get(snapshot.materials,birdMaterials.bill));
 assert.ok(!get(snapshot.materials,birdMaterials.leg));
 for(const id of species){
  const a=get(live.assets,'fauna-'+id),strokes=stampsAndMarks(a.parts[0]);
  const prior=stampsAndMarks(growCoastalFaunaAsset(id,551,true).parts[0]);
  assert.deepEqual(new Set(strokes.map(s=>s.materialId)),ids);
  assert.equal(strokes.length,prior.length);
  for(const [i,s] of strokes.entries()){
   const before=get(live.materials,prior[i].materialId),now=get(live.materials,s.materialId);
   const color=pigmentColor(new Color(now.color),s.pigment);
   assert.equal('#'+color.getHexString(),before.color);
   if(s.id==='bill')assert.equal(s.materialId,birdMaterials.bill);
   if(s.id?.startsWith('leg-'))assert.equal(s.materialId,birdMaterials.leg);
   if(s.id?.startsWith('eye-'))assert.equal(s.materialId,birdMaterials.eye);
  }
  assert.equal(exportAsset(live,a.id).materials.length,4);
 }
 assert.deepEqual(get(live.assets,'fauna-mole-crab'),get(snapshot.assets,'fauna-mole-crab'));
});

test('upgrades only untouched templates, preserves custom coatings, and stays stable through undo, reload and asset conflicts',()=>{
 const l=olderLibrary(),plover=get(l.assets,'fauna-wilsons-plover'),gull=get(l.assets,'fauna-laughing-gull');
 get(l.materials,'mole-crab-shell').roughness=.97;
 gull.parts[0].marks[0].width=.19;
 const guards=structuredClone([plover,gull]);
 installIslandFinishes(l);
 assert.deepEqual([plover,gull],guards);
 const tern=get(l.assets,'fauna-royal-tern'),bill=get(tern.parts[0].marks,'bill');
 assert.equal(bill.materialId,birdMaterials.bill);
 assert.deepEqual(installIslandFinishes(validateLibrary(JSON.parse(JSON.stringify(l)))),l);
 const history=new StudioHistory(),saved=structuredClone(l);
 history.push(l);bill.pigment[0]=0;
 assert.deepEqual(history.undo(l),saved);
 const destination=installIslandFinishes(newStudioLibrary());
 get(destination.materials,'keratin').color='#123456';
 const copy=importAsset(destination,exportAsset(saved,tern.id));
 const imported=get(copy.asset.parts[0].marks,'bill');
 assert.notEqual(imported.materialId,'keratin');
 assert.deepEqual(imported.pigment,get(get(saved.assets,tern.id).parts[0].marks,'bill').pigment);
 assert.equal(get(copy.library.materials,'keratin').color,'#123456');
 validateLibrary(copy.library);
});

test('a placed bird carries the same pigment on both jaws including the extra moving ribbon',t=>{
 const library=installIslandFinishes(olderLibrary()),a=get(library.assets,'fauna-royal-tern');
 const group=new Group(),part=new Group();
 group.userData.assetId=a.id;part.userData.partId='body';group.add(part);
 const paint=new PaintedView({},'');
 t.after(()=>paint.clear());
 const view={library,mode:'world',groups:new Map([['placed',group]]),birdCalls:{placedGape:()=>1}};
 get(library.materials,'keratin').color='#00ff00';
 paint.rebuild(view,null);
 const {sweep,rows,bill}=paint.batches.find(b=>b.bill>=0);
 assert.equal(sweep.instanceCount,rows.length+1);
 const attr=sweep.attributes.tint;
 for(const i of [bill,rows.length]){
  assert.equal(attr.getX(i),0);
  assert.equal(attr.getY(i),Math.fround(rows[bill].mark.pigment[1]));
  assert.equal(attr.getZ(i),0);
 }
});
