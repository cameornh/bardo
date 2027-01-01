// Fractions of bill-to-tail length. Local axes run forward, up and across.
// Share the resting landmarks with the editable specimens.
import {fishingBill,fisherForms} from './fishing-bill.js';
import {billBed,birdAnatomy,faceFrame,featherGrowth,liveBirdForms,tailHalfSpan,tailVaneWidth} from './shorebird-form.js';
import {updateCurveSize} from './curve-stroke.js';

export const beachBirds={
 'semipalmated-plover':{head:[.224,.221],radius:.118,bill:.088,depth:.016,tail:.455,wing:.422,shortBill:true},
 'ruddy-turnstone':{head:[.249,.183],radius:.097,bill:.119,depth:.021,tail:.492,wing:.428,turnstone:true},
 willet:{head:[.246,.210],radius:.097,bill:.188,depth:.017,tail:.45,wing:.405},
 sanderling:{head:[.249,.157],radius:.097,bill:.174,depth:.014,tail:.463,wing:.436},
 'snowy-plover':{head:[.224,.218],radius:.118,bill:.103,depth:.012,tail:.46,wing:.416,brokenBand:true},
 'wilsons-plover':{head:[.218,.234],radius:.118,bill:.147,depth:.023,tail:.488,wing:.445}
};
const mix=(a,b,t)=>a+t*(b-a);
const ramp=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const add=(p,d,k)=>p.map((v,i)=>v+k*d[i]);
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=d=>{const l=Math.hypot(...d)||1;return d.map(x=>x/l);};
const dark=[.013,.012,.013],pale=[.774,.766,.725],quill=[.048,.043,.041];
const forward=[1,0,0],up=[0,1,0],across=[0,0,1];

export function beachBirdPose(a,day=15,probeDepth){
 const p=beachBirds[a.speciesId],plover=p.brokenBand||p.shortBill||a.speciesId==='wilsons-plover';
 const growth=Number.isFinite(a.plumageAge)?featherGrowth(a.plumageAge,a.natalSite?.plan?.young):null;
 const adult=growth?.face??1,wing=growth?.wing??1;
 const seed=(a.len*727.3)%1;
 // Approximate molt windows. Keep individuals distinct and phase changes
 // gradual. Breast band pigment follows the existing plover sex and age.
 const shift=18*(seed-.5);
 const plumage=plover?(a.sex==='F'?.42:1)*ramp(42,89,day)*(1-ramp(205,266,day)):
  ramp(82,144,day+shift)*(1-ramp(184,249,day+shift));
 const probe=probeDepth??Math.max(0,a.bipedRig?.neckPitch??0);
 const peck=probeDepth!=null||a.bipedRig?.motion&&probe>0||a.state==='pecking'||a.state==='probing';
 const dip=peck?ramp(.04,.72,probe):0;
 const beg=a.begPose||0, look=(a.gazeWeight||0)*(1-dip)*(1-beg*.85);
 const az=mix(a.headYaw||0,a.gazeYaw||0,look);
 const tilt=-.078+(a.gazePitch||0)*look+beg*.68-(peck?1.13*dip:probe*.87);
 const radius=mix(.132,p.radius,adult),bill=mix(.076,p.bill,adult);
 const pitch=Math.atan(a.pitch||0),roll=Math.atan(a.roll||0);
 const spread=a.bipedRig?.spread??(a.airborne?1:a.wingPractice||0);
 const h=mix(.177,p.head[0],adult)+.048*spread+dip*.095-(a.tucked?.05:0);
 const rest=mix(.197,p.head[1],adult)+beg*.06-.114*spread-(a.tucked?.048:0);
 // Solve for the head height at full reach, including the rotating bill
 // and the pitch of a running bird. A prey item on a slope can be above
 // or below the feet. Bound the extra neck excursion by body length.
 const lower=plover||p.turnstone||a.speciesId==='willet'||a.tucked||a.carried?0:.067*(1-spread);
 const length=a.len*(a.sizeScale??1),bed=billBed(a,length),target=a.attention;
 const dy=peck&&target?.kind==='prey'&&Math.hypot(target.x-a.x,target.z-a.z)<length*.7?
  Math.max(-.1,Math.min(.1,(target.y-bed)/length)):0;
 const contact=(bed-a.y)/length+lower+dy;
 const reach=(radius+bill)*Math.sin(tilt)-.017*Math.cos(tilt);
 const y=mix(rest-probe*.047,(contact+h*Math.sin(pitch)-reach+.004)/Math.cos(pitch),dip);
 return {p,plover,lower,adult,wing,plumage,seed,az,tilt,radius,bill,pitch,roll,head:[h,y,0],
  tail:mix(.214,p.tail,growth?.tail??1),spread};
}

