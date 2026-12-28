import test from 'node:test';
import assert from 'node:assert/strict';
import {LIMITS,newStudioLibrary,stamp,validateLibrary} from '../src/asset-studio/model.js';
import {importAsset,exportAsset} from '../src/asset-studio/asset-package.js';
import {LibraryStore} from '../src/asset-studio/storage.js';
import {StudioHistory} from '../src/asset-studio/studio-history.js';
import {removeLastStroke,strokeLimit} from '../src/asset-studio/sculpt-strokes.js';
import {gridSpec,field,sampleGridCPU} from '../src/asset-studio/sculpt.js';
import {sampleGridFast,extractSurfaceFast} from '../src/asset-studio/sculpt-fast.js';
import {IncrementalSculpt} from '../src/asset-studio/sculpt-incremental.js';
import {SculptCheckpoints,sampleCheckpointCPU,sampleCollisionCells} from '../src/asset-studio/sculpt-checkpoints.js';
import {collisionProxy} from '../src/asset-studio/collision.js';
import {coilVase,localPaint,growRim} from './studio-long-sculpt-fixture.js';

const first=l=>l.assets[0].parts[0];
const roundTrip=x=>JSON.parse(JSON.stringify(x));

test('the legacy budget stays intact and extended stroke boundaries are strictly validated',()=>{
 const library=newStudioLibrary(),p=first(library);
 p.stamps=Array.from({length:LIMITS.stamps},()=>stamp());
 validateLibrary(library);
 p.stamps.push(localPaint());
 assert.throws(()=>validateLibrary(library),/stamp budget/);
 for(const offsets of [[],null,{},[.5],[-1],[1,0],[1,1],[0,513],['1']]){
  p.strokeStarts=offsets;
  assert.throws(()=>validateLibrary(library),/stroke boundar/);
 }
 p.strokeStarts=[LIMITS.stamps];
 validateLibrary(library);
 assert.equal(removeLastStroke(p),true);
 assert.equal(p.stamps.length,LIMITS.stamps);
 assert.equal(removeLastStroke(p),false);
 assert.ok(!Object.hasOwn(p,'strokeStarts'));
 p.stamps=Array.from({length:strokeLimit},(_,i)=>i?localPaint(i):stamp());
 p.strokeStarts=[LIMITS.stamps+1];
 assert.throws(()=>validateLibrary(library),/stroke boundar/);
 p.strokeStarts=[0,512,1023,4095];
 validateLibrary(library);
 p.stamps[4095].size[1]=0;
 assert.throws(()=>validateLibrary(library),/invalid sculpt stamp/);
 p.stamps[4095]=localPaint();
 p.stamps.push(localPaint());
 assert.throws(()=>validateLibrary(library),/stamp budget/);
});

test('library saves, backup and portable assets preserve every stroke apart from the derived cache',async()=>{
 const lib=validateLibrary(coilVase()),part=first(lib),map=new Map();
 const store=new LibraryStore({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},async()=>({ok:false}));
 const file=roundTrip(exportAsset(lib,'coil-vase'));
 const result=importAsset(newStudioLibrary(),file);
 assert.deepEqual(result.asset.parts[0],part);
 assert.equal(part.stamps.length,2048);
 assert.equal(part.strokeStarts.length,32);
 await store.save(lib);
 const copy=first((await store.load()).library);
 assert.deepEqual(copy,part);
 assert.ok(removeLastStroke(copy));
 assert.deepEqual(copy.stamps,part.stamps.slice(0,-64));
 await store.save(result.library);
 assert.deepEqual(first(await store.restoreBackup()),part);
 for(let i=0;i<31;i++)assert.ok(removeLastStroke(copy));
 assert.deepEqual(copy.stamps,[]);
 assert.equal(removeLastStroke(copy),false);
 validateLibrary(result.library);
});

test('undo through a page rewrite, redo and branching own independent editable strokes',()=>{
 const history=new StudioHistory(3);
 let lib=coilVase(),p=first(lib);
 const original=roundTrip(p);
 history.push(lib);
 p.stamps[72].position[1]=.06;
 removeLastStroke(p);
 history.push(lib);
 const edited=roundTrip(p);
 p.stamps[0].size[1]=.52;
 const latest=roundTrip(p);
 lib=history.undo(lib);assert.deepEqual(first(lib),edited);
 lib=history.undo(lib);assert.deepEqual(first(lib),original);
 lib=history.redo(lib);assert.deepEqual(first(lib),edited);
 lib=history.redo(lib);assert.deepEqual(first(lib),latest);
 lib=history.undo(lib);history.push(lib);
 first(lib).stamps[72].position[1]=3;
 assert.equal(history.redo(lib),lib);
 lib=history.undo(lib);assert.deepEqual(first(lib),edited);
 lib=history.undo(lib);assert.deepEqual(first(lib),original);
});

