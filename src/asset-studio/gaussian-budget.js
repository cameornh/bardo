import {waterScale} from './coastal-water-column.js';
import {eigenSymmetric3} from './coastal-lod.js';

// Work in projected pixels. A fractional budget splits one node gradually
// while the other branches reuse their previous representatives.
export function pixelScale(view,camera){
 const height=view.uniforms?.viewport?.value?.y??600;
 return .5*height*(camera.projectionMatrix?.elements[5]??2.25)*Math.sqrt(view.beachDetail.distance/40);
}
export function gaussianBudget(count,pixels){
 if(count<2)return count;
 const resolved=Math.max(0,pixels-1);
 return Math.min(count,1+.13*resolved*resolved);
}

// The benthos shader reconstructs the holdfast from centre minus offset.
// Rebase every cluster and fractional split onto the original holdfast.
function rebase(out,source){
 if(source.benthic){
  const [x,y,z,trait]=source.benthic;
  out.benthic=[x+out.cx-source.cx,y+out.cy-source.cy,z+out.cz-source.cz,trait];
 }
 if(source.deposit){
  const sx=source.anchor?.slopeX??0,sz=source.anchor?.slopeZ??0;
  const gap=source.deposit[3]-(out.cy-source.cy)+sx*(out.cx-source.cx)+sz*(out.cz-source.cz);
  out.deposit=[out.ay-sx*out.ax-sz*out.az,out.by-sx*out.bx-sz*out.bz,
   out.ny-sx*out.nx-sz*out.nz,Math.max(-3,Math.min(-1,gap))];
 }
}

function moments(rows,lo,hi,animal,compact){
 const key=(lo*(rows.length+1)+hi)*(compact?-1:1);
 if(rows.nodes?.has(key))return rows.nodes.get(key);
 let mass=0,x=0,y=0,z=0,xx=0,xy=0,xz=0,yy=0,yz=0,zz=0,r=0,g=0,b=0,rough=0;
 let dominant=rows[lo],largest=0,trans=0;
 for(let i=lo;i<hi;i++){
  const e=rows[i],a=e.ax,d=e.ay,h=e.az;
  const u=animal?e.sx:e.bx,v=animal?e.sy:e.by,w=animal?e.sz:e.bz;
  let l=e.nx,m=e.ny,n=e.nz;
  const aa=a*a+d*d+h*h,bb=u*u+v*v+w*w;
  if(animal||l===undefined){
   l=d*w-h*v;m=h*u-a*w;n=a*v-d*u;
   const k=(e.thirdRatio??1)*Math.sqrt(bb/Math.max(1e-24,l*l+m*m+n*n));
   l*=k;m*=k;n*=k;
  }
  const weight=Math.max(1e-10,Math.sqrt(aa*bb+(aa+bb)*(l*l+m*m+n*n))*(e.density??1));
  if(weight>largest){largest=weight;dominant=e;}
  if(rows.nodes)trans+=(e.trans??0)*weight;
  mass+=weight;
  const t=weight/mass,dx=e.cx-x,dy=e.cy-y,dz=e.cz-z;
  x+=dx*t;y+=dy*t;z+=dz*t;
  // Parallel-axis theorem. Keep second moments centred for large world coordinates.
  const k=weight*(1-t);
  xx+=weight*(a*a+u*u+l*l)+k*dx*dx;xy+=weight*(a*d+u*v+l*m)+k*dx*dy;
  xz+=weight*(a*h+u*w+l*n)+k*dx*dz;yy+=weight*(d*d+v*v+m*m)+k*dy*dy;
  yz+=weight*(d*h+v*w+m*n)+k*dy*dz;zz+=weight*(h*h+w*w+n*n)+k*dz*dz;
  r+=e.r*weight;g+=e.g*weight;b+=e.b*weight;rough+=(e.rough??.5)*weight;
 }
 const {vectors:[A,B,C],values}=eigenSymmetric3(xx/mass,xy/mass,xz/mass,yy/mass,yz/mass,zz/mass);
 const p=Math.sqrt(values[0]),width=Math.sqrt(values[1]),thickness=Math.sqrt(values[2]);
 // A merged cluster includes the empty space between its source strokes.
 // Keep its principal axis. Concentrate optical depth onto a narrower
 // cross-section, with a smaller correction for already opaque solids.
 const permeable=animal?dominant.soft>=.42:dominant.maxRange<0||dominant.opacity<.999;
 const slenderness=1-width/p;
 const area=Math.sqrt(values[0]*values[1]+(values[0]+values[1])*values[2]);
 const crown=rows.nodes&&dominant.density!==undefined;
 const shrinkLimit=dominant.density===undefined ? .16*slenderness : .12*(1+.4*slenderness);
 const unfilled=crown ? Math.max(0,1-mass/(1.35*area)) : 0;
 const squeeze=compact&&!permeable ? shrinkLimit+.24*unfilled : 0;
 const q=width*(1-squeeze),s=thickness*(1-squeeze);
 const gain=squeeze?area/Math.sqrt(p*p*q*q+(p*p+q*q)*s*s):1;
 const out={...dominant,cx:x,cy:y,cz:z,ax:p*A[0],ay:p*A[1],az:p*A[2],nx:s*C[0],ny:s*C[1],nz:s*C[2],
  r:r/mass,g:g/mass,b:b/mass,rough:rough/mass,boundR:p+q+s};
 if(animal){
  out.nx=out.ny=out.nz=undefined;
  out.sx=q*B[0];out.sy=q*B[1];out.sz=q*B[2];out.thirdRatio=s/q;
  out.density=Math.min(1.3,mass/area)*gain;
  out.trunk=out.bend=out.plumage=out.retro=out.mate=out.skin=out.veil=undefined;
 }else{
  out.bx=q*B[0];out.by=q*B[1];out.bz=q*B[2];
  rebase(out,dominant);
 }
 if(rows.nodes){
  if(rows[lo].density!==undefined){
   // Several opaque blades in one footprint share a saturating coverage
   // kernel. Area compensation alone still leaves the merged blade pale.
   const crownGain=squeeze ? gain/(1-shrinkLimit)**5 : 1;
   out.density=Math.max(.065,Math.min(1.15,mass/(1.35*area)))*crownGain;
   out.soft=.52*(1-squeeze);
   out.trans=trans/mass;
   out.season=dominant.season??0;
  }
  rows.nodes.set(key,out);
 }
 return out;
}

