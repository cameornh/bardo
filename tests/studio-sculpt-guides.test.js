import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Ray,Vector3} from 'three';
import {brushPlacement,SculptGuide,strokePlane,onStrokePlane} from '../src/asset-studio/sculpt-guide.js';
import {material,newStudioLibrary,stamp,validateLibrary} from '../src/asset-studio/model.js';
import {fleckPigment} from '../src/asset-studio/sculpt-flecks.js';
import {IncrementalSculpt} from '../src/asset-studio/sculpt-incremental.js';
import {sampleGridCPU} from '../src/asset-studio/sculpt.js';

test('the guide and stamp share local dimensions and symmetry, including the capsule caps',()=>{
 const hit={partId:'p',point:new Vector3(.7,.3,.1),normal:new Vector3(0,1,0)};
 const identity=p=>p.toArray(),p=brushPlacement(hit,'p','subtract',.2,.5,'mirror',identity);
 assert.deepEqual(p.size,[.2,.1,.2]);assert.equal(p.copies.length,2);
 assert.equal(brushPlacement(hit,'other','paint',.2,.5,1,identity),null);
 const ghost=new SculptGuide(),part=new Group();part.position.set(2,-1,.3);
 ghost.update(part,'capsule','subtract',p);
 assert.equal(ghost.children[1].position.x,-.7);assert.equal(ghost.matrix.elements[12],2);
 ghost.geometry.computeBoundingBox();
 assert.equal(ghost.geometry.boundingBox.max.y*ghost.children[0].scale.y,.2*1.5);
 const locked=strokePlane(hit,new Vector3(0,0,-1));
 const air=onStrokePlane(locked,new Ray(new Vector3(4,1,2),new Vector3(0,0,-1)));
 assert.equal(air.partId,'p');assert.ok(Math.abs(air.point.z-.1)<1e-12);
 assert.equal(onStrokePlane(locked,new Ray(new Vector3(),new Vector3(1,0,0))),null);
 ghost.dispose();
});

test('pigment is deterministic and material strength survives library migration including an explicit zero',()=>{
 const a=fleckPigment(128);
 assert.deepEqual(a,fleckPigment(128));
 assert.ok(Math.min(...a)<40&&Math.max(...a)>210);
 const l=newStudioLibrary();delete l.materials[0].fleckAmount;l.materials[1].fleckAmount=0;
 validateLibrary(l);assert.ok(l.materials[0].fleckAmount>.5);assert.equal(l.materials[1].fleckAmount,0);
 assert.equal(material('liquid','Liquid','#334455',{phase:'liquid'}).fleckAmount,0);
 assert.equal(material('mirror','Mirror','#334455',{metallic:1}).fleckAmount,0);
});

test('paint touches an exact local footprint for all shapes and honours their original ordering',()=>{
 const c=new IncrementalSculpt(),s=[stamp('box','add',[0,0,0],[1,1,1])];c.update(s,.08);
 for(const shape of ['sphere','capsule','box'])s.push(stamp(shape,'paint',[.1,.2,.8],[.18,.26,.14],'wood'));
 const {stats}=c.update(s,.08);assert.ok(stats.stampEvaluations<c.grid.count*.07);
 assert.deepEqual(c.values,sampleGridCPU(s,c.grid));
});
