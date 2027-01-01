import {drawFisher} from './surface-fisher-form.js';
import {fisherForms} from './fishing-bill.js';
import {drawWader} from './wader-form.js';
import {waderFace} from './wader-neck.js';

// Distances are fractions of bill-to-tail length. The same anatomical landmarks
// drive the editable sculpt and the live, articulated covariance primitives.
export const shorebirdForms = {
 'laughing-gull': {width:.102, keel:.093, head:.083, neck:.253, crown:.165, bill:.123, tail:.47, chord:.125, wrist:.49, sweep:.27},
 'royal-tern':    {width:.106, keel:.09, head:.078, neck:.292, crown:.151, bill:.158, tail:.50, chord:.097, wrist:.45, sweep:.37},
 'snowy-plover': {slenderBill:true,width:.148,keel:.14,head:.118,neck:.224,crown:.218,bill:.102,tail:.36,chord:.147,wrist:.52,sweep:.224},
 'wilsons-plover': {slenderBill:true,width:.148,keel:.14,head:.109,neck:.218,crown:.209,bill:.109,tail:.35,chord:.145,wrist:.53,sweep:.23},
 'american-oystercatcher': {width:.126,keel:.13,head:.086,neck:.238,crown:.177,bill:.222,tail:.38,chord:.14,wrist:.54,sweep:.26},
 'sanderling':    {slenderBill:true,width:.148, keel:.142, head:.096, neck:.235, crown:.195, bill:.131, tail:.36, chord:.139, wrist:.55, sweep:.23}
};
export const liveBirdForms={...shorebirdForms,...fisherForms,
 redhead:{width:.164,keel:.146,head:.111,neck:.24,crown:.197,bill:.128,
  tail:.41,chord:.174,wrist:.5,sweep:.2,toe:.125,freeTail:.208,immersedDensity:800},
 'lesser-scaup':{width:.164,keel:.146,head:.106,neck:.225,crown:.191,bill:.134,
  tail:.405,chord:.169,wrist:.5,sweep:.2,toe:.119,freeTail:.205,immersedDensity:800},
 'blue-winged-teal':{width:.156,keel:.139,head:.096,neck:.246,crown:.189,bill:.135,
  tail:.43,chord:.165,wrist:.49,sweep:.198,toe:.087,freeTail:.23},
 'yellow-rumped-warbler':{slenderBill:true,width:.118,keel:.118,head:.089,neck:.201,crown:.167,bill:.078,
  tail:.56,chord:.14,wrist:.49,sweep:.19,toe:.06,freeTail:.36,tailSlope:.18,fan:[.065,.133]},
 'northern-mockingbird':{slenderBill:true,width:.108,keel:.108,head:.079,neck:.184,crown:.155,bill:.085,
  tail:.65,chord:.126,wrist:.49,sweep:.205,toe:.065,freeTail:.45,fan:[.068,.161]},
 'semipalmated-plover':{slenderBill:true,width:.148,keel:.15,head:.118,neck:.224,crown:.221,bill:.088,tail:.455,
  chord:.146,wrist:.526,sweep:.218,freeTail:.255,tailSlope:.04,fan:[.056,.117]},
 'ruddy-turnstone':{slenderBill:true,width:.15,keel:.157,head:.097,neck:.249,crown:.183,bill:.119,tail:.492,
  chord:.152,wrist:.52,sweep:.202,freeTail:.292,tailSlope:.045,fan:[.051,.092]},
 willet:{slenderBill:true,width:.149,keel:.154,head:.097,neck:.246,crown:.210,bill:.188,tail:.45,chord:.146,wrist:.54,sweep:.195},
 'great-blue-heron':{longNeck:true,width:.106,keel:.107,head:.046,neck:.293,crown:.443,arc:.476,bill:.168,tail:.356,
  chord:.202,wrist:.49,sweep:.122,toe:.11,restTilt:.026,watchDip:.055,
  plumage:{mantle:[.352,.413,.49],flight:[.077,.099,.15],neck:[.502,.425,.384],crest:[.013,.018,.032],
   scapular:[.522,.561,.601],rust:[.386,.22,.146],thigh:[.327,.266,.211],legs:[.119,.105,.08]}},
 'snowy-egret':{slenderBill:true,longNeck:true,width:.107,keel:.117,head:.054,neck:.338,crown:.308,arc:.432,bill:.165,tail:.365,chord:.168,wrist:.50,sweep:.114,toe:.118}
};
const mix=(a,b,t)=>a+(b-a)*t;
const ramp=(lo,hi,t)=>{const x=Math.max(0,Math.min(1,(t-lo)/(hi-lo)));return x*x*(3-2*x);};
const tint=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const chalk=[.92,.916,.885], ash=[.41,.45,.49], soot=[.034,.036,.043], buff=[.67,.55,.38], umber=[.30,.24,.17];
export function featherGrowth(age,fledge=43){
 // Schreiber & Schreiber's Florida series: remiges first, then rectrices;
 // patches of head and belly down persist after the mantle is feathered.
 const d=age*43/fledge;
 return {wing:ramp(8,42,d),tail:ramp(13,43,d),body:ramp(12,34,d),face:ramp(19,41,d)};
}
const fullyFeathered={wing:1,tail:1,body:1,face:1};