function worldFrame(a,pitch,roll){
 const fx=Math.cos(a.yaw),fz=Math.sin(a.yaw);
 const c=Math.cos(pitch),s=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
 return ([x,y,z],k)=>{
  const h=y*cr+z*sr,w=z*cr-y*sr,f=x*c+h*s;
  return [k*(f*fx-w*fz),k*(h*c-x*s),k*(f*fz+w*fx)];
 };
}

// Both sight and contact use the drawn upper jaw. A hypothetical full dip
// gives a stance to aim for. Only the current pose can actually take a bite.
export function billLandmarks(a,probeDepth){
 if(fisherForms[a.speciesId])return fishingBill(a);
 if(!beachBirds[a.speciesId]){
  const p=birdAnatomy(a.speciesId,a.plumageAge,a.natalSite?.plan?.flight??a.natalSite?.plan?.young);
  const L=a.len*(a.sizeScale??1),c=Math.cos(a.yaw),s=Math.sin(a.yaw);
  const local=(f,y)=>[a.x+L*c*f,a.y+L*(y-(a.pitch||0)*f),a.z+L*s*f];
  const {headPoint,tilt,tip,neck}=faceFrame(a,p,L,local,probeDepth??a.bipedRig?.neckPitch??0);
  const at=(f,h)=>{const [x,y,z]=headPoint(f,h,0);return {x,y,z};};
  return {neck,eye:at(.27*p.head,.14*p.head),tip:tip?at(...tip):at(.9*p.head+1.04*p.bill,-.011+1.04*p.bill*tilt),
   radius:.12*p.head*L,length:p.bill*L};
 }
 const {p,head,lower,radius,bill,tilt,pitch,roll,az,adult}=beachBirdPose(a,undefined,probeDepth);
 const world=worldFrame(a,pitch,roll),L=a.len*(a.sizeScale??1);
 const ca=Math.cos(az),sa=Math.sin(az),ct=Math.cos(tilt+pitch),st=Math.sin(tilt+pitch);
 const dir=[ca*ct,st,sa*ct],up=[-ca*st,ct,-sa*st];
 const depth=p.depth*mix(.65,1,adult);
 function point(f,h){
  const [x,y,z]=world(add(add(head,dir,f),up,h),L);
  return {x:a.x+x,y:a.y+y-L*lower,z:a.z+z};
 }
 return {eye:point(.246*radius,.127*radius),tip:point(1.01*radius+bill,-.016+depth*.16),
  radius:depth*L,length:bill*L};
}

