import {gridHeight,gridVertex,PITCH} from './island-shore/terrain-grid.js';
import {CELL} from './ground-tools.js';
export const PATCH_SUBDIVISIONS=3;
function pchip1D(p0,p1,p2,p3,t){
 const d0=p1-p0,d1=p2-p1,d2=p3-p2;
 const m1=d0*d1>0?2*d0*d1/(d0+d1):0;
 const m2=d1*d2>0?2*d1*d2/(d1+d2):0;
 const t2=t*t,omt=1-t,omt2=omt*omt;
 return (1+2*t)*omt2*p1+t*omt2*m1+t2*(3-2*t)*p2+t2*(t-1)*m2;
}

export function sampleSandPchip(sandTerrain,qi,qj,fx,fz){
 if(fx===0&&fz===0)return sandTerrain.node(qi,qj);
 const row=(r)=>pchip1D(
  sandTerrain.node(qi-1,qj+r),
  sandTerrain.node(qi,qj+r),
  sandTerrain.node(qi+1,qj+r),
  sandTerrain.node(qi+2,qj+r),
  fx
 );
 return pchip1D(row(-1),row(0),row(1),row(2),fz);
}

// The ground mesh and its contact sampler share cell boundaries and triangle winding.
export const coastalGroundAxis = (() => {
 const axis=[{offset:0,step:.375}];
 let offset=0;
 for(let level=0;level<10;level++){
  const step=.375*2**level;
  for(let i=0;i<12;i++){offset+=step;axis.push({offset,step});}
 }
 axis.push({offset:12000,step:192});
 axis.unshift(...axis.slice(1).reverse().map(v=>({...v,offset:-v.offset})));
 return axis;
})();

function moveAxis(out,eye){
 for(let i=0;i<out.length;i++){
  const {step,offset}=coastalGroundAxis[i],cell=eye/step,base=Math.floor(cell),t=cell-base;
  out[i]=offset+step*(base+t*t*(3-2*t));
 }
}
function cellAt(axis,x){
 let lo=0,hi=axis.length-1;
 while(hi-lo>1){
  const m=(hi+lo)>>1;
  if(x<axis[m])hi=m;else lo=m;
 }
 return lo;
}

