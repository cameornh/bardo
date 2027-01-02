import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {bankFrame,bankShape,burrower} from '../src/asset-studio/bank-form.js';
import {stepStride} from '../src/asset-studio/ground-stride.js';
import {pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {plateTag,plateDepth,plateDistance} from '../src/asset-studio/isopod-surface.js';
import {tissueDepth,tissueEllipsoid} from '../src/asset-studio/tissue-ellipsoid.js';
import {volumeTransport} from '../src/asset-studio/volume-transport.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';

function specimen(size,scale=1,yaw=0){
 const a={kind:burrower,bodyMaterial:'crab-chitin',size,sizeScale:scale,width:.14*size,height:.16*size,
  x:0,y:.084*size*scale,z:0,yaw,phase:0,pigment:.47,densityKgM3:1105};
 const frame=bankFrame(a);
 stepStride(a,0,{},null,frame);
 const draw=fine=>{
  const parts=[];
  bankShape(a,parts,pushSegment,0,fine);
  return parts;
 };
 const plates=rows=>rows.filter(e=>e.seaForm?.tag[3]===plateTag);
 const rows=draw(true);
 return {a,frame,rows,plates:plates(rows),coarse:plates(draw(false))};
}

test('Cyathura proportions persist at both detail levels and both ends of the adult length range',()=>{
 for(const size of [.012,.020]){
  const {frame,plates,coarse,rows}=specimen(size);
  assert.deepEqual(plates,coarse);
  assert.deepEqual(plates.map(e=>e.seaForm.frame[0]),[0,1,2,3,4,5,6,7,8]);
  const width=Math.max(...plates.map(e=>2*Math.hypot(e.ax,e.az)));
  assert.ok(size/width>8&&size/width<10);
  const length=e=>2*Math.hypot(e.sx,e.sz);
  assert.ok(length(plates[1])>1.45*length(plates[7]));
  const fan=rows.filter(e=>e.cx<-.4*size&&e.seaForm?.optics);
  assert.ok(fan.some(e=>Math.abs(e.cz)+Math.abs(e.az)>width*.66));
  for(const side of [-1,1]){
   const legs=frame.feet.filter(f=>f.side===side);
   assert.deepEqual(legs.map(f=>Math.sign(f.f-f.hip)),[-1,-1,-1,-1,1,1,1]);
  }
 }
});

test('pointer sees the ends of each arched shield but misses the rolled corners',()=>{
 for(const scale of [1,3]){
  const {a,plates}=specimen(.016,scale,.74);
  const picker=new WildlifeHover({surfacePicking:true});
  picker.record(a,0,1);
  for(const e of plates){
   const form=e.seaForm;
   for(const [x,y,inside] of [[0,0,true],[.76,.79,true],[.97,.98,false]]){
    const o=new Vector3(x,y,0),front=new Vector3(0,0,-1);
    const depth=plateDepth(form,o,front);
    assert.equal(Number.isFinite(depth),inside);
    const ray=new Ray(new Vector3(e.cx+x*e.ax+y*e.sx,e.cy+.08,e.cz+x*e.az+y*e.sz),new Vector3(0,-1,0));
    const hit=picker.pick(ray,[e],null);
    if(!inside){assert.equal(hit,null);continue;}
    assert.ok(Math.abs(plateDistance(form,x,y*form.tag[1],depth))<.0003);
    assert.ok(Math.abs(hit.distance-(.08-form.tag[2]*depth))<1e-9);
   }
  }
 }
});

test('taper reverses between a claw and a paddle and disappears on an ordinary ellipsoid',()=>{
 for(const taper of [0,.62,-.17]){
  const e={ax:.001,ay:0,az:0,sx:0,sy:0,sz:.00018,thirdRatio:.8};
  tissueEllipsoid(e,3400,0,undefined,0,taper);
  for(const x of [-.83,.83]){
   const depth=tissueDepth(e.seaForm,new Vector3(x,0,0),new Vector3(0,0,-1));
   const radius=taper?1-.5*(Math.abs(taper)+taper*x):1;
   assert.ok(Math.abs(depth-radius*Math.sqrt(1-x**(taper?4:2)))<.001);
  }
 }
});

test('a thinner flank and a smaller animal transmit more light at the same pigment',()=>{
 function through(scale,x){
  const form=specimen(.016,scale).plates[4].seaForm;
  const o=new Vector3(x,0,0);
  const chord=plateDepth(form,o,new Vector3(0,0,-1))+plateDepth(form,o,new Vector3(0,0,1));
  const [,extinction]=form.frame,[,scatter,g]=form.optics;
  return volumeTransport(chord*form.tag[2],extinction*(1-scatter),extinction*scatter,g).direct;
 }
 assert.ok(through(1,.84)>through(1,0));
 assert.ok(through(.75,0)>through(1,0));
});
