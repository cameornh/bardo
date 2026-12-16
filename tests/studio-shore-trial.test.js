import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {advanceFilm,HZ} from '../src/asset-studio/island-shore/swash.js';
import {IslandShore,waterline} from '../src/asset-studio/island-shore/index.js';
import {SurfBands,sampleBands} from '../src/asset-studio/island-shore/bands.js';
import {markStones} from '../src/asset-studio/island-shore/finish.js';
import {EditPatch} from '../src/asset-studio/island-shore/patch.js';
import {handful} from '../src/asset-studio/island-shore/handful.js';
import {faunaContact,moundHeight,updateMounds} from '../src/asset-studio/island-shore/support.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {buildSandPatchGeometry} from '../src/asset-studio/wetland-view.js';
import {coastalSeaOptics} from '../src/asset-studio/coastal-sea-optics.js';
import {wave,waveCaustics,waveHeight} from '../src/asset-studio/wave-surface.js';
import {OCEAN_SIZE as N,WAVE_BANDS} from '../src/asset-studio/ocean.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {grabBulkMaterials} from '../src/asset-studio/bulk-grip.js';
import {physicalGrip} from '../src/asset-studio/physical-hand.js';
import {liftGround,moveChunk,releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {resolveEffectiveLand} from '../src/asset-studio/coastal-fauna.js';
import {bedRevision} from '../src/asset-studio/fauna-contact.js';
import {createHabitat,habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';

const mat=seedLibrary().materials.find(m=>m.id==='sand');
const near=(a,b,eps=.00001)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);

test('run-up leaves a film, then damp grains after the foam and sheen have drained',()=>{
 const n=12,m=5,f=new Float32Array(4*m*m);
 let a=new Float32Array(4*n*n),b=a.slice();
 function step(water,count){
  for(let j=1;j<f.length;j+=4)f[j]=water;
  for(let i=0;i<count;i++){advanceFilm(a,b,f,n,m);[a,b]=[b,a];}
 }
 step(-.2,HZ);assert.equal(a[1],0);
 step(.04,6);assert.ok(a[1]>.98&&a[2]>.08&&a[3]>.01);
 step(-.2,20*HZ);
 assert.ok(a[1]>.4&&a[1]<.8&&a[2]<.001&&a[3]<.0001);
 step(-.2,100*HZ);assert.ok(a[1]<.025);
});

test('thin water drains downslope into a dry hollow, converging foam survives the join',()=>{
 const n=9,m=10,f=new Float32Array(4*m*m),a=new Float32Array(4*n*n),b=a.slice();
 for(let k=0;k<m*m;k++){f[4*k]=Math.abs(k%m-4.5)*.035;f[4*k+1]=-.2;}
 for(let k=0;k<n*n;k++){a[k*4+3]=.006;a[k*4+2]=k%n===4?0:.94;}
 advanceFilm(a,b,f,n,m);
 assert.ok(b[4*4+3]>.006&&b[4*4+2]>.22);
 let total=0;
 for(let k=3;k<b.length;k+=4){total+=b[k];assert.ok(b[k]>=0);}
 near(total,n*n*(.006*.971-.000033));
});

test('handheld sand prepares capture and both shadow programs once and restores the caller target',()=>{
 const source={},previous={},sand={},shadows={plainShadowMat:{},sandPatchShadowMat:{}};
 let target=previous,face=3,mip=1;
 const compiled=[],renderer={
  getRenderTarget:()=>target,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>mip,
  setRenderTarget:(t,f,m)=>{target=t;face=f;mip=m;},
  compile(mesh){assert.equal(target,source);compiled.push(mesh.material);}
 };
 const shore=Object.create(IslandShore.prototype);
 shore.view={renderer,shadows,matterView:{material:()=>sand},oceanView:{capture:{source}}};
 shore.prepareSand();shore.prepareSand();
 assert.equal(shore.warmSand,sand);
 assert.deepEqual(compiled,[sand,shadows.plainShadowMat,shadows.sandPatchShadowMat]);
 assert.equal(target,previous);assert.equal(face,3);assert.equal(mip,1);
});

test('shoreline targets real waterlines across regional profiles',()=>{
 for(const seed of [2187,43,1901]){
  const land=new Wetland(seed,undefined,mat,1);
  const p=waterline(land,.12);near(land.height(p.x,p.y),.12,.003);
 }
});

test('all packed wave frames remain byte-identical, including slopes and phase interpolation',()=>{
 const array=new SurfBands(),bands=WAVE_BANDS.map((_,i)=>({
  height:{version:1,image:{data:new Uint8Array(N*N*4).fill(i+17)}},
  slope:{version:1,image:{data:new Uint8Array(N*N*4).fill(i+69)}}
 }));
 array.update(bands);
 for(const [i,band] of bands.entries())for(const [j,key] of ['height','slope'].entries()){
  const start=N*N*4*(i+j*bands.length);
  assert.deepEqual(array.texture.image.data.slice(start,start+N*N*4),band[key].image.data);
 }
 for(const shader of [wave,waveHeight+waveCaustics]){
  const packed=sampleBands(shader);
  assert.doesNotMatch(packed,/\b(?:slope|height)[0-9]/);
  assert.equal(packed.match(/textureLod\(surfBands/g).length,3);
  assert.equal(packed.match(/texture\(surfBands/g).length,3);
  assert.equal(packed.match(/bandMix\[/g).length,6);
 }
 const ocean=sampleBands(wave+coastalSeaOptics);
 assert.doesNotMatch(ocean,/\b(?:slope|height)[0-9]/);
 assert.match(ocean,/textureLod\(surfBands,vec3\(uv1\(surface\.xz\),1\.\),0\.\)/);
 array.texture.dispose();
});

test('incremental edits match every original patch triangle, including negative tile seams and removals',()=>{
 const st=new SandTerrain({},mat),patch=new EditPatch(),garden={
  sandPatch:new T.Mesh(),uniforms:{sandPatchActive:{value:false}}
 };
 function triangles(g,count=g.index?.count??0){
  const faces=[];
  for(let i=0;i<count;i+=3){
   const face=[];
   for(let j=0;j<3;j++){
    const k=g.index.getX(i+j)*3;
    face.push(...g.attributes.position.array.subarray(k,k+3));
   }
   faces.push(face.map(x=>Math.round(x*1e6)).join(','));
  }
  return faces.sort();
 }
 function compare(){
  patch.update(garden,st);
  const ref=buildSandPatchGeometry(st),g=garden.sandPatch.geometry;
  assert.deepEqual(triangles(g,g.drawRange.count),triangles(ref));ref.dispose();
 }
 for(const [x,z] of [[0,0],[32,-32],[-1,-1],[80,100]])st.change(x,z,-.19);
 compare();const geo=garden.sandPatch.geometry;
 st.change(-1,-1,.03);compare();
 assert.equal(patch.updated,16);assert.equal(garden.sandPatch.geometry,geo);
 st.change(0,0,.19);st.change(32,-32,.19);compare();
 st.change(-1,-1,.16);st.change(80,100,.19);compare();assert.equal(garden.sandPatch.visible,false);
 patch.update(garden,null);geo.dispose();
});

test('a real island grab keeps water, excavates sand and renders the cut with solid Gaussian attributes',async t=>{
 const lib=seedLibrary();lib.families=[];lib.world.instances=[];
 Object.assign(lib.world,{wetlandSeed:2187,coastVersion:1,groundMaterialId:'sand'});
 const sim=await StudioPhysics.create(lib,'world','arch');t.after(()=>sim.dispose());
 const st=sim.sandTerrain,sea=sim.pondSea;
 const {x,y:z}=waterline(st.base.landscape,sea.seaLevel);
 const p=new T.Vector3(x,st.height(x,z),z);
 sea.seaLevel=p.y+.07;sea.setWind(0,0,0);sea.sampleTime(.5);
 physicalGrip(sim,p,.26,{});assert.ok(grabBulkMaterials(sim,sea,p,.26));
 assert.ok(sea.held?.length);const c=sim.heldChunk;
 assert.ok(c?.cut.samples.length&&c.wet>0&&st.height(x,z)<p.y);
 const g=handful(c.cut,c.material,c.wet);
 assert.equal(g.instanceCount,4096);assert.ok(g.attributes.center.isInstancedBufferAttribute);
 for(let i=0;i<g.instanceCount;i++){
  assert.equal(g.attributes.phaseId.getX(i),0);
  const v=new T.Vector3().fromBufferAttribute(g.attributes.center,i);
  assert.ok(v.length()<.26001);assert.ok(g.attributes.radius.getX(i)>0);
 }
 releaseChunk(sim);assert.equal(sim.chunks.size,0);assert.ok(sim.matter.activeCount>0);g.dispose();
});

test('resting wet deposits reach local and worker wildlife, leave immediately on re-grab',()=>{
 const land=new Wetland(2187,undefined,mat,1),st=new SandTerrain(new WindSand(land),mat);
 const x=1,z=3,h=st.height(x,z);
 const packet={radius:.10,adhesion:.2,position:{x,y:h+.084,z},resting:true,group:{wet:.87}};
 const island={material:mat,packets:[packet],bounds:{x0:x,x1:x,z0:z,z1:z},radius:.1,support:packet};
 const sim={sandTerrain:st,groundMaterial:mat,matter:{capillary:{islands:[island]}},records:new Map()};
 const bed=resolveEffectiveLand(land,sim),initial=bed.height(x,z),revision=bedRevision(bed);
 const display=faunaContact({edits:st,height:()=>h,editVersion:0});
 updateMounds(sim);assert.ok(bed.height(x,z)>initial+.12&&display.height(x,z)>h+.12);
 assert.ok(bedRevision(bed)>revision);
 const view={garden:{land,fauna:{sim:{agents:[]}},reeds:{}},camera:new T.Camera()};
 const input=structuredClone(habitatInput(view,sim,{}));
 const worker=createHabitat(2187,land.climate,mat,null,1);
 const w=worker.apply(input,{agents:[]},{}),remote=resolveEffectiveLand(w.land,w.physics);
 near(remote.height(x,z),bed.height(x,z));
 packet.held=true;updateMounds(sim);near(bed.height(x,z),initial);near(display.height(x,z),h);
 assert.ok(remote.height(x,z)>initial+.12);
 worker.apply(structuredClone(habitatInput(view,sim,{})),{agents:[]},{});
 near(remote.height(x,z),initial);
});

test('dropped wet sand raises the beach contact surface only after it settles',async t=>{
 const lib=seedLibrary();lib.world.instances=[];lib.world.groundMaterialId='sand';lib.world.wind={speed:0,heading:0};
 lib.materials.find(m=>m.id==='sand').moisture=1;
 const sim=await StudioPhysics.create(lib,'world','arch'),st=sim.sandTerrain;
 t.after(()=>sim.dispose());
 assert.ok(liftGround(sim,new T.Vector3(2,st.height(2,2),2),.55));
 moveChunk(sim,new T.Vector3(0,1.2,0));
 for(let i=0;i<100;i++)sim.step();
 updateMounds(sim);assert.equal(st.shoreBed,undefined);
 releaseChunk(sim);
 for(let i=0;i<300;i++)sim.step();
 updateMounds(sim);
 assert.ok(st.shoreBed?.islands.length);
 const floor=st.height(0,0);
 assert.ok(moundHeight(st,0,0,floor)>floor+.06);
});

test('only existing stone anchors receive mineral detail',()=>{
 const tile={items:['coquina-rock','pebble-quartz','sea-sponge','ribbed-valve'].map((materialId,i)=>({materialId,anchor:{indices:[i]}})),ellipsoids:[{},{},{},{}]};
 markStones(tile);assert.deepEqual(tile.ellipsoids.map(e=>!!e.shoreStone),[true,true,false,false]);
});
