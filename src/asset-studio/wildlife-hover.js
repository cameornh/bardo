import {Vector3} from 'three';
import {singingInsects} from './coastal-insects.js';
import {horseDepth,isHorseSurface} from './seahorse-surface.js';
import {shieldDepth,shieldTag} from './longnose-surface.js';
import {plateTag,plateDepth} from './isopod-surface.js';
import {tissueDepth} from './tissue-ellipsoid.js';
import {hareDepth,hareTag} from './sea-hare-form.js';
import {wingDepth} from './buckeye-wing.js';
import {beachBirdDepth} from './beach-bird-skin.js';
import {envelope,rayDistance} from './wildlife-envelope.js';
import {dimensions} from './wildlife-anatomy.js';
import {carriesSurface} from './fauna-joins.js';

// Match the opaque Gaussian's density cutoff and dome. Fine bristles and
// the small transition between joined lobes don't have a separate identity.
function gaussianDepth(e,r2){
 if(e.skinParent!==undefined)return Math.sqrt(1.21-r2);
 const soft=e.soft,k=.84-.62*soft,cut=1.65+.6*soft;
 if(Math.exp(-.5*r2*(1+k*r2))*e.density<.24)return -Infinity;
 return Math.sqrt(1-r2/(1.75+(cut*cut-1.75)*soft));
}

const visitors={
 'moon-jelly':'Moon Jelly',
 'sea-nettle':'Sea Nettle',
 'portuguese-man-o-war':'Portuguese Man o’ War',
 'cownose-ray':'Cownose Ray',
 'gulf-menhaden':'Gulf menhaden',
 'striped-mullet':'Striped Mullet',
 bluefish:'Bluefish',
 'marsh-tree-crab':'Marsh tree crab',
 'purple-marsh-crab':'Purple marsh crab',
 'gulf-flounder':'Gulf flounder',
 spot:'Spot',
 'atlantic-croaker':'Atlantic Croaker',
 'spanish-mackerel':'Spanish Mackerel',
 'brief-squid':'Atlantic Brief Squid'
};

function describe(a){
 const name=a.commonName??visitors[a.speciesId]??a.speciesId?.replaceAll('-',' ');
 const state=singingInsects.has(a)?'calling':a.stateLabel||a.state;
 return [a.scientific?name+' ('+a.scientific+')':name,a.adult===false?(a.lifeStage??'nymph'):a.stage,state,
  a.hinge?.capacityJ&&'closing energy '+Math.round(100*a.hinge.energyJ/a.hinge.capacityJ)+'%',
  a.gazeWeight>.35&&a.attention&&'attending to '+a.attention.kind,
  a.handMemory&&!a.carried&&!a.releaseAlarm&&'wary of handling',
  a.fear>.25&&'fear '+Math.round(a.fear*100)+'%'].filter(Boolean).join(' · ');
}

