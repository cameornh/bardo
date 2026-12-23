import {reptileHead,axisPoint,reptileFrame} from './reptile-anatomy.js';

// Local coordinates are forward, up and across, in fractions of animal length.
// The shell rim overhangs the limb roots. Use the same joints for the editor,
// walking and swimming so the elbow cannot break free at full extension.
export const carapace=[.388,.164,.284];
const shell=[.115,.084,.053], skin=[.321,.34,.323], limb=[.169,.173,.163], horn=[.081,.064,.043];
const shift=(p,d,k)=>p.map((v,i)=>v+k*d[i]);

export function terrapinPose(a,swim,dist,emit){
 const phase=a.phase??0,rest=a.state==='basking'||a.state==='laying';
 const tucked=a.carried||a.state==='diving';
 const reach=tucked?.008:rest?.09:.109;
 const angle=tucked?.055:rest?.296:swim?.138+.073*Math.cos(phase):.18+.056*Math.cos(2*phase);
 const rig=a.stride?.reptile?a.stride:null;
 const look=rig&&reptileHead(a);
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw);
 const local=(p,L=rig.length)=>{
  const x=p.x-a.x,z=p.z-a.z;
  return [(x*c+z*s)/L,(p.y-a.y)/L,(z*c-x*s)/L];
 };
 const face=look?[look.dir.x*c+look.dir.z*s,look.dir.y,look.dir.z*c-look.dir.x*s]:[Math.cos(angle),Math.sin(angle),0];
 const head=look?local(look.head):shift([.31,-.027,0],face,reach);
 const span=(name,start,end,h,w,color,overlap=.46)=>{
  const d=end.map((v,i)=>v-start[i]),l=Math.hypot(...d);
  if(l<1e-7)return;
  emit(name,shift(start,d,.5),d.map(v=>v/l),[l*.5+h*overlap,h,w],color);
 };
 const pitch=rig?.pitch??0;
 emit('shell',[-.076,.004-.076*Math.sin(pitch),0],[Math.cos(pitch),Math.sin(pitch),0],carapace,shell);
 if(dist>19)return;
 span('neck',[.207,-.068,0],head,.071,.075,skin,.63);
 emit('head',head,face,[.118,.068,.08],skin);
 if(dist>10)return;
 if(rig){
  const frame=reptileFrame(a);
  let p=local(axisPoint(a,frame.root,frame.lift));
  for(const q of rig.tail.nodes){
   const next=local(q);
   span('tail',p,next,q.r/rig.length,1.3*q.r/rig.length,limb);
   p=next;
  }
 }else span('tail',[-.389,-.076,0],[-.511,-.12,0],.016,.022,limb);
 for(const side of [-1,1])for(const end of [-1,1]){
  const fore=end===1;
  // Diagonal pairs advance together. Recovery is lifted on land and
  // feathered back in the water. A basking animal keeps all four feet down.
  const stride=rest||tucked?0:side*end;
  const pull=stride*Math.sin(phase),lift=Math.max(0,stride*Math.cos(phase));
  const foot=rig?.feet[(side>0?2:0)+(fore?1:0)];
  const root=foot?local({x:foot.hx,y:foot.hy,z:foot.hz}):[fore?.113:-.291,-.081,side*.117];
  const elbow=foot?local({x:foot.kx,y:foot.ky,z:foot.kz}):[(fore?.103:-.236)+.036*pull,-.105+.029*lift,side*(tucked?.187:swim?.253:.211)];
  const wrist=foot?local(foot):[(fore?.209:-.33)+(swim?.094:.065)*pull,
   swim?-.099+.046*lift:-.147+.046*lift,side*(tucked?.16:swim?.31-.039*end*pull:rest?.204:.248)];
  span('upper',root,elbow,.06,.064,limb,.62);
  span('lower',elbow,wrist,.041,.05,limb,.95);
  const yaw=(fore?.43:.8)+(foot?side*end*(foot.yaw-a.yaw):(swim?.63:.22)*(-end*pull)),r=fore?.064:.083;
  const toe=[end*Math.cos(yaw),0,side*Math.sin(yaw)];
  const palm=shift(wrist,toe,.024);
  palm[1]-=.018;
  emit('web',palm,toe,[r,.023,r*.84],limb);
  if(dist>3.7)continue;
  const n=fore?5:4;
  for(let j=0;j<n;j++){
   const t=j/(n-1)*2-1,spread=yaw+.72*t;
   const d=[end*Math.cos(spread),0,side*Math.sin(spread)];
   const tip=shift(palm,d,r*(1.23-.22*t*t));
   tip[1]-=.011;
   span('toe',shift(palm,d,r*.37),tip,.012,.014,limb,.18);
   if(dist<1.8){
    const claw=shift(tip,d,.015);
    claw[1]-=.008;
    span('claw',shift(tip,d,-.009),claw,.005,.006,horn,.1);
   }
  }
 }
}

