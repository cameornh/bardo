import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene} from 'three';
import {fishProfiles,fishSection} from '../src/asset-studio/fish-form.js';
import {fishUniforms} from '../src/asset-studio/fish-skin.js';
import {collectFaunaEllipsoids,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {growCoastalFaunaAsset} from '../src/asset-studio/coastal-fauna-assets.js';
import {solveFishSpine} from '../src/asset-studio/coastal-kinematics.js';
import {reduceActors} from '../src/asset-studio/gaussian-budget.js';

const bed={height:()=>0};
const resident=speciesId=>({speciesId,len:.5,width:.088,height:.112,x:0,y:1,z:0,
 yaw:0,phase:.1,visibility:1,rank:.27,color:[.2,.3,.4],accent:[.45,.56,.67]});
function scene(a,shapedFish=true){
 const sim={land:bed,agents:[a],time:0,shapedFish,joinAnimals:true};
 if(a.speciesId==='spanish-mackerel'){
  sim.agents=[];
  sim.sectorRecords=new Map([[0,{mackerel:[a]}]]);
 }
 return sim;
}
const cubic=([a,b,c,d],t)=>a*(1-t)**3+3*b*(1-t)**2*t+3*c*(1-t)*t*t+d*t**3;
const close=(x,y,eps=1e-7)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);

test('the GPU section table matches the CPU solid from snout to caudal peduncle',()=>{
 const table=fishUniforms.fishSections.value;
 for(const p of Object.values(fishProfiles)){
  for(const [i,[u]] of p.sections.entries()){
   const [m,r]=fishSection(p,u);
   close(m+r,p.upper[i]);close(m-r,p.lower[i]);
   if(i===0)continue;
   const k=4*(p.id*p.sections.length+i-1);
   const [x,y,h,b,z,w,j]=table.subarray(k,k+7);
   for(let s=1;s<20;s++){
    const t=s/20, [mid,radius]=fishSection(p,x+t*(z-x));
    assert.ok(radius>0);
    close(mid,y+(w-y)*t);
    close(radius*radius,h+t*(j-h+b*(1-t)));
   }
  }
 }
 const depth=p=>fishSection(p,.34)[1];
 assert.ok(depth(fishProfiles.pompano)>2*depth(fishProfiles['spanish-mackerel']));
 assert.ok(fishProfiles['spotted-seatrout'].tail[1]>fishProfiles.pompano.tail[1]+.1);
});

test('live residents and visitors retain one posed body through LOD without changing their simulation',()=>{
 for(const [id,p] of Object.entries(fishProfiles)){
  const a=resident(id);
  if(id==='spanish-mackerel')Object.assign(a,{size:.25,presence:1});
  else solveFishSpine(a,.03,.85,1.2,.16,1,0);
  a.pitch=.14;a.roll=.08;
  const before=structuredClone(a),sim=scene(a);
  const near=collectFaunaEllipsoids(sim),far=collectFaunaEllipsoids(sim,{x:0,y:1,z:24});
  assert.deepEqual(a,before);
  assert.deepEqual(far,[near[0]],id);
  assert.equal(near[0].fish.tag[0],p.id);
  assert.equal(near.filter(e=>e.fish.name==='eye').length,2);
  assert.equal(near.filter(e=>e.fish.name==='finlet').length,id==='spanish-mackerel'?16:0);
  assert.ok(near.every(e=>e.micro&&e.thirdRatio>0&&[e.ax,e.ay,e.az,e.sx,e.sy,e.sz,e.cx,e.cy,e.cz,
   ...e.fish.frame,...e.fish.mate,...e.fish.tag].every(Number.isFinite)));
  assert.deepEqual(reduceActors(near,near.map(()=>a),a,150,[]),near);
  const previous=collectFaunaEllipsoids(scene(a,false));
  assert.ok(previous.length>0&&previous.every(e=>!e.fish),id);
 }
});

test('hard turns keep the flounder fringes rooted along the bent spine and both eyes above the bed',()=>{
 const a=resident('southern-flounder');
 for(const direction of [-1,1]){
  solveFishSpine(a,.14,.71,1,.15,direction,0);
  const rows=collectFaunaEllipsoids(scene(a));
  const eyes=rows.filter(e=>e.fish.name==='eye');
  assert.ok(eyes.every(e=>e.cy>a.y)&&Math.abs(eyes[0].cz-eyes[1].cz)>.02);
  for(const name of ['dorsal-fin','anal-fin']){
   const e=rows.find(e=>e.fish.name===name);
   const p=fishProfiles[a.speciesId],f=p.fins.find(f=>f.name===name);
   for(let i=0;i<=25;i++){
    const t=i/25,u=f.a+(f.b-f.a)*t;
    const root=-(e.cz+e.az*(2*t-1)+e.sz*cubic(e.fish.frame,t))/a.len;
    const offset=cubic(rows[0].fish.frame,u);
    close(root-offset,cubic(f.root,t));
    const [y,h]=fishSection(p,u);
    assert.ok(Math.abs(root-offset-y)<h+.001);
   }
  }
 }
});

test('fish pass from hover ownership to opaque draw instances and respect the bed slope',t=>{
 const fauna=new CoastalFaunaView({scene:new Scene(),uniforms:{},islandShore:true},'');
 t.after(()=>fauna.dispose());
 const a={...resident('southern-flounder'),y:.46*.042,bedY:0,state:'ambushing',height:.042};
 const slope={height:x=>.14*x};
 assert.equal(fauna.sim.shapedFish,true);
 const rows=collectFaunaEllipsoids({...scene(a),land:slope});
 assert.ok(rows.every(e=>e.bedAligned));
 close(rows[0].ay/rows[0].ax,.14);
 const camera=new PerspectiveCamera();
 camera.position.set(0,1,1);
 fauna.sim=scene(a);
 fauna.update(bed,camera,null,null,0,null,null,null,true);
 assert.equal(fauna.geometry.instanceCount,rows.length);
 assert.deepEqual(new Set(fauna.hover.owners),new Set([a]));
 for(const [i,e] of rows.entries())assert.equal(fauna.skinBuffers.core[i*4+3],e.fish.tag[3]);
});

test('live editable sculpts retain mounted tail and pectoral strokes and leave legacy assets alone',()=>{
 for(const [id,p] of Object.entries(fishProfiles)){
  if(id==='spanish-mackerel')continue; // seasonal visitor
  const model=growCoastalFaunaAsset(id,2187,true).parts[0];
  const old=growCoastalFaunaAsset(id).parts[0];
  assert.ok(model.stamps.length>old.stamps.length);
  close(old.transform.scale[0],1);
  const ids=model.marks.map(m=>m.id);
  assert.equal(new Set(ids).size,ids.length);
  for(const name of ['tail-up','tail-dn','pec-r'])assert.ok(ids.includes(name),id);
  assert.equal(ids.includes('pec-l'),!p.flat);
  assert.ok(model.marks.every(m=>[...m.axis,...m.root,m.length].every(Number.isFinite)));
 }
});
