import test from 'node:test';
import assert from 'node:assert/strict';
import {InstancedBufferAttribute,Matrix3,Vector3} from 'three';
import {TimberJoins} from '../src/asset-studio/island-shore/timber-surface.js';
import {applyCut} from '../src/asset-studio/island-shore/strand-pull.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {reduceProps} from '../src/asset-studio/gaussian-budget.js';
import {Wetland} from '../src/asset-studio/wetland.js';

function stroke(anchor,cx,r=.32){
 return {anchor,cx,cy:0,cz:0,ax:1,ay:0,az:0,bx:0,by:.25,bz:0,nx:0,ny:0,nz:.23,
  r,g:.22,b:.13,rough:.9,maxRange:60};
}
function pack(t,rows,eye=new Vector3(0,1,2),pixels=500){
 const propEco=new InstancedBufferAttribute(new Float32Array(rows.length*2),2);
 const joins=new TimberJoins();
 t.after(()=>joins.dispose());
 joins.upload({attributes:{propEco}},rows,eye,pixels);
 const data=joins.value.image.data;
 return rows.map((_,i)=>{
  const start=(propEco.getY(i)-2)*4;
  if(start<0)return [];
  return Array.from({length:data[start]},(_,j)=>{
   const offset=start+4+j*20;
   const basis=new Matrix3().fromArray(data,offset);
   const shift=new Vector3().fromArray(data,offset+9);
   return {basis,shift,red:data[offset+12],uv:data.slice(offset+16,offset+20)};
  });
 });
}

test('even coincident logs with the same tile-local id have disjoint neighbors',t=>{
 const a={id:1,timber:true},b={id:1,timber:true};
 const rows=[stroke(a,0),stroke(b,0,.5),stroke(a,.68),stroke(b,.68,.5),
  stroke({},0),{...stroke(a,0),maxRange:-60},stroke(a,9)];
 const table=pack(t,rows);
 assert.deepEqual(table.map(row=>row.map(p=>p.red)),[[Math.fround(.32)],[.5],[Math.fround(.32)],[.5],[],[],[]]);
 assert.deepEqual(pack(t,rows.slice(0,2)),[[],[]]);
});

test('a tear removes the blend immediately even before the ends move apart',t=>{
 const log={id:0,timber:true,mass:4,indices:[0,1],itemIndices:[0]};
 const rows=[stroke(log,-.76),stroke(log,.76)];
 const table=pack(t,rows);
 assert.deepEqual(table.map(row=>row.length),[1,1]);
 const tile={items:[{}],ellipsoids:rows,groups:[log]};
 applyCut(tile,{id:0,share:.5,sides:rows.map(e=>[e])});
 assert.deepEqual(pack(t,tile.ellipsoids),[[],[]]);
});

test('generated wood frames agree at a common world point through LOD reduction',t=>{
 const tile=coastalPropsForTile(new Wetland(2187),-3,-1,null,true,true,true);
 const g=tile.groups.find(g=>g.timber&&g.indices.length>10);
 const eye=new Vector3(g.x,10,g.z);
 const rows=g.indices.map(i=>tile.ellipsoids[i]).filter(e=>e.maxRange>0);
 const frame=e=>new Matrix3().set(e.ax,e.bx,e.nx,e.ay,e.by,e.ny,e.az,e.bz,e.nz);
 for(const scale of [500,45]){
  const parts=reduceProps(rows,eye,scale);
  if(scale===45)assert.ok(parts.length<rows.length);
  const packed=pack(t,parts,eye,scale);
  assert.ok(packed.some(list=>list.length>=2));
  for(const [i,list] of packed.entries()){
   const a=parts[i],p=new Vector3(.2,.4,-.3);
   const world=p.clone().applyMatrix3(frame(a)).add(new Vector3(a.cx,a.cy,a.cz));
   for(const {basis,shift,uv} of list){
    const local=p.clone().applyMatrix3(basis).add(shift);
    assert.ok(parts.some(b=>b!==a&&Math.abs(b.cx*.37-uv[0])<1e-5&&
     local.clone().applyMatrix3(frame(b)).add(new Vector3(b.cx,b.cy,b.cz)).distanceTo(world)<1e-5));
   }
  }
 }
});