// Associate only the body strokes emitted this frame with their live owner.
// Habitat, empty burrows and moulted remains do not identify as live animals.
export class WildlifeHover {
 constructor({surfacePicking=false}={}){
  this.surfacePicking=surfacePicking;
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
  const rowU=new Vector3(),rowV=new Vector3(),o=new Vector3(),front=new Vector3();
  let animal,surface,distance=nearest?.distance??Infinity;
  for(let i=0;i<rows.length;i++){
   const owner=this.owners[i],e=rows[i];
   if(!owner||owner.alive===false||e.density<=.005)continue;
   if(e.clam){
    // Several covariances share the hollow volume. Resolve both materials
    // once against the same posed sections used to reach into the gap.
    if(e.materialId!==owner.materialId||i>0&&this.owners[i-1]===owner&&rows[i-1].clam||
       ray.distanceSqToPoint(owner)>owner.len**2)continue;
    for(const part of envelope(owner,dimensions(owner))){
     const t=rayDistance(part,ray);
     if(t>.001&&t<distance){animal=owner;surface=part;distance=t;}
    }
    continue;
   }
   p.set(e.cx,e.cy,e.cz).sub(origin);
   const t=p.dot(d);
   const form=e.seaForm,kind=form?.tag[3],hare=kind===hareTag;
   // The thin and opaque passes both have a -21 form.
   const tissue=kind===-21&&form.optics,horse=!tissue&&isHorseSurface(kind);
   const shield=kind===shieldTag||kind===-19&&form.frame[1]>0;
   const field=kind===plateTag||e.bird||e.scaleWing||horse||hare||shield||tissue;
   const shaped=this.surfacePicking&&(field||e.soft<.42&&!carriesSurface(e));
   if(t<.03||!shaped&&t>=distance)continue;
   const x=p.dot(u),y=p.dot(v);
   a.set(e.ax,e.ay,e.az);b.set(e.sx,e.sy,e.sz);
   const ratio=Math.max(.05,e.thirdRatio),pad=Math.min(.025,1.6*t*pixelAngle);
   if(x*x+y*y>3*(a.lengthSq()+b.lengthSq()*(1+ratio*ratio)+pad*pad))continue;
   // Project the same three axes as the skin shader into the ray's cross
   // section. A small pixel allowance keeps fine fins and tails selectable.
   c.crossVectors(a,b);
   const micro=shaped&&e.micro;
   if(c.lengthSq()<(micro?1e-30:1e-12))c.set(0,1,0);
   c.setLength(Math.max(micro?1e-7:.0001,b.length()*ratio));
   const ax=a.dot(u),ay=a.dot(v),bx=b.dot(u),by=b.dot(v),cx=c.dot(u),cy=c.dot(v);
   const xx=ax*ax+bx*bx+cx*cx+pad*pad,yy=ay*ay+by*by+cy*cy+pad*pad,xy=ax*ay+bx*by+cx*cy;
   const det=xx*yy-xy*xy;
   if(det<=0||x*x*yy+y*y*xx-2*x*y*xy>det*(shaped&&field?2.58:1.7+e.soft))continue;
   let hit=t;
   if(shaped){
    // Invert the projected covariance for the point on the ray nearest
    // the centre in unit space. A large enclosing lobe can cover empty
    // space, and sorting centres can hide a smaller part of the same body.
    rowU.set(ax,bx,cx);rowV.set(ay,by,cy);
    const uu=rowU.lengthSq(),vv=rowV.lengthSq();
    front.crossVectors(rowV,rowU);
    const area2=front.lengthSq();
    if(!area2)continue;
    front.normalize();
    o.copy(rowU).multiplyScalar((y*xy-x*vv)/area2).addScaledVector(rowV,(x*xy-y*uu)/area2);
    const depth=kind===plateTag?plateDepth(form,o,front):tissue?tissueDepth(form,o,front):
     shield?shieldDepth(form,o,front,a.length(),b.length(),c.length()):
     horse?horseDepth(form,o,front,a.length(),b.length(),c.length()):
     hare?hareDepth(e.seaForm,o,front):e.scaleWing?wingDepth(e.scaleWing,o,front):
     e.bird?beachBirdDepth(e.bird,o,front):gaussianDepth(e,o.lengthSq());
    if(Number.isFinite(depth)){
     o.addScaledVector(front,depth);
     hit+=o.x*a.dot(d)+o.y*b.dot(d)+o.z*c.dot(d);
    }else if(!pad||Math.min(uu,vv)>pad*pad)continue;
   }
   if(hit<.03||hit>=distance)continue;
   animal=owner;surface=e;distance=hit;
  }
  return animal?{animal,distance,point:ray.at(distance,new Vector3()),propLabel:surface.surfaceName??describe(animal),
   ...(surface.materialId?{materialId:surface.materialId,liningMaterialId:surface.liningMaterialId}:{})}:nearest;
 }
}