export function drawBeachBird(a,out,oval,density,dist,dimensions,day,gape=0,materials){
 density*=ramp(0,.88,a.hatchProgress??1);
 if(density<.002)return;
 const {p,plover,lower,adult,wing,plumage,seed,az,tilt,radius,bill,pitch,roll,head,tail,spread:normalSpread}=beachBirdPose(a,day);
 const L=dimensions.len,fx=Math.cos(a.yaw),fz=Math.sin(a.yaw);
 const c=Math.cos(pitch),s=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
 const world=worldFrame(a,pitch,roll);
 const local=([x,y,z])=>{
  const f=fx*x+fz*z,w=fx*z-fz*x,h=y*c+f*s;
  return [(f*c-y*s)/L,(h*cr-w*sr)/L,(h*sr+w*cr)/L];
 };
 const frame=[head[0],head[1],adult,seed],pose=[Math.cos(az),Math.sin(az),Math.cos(tilt+pitch),Math.sin(tilt+pitch)];
 const willet=a.speciesId==='willet';
 const back=p.turnstone||p.shortBill?a.color:p.brokenBand?[.481,.414,.337]:willet?[.265,.244,.211]:plover?[.205,.156,.114]:[.365,.383,.395];
 const legColor=p.turnstone||p.shortBill?a.accent:p.brokenBand?[.087,.084,.083]:willet?[.114,.148,.166]:plover?[.407,.255,.188]:dark;
 function shape(name,type,at,d,u,l,h,w,col,rough=.56){
  const [x,y,z]=world(at,L);
  const row=oval(out,a.x+x,a.y+y-L*lower,a.z+z,...world(d,L*l),...world(u,L*h),w/h,...col,density,.057,0,rough);
  if(row){
   row.micro=true;
   if(type===0||(type>=4&&type<=8)||type===10){
    row.materialId=materials?.feather??'bird-plumage';
    row.proceduralPigment=true;
   }else if(materials){
    // The same rounded primitive is used for the eyes, ankles and toes.
    row.materialId=name==='eye'?materials.eye:name==='bill'?materials.bill:materials.leg;
   }
   row.bird={name,tag:[type,p.shortBill?5:p.turnstone?4:p.brokenBand?3:willet?2:+plover,plumage,-9],frame,pose};
  }
 }
 function link(name,type,start,end,h,w,col,normal=up,lap=.5){
  const d=end.map((v,i)=>v-start[i]),len=Math.hypot(...d);
  if(len<.00001)return;
  const t=unit(d);
  let side=cross(t,normal);
  if(Math.hypot(...side)<.0001)side=cross(t,Math.abs(t[1])>.9?forward:up);
  const u=unit(cross(side,t));
  shape(name,type,add(start,d,.5),t,u,len*.5+lap*h,h,w,col);
 }
 // One covariance encloses the smooth union of breast, throat and skull.
 // Keep the soles, eyes, jaws and separate flight feathers articulated.
 const body=[(head[0]-.218)*.5,head[1]*.4,0];
 shape('body',0,body,forward,up,.312+body[0],.156+Math.abs(body[1]),.154,back);
 const ca=pose[0],sa=pose[1],ct=pose[2],st=pose[3];
 const gaze=[ca*ct,st,sa*ct],brow=[-ca*st,ct,-sa*st],ear=[-sa,0,ca];
 const face=(x,y,z)=>add(add(add(head,gaze,x),brow,y),ear,z);
 const root=face(radius*.79,-.016,0),depth=p.depth*mix(.65,1,adult);
 const jaw=(angle,offset,height,type)=>{
  const axis=add(gaze,brow,Math.tan(angle));
  const d=unit(axis),u=cross(ear,d);
  const l=(bill+radius*.22)*.5;
  shape('bill',type,add(add(root,brow,offset),d,l),d,u,l,height,depth*.88,dark,.31);
 };
 jaw(.09*gape,depth*.16,depth*.78,1);
 if(dist<12)jaw(.034-.34*gape-(a.begPose||0)*.48,-depth*.33,depth*.51,2);
 if(dist<6)for(const side of [-1,1]){
  const r=plover?.0195:.0153;
  shape('eye',3,face(.246*radius,.127*radius,side*.858*radius),gaze,brow,r,r*.94,r*.68,[.004,.0032,.003],.125);
 }
 if(dist>19&&normalSpread<.02)return;
 const rig=a.bipedRig;
 // A flexible fan follows the solved centreline used by collisions.
 // The dark subterminal band belongs to the same stretch of each vane.
 const chain=rig?.motion?.tail?.nodes;
 if(chain){
  const anatomy=liveBirdForms[a.speciesId],pairs=dist<5?5:3;
  const points=[local([-.20*fx*L,.045*L,-.20*fz*L]),...chain.map(q=>local([q.x-a.x,q.y-a.y,q.z-a.z]))];
  const width=tailVaneWidth(anatomy,normalSpread)*5/pairs;
  for(let j=.5-pairs;j<pairs;j++){
   const t=j/(pairs-.5);
   let prev;
   for(let i=0;i<points.length;i++){
    const pt=add(points[i],across,t*tailHalfSpan(anatomy,normalSpread,i/chain.length));
    pt[1]-=.009*t*t;
    if(i){
     const end=i===chain.length;
     const ink=end&&Math.abs(t)<.97;
     link('tail',7,prev,pt,.007,width,ink?quill:pale,up,1.25);
    }
    prev=pt;
   }
  }
 }else if(normalSpread>.02)link('tail',4,[-.18,.018,0],[-tail-.006,.043,0],.017,.054,quill);
 for(const side of [-1,1]){
  const feint=plover&&!a.airborne&&!a.carried&&a.distraction>0&&side===(a.sex==='M'?1:-1);
  const spread=feint?a.distraction:normalSpread;
  const fan=.022+.039*spread;
  if(!chain)link('tail',4,[-.16,.019,side*.014],[-tail,.037,side*fan],.018,.06,pale);
  if(spread>.02){
   // Span is measured tip-to-tip, including the body. The upper arm
   // and hand rotate around the same wrist and carry the same white bar.
   const {sh,wrist,tip}=beachWing(a,p,side,L,dimensions,spread,feint);
   link('arm',5,sh,wrist,.158,.026,back,forward,.49);
   if(dist<8){
    for(let j=0;j<6;j++){
     const f=(j+.5)/6;
     const root=sh.map((v,i)=>mix(v,wrist[i],f));
     const end=add(root,forward,-(.169+.025*Math.sin(f*Math.PI)));
     end[2]+=side*.026;
     // Keep each vane in the plane of the flapping arm.
     end[1]+=(end[2]-root[2])*(wrist[1]-sh[1])/(wrist[2]-sh[2]);
     link('secondary',7,root,end,.061,.005,quill,wrist.map((v,i)=>v-sh[i]),.17);
    }
   }
   // Overlap at the carpal joint only. Keep the tip at half the wingspan.
   const inward=unit(wrist.map((v,i)=>v-tip[i]));
   link('hand',6,add(wrist,inward,.096),tip,.132,.019,back,forward,0);
   if(dist<8)for(let j=0;j<7;j++){
    const f=j/6;
    const edge=(t,sweep)=>wrist.map((v,i)=>mix(v,tip[i],t)-(i===0?sweep:0));
    link('primary',7,edge(.01+f*.63,.03),edge(.22+.77*f,.193-.18*f*f),.037,.006,quill,forward,.28);
   }
  }else if(wing>.04){
   const end=mix(.15,p.wing,wing);
   link('fold',8,[.144,.041,side*.084],[-end,.051,side*.026],.092,.086,back,up,.06);
  }
  if(dist>=12||a.tucked||a.state==='incubating'||a.airborne&&!rig?.motion)continue;
  const leg=rig?.legs?.find(l=>l.side===side);
  if(!leg)continue;
  const joint=key=>local([leg[key+'X']-a.x,leg[key+'Y']-a.y+L*lower,leg[key+'Z']-a.z]);
  const hip=joint('hip'),ankle=joint('knee'),foot=joint('foot');
  // Pin planted toes to the contact point. Preserve the gait's swing lift.
  if(!rig.motion&&!leg.inSwing&&!a.carried){
   const push=local([0,.004-.005*L,0]);
   for(let j=0;j<3;j++)foot[j]-=push[j];
  }
  if(!rig.motion){
   hip[1]=-.095;
   hip[2]*=.68;
   ankle[0]=mix(ankle[0],foot[0],.31);
   ankle[2]=mix(ankle[2],hip[2],.63);
  }
  const thigh=add(hip,up,.045);
  link('thigh',10,thigh,add(hip,ankle.map((v,i)=>v-hip[i]),.64),.038,.033,pale,across,.18);
  link('leg',9,hip,ankle,.0085,.0085,legColor,across,.19);
  link('leg',9,ankle,foot,.0076,.0076,legColor,across,.29);
  if(dist>=4)continue;
  shape('joint',3,ankle,forward,up,.012,.013,.011,legColor);
  const toeX=Math.cos(leg.footYaw??a.yaw),toeZ=Math.sin(leg.footYaw??a.yaw);
  for(const toe of [-1,0,1]){
   const reach=.087-.027*Math.abs(toe);
   const end=add(foot,local([toeX*reach-toeZ*toe*.042,leg.inSwing?-.021:0,toeZ*reach+toeX*toe*.042]),L);
   link('toe',3,foot,end,.0044,.0053,legColor,up,.75);
  }
 }
}

