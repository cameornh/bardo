import {Quaternion,Vector3} from 'three';
import {materialDisplay} from '../../experiments/rod-material-display.js';
import {cordSurface} from '../../experiments/construction/cord-surface.js';
import {studioSurfaceLighting} from '../view.js';

const z=new Vector3(0,0,1),axis=new Vector3(),prev=new Vector3();
const rotation=new Quaternion();

export class CordView{
 constructor(view){
  this.view=view;this.displays=new Map();
 }
 update(cordage){
  if(this.source!==cordage){this.dispose();this.source=cordage;}
  if(!cordage)return;
  for(const c of cordage.cords){
   const {camera,uniforms,scene}=this.view;
   let d=this.displays.get(c);
   const near=c.p[0].distanceToSquared(camera.position)<(26+c.length)**2;
   if(d)d.mesh.visible=near;
   if(!near||d?.revision===c.revision)continue;
   if(!d){
    const display=materialDisplay(camera,{uniforms,lighting:studioSurfaceLighting});
    const mesh=display.scene.children[0];
    scene.add(mesh);
    d={mesh,display,edges:[],p:[],arc:[0]};
    this.displays.set(c,d);
   }
   const {p,arc,edges}=d;
   p.length=0;
   // Wound paths run from each tail to its exit on the standing part.
   p.push(...(c.wrap[0]?.path??[c.p[0]]));
   for(let i=1;i<c.p.length-1;i++)p.push(c.p[i]);
   if(c.wrap[1])for(let i=c.wrap[1].path.length-1;i>=0;i--)p.push(c.wrap[1].path[i]);
   else p.push(c.p.at(-1));
   arc.length=p.length;edges.length=p.length-1;
   for(let i=0;i<edges.length;i++){
    const e=edges[i]??={frame:new Quaternion(),r:c.r};
    e.len=axis.subVectors(p[i+1],p[i]).length();
    if(e.len<1e-7)axis.copy(i?prev:z);else axis.divideScalar(e.len);
    if(i)e.frame.copy(edges[i-1].frame).premultiply(rotation.setFromUnitVectors(prev,axis));
    else e.frame.setFromUnitVectors(z,axis);
    prev.copy(axis);arc[i+1]=arc[i]+e.len;
   }
   cordSurface(d.display,d,true);
   d.revision=c.revision;
  }
 }
 dispose(){
  for(const {mesh,display} of this.displays.values()){
   mesh.removeFromParent();display.material.dispose();display.geometry.dispose();
  }
  this.displays.clear();
 }
}
