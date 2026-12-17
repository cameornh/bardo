import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Scene} from 'three';
import {collectFaunaEllipsoids,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {stepBipedIK} from '../src/asset-studio/coastal-kinematics.js';
import {growCoastalFaunaAsset,installCoastalFaunaMaterials} from '../src/asset-studio/coastal-fauna-assets.js';
import {supportedMark,validateMarks} from '../src/asset-studio/gaussian-marks.js';
import {PaintedView} from '../src/asset-studio/painted-view.js';
import {reduceActors} from '../src/asset-studio/gaussian-budget.js';
import {LIMITS} from '../src/asset-studio/model.js';

const flat={height:()=>0};
const species=['sanderling','wilsons-plover'];
const scene=(a,dayOfYear=15)=>({agents:[a],land:{...flat,climate:{dayOfYear}},joinAnimals:true,shapedBeachBirds:true});
const parts=(rows,name)=>rows.filter(e=>e.bird.name===name);
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
function bird(speciesId,pose={}){
 const plover=speciesId==='wilsons-plover',len=.19,height=len*(plover?.31:.36);
 const a={speciesId,len,height,width:.34*len,wingSpan:len*(plover?2.4:1.95),sex:'M',
  x:0,y:plover?len*.18+.48*height:.046+.54*height,z:0,bedY:0,phase:0,yaw:0,state:'walking',...pose};
 stepBipedIK(a,1/60,flat,0,0,0,a.airborne,a.state==='probing',Math.PI/44);
 return a;
}

test('the plover stands taller with a thicker bill, and the molt changes pigment without moving the pose',()=>{
 const render=(id,day,sex='M')=>collectFaunaEllipsoids(scene(bird(id,{sex}),day));
 const [sand,plover]=species.map(id=>render(id,26));
 assert.ok(sand[0].bird.frame[1]<plover[0].bird.frame[1]);
 const bill=rows=>parts(rows,'bill')[0];
 assert.ok(bill(sand).ax>bill(plover).ax&&bill(sand).sy*1.5<bill(plover).sy);
 for(const id of species){
  const winter=render(id,26),summer=render(id,155);
  assert.equal(winter[0].bird.tag[2],0);
  assert.equal(summer[0].bird.tag[2],1);
  assert.deepEqual(winter[0].bird.frame,summer[0].bird.frame);
  const mid=render(id,id==='sanderling'?115:65)[0].bird.tag[2];
  assert.ok(mid>0&&mid<1);
 }
 assert.ok(render('wilsons-plover',155,'F')[0].bird.tag[2]<.6);
});

for(const id of species){
 test(id+' plants three toes per foot and probes the displayed sand even when pitched forward',()=>{
  const a=bird(id,{state:'probing',yaw:1.2,pitch:.25});
  for(const leg of a.bipedRig.legs)Object.freeze(leg);
  Object.freeze(a.bipedRig);
  Object.freeze(a);
  const ground={land:flat,height:()=>.045};
  const rows=collectFaunaEllipsoids(scene(a),null,68,[],ground);
  assert.equal(parts(rows,'body').length,1);
  assert.equal(parts(rows,'toe').length,6);
  for(const e of parts(rows,'toe'))near(e.cy,.045,.0011);
  for(const e of parts(rows,'bill'))near(e.cy+e.ay,.045,.0011);
  for(const e of rows){
   assert.ok(e.bedAligned);
   near(e.ax*e.sx+e.ay*e.sy+e.az*e.sz,0);
   assert.ok([e.cx,e.cy,e.cz,e.thirdRatio,...e.bird.pose,...e.bird.frame].every(Number.isFinite));
  }
 });

 test(id+' turns the eyes and both jaws together, opens on calls and folds the flight feathers',()=>{
  const a=bird(id,{gazeWeight:1,gazeYaw:.62});
  const pose=gape=>collectFaunaEllipsoids(scene(a),null,68,[],null,null,1,0,{gape:()=>gape});
  const closed=pose(0),open=pose(1);
  assert.deepEqual(parts(open,'eye'),parts(closed,'eye'));
  assert.equal(parts(open,'eye').length,2);
  assert.equal(parts(open,'fold').length,2);
  const [upper,lower]=parts(open,'bill');
  for(const e of [upper,lower,...parts(open,'eye')])near(Math.atan2(e.az,e.ax),.62);
  assert.ok(upper.cy+upper.ay-lower.cy-lower.ay>.01);
  const air=collectFaunaEllipsoids(scene(bird(id,{airborne:true,y:1})));
  assert.equal(parts(air,'fold').length+parts(air,'leg').length,0);
  assert.equal(parts(air,'primary').length,14);
  assert.equal(parts(air,'secondary').length,12);
  const [left,right]=parts(air,'hand');
  near(left.cz,-right.cz);
  near(right.cz+right.az,a.wingSpan*.5,.003);
 });

 test(id+' retains the live surface in hover and LOD while older scenes retain their original birds',t=>{
  const fauna=new CoastalFaunaView({scene:new Scene(),uniforms:{},islandShore:true},'');
  t.after(()=>fauna.dispose());
  assert.ok(fauna.sim.shapedBeachBirds);
  const a=bird(id);
  fauna.sim=scene(a);
  const rows=collectFaunaEllipsoids(fauna.sim);
  const far=collectFaunaEllipsoids(fauna.sim,{x:26,y:1,z:0});
  assert.ok(far.length<rows.length);
  assert.deepEqual(far[0].bird,rows[0].bird);
  assert.deepEqual(reduceActors(rows,rows.map(()=>a),a,150,[]),rows);
  const camera=new PerspectiveCamera();
  camera.position.set(0,.3,1);
  fauna.update(fauna.sim.land,camera,null,null,0,null,null,null,true);
  assert.equal(fauna.geometry.instanceCount,rows.length);
  assert.deepEqual(new Set(fauna.hover.owners),new Set([a]));
  for(const [i,e] of rows.entries()){
   for(const [j,v] of e.bird.tag.entries())near(fauna.skinBuffers.core[4*i+j],v);
  }
  const old=collectFaunaEllipsoids({...scene(a),shapedBeachBirds:false});
  assert.ok(old.length>0&&old.every(e=>!e.bird));
 });

 test(id+' has an editable bill and bent legs on supported mounts at the existing placement scale',()=>{
  const live=growCoastalFaunaAsset(id,2187,true),old=growCoastalFaunaAsset(id);
  assert.deepEqual(live.fauna,old.fauna);
  const b=live.parts[0],library={materials:[]};
  installCoastalFaunaMaterials(library);
  const palette=new Map(library.materials.map(m=>[m.id,m]));
  assert.ok(b.stamps.length<=LIMITS.stamps&&b.stamps.every(s=>palette.has(s.materialId)));
  assert.equal(b.stamps.filter(s=>s.materialId==='fauna-eye-gloss').length,2);
  validateMarks(b,palette);
  for(const m of b.marks)assert.ok(supportedMark(b,m,palette),m.id);
  for(const key of ['leg-l','leg-r'])assert.equal(b.marks.find(m=>m.id===key).kind,'curve');
  for(const key of ['wing-l','wing-r','wing-tip-l','wing-tip-r','tail','bill']){
   assert.equal(b.marks.find(m=>m.id===key).kind,'ribbon');
  }
 });
}

test('an incubating plover sits on the scrape, and the chick grows its bill and flight feathers after hatching',()=>{
 const pose=state=>collectFaunaEllipsoids(scene(bird('wilsons-plover',state)),null,68,[],{land:flat,height:()=>.026});
 const sitting=pose({state:'incubating'});
 near(sitting[0].cy-sitting[0].sy,.026,.0004);
 assert.equal(parts(sitting,'leg').length,0);
 assert.equal(pose({hatchProgress:0}).length,0);
 const chick=pose({plumageAge:3,natalSite:{plan:{young:28}}});
 assert.equal(parts(chick,'fold').length,0);
 assert.ok(parts(chick,'bill')[0].ax<parts(sitting,'bill')[0].ax);
});

test('a placed sanderling opens its bill independently of the editable leg curves',t=>{
 const asset=growCoastalFaunaAsset('sanderling',2187,true);
 const library={assets:[asset],materials:[]};
 installCoastalFaunaMaterials(library);
 const group=new Group(),body=new Group();
 group.userData.assetId=asset.id;
 body.userData.partId=asset.parts[0].id;
 group.add(body);
 const paint=new PaintedView({},'');
 t.after(()=>paint.clear());
 let open=0;
 const view={library,mode:'world',groups:new Map([['placed',group]]),birdCalls:{placedGape:()=>open}};
 paint.rebuild(view,null);
 const jaws=paint.batches.find(b=>b.bill>=0);
 assert.equal(jaws.sweep.instanceCount,jaws.rows.length);
 open=1;
 paint.update(view,null);
 assert.equal(jaws.sweep.instanceCount,jaws.rows.length+1);
 assert.ok(jaws.sweep.attributes.swing.array[jaws.rows.length]<-.4);
});
