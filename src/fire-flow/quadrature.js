// Adaptive samples for the volume integral only. Follow pockets of reacting
// gas between frames. They subdivide the optical weight of a cell, never
// create fuel, radiance, opacity or a separate velocity for the flame.
export class PlumeSamples{
 constructor(g){
  this.markers=[];this.remainder=0;this.seed=14;
  this.count=new Uint16Array(g.p.length);this.head=new Int32Array(g.p.length).fill(-1);
 }
 random(){
  this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
  return this.seed/4294967296;
 }
 step({grid:g,power},dt){
  const {markers,count,head}=this;
  const [nx,ny,nz]=g.shape,[,row,layer]=g.stride;
  count.fill(0);head.fill(-1);
  let end=0;
  const store=(m,k)=>{
   m.next=head[k];head[k]=end;count[k]++;markers[end++]=m;
  };
  const v={};
  for(const m of markers){
   m.age+=dt;
   if(m.age>1.25)continue;
   g.sample(m.x,m.y,m.z,v);
   // Limit each trip to half a cell so a sample cannot pass through
   // a thin obstacle. Remove quadrature points that hit a boundary.
   const n=Math.ceil(2*dt/g.h*Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z)))||1;
   let k;
   for(let j=0;j<n;j++){
    if(j)g.sample(m.x,m.y,m.z,v);
    m.x+=v.x*dt/(n*g.h);m.y+=v.y*dt/(n*g.h);m.z+=v.z*dt/(n*g.h);
    if(m.x<0||m.x>=nx||m.y<0||m.y>=ny||m.z<0||m.z>=nz){k=-1;break;}
    k=g.index(m.x|0,m.y|0,m.z|0);
    if(!g.fluid[k])break;
   }
   if(g.fluid[k])store(m,k);
  }
  markers.length=end;
  for(const k of g.cells){
   this.remainder+=power[k]*dt/18;
   while(this.remainder>=1){
    this.remainder--;
    if(end<5200)store({age:0,x:k%row-1+this.random(),y:Math.floor(k/row)%(ny+2)-1+this.random(),
     z:Math.floor(k/layer)-1+this.random()},k);
   }
  }
 }
}
