import {fileURLToPath} from 'node:url';
import {CELL,key} from '../../src/asset-studio/island-shore/hydraulic-grid.js';
import {shelfSurface,spillLevels} from '../../src/asset-studio/island-shore/shelf-flow.js';
import {shelfFixture} from './shelf-pressure.mjs';

// Widest axis-aligned square that can leave the basin at this stage.
// Each placement moves one grid edge. The path can bend and the
// clearance is measured in samples.
export function clearance(bed,nx,x,z,level){
 const nz=bed.length/nx,span=new Int32Array(bed.length);
 for(let k=0;k<bed.length;k++){
  if(bed[k]>=level)continue;
  // Largest wet square with its positive corner at k.
  span[k]=k<nx||k%nx===0?1:1+Math.min(span[k-1],span[k-nx],span[k-nx-1]);
 }
 const queue=new Int32Array(bed.length),seen=new Uint8Array(bed.length);
 const steps=[-1,1,-nx,nx];
 function open(side){
  seen.fill(0);
  let count=0;
  function add(k){
   if(!seen[k]&&span[k]>=side){seen[k]=1;queue[count++]=k;}
  }
  // Every possible starting footprint must contain the same sample.
  for(let j=z;j<Math.min(z+side,nz);j++)
   for(let i=x;i<Math.min(x+side,nx);i++)add(j*nx+i);
  for(let n=0;n<count;n++){
   const k=queue[n],i=k%nx,j=Math.floor(k/nx);
   if(i===side-1||j===side-1||i===nx-1||j===nz-1)return true;
   for(const s of steps)add(k+s);
  }
  return false;
 }
 let lo=0,hi=Math.min(nx,nz)+1;
 while(hi-lo>1){
  const mid=(lo+hi)>>1;
  if(open(mid))lo=mid;else hi=mid;
 }
 return lo;
}

// Keep both the outer perimeter and the start in world coordinates.
// Re-evaluating the planes matters. Interpolation cannot find a missed cut.
export function survey(fixture,subdivisions,levels){
 if(!Number.isInteger(subdivisions)||subdivisions<1)throw new RangeError('Expected a positive subdivision count');
 const {tile,rock,bed,patch,largest}=fixture;
 const field=[...patch.values()],pitch=CELL/subdivisions;
 const extent=axis=>{
  const coords=field.map(c=>Math.round(c[axis]/CELL)*subdivisions);
  return [Math.min(...coords),Math.max(...coords)];
 };
 const [x0,x1]=extent('x'),[z0,z1]=extent('z'),nx=x1-x0+1;
 const heights=new Float64Array(nx*(z1-z0+1));
 const cells=shelfSurface(tile,rock,pitch);
 for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
  const k=key(i,j);
  const h=Math.max(cells.get(k)?.h??-Infinity,bed(i*pitch,j*pitch));
  heights[i-x0+(j-z0)*nx]=h;
  cells.set(k,{k,bed:h});
 }
 const mean=axis=>largest.reduce((v,c)=>v+c[axis],0)/largest.length;
 const mx=mean('x'),mz=mean('z'),d=c=>(c.x-mx)**2+(c.z-mz)**2;
 const source=largest.reduce((a,b)=>d(a)<d(b)?a:b);
 const i=Math.round(source.x/CELL)*subdivisions,j=Math.round(source.z/CELL)*subdivisions;
 spillLevels(cells);
 const sill=cells.get(key(i,j)).sill;
 const widths=levels.map(level=>pitch*clearance(heights,nx,i-x0,j-z0,level));
 return {pitch,sill,source:[source.x,source.z],widths};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const fixture=shelfFixture(),levels=[.365,.38,.395,.41,.46,.54];
 console.log('Exterior stages (m)',levels);
 for(const n of [1,2,4,8])console.log(survey(fixture,n,levels));
}
