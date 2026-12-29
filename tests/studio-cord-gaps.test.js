import assert from 'node:assert/strict';
import test from 'node:test';
import {Quaternion,Vector3} from 'three';
import {stockBench} from '../src/experiments/construction/load-study.js';
import {attachPoint} from '../src/asset-studio/island-shore/held-pose.js';
import {wear} from '../src/asset-studio/island-shore/stock-heat.js';
import {cutCord,drawCord,pinchCord} from '../src/asset-studio/island-shore/stock-contact.js';

const dt=1/360;
const close=(a,b,eps=1e-10)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
const total=list=>list.reduce((s,m)=>s+m,0);

function sample(n=1,length=.12,r=.005){
 const bench=stockBench(),points=Array.from({length:n+1},(_,i)=>new Vector3(length*(i-n/2),.6,0));
 const st=bench.rope(points,r),{g,tile}=st;
 tile.items=[];
 for(const i of g.indices){
  tile.items.push({});
  tile.ellipsoids[i].section=i;
  g.sections.push({id:i,mass:g.mass/n,lobes:[i],index:i});
 }
 drawCord(st);
 function hold(i,radius){
  const p=st.line.rod.p[i].clone(),h={st,offset:new Vector3()};
  const grip={mass:g.mass,points:[h],carrier:{position:p},forceLimit:46};
  st.held=true;
  attachPoint(h,grip,p,radius);
  pinchCord(h,p,radius);
  return h;
 }
 return {bench,st,g,tile,hold};
}

test('fresh cut has no separating energy, can open, and the two ends bear on each other again',()=>{
 const {st,bench,g}=sample();
 cutCord(st,0,.5,{cuts:new Map()},'bench');
 const {rod}=st.line;
 bench.step(dt);
 close(total(rod.mass),g.mass);
 for(const v of rod.vel)close(v.x,0);
 close(rod.p[2].distanceTo(rod.p[1]),0);
 const drive=s=>rod.vel.forEach((v,i)=>v.x=i<2?-s:s);
 drive(-.3);
 bench.step(dt);
 assert.ok(rod.p[2].x-rod.p[1].x>=-1e-7);
 drive(3);
 bench.step(dt);
 assert.ok(rod.p[2].x-rod.p[1].x>.01);
 drive(-6);
 const count=st.line.contact.count;
 bench.step(dt);
 assert.ok(st.line.contact.count>count);
 close(rod.p[2].x-rod.p[1].x,.01,1e-6);
 close(total(rod.vel.map((v,i)=>v.x*rod.mass[i])),0);
 assert.ok(rod.vel.every(v=>Math.abs(v.x)<6));
});

test('a restored narrow burned gap no longer exempts the surviving pieces from swept contact',()=>{
 const {st,bench,tile,g}=sample(3,.008,.006);
 wear(tile,g,g.sections[1],0,0);
 st.savedCord=[[-.016,.6,0],[-.008,.6,0],[.008,.6,0],[.016,.6,0]];
 st.line=null;
 drawCord(st);
 const {rod,contact}=st.line;
 rod.vel.forEach((v,i)=>v.x=i<2?4:-4);
 bench.step(dt);
 assert.equal(rod.ties.length,2);
 assert.ok(contact.count);
 close(rod.p[2].x-rod.p[1].x,.012,1e-6);
 close(total(rod.mass),g.mass);
 const intact=sample(3,.008,.006);
 intact.bench.step(dt);
 assert.equal(intact.st.line.contact.count,0);
 assert.equal(intact.st.line.rod.ties.length,3);
});

test('a burned pinch lets go, a broad grasp keeps only its original surviving contacts',()=>{
 const {st,bench,hold,tile,g}=sample(6,.02);
 const tip=hold(0,.01),palm=hold(2,.041);
 assert.deepEqual(palm.knuckles.map(k=>k.index),[0,1,2,3,4]);
 const initial=g.mass,baseline=palm.baseline;
 palm.grip.rotation=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.25);
 wear(tile,g,g.sections[0],.25,0);
 bench.step(dt);
 close(total(st.line.rod.mass),initial*5.25/6);
 close(st.line.rod.edges[0].r,.0025);
 close(palm.grip.mass,g.mass);
 assert.ok(st.handles.has(tip));
 wear(tile,g,g.sections[0],.248,0);
 bench.step(dt);
 close(total(st.line.rod.mass),g.mass);
 wear(tile,g,g.sections[0],0,0);
 wear(tile,g,g.sections[1],0,0);
 bench.step(dt);
 assert.equal(st.handles.size,1);
 assert.ok(st.held&&st.handles.has(palm));
 assert.equal(palm.baseline,baseline);
 assert.equal(tip.grip.points.length,0);
 assert.equal(tip.reaction,null);
 assert.deepEqual(palm.knuckles.map(k=>k.index),[2,3,4]);
 close(total(st.line.rod.mass),g.mass);
 close(palm.grip.mass,g.mass);
 close(total(palm.knuckles.map(k=>k.maxForce)),46);
 const {rod}=st.line;
 const remaining=()=>rod.vel.at(-2).x+rod.vel.at(-1).x;
 const momentum=remaining();
 for(let i=2;i<=4;i++)wear(tile,g,g.sections[i],0,0);
 palm.next.x+=1;
 bench.step(dt);
 assert.ok(!st.held&&!st.handles.size&&!palm.grip.points.length);
 close(total(st.line.rod.mass),initial/6);
 close(remaining(),momentum*Math.exp(-rod.damping*dt));
});
