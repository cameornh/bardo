import test from 'node:test';
import assert from 'node:assert/strict';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {reduceActors} from '../src/asset-studio/gaussian-budget.js';

const flat={height:()=>0};
const parts=(rows,name)=>rows.filter(e=>e.mouse.name===name);
const near=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);
function render(changes={},options={}){
 const mouse=Object.freeze({kind:'mice',x:0,y:0,z:0,yaw:0,bed:0,rank:.34,phase:.31,
  size:.09,state:'resting',present:true,...changes});
 const sim={agents:[],shapedBeachMouse:options.live??true,land:flat,time:options.time??1.25,
  sectorRecords:new Map([['gulf:0',{duneSites:[mouse]}]])};
 const owners=[],eye={x:0,y:mouse.y,z:options.distance??.25};
 const rows=collectFaunaEllipsoids(sim,eye,68,[],options.ground,(a,start,end)=>{
  assert.equal(a,mouse);
  for(let i=start;i<end;i++)owners[i]=a;
 },1,600);
 assert.equal(owners.length,rows.length);
 return {rows,owners,eye};
}

test('the beach mouse has one continuous coat and a shared head pose, including when eating',()=>{
 const resting=render().rows;
 assert.equal(parts(resting,'coat').length,1);
 for(const name of ['eye','pinna'])assert.equal(parts(resting,name).length,2);
 assert.equal(parts(resting,'whisker').length,36);
 const nose=parts(resting,'nose')[0];
 for(const state of ['eating seeds','eating cricket']){
  const rows=render({state,rest:2}).rows;
  const [snout]=parts(rows,'nose');
  const [x,y,c,s]=rows[0].mouse.frame;
  near(snout.cx,.001*(x+20.62*c+2.69*s));
  near(snout.cy,.001*(y+20.62*s-2.69*c));
  assert.ok(snout.cy<nose.cy-.009);
  const paws=parts(rows,'foot').filter(e=>e.cx>0);
  assert.equal(paws.length,2);
  for(const e of paws)assert.ok(Math.hypot(e.cx-snout.cx,e.cy-snout.cy,e.cz)<.007);
  for(const e of rows){
   assert.equal(e.mouse.frame,rows[0].mouse.frame);
   near(e.ax*e.sx+e.ay*e.sy+e.az*e.sz,0);
   assert.ok([e.cx,e.cy,e.cz,e.ax,e.ay,e.az,e.sx,e.sy,e.sz,e.thirdRatio,
    ...e.mouse.tag,...e.mouse.frame,...e.mouse.pose].every(Number.isFinite));
  }
 }
});

test('the resting mouse follows a sloping edit, a carried one hangs clear of the bed',()=>{
 const ground={land:flat,height:(x,z)=>.056+.16*x+.06*z};
 const rows=render({yaw:.41},{ground}).rows;
 assert.ok(rows.every(e=>e.bedAligned));
 assert.equal(parts(rows,'digit').length,12);
 for(const e of parts(rows,'digit'))near(e.cy,ground.height(e.cx,e.cz),.0015);
 const tail=parts(rows,'tail');
 assert.ok(tail[0].cy>tail.at(-1).cy);
 near(tail.at(-1).cy,ground.height(tail.at(-1).cx,tail.at(-1).cz),.003);
 const carried=render({carried:true,y:1},{ground}).rows;
 assert.deepEqual(carried,render({carried:true,y:1}).rows);
 assert.ok(parts(carried,'tail').at(-1).cy<.97);
 for(const e of parts(carried,'foot'))assert.ok(e.cy<1&&e.cy>.98);
});

test('stride follows travel after a rest timer crosses zero, while a resting mouse breathes in place',()=>{
 const feet=(state,phase,rest,time)=>parts(render({state,phase,rest},{time}).rows,'foot')
  .map(e=>[e.cx,e.cy,e.cz]);
 assert.deepEqual(feet('resting',0,1,0),feet('resting',2,1,1));
 assert.notEqual(render({},{time:0}).rows[0].cy,render({},{time:.17}).rows[0].cy);
 for(const state of ['searching','escaping','stalking']){
  assert.deepEqual(feet(state,0,-.003),feet(state,0,0));
  assert.notDeepEqual(feet(state,0,0),feet(state,Math.PI,0));
 }
});

test('detail falls with projected size without merging anatomy or changing earlier scenes',()=>{
 const nearRows=render().rows;
 const {rows,owners,eye}=render({},{distance:7});
 assert.ok(rows.length<nearRows.length/4);
 assert.equal(parts(rows,'whisker').length,0);
 assert.equal(parts(rows,'pinna').length,2);
 assert.deepEqual(rows[0].mouse.frame,nearRows[0].mouse.frame);
 assert.deepEqual(reduceActors(rows,owners,eye,600,[],null,true),rows);
 assert.equal(render({present:false}).rows.length,0);
 assert.equal(render({},{distance:20}).rows.length,0);
 const previous=render({},{live:false}).rows;
 assert.equal(previous.length,15);
 assert.ok(previous.every(e=>!e.mouse));
});