test('checkpointed fields and incident normals match a full replay through undo, redo and replacement',()=>{
 const ops=first(coilVase()).stamps;
 ops.push(localPaint(),stamp('capsule','subtract',[.74,.92,.29],[.26,.19,.26],'clay',.022));
 const cache=new SculptCheckpoints(),surfaceCache=new IncrementalSculpt();
 function check(n,h=.31,key='vase'){
  const stamps=ops.slice(0,n),grid=gridSpec(stamps,h);
  const values=sampleCheckpointCPU(cache,key,grid,stamps),full=sampleGridFast(stamps,grid);
  assert.deepEqual(values,full);
  assert.deepEqual(surfaceCache.update(stamps,h,{grid,values,paged:true}).surface,extractSurfaceFast(full,grid,stamps));
  assert.ok(cache.stats.checkpointBytes<=grid.count*4*16);
  return cache.stats;
 }
 check(2050);
 assert.ok(check(2048).checkpointSamples>0);
 assert.ok(check(1984).checkpointSamples>0);
 assert.ok(check(1920).checkpointSamples>0);
 assert.equal(check(2050).stampEvaluations,0);
 ops[2026]=localPaint(4);
 assert.ok(check(2050).checkpointSamples>0);
 ops[14].size[1]=.17;
 assert.equal(check(2050).reusedSamples,0);
 assert.equal(check(2050,.32).reusedSamples,0);
 assert.equal(check(2050,.32,'another').reusedSamples,0);
 assert.equal(check(2050,.32,'another').stampEvaluations,0);
});

test('aligned growth retains interior pages only, moved origins and old edits rebuild',()=>{
 const ops=first(coilVase()).stamps.slice(0,704),cache=new SculptCheckpoints();
 const check=()=>{
  const g=gridSpec(ops,.174);
  const values=sampleCheckpointCPU(cache,'asset',g,ops);
  assert.deepEqual(values,sampleGridFast(ops,g));
  return g;
 };
 const old=check();
 ops.push(growRim());
 const wide=check();
 assert.ok(wide.count>old.count);
 assert.ok(cache.stats.reusedSamples>0&&cache.stats.reusedSamples<wide.count);
 ops.push(stamp('box','add',[-1.7,1.25,0],[.2,.22,.31]));
 check();assert.equal(cache.stats.reusedSamples,0);
});

test('a local repaint dirties only intersecting pages, including on either side of a seam',()=>{
 const ops=[stamp('box','add',[0,0,0],[.75,.75,.75],'clay',0)];
 while(ops.length<4095)ops.push(stamp('sphere','paint',[4,4,4],[.09,.09,.09]));
 const grid={dims:[25,18,17],count:25*18*17,origin:[-.8,-.8,-.8],h:.1};
 const cache=new SculptCheckpoints(),surfaceCache=new IncrementalSculpt();
 function update(){
  const values=sampleCheckpointCPU(cache,'p',grid,ops);
  const result=surfaceCache.update(ops,.1,{grid,values,paged:true});
  assert.deepEqual(result.surface,extractSurfaceFast(values,grid,ops));
  return result;
 }
 update();
 ops.push(stamp('box','paint',[0,.7,0],[.113,.104,.102],'bronze',0));
 const {surface,stats}=update();
 assert.ok(surface.materials.includes('bronze'));
 assert.ok(stats.rebuiltBricks>0&&stats.rebuiltBricks<stats.totalBricks);
 assert.ok(cache.stats.stampEvaluations>0&&cache.stats.stampEvaluations<grid.count);
 assert.ok(cache.values.includes(4095));
 assert.equal(update().stats.rebuiltCells,0);
 ops.push(localPaint());
 assert.throws(()=>update(),/budget/);
});

test('double precision accumulation preserves a tie across a checkpoint',()=>{
 const s=stamp('sphere','add',[0,0,0],[.6,.6,.6],'clay',0);
 const ops=Array(64).fill(s),cache=new SculptCheckpoints();
 const grid={dims:[4,2,2],origin:[0,0,0],h:.1,count:16};
 sampleCheckpointCPU(cache,'tie',grid,ops);
 ops.push({...s,materialId:'stone'});
 assert.deepEqual(sampleCheckpointCPU(cache,'tie',grid,ops),sampleGridCPU(ops,grid));
});

test('coarse collision samples preserve the exact field, materials and a through opening',()=>{
 const ops=[stamp('box','add',[0,0,0],[.62,.59,.54],'clay',0),
  stamp('capsule','subtract',[0,0,0],[.32,.9,.32],'clay',.08),
  stamp('sphere','paint',[.42,.21,.31],[.52,.24,.27],'stone')];
 const reference=collisionProxy({stamps:ops});
 while(ops.length<612)ops.push(ops[2]);
 const grid={dims:[10,7,8],origin:[-.84,-.78,-.71],h:.184,count:560};
 const sampled=sampleCollisionCells(ops,grid);
 for(let i=0;i<grid.count;i++){
  const pos=[i%10,Math.floor(i/10)%7,Math.floor(i/70)].map((n,k)=>grid.origin[k]+(n+.5)*grid.h);
  assert.deepEqual([sampled[2*i],sampled[2*i+1]],field(pos,ops));
 }
 const proxy=collisionProxy({stamps:ops});
 assert.deepEqual(proxy,reference);
 assert.ok(proxy.shapes.some(b=>b.materialId==='stone'));
 assert.ok(proxy.shapes.every(b=>Math.abs(b.center[0])>b.half[0]||Math.abs(b.center[2])>b.half[2]));
});