export function birdAnatomy(id,age=Infinity,fledge=43){
 const adult=liveBirdForms[id],growth=age===Infinity?fullyFeathered:featherGrowth(age,fledge);
 return {...adult,...growth,width:mix(.162,adult.width,growth.body),keel:mix(.157,adult.keel,growth.body),
  head:mix(.125,adult.head,growth.face),neck:mix(.196,adult.neck,growth.body),
  crown:mix(.224,adult.crown,growth.face),bill:mix(.077,adult.bill,.35*growth.body+.65*growth.face),
  tailLength:mix(.208,adult.tail,growth.tail)};
}

// Distance to the outer shaft at a station along a jointed tail,
// and the extra half-width of its vane, in body lengths.
export function tailHalfSpan(p,spread,t){
 return p?.fan?mix(.023,mix(p.fan[0],p.fan[1],spread??0),t):.057;
}

export function tailVaneWidth(p,spread){
 return p?.fan ? .016*(1+1.19*(spread??0)):0;
}

export const neckStroke={forward:.09,down:.10};
export function billProfile(p){
 return {hinge:.90*p.head,base:p.head*(p.slenderBill?.135:.23),
  height:p.head*(p.slenderBill?.145:.215),tip:p.head*.12};
}

// One convex breast leads into a shallower rear body, with the rump carried
// above the keel. The throat overlaps the breast throughout head movements.
function trunk(p,emit){
 emit(.027,-.006,0,mix(.15,.193,p.body),p.width,p.keel,'belly');
 emit(-.093,.021,0,mix(.139,.188,p.body),p.width*.83,p.keel*.72,'belly');
 emit(-.052,p.keel*.47,0,mix(.152,.196,p.body),p.width*.91,p.keel*.61,'back');
}

// Shared eye, head and upper bill transform for the long-billed birds.
// Feeding, sensing and the collision envelope all sample this neck.
// A bird can dip through its standing height and lean a little further.
// During takeoff or over deep water the substrate can leave this range.
export function billBed(a,L){
 const rig=a.bipedRig,bed=a.bedY??a.y;
 if(!rig?.motion)return bed;
 const reach=(rig.legH+.38*a.height)*(a.sizeScale??1)+L*neckStroke.down;
 return Math.max(a.y-reach,Math.min(a.y,bed));
}

export function faceFrame(a,p,L,point,probing){
 const flat=a.speciesId==='royal-tern'||p.slenderBill;
 const beg=a.begPose||0,look=(a.gazeWeight||0)*(1-ramp(.30,.84,probing))*(1-.85*beg);
 const poseYaw=mix(a.headYaw||0,a.gazeYaw||0,look),hfx=Math.cos(a.yaw+poseYaw),hfz=Math.sin(a.yaw+poseYaw);
 // The resting line of sight of a stalking bird falls below the horizon.
 const tuck=a.bipedRig?.spread??(a.airborne?1:0);
 const lower=p.longNeck?(1-look)*(1-beg)*(1-tuck)*(1-ramp(0,.62,probing)):0;
 const tilt=(a.gazePitch||0)*look+beg*.74-probing*1.10-(p.restTilt??(flat?.025:.13))-(p.watchDip??.35)*lower;
 const peck=a.bipedRig?.motion?probing>0:a.state==='pecking'||a.state==='probing';
 const contact=peck&&Number.isFinite(a.bedY)?ramp(.12,.72,probing):0;
 const neutral=p.crown+beg*.075-probing*neckStroke.down;
 const faceAt=p.neck+probing*neckStroke.forward;
 const floor=billBed(a,L);
 if(p.longNeck){
  const target=Math.max(floor,Math.min(a.y,a.strikeY??floor));
  const tip=[billProfile(p).hinge+1.04*p.bill,-.011];
  return waderFace(a,p,L,point,poseYaw,tilt,contact,neutral,faceAt,target,tip);
 }
 const level=(floor-a.y)/L+(.014-p.bill*tilt)+(a.bipedRig?.motion?faceAt*(a.pitch||0):0);
 const headLift=contact?mix(neutral,level,contact):neutral;
 const origin=point(faceAt,headLift,0);
 const headPoint=(f,y,s)=>[origin[0]+L*(hfx*f-hfz*s),origin[1]+L*y,origin[2]+L*(hfz*f+hfx*s)];
 return {beg,tilt,hfx,hfz,headPoint};
}