// The editor works in stamps and mounted strokes. Sculpt at a finer scale
// for the eye and bill, then cancel it in the placement transform.
export function sculptBeachBird(id,body,stamp,mark,upHint){
 const p=beachBirds[id],plover=p.brokenBand||p.shortBill||id==='wilsons-plover';
 const [x,y]=p.head,r=p.radius,zoom=3.4,L=.29*zoom;
 const white='bird-plumage',back=p.brokenBand?'bird-slate':plover?'mole-crab-shell':'bird-slate',black='gull-hood-black';
 body.transform.scale=body.transform.scale.map(v=>v/zoom);
 const point=(f,h,s=0)=>[s*L,(.34+h)*L,f*L];
 const volume=(mat,at,l,h,w,blend=.012,mode='add')=>
  stamp('sphere',mode,point(...at),[w*L,h*L,l*L],mat,blend*L);
 const paint=(...args)=>volume(...args,0,'paint');
 const stroke=(key,at,dir,len,width,mat,taper=.71)=>
  mark(body,key,point(...at),dir,upHint,len*L,width,0,mat,'ribbon',1,taper);
 const leg=(name,at,points)=>{
  const material=p.brokenBand?black:p.turnstone||plover?'hermit-shell':black;
  if(!mark(body,name,point(...at),[0,-1,0],[0,0,1],L,.1,0,material,'curve'))return;
  const m=body.marks.at(-1),unit=L*body._sculptScale;
  Object.assign(m,{section:'tube',radius:unit*.008,twist:0,flatten:0,taper:0,flex:.08,
   points:points.map(([f,h,s,w])=>[f*unit,h*unit,s*unit,w])});
  updateCurveSize(m);
 };
 volume(white,[-.029,0],.273,.156,.149);
 volume(white,[-.171,.035],.179,.093,.105,.041);
 volume(white,[.117,.025],.133,.138,.124,.056);
 volume(white,[.109+.54*(x-.109),.014+.52*y],.109,.123,.102,.049);
 volume(white,[x,y],r*1.08,r,.9*r,.036);
 volume(back,[-.08,.087],.232,.074,.131,.016);
 paint(back,[x-.017,y+r],r*1.36,r*.61,r*1.34);
 if(p.turnstone){
  paint(black,[.225,.019],.088,.065,.137);
  paint(black,[x+.028,y-.021],.042,.055,.11);
 }else if(plover){
  paint(black,[x+.05,y+.094],.018,.059,.123);
  // The broken collar ends either side of the white breast.
  for(let i=-5;i<=5;i++){
   const t=i/5;
   if(p.brokenBand&&Math.abs(t)<.6)continue;
   paint(black,[.231-.128*t*t,.002+.077*t*t,.122*t],.053,.036,.044);
  }
 }
 for(const s of [-1,1]){
  const side=s>0?'r':'l';
  volume(back,[-.077,.052,.102*s],.201,.083,.057,.015);
  volume(back,[-.22,.052,.074*s],.134,.06,.05,.022);
  paint(back,[x-.045,y+.01,.079*s],.078,.028,.059);
  if(!plover)paint(black,[.085,.018,.141*s],.037,.029,.026);
  else if(p.brokenBand)paint(black,[x-.029,y+.002,.083*s],.048,.016,.046);
  else paint(black,[x+.055,y+.007,.083*s],.052,.013,.046);
  const eye=plover?.0195:.0153;
  volume('fauna-eye-gloss',[x+.246*r,y+.127*r,.858*r*s],eye,eye,.68*eye,.001);
  stroke('wing-'+side,[-.105,.068,.155*s],[-.22*s,-.045,-1],.225,.211,back);
  stroke('wing-tip-'+side,[-.245,.055,.119*s],[-.48*s,-.049,-1],p.wing-.22,.243,black);
  const stride=.049*s;
  leg('leg-'+side,[-.018,-.147,.055*s],[
   [0,0,0,1.2],[.063,-.036+stride*.36,-.009*s,1.14],[.073,-.034+stride*.36,-.009*s,1.34],
   [.183,.021+stride,-.017*s,.89],[.189,.03+stride,-.017*s,.93],[.19,.094+stride,-.018*s,.34]
  ]);
 }
 stroke('tail',[-.346,.03],[0,.052,-1],p.tail-.335,.58,white,.51);
 // The call animation hinges a second ribbon off this stroke when placed.
 stroke('bill',[x+r,y-.019],[0,-.08,1],p.bill,2*p.depth/p.bill,black,.81);
}

// Landmarks shared by the skin and the physical contact envelope.
export function beachWing(a,p,side,L,dimensions,spread,feint){
 const rig=a.bipedRig;
 const half=(dimensions.wingSpan||L*2)*.5/L;
 const flap=feint?-.52:rig?.wingFlap||0,outer=feint?-.57:rig?.wingOuterFlap??flap;
 const sh=[.012,.049,.083*side],wrist=[mix(-.16,.104,spread),.05+flap*half*.46*spread,side*(.105+(.49*half-.105)*spread)];
 const tip=[mix(-p.wing,-.231,spread),.049+outer*half*.81*spread,side*mix(.039,half,spread)];
 return {sh,wrist,tip};
}
