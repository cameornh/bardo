import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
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
