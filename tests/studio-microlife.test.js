import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {AGGREGATE_LIMIT,drawAggregates} from '../src/asset-studio/coastal-aggregates.js';
import {CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advancePlankton,marineBudget,marineBalance} from '../src/asset-studio/coastal-plankton.js';
import {planktonPigment} from '../src/asset-studio/coastal-water-column.js';
import {microLife,sampleView,waterSites} from '../src/asset-studio/coastal-microhabitat.js';
import {drawMicroLife} from '../src/asset-studio/coastal-microlife.js';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';

const land=new Wetland(2187,undefined,null,1),views=land.transectViewpoints();
const view=(s,e)=>sampleView(s,land,e,views,null,null,0);
function collect(s,eco,eye,time=0){
 const points=[];
 waterSites(land,eco,eye,time,p=>points.push(p),s);
 return points;
}
function draw(eco,eye,pixels){
 const rows=[],groups=[];
 drawMicroLife({land,eco,eye,bed:land,time:0,level:0,pixels},rows,
  (out,...values)=>{
   assert.ok(values.every(Number.isFinite));
   const e={values};out.push(e);return e;
  },(actor,start,end)=>groups.push([actor.speciesId,end-start]));
 return {rows,groups};
}

test('transects resolve actual habitat samples without creating populations or changing their size',()=>{
 const e=new CoastalEcologySim();
 const snapshot=e.snapshot();
 for(const s of microLife){
  const vp=view(s,e);
  assert.ok(vp,s.id);
  const eye=new Vector3(...vp.position),get=p=>p.id===vp.sample;
  const p=collect(s,e,eye).find(get);
  assert.ok(p,s.id);
  assert.ok(p.size>.85*s.span&&p.size<1.12*s.span);
  assert.ok(p.y<0);
  assert.equal(land.shoreDistance(p.x,p.z)>0,!!s.swale);
  const moved=collect(s,e,eye.clone().addScalar(.012),2).find(get);
  assert.ok(moved);
  assert.equal(moved.size,p.size);
  assert.deepEqual(collect(s,e,eye.clone().addScalar(.012)).find(get),p);
  if(!s.bed)assert.notEqual(p.x,moved.x);
  const fine=draw(e,eye,900);
  assert.ok(fine.groups.some(([id,n])=>id===s.id&&n>8));
  assert.ok(fine.rows.every(r=>r.micro&&r.bedAligned));
  assert.ok(draw(e,eye,5).rows.length<fine.rows.length);
 }
 assert.deepEqual(e.snapshot(),snapshot);
});

test('depleted, dry and distant samples do not emit organisms',()=>{
 const e=new CoastalEcologySim();
 for(const s of microLife){
  const eye=new Vector3(...view(s,e).position);
  assert.ok(collect(s,e,eye).length);
  assert.equal(collect(s,e,eye.clone().setY(5)).length,0);
  e.resources[s.pool]=.02;
  assert.equal(collect(s,e,eye).length,0);
  assert.equal(view(s,e),null);
 }
});

test('the marsh retains both cordgrasses and their grazer without a fungal survey or guide entry',()=>{
 for(const id of ['smooth-cordgrass','saltmeadow-cordgrass','marsh-periwinkle']){
  assert.ok(inventory.some(r=>r.id===id&&r.status==='Beach'),id);
 }
 assert.ok(!microLife.some(s=>s.pool==='marshFungi'));
 assert.ok(!inventory.some(r=>r.id==='cordgrass-fungi'));
});

test('aggregate evidence follows bacterial grazing and algal pigment, without individual cells',()=>{
 function incubate(protozoa){
  const e=new CoastalEcologySim();
  Object.assign(e.resources,{microbes:.8,protozoa,dissolvedOrganics:.6});
  e.marineBudget=marineBudget(e);
  for(let i=0;i<8;i++)advancePlankton(e,.25,e.forcing(),0);
  assert.ok(Math.abs(marineBalance(e))<1e-8);
  return e;
 }
 const few=incubate(.02),many=incubate(1.2);
 const s=microLife.find(s=>s.pool==='microbes');
 const vp=view(s,many),eye=new Vector3(...vp.position);
 const at=e=>collect(s,e,eye).find(p=>p.id===vp.sample);
 assert.ok(at(many).amount<at(few).amount);
 assert.equal(at(many).x,at(few).x);
 const coating=e=>draw(e,eye,900).groups.filter(([id])=>id===s.id).reduce((n,[,count])=>n+count,0);
 assert.ok(coating(many)>0&&coating(many)<coating(few));
 assert.ok(planktonPigment(2.25)>planktonPigment(1));
 assert.ok(!microLife.some(s=>['protozoa','phytoplankton'].includes(s.id)));
});

test('guide separates population effects from visible forms and distinguishes remains from living sources',()=>{
 for(const s of microLife)assert.ok(inventory.some(r=>r.id===s.id));
 for(const id of ['marine-bacteria','protozoa','phytoplankton','meiofauna']){
  assert.equal(inventory.find(r=>r.id===id).status,'Aggregate');
 }
 const finds=inventory.filter(r=>r.status==='Shore finds');
 assert.equal(finds.length,6);
 assert.ok(finds.every(r=>!r.unfinished&&r.id&&r.note));
 assert.ok(!inventory.some(r=>r.status==='Placed only'||r.unfinished));
});

