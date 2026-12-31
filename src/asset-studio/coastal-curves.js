import {Vector3} from 'three';
import {markProfile,ribbonWidth} from './gaussian-marks.js';

// Quadratic Bézier in the authored growth plane. Its binormal stays fixed,
// including at zero curvature, so the section never flips in a straight blade.
export function bladePath(mark){
 const root=new Vector3(...mark.root),axis=new Vector3(...mark.axis),up=new Vector3(...mark.up);
 const side=axis.clone().cross(up).normalize(),profile=markProfile(mark);
 if(!side.lengthSq()||!(mark.length>0))return null;
 const bend=.48*mark.curl,L=mark.length;
 return t=>({
  point:root.clone().addScaledVector(axis,L*t).addScaledVector(up,L*bend*t*t),
  tangent:axis.clone().addScaledVector(up,2*bend*t).normalize(),side,
  radius:L*mark.width*(.045+.955*ribbonWidth(t,...profile))
 });
}

// Each section is shared by adjacent faces. The GPU expands it after skinning.
// A closed section wraps the last face back onto the first without a seam.
export function sweep(path,steps,sides,vertex,indices){
 // A three-lane sheet uses the middle lane as a raised midrib.
 const sheet=sides<=3;
 let previous;
 for(let i=0;i<=steps;i++){
  const t=i/steps,frame=path(t),ring=[];
  for(let j=0;j<sides;j++){
   const a=2*Math.PI*j/sides;
   ring.push(vertex(frame,t,sheet?2*j/(sides-1)-1:Math.cos(a),sheet?(sides===3&&j===1?.18:0):Math.sin(a)));
  }
  if(previous)for(let j=0;j<(sheet?sides-1:sides);j++){
   const k=(j+1)%sides;
   indices.push(previous[j],ring[j],ring[k],previous[j],ring[k],previous[k]);
  }
  previous=ring;
 }
}

export function coastalStudy(mode){
 if(mode==='original')return null;
 if(!['chain','ribbon','hybrid','coastal'].includes(mode))throw Error('Unknown curve mode');
 return {
  sweep,
  stem({length,right,up,radius,emit}){
   if(mode==='chain')return false;
   emit(t=>({point:up.clone().multiplyScalar(length*t),tangent:up,side:right,radius:radius*(.85-.18*t)}),mode==='coastal'?(length<.24?1:2):3,5);
   return true;
  },
  leaf({mark,emit,stroke}){
   const path=bladePath(mark);
   if(!path)return false;
   const spans=Math.min(8,3+Math.ceil(3*Math.abs(mark.curl)));
   if(mode==='coastal'){
    const broad=mark.width>.12;
    const segments=(broad?4:2)+Math.ceil(Math.abs(mark.curl)*2);
    emit(path,segments,mark.materialId.endsWith('-stem')?5:broad?3:2);
    return true;
   }
   if(mode!=='chain')emit(path,spans,mark.materialId.endsWith('-stem')?5:2);
   if(mode!=='ribbon'){
    const grain=mode==='hybrid',count=grain?3:spans;
    for(let j=0;j<count;j++){
     const a=path(j/count),b=path((j+1)/count),mid=path((j+.5)/count);
     if(grain){
      const lane=j%2?.76:-.76;
      for(const f of [a,b])f.point.addScaledVector(f.side,lane*f.radius);
     }
     stroke(a.point,b.point,mid.radius*(grain?.22:.64),mid.side,grain?(j%2?1.13:.83):.84+.24*j/count);
    }
   }
   return true;
  }
 };
}

const grasses=new Set(['coastal-reed','sea-oats','bitter-panic','railroad-vine','beach-bean','beach-croton','seabeach-amaranth','dune-sandspur','seaside-spurge','beach-evening-primrose','blanketflower','coastal-groundcherry','seaside-goldenrod','needlerush',
 'maidencane','sand-cordgrass','gulf-coast-spikerush','saltmarsh-bulrush','saltgrass','gulf-bluestem','smooth-cordgrass','saltmeadow-cordgrass','seashore-dropseed','gulf-muhly','broomsedge']);
export const usesCoastalCurves=asset=>grasses.has(asset?.speciesId);
