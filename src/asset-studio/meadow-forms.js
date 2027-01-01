import {solveTwoLinkIK} from './coastal-kinematics.js';
import {pick} from './meadow-grazers.js';
import {segmentPoint} from './meadow-frame.js';

const {sin,cos}=Math;
const peat=[.205,.111,.039],shell=[.407,.208,.076],umber=[.308,.153,.057],ochre=[.594,.327,.117],
 cream=[.819,.642,.422],horn=[.132,.066,.035],eye=[.024,.015,.009];
const stem=[.228,.302,.087],seed=[.402,.358,.096],moss=[.124,.153,.037],straw=[.632,.552,.246];
const between=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

// All endpoints are world-space. Presentation shifts the whole animal by
// the local display-bed correction. Contact passes use the unshifted pose.
export function grazerShape(a,out,span,dy=0,fine=true,visibility=1){
 const L=a.len*a.sizeScale,r=a.browse,hook=r.clasp;
 const p=(x,y,z=0)=>segmentPoint(a,x*L,y*L,z*L);
 const line=(u,v,radius,col,flat=1,trans=hook?.33:.03)=>{
  const e=span(out,u.x,u.y+dy,u.z,v.x,v.y+dy,v.z,L*radius,...col,visibility,
   .014,a.ashore?0:1,flat,col===eye?.19:.46,0,col===eye?0:trans);
  if(e){
   e.micro=e.bedAligned=true;
   e.materialId=col===eye?'fauna-eye-gloss':'crab-chitin';
   if(col!==eye&&radius>.025)e.mottle=true;
  }
 };
 if(hook)caprellid(a,p,line,fine);
 else carapace(a,p,line,fine);
 for(const f of a.stride.feet){
  const hip={x:f.hx,y:f.hy,z:f.hz},knee={x:f.kx,y:f.ky,z:f.kz};
  const ankle=between(knee,f,.71);
  line(hip,knee,hook?.013:.035,hook?stem:ochre,.92);
  line(knee,ankle,hook?.011:.029,hook?seed:shell,.95);
  line(ankle,f,hook?.007:.016,hook?moss:horn);
  if(fine){
   line(between(hip,knee,.78),between(knee,ankle,.16),hook?.014:.036,hook?moss:umber);
   line(between(knee,ankle,.64),between(ankle,f,.26),hook?.011:.026,hook?straw:ochre);
   if(hook)line(f,between(f,hip,.09),.005,peat);
   else{
    line(between(hip,knee,.59),between(hip,knee,.81),.033,umber);
    line(between(knee,ankle,.24),between(knee,ankle,.39),.029,ochre);
    line(ankle,between(ankle,f,.46),.022,peat);
   }
  }
 }
 pick(a,(u,v,reach,side,stroke)=>{
  const ik=solveTwoLinkIK(u.x,u.y,u.z,v.x,v.y,v.z,.5*reach,.5*reach,
   -side*sin(a.yaw),hook?.55:-.28,side*cos(a.yaw));
  const k={x:ik.kx,y:ik.ky,z:ik.kz},base=between(k,v,.34);
  const off=between(k,v,.73),h=hook?.064:.089;
  const thumb={x:off.x-.5*side*h*L*sin(a.yaw),y:off.y+h*L*(.81+.17*stroke),z:off.z+.5*side*h*L*cos(a.yaw)};
  line(u,k,hook?.019:.049,hook?stem:shell);
  line(k,base,hook?.024:.046,hook?moss:umber);
  line(base,between(k,v,.82),hook?.035:.064,hook?seed:ochre,.78);
  line(between(base,v,.43),v,hook?.013:.025,hook?straw:cream);
  line(between(base,v,.12),thumb,hook?.016:.031,hook?seed:shell);
  line(thumb,between(v,thumb,.14),hook?.009:.017,hook?peat:cream);
  if(fine)line(between(thumb,v,.53),v,hook?.006:.012,hook?horn:cream);
 });
}