const bank={height:(x,z)=>.26*x-.17*z-.6};
function patch(pool,amount=1,width=430,seed=421){
 const s=microLife.find(s=>s.pool===pool);
 return {width,p:{s,x:.014,y:-.3,z:-.2,phase:.14,yaw:1.17,size:s.span,seed,amount}};
}
function clusters(...patches){
 const rows=[];
 drawAggregates(patches,bank,0,rows,(out,...v)=>{
  assert.ok(v.every(Number.isFinite));
  const row={pos:new Vector3(...v),a:new Vector3(...v.slice(3)),b:new Vector3(...v.slice(6)),
   ratio:v[9],red:v[10],density:v[13],soft:v[14]};
  out.push(row);
  return row;
 },()=>{});
 return rows;
}

test('marine snow thins around the same debris, with depth and a range of Gaussian scales',()=>{
 const dense=clusters(patch('microbes',.88)),grazed=clusters(patch('microbes',.36));
 const core=rows=>rows.filter(r=>r.red===.23||r.red===.46);
 assert.ok(core(dense).length>30);
 assert.deepEqual(core(grazed),core(dense));
 assert.ok(dense.length>1.5*grazed.length);
 const extinction=rows=>rows.reduce((v,r)=>v+r.a.length()*r.b.length()*r.density,0);
 assert.ok(extinction(dense)>extinction(grazed));
 const z=dense.map(r=>r.pos.z),widths=dense.map(r=>r.b.length());
 assert.ok(Math.max(...z)-Math.min(...z)>.002);
 assert.ok(Math.max(...widths)>20*Math.min(...widths));
 assert.ok(dense.every(r=>r.micro&&r.soft===1&&r.ratio>0&&r.a.length()>0&&r.b.length()>0&&Math.abs(r.a.dot(r.b))<1e-14));
});

test('sediment follows the bank at submillimetre clearance with both covariance axes tangent',()=>{
 const grains=clusters(patch('meiofauna'));
 assert.ok(grains.length>200);
 const n=new Vector3(-.26,1,.17).normalize();
 for(const {a,b,pos,ratio,aggregate} of grains){
  const gap=pos.y-bank.height(pos.x,pos.z);
  assert.ok(gap>0&&gap<.0005);
  assert.ok(aggregate.distanceTo(n)<1e-12);
  assert.ok(Math.abs(a.dot(n))+Math.abs(b.dot(n))+Math.abs(a.dot(b))<1e-12);
  assert.ok(ratio<.3);
 }
});

test('crowded water and mixed patch scales stay within the dedicated Gaussian buffer',()=>{
 for(const count of [1,2,4,8,14,25,50]){
  for(const mixed of [true,false]){
   const sites=Array.from({length:count},(_,i)=>patch(mixed&&i%2?'meiofauna':'microbes',1,
    mixed?360/(1+i):400,i));
   const rows=clusters(...sites);
   assert.ok(rows.length>=count&&rows.length<=AGGREGATE_LIMIT);
  }
 }
});

test('live aggregates upload back to front independently of solid and soft animals and clear outside the water',t=>{
 const camera=new PerspectiveCamera(14,4/3,.03,100);
 const eco=new CoastalEcologySim(),vp=view(microLife.find(s=>s.pool==='microbes'),eco);
 camera.position.fromArray(vp.position);camera.lookAt(...vp.target);
 const scene={scene:new Scene(),uniforms:{},islandShore:true,liveStudio:true,spectralOptics:true,beachDetail:{distance:40}};
 const fauna=new CoastalFaunaView(scene,''),legacy=new CoastalFaunaView({...scene,liveStudio:false},'');
 t.after(()=>{fauna.dispose();legacy.dispose()});
 assert.equal(legacy.aggregateMesh,undefined);
 fauna.groundContact={land,height:land.height.bind(land)};
 const update=()=>fauna.update(land,camera,null,null,0,eco,null,null,true);
 update();
 const mesh=fauna.aggregateMesh;
 assert.ok(mesh.visible&&mesh.geometry.instanceCount>100);
 assert.equal(mesh.geometry.instanceCount,fauna.ellipsoids.filter(r=>r.aggregate).length);
 assert.ok(mesh.material.transparent&&mesh.material.depthTest&&!mesh.material.depthWrite);
 const {center,props}=fauna.aggregateBuffers,forward=camera.getWorldDirection(new Vector3());
 let last=Infinity;
 for(let i=0;i<mesh.geometry.instanceCount;i++){
  const depth=new Vector3().fromArray(center,i*3).dot(forward);
  assert.ok(depth<=last+.00001);
  assert.equal(props[i*4+2],1);
  last=depth;
 }
 camera.position.y=4;
 update();
 assert.equal(mesh.geometry.instanceCount,0);
 assert.equal(mesh.visible,false);
});
