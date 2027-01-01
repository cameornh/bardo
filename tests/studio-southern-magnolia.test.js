import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {growHammockTree} from '../src/asset-studio/hammock-trees.js';
import {magnolia} from '../src/asset-studio/woodland-edge.js';
import {reedPartMatrix} from '../src/asset-studio/reed-stand.js';
import {seasonalMarks,plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {newStudioLibrary} from '../src/asset-studio/model.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {crownSource,survivingCrown,crownCut} from '../src/asset-studio/crown-budget.js';
import {faceFinish,distalBit} from '../src/asset-studio/leaf-faces.js';

function create(){
 const library=newStudioLibrary();
 installCoastalMaterials(library,true);
 return library;
}
const grow=(seed,young=false)=>growHammockTree(magnolia,seed,young);
const tip=mark=>new Vector3(...mark.root).addScaledVector(new Vector3(...mark.axis),mark.length)
 .addScaledVector(new Vector3(...mark.up),.48*mark.length*mark.curl);
const growth=(mark,day,x=0,z=0)=>growthOnDay(plantWindow(magnolia.id,mark.id),day,x,z);

test('lower branches spread, shoot tips turn upward and terminal cohorts use their own shoots',()=>{
 for(const seed of [2187,733,1,7,799,1298]){
  const adult=grow(seed);
  assert.deepEqual(adult,grow(seed));
  let upper=0,lower=0;
  const cohorts=new Set();
  for(const part of adult.parts){
   const mat=reedPartMatrix(part);
   const marks=seasonalMarks(adult.speciesId,part);
   assert.ok(marks.length<126);
   for(const mark of part.marks){
    const first=new Vector3(...mark.axis);
    const last=first.clone().addScaledVector(new Vector3(...mark.up),.96*mark.curl);
    assert.ok(last.transformDirection(mat).y>first.transformDirection(mat).y);
    const end=tip(mark).applyMatrix4(mat);
    const r=Math.hypot(end.x,end.z);
    if(end.y<.50*magnolia.height)lower=Math.max(lower,r);
    if(end.y>.77*magnolia.height)upper=Math.max(upper,r);
    if(mark.terminalCohort!=null)cohorts.add(mark.terminalCohort);
   }
   for(const organ of marks.slice(part.marks.length)){
    const shoot=part.marks[organ.seasonHinge];
    assert.equal(organ.terminalCohort,shoot.terminalCohort);
    assert.deepEqual(tip(organ),tip(shoot));
    assert.equal(organ.root,shoot.root);
   }
  }
  assert.ok(lower>upper&&lower>magnolia.radius*.8);
  assert.equal(cohorts.size,4);
  assert.ok(grow(seed,true).parts.every(p=>p.marks.every(m=>m.terminalCohort==null)));
 }
});

test('the same shoot carries a bud, cup, green fruit and exposed seeds in order',()=>{
 const tree=grow(2187);
 const groups=new Map();
 for(const part of tree.parts){
  const stages=seasonalMarks(tree.speciesId,part);
  for(const [i,m] of part.marks.entries())if(m.terminalCohort!=null)
   groups.set(m.terminalCohort,stages.filter(o=>o.seasonHinge===i));
 }
 for(const [x,z] of [[0,0],[-117,31]]){
  for(const stages of groups.values()){
   const onset=stages.map(m=>Array.from({length:365},(_,i)=>i+1).find(d=>growth(m,d,x,z)>.7));
   assert.equal(onset.length,4);
   assert.ok(onset.every((d,i)=>d>0&&(!i||d>onset[i-1])));
   assert.ok(stages.every(m=>growth(m,25,x,z)===0&&growth(m,365,x,z)===0));
   assert.equal(growth(stages[2],215,x,z),1);
   assert.equal(growth(stages[3],284,x,z),1);
  }
  assert.ok(growth(groups.get(1)[1],136,x,z)>.7);
  assert.ok(growth(groups.get(3)[0],151,x,z)>.5);
 }
});

test('both faces of a blade share one moving surface and survive a change of detail',()=>{
 const {materials}=create(),leaf=materials.find(m=>m.id===magnolia.leafMaterial);
 const tree=grow(2187),snapshot=JSON.stringify(tree);
 const finish=faceFinish(leaf);
 assert.ok(finish<0);
 assert.equal(Math.fround(finish),finish);
 assert.ok(((-1-finish)>>15&15)<((-1-finish)>>19&15));
 assert.notEqual(finish,faceFinish({...leaf,roughness:.71}));
 assert.equal(faceFinish({...leaf,backColor:null}),0);
 const surfaces=[];
 for(const lod of [0,1]){
  const g=crownGeometry(tree,materials,lod,null,false,true);
  const a=g.attributes;
  assert.ok(a.position.count/4<(lod?18000:47000));
  const shoots=new Set(),flowers=new Set(),blades=new Map();
  const tips=tree.parts.map(p=>{
   const matrix=reedPartMatrix(p);
   return p.marks.map(m=>tip(m).applyMatrix4(matrix));
  });
  for(let i=0;i<a.position.count;i+=4){
   const key=a.skin.getW(i)+'/'+a.leafRoot.getW(i);
   if(a.foliageOptics.getW(i)){
    flowers.add(key);
    // At zero growth every lobe must meet its own shoot tip, including
    // stalks, seeds and the outermost tepals. Same packing as the GPU.
    const packed=a.leafAxis.getW(i);
    assert.ok(packed>1&&packed<2**24);
    const offset=new Vector3(...[0,8,16].map(n=>((packed>>n&255)-128)*.002));
    const base=new Vector3().fromBufferAttribute(a.position,i).sub(offset);
    assert.ok(base.distanceTo(tips[a.skin.getW(i)][a.leafRoot.getW(i)])<.00174);
   }
   const surface=a.leafAxis.getW(i);
   if(surface>=0)continue;
   assert.equal(Math.fround(surface),surface);
   const distal=surface<=-distalBit;
   assert.equal(surface+(distal?distalBit:0),finish);
   if(!blades.has(key))blades.set(key,[0,0]);
   blades.get(key)[Number(distal)]++;
   const along=new Vector3().fromBufferAttribute(a.along,i);
   const across=new Vector3().fromBufferAttribute(a.sideways,i);
   assert.ok(along.cross(across).length()>1e-5);
   assert.equal(a.foliageOptics.getW(i),0);
   shoots.add(key);
  }
  assert.ok(shoots.size>500&&flowers.size>50);
  for(const [base,tip] of blades.values()){
   assert.equal(base,9);
   assert.equal(tip,lod===0?base:0);
  }
  for(const k of flowers)assert.ok(shoots.has(k));
  surfaces.push({shoots,flowers});
  g.dispose();
 }
 assert.deepEqual(surfaces[0],surfaces[1]);
 assert.equal(JSON.stringify(tree),snapshot);
});

test('a cut shoot takes its reproductive organs with it in every season',()=>{
 const lib=create(),tree=grow(2187);
 const g=crownGeometry(tree,lib.materials,0,null,false,true);
 const full=crownSource(g,true,true);
 const i=2,j=tree.parts[i].marks.findIndex(m=>m.terminalCohort!=null);
 assert.ok(j>=0);
 const gone=row=>row.part===i&&row.hinge===j;
 const reduced=survivingCrown(full,(p,h)=>p===i&&h===j?null:p);
 assert.equal(full.layers.filter(layer=>layer.some(gone)).length,5);
 assert.equal(reduced.count,full.count-full.layers.flat().filter(gone).length);
 assert.ok(reduced.layers.every(layer=>!layer.some(gone)));
 assert.equal(crownCut(full,200,.2,21,0,0).layers.length,1);
 for(const day of [130,210,284]){
  const near=crownCut(full,400,.12,day,0,0),far=crownCut(full,80,.43,day,0,0);
  assert.ok(far.length<near.length);
  assert.ok(far.layers.length>1&&far.layers.length===near.layers.length);
 }
 g.dispose();
});

test('the same wood and changing cross sections give different wind responses',async()=>{
 const peaks=[];
 for(const young of [false,true]){
  const tree=grow(2187,young),lib=create();
  lib.assets=[tree];
  lib.world.instances=[{id:'tree',assetId:tree.id,transform:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}}];
  const sim=await StudioPhysics.create(lib,'world',null,9.81,null,null,true);
  try{
   sim.prepareShoreReference();
   function run(speed){
    sim.wind={speed,heading:45,turbulence:.2};
    for(let i=0;i<250;i++)sim.step();
    return tree.parts.map(p=>{
     const b=sim.get('tree',p.id);
     assert.ok(!b.jointBroken);
     return new Vector3(0,p.stamps[0].size[1]*2,0).applyMatrix4(b.matrix);
    });
   }
   const base=run(0);
   const shift=positions=>Math.max(...base.map((v,i)=>v.distanceTo(positions[i])));
   const moderate=shift(run(14)),gust=shift(run(22)),recovery=shift(run(0));
   assert.ok(moderate>.02&&gust>moderate&&recovery<moderate);
   peaks.push(gust);
  }finally{sim.dispose();}
 }
 assert.ok(peaks[1]>peaks[0]);
});
