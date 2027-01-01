import {tissueEllipsoid} from './tissue-ellipsoid.js';
import {longnoseShape} from './longnose-form.js';
import {solveTwoLinkIK} from './coastal-kinematics.js';
import {pick} from './meadow-grazers.js';
import {segmentPoint} from './meadow-frame.js';

const {sin,cos}=Math;
const peat=[.205,.111,.039],horn=[.132,.066,.035],eye=[.024,.015,.009];
const stem=[.243,.438,.092],seed=[.48,.466,.146],moss=[.167,.224,.071],straw=[.761,.708,.399];
const cuticle=[1.407,.92,.24,.58],hookExtinction=5100;
const between=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

export function grazerContacts(a,out,span){
 if(a.browse.clasp)grazerShape(a,out,span);
 else longnoseShape(a,out,span,{contact:true});
}

// All endpoints are world-space. Presentation shifts the whole animal by
// the local display-bed correction. Contact passes use the unshifted pose.
export function grazerShape(a,out,span,dy=0,fine=true,visibility=1,pixels=0){
 if(!a.browse.clasp)return longnoseShape(a,out,span,{dy,fine,visibility,pixels});
 const L=a.len*a.sizeScale;
 const p=(x,y,z=0)=>segmentPoint(a,x*L,y*L,z*L);
 const line=(u,v,radius,col,flat=1,extinction=2410)=>{
  const lens=col===eye;
  const e=span(out,u.x,u.y+dy,u.z,v.x,v.y+dy,v.z,L*radius,...col,visibility,
   .014,a.ashore?0:1,flat,lens?.17:.39);
  if(!e)return;
  e.micro=e.bedAligned=true;
  e.materialId=lens?'fauna-eye-gloss':'crab-chitin';
  // The short path through fine threads lets more light through.
  if(!lens)tissueEllipsoid(e,extinction,0,cuticle,.25);
 };
 caprellid(a,p,line,fine);
 for(const f of a.stride.feet){
  const hip={x:f.hx,y:f.hy,z:f.hz},knee={x:f.kx,y:f.ky,z:f.kz};
  const ankle=between(knee,f,.71);
  line(hip,knee,.013,stem,.92);
  line(knee,ankle,.011,seed,.95);
  line(ankle,f,.007,moss);
  if(fine){
   line(between(hip,knee,.78),between(knee,ankle,.16),.014,moss);
   line(between(knee,ankle,.64),between(ankle,f,.26),.011,straw);
   line(f,between(f,hip,.09),.005,peat,1,hookExtinction);
  }
 }
 pick(a,(u,v,reach,side,stroke)=>{
  const ik=solveTwoLinkIK(u.x,u.y,u.z,v.x,v.y,v.z,.5*reach,.5*reach,
   -side*sin(a.yaw),.55,side*cos(a.yaw));
  const k={x:ik.kx,y:ik.ky,z:ik.kz},base=between(k,v,.34);
  const off=between(k,v,.73),h=.064;
  const thumb={x:off.x-.5*side*h*L*sin(a.yaw),y:off.y+h*L*(.81+.17*stroke),z:off.z+.5*side*h*L*cos(a.yaw)};
  line(u,k,.019,stem);
  line(k,base,.024,moss);
  line(base,between(k,v,.82),.035,seed,.78);
  line(between(base,v,.43),v,.013,straw);
  line(between(base,v,.12),thumb,.016,seed);
  line(thumb,between(v,thumb,.14),.009,peat,1,hookExtinction);
  if(fine)line(between(thumb,v,.53),v,.006,horn,1,hookExtinction);
 });
}

function caprellid(a,p,line,fine){
 // Three posterior segments carry the hooks. Two leaf-like gills on
 // each side sit beneath the arched, narrow front of the thorax.
 const spine=[[-.234,.01],[-.126,0],[-.02,0],[.103,.02],[.266,.049],[.46,.128],[.633,.17],[.729,.135]];
 for(let i=1;i<spine.length;i++){
  const tip=p(...spine[i]),root=p(...spine[i-1]),r=i===7?.046:i<4?.033:.025;
  line(root,tip,r,i%2?stem:seed);
 }
 const pan=.32*a.gazeYaw*a.gazeWeight||0;
 const head=(f,y,w)=>p(.644+f*cos(pan)-w*sin(pan),.165+y+f*(.26*a.gazePitch*a.gazeWeight||0),f*sin(pan)+w*cos(pan));
 for(const side of [-1,1]){
  for(const [x,y] of [[.124,.024],[.238,.051]])
   line(p(x,y,.025*side),p(x-.066,y-.102,.061*side),.03,seed,.61,1520);
  line(head(.031,-.008,.036*side),head(.063,-.021,.041*side),.017,eye);
  for(const k of [0,1]){
   const elbow=head(.217-.043*k,.043-.145*k,(.089+.047*k)*side);
   const tip=head(.392-.101*k,.157-.421*k,(.153+.06*k)*side);
   line(head(.049,-.026*k,.016*side),elbow,.011,seed,1,3130);
   line(elbow,tip,.0057,straw,1,3750);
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
