import {ellipsoid,sectionDepth} from './sea-surface-math.js';

// Thin cupped blades and closed exoskeleton segments use the same bounded
// dielectric. Frame Y is bulk extinction in inverse metres. The third
// axis has its own scale so a flattened gill transmits more than a joint.
const wetTissue=[1.388,.89,.31,.35];
// Positive taper narrows the distal end. A negative value flares it.
// Freckles above zero are joint bands, below zero are mottled inclusions.
export function tissueEllipsoid(e,extinction,cup=0,optics=wetTissue,freckle=0,taper=0){
 if(!e)return;
 const a=Math.hypot(e.ax,e.ay,e.az),b=Math.hypot(e.sx,e.sy,e.sz);
 e.soft=.5;
 e.seaForm={tag:[a,b/a,b*e.thirdRatio,-21],frame:[cup,extinction,freckle,taper],optics};
}

function tissueDistance({tag,frame},x,y,z){
 const w=tag[1];
 z-=frame[0]*((y/w)**2-.24);
 const taper=frame[3];
 if(!taper)return ellipsoid(x,y,z,1,w,1);
 const radius=1-.5*(Math.abs(taper)+taper*Math.max(-1,Math.min(1,x)));
 return .75*ellipsoid(x*Math.abs(x),y/radius,z/radius,1,w,1);
}
export function tissueDepth(form,o,front){
 return sectionDepth(tissueDistance,form,o,front,1,form.tag[1],1,.55);
}