// Axis signs are interchangeable for ellipsoids. Choose the nearer sign
// before morphing, so an eigenvector reversal cannot collapse an axis.
function morph(parent,child,t,animal,emerging){
 const out={...child};
 for(const key of ['cx','cy','cz','r','g','b','rough'])out[key]=parent[key]+((child[key]??parent[key])-parent[key])*t;
 for(const prefix of animal?['a','s']:['a','b','n']){
  const x=prefix+'x',y=prefix+'y',z=prefix+'z';
  if(child[x]===undefined)continue;
  const sign=parent[x]*child[x]+parent[y]*child[y]+parent[z]*child[z]<0?-1:1;
  const k=emerging?0:sign*(1-t);
  out[x]=k*parent[x]+t*child[x];out[y]=k*parent[y]+t*child[y];out[z]=k*parent[z]+t*child[z];
 }
 if(!animal)rebase(out,child);
 if(!animal&&parent.soft!==undefined&&child.soft!==undefined){
  // A splitting crown can change its representative stem. Ease the
  // deformation along with the spatial moments at that boundary.
  if(child.part!=null&&parent.part!==child.part&&!emerging){
   out.fromPart=parent.part;out.fromWeight=1-t;
  }
  out.soft=parent.soft+(child.soft-parent.soft)*t;
  out.density=parent.density+(child.density-parent.density)*t;
 }
 if(animal){
  out.thirdRatio=parent.thirdRatio+(child.thirdRatio-parent.thirdRatio)*t;
  out.density=(emerging?0:(1-t)*parent.density)+t*child.density;
 }
 return out;
}

// Stable bisection of spatially ordered strokes. Animated rows retain their
// anatomical emission order, so flapping or turning cannot reshuffle a cut.
export function reduceGaussians(rows,budget,out,animal=false,lo=0,hi=rows.length,compact=false){
 appendCut(rows,budget,out,animal,lo,hi,compact,true);
}
function appendCut(rows,budget,out,animal,lo,hi,compact,wholeObject){
 const count=hi-lo;
 if(count<=1||budget>=count){for(let i=lo;i<hi;i++)out.push(rows[i]);return;}
 const mid=lo+Math.ceil(count/2);
 if(budget<2){
  const root=moments(rows,lo,hi,animal,compact&&!wholeObject);
  if(budget<=1.001){out.push(root);return;}
  const t=(budget-1)**2*(5-2*budget);
  const a=mid===lo+1?rows[lo]:moments(rows,lo,mid,animal,compact);
  const b=hi===mid+1?rows[mid]:moments(rows,mid,hi,animal,compact);
  out.push(morph(root,a,t,animal,false),morph(root,b,t,animal,true));
  return;
 }
 // Alternate which subtree gets the next fractional split.
 const right=Math.floor(budget/2);
 const l=Math.min(right+1,budget-right);
 appendCut(rows,l,out,animal,lo,mid,compact,false);
 appendCut(rows,budget-l,out,animal,mid,hi,compact,false);
}

