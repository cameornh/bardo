import test from 'node:test';
import assert from 'node:assert/strict';
import {joinSandBed} from '../src/asset-studio/damp-sand-union.js';

const size=41,origin={x:-4,y:-3,z:-4},cell={x:.2,y:.2,z:.2};
const index=(x,y,z=0)=>Math.round((x+4)*5)+size*(Math.round((y+3)*5)+size*Math.round((z+4)*5));
function pile({wet=1,y=1,held=false,slope=0}={}){
 const mesh={size,isolation:.23,field:new Float32Array(size**3)};
 const packet={position:{x:0,y,z:0},radius:1,held,group:{wet}};
 for(let k=0;k<size;k++)for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const d2=(i*.2-4)**2+(j*.2-3-y)**2+(k*.2-4)**2;
  mesh.field[i+size*(j+size*k)]=.23*Math.exp(1-d2);
 }
 const before=mesh.field.slice();
 joinSandBed(mesh,{packets:[packet]},origin,cell,{height:x=>slope*x});
 return {before,after:mesh.field,iso:mesh.isolation};
}

test('wet sand extends into a rounded foot without inflating the crown or adding a sheet',()=>{
 const {before,after,iso}=pile();
 assert.ok(before[index(1,.2)]<iso&&after[index(1,.2)]>iso);
 assert.equal(after[index(0,2)],before[index(0,2)]);
 assert.ok(after[index(2.6,0)]<iso);
 assert.equal(after[index(3.4,0)],before[index(3.4,0)]);
 assert.ok(pile({wet:.2}).after[index(1,.2)]<after[index(1,.2)]);
});
test('the join follows local ground height on either side of a slope',()=>{
 const {after,iso}=pile({slope:.4});
 assert.ok(after[index(1.4,.6)]>iso);
 assert.ok(after[index(-1.4,.6)]<iso);
});
test('held, airborne and dry grains keep their original surfaces',()=>{
 for(const options of [{held:true},{y:1.6},{wet:0}]){
  const {before,after}=pile(options);
  assert.deepEqual(after,before);
 }
});
