// A turned blank with a closed radial cross section at each elevation.
// Tools have a real cutting profile. Coordinates on the bench run left to
// right around the shaft, and up. Never concatenate separately capped tiles.
const tau=Math.PI*2;
const unit=t=>Math.min(1,Math.max(0,t));
const smooth=t=>(t=unit(t),t*t*(3-2*t));
const mix=(a,b,t)=>a+(b-a)*t;

export class StoneLoft {
 constructor(around,rows){
  this.around=around;this.rows=rows;
  this.radii=new Float32Array(around*(rows+1));
 }
 // Retain a narrow circular arris at the joints. The original planes
 // bound the material remaining after the stone is carved.
 finish(depth,seed,pitch=1){
  const {around:n,rows:m,radii:r}=this;
  const edge=Math.cos(Math.PI/24),blank=[];
  // Separate the angular and vertical terms of the two long waves.
  const sin7=[],cos7=[],sin21=[],cos21=[];
  for(let i=0;i<n;i++){
   const a=tau*i/n;
   sin7[i]=.009*Math.sin(7*a+seed);cos7[i]=.009*Math.cos(7*a+seed);
   sin21[i]=.006*Math.sin(21*a+seed);cos21[i]=.006*Math.cos(21*a+seed);
   const q=i*24/n;
   blank[i]=edge/Math.cos(tau*(q-Math.round(q))/24);
  }
  // The cutter has a finite radius. Round tool changes in both
  // directions, with periodic neighbours across the closing meridian.
  const row=new Float32Array(n);
  for(let j=0;j<=m;j++){
   const at=j*n;
   for(let i=0;i<n;i++)row[i]=.56*r[at+i]+.22*(r[at+(i+1)%n]+r[at+(i+n-1)%n]);
   r.set(row,at);
  }
  row.set(r.subarray(0,n));
  for(let j=1;j<m;j++)for(let i=0;i<n;i++){
   const k=j*n+i,z=r[k];
   r[k]=.56*z+.22*(row[i]+r[k+n]);row[i]=z;
  }
  for(let j=0;j<=m;j++){
   const lip=smooth(1-Math.min(j,m-j)/Math.min(4/pitch,m*.23));
   const a=Math.cos(j*pitch*.074),b=Math.sin(j*pitch*.074),c=Math.cos(j*pitch*.14),d=Math.sin(j*pitch*.14);
   for(let i=0;i<n;i++){
    const k=j*n+i;
    const figure=unit((r[k]+.16)/1.16);
    // Small undulations of the stone bed persist across tool paths.
    const warp=sin7[i]*a+cos7[i]*b+sin21[i]*c-cos21[i]*d;
    r[k]=mix(Math.min(blank[i],1-depth*(1-figure+warp)),blank[i],lip);
   }
  }
  return this;
 }
 panel(center,span,bottom=-1,top=1){
  return new Bench(this,center*this.around,(bottom+top+2)*this.rows/4,
   span*this.around/2,(top-bottom)*this.rows/4);
 }
}

