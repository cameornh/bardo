import {solveTwoLinkIK} from './coastal-kinematics.js';
import {segmentPoint} from './meadow-frame.js';
import {pick} from './meadow-grazers.js';
import {randomSequence} from './family.js';
import {shellSection,shieldTag,rostrum} from './longnose-surface.js';

const {sin,cos,hypot,min,max}=Math;
const peat=[.092,.053,.024],umber=[.158,.095,.043],silt=[.232,.154,.062],
 straw=[.416,.277,.12],amber=[.559,.249,.079],horn=[.817,.643,.381],ivory=[.93,.81,.587],eye=[.016,.01,.006];
const mix=(a,b,t)=>a.map((v,j)=>v+t*(b[j]-v));
const along=(a,b,t)=>({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:a.z+t*(b.z-a.z)});

// The carapace, sockets and feet follow the same pitched frame as the
// grazing stroke. Only the fine coat depends on projected size.
export function longnoseShape(a,out,span,{dy=0,fine=true,visibility=1,pixels=0,contact=false}={}){
 const L=a.len*a.sizeScale;
 const p=(x,y,z=0)=>segmentPoint(a,x*L,y*L,z*L);
 // Adult length persists when a streamed animal is assigned a new ID.
 const seed=Math.round(a.len*1e7);
 const grain=randomSequence(seed);
 const phase=grain()*8,coat=mix([.159,.093,.041],[.212,.168,.085],grain());
 const wet=a.ashore?0:1;
 const amount=min(1,max(0,(pixels-44)/144));
 const fuzz=randomSequence(seed^0xc3a7);
 let limb=0;
 function lobe(u,v,r,c,flat=1,soft=.018,density=1){
  const e=span(out,u.x,u.y+dy,u.z,v.x,v.y+dy,v.z,L*r,...c,visibility*density,
   soft,wet,flat,c===eye?.127:.404);
  if(e){
   e.micro=e.bedAligned=true;
   e.materialId=c===eye?'fauna-eye-gloss':'crab-chitin';
  }
  return e;
 }
 // Sweep actual endpoint radii, including across the bent tips of the
 // claws. The shell pigment changes along the existing links. No rings
 // of additional geometry are needed for bands of colour.
 function link(u,v,r0,r1,c,end=c,clear=0){
  const r=max(r0,r1);
  const e=lobe(u,v,contact?.5*(r0+r1):r,c);
  if(!e)return;
  const length=hypot(v.x-u.x,v.y-u.y,v.z-u.z);
  const extend=(.5*length+L*r)/hypot(e.ax,e.ay,e.az);
  e.ax*=extend;e.ay*=extend;e.az*=extend;
  e.seaForm={tag:[length,r0*L/length,length,-19],frame:[r1*L/length,length/L,phase+limb*.714,clear],aux:[...end,0]};
 }
 if(contact){
  // Overlapping cuts reproduce the broad rear and narrowing shoulders
  // in the contact solver. Hover rays use the continuous field itself.
  for(const [x,r] of [[-.16,.265],[.071,.192],[.225,.124],[.349,.084],[.441,.05]]){
   const {w,y}=shellSection(x,1),{h}=shellSection(x);
   lobe(p(x-r,y),p(x+r,y),w,coat,h/w);
  }
 }else{
  const shield=lobe(p(-.436,0),p(.436,0),.406,coat,.685);
  if(shield)shield.seaForm={tag:[L,0,L,shieldTag],frame:[0,0,phase,0]};
 }

 // Six short, backward-raked spines along the keel and smaller teeth
 // at the edge. Their bases lie just inside the same transverse cuts.
 for(const [x,h,lean] of [[-.427,.032,-.05],[-.294,.043,-.036],[-.178,.056,-.02],
  [.017,.036,-.012],[.12,.016,.008],[.242,.027,.018]]){
  const s=shellSection(x),y=s.y+s.h;
  link(p(x,y-.018),p(x+lean,y+h),.019+.22*h,.004,coat,mix(coat,straw,.6),.34);
 }
 for(const side of [-1,1]){
  const q=(x,y,w)=>p(x,y,w*side);
  if(fine)for(const [x,dx,rise,rake] of [[-.413,-.051,.021,.047],[-.308,-.03,.038,.063],
    [-.148,-.015,.025,.048],[-.012,.004,.029,.065],[.079,.016,.022,.035],[.219,.033,.022,.036]]){
   const s=shellSection(x,.955),y=s.y+s.h;
   const pale=mix(silt,horn,.22+.46*grain());
   link(q(x,y-.014,s.w-.016),q(x+dx,y+rise,s.w+rake),.014+.105*rake,.002,coat,pale,.7);
  }
  if(contact){
   let root=rostrum(0);
   for(const u of [.64,1]){
    const tip=rostrum(u);
    link(q(root.x,root.y,root.w),q(tip.x,tip.y,tip.w),root.r,tip.r,coat);
    root=tip;
   }
  }
  const pan=a.browse.eyes[side>0?1:0];
  const base=q(.285,.067,.122);
  const lens=q(.352-side*.028*sin(pan),.108,.184+side*.032*sin(pan));
  const stem=hypot(lens.x-base.x,lens.y-base.y,lens.z-base.z);
  const rim=.023*L/stem;
  link(base,along(base,lens,1-rim),.041,.019,umber,coat);
  lobe(along(base,lens,1-rim),along(base,lens,1+rim),.029,eye);
  if(fine){
   // A small brow, jointed feelers and folded mouthparts below the fork.
   link(q(.259,.126,.141),q(.365,.146,.166),.032,.008,coat,umber);
   const elbow=q(.467,.044,.12);
   link(q(.313,.022,.079),elbow,.013,.009,umber,straw);
   link(elbow,q(.651,.062,.182),.006,.0019,straw,horn);
   link(q(.193,-.074,.106),q(.321,-.031,.074),.048,.031,umber,silt);
   link(q(.321,-.031,.074),q(.391,.019,.029),.031,.01,silt,straw);
   link(q(.327,-.022,.061),q(.453,.008,.061),.014,.005,straw);
  }
 }
 // Minute bristles on the leading edges of the arms and walking legs.
 // Use the local axes of the section so the roots turn with it.
 function fringe(u,v,r0,r1,n){
  if(!amount)return;
  const hair=randomSequence(seed+137*limb+n);
  const d=hypot(v.x-u.x,v.y-u.y,v.z-u.z),h=hypot(v.x-u.x,v.z-u.z);
  if(d<1e-7||h<1e-7)return;
  const c=(v.x-u.x)/h,s=(v.z-u.z)/h;
  for(let i=0;i<n;i++){
   const t=hair(),r=r0+(r1-r0)*t,q=along(u,v,t);
   const angle=hair()*Math.PI*2;
   const at=(offset,sweep)=>{
    const x=sweep*h/d-offset*cos(angle)*(v.y-u.y)/d;
    return {x:q.x+L*(c*x-s*offset*sin(angle)),y:q.y+L*(offset*cos(angle)*h/d+sweep*(v.y-u.y)/d),
     z:q.z+L*(s*x+c*offset*sin(angle))};
   };
   lobe(at(r*.89,0),at(r+.006+.016*hair(),.011),.0017,straw,1,.51,.69*amount);
  }
 }
 for(const foot of a.stride.feet){
  limb++;
  const hip={x:foot.hx,y:foot.hy,z:foot.hz},knee={x:foot.kx,y:foot.ky,z:foot.kz};
  // Short carpus, long narrow propodus and a hooked walking tip.
  const wrist=along(knee,foot,.238),ankle=along(knee,foot,.655);
  const bend=along(knee,foot,.87),nail=along(knee,foot,.961);
  wrist.y+=.016*L;ankle.y+=.038*L;bend.y+=.047*L;nail.y+=.027*L;
  const socket=along(hip,knee,.206),shaft=along(hip,knee,.784);
  link(hip,socket,.049,.035,peat,silt);
  link(socket,shaft,.036,.026,silt,coat);
  link(shaft,knee,.026,.034,coat,umber);
  link(knee,wrist,.032,.026,umber,coat);
  link(wrist,ankle,.026,.018,coat,umber);
  link(ankle,bend,.018,.012,umber,straw,.49);
  link(bend,nail,.012,.0065,straw,horn,.88);
  link(nail,foot,.0065,.0016,horn,ivory,1);
  if(fine){
   const ridge=along(socket,knee,.93);
   link(ridge,{...knee,y:knee.y+.045*L},.016,.004,umber,silt);
   fringe(shaft,knee,.026,.034,6);
   fringe(wrist,ankle,.026,.018,11);
  }
 }
 pick(a,(root,tip,reach,side,stroke)=>{
  limb++;
  const sx=-side*sin(a.yaw),sz=side*cos(a.yaw);
  const ik=solveTwoLinkIK(root.x,root.y,root.z,tip.x,tip.y,tip.z,.5*reach,.5*reach,sx,.07,sz);
  const k={x:ik.kx,y:ik.ky,z:ik.kz};
  // Open the opposed finger in a plane normal to the distal link.
  // The fixed finger ends exactly at the contact used to remove food.
  const dx=tip.x-k.x,dy=tip.y-k.y,dz=tip.z-k.z;
  const dot=(.42*sx*dx+dy+.42*sz*dz)/(dx*dx+dy*dy+dz*dz);
  const x=.42*sx-dot*dx,y=1-dot*dy,z=.42*sz-dot*dz;
  const scale=L/(hypot(x,y,z)||1);
  const claw=(t,h)=>{
   const q=along(k,tip,t);
   return {x:q.x+scale*h*x,y:q.y+scale*h*y,z:q.z+scale*h*z};
  };
  const gap=.039+.032*stroke;
  link(root,k,.044,.035,peat,umber);
  link(k,claw(.219,.006),.041,.032,umber,silt);
  const palm=claw(.467,.013);
  link(claw(.219,.006),palm,.032,.051,silt,umber);
  const finger=(base,arch,distal,end,r)=>{
   const a=along(base,arch,.69);
   link(base,a,r,.027,umber,silt);
   link(a,arch,.027,.018,silt,amber,.41);
   link(arch,distal,.018,.011,amber,horn,.82);
   link(distal,end,.011,.002,horn,ivory,1);
  };
  finger(palm,claw(.724,-.028),claw(.914,-.019),tip,.037);
  finger(claw(.456,.04),claw(.703,.048+gap*.73),claw(.895,.03+gap),claw(.99,gap),.029);
  fringe(root,k,.044,.035,20);
  fringe(claw(.219,.006),palm,.032,.051,12);
 });

 // A short nap broken by longer guard bristles around the lateral rim.
 // Sample the shell itself, including the two grooves. Grow the same
 // sequence progressively as the hairs become large enough to resolve.
 if(!amount||contact)return;
 for(let i=0;i<amount*680;i++){
  const x=-.456+.878*fuzz(),theta=3.2*(fuzz()-.5),s=shellSection(x,sin(theta));
  const l=(.009+.018*fuzz()**4)*(1+.68*Math.abs(sin(theta)));
  const dx=.02*(fuzz()-.84)+x*l,base=s.y+s.h;
  // Start just inside the shell normal, even on the nearly vertical rim.
  const root=p(x,base-.004*cos(theta),s.w-.004*sin(theta));
  const tip=p(x+dx,base+l*cos(theta),s.w+l*sin(theta));
  const fiber=fuzz()<.56?peat:straw;
  lobe(root,tip,.0017+.0015*fuzz(),fiber,1,.53,.75*min(1,amount*680-i));
 }
}