export function renderShorebird(a,out,tools,density,full,mid,detail,dimensions=a,gape=0,materials,day){
 const cover=(start,id)=>{
  if(id)for(let i=start;i<out.length;i++)out[i].materialId=id;
 };
 const torso=out.length;
 const {ellipsoid,span,segment,foot,primaries}=tools;
 const tern=a.speciesId==='royal-tern',plover=a.speciesId==='wilsons-plover'||a.speciesId==='snowy-plover',oyster=a.speciesId==='american-oystercatcher',sander=a.speciesId==='sanderling'||plover;
 const age=a.plumageAge??Infinity, juv=Number.isFinite(age);
 const p=birdAnatomy(a.speciesId,age,a.natalSite?.plan.flight??a.natalSite?.plan.young);
 const fx=Math.cos(a.yaw),fz=Math.sin(a.yaw),L=dimensions.len;
 const rig=a.bipedRig, probing=rig?.neckPitch||0, pitch=a.pitch||0,roll=a.roll||0;
 const emerge=ramp(0,.88,a.hatchProgress??1);
 density*=emerge;
 if(density<.002)return;
 const point=(f,y,s)=>[a.x+L*(fx*f-fz*s),a.y+L*(y-pitch*f+roll*s),a.z+L*(fz*f+fx*s)];
 if(p.lower)return drawFisher(a,p,L,point,s=>shorebirdWing(a,p,s,L,dimensions),
  out,tools,density,full,mid,detail,materials);
 if(p.longNeck){
  const {headPoint,tip,neck}=faceFrame(a,p,L,point,probing);
  return drawWader(a,p,L,point,headPoint,tip,neck,s=>shorebirdWing(a,p,s,L,dimensions),
   out,ellipsoid,{density,full,mid,detail,gape,materials,day});
 }
 const back=juv?tint(buff,tern?[.57,.55,.49]:[.38,.32,.27],p.body):oyster?[.13,.105,.089]:plover?[.52,.43,.32]:sander?[.63,.63,.60]:tern?[.69,.72,.74]:ash;
 const belly=juv?tint([.79,.69,.50],tern?chalk:[.82,.80,.74],p.body):chalk;
 const hood=juv?0:(a.hood??1);
 const head=juv?tint(buff,tern?chalk:[.65,.60,.54],p.face):tern||sander?chalk:tint(chalk,soot,hood);
 const bill=juv?tint([.15,.12,.10],tern?[.61,.39,.17]:[.16,.13,.12],p.face):oyster?[.97,.19,.024]:tern?[.90,.295,.025]:sander?soot:tint([.17,.12,.11],[.48,.046,.031],hood);
 const vector=(f,y,s)=>[L*(fx*f-fz*s),L*(y-pitch*f+roll*s),L*(fz*f+fx*s)];
 function lobe(f,y,s,long,wide,high,color){
  ellipsoid(out,...point(f,y,s),...vector(long,0,0),...vector(0,0,wide),high/wide,...color,density,.078,0,.48);
 }
 trunk(p,(f,y,s,l,w,h,key)=>lobe(f,y,s,l,w,h,key==='belly'?belly:back));
 if(!juv && a.speciesId==='snowy-plover')for(const side of [-1,1])lobe(.154,.06,.091*side,.067,.043,.043,soot);
 else if(!juv && (plover||oyster))lobe(.15,.055,0,.113,p.width*.91,.085,soot);
 const {beg,tilt,hfx,hfz,headPoint}=faceFrame(a,p,L,point,probing);
 function face(f,y,s,long,wide,high,col,slope=0,rough=.48){
  ellipsoid(out,...headPoint(f,y,s),L*hfx*long,L*slope,L*hfz*long,-L*hfz*wide,0,L*hfx*wide,high/wide,...col,density,.068,0,rough);
 }
 span(out,...point(.115,.022,0),...headPoint(-p.head*.26,-p.head*.13,0),...vector(0,0,p.head*.83),1.05,...belly,density,.065,0,.49);
 face(0,0,0,p.head*1.14,p.head*.88,p.head,head);
 if(tern||sander){
  const cap=juv?tint(umber,tern?soot:back,p.face):tern?soot:back;
  const extent=tern&&!juv?.64+.36*hood:1;
  face(-p.head*(.16+1-extent),p.head*(.35+.14*extent),0,p.head*1.05*extent,p.head*.85,p.head*.54,cap);
  if(tern&&full)for(let i=-1;i<=1;i++)face(-p.head*(1.14-.12*Math.abs(i)),p.head*.23,i*p.head*.28,p.head*.54,p.head*.21,p.head*.10,cap,p.head*.15);
 }
 cover(torso,materials?.feather);
 const mandibles=out.length;
 const {hinge:billBase,base,height,tip}=billProfile(p);
 // The maxilla lifts slightly. Both halves pivot in the moving head frame,
 // including a chick's raised begging pose. Keep the resting silhouette.
 const upper=tilt+.105*gape,thickness=1-.32*gape;
 face(billBase+p.bill*.31,-.01+p.bill*.30*upper,0,p.bill*.46,base,height*thickness,bill,p.bill*.46*upper,.24);
 face(billBase+p.bill*.72,-.011+p.bill*.72*upper,0,p.bill*.32,tip,p.head*.105*thickness,bill,p.bill*.32*(upper-(tern||sander?0:.17)),.24);
 if(gape>0){
  const angle=Math.atan(tilt-beg*.60)-(sander?.31:juv?.53:.49)*gape;
  const dx=Math.cos(angle)*p.bill,dy=Math.sin(angle)*p.bill;
  const jaw=(t,r,w,h)=>face(billBase+dx*t,-.012-.006*beg+dy*t,0,dx*r,p.head*w,p.head*h,bill,dy*r,.26);
  jaw(.32,.42,sander?.11:.17,sander?.07:.10);
  jaw(.70,.28,.09,.059);
 }else if(beg>.08)face(billBase+p.bill*.41,-.018+p.bill*.40*(tilt-beg*.60),0,p.bill*.51,p.head*.14,p.head*.09,bill,p.bill*.51*(tilt-beg*.60),.25);
 cover(mandibles,materials?.bill);
 if(full)for(const s of [-1,1]){
  if(!sander&&!tern&&!juv){
   const brow=out.length;
   for(const edge of [-1,1])face(p.head*.27,p.head*(.13+edge*.19),s*p.head*.818,p.head*.17,p.head*.084,p.head*.047,chalk);
   cover(brow,materials?.feather);
  }
  const eye=out.length;
  face(p.head*.27,p.head*.14,s*p.head*.84,p.head*(juv?.154:.126),p.head*.072,p.head*(juv?.152:.122),[.010,.009,.009],0,.12);
  cover(eye,materials?.eye);
 }
 const vanes=out.length;
 // Natal mottling is registered to the surface of the crown and scapulars.
 if(full&&juv&&p.face<.998){
  const seed=(a.natalIndex??0)*.91+(a.natalSite?.start??0)*.15;
  for(let i=0;i<14;i++){
   const u=.25+.70*((i+.5)/14),az=i*2.39996+seed,r=Math.sqrt(1-u*u);
   lobe(-.052+mix(.152,.196,p.body)*r*Math.cos(az)*1.13,
    p.keel*(.47+.68*u),p.width*r*Math.sin(az),.026,.018,.012,tint(umber,back,p.body));
  }
  for(let i=0;i<10;i++){
   const u=.28+.68*((i+.5)/10),az=i*2.39996+seed,r=Math.sqrt(1-u*u),c=Math.cos(az),s=Math.sin(az);
   face(r*c*p.head*1.13,u*p.head,r*s*p.head*.86,p.head*.215,p.head*.125,p.head*.09,tint(umber,head,p.face));
  }
 }
 for(const s of [-1,1]){
  const tailSpread=tern?.106:sander?.033:.064;
  const rear=p.tailLength-(tern?0:sander?.012:.02);
  span(out,...point(-.155,.025,s*.018),...point(-rear,.038,s*tailSpread*p.tail),...vector(0,0,tern?.026:.045),.24,...(juv?tint(buff,back,p.tail):chalk),density,.068,0,.48);
  if(juv&&!tern&&p.tail>.05)lobe(-rear+.022,.042,s*tailSpread*p.tail,.029,.039,.008,tint(back,soot,p.tail));
  const spread=rig?.spread??(a.airborne?1:a.wingPractice||0);
  if(spread>.02){
   const wing=shorebirdWing(a,p,s,L,dimensions);
   const sh=point(...wing.sh),wrist=point(...wing.wrist),tip=point(...wing.tip);
   const hand=wrist.map((x,i)=>mix(x,tip[i],.49));
   span(out,...sh,...wrist,...vector(p.chord,0,0),.18,...back,density,.065,0,.48);
   span(out,...wrist,...hand,...vector(p.chord*.83,0,0),.15,...back,density,.065,0,.48);
   span(out,...hand,...tip,...vector(p.chord*.47,0,0),.15,...(tern?back:soot),density,.065,0,.48);
   if(sander)span(out,...[sh[0]-fx*.055*L,sh[1]+.012*L,sh[2]-fz*.055*L],...hand,...vector(.039,0,0),.17,...chalk,density,.067,0,.49);
   if(detail>.002)primaries(out,a,density*detail,...wrist,...tip,fx,fz,L*p.chord);
  }else{
   const tip=mix(.065,tern?.55:sander?.32:.49,p.wing);
   const shoulder=point(.10,p.keel*.56,s*p.width*.61),wrist=point(-tip*.41,p.keel*.51,s*p.width*.83);
   span(out,...shoulder,...wrist,...vector(0,-.045,s*.040),.85,...back,density,.068,0,.48);
   span(out,...wrist,...point(-tip,p.keel*.26,s*.021),...vector(0,-.029,s*.032),.64,...tint(back,tern?ash:soot,p.wing*.90),density,.068,0,.48);
   if(detail>.002)for(let i=0;i<4;i++){
    const k=i/3, q=mix(.03,-tip*.40,k), y=p.keel*(.92-k*.41),side=s*p.width*(.55+k*.40);
    span(out,...point(q,y,side),...point(q-.07-p.wing*.072,y-.012,side*.93),...vector(0,.012,s*.018),.48,
     ...tint(back,juv?umber:belly,juv?.48:k*.12),density*detail,.10,0,.50);
   }
   if(sander)lobe(.082,.036,s*p.width*.87,.052,.021,.052,ash);
  }
 }
 cover(vanes,materials?.feather);
 if(mid&&!a.tucked&&(!a.airborne||rig?.motion)&&rig?.legs){
  const feet=out.length;
  const legs=sander||tern||juv?[.235,.185,.14]:[.23,.083,.07];
  for(const leg of rig.legs){
   const r=L*(sander?.012:.010);
   segment(out,leg.hipX,leg.hipY,leg.hipZ,leg.kneeX,leg.kneeY,leg.kneeZ,r,...legs,density,.07,0,.96,.33);
   segment(out,leg.kneeX,leg.kneeY,leg.kneeZ,leg.footX,leg.footY,leg.footZ,r*.79,...legs,density,.07,0,.96,.33);
   if(full)foot(out,leg,Math.cos(leg.footYaw??a.yaw),Math.sin(leg.footYaw??a.yaw),L*(sander?.088:.094),legs,density,!sander);
  }
  cover(feet,materials?.leg);
 }
}

