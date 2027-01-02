import {tissueEllipsoid} from './tissue-ellipsoid.js';
import {jointExtent} from './wildlife-anatomy.js';
import {plateTag} from './isopod-surface.js';

const {cos,sin}=Math;
const along=(a,b,t)=>a.map((x,i)=>x+t*(b[i]-x));

// Cyathura polita, in lengths from the telson to the front of the head.
// The long first three pereonites bear forward-reaching legs. The other
// four shorten towards the pleon and carry back-swept walking legs.
// Rostral margin, caudal margin, half breadth, foot (fore, out), links, knee pole.
const thorax=[
 [.422, .297,.046, .486,.060,.053,.114, .13],
 [.297, .180,.051, .348,.065,.052,.103, .24],
 [.180, .078,.053, .205,.108,.042,.121,-.36],
 [.078,-.043,.055,-.045,.131,.049,.131, .50],
 [-.043,-.151,.058,-.157,.138,.046,.135, .60],
 [-.151,-.245,.058,-.275,.132,.044,.137, .51],
 [-.245,-.320,.057,-.398,.110,.043,.147, .44]
];

export function marshIsopodFrame(a){
 const L=a.size*(a.sizeScale??1),feet=[];
 // Preserve hind-to-front indexing of the saved contact histories.
 for(const side of [-1,1])for(let i=thorax.length-1;i>=0;i--){
  const [fore,aft,w,x,z,arm,shin,pole]=thorax[i];
  feet.push({hip:(fore+aft)*.5*L,up:-.018*L,hipZ:w*.76*side*L,rotate:true,
   f:x*L,z:z*side*L,l1:arm*L,l2:shin*L,pole,outward:side*(i<2?.18:.14),
   grasping:i===0,pair:i%2?-side:side,side});
 }
 return {walker:'bank',tailless:true,feet,length:L,span:.49*L,root:0,tailSpan:0,
  massFraction:0,base:.084*L,reach:.133*L,bodyRadius:.067*L,inertia:.09*L*L,
  stride:.078*L,clearance:.025*L,stepTime:.053,solverHz:180,maxTurn:8,sole:.003*L,
  contactTolerance:.136*L,turnResponse:19,variableCadence:true};
}

const sockets=marshIsopodFrame({size:1}).feet;
const cuticle=[1.408,.95,.23,.74];
const pearl=[.85,.733,.566],amber=[.48,.267,.103],eye=[.022,.013,.008];

