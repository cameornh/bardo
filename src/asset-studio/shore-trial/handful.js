import {Mesh,Vector3} from 'three';
import {studioGeometry} from '../surface-attributes.js';
import {random} from '../../shoreline/model.js';

// Stratify by the excavator's actual prism volumes. Sample barycentric area
// with acceptance proportional to local thickness, including sloping cuts.
export function handful(cut,material,wet,count=4096){
 const rng=random(307),positions=[],normals=[],ids=[],n=new Vector3();
 let j=0,total=cut.samples[0].vol;
 const spacing=Math.cbrt(cut.volume/count);
 for(let i=0;i<count;i++){
  const v=cut.volume*(i+rng())/count;
  while(j+1<cut.samples.length&&v>total)total+=cut.samples[++j].vol;
  const [a,b,c,d,e,f]=cut.samples[j].points;
  const max=Math.max(a.y-d.y,b.y-e.y,c.y-f.y);
  let s,t,u,top,base;
  do{
   s=rng();t=rng();if(s+t>1){s=1-s;t=1-t;}u=1-s-t;
   top=s*a.y+t*b.y+u*c.y;base=s*d.y+t*e.y+u*f.y;
  }while(rng()*max>top-base);
  const x=s*a.x+t*b.x+u*c.x,z=s*a.z+t*b.z+u*c.z,y=base+rng()*(top-base);
  positions.push(x,y,z);
  n.set(x,y,z);
  if(top-y<spacing*1.5&&top<.85*(-base))n.set(x*.22,cut.radius,z*.22);
  n.x+=spacing*(rng()-.5);n.z+=spacing*(rng()-.5);
  normals.push(...n.normalize().toArray());ids.push(material.id);
 }
 // The grip is one cohesive solid until release. Render with the studio's
 // ordinary projected covariances, SH probes, grain normals and depth prepass.
 return grainGeometry(positions,normals,ids,spacing,material,wet,rng);
}
function grainGeometry(positions,normals,ids,spacing,material,wet,rng){
 const count=ids.length;
 const surface={positions,normals,materials:ids,spacing:spacing*1.52};
 const g=studioGeometry(surface,[{...material,phase:'solid',liquidity:0,opacity:1}]);
 const {radius,tint}=g.attributes;
 for(let i=0;i<count;i++){
  const tone=(.84+.32*rng())*(1-wet*.35);
  radius.setX(i,radius.getX(i)*(.78+.39*rng()));
  tint.setXYZ(i,tint.getX(i)*tone,tint.getY(i)*tone*(1-.09*wet),tint.getZ(i)*tone*(1-.18*wet));
 }
 return g;
}
// Draw a compact palmful with the excavated volume. The physical cut,
// rotation, centre of mass and packet distribution on release stay intact.
export function roundedHandful(cut,material,wet){
 const count=768,positions=[],normals=[],ids=[],n=new Vector3(),rng=random(191);
 const r=Math.min(.94*cut.radius,Math.cbrt(.75*cut.volume/Math.PI));
 // Broad lobes break up the grip silhouette. Create the covariance frames
 // and support bounds from this new surface, including the raised top.
 for(let i=0;i<count;i++){
  const angle=i*2.39996323,y=(i+.5)*2/count-1,side=Math.sqrt(1-y*y);
  const x=side*Math.cos(angle),z=side*Math.sin(angle);
  const shape=1+.105*x*z+.068*y*(x*x-z*z)-.055*z*y;
  const d=r*shape*(.94+.06*rng())*(i%3===0?Math.cbrt(rng()):1);
  positions.push(d*(x+.08*y),.80*d*y-.15*r,d*z*.94);
  n.set(x-.09*z,1.25*y-.08*x,z/.94-.09*x);
  n.x+=.08*(rng()-.5);n.z+=.08*(rng()-.5);
  normals.push(...n.normalize().toArray());ids.push(material.id);
 }
 return grainGeometry(positions,normals,ids,Math.cbrt(cut.volume/count),material,wet,rng);
}
export class HeldGrains{
 constructor(view,trial){this.view=view;this.make=trial?roundedHandful:handful;this.meshes=new Map();}
 has(c){return this.meshes.has(c);}
 update(sim){
  for(const [c,mesh] of this.meshes)if(sim?.chunks.get(c.key)!==c){
   mesh.removeFromParent();mesh.geometry.dispose();this.meshes.delete(c);
  }
  for(const c of sim?.chunks.values()??[]){
   if(c.material.phase!=='granular'||!c.cut.samples?.length)continue;
   let mesh=this.meshes.get(c);
   if(!mesh){
    mesh=new Mesh(this.make(c.cut,c.material,c.wet),this.view.material);
    this.view.bindFinish(mesh,()=>c);
    this.view.assetScene.add(mesh);this.meshes.set(c,mesh);
   }
   mesh.position.copy(c.body.translation());mesh.quaternion.copy(c.body.rotation());
   mesh.scale.setScalar(c.field?.scale??1);
  }
 }
}
