// Axis-aligned outdoor grids. Cell inventories and the three components
// of momentum live on four different, half-cell-offset control volumes.
const axes=['x','y','z'];
const {min,max}=Math;

export function sharedVolume(a,b){
 let volume=1;
 for(let i=0;i<3;i++){
  const axis=axes[i],lo=max(a[axis],b[axis]);
  const hi=min(a[axis]+a.grid.h*a.grid.shape[i],b[axis]+b.grid.h*b.grid.shape[i]);
  if(hi<=lo)return 0;
  volume*=hi-lo;
 }
 return volume;
}

// Intersect intervals in donor cell units, precomputing the stride
// offsets once per axis. Exterior faces own half a momentum cell.
function spans(from,to,a,face){
 const g=from.grid,q=to.grid,name=axes[a],step=q.h/g.h;
 const start=(to[name]-from[name])/g.h,offset=face*.5;
 const n=g.shape[a],m=q.shape[a];
 const rows=[];
 for(let j=0;j<m+face;j++){
  const left=max(0,j-offset),right=min(m,j+1-offset);
  const lo=start+left*step,hi=start+right*step;
  for(let i=max(0,Math.floor(lo+offset));i<n+face&&i-offset<hi;i++){
   const length=min(i+1-offset,hi,n)-max(i-offset,lo,0);
   if(length>1e-12)rows.push({src:(i-face)*g.stride[a],dst:(j-face)*q.stride[a],length:length/(right-left)});
  }
 }
 return rows;
}

// A pressure outlet can carry a wake. Inlets and walls stay prescribed.
function movingFaces(g,a){
 const active=new Uint8Array(g.p.length);
 for(const k of g.faces[a])active[k]=1;
 for(const side of g.sides)if(side.a===a&&side.outlet)active[side.face]=1;
 return active;
}

export function remapAir(from,to,carry){
 const g=from.grid,q=to.grid,src=g.index(0,0,0),dst=q.index(0,0,0);
 const center=axes.map((_,a)=>spans(from,to,a,0));
 const covered=carry&&new Float64Array(g.p.length);
 if(center.some(s=>!s.length))return covered;
 // Both grids use the same reference density. Average the perturbation
 // in the new wind frame, retaining the freshly solved background in
 // uncovered volume. A fixed wall takes the blocked normal impulse.
 const scale=(g.h/q.h)**3;
 for(let a=0;a<3;a++){
  const rows=center.slice();
  rows[a]=spans(from,to,a,1);
  const v=q.v[a],fresh=v.slice(),u=g.v[a],delta=q.wind[a]-g.wind[a];
  const source=movingFaces(g,a),target=movingFaces(q,a);
  for(const z of rows[2])for(const y of rows[1])for(const x of rows[0]){
   const i=src+z.src+y.src+x.src,j=dst+z.dst+y.dst+x.dst;
   if(source[i]&&target[j])
    v[j]+=(u[i]+delta-fresh[j])*(x.length*y.length*z.length*scale);
  }
 }
 // The old pressure impulse and multistep history refer to different
 // faces. Enforce the receiving boundary before the first sample.
 q.previousDt=0;q.p.fill(0);q.project(32);q.p.fill(0);
 if(carry)for(const z of center[2])for(const y of center[1])for(const x of center[0]){
  const i=src+z.src+y.src+x.src,j=dst+z.dst+y.dst+x.dst;
  if(!g.fluid[i]||!q.fluid[j])continue;
  // Close a fully covered donor to roundoff. A spurious remainder
  // would allocate a whole coarse air cell for a trace of heat.
  const left=1-covered[i],share=x.length*y.length*z.length;
  const f=left-share<1e-12 ? left : share;
  carry(i,j,f);covered[i]+=f;
 }
 return covered;
}
