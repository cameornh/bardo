import {Vector3 as V} from 'three';

export const porcelainId='green-porcelain-crab';
// Carapace length in metres. The reduced last pair doesn't carry weight.
// Use alternating tripods, pushing laterally or reversing under a lip.
export function porcelainFrame(a){
 const L=a.len,feet=[];
 for(const side of [-1,1])for(const i of [-1,0,1]){
  feet.push({hip:(.21*i-.12)*L,hipZ:side*(.41-.055*i*i)*L,up:-.045*L,
   f:(.52*i-.22)*L,z:side*(1.04-.095*i*i)*L,l1:.435*L,l2:.451*L,
   pole:.38*i-.16,outward:.34*side,pair:i?side:-side,side});
 }
 return {walker:'reef',solverHz:60,tailless:true,lateral:true,length:L,feet,span:.39*L,
  massFraction:0,root:0,tailSpan:0,base:.52*a.height,reach:.31*L,bodyRadius:.39*L,
  inertia:.31*L*L,stride:.24*L,stepTime:.073,clearance:.105*L,sole:.023*L,
  contactTolerance:.32*L,maxTurn:5,turnResponse:14,variableCadence:true,
  wade:true,depth:a.height,frontalArea:a.height*a.width,planArea:L*a.width};
}

const pale=[.75,.66,.41],rust=[.51,.27,.10],black=[.034,.023,.015];
const up=new V(0,1,0);
const at=(a,b,t)=>a.clone().lerp(b,t);
// Drawing and contact consume the same world-space ellipsoids. All joint
// landmarks, including the fine feeding fans, belong to simulation time.
export function porcelainParts(a,detail=true){
 const out=[],L=a.len,origin=new V(a.x,a.y,a.z);
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),pitch=a.stride?.pitch??0;
 const right=new V(-s,0,c),ahead=new V(c*Math.cos(pitch),Math.sin(pitch),s*Math.cos(pitch));
 const normal=right.clone().cross(ahead);
 const p=(f,y,z)=>origin.clone().addScaledVector(ahead,L*f).addScaledVector(normal,L*y).addScaledVector(right,L*z);
 const olive=[.205+.14*a.rank,.348+.095*a.rank,.124+.052*a.rank];
 const jade=[.123+.07*a.rank,.235+.07*a.rank,.097];
 function oval(center,l,h,w,color,x=ahead,z=right,materialId='crab-chitin'){
  out.push({center,x,y:z.clone().cross(x),z,l:l*L,h:h*L,w:w*L,color,materialId});
 }
 function rod(start,end,thickness,width,color){
  const axis=end.clone().sub(start),d=axis.length();
  if(d<1e-8)return;
  axis.divideScalar(d);
  const side=axis.clone().cross(Math.abs(axis.y)>.97?right:up).normalize();
  oval(at(start,end,.5),.5*d/L+.49*thickness,thickness,width,color,axis,side);
 }
 oval(p(0,0,0),.5,.137,.514,olive);
 oval(p(-.16,-.058,0),.322,.099,.365,pale);
 const open=a.openness??0,reach=1-.48*(a.alarm??0);
 for(const k of [-1,1]){
  const elbow=p(.34,-.013,k*(.59+.19*reach)),wrist=p(.60,.006,k*(.55+.19*reach));
  const spread=.32+.16*reach;
  const palm=p(1.065,.042,k*spread);
  rod(p(.18,0,k*.33),elbow,.071,.132,jade);
  rod(elbow,wrist,.088,.165,olive);
  rod(at(elbow,wrist,.52),p(1.084,.062,k*(spread-.018)),.102,.194,olive);
  for(const edge of [-1,1]){
   const root=p(.93,.049,k*(spread+.118*edge));
   const tip=p(1.389-.042*edge,.085,k*(spread-.15+edge*(.046+.066*open)));
   const mid=at(root,tip,.62).addScaledVector(right,k*edge*.051*L);
   rod(root,mid,.075,.079,olive);
   rod(at(root,mid,.67),tip,.04,.041,pale);
  }
  if(detail){
   // Slightly scalloped sides of the shield and serrated claw margins.
   for(let i=0;i<4;i++){
    const f=.24-.125*i;
    const z=k*(.493-f*f);
    rod(p(f-.095,.008,z),p(f+.017,.018,z+k*.043),.041,.047,olive);
   }
   for(let j=0;j<3;j++){
    const b=at(wrist,palm,.22+.19*j);
    rod(b,b.clone().addScaledVector(right,k*L*.21).addScaledVector(ahead,.046*L),.025,.04,jade);
   }
   // The stalks turn from separate sockets. Pigment supplies no glint.
   const base=p(.372,.04,k*.232);
   const weight=a.gazeWeight??0;
   const angle=k*.64*(1-weight)+weight*(a.gazeYaw??0);
   const gaze=a.attention?new V().copy(a.attention).sub(base).normalize():ahead;
   const eye=base.clone().addScaledVector(ahead,L*(.071+.061*Math.cos(angle)))
    .addScaledVector(right,L*.087*Math.sin(angle)).addScaledVector(normal,L*(.044+.064*weight*gaze.y));
   rod(base,eye,.047,.05,pale);
   oval(eye,.059,.058,.058,black,ahead,right,'fauna-eye-gloss');
   const bend=p(.56,.134,k*.43);
   const angleTip=.35+.1*Math.sin(a.phase+2*k)+.2*weight*k*Math.sin(angle);
   const tip=p(.66+.8*reach,.195+angleTip*.39,k*(.57+angleTip*reach));
   rod(p(.31,.01,k*.34),bend,.017,.017,rust);
   const arc=at(bend,tip,.40).addScaledVector(normal,.064*L);
   rod(bend,arc,.014,.014,rust);
   rod(arc,tip,.009,.009,pale);
   const sweep=.5+.5*Math.sin(a.phase+k*1.55);
   const hub=p(.48+.13*open,-.055+.07*open,k*.11);
   rod(p(.35,-.075,k*.086),hub,.033,.029,rust);
   if(open>.025)for(let i=-3;i<=3;i++){
    const t=i/3;
    rod(hub,p(.61+open*(.16+.099*sweep-.05*t*t),.015+open*(.16+.15*t),k*(.10+.12*open)),.007,.007,pale);
   }
  }
 }
 for(const f of a.stride?.feet??[]){
  const hip=new V(f.hx,f.hy,f.hz),joint=new V(f.kx,f.ky,f.kz),end=new V(f.x,f.y,f.z);
  rod(hip,joint,.044,.056,olive);
  rod(joint,at(joint,end,.79),.034,.037,jade);
  rod(at(joint,end,.70),end,.024,.025,rust);
  if(detail){
   rod(at(hip,joint,.74),at(hip,joint,.84),.048,.054,pale);
   rod(at(joint,end,.47),at(joint,end,.59),.036,.041,pale);
  }
 }
 return out;
}

export function drawPorcelain(a,pixels,out,oval){
 for(const {center:p,x,z,l,h,w,color,materialId} of porcelainParts(a,pixels>=5)){
  const e=oval(out,p.x,p.y,p.z,x.x*l,x.y*l,x.z*l,z.x*w,z.y*w,z.z*w,h/w,...color,1,.055,a.wet,
   materialId==='fauna-eye-gloss'?.1:.34,0,0,0);
  if(e){e.micro=true;e.materialId=materialId;}
 }
}
