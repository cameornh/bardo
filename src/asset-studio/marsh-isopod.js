import {isopodFrame} from './hopper-frame.js';

const {cos,sin}=Math;
const along=(u,v,t)=>u.map((x,j)=>x+(v[j]-x)*t);

export function marshIsopodFrame(a){
 const frame=isopodFrame(a),L=frame.length;
 // Narrow coxae under the lateral rims. Turn each socket with the
 // corresponding plate, including on a sloping bank.
 const first=frame.feet.at(-1).hip;
 for(const f of frame.feet){
  f.hipZ*=.31;f.up*=.38;f.rotate=true;
  f.grasping=f.hip===first;
  f.z*=f.grasping?.49:.42;
  if(!f.grasping)f.f*=.87;
  f.l1*=.62;f.l2*=f.grasping?.68:.62;
 }
 return {...frame,walker:'bank',base:.084*L,bodyRadius:.09*L,clearance:.027*L,sole:.007*L,
  reach:.133*L,stride:.093*L,stepTime:.053};
}

// The normalized sockets are independent of age and size. Share them
// between detail levels and the hand without rebuilding the leg rig.
const sockets=marshIsopodFrame({size:1}).feet;
const mid=(sockets[0].hip+sockets.at(-1).hip)/2,half=mid-sockets[0].hip;

// Cyathura polita. Positions in fractions of body length, excluding
// the feelers. The jaw and the head frame are also used during feeding.
export function marshIsopodShape(a,{point:p,head,jaw,turn},out,span,dy,fine){
 const L=a.size*a.sizeScale,t=a.pigment;
 const wax=[.49+.13*t,.415+.09*t,.307+.075*t],horn=[.64,.523,.362];
 const shell=[.221+.141*t,.236+.068*t,.186+.051*t],joint=[.17+.07*t,.164+.04*t,.117+.036*t];
 const slate=[.052,.061,.055],eye=[.008,.006,.004];
 function line(from,to,r,color,flat=1,rough=.4){
  const e=span(out,...from,...to,L*r,...color,1,.012,0,flat,rough);
  if(e){
   e.micro=true;e.skinParent=null;
   e.materialId=color===eye?'fauna-eye-gloss':a.bodyMaterial;
  }
  return e;
 }
 function shield(from,to,r,flat,id){
  const e=line(from,to,r,shell,flat,.34);
  if(e){
   e.spotPigment=slate;
   e.spotSeed=t+id*.381966;
  }
 }
 // A recessed, flexible ventral wall leaves the back and the seams
 // between neighbouring shields exposed. Each shield spans a leg pair.
 line(p(-.292,-.017),p(.325,-.017),.051,joint,.85);
 if(fine){
  for(const [i,f] of sockets.entries()){
   const u=f.hip,s=f.side,taper=((u-mid)/half)**2;
   const r=.078-.008*taper,w=.049-.005*taper;
   if(s<0)shield(p(u,.01,-w),p(u,.01,w),r,(.052-.003*taper)/r,i);
   // The lower edge sweeps backwards over the base of each leg.
   line(p(u+.028,.004,s*w),p(u-.045,-.015,s*(w+.009)),.014,wax,1.55);
   line(p(u-.015,-.008,s*w),p(u,f.up,f.hipZ),.0175,joint);
  }
 }else line(p(-.265,.006),p(.321,.006),.064,shell,.91);

 // Fused abdomen. A broad, rounded telson with an inner and an
 // outer paddle on each side forms a single overlapping tail fan.
 shield(p(-.24,0),p(-.369,-.008),.058,.83,7);
 shield(p(-.324,-.007),p(-.481,-.027),.043,.51,8);
 shield(head(.015,.005),head(.141,-.004),.058,.92,9);
 for(const s of [-1,1]){
  line(p(-.322,-.015,s*.034),p(-.469,-.031,s*.052),.024,wax,.5);
  if(!fine)continue;
  line(p(-.332,-.009,s*.045),p(-.444,-.022,s*.079),.019,shell,.62);
  line(p(-.357,-.011,s*.033),p(-.452,-.021,s*.052),.011,shell,.58);
  // Short inner feelers rise from the top of the face. The longer
  // outer pair diverge at the peduncle and taper to a fine flagellum.
  line(head(.068,-.019,s*.034),head(.126,-.033,s*.032),.021,wax,.84);
  line(head(.11,-.034,s*.033),jaw,.011,horn);
  line(head(.083,.028,s*.048),head(.102,.026,s*.047),.012,eye,1.12,.22);
  const base=head(.137,-.006,s*.03),bend=head(.179,-.003,s*.056);
  const wrist=head(.229,-.004,s*.083+.017*turn);
  line(head(.102,-.009,s*.025),base,.013,wax);
  line(base,bend,.0095,shell);
  line(bend,wrist,.0065,wax);
  line(wrist,head(.309,-.027,s*.119+.04*turn),.0034,joint);
  const club=head(.177,.033,s*.024);
  line(head(.119,.018,s*.014),club,.0075,wax);
  line(club,head(.251,.045,s*.042+.021*turn),.0042,joint);
 }
 if(!fine)return;
 for(const [i,f] of (a.stride?.feet??[]).entries()){
  const {grasping:front,side,pole}=sockets[i];
  const root=[f.hx,f.hy+dy,f.hz],knee=[f.kx,f.ky+dy,f.kz],foot=[f.x,f.y+dy,f.z];
  const c=cos(f.yaw),s=sin(f.yaw);
  const offset=(q,x,h,z)=>[q[0]+L*(x*c-z*s),q[1]+L*h,q[2]+L*(x*s+z*c)];
  line(root,knee,front?.014:.009,shell);
  line(root,along(root,knee,.57),front?.016:.012,wax);
  if(front){
   // The enlarged palm and its folded claw end at the same load
   // point as the two-link solution, even when the leg loses support.
   const heel=along(knee,foot,.16);
   const hook=offset(foot,.028,.04,side*.006);
   const claw=offset(foot,.026,.012,side*.005);
   line(knee,heel,.015,wax);
   line(heel,hook,.0215,shell,.82);
   line(hook,claw,.0085,horn);
   line(claw,foot,.0055,joint);
   line(foot,along(foot,heel,.27),.004,horn);
  }else{
   // The narrow terminal article folds inward from the outside of
   // the shank. Keep its point on the planted or swinging foot.
   const ankle=offset(along(knee,foot,.84),pole*.018,0,side*.014);
   line(knee,ankle,.0061,shell);
   line(knee,along(knee,ankle,.59),.0087,wax);
   line(ankle,foot,.0046,joint);
  }
 }
}
