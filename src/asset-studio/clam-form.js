import {gape,profile,pivot,span,saddle,seat} from './clam-vault.js';

// One frame per section across the ligament. Coordinates are in shell
// lengths. The same fluted half-ellipse is sampled at contact resolution
// here and continuously inside the projected covariances in clamSurface.
const {cos,sin,sqrt,PI,hypot}=Math;
export const mantleTop=-.043,seatX=1.24,seatZ=2.65;
const shell='shell-calc',flesh='clam-mantle';
const palettes=[[.024,.39,.385],[.048,.175,.49],[.24,.38,.105]];

export function valveSection({hinge},u){
 const {ribs,phase,angle}=hinge;
 const r=sqrt(Math.max(.002,1-u*u));
 const wave=cos(PI*ribs*(u+.032*sin(5*u+phase))+phase);
 const base=-.15+.13*u*u;
 const rise=.105+(.14+.032*wave)*r-base;
 const breadth=(.162+.024*wave)*r;
 const turn=angle*(.18+.82*r);
 return {base,rise,breadth,c:cos(turn),s:sin(turn)};
}

// Closed mantle lobes retract against the *inside* of the lip. At no
// point does a lobe rotate down through the central pearl seat.
export function shellContacts(a,out,oval){
 const l=a.len,c=cos(a.yaw),s=sin(a.yaw);
 function part(x,y,z,dx,dy,dz,w,h,id){
  const n=out.length;
  oval(out,a.x+l*(c*x-s*z),a.y+l*y,a.z+l*(s*x+c*z),
   l*(c*dx-s*dz),l*dy,l*(s*dx+c*dz),l*w*c,0,l*w*s,h/w);
  out[n].materialId=id;
 }
 if(a.valves||a.valve){
  const form=a.hinge??a.valve,c=cos(form.angle),s=sin(form.angle);
  const ext=form.angle/gape,columns=6*form.ribs;
  if(a.valves){
   // The low seat and its raised shoulders leave the centre hollow.
   part(0,seat-.057,0,0,.057,0,.25,.113,flesh);
   for(const sign of [-1,1]){
    part(sign*.25,saddle(.25,0)-.063,0,0,.063,0,.154,.092,flesh);
    part(0,saddle(0,.11)-.06,sign*.11,0,.06,0,.265,.046,flesh);
   }
  }
  for(const {side} of a.valves??[form])for(let i=0;i<columns;i++){
   const x=span*((2*i+1)/columns-1);
   const {rise,breadth}=profile(form,x);
   let y=pivot,z=0;
   for(let j=1;j<=10;j++){
    const theta=PI*j/10,v=rise*.5*(1-cos(theta)),w=breadth*sin(theta);
    const by=pivot+c*v-s*w,bz=side*(s*v+c*w);
    part(x,(by+y)/2,(bz+z)/2,0,.68*(by-y),.68*(bz-z),.80/columns,.021,shell);
    out.at(-1).valveSide=side;
    y=by;z=bz;
   }
   if(a.valves)part(x,y+.065*ext-.038,z-.021*ext*side,0,.017+.017*ext,0,.78/columns,.019+.057*ext,flesh);
  }
  return;
 }
 if(!a.hinge){
  part(0,0,0,0,.5,0,.5,.5,a.materialId);
  return;
 }
 const tilt=a.hinge.angle/.61,columns=4*a.hinge.ribs;
 part(0,-.103,0,0,.060,0,.31,.12,flesh);
 for(const side of [-1,1]){
  part(side*.279,-.048,0,0,.113,0,.152,.114,flesh);
  part(0,-.015,side*.139,0,.083,0,.345,.054,flesh);
  for(let i=0;i<columns;i++){
   const u=(2*i+1)/columns-1,x=.483*u;
   const {base,rise,breadth,c,s}=valveSection(a,u);
   let y=base,z=0;
   for(let j=1;j<=6;j++){
    const theta=PI*j/6,v=rise*.5*(1-cos(theta)),w=breadth*sin(theta);
    const by=base+c*v-s*w,bz=side*(s*v+c*w);
    part(x,(by+y)/2,(bz+z)/2,0,.72*(by-y),.72*(bz-z),.75/columns,.021,shell);
    y=by;z=bz;
   }
   part(x,y+.054*tilt-.038,z,0,.016+.023*tilt,0,.76/columns,.02+.054*tilt,flesh);
  }
 }
}

export function drawShellBed(bodies,camera,limit,out,oval,record,pixels,outside,level){
 for(const a of bodies){
  const {x,y,z,len:l,hinge}=a;
  const d=camera?hypot(x-camera.x,y-camera.y,z-camera.z):0;
  if(d>limit||outside?.(a)||pixels&&pixels*l<.65*d)continue;
  const first=out.length,c=cos(a.yaw),s=sin(a.yaw),wet=y<level?1:0;
  if(a.valves||a.valve){
   const {angle,phase,ribs,palette,finish}=hinge??a.valve;
   // Independent carbonate covariances, sharing the rigid hinge frame.
   // The high bits of the rib count select left, right, or mantle.
   function layer(side){
    const tint=side?[.67+.24*finish,.546+.24*finish,.365+.27*finish]:palettes[palette];
    const e=oval(out,x,y,z,.49*l*c,0,.49*l*s,0,.335*l,0,.42/.335,...tint,1,.05,wet,side?.42:.31);
    if(!e)return;
    e.materialId=side?shell:flesh;
    e.clam=[angle,phase,ribs+(side<0?8:side>0?16:24),side?-11.125:-11.375];
   }
   for(const v of a.valves??[a.valve])layer(v.side);
   if(hinge)layer(0);
  }else if(!hinge){
   const r=.5*l;
   const e=oval(out,x,y,z,c*r,0,s*r,0,r,0,1,.995,.917,.795,.995,.035,wet,.16);
   if(e)e.materialId=a.materialId;
  }else{
   const {angle,phase,ribs,palette,finish}=hinge;
   for(const tissue of [false,true]){
    const tint=tissue?palettes[palette]:[.67+.24*finish,.546+.24*finish,.365+.27*finish];
    const e=oval(out,x,y,z,.49*l*c,0,.49*l*s,0,.24*l,0,.33/.24,...tint,1,.05,wet,tissue?.31:.42);
    if(!e)break;
    e.materialId=tissue?flesh:shell;
    e.clam=[angle,phase,ribs,tissue?-11.375:-11.125];
   }
  }
  record?.(a,first,out.length);
 }
}