export function sculptShorebird(id,body,stamp,mark,up){
 const p=birdAnatomy(id),tern=id==='royal-tern',sander=id==='sanderling'||id==='wilsons-plover'||id==='snowy-plover',oyster=id==='american-oystercatcher',gull=!tern&&!sander;
 const L=sander?.29:tern?.46:.40,stand=L*(sander?.33:.32);
 const pt=(f,y,s)=>[s*L,stand+y*L,f*L];
 function volume(f,y,s,l,w,h,material){
  stamp('sphere','add',pt(f,y,s),[w*L,h*L,l*L],material,.019*L);
 }
 trunk(p,(f,y,s,l,w,h,key)=>volume(f,y,s,l,w,h,key==='belly'?'bird-plumage':'bird-slate'));
 volume(p.neck*.65,p.crown*.48,0,.105,p.head*.80,p.crown*.65,'bird-plumage');
 volume(p.neck,p.crown,0,p.head*1.14,p.head*.88,p.head,gull?'gull-hood-black':'bird-plumage');
 if(!gull)volume(p.neck-p.head*.16,p.crown+p.head*.49,0,p.head*1.05,p.head*.85,p.head*.54,tern?'gull-hood-black':'bird-slate');
 if(id==='wilsons-plover'||oyster)volume(.15,.055,0,.113,p.width*.91,.085,'gull-hood-black');
 const mount=(name,at,dir,length,width,color,kind='ribbon',curl=0)=>mark(body,name,at,dir,up,length*L,width,curl,color,kind,1,.73);
 mount('bill',pt(p.neck+p.head,p.crown-.01,0),[0,gull?-.13:-.025,1],p.bill,.22,(tern||oyster)?'tern-bill-orange':gull?'crab-claw-red':'fauna-eye-gloss');
 for(const s of [-1,1]){
  const suffix=s>0?'r':'l',w=p.width*s;
  mount('eye-'+suffix,pt(p.neck+p.head*.27,p.crown+p.head*.14,s*p.head*.84),[s,.15,.25],.030,.51,'fauna-eye-gloss','dab');
  if(gull)mount('arc-'+suffix,pt(p.neck+p.head*.27,p.crown+p.head*.35,s*p.head*.8),[s,.1,.7],.034,.19,'bird-plumage');
  if(tern)mount('crest-'+suffix,pt(p.neck-p.head*.75,p.crown+p.head*.46,s*p.head*.28),[s*.14,-.23,-1],.09,.27,'gull-hood-black');
  mount('tail-'+suffix,pt(-.27,.033,s*.034),[s*(tern?.38:.14),.04,-1],p.tailLength-.25,tern?.23:.42,'bird-plumage');
  mount('wing-'+suffix,pt(.015,.046,w*.8),[s,.14,.09],sander?.55:.67,p.chord*2.3,'bird-slate','ribbon',-.09);
  mount('wing-tip-'+suffix,pt(-.04,.031,w*.82),[s*.96,.10,-p.sweep],sander?.91:1.26,p.chord*1.2,tern?'bird-slate':'gull-hood-black','ribbon',-.09);
  mount('leg-'+suffix,pt(.012,-p.keel*.88,w*.43),[0,-1,.08],stand/L-p.keel*.88,.086,gull?'crab-claw-red':'fauna-eye-gloss');
 }
}