// Fitted in shell space. Rotate both covariance axes with each limb, including
// the pitch of the head. Spots and scutes follow these axes during handling.
export function drawTerrapin(out,a,length,density,dist,sea,oval,bed,basis){
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),wet=a.y<sea;
 const swim=wet&&sea-(a.bedY??a.y)>.16;
 // Rotate the whole pose on a bank. A rigid frame keeps the shell and
 // toes circular in cross-section, even on steep or freshly edited sand.
 const grounded=bed&&!a.stride?.reptile&&!a.carried&&!a.airborne&&(!swim||a.y-a.bedY<.22*length);
 const b=grounded?basis(bed,a.x,a.z,c,s):null;
 const world=([x,y,z],r)=>b?
  [(b.t1x*x+b.nx*y-b.t2x*z)*r,(b.t1y*x+b.ny*y-b.t2y*z)*r,(b.t1z*x+b.nz*y-b.t2z*z)*r]:
  [(x*c-z*s)*r,y*r,(x*s+z*c)*r];
 const center=b?b.h+.188*length/b.ny:a.y;
 const seed=(a.len*729.371)%1;
 terrapinPose(a,swim,dist,(name,p,d,[l,h,w],color)=>{
  const [x,y,z]=world(p,length);
  const plane=Math.hypot(d[0],d[2]);
  const up=plane<1e-7?[1,0,0]:[-d[0]*d[1]/plane,plane,-d[2]*d[1]/plane];
  const e=oval(out,a.x+x,center+y,a.z+z,...world(d,l*length),...world(up,h*length),w/h,
   ...color,density,.045,+wet,name==='shell'?.41:.55,0,0,.023);
  if(!e)return;
  if(b)e.bedAligned=true;
  e.micro=true;
  const type=name==='shell'?0:name==='head'?1:name==='neck'?2:name==='claw'?4:name==='lower'?5:3;
  e.terrapin={name,tag:[type,seed,length,-8]};
 });
}

// Larger workspace for the editor's stamp floor. Bring the finished part
// back to its original scale before placement. Pigment strokes are editable.
export function sculptTerrapin(body,stamp){
 const detail=4.7,L=.28*detail;
 body.transform.scale=body.transform.scale.map(s=>s/detail);
 const mark=(mat,[f,y,s],l,h,w,mode='add',blend=.005)=>
  stamp('sphere',mode,[s*L,(y+.194)*L,f*L],[w*L,h*L,l*L],mat,blend*L);
 const ink='gull-hood-black',rim='hermit-shell',grey='shark-skin';
 terrapinPose({state:'basking'},false,0,(name,p,d,[l,h,w])=>{
  if(name==='shell'){
   mark('scallop-shell',p,l*.96,h,w*.96);
   mark(rim,[-.076,-.051,0],l,.038,w);
   mark(rim,[-.076,-.104,0],.33,.047,.235);
   for(const side of [-1,0,1]){
    const count=side?4:5;
    for(let i=0;i<count;i++){
     const u=(i-(count-1)*.5)*(side?.414:.38),v=side*.56*(1-.65*u*u);
     const plate=[p[0]+u*l,p[1]+h*Math.sqrt(1-u*u-v*v)-.013,v*w];
     if(!side)mark('scallop-shell',plate,.047,.029,.041);
     // Deep paint volumes carry the rings down the sloped side shields.
     for(const [k,mat] of [[1,'mole-crab-shell'],[.8,'scallop-shell'],[.48,'hopper-amber']]){
      mark(mat,plate,k*.07,.127,k*.066,'paint',0);
     }
    }
   }
   return;
  }
  if(name==='head'){
   mark('bird-slate',p,.099,h,w);
   const snout=shift(p,d,.069);
   mark('bird-slate',snout,.05,.042,.052,'add',.012);
   mark('mole-crab-shell',[snout[0]+.03,snout[1]-.042,0],.051,.032,.056,'paint',0);
   for(const s of [-1,1]){
    mark('fauna-eye-gloss',[p[0]+.037,p[1]+.033,s*.065],.016,.015,.009,'add',.001);
    for(let i=0;i<7;i++)mark(ink,[p[0]-.065+.012*i,p[1]-.019+.024*Math.sin(i*5),s*.063],.009,.008,.023,'paint',0);
   }
   return;
  }
  const n=Math.ceil(l/Math.max(.01,h*.79));
  for(let j=0;j<n;j++){
   const q=shift(p,d,(l-h)*(2*(j+.5)/n-1));
   mark(name==='claw'?ink:name==='neck'?'bird-slate':grey,q,h*1.25,h,w);
  }
 });
}