// Cache only vertices needed by visible props. Keep the display correction
// out of the physical pose, including when a grain rolls across a cell edge.
export class CoastalGroundContact{
 constructor(){
  this.x=new Float64Array(coastalGroundAxis.length);this.z=this.x.slice();
  this.nodes=new Map();this.editNodes=new Map();this.substrate=new Map();
  this.cacheVertex=(i,j,s)=>{
   let nodes=this.levels.get(s);
   if(!nodes)this.levels.set(s,nodes=new Map());
   const k=i+1048576*j;
   let h=nodes.get(k);
   if(h===undefined){
    h=gridVertex(i*s,j*s,s,this.ex,this.ez,this.islandSample);
    nodes.set(k,h);
   }
   return h;
  };
  this.islandSample=(x,z)=>{
   const k=(x+1048576*z)/PITCH;
   let h=this.substrate.get(k);
   if(h===undefined){h=this.land.height(x,z);this.substrate.set(k,h);}
   return this.sampleVertex(x,z,0,h);
  };
  this.levels=new Map();
 }
 update(land,eye,wind,edits){
  const moved=eye.x!==this.ex||eye.z!==this.ez;
  if(!moved&&this.land===land&&this.wind===wind&&this.edits===edits&&
    this.barrier===land.barrierRevision&&this.aeolian===wind?.aeolian&&this.windVersion===wind?.version&&this.editVersion===edits?.version)return false;
  if(land!==this.land||this.barrier!==land.barrierRevision||this.aeolian!==wind?.aeolian||
    (moved&&!wind?.aeolian)||this.substrate.size>32768)this.substrate.clear();
  // In the nested mesh the cut patch has its own samples. The underlying
  // terrain vertices use the uncut bed, even where the patch overlaps.
  const changed=moved||this.land!==land||this.barrier!==land.barrierRevision||
   this.wind!==wind||this.windVersion!==wind?.version||this.aeolian!==wind?.aeolian;
  this.barrier=land.barrierRevision;this.aeolian=wind?.aeolian;
  if(this.aeolian){if(changed)for(const entries of this.levels.values())entries.clear();}
  else if(moved){moveAxis(this.x,eye.x);moveAxis(this.z,eye.z);}
  this.land=land;this.wind=wind;this.edits=edits;this.ex=eye.x;this.ez=eye.z;
  this.windVersion=wind?.version;this.editVersion=edits?.version;this.nodes.clear();this.editNodes.clear();this.cell=null;
  return true;
 }
 sampleVertex(x,z,edit,bed){
  const d=Math.hypot(x-this.ex,z-this.ez),t=Math.max(0,Math.min(1,(d-25)/40));
  if(this.aeolian){
   const a=Math.max(0,Math.min(1,(d-9)/8)),b=Math.max(0,Math.min(1,(d-2.25)/2.75));
   return bed+(d<17?this.aeolian.sample(x,z,1-a*a*(3-2*a),1-b*b*(3-2*b)):0)
    +(t<1?(1-t*t*(3-2*t))*(this.wind.driftLayer(x,z)+edit):0);
  }
  return bed+(1-t*t*(3-2*t))*((this.wind?.driftHeight(x,z)??0)+edit);
 }
 node(i,j){
  const key=j*this.x.length+i;
  let h=this.nodes.get(key);
  if(h===undefined){
   const x=this.x[i],z=this.z[j];
   let bed=this.substrate.get(key);
   if(bed===undefined){bed=this.land.height(x,z);this.substrate.set(key,bed);}
   let edit=0;
   if(this.edits?.version){
    const u=x/CELL,v=z/CELL,a=Math.floor(u),b=Math.floor(v);
    edit=this.edits.node?sampleSandPchip(this.edits,a,b,u-a,v-b):this.edits.offset(x,z);
   }
   h=this.sampleVertex(x,z,edit,bed);this.nodes.set(key,h);
  }
  return h;
 }
 editNode(i,j){
  const key=i+1048576*j;
  const known=this.editNodes.get(key);
  if(known!==undefined)return known;
  const n=PATCH_SUBDIVISIONS,u=i/n,v=j/n,a=Math.floor(u),b=Math.floor(v);
  const x=u*CELL,z=v*CELL;
  const h=this.sampleVertex(x,z,sampleSandPchip(this.edits,a,b,u-a,v-b),this.land.height(x,z));
  this.editNodes.set(key,h);return h;
 }
 height(x,z){
  const edits=this.edits;
  if(edits?.version&&edits.node&&!edits.outsideEdits?.(x,z)){
   const sx=x/CELL,sz=z/CELL,a=Math.floor(sx),b=Math.floor(sz);
   if(Math.max(Math.abs(edits.node(a,b)),Math.abs(edits.node(a+1,b)),Math.abs(edits.node(a,b+1)),Math.abs(edits.node(a+1,b+1)))>.0003){
    const px=sx*PATCH_SUBDIVISIONS,pz=sz*PATCH_SUBDIVISIONS,i=Math.floor(px),j=Math.floor(pz),u=px-i,v=pz-j;
    if(u+v<=1)return (1-u-v)*this.editNode(i,j)+u*this.editNode(i+1,j)+v*this.editNode(i,j+1);
    return (u+v-1)*this.editNode(i+1,j+1)+(1-u)*this.editNode(i,j+1)+(1-v)*this.editNode(i+1,j);
   }
  }
  if(this.aeolian)return gridHeight(x,z,this.ex,this.ez,this.cacheVertex);
  // Adjacent feet, knees and Gaussian support points usually hit the same
  // displayed triangle pair. Retain its vertices until the mesh changes.
  let c=this.cell;
  if(!c||x<c.x0||x>=c.x1||z<c.z0||z>=c.z1){
   const i=cellAt(this.x,x),j=cellAt(this.z,z);
   c=this.cell??={};
   c.x0=this.x[i];c.x1=this.x[i+1];c.z0=this.z[j];c.z1=this.z[j+1];
   c.a=this.node(i,j);c.b=this.node(i+1,j);c.c=this.node(i,j+1);c.d=this.node(i+1,j+1);
  }
  const u=(x-c.x0)/(c.x1-c.x0),v=(z-c.z0)/(c.z1-c.z0);
  if(u+v<=1)return (1-u-v)*c.a+u*c.b+v*c.c;
  return (u+v-1)*c.d+(1-u)*c.c+(1-v)*c.b;
 }
}
