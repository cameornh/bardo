// A prescribed local current is an external momentum reservoir. Integrate
// displaced weight and drag on the torso, plus drag at each moving web.
// SI units. Immersion uses a column through the centre of the body.
const {min,max,cos,sin,hypot,abs}=Math;
const fraction=x=>max(0,min(1,x));
export function localWater(ctx,a,frame){
 if(!frame.webArea)return;
 const surface=ctx.waterHeightAtFn?.(ctx.sea,ctx.land,a.x,a.z)??ctx.seaLevel??-Infinity;
 if(surface<a.y-frame.reach-frame.base)return;
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z)??{x:0,z:0};
 return {surface,flow,density:1.035,resistance:15};
}

export function immerse(a,s,frame,medium,h,walk,turn){
 const L=frame.length;
 const weight=medium?fraction(.5+(medium.surface-a.y)/frame.depth):0;
 const afloat=fraction((a.y-a.bed-frame.base)/(.10*L));
 s.immersion=weight;
 s.paddling=min(afloat,weight);
 if(!weight||a.carried)return 0;
 const {flow}=medium;
 const x=flow.x-a.vx,z=flow.z-a.vz,y=(flow.y??0)-a.vy;
 // Brackish water and effective bulk density, both in kg/m³.
 const density=1003;
 const k=.5*density*weight*h/s.mass;
 const drag=k*frame.frontalArea*hypot(x,z);
 a.vx+=x*drag/(1+drag);a.vz+=z*drag/(1+drag);
 const vertical=k*frame.planArea*abs(y);
 a.vy+=y*vertical/(1+vertical);
 s.rate*=Math.exp(-weight*1.7*h);
 const effort=hypot(walk,turn*L*.27,s.dive*L)/L;
 s.stroke=(s.stroke??0)+min(27,effort*20)*h;
 return weight*9.81*density/(a.densityKgM3??1000);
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
 const slipX=medium.flow.x-(f.x-oldX)/h,slipZ=medium.flow.z-(f.z-oldZ)/h;
 const area=frame.webArea*wet*(.08+.92*min(1,max(0,returning)*2));
 const slipY=(medium.flow.y??0)-(f.y-oldY)/h;
 const drag=600*area*hypot(slipX,slipY,slipZ)*h;
 const k=drag/(s.mass+drag);
 a.vx+=slipX*k;a.vy+=slipY*k;a.vz+=slipZ*k;
 s.rate+=(x*slipZ-z*slipX)*k/frame.inertia;
}
