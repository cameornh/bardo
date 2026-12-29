import {axisPoint,reptileHead,reptileFrame} from './reptile-anatomy.js';

function stroke(out,segment,p,q,r,color,density,wet,flat,overlap){
 const dx=(q.x-p.x)*overlap,dy=(q.y-p.y)*overlap,dz=(q.z-p.z)*overlap;
 segment(out,p.x-dx,p.y-dy,p.z-dz,q.x+dx,q.y+dy,q.z+dz,r,...color,density,.06,wet,flat,.42,0,0,.01);
}

// Both age classes follow the same simulated chain, including links
// caught against obstacles. Include enough overlap for flexed joints.
export function drawWhiptail(a,out,segment,density,wet,root,brown){
 const overlap=.38+.62*reptileFrame(a).juvenile;
 let last=root;
 for(const q of a.stride.tail.nodes){
  stroke(out,segment,last,q,q.r*1.02,brown,density,wet,.95,overlap);
  last=q;
 }
}

// Bind the stripes to cross sections of the bending trunk. Never rebuild
// the tail or gait from the viewing distance, travel speed or yaw.
export function drawRacerunner(a,out,segment,oval,density,wet,detail,fine){
 const frame=reptileFrame(a),L=frame.length,first=out.length;
 const {head,base,nose,yaw}=reptileHead(a);
 const brown=a.color??[.22,.17,.12],cream=a.accent??[.84,.78,.56];
 const back=[.185,.152,.083],leg=[.207,.157,.083];
 const stripe=detail&&back.map((v,i)=>v+.18*(cream[i]-v));
 const join=(p,q,r,color,flat=.85,overlap=0)=>stroke(out,segment,p,q,r*L,color,density,wet,flat,overlap);
 const cross=(f,y=0,z=0)=>axisPoint(a,f*L,y*L,z*L);
 const sections=[[-.175,.036],[-.105,.054],[-.035,.061],[.045,.059],[.112,.045]];
 let last=cross(sections[0][0]);
 for(let i=1;i<sections.length;i++){
  const [f0,r0]=sections[i-1],[f,r]=sections[i];
  const p=cross(f);
  join(last,p,(r+r0)*.51,back,.78,.24);
  if(detail)for(const side of [-1,1])for(const angle of fine?[.28,.82,1.38]:[.68]){
   const h=.83*Math.cos(angle),z=1.07*side*Math.sin(angle);
   join(cross(f0,r0*h,r0*z),cross(f,r*h,r*z),.005,stripe,.92,.24);
  }
  last=p;
 }
 join(base,head,.046,brown,.91);
 join(head,nose,.036,brown,.72);
 if(detail)for(const side of [-1,1]){
  const radius=.0095*L;
  const x=head.x-Math.sin(yaw)*side*.039*L,z=head.z+Math.cos(yaw)*side*.039*L;
  oval(out,x,head.y+.012*L,z,radius,0,0,0,radius,0,.94,.013,.01,.006,density,.06,wet,.12);
 }
 drawWhiptail(a,out,segment,density,wet,cross(sections[0][0]),brown);
 if(detail)for(const f of a.stride.feet){
  const knee={x:f.kx,y:f.ky,z:f.kz};
  join({x:f.hx,y:f.hy,z:f.hz},knee,.018,leg);
  join(knee,f,.012,leg);
  if(fine)for(const t of [-.63,0,.63]){
   const angle=f.yaw+t;
   join(f,{x:f.x+Math.cos(angle)*.044*L,y:f.y-.003*L,z:f.z+Math.sin(angle)*.044*L},.0047,brown);
  }
 }
 for(let i=first;i<out.length;i++)out[i].micro=true;
}
