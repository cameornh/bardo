import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {bindPerformance,collapseControls,performanceControls} from '../src/asset-studio/performance-controls.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';
import {staggered} from '../src/asset-studio/island-shore/centered-transport.js';

function tabStorage(){
 const data=new Map();
 return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),data};
}

function physics(){
 return {shore:{pools:{setTransport(momentum,transport){Object.assign(this,{momentum,transport});}}},
  materialWorld:{plume:{}},islandClock:{decisions:{}},matter:{capillary:{}}};
}

function beach(storage,search='scene=asset-studio&test=wetland',balancedBeach=true){
 const {document,Event}=parseHTML('<aside>'+performanceControls+'</aside>');
 const $=name=>document.getElementById('studio-'+name),item=key=>$('perf-'+key);
 const aside=document.querySelector('aside');
 document.defaultView.sessionStorage=storage;
 // Linkedom doesn't implement the select setter or numeric range properties.
 for(const select of aside.querySelectorAll('select'))Object.defineProperty(select,'value',{writable:true});
 for(const range of aside.querySelectorAll('input[type=range]')){
  for(const key of ['min','max','step'])range[key]=range.getAttribute(key);
  Object.defineProperty(range,'valueAsNumber',{get(){return Number(this.value);}});
 }
 let active=null,outerEvents=0;
 for(const type of ['input','change'])aside.addEventListener(type,()=>outerEvents++);
 const reeds={},history={},view={balancedBeach,garden:{reeds:{transparency:reeds}},islandShore:{history}};
 const panel=bindPerformance($,view,new URLSearchParams(search),()=>active);
 collapseControls(aside);
 const play=()=>{active=physics();panel.apply(active);return active;};
 function change(key,value,...events){
  const node=item(key);
  if(node.type==='checkbox')node.checked=value;
  else node.value=String(value);
  for(const type of events)node.dispatchEvent(new Event(type,{bubbles:true}));
  assert.equal(outerEvents,0);
 }
 return {change,play,view,history,reeds,item,reset:()=>item('reset').click()};
}

test('all nine choices apply before and during play, survive reload and reset in place',()=>{
 const storage=tabStorage();
 const b=beach(storage);
 assert.equal(b.view.antialias.mode,'fxaa');
 assert.equal(b.item('aa').value,'fxaa');
 b.change('aa','off','change');
 b.change('water','centered','input','change');
 b.change('plants','shared','change');
 b.change('mirror',18,'input');
 const sim=b.play();
 const {pools}=sim.shore,patch=sim.materialWorld.plume.patch;
 assert.ok(patch);
 b.change('foam',11,'input','change');
 b.change('publication',125,'change');
 b.change('sweeps',20,'input');
 b.change('settle',false,'change');
 assert.equal(sim.materialWorld.plume.patch,patch);
 b.change('fire',false,'input','change');
 function verify(page,world){
  assert.ok(!page.view.antialias);
  assert.equal(page.item('aa').value,'off');
  assert.equal(world.shore.pools.transport,staggered);
  assert.equal(page.reeds.compactDepth,false);
  assert.equal(page.reeds.shareProjection,true);
  assert.equal(page.view.reflectionHz,18);
  assert.equal(page.history.ambientRange,11);
  assert.equal(page.item('foam').parentElement.querySelector('output').textContent,'11 m');
  assert.equal(world.islandClock.decisions.publicationMs,125);
  assert.deepEqual(world.matter.capillary,{convergence:false,maxSweeps:20});
  assert.ok(!world.materialWorld.plume.patch);
  assert.equal(page.item('fire').checked,false);
 }
 verify(b,sim);
 assert.equal(sim.shore.pools,pools);
 const reloaded=beach(storage),running=reloaded.play();
 verify(reloaded,running);
 reloaded.reset();
 assert.equal(storage.data.size,0);
 assert.equal(reloaded.view.antialias.mode,'fxaa');
 assert.equal(reloaded.item('aa').value,'fxaa');
 assert.ok(running.shore.pools.momentum instanceof FaceMomentum);
 assert.ok(running.materialWorld.plume.patch);
 assert.equal(running.islandClock.decisions.publicationMs,250);
 assert.deepEqual(running.matter.capillary,{convergence:true,maxSweeps:32});
 assert.equal(reloaded.reeds.compactDepth,true);
 assert.equal(reloaded.history.ambientRange,37);
 assert.equal(beach(storage).view.reflectionHz,8);
});

test('explicit launches, hardware defaults and standalone benchmarks stay independent',()=>{
 const storage=tabStorage(),page=beach(storage);
 page.change('water','original','change');
 const benchmark=beach(storage,'test=wetland');
 assert.equal(benchmark.item('water').value,'shared');
 assert.equal(benchmark.item('aa').value,'off');
 assert.equal(beach(storage,undefined,false).view.reflectionHz,12);
 const flags='scene=asset-studio&test=wetland&plants=shared&fire=legacy';
 const legacy=beach(storage,flags);
 assert.equal(legacy.reeds.shareProjection,true);
 assert.equal(legacy.item('fire').checked,false);
 legacy.reset();
 assert.equal(beach(storage,flags).item('fire').checked,true);
 assert.equal(beach(storage,flags).reeds.shareProjection,false);
 assert.equal(beach(storage).item('water').value,'original');
});

test('bad preferences and blocked tab storage leave the live controls usable',()=>{
 const bad=JSON.stringify({aa:'bad',water:'missing',settle:1,sweeps:19,foam:38,mirror:15,unknown:12});
 const unavailable=()=>{throw Error('storage disabled');};
 const page=beach({getItem:()=>bad,setItem:unavailable,removeItem:unavailable});
 assert.equal(page.item('aa').value,'fxaa');
 assert.equal(page.item('settle').checked,true);
 assert.equal(page.view.reflectionHz,15);
 assert.equal(page.history.ambientRange,37);
 const sim=page.play();
 assert.ok(sim.shore.pools.momentum instanceof FaceMomentum);
 assert.equal(sim.matter.capillary.maxSweeps,32);
 page.change('sweeps',12,'input');
 assert.equal(sim.matter.capillary.maxSweeps,12);
 page.reset();
 for(const getItem of [unavailable,()=>'{']){
  const b=beach({getItem,setItem:unavailable});
  b.change('mirror',20,'input');
  assert.equal(b.view.reflectionHz,20);
 }
});