function carapace(a,p,line,fine){
 // Broad branchial chambers narrow to a long, forked rostrum.
 line(p(-.47,0),p(.206,0),.421,umber,.54);
 line(p(-.37,.035),p(.303,.006),.302,shell,.61);
 line(p(-.305,.083),p(.232,.094),.219,shell,.65);
 for(const side of [-1,1]){
  const w=side;
  line(p(-.329,.048,.212*w),p(.204,.022,.158*w),.185,shell,.79);
  line(p(.159,.044,.071*w),p(.537,.066,.054*w),.058,ochre,.74);
  line(p(.379,.054,.037*w),p(.623,.072,.081*w),.029,umber);
  const glance=a.browse.eyes[side>0?1:0];
  const stalk=p(.319-.035*w*sin(glance),.113,.241*w+.047*sin(glance));
  line(p(.222,.032,.119*w),stalk,.044,ochre);
  line(between(p(.249,.047,.137*w),stalk,.69),between(stalk,p(.249,.047,.137*w),-.31),.035,eye);
  if(fine){
   line(p(.257,-.012,.079*w),p(.481,-.009,.155*w),.01,peat);
   line(p(.457,-.009,.144*w),p(.681,-.024,.261*w),.004,ochre);
  }
  if(!fine)continue;
  for(let j=0;j<5;j++){
   const u=-.34+.115*j,d=.312-.012*(j-2)**2;
   line(p(u,.032,w*d),p(u-.051,.142,w*(d+.15)),.031,umber);
  }
  for(let j=0;j<14;j++){
   const x=-.3+.031*j,z=.165+.078*sin(j*4.13);
   const y=.209-.42*(x+.064)**2-.34*z*z;
   line(p(x,y-.028,w*z),p(x+.018,y+.009,w*z),.014,j%4?umber:ochre);
  }
 }
 if(fine)for(let j=0;j<6;j++){
  const x=-.364+.113*j,h=.215-.72*(x+.047)**2;
  line(p(x,h-.052),p(x-.036,h+.075+.024*sin(j*3.7)),.031,umber);
 }
}

function caprellid(a,p,line,fine){
 // Three posterior segments carry the hooks. Two leaf-like gills on
 // each side sit beneath the arched, narrow front of the thorax.
 const spine=[[-.234,.01],[-.126,0],[-.02,0],[.103,.02],[.266,.049],[.46,.128],[.633,.17],[.729,.135]];
 for(let i=1;i<spine.length;i++){
  const tip=p(...spine[i]),root=p(...spine[i-1]),r=i===7?.046:i<4?.033:.025;
  line(root,tip,r,i%2?stem:seed);
  if(fine&&i<7){
   line(between(root,tip,.76),between(root,tip,1.13),r*.88,moss);
   line(between(root,tip,.61),between(root,tip,.77),r*.91,straw);
  }
 }
 const pan=.32*a.gazeYaw*a.gazeWeight||0;
 const head=(f,y,w)=>p(.644+f*cos(pan)-w*sin(pan),.165+y+f*(.26*a.gazePitch*a.gazeWeight||0),f*sin(pan)+w*cos(pan));
 for(const side of [-1,1]){
  for(const [x,y] of [[.124,.024],[.238,.051]])
   line(p(x,y,.025*side),p(x-.066,y-.102,.061*side),.03,seed,.61,.51);
  line(head(.031,-.008,.036*side),head(.063,-.021,.041*side),.017,eye);
  for(const k of [0,1]){
   const elbow=head(.217-.043*k,.043-.145*k,(.089+.047*k)*side);
   const tip=head(.392-.101*k,.157-.421*k,(.153+.06*k)*side);
   line(head(.049,-.026*k,.016*side),elbow,.011,seed);
   line(elbow,tip,.0057,straw);
   if(fine)for(let j=1;j<8;j++){
    const u=between(elbow,tip,j/8);
    const v=between(elbow,tip,(j+.45)/8);
    v.y-=.014*a.len*a.sizeScale;
    line(u,v,.0019,stem);
   }
  }
  if(fine){
   const elbow=head(.056,-.097,.074*side);
   line(head(-.021,-.017,.024*side),elbow,.013,moss);
   line(elbow,head(.123,-.114,.024*side),.016,seed);
   for(let i=0;i<6;i++){
    const u=.306+i*.054;
    line(p(u,.073+.39*(u-.306),.017*side),p(u-.021,.101+.39*(u-.306),.019*side),.005,seed);
   }
  }
 }
}
