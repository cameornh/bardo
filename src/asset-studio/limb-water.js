import {fluidImpulse,pressure} from './animal-water.js';
// A prescribed background current plus local hydraulic feedback. Integrate
// displaced weight and drag on the torso, plus drag at each moving web.
// SI units. Immersion uses a column through the centre of the body.
const {min,max,cos,sin,hypot,abs}=Math;
const fraction=x=>max(0,min(1,x));
const density=1003; // brackish water, kg/m³
// Invert the same immersion law for an undisturbed swimmer at entry.
export function floatingCenter(surface,frame){
 return surface+frame.depth*(.5-fraction(frame.density/density));
}
export function localWater(ctx,a,frame){
 if(!frame.webArea&&!frame.wade)return;
 const surface=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,a.x,a.z)??ctx.seaLevel??-Infinity;
 if(surface<a.y-frame.reach-frame.base)return;
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z)??{x:0,z:0};
 const y=.5*(max(a.bed,a.y-.5*frame.depth)+min(surface,a.y+.5*frame.depth));
 const c=ctx.exchange?.point(a.x,y,a.z,surface,a.bed,flow);
 return {surface,flow,cell:c,exchange:ctx.exchange,density:frame.wade?(a.densityKgM3??1000)/1003:1.035,resistance:15};
}

export function immerse(a,s,frame,medium,h,walk,turn){
 const L=frame.length;
 const weight=medium?fraction(.5+(medium.surface-a.y)/frame.depth):0;
 const afloat=fraction((a.y-a.bed-frame.base)/(.10*L));
 s.immersion=weight;
 s.paddling=frame.webArea?min(afloat,weight):0;
 if(!weight||a.carried)return 0;
 const {flow,cell}=medium;
 const x=(cell?.u??flow.x)-a.vx,z=(cell?.w??flow.z)-a.vz,y=(cell?.v??flow.y??0)-a.vy;
 const k=.5*density*weight*h/s.mass;
 const drag=k*frame.frontalArea*hypot(x,z);
 const vertical=k*frame.planArea*abs(y);
 const r=drag/(1+drag);
 const buoyancy=weight*9.81*density/(frame.density??a.densityKgM3??1000);
 fluidImpulse(a,s.mass,cell,x*r,y*vertical/(1+vertical),z*r,max(r,vertical/(1+vertical)));
 pressure(cell,buoyancy*s.mass*h);
 s.rate*=Math.exp(-weight*1.7*h);
 if(!frame.webArea)return buoyancy;
 const effort=hypot(walk,turn*L*.27,s.dive*L)/L;
 s.stroke=(s.stroke??0)+min(27,effort*20)*h;
 return buoyancy;
}

// The web sweeps rearwards on the power stroke and feathers on recovery.
// Resolve fluid reaction from the actual reachable displacement after IK.
// A stationary web can brake or drift, but cannot supply propulsion.
export function sweep(a,s,f,b,frame,medium,h,walk,turn,solve){
 const L=frame.length,c=cos(a.yaw),sn=sin(a.yaw);
 const drive=walk-turn*b.z;
 const reach=frame.stride*1.31*min(1,max(-1,drive/(.48*L)));
 const cycle=b.pair*sin(s.stroke),returning=b.pair*cos(s.stroke);
 const fwd=b.f-reach*cycle;
 const side=b.z*(1+.18*s.paddling);
 const lift=(.034*max(0,-returning)+.135*s.dive*cycle)*L*s.paddling;
 const g=1-Math.exp(-h*53);
 const oldX=f.x,oldY=f.y,oldZ=f.z;
 f.plant=false;f.anchor=null;f.swing=f.load=0;
 f.x+=g*(a.x+fwd*c-side*sn-f.x);
 f.z+=g*(a.z+fwd*sn+side*c-f.z);
 f.y+=g*(max(a.bed+frame.sole,a.y-.103*L+lift)-f.y);
 f.yaw=a.yaw;
 solve(a,s,f,b,{});
 const wet=fraction(.5+(medium.surface-f.y)/(.05*L));
 const x=f.x-a.x,z=f.z-a.z;
 if(!wet)return;
 // A turn can put the two power strokes on opposite sides of a
 // hydraulic face. Resolve their reaction at the actual contact.
 const cell=medium.exchange?.point(f.x,f.y,f.z,medium.surface,a.bed)??medium.cell;
 const slipX=(cell?.u??medium.flow.x)-(f.x-oldX)/h,slipZ=(cell?.w??medium.flow.z)-(f.z-oldZ)/h;
 const area=frame.webArea*wet*(.08+.92*min(1,max(0,returning)*2));
 const slipY=(cell?.v??medium.flow.y??0)-(f.y-oldY)/h;
 const drag=600*area*hypot(slipX,slipY,slipZ)*h;
 const k=drag/(s.mass+drag);
 const {dx,dz}=fluidImpulse(a,s.mass,cell,slipX*k,slipY*k,slipZ*k,k);
 s.rate+=(x*dz-z*dx)/frame.inertia;
}