// Estimate the full extent from centres and widths. Using the whole group
// prevents an object's small extremities from disappearing independently.
function budgetFor(rows,start,end,eye,scale,water,offset){
 let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
 for(let i=start;i<end;i++){
  const e=rows[i];
  const rx=Math.sqrt(e.ax**2+(e.sx??e.bx)**2+(e.skin?0:(e.nx??0)**2));
  const ry=Math.sqrt(e.ay**2+(e.sy??e.by)**2+(e.skin?0:(e.ny??0)**2));
  const rz=Math.sqrt(e.az**2+(e.sz??e.bz)**2+(e.skin?0:(e.nz??0)**2));
  x0=Math.min(x0,e.cx-rx);x1=Math.max(x1,e.cx+rx);
  y0=Math.min(y0,e.cy-ry);y1=Math.max(y1,e.cy+ry);
  z0=Math.min(z0,e.cz-rz);z1=Math.max(z1,e.cz+rz);
 }
 const diameter=Math.max(x1-x0,y1-y0,z1-z0);
 if(offset?.rotation){
  x0+=offset.dx;x1+=offset.dx;y0+=offset.dy;y1+=offset.dy;z0+=offset.dz;z1+=offset.dz;
 }
 const d=Math.hypot(eye.x-(x0+x1)*.5,eye.y-(y0+y1)*.5,eye.z-(z0+z1)*.5);
 const x=x1-x0,y=y1-y0,z=z1-z0;
 let span=Math.sqrt((x*y+y*z+z*x)/3);
 // Collapse the remaining detail before a streamed object's final opacity fade.
 // Very long pieces of timber can still span many pixels at the tile boundary.
 const range=Math.abs(rows[start].maxRange??Infinity);
 if(d>range*.52){
  const t=Math.max(0,(range*.93-d)/(.41*range));
  span*=t*t*(3-2*t);
 }
 const nearest=Math.max(.001,d-.5*diameter);
 return gaussianBudget(end-start,span*scale*waterScale(water,nearest,y1)/nearest);
}

export function reduceActors(rows,owners,eye,scale,out,water,compact=false){
 out.length=0;
 for(let i=0;i<rows.length;){
  let j=i+1;
  const a=owners[i],soft=rows[i].soft>=.42;
  if(a)while(j<rows.length&&owners[j]===a&&(rows[j].soft>=.42)===soft)j++;
  if(rows[i].skin||rows[i].coquina||rows[i].fish||rows[i].terrapin||rows[i].bird||rows[i].mouse||rows[i].aggregate){for(let k=i;k<j;k++)out.push(rows[k]);}
  else if(j-i===1)out.push(rows[i]);
  else reduceGaussians(rows,budgetFor(rows,i,j,eye,scale,water),out,true,i,j,compact);
  i=j;
 }
 return out;
}

export function reduceProps(rows,eye,scale,moving=false,water,compact=false){
 const out=[];
 for(let i=0;i<rows.length;){
  const first=moving?rows[i].source:rows[i];
  const root=first.grassRoot??first.anchor;
  let j=i+1;
  if(root)while(j<rows.length){
   const e=moving?rows[j].source:rows[j];
   if((e.grassRoot??e.anchor)!==root||e.ecoKind!==first.ecoKind||
      e.benthic?.[3]!==first.benthic?.[3])break;
   j++;
  }
  if(j===i+1){out.push(rows[i]);i=j;continue;}
  if(moving){
   const source=[];
   for(let k=i;k<j;k++)source.push(rows[k].source);
   const reduced=[];
   reduceGaussians(source,budgetFor(source,0,source.length,eye,scale,water,rows[i].load?.pose),reduced,false,0,source.length,compact);
   for(const e of reduced)out.push(e.movingPart?.source===e?e.movingPart:
    {load:rows[i].load,source:e,proxy:true,rotated:new Float64Array(12)});
  }else reduceGaussians(rows,budgetFor(rows,i,j,eye,scale,water),out,false,i,j,compact);
  i=j;
 }
 return out;
}

// Sort once in local space. A median cut along the longest dimension keeps
// each child spatially compact without species-specific labels or variants.
export function spatialOrder(rows){
 if(rows.length<3)return rows;
 let axis,span=-1;
 for(const key of ['cx','cy','cz']){
  let lo=Infinity,hi=-Infinity;
  for(const e of rows){lo=Math.min(lo,e[key]);hi=Math.max(hi,e[key]);}
  if(hi-lo>span){span=hi-lo;axis=key;}
 }
 rows.sort((a,b)=>a[axis]-b[axis]);
 const mid=Math.ceil(rows.length/2);
 return spatialOrder(rows.slice(0,mid)).concat(spatialOrder(rows.slice(mid)));
}
