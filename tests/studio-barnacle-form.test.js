import test from 'node:test';
import assert from 'node:assert/strict';
import {feedStroke,settlementCrowding,seedEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {cirri,shellFrame} from '../src/asset-studio/barnacle-form.js';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {reduceActors} from '../src/asset-studio/gaussian-budget.js';
import {envelope,nearestPoint} from '../src/asset-studio/wildlife-envelope.js';

function individual(len=.02){
 return {id:'reef:0',baseId:'reef',speciesId:'ivory-barnacle',x:0,y:0,z:0,alive:true,
  nx:0,ny:.8,nz:.6,yaw:.6,len,height:.71*len,rank:.32,openness:1,phase:1,
  plume:1,sweep:0,rate:0,alarm:0,wet:1};
}

function projection(a,width){
 const sim={sectorRecords:new Map([['gulf:1',{encrusters:[a]}]])};
 const eye={x:0,y:.24,z:.32},scale=.4*width/a.len;
 const rows=collectFaunaEllipsoids(sim,eye,4,[],null,null,1,scale);
 return reduceActors(rows,rows.map(()=>a),eye,scale,[],null,true,true);
}

test('summit taper reflects occupied arcs when settling and survives separation from the patch',()=>{
 const b={x:0,y:0,z:0,diameter:.02};
 const p={...b,x:.022},q={...b,z:-.023};
 assert.equal(settlementCrowding(b,[b,{...p,broken:true},{...q,empty:true},{...p,x:.046}]),0);
 const partial=settlementCrowding(b,[b,p]),both=settlementCrowding(b,[b,p,q]);
 assert.ok(partial>0&&both>partial&&both<1);
 const scaled=[b,p,q].map(s=>({x:2*s.z,y:2*s.x,z:0,diameter:2*s.diameter}));
 assert.equal(settlementCrowding(scaled[0],scaled),both);
 const a=individual(),isolated=shellFrame(a);
 a.crowding=both;
 const crowded=shellFrame(a);
 assert.ok(crowded.shoulder>isolated.shoulder);
 assert.equal(crowded.r,isolated.r);
 a.cement=false;
 const saved=structuredClone({bases:[],encrusters:[a]});
 const [loose]=seedEncrusters(null,1,null,saved).encrusters;
 assert.equal(shellFrame(loose).shoulder,crowded.shoulder);
});

test('a sweep bends six shafts without stretching them or shifting their roots, even on inclined rock',()=>{
 for(const length of [.003,.023]){
  const a=individual(length),frame=shellFrame(a);
  const {u,v,n}=frame;
  assert.ok(u.clone().cross(v).distanceTo(n)<1e-12);
  a.sweep=-.93;
  const paths=cirri(a,frame);
  a.sweep=.93;
  const bent=cirri(a,frame);
  assert.equal(bent.length,6);
  const contact=envelope(a,{l:length,w:length,h:a.height});
  for(const [i,path] of bent.entries()){
   assert.deepEqual(path[0],paths[i][0]);
   assert.ok(path.at(-1).distanceTo(paths[i].at(-1))>.35*length);
   for(let j=1;j<path.length;j++){
    const old=paths[i][j-1].distanceTo(paths[i][j]);
    assert.ok(Math.abs(path[j-1].distanceTo(path[j])-old)<1e-12);
    assert.ok(contact.some(e=>nearestPoint(e,path[j]).distanceTo(path[j])<1e-10));
   }
  }
 }
});

test('the aperture survives detail reduction, and disturbance withdraws both visible and touchable cirri',()=>{
 const a=individual(),before=structuredClone(a),dims={l:a.len,w:a.len,h:a.height};
 const close=projection(a,160),middle=projection(a,28),small=projection(a,5);
 assert.deepEqual(a,before);
 assert.ok(close.length>middle.length&&middle.length>small.length);
 assert.equal(small.length,1);
 assert.equal(close.filter(e=>e.barnacle).length,1);
 for(const rows of [close,middle,small]){
  const shell=rows[0];
  assert.deepEqual(shell.barnacle.slice(0,3),[a.rank,a.openness,shellFrame(a).shoulder]);
  assert.ok(Math.abs(Math.hypot(shell.sx,shell.sy,shell.sz)*2*shell.thirdRatio-a.height)<1e-12);
 }
 const tip=cirri(a,shellFrame(a))[1].at(-1);
 feedStroke(a,1/60,1,1,0,1);
 const closing=projection(a,160)[0].barnacle[1];
 assert.ok(closing>0&&closing<1);
 for(let i=0;i<16;i++)feedStroke(a,1/60,1,1);
 assert.equal(projection(a,160).length,1);
 assert.ok(envelope(a,dims).every(e=>nearestPoint(e,tip).distanceTo(tip)>.1*a.len));
 for(let i=0;i<240;i++)feedStroke(a,1/60,1,1);
 assert.ok(projection(a,160)[0].barnacle[1]>.7&&cirri(a,shellFrame(a)).length===6);
});
