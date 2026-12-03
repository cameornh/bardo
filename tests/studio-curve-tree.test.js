import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Ray,Vector3} from 'three';
import {branch,bindCurves,placements,removeTree,spline} from '../src/asset-studio/curve-tree.js';
import {bendRod,fallRod,fractureRod} from '../src/asset-studio/curve-rod.js';
import {traceCurve,rayNodes} from '../src/asset-studio/curve-ray.js';
import {validateMarks} from '../src/asset-studio/gaussian-marks.js';
import {seedLibrary,asset,validateLibrary} from '../src/asset-studio/model.js';
import {insertSelection} from '../src/asset-studio/assembly.js';

const stroke=()=>({kind:'curve',id:'trunk',section:'tube',materialId:'clay',root:[0,0,0],axis:[1,0,0],up:[0,1,0],
 radius:.05,flex:.85,width:.1,length:1,taper:0,twist:0,flatten:0,curl:0,
 points:[0,.25,.5,.75,1].map(x=>[x,0,0,1])});
const vec=p=>new Vector3().fromArray(p);
const row=()=>({mark:stroke(),owner:{matrix:new Matrix4()},paint:{density:900,tensileStrength:3e6,cohesion:1000,youngModulus:1e6,fractureDelay:.2}});
test('arc placement respects scale, translation, uneven sampling and tangent direction',()=>{
 const m=stroke();m.points[1][0]=.024;
 const sites=placements([m],m.id,new Matrix4().makeScale(3,2,1).setPosition(1,2,3),.2,5);
 for(const [i,s] of sites.entries()){
  assert.ok(Math.abs(s.point[0]-(1.6+i*.6))<.0002);
  assert.deepEqual(s.normal,[1,0,0]);
 }
});
test('branches survive insertion, reject cycles and remove descendants with their parent',()=>{
 const library=seedLibrary(),a=asset('tree'),b=asset('destination'),m=stroke();
 const child=branch(m,'child',.3,90),tip=branch(child,'tip',.8);
 a.parts[0].marks=[m,child,tip];library.assets.push(a,b);
 validateLibrary(library);
 const copy=insertSelection(library,{sourceId:a.id,destinationId:b.id,point:[0,0,0],placementScale:.5,seed:1});
 const marks=copy.library.assets.at(-1).parts.at(-1).marks;
 assert.equal(marks[1].parentCurve,marks[0].id);
 assert.equal(marks[2].parentCurve,marks[1].id);
 assert.deepEqual(removeTree(marks,marks[1].id),[marks[0]]);
 m.parentCurve=tip.id;m.at=.5;
 assert.throws(()=>validateMarks(a.parts[0],new Set(['clay'])),/branch/);
});
test('distributed bending preserves lengths, painted rigidity and branch anchors',()=>{
 function simulate(speed,fork=true){
  const h=row(),child={...row(),mark:branch(h.mark,'b',.67)};
  h.mark.points[2].push(0,1);
  const rows=fork?[h,child]:[h];
  bindCurves(rows);
  for(let i=0;i<120;i++)for(const r of rows)bendRod(r,1/60,new Vector3(0,0,speed),-9.81,i/60);
  return rows;
 }
 const [h,child]=simulate(5),[still]=simulate(0),[bare]=simulate(5,false);
 assert.ok(h.points.at(-1)[1]<bare.points.at(-1)[1]-.01);
 assert.ok(h.points.at(-1)[2]>still.points.at(-1)[2]+.001);
 assert.ok(bare.points.at(-1)[2]>0);
 assert.equal(h.joints[2].angle.length(),0);
 for(let i=1;i<5;i++)assert.ok(Math.abs(vec(h.points[i]).distanceTo(vec(h.points[i-1]))-.25)<1e-9);
 assert.ok(vec(child.points[0]).distanceTo(spline(h.points).getPoint(child.at))<1e-8);
});
test('local overload drops the distal subtree independently of subsequent host motion',()=>{
 const h=row(),b={...row(),mark:branch(h.mark,'b',.8)},rows=[h,b],original=h.mark;
 original.points[2].push(1,.01);
 bindCurves(rows);
 h.grip=4;h.cursorForce=new Vector3(0,500,0);h.until=10;
 let cut=0;
 for(let i=0;i<120&&!cut;i++)cut=bendRod(h,1/60,new Vector3(),0,i/60);
 assert.equal(cut,2);fractureRod(h,cut,rows);
 assert.equal(original.points.length,5);assert.equal(h.points.length,3);
 const piece=rows.at(-1);
 assert.equal(b.parent,piece);assert.deepEqual(piece.points[0],h.points.at(-1));
 h.owner.matrix.makeTranslation(12,12,12);
 for(let i=0;i<80;i++)fallRod(piece,1/60,-9.81,{height:()=>-2});
 assert.equal(piece.fallen.elements[12],0);assert.equal(piece.fallSpeed,0);
 assert.ok(piece.fallen.elements[13]<-1);
});
test('ray envelope, caps and continuous Gaussian density agree across subdivision',()=>{
 const m=stroke(),nodes=rayNodes(m);
 const hit=(x,y)=>traceCurve(new Ray(new Vector3(x,y,1),new Vector3(0,0,-1)),nodes);
 assert.ok(Math.abs(hit(.5,0).distance-.95)<1e-8);
 assert.ok(Math.abs(hit(-.03,0).distance-.96)<1e-8);
 assert.equal(hit(.5,.051),null);
 assert.ok(hit(.5,.035).opacity<hit(.5,0).opacity);
 const single=traceCurve(new Ray(new Vector3(.5,0,1),new Vector3(0,0,-1)),[nodes[0],nodes.at(-1)]);
 assert.ok(Math.abs(single.opacity-hit(.5,0).opacity)<1e-8);
});