// Distance from each section to the cutting edge sets its bevel. Raised
// stock is combined by union. A recess removes stock down to its floor.
class Bench {
 constructor(loft,x,y,s,t){Object.assign(this,{loft,x,y,s,t});}
 inset(x,y,s,t=s){
  return new Bench(this.loft,this.x+this.s*x,this.y+this.t*y,this.s*s,this.t*t);
 }
 tool(x0,y0,x1,y1,h,bevel,distance,cut=false,dome=0){
  const {around:n,rows:m,radii:r}=this.loft;
  const a=this.x+this.s*x0,b=this.x+this.s*x1,c=this.y+this.t*y0,d=this.y+this.t*y1;
  const l=Math.ceil(Math.min(a,b)),end=Math.floor(Math.max(a,b));
  const start=Math.max(0,Math.ceil(Math.min(c,d))),top=Math.min(m,Math.floor(Math.max(c,d)));
  const width=Math.max(.62/Math.max(Math.abs(this.s),Math.abs(this.t)),bevel);
  const offset=((l%n)+n)%n,step=1/this.s,left=(l-this.x)*step;
  const bulge=cut?-dome:dome;
  for(let j=start;j<=top;j++){
   const y=(j-this.y)/this.t,limit=(j+1)*n;
   let k=j*n+offset;
   for(let i=l;i<=end;i++,k++){
    if(k===limit)k-=n;
    // A tool with a flat bottom cannot change stock already past it.
    if(!bulge&&(cut?r[k]<=h:r[k]>=h))continue;
    const u=distance(left+(i-l)*step,y);
    if(u<=0)continue;
    const z=bulge?h+bulge*Math.sqrt(u):h;
    const edge=u>=width?0:1-smooth(u/width);
    // Absolute levels keep adjacent strokes from digging twice.
    r[k]=cut?Math.min(r[k],z+edge*(1-z)):Math.max(r[k],z-edge*Math.max(.32,z));
   }
  }
 }
 oval(x,y,a,b,h,bevel=.038,cut=false,dome=0){
  const f=Math.min(a,b);
  this.tool(x-a,y-b,x+a,y+b,h,bevel,(u,v)=>f*(1-Math.sqrt(((u-x)/a)**2+((v-y)/b)**2)),cut,dome);
 }
 box(x,y,a,b,h,bevel=.028,cut=false,round=.018){
  this.tool(x-a,y-b,x+a,y+b,h,bevel,(u,v)=>{
   const p=Math.abs(u-x)-a+round,q=Math.abs(v-y)-b+round;
   return round-(p>0&&q>0?Math.sqrt(p*p+q*q):Math.max(p,q));
  },cut);
 }
 // Simple outline with a sloping arris, independent of winding.
 plate(path,h,bevel=.04,cut=false,dome=0){
  const xs=[],ys=[],edges=[];
  for(let k=0,k0=path.length-2;k<path.length;k0=k,k+=2){
   const x=path[k0],y=path[k0+1],dx=path[k]-x,dy=path[k+1]-y;
   xs.push(x);ys.push(y);
   if(dx||dy)edges.push([x,y,dx,dy,1/(dx*dx+dy*dy)]);
  }
  this.tool(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),h,bevel,(x,y)=>{
   let min=Infinity,inside=false;
   for(let k=0;k<edges.length;k++){
    const e=edges[k],a=x-e[0],b=y-e[1],dx=e[2],dy=e[3];
    const u=unit((a*dx+b*dy)*e[4]);
    min=Math.min(min,(a-u*dx)**2+(b-u*dy)**2);
    if((b>0)!==(b>dy)&&a<b*dx/dy)inside=!inside;
   }
   return inside?Math.sqrt(min):0;
  },cut,dome);
 }
 stroke(points,w,h,cut=false,end=w){
  const n=points.length-2;
  for(let j=0;j<n;j+=2){
   const x=points[j],y=points[j+1],u=points[j+2],v=points[j+3];
   const a=u-x,b=v-y,l=1/(a*a+b*b||1);
   const r=mix(w,end,j/n),t=mix(w,end,(j+2)/n),m=Math.max(r,t);
   this.tool(Math.min(x,u)-m,Math.min(y,v)-m,Math.max(x,u)+m,Math.max(y,v)+m,
    h,m*1.04,(p,q)=>{
     const f=unit(((p-x)*a+(q-y)*b)*l);
     return mix(r,t,f)-Math.sqrt((p-x-a*f)**2+(q-y-b*f)**2);
    },cut);
  }
 }
 curve(p,w,h,cut=false,end=w){
  // Bound the chord error by a quarter of a section from the two
  // control-polygon second differences. Short scores need few strokes.
  const bend=k=>Math.hypot(this.s*(p[k]-2*p[k+2]+p[k+4]),this.t*(p[k+1]-2*p[k+3]+p[k+5]));
  const n=Math.max(1,Math.ceil(Math.sqrt(3*Math.max(bend(0),bend(2)))));
  const line=[];
  for(let i=0;i<=n;i++){
   const t=i/n,a=1-t;
   for(let k=0;k<2;k++)line.push(a*a*a*p[k]+3*a*a*t*p[k+2]+3*a*t*t*p[k+4]+t*t*t*p[k+6]);
  }
  this.stroke(line,w,h,cut,end);
 }
 scroll(x,y,r,angle,hand,w,h){
  const line=[];
  for(let i=0;i<=35;i++){
   const t=i/35,a=angle+hand*7.56*t,l=r*(1-.91*t);
   line.push(x+l*Math.cos(a),y+l*Math.sin(a));
  }
  this.stroke(line,w,h,false,.74*w);
 }
 stud(x,y,r,h){
  this.oval(x,y,r,r,h,.028);
  this.oval(x,y,r*.61,r*.61,h-.33,.024,true,.35);
 }
}