export function marshIsopodShape(a,{point:p,head,jaw,turn,lift,pitch},out,span,dy,fine){
 const L=a.size*a.sizeScale,t=a.pigment;
 const sepia=[.128+.122*t,.068-.012*t,.038-.019*t];
 function line(from,to,r,color=pearl,flat=1,rough=.41){
  const e=span(out,...from,...to,L*r,...color,1,.012,0,flat,rough);
  if(e){
   e.micro=true;e.skinParent=null;
   e.materialId=color===eye?'fauna-eye-gloss':a.bodyMaterial;
  }
  return e;
 }
 function article(from,to,r,color=pearl,density=3060,flat=1,cup=0,band=-.93,taper=.19){
  tissueEllipsoid(line(from,to,r,color,flat),density,cup,cuticle,band,taper);
 }
 // The transverse Gaussian carries one continuous wall, including the
 // turned-down skirts. Reserve room for the end caps added by span().
 function plate(at,u,h,w,r,id){
  const side=w/jointExtent(w,r);
  const e=line(at(u,h,-side),at(u,h,side),r,sepia,.79*w/r,.37);
  if(!e)return;
  const seed=t+id*.381966;
  if(id>0&&id<=7){
   e.spotPigment=sepia;e.spotSeed=seed;
  }
  const tilt=id===0?pitch+Math.atan(lift):pitch;
  e.soft=.5;
  e.seaForm={tag:[w*L,r/w,w*.79*L,plateTag],frame:[id,id===8?1370:1940,seed,tilt],optics:cuticle};
 }
 plate(head,.133,.006,.043,.043,0);
 for(const [i,[fore,aft,w]] of thorax.entries()){
  const u=(fore+aft)*.5;
  plate(p,u,.01,w,(fore-aft)*.5+.001,i+1);
  if(fine){
   // Flexible joint visible through the narrow gaps between shields.
   const end=p(fore+.012,.007);
   article(p(fore-.012,.006),end,w*.82,pearl,1180,.82,0,0,0);
  }
 }
 plate(p,-.355,.007,.055,.038,8);
 // Broad central tongue, paired inner blades and overlapping lateral
 // covers. The cupped blades scatter less at their thin free edges.
 article(p(-.367,.001),p(-.486,-.015),.042,[.419,.126,.027],3090,.46,.24,-.96,-.14);
 for(const s of [-1,1]){
  const tail=p(-.386,.003,s*.028);
  article(tail,p(-.474,-.018,s*.064),.031,[.599,.072+.12*t,.009+.011*t],3510,.46,.18,-1,-.21);
  article(p(-.372,.01,s*.036),p(-.450,.004,s*.088),.012,amber,2760,.54,.23);
  if(!fine)continue;
  article(p(-.383,.014,s*.026),p(-.442,.01,s*.078),.0034,[.39,.158,.034],3970);
  for(let j=0;j<13;j++){
   const angle=(j+.3)*.12,z=sin(angle)*s,x=cos(angle),edge=.018+.006*sin(j*8);
   const u=-.443-.052*x+.013*sin(2*angle)**2,w=.079*z;
   article(p(u+.012*x,-.014,w*.87),p(u-edge*x,-.018,w+edge*z),.0016,amber,12200,1,0,0,.42);
  }
  // Eyes lie almost flush with the anterolateral corners.
  line(head(.142,.022,s*.036),head(.148,.022,s*.036),.0032,eye,.9,.22);
  article(head(.104,-.014,s*.023),head(.151,-.038,s*.018),.014);
  article(head(.145,-.035,s*.017),jaw,.009,amber);
  const base=head(.157,.001,s*.024),elbow=head(.192,.004,s*.048);
  const wrist=head(.229,.002,s*.076+.016*turn);
  article(base,elbow,.0115,amber);
  article(elbow,wrist,.0086,[.352,.179,.057],4700);
  // Short sensory setae fan away from the peduncle.
  for(let j=0;j<4;j++){
   const base=along(elbow,wrist,.21+.21*j);
   article(base,head(.195+j*.01,.011,s*(.076+.005*j)),.00135,amber,10500,1,0,0,.54);
  }
  article(wrist,head(.264,-.013,s*.101+.032*turn),.0055,amber,4330,1,0,-.93,.65);
  const inner=head(.197,.021,s*.021);
  article(head(.156,.015,s*.015),inner,.009);
  article(inner,head(.245,.025,s*.036+.014*turn),.0051,amber,4370,1,0,-.93,.63);
 }
 if(!fine)return;
 for(const [i,f] of (a.stride?.feet??[]).entries()){
  const {side,grasping,f:rest,hip}=sockets[i],fore=Math.sign(rest-hip);
  const root=[f.hx,f.hy+dy,f.hz],knee=[f.kx,f.ky+dy,f.kz],tip=[f.x,f.y+dy,f.z];
  const c=cos(f.yaw),s=sin(f.yaw);
  const bend=(q,x,h,z)=>[q[0]+L*(x*c-z*side*s),q[1]+L*h,q[2]+L*(x*s+z*side*c)];
  article(root,knee,grasping?.016:.013,[.504,.288,.113],3980,1,0,-.82,-.17);
  if(grasping){
   // The pointed dactyl folds against the long swollen palm. Its tip
   // remains the load-bearing contact even when the hand moves the body.
   const hinge=bend(tip,.017,.028,.005);
   const palm=bend(along(knee,hinge,.65),0,.004,.003);
   article(knee,palm,.015,[.582,.337,.14],4010,.87,0,-1,.13);
   article(along(knee,palm,.64),hinge,.012,[.51,.253,.059],3980,.78,0,-.94,.62);
   const hook=bend(tip,.014,.011,.002);
   article(hinge,hook,.0054);
   article(hook,tip,.0036,amber,9400);
  }else{
   const ankle=bend(tip,.012*fore,.022,.012);
   const mid=bend(along(knee,ankle,.46),-.003*fore,.005,.004);
   article(knee,mid,.0084,[.258,.121,.039],5350);
   article(mid,ankle,.0067,[.307,.152,.046],4900);
   const hook=bend(tip,.011*fore,.007,.006);
   article(ankle,hook,.0047,amber,5640);
   article(hook,tip,.0032,amber,8650,1,0,-.88,.64);
  }
 }
}
