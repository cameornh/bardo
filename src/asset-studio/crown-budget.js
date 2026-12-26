import {crownHierarchy} from './crown-hierarchy.js';
import {growthOnDay} from './coastal-phenology.js';
import * as T from 'three';
import {gaussianBudget,prepareCrownCuts,reduceGaussians,spatialOrder} from './gaussian-budget.js';

// Convert the actual ribbon strokes, including seasonal and material channels.
// Templates are shared by all plants of a variant. No world positions are cached.
export function crownSource(g,seasonal=false,compact=false){
 const a=g.attributes,rows=[];
 for(let i=0;i<a.position.count;i+=4){
  const A=new T.Vector3().fromBufferAttribute(a.along,i);
  const B=new T.Vector3().fromBufferAttribute(a.sideways,i);
  const C=new T.Vector3().crossVectors(A,B).setLength(B.length()*a.foliageOptics.getZ(i));
  rows.push({part:a.skin.getW(i),cx:a.position.getX(i),cy:a.position.getY(i),cz:a.position.getZ(i),
   ax:A.x,ay:A.y,az:A.z,bx:B.x,by:B.y,bz:B.z,nx:C.x,ny:C.y,nz:C.z,
   r:a.tint.getX(i),g:a.tint.getY(i),b:a.tint.getZ(i),rough:a.foliageOptics.getY(i),
   age:a.tint.itemSize===4?a.tint.getW(i):0,trans:a.foliageOptics.getX(i),season:a.foliageOptics.getW(i),density:1,soft:0});
  if(seasonal||compact)rows[rows.length-1].hinge=a.leafRoot?.getW(i)??-1;
 }
 if(!seasonal)return prepare(rows,compact);
 // A date window is categorical. A fruit and a leaf cannot share a
 // representative, even when both project onto the same pixel.
 const groups=new Map();
 for(const e of rows){
  if(!groups.has(e.season))groups.set(e.season,[]);
  groups.get(e.season).push(e);
 }
 const layers=Array.from(groups.values(),group=>prepare(group,compact));
 return {layers,count:rows.length};
}

// Fit each moving fragment independently. A reduced Gaussian must never
// straddle a cut. Leave the shared, uncut template untouched.
export function survivingCrown(source,owner){
 const layers=[];
 let count=0;
 for(const layer of source.layers){
  const groups=new Map();
  for(const row of layer){
   const part=owner(row.part,row.hinge);
   if(part==null)continue;
   if(!groups.has(part))groups.set(part,[]);
   groups.get(part).push(part===row.part?row:{...row,part});
   count++;
  }
  for(const rows of groups.values())layers.push(prepare(rows,layer.compact));
 }
 return {layers,count};
}

function prepare(rows,compact){
 const plan=compact&&rows.length>1?crownHierarchy(rows):null;
 const source=plan?plan.ordered:spatialOrder(rows);
 source.compact=compact;
 source.nodes=new Map();
 source.cuts=new Map();
 // When strokes overlap, the same covariance can represent a dense crown
 // or a few very thin blades. Compare their ink areas at a common footprint.
 const area=lobes=>lobes.reduce((sum,e)=>sum+
  Math.hypot(e.ax,e.ay,e.az)*Math.hypot(e.bx,e.by,e.bz),0);
 const measureWidth=reference=>{
  const ratio=area(source)/Math.max(1e-10,area(reference));
  return Math.max(.5,Math.min(1.36,.7*ratio+.10));
 };
 if(plan)prepareCrownCuts(source,plan.splits,measureWidth);
 else{
  const reference=[];
  reduceGaussians(source,Math.min(source.length,37),reference);
  source.widthGain=measureWidth(reference);
 }
 return source;
}

// The shader still animates emergence and senescence continuously. Only
// omit layers guaranteed to be invisible throughout this calendar day.
export function crownCut(source,pixels,reach,day,x,z){
 if(source.layers){
  if(source.layers.length===1&&!source.layers[0][0].season)return crownCut(source.layers[0],pixels,reach);
  let length=0;
  const layers=[];
  for(const group of source.layers){
   const code=group[0].season;
   if(code&&day!==undefined&&!growthOnDay(code,day,x,z)&&!growthOnDay(code,day+1,x,z))continue;
   const cut=crownCut(group,pixels*Math.sqrt(group.length/source.count),reach);
   length+=cut.length;
   layers.push(cut);
  }
  return {layers,length};
 }
 const count=source.length;
 // Area sets the sample budget. The final smooth contraction lets a single
 // crown hand off to its mixed stand before the tile stops being resident.
 const tail=Math.max(0,Math.min(1,(.86-reach)/.38));
 // Share tiny fractional cuts between neighbours. Bound the cache to the
 // cheap end of the hierarchy so large close-up crowns cannot pin memory.
 const target=gaussianBudget(count,1+.37*pixels*tail*Math.sqrt(3-2*tail));
 const budget=target<32?Math.round(target*16)/16:target;
 if(source.cuts.has(budget))return source.cuts.get(budget);
 if(budget===count)return source;
 const cut=[];
 reduceGaussians(source,budget,cut,false,0,count,source.compact);
 // Ease the correction out as we approach the original samples.
 cut.widthGain=1+(source.widthGain-1)*(1-budget/count);
 if(budget<32)source.cuts.set(budget,cut);
 return cut;
}

// One actual GPU instance per surviving lobe, without padding every crown to
// the maximum visible count. Site attributes still follow the original pose.
export function writeCrownCuts(g,rows){
 const count=rows.length;
 if(!g.attributes.skin.isInstancedBufferAttribute||g.attributes.skin.count<count){
  const cap=2**Math.ceil(Math.log2(Math.max(count,16)));
  for(const [key,n] of [['leafRoot',4],['along',3],['sideways',3],['tint',4],['foliageOptics',4],['skin',4]])
   g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(cap*n),n));
  delete g._maxInstanceCount;
 }
 const a=g.attributes;
 let j=0;
 while(j<count){
  // The hierarchy inherits the dominant stroke's part. Pose slots are
  // per site, never cached on the shared template. Zero means rest pose.
  const batch=rows[j]._cut,base=rows[j]._windBase;
  const sign=rows[j]._worldPose?-1:1;
  rows[j]._cut=undefined;
  for(const cut of batch.layers??[batch]){
   const gain=cut.nodes?1:cut.widthGain;
   for(const e of cut){
    a.leafRoot.setXYZW(j,e.cx,e.cy,e.cz,base!=null&&e.fromPart!=null?base+e.fromPart:-1);
    a.along.setXYZ(j,e.ax,e.ay,e.az);
    a.sideways.setXYZ(j,e.bx*gain,e.by*gain,e.bz*gain);
    a.tint.setXYZW(j,e.r,e.g,e.b,e.age);
    const ratio=Math.sqrt((e.nx*e.nx+e.ny*e.ny+e.nz*e.nz)/Math.max(1e-10,e.bx*e.bx+e.by*e.by+e.bz*e.bz));
    a.foliageOptics.setXYZW(j,e.trans,e.rough,Math.min(1,ratio),e.season);
    a.skin.setXYZW(j,e.density,e.soft,base==null?0:sign*(1+base+e.part),-1-(e.fromWeight??0));
    j++;
   }
  }
 }
 for(const key of ['leafRoot','along','sideways','tint','foliageOptics','skin']){
  const attr=a[key];attr.clearUpdateRanges();attr.addUpdateRange(0,count*attr.itemSize);attr.needsUpdate=true;
 }
}
