import {Box3,Data3DTexture,LinearFilter,Matrix3,Matrix4,RedFormat,Vector3} from 'three';

// A fixed-size, world-aligned neighborhood. Reuse the sculpt bake so a
// Boolean opening remains open, including when it leaves the camera frustum.
const N=80,cell=.08,span=N*cell;
const index=(x,y,z)=>x+N*(y+N*z);
const unit=new Vector3(1,1,1);
export class BounceVolume{
 constructor(){
  this.data=new Uint8Array(N**3);
  this.texture=new Data3DTexture(this.data,N,N,N);
  this.texture.format=RedFormat;
  this.texture.minFilter=this.texture.magFilter=LinearFilter;
  this.origin=new Vector3();
  this.previous=[];this.patches=[];
 }
 dispose(){this.texture.dispose();}
 update(view){
  const anchor=view.firstPerson?view.camera.position:view.controls.target;
  const base=anchor.clone().round().subScalar(span/2);
  const entries=[];
  for(const record of view.bounceParts??[]){
   const {object,key,stamp}=record;
   if(!object.visible||!object.parent.visible)continue;
   const surface=stamp?null:view.surfaces.get(key);
   if(!stamp&&!surface?.positions.length)continue;
   object.updateWorldMatrix(true,false);
   const matrix=object.matrixWorld;
   const e=matrix.elements;
   const distance=(e[12]-anchor.x)**2+(e[13]-anchor.y)**2+(e[14]-anchor.z)**2;
   entries.push({record,surface,matrix,distance});
  }
  if(entries.length>32){entries.sort((a,b)=>a.distance-b.distance);entries.length=32;}
  if(base.equals(this.origin)&&this.previous.length===entries.length&&entries.every(({record,surface,matrix},i)=>{
   const old=this.previous[i];return old.record===record&&old.surface===surface&&old.matrix.equals(matrix);
  }))return;
  this.origin.copy(base);this.data.fill(0);this.patches.length=0;
  this.previous=entries.map(({record,surface,matrix})=>{
   if(record.stamp)this.solid(record.stamp,matrix);
   else this.sculpt(surface,matrix,view,record);
   return {record,surface,matrix:matrix.clone()};
  });
  // Bound secondary light tests even on finely painted, many-material assets.
  if(this.patches.length>96){
   this.patches.sort((a,b)=>b.area-a.area);
   this.patches.length=96;
  }
  this.texture.needsUpdate=true;
 }
 solid(stamp,matrix){
  const c=new Vector3(...stamp.position),r=new Vector3(...stamp.size);
  const bounds=new Box3(c.clone().sub(r),c.clone().add(r)).applyMatrix4(matrix);
  const lo=bounds.min.sub(this.origin).divideScalar(cell).floor().max(new Vector3());
  const hi=bounds.max.sub(this.origin).divideScalar(cell).ceil().min(unit.clone().multiplyScalar(N));
  const inv=new Matrix4().copy(matrix).invert(),p=new Vector3();
  // Conservative coverage for sheets thinner than a cell.
  const m=inv.elements;
  for(let i=0;i<3;i++)r.setComponent(i,Math.max(r.getComponent(i),cell*.52*Math.hypot(m[i],m[i+4],m[i+8])));
  for(let z=lo.z;z<hi.z;z++)for(let y=lo.y;y<hi.y;y++)for(let x=lo.x;x<hi.x;x++){
   p.set(x+.5,y+.5,z+.5).multiplyScalar(cell).add(this.origin).applyMatrix4(inv).sub(c).divide(r);
   if(stamp.shape==='box'?Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1:p.lengthSq()<=1)
    this.data[index(x,y,z)]=255;
  }
 }
 sculpt(s,matrix,view,record){
  const p=new Vector3(),n=new Vector3(),normal=new Matrix3().getNormalMatrix(matrix);
  const spacing=s.spacing*matrix.getMaxScaleOnAxis();
  const groups=new Map(),step=Math.max(1,Math.ceil(s.materials.length/12000));
  const radius=Math.min(2,Math.floor(.75*spacing*Math.sqrt(step)/cell));
  for(let i=0;i<s.materials.length;i+=step){
   const id=s.materials[i],m=view.library.materials[view.materialIndices.get(id)];
   if(!m||m.phase!=='solid'||m.opacity<.98||m.emission>0)continue;
   p.fromArray(s.positions,i*3).applyMatrix4(matrix).sub(this.origin).divideScalar(cell);
   const x=Math.floor(p.x),y=Math.floor(p.y),z=Math.floor(p.z);
   if(Math.min(x,y,z)<0||Math.max(x,y,z)>=N)continue;
   for(let k=Math.max(0,z-radius);k<=Math.min(N-1,z+radius);k++)
    for(let j=Math.max(0,y-radius);j<=Math.min(N-1,y+radius);j++)
     for(let a=Math.max(0,x-radius);a<=Math.min(N-1,x+radius);a++)this.data[index(a,j,k)]=255;
   if(record.simple)continue;
   n.fromArray(s.normals,i*3).applyNormalMatrix(normal);
   const axis=Math.abs(n.x)>Math.abs(n.y)?(Math.abs(n.x)>Math.abs(n.z)?0:2):(Math.abs(n.y)>Math.abs(n.z)?1:2);
   const key=id+':'+axis+':'+Math.sign(n.getComponent(axis))+':'+(x>>4)+':'+(y>>4)+':'+(z>>4);
   let g=groups.get(key);
   if(!g){g={normal:new Vector3(),center:new Vector3(),m,count:0,indices:[]};groups.set(key,g);}
   g.normal.add(n);g.center.add(p);g.count++;g.indices.push(i);
  }
  for(const g of groups.values()){
   const area=g.count*spacing*spacing*step;
   if(area<.008)continue;
   const axis=g.normal.normalize();
   // A mean can land in a hole. Pick a real surface crossing near it.
   const mean=g.center.multiplyScalar(cell/g.count).add(this.origin);
   const point=new Vector3();
   let best=Infinity;
   for(const i of g.indices){
    p.fromArray(s.positions,i*3).applyMatrix4(matrix);
    const d=p.distanceToSquared(mean);
    if(d<best){point.copy(p);best=d;}
   }
   this.patches.push({point,axis,area,material:g.m});
  }
 }
 // Reference segment check for donor illumination and numerical tests.
 blocked(a,b){
  const steps=Math.ceil(a.distanceTo(b)/cell*1.5),p=new Vector3();
  for(let i=3;i<=steps-3;i++){
   p.lerpVectors(a,b,i/steps).sub(this.origin).divideScalar(cell).floor();
   if(Math.min(p.x,p.y,p.z)<0||Math.max(p.x,p.y,p.z)>=N)continue;
   if(this.data[index(p.x,p.y,p.z)])return true;
  }
  return false;
 }
}
export const volumeWidth=span;
