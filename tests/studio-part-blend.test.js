import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {partField,PartUnions} from '../src/asset-studio/part-union.js';
import {surfaceTufts} from '../src/asset-studio/surface-tufts.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {resolveEffectiveLand} from '../src/asset-studio/coastal-fauna.js';
import {field} from '../src/asset-studio/sculpt.js';

const matte={phase:'solid',opacity:1,roughness:1,fleckAmount:1,metallic:0,emission:0,color:'#997766'};
const materials=new Map([['m',matte]]);
const stamp={mode:'add',shape:'sphere',position:[0,0,0],size:[.8,.45,.5],materialId:'m',blend:0};
const part={id:'test',stamps:[stamp],partBlend:.55};

test('the join field retains sculpted cavities and agrees at stored sample centres',()=>{
 const sculpt={...part,stamps:[stamp,{...stamp,mode:'subtract',size:[.23,.3,.23],position:[0,.24,0]}]};
 const f=partField(sculpt,materials),{data,width,height,depth}=f.tex.image;
 let maxError=0;
 for(let i=0;i<width*height*depth;i+=97){
  const xyz=[i%width,Math.floor(i/width)%height,Math.floor(i/(width*height))];
  const p=xyz.map((x,k)=>f.origin.getComponent(k)+(x+.5)*f.span.getComponent(k)/[width,height,depth][k]);
  maxError=Math.max(maxError,Math.abs(field(p,sculpt.stamps)[0]-T.DataUtils.fromHalfFloat(data[4*i+3])));
 }
 assert.ok(maxError<.001);
 assert.equal(partField({...part,partBlend:0},materials),null);
 f.tex.dispose();
});

test('part bounds follow rotation, scale, visibility, separation and instance ownership',()=>{
 const scene=new T.Scene(),pair=new PartUnions(scene,{},'','');
 const group=new T.Group(),parts=[part,{...part,id:'second'}];
 for(const p of parts){const o=new T.Group();o.userData.partId=p.id;group.add(o);}
 group.children[1].position.x=1.1;group.rotation.z=.42;group.scale.setScalar(2);
 group.updateMatrixWorld(true);pair.add({parts},group,materials);pair.update();
 assert.ok(pair.pairs[0].mesh.visible);
 const {a,b,mesh}=pair.pairs[0];
 const initialWidth=mesh.material.uniforms.width.value;
 b.field={...b.field,strength:2*a.field.strength};pair.update();
 assert.ok(mesh.material.uniforms.width.value>initialWidth);
 assert.ok(mesh.material.uniforms.width.value<initialWidth*2);
 group.children[1].position.x=4;group.updateMatrixWorld(true);pair.update();
 assert.equal(pair.pairs[0].mesh.visible,false);
 group.children[1].position.x=0;group.visible=false;group.updateMatrixWorld(true);pair.update();
 assert.equal(pair.pairs[0].mesh.visible,false);pair.dispose();
});

test('raised marks are reproducible, anchored to the surface, and respect the finish',()=>{
 const marks=surfaceTufts(part,null,materials);
 assert.ok(marks.length>100);assert.deepEqual(marks,surfaceTufts(part,null,materials));
 for(const {mark:m} of marks){
  assert.ok(m.length>0&&m.length<.09);assert.ok(Math.abs(field(m.root,[stamp])[0])<=m.length*.15);
 }
 assert.deepEqual(surfaceTufts(part,null,new Map([['m',{...matte,metallic:1}]])),[]);
 assert.deepEqual(surfaceTufts(part,null,new Map([['m',{...matte,fleckAmount:0}]])),[]);
});

test('shared wildlife terrain interpolation stays submillimetre and follows live sand edits',()=>{
 let maxError=0,offset=0;
 for(const seed of [0,2187,43]){
  const land=new Wetland(seed),proxy=resolveEffectiveLand(land,{sandTerrain:{offset:()=>offset}});
  for(let i=0;i<800;i++){
   const x=211*Math.sin(i*4.3),z=273*Math.sin(i*.53);
   maxError=Math.max(maxError,Math.abs(land.height(x,z)-proxy.height(x,z)+offset));
  }
  const before=proxy.height(2.42,-14.84);offset+=.71;
  assert.ok(Math.abs(proxy.height(2.42,-14.84)-before-.71)<1e-10);
 }
 assert.ok(maxError<.001,`bed error ${maxError} m`);
});
