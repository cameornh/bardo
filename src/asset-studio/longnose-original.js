// Original meadow crab from a763300, isolated for comparison and restoration.
import {solveTwoLinkIK} from './coastal-kinematics.js';
import {pick} from './meadow-grazers.js';
import {segmentPoint} from './meadow-frame.js';

const {sin,cos}=Math;
const peat=[.205,.111,.039],shell=[.407,.208,.076],umber=[.308,.153,.057],ochre=[.594,.327,.117],
 cream=[.819,.642,.422],horn=[.132,.066,.035],eye=[.024,.015,.009];
const between=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

// All endpoints are world-space. Presentation shifts the whole animal by
// the local display-bed correction. Contact passes use the unshifted pose.
export function originalLongnose(a,out,span,dy=0,fine=true,visibility=1){
 const L=a.len*a.sizeScale;
 const p=(x,y,z=0)=>segmentPoint(a,x*L,y*L,z*L);
 const line=(u,v,radius,col,flat=1,trans=.03)=>{
  const e=span(out,u.x,u.y+dy,u.z,v.x,v.y+dy,v.z,L*radius,...col,visibility,
   .014,a.ashore?0:1,flat,col===eye?.19:.46,0,col===eye?0:trans);
  if(e){
   e.micro=e.bedAligned=true;
   e.materialId=col===eye?'fauna-eye-gloss':'crab-chitin';
   if(col!==eye&&radius>.025)e.mottle=true;
  }
 };
 carapace(a,p,line,fine);
 for(const f of a.stride.feet){
  const hip={x:f.hx,y:f.hy,z:f.hz},knee={x:f.kx,y:f.ky,z:f.kz};
  const ankle=between(knee,f,.71);
  line(hip,knee,.035,ochre,.92);
  line(knee,ankle,.029,shell,.95);
  line(ankle,f,.016,horn);
  if(fine){
   line(between(hip,knee,.78),between(knee,ankle,.16),.036,umber);
   line(between(knee,ankle,.64),between(ankle,f,.26),.026,ochre);
   line(between(hip,knee,.59),between(hip,knee,.81),.033,umber);
   line(between(knee,ankle,.24),between(knee,ankle,.39),.029,ochre);
   line(ankle,between(ankle,f,.46),.022,peat);
  }
 }
 pick(a,(u,v,reach,side,stroke)=>{
  const ik=solveTwoLinkIK(u.x,u.y,u.z,v.x,v.y,v.z,.5*reach,.5*reach,
   -side*sin(a.yaw),-.28,side*cos(a.yaw));
  const k={x:ik.kx,y:ik.ky,z:ik.kz},base=between(k,v,.34);
  const off=between(k,v,.73),h=.089;
  const thumb={x:off.x-.5*side*h*L*sin(a.yaw),y:off.y+h*L*(.81+.17*stroke),z:off.z+.5*side*h*L*cos(a.yaw)};
  line(u,k,.049,shell);
  line(k,base,.046,umber);
  line(base,between(k,v,.82),.064,ochre,.78);
  line(between(base,v,.43),v,.025,cream);
  line(between(base,v,.12),thumb,.031,shell);
  line(thumb,between(v,thumb,.14),.017,cream);
  if(fine)line(between(thumb,v,.53),v,.012,cream);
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
