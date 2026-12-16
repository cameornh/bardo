import {BufferGeometry,BufferAttribute,DynamicDrawUsage} from 'three';
import {PATCH_SUBDIVISIONS as S,sampleSandPchip} from '../coastal-ground-contact.js';
import {SAND_SIDE as N} from '../wind-sand.js';
import {CELL} from '../ground-tools.js';
import {bedKey} from '../material-bed.js';

const points=(S+1)**2,indices=S*S*6;
function geometry(capacity){
 const g=new BufferGeometry();
 const vertices=new BufferAttribute(new Float32Array(capacity*points*3),3).setUsage(DynamicDrawUsage);
 vertices.onUpload(()=>vertices.clearUpdateRanges());
 const triangles=new Uint32Array(capacity*indices);
 let t=0;
 for(let q=0;q<capacity;q++)for(let z=0;z<S;z++)for(let x=0;x<S;x++){
  const a=q*points+z*(S+1)+x,b=a+S+1;
  triangles[t++]=a;triangles[t++]=b;triangles[t++]=a+1;
  triangles[t++]=a+1;triangles[t++]=b;triangles[t++]=b+1;
 }
 g.setAttribute('position',vertices);g.setIndex(new BufferAttribute(triangles,1));return g;
}

// A node contributes to 4 x 4 bicubic cells. Independent slots allow updates
// across tile boundaries without rebuilding distant digs or changing the contact basis.
export class EditPatch{
 constructor(){this.tiles=new Map();this.slots=new Map();this.cells=[];}
 update(garden,terrain){
  const mesh=garden.sandPatch;
  if(this.mesh!==mesh||this.terrain!==terrain){
   this.mesh=mesh;this.terrain=terrain;this.tiles.clear();this.slots.clear();this.cells.length=0;
   this.version=undefined;this.capacity=0;
  }
  this.updated=0;
  if(terrain?.version&&this.version!==terrain.version){
   this.version=terrain.version;
   const dirty=new Set();
   for(const [key,tile] of terrain.tiles){
    let old=this.tiles.get(key);
    if(old?.version===tile.version)continue;
    if(!old){old={h:new Float64Array(N*N)};this.tiles.set(key,old);}
    old.version=tile.version;
    for(let k=0;k<N*N;k++){
     const h=tile.heights[k],prev=old.h[k];
     if(h===prev)continue;
     old.h[k]=h;
     const delta=Number(Math.abs(h)>.00015)-Number(Math.abs(prev)>.00015);
     const i=tile.tx*N+k%N,j=tile.tz*N+Math.floor(k/N);
     for(let z=j-2;z<=j+1;z++)for(let x=i-2;x<=i+1;x++){
      const id=bedKey(x,z);
      let c=this.slots.get(id);
      if(!c&&delta>0){
       c={id,x,z,count:0,index:this.cells.length};this.cells.push(c);this.slots.set(id,c);
      }
      if(c){c.count+=delta;dirty.add(c);}
     }
    }
   }
   for(const c of dirty)if(!c.count){
    this.slots.delete(c.id);
    const last=this.cells.pop();
    if(c!==last){last.index=c.index;this.cells[last.index]=last;dirty.add(last);}
   }
   if(this.cells.length>this.capacity){
    this.capacity=2**Math.ceil(Math.log2(Math.max(32,this.cells.length)));
    mesh.geometry.dispose();mesh.geometry=geometry(this.capacity);
    for(const c of this.cells)dirty.add(c);
   }
   const attr=mesh.geometry.attributes.position;
   for(const c of dirty)if(c.count){
    let p=c.index*points;
    for(let z=0;z<=S;z++)for(let x=0;x<=S;x++){
     const h=sampleSandPchip(terrain,c.x,c.z,x/S,z/S);
     attr.setXYZ(p++,(c.x+x/S)*CELL,h,(c.z+z/S)*CELL);
    }
    attr.addUpdateRange(c.index*points*3,points*3);
    this.updated++;
   }
   if(this.updated)attr.needsUpdate=true;
   mesh.geometry.setDrawRange(0,this.cells.length*indices);
  }
  mesh.visible=garden.uniforms.sandPatchActive.value=this.cells.length>0;
 }
}