// Landmarks shared by the skin and the physical contact envelope.
export function shorebirdWing(a,p,s,L,dimensions,spread=a.bipedRig?.spread??(a.airborne?1:a.wingPractice||0)){
 const rig=a.bipedRig;
 const half=(dimensions.wingSpan||L*2.6)*.5/L*(a.divePhase==='diving'?.45:1);
 const flap=rig?.wingFlap||0,outer=rig?.wingOuterFlap??flap;
 if(p.longNeck||p.lower){
  // The span includes the body. Resolve the vertical excursion out of
  // the available span and share the wrist with the contact envelope.
  const sh=[.048,.043,s*p.width*.60],w=half*p.wrist;
  const inner=w-Math.abs(sh[2]),hand=half-w;
  const lift=Math.max(-.9,Math.min(.9,flap+.15*(1-flap*flap)))*inner;
  const rise=hand*Math.max(-.92,Math.min(.92,2*outer-flap+.10*(1-outer*outer)));
  const radius=Math.sqrt(inner*inner-lift*lift),reach=Math.sqrt(hand*hand-rise*rise);
  const wrist=[mix(-.173,.092,spread),.043+lift*spread,sh[2]+s*radius*spread];
  const tip=[mix(-.359,-p.sweep,spread),wrist[1]+rise*spread,wrist[2]+s*reach*spread];
  return {sh,wrist,tip};
 }
 const sh=[.05,.045,s*p.width*.72];
 const wrist=[mix(-.19,.12,spread),.05+flap*.47*half*spread,s*(p.width*.70+half*p.wrist*spread)];
 const tip=[mix(p.freeTail?-.356:-.43,-p.sweep,spread),.045+outer*.81*half*spread,s*(p.width*.6+half*spread)];
 return {sh,wrist,tip};
}
