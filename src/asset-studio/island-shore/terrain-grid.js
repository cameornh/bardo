import {BufferGeometry,Float32BufferAttribute} from 'three';

// Nested, world-aligned triangulations. Each ring starts exactly where the
// previous one ends. Origin and spacing are binary fractions, even below zero.
export const PITCH=.046875,RADIUS=32,LEVELS=14;
const R=RADIUS,outer=PITCH*2**(LEVELS-1);
const smooth=t=>t<0?0:t>1?1:t*t*(3-2*t);
const start=R-11,end=R-3;

export function islandGrid(){
 const positions=[],steps=[],indices=[],rings=[];
 for(let level=0;level<LEVELS;level++){
  const s=PITCH*2**level,n=2*R+2,offset=positions.length/3;
  // One redundant row per axis lets the outer edge align to the next
  // lattice at either parity, without rebuilding an index buffer on travel.
  for(let j=-R-1;j<=R;j++)for(let i=-R-1;i<=R;i++){
   positions.push(i*s,0,j*s);steps.push(s,s);
   if(i===R||j===R||level&&i>=-R/2&&i<R/2&&j>=-R/2&&j<R/2)continue;
   const k=offset+(j+R+1)*n+i+R+1;
   indices.push(k,k+n,k+1,k+1,k+n,k+n+1);
  }
  rings.push({extent:(R-2)*s,count:indices.length});
 }
 const grid=new BufferGeometry();
 grid.setAttribute('position',new Float32BufferAttribute(positions,3));
 grid.setAttribute('gridStep',new Float32BufferAttribute(steps,2));
 grid.setIndex(indices);
 grid.userData.rings=rings;
 return grid;
}

// Same vertex coordinates as islandGridPoint. Collapse the hanging midpoint
// on each outside edge towards the end on its side of the coarse diagonal.
export function gridPoint(x,z,s,ex,ez){
 const cx=2*Math.floor(ex/(2*s)),cz=2*Math.floor(ez/(2*s));
 let i=Math.max(cx-R,Math.min(cx+R,Math.floor(ex/s)+x));
 let j=Math.max(cz-R,Math.min(cz+R,Math.floor(ez/s)+z));
 if(s>=outer)return [i*s,j*s];
 if(Math.abs(i-cx)===R)j+=Math.sign(i-cx)*(j&1);
 if(Math.abs(j-cz)===R)i+=Math.sign(j-cz)*(i&1);
 return [i*s,j*s];
}

// Odd vertices lie at the midpoint of one parent edge, including the
// upper-left / lower-right diagonal. Blend heights, never slide a sample.
export function gridVertex(x,z,s,ex,ez,sample){
 const fine=sample(x,z);
 const d=Math.max(Math.abs(x-ex),Math.abs(z-ez))/s;
 if(d<=start||s>=outer)return fine;
 const dx=(Math.round(x/s)&1)*s,dz=-(Math.round(z/s)&1)*s;
 if(!dx&&!dz)return fine;
 const parent=.5*(sample(x-dx,z-dz)+sample(x+dx,z+dz));
 return fine+(parent-fine)*smooth((d-start)/(end-start));
}

export function gridLevel(x,z,ex,ez){
 let s=PITCH;
 for(let l=1;l<LEVELS;l++){
  const w=2*s;
  if(Math.max(Math.abs(x-Math.floor(ex/w)*w),Math.abs(z-Math.floor(ez/w)*w))<=R*s)break;
  s=w;
 }
 return s;
}

export function gridHeight(x,z,ex,ez,vertex){
 const s=gridLevel(x,z,ex,ez),i=Math.floor(x/s),j=Math.floor(z/s),u=x/s-i,v=z/s-j;
 const a=vertex(i+1,j,s),b=vertex(i,j+1,s);
 if(u+v<=1)return (1-u-v)*vertex(i,j,s)+u*a+v*b;
 return (u+v-1)*vertex(i+1,j+1,s)+(1-v)*a+(1-u)*b;
}

export const gridVertexGLSL=`
 vec2 islandGridPoint(vec2 offset,float s,vec2 eye){
  vec2 center=2.*floor(eye/(2.*s));
  vec2 p=clamp(floor(eye/s)+offset/s,center-${R}.,center+${R}.);
  if(s>=${outer.toFixed(1)})return p*s;
  if(abs(p.x-center.x)==${R}.)p.y+=sign(p.x-center.x)*mod(p.y,2.);
  if(abs(p.y-center.y)==${R}.)p.x+=sign(p.y-center.y)*mod(p.x,2.);
  return p*s;
 }
 vec3 islandParent(vec2 p,float s,vec2 eye){
  vec2 d=abs(p-eye)/s;
  float t=smoothstep(${start}.,${end}.,max(d.x,d.y));
  vec2 delta=mod(p/s,2.)*vec2(s,-s);
  if(s>=${outer.toFixed(1)}||dot(delta,delta)==0.)t=0.;
  return vec3(delta,t);
 }
`;

export const gridContactGLSL=`
 float islandTriangle(vec2 p,vec2 eye){
  float s=${PITCH};
  for(int l=1;l<${LEVELS};l++){
   vec2 d=abs(p-floor(eye/(2.*s))*(2.*s));
   if(max(d.x,d.y)<=${R}.*s)break;
   s*=2.;
  }
  vec2 q=floor(p/s)*s,f=fract(p/s);
  float a=islandVertex(q+vec2(s,0.),s),b=islandVertex(q+vec2(0.,s),s);
  if(f.x+f.y<=1.)return (1.-f.x-f.y)*islandVertex(q,s)+f.x*a+f.y*b;
  return (f.x+f.y-1.)*islandVertex(q+s,s)+(1.-f.y)*a+(1.-f.x)*b;
 }
`;
