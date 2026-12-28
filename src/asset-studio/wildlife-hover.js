import {Vector3} from 'three';
import {singingInsects} from './coastal-insects.js';

const visitors={
 'moon-jelly':'Moon Jelly',
 'sea-nettle':'Sea Nettle',
 'portuguese-man-o-war':'Portuguese Man o’ War',
 'cownose-ray':'Cownose Ray',
 'spanish-mackerel':'Spanish Mackerel',
 'brief-squid':'Atlantic Brief Squid'
};

function describe(a){
 const name=a.commonName??visitors[a.speciesId]??a.speciesId?.replaceAll('-',' ');
 const state=singingInsects.has(a)?'calling':a.stateLabel||a.state;
 return [a.scientific?name+' ('+a.scientific+')':name,a.adult===false?'nymph':a.stage,state,
  a.gazeWeight>.35&&a.attention&&'attending to '+a.attention.kind,
  a.handMemory&&!a.carried&&!a.releaseAlarm&&'wary of handling',
  a.fear>.25&&'fear '+Math.round(a.fear*100)+'%'].filter(Boolean).join(' · ');
}

// Associate only the body strokes emitted this frame with their live owner.
// Habitat, empty burrows and moulted remains do not identify as live animals.
export class WildlifeHover {
 constructor(){
  this.owners=[];
  this.record=(animal,start,end)=>{
   for(let i=start;i<end;i++)this.owners[i]=animal;
  };
 }
 reset(){this.owners.length=0;}
 pick(ray,rows,nearest,pixelAngle=0){
  const {origin,direction:d}=ray;
  const u=new Vector3().set(Math.abs(d.y)<.95?0:1,Math.abs(d.y)<.95?1:0,0).cross(d).normalize();
  const v=new Vector3().crossVectors(d,u);
  const p=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3();
  let animal,surface,distance=nearest?.distance??Infinity;
  for(let i=0;i<rows.length;i++){
   const owner=this.owners[i],e=rows[i];
   if(!owner||owner.alive===false||e.density<=.005)continue;
   p.set(e.cx,e.cy,e.cz).sub(origin);
   const t=p.dot(d);
   if(t<.03||t>=distance)continue;
   const x=p.dot(u),y=p.dot(v);
   a.set(e.ax,e.ay,e.az);b.set(e.sx,e.sy,e.sz);
   const ratio=Math.max(.05,e.thirdRatio),pad=Math.min(.025,1.6*t*pixelAngle);
   if(x*x+y*y>3*(a.lengthSq()+b.lengthSq()*(1+ratio*ratio)+pad*pad))continue;
   // Project the same three axes as the skin shader into the ray's cross
   // section. A small pixel allowance keeps fine fins and tails selectable.
   c.crossVectors(a,b);
   if(c.lengthSq()<1e-12)c.set(0,1,0);
   c.setLength(Math.max(.0001,b.length()*ratio));
   const ax=a.dot(u),ay=a.dot(v),bx=b.dot(u),by=b.dot(v),cx=c.dot(u),cy=c.dot(v);
   const xx=ax*ax+bx*bx+cx*cx+pad*pad,yy=ay*ay+by*by+cy*cy+pad*pad,xy=ax*ay+bx*by+cx*cy;
   const det=xx*yy-xy*xy;
   if(det<=0||x*x*yy+y*y*xx-2*x*y*xy>det*(1.7+e.soft))continue;
   animal=owner;surface=e;distance=t;
  }
  return animal?{animal,distance,point:ray.at(distance,new Vector3()),propLabel:surface.surfaceName??describe(animal),
   ...(surface.materialId?{materialId:surface.materialId,liningMaterialId:surface.liningMaterialId}:{})}:nearest;
 }
}
