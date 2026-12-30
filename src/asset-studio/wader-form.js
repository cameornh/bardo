import {throatPoint,throatRadius} from './wader-neck.js';
import {birdMaterials} from './organism-materials.js';

const white=[.94,.933,.913],ivory=[.874,.861,.812];
const ink=[.009,.009,.015],gold=[.932,.495,.016];
const up=[0,1,0],zero=[0,0,0,0];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const add=(a,b,k)=>a.map((x,i)=>x+k*b[i]);
const lerp=(a,b,t)=>add(a,sub(b,a),t);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const unit=v=>{const length=Math.sqrt(dot(v,v));return v.map(x=>x/length);};

// The stated length includes the bill. Keep that empty reach out of
// the torso for both physical contact and drawing.
export function waderTrunk(p,body,link){
 link('breast',10,body(.233,-.009,0),body(-.327,.028,0),p.keel,p.width);
 link('crop',3,body(.312,.016,0),body(-.058,-.044,0),.101,.089);
 link('tail',10,body(-.118,.02,0),body(-p.tailLength,.012,0),.025,.075);
}

// A shaft follows its two actual endpoints. Use the same sections as
// beach birds for tapered vanes, mandibles, rounded joints and long legs.
// Their ray tests also serve the pointer, including the gaps between toes.
export function drawWader(a,p,L,body,face,tip,neck,wing,out,oval,options){
 const {density,full,mid,detail,gape,day}=options;
 const {feather,bill,leg,eye}={...birdMaterials,...options.materials};
 const coat=p.plumage,back=coat?.mantle??white,outer=coat?.flight??ivory;
 const ankle=coat?.legs??ink,toes=coat?.legs??gold;
 const rig=a.bipedRig,spread=rig?.spread??(a.airborne?1:0);
 const forward=[Math.cos(a.yaw),0,Math.sin(a.yaw)],side=[-forward[2],0,forward[0]];
 const normal=unit(sub(face(0,1,0),face(0,0,0)));
 // Stable ordinals within each tract. Opening a bill or folding a
 // wing must never reshuffle the down covering another part.
 const tracts={};
 function dress(row,name){
  const ordinal=tracts[name]??0;
  tracts[name]=ordinal+1;
  row.down={L,ordinal,rank:a.rank??.5};
 }
 function link(name,type,A,B,h,w,tint=white,material=feather,guide=up,opacity=1){
  const axis=sub(B,A),len=Math.hypot(...axis);
  if(len<1e-7||opacity<.002)return;
  const u=axis.map(x=>x/len);
  if(Math.abs(dot(u,guide))>.999)guide=Math.abs(u[1])<.9?up:side;
  const v=unit(add(guide,u,-dot(u,guide)));
  const row=oval(out,...lerp(A,B,.5),...axis.map(x=>.5*x),...v.map(x=>L*h*x),w/h,
   ...tint,density*opacity,.057,0,material===eye?.12:material===feather?.56:.29);
  if(!row)return;
  row.bird={name,tag:[type,-1,0,-9],frame:zero,pose:zero};
  row.materialId=material;
  row.proceduralPigment=type===10;
  if(material===feather)dress(row,name);
  row.micro=true;
  return row;
 }
 // A loose plume has no solid core. Its overlapping fans bend in
 // the tract plane and thin towards the end as the barbs spread.
 function spray(name,start,mid,end,r,outward,tint=white){
  const at=t=>lerp(lerp(start,mid,t),lerp(mid,end,t),t);
  for(let i=0;i<4;i++){
   const A=at(Math.max(0,i*.25-.11)),B=at(Math.min(1,(i+1)*.25+.11));
   const width=r*(1-.189*i);
   const span=unit(cross(outward,sub(B,A)));
   const row=link(name,3,A,B,width,.48*width,tint,feather,span,detail*(.67-.08*i));
   if(row){row.down.plume=true;row.soft=.82;}
  }
 }
 // The rising rump tapers into the tail. The neck starts inside the crop.
 waderTrunk(p,body,(name,type,A,B,h,w)=>link(name,type,A,B,h,w,
  !coat?white:name==='crop'?coat.neck:name==='tail'?outer:back));
 const {start,d,length,offset}=neck;
 const row=oval(out,...add(start,d,.5),...d.map(x=>.625*x),...neck.side.map(x=>.16*L*x),
  .079/.16,...(coat?.neck??white),density,.057,0,.52);
 if(row){
  row.bird={name:'throat',tag:[offset/L,length/L,neck.drift/L,-11.75],frame:zero,pose:zero};
  row.materialId=feather;row.micro=true;
  dress(row,'throat');
 }
 // Carry the eye and the wedge of bare lores on the same skull frame
 // as the bill tip used for sight and contact.
 const r=p.head;
 link('crown',10,face(-1.29*r,-.049*r,0),face(1.27*r,.085*r,0),.87*r,.84*r,white,feather,normal);
 const base=.43*r,hinge=face(base,-.002,0);
 link('bill',11,hinge,face(...tip,0),coat?.011:.0083,coat?.010:.0081,coat?a.accent:ink,bill,normal);
 if(mid){
  const angle=.36*gape,run=tip[0]-base;
  link('bill',11,face(base,-.013,0),face(base+.969*run*Math.cos(angle),-.0114-run*Math.sin(angle),0),
   coat?.008:.0057,coat?.009:.0072,coat?[.655,.269,.042]:[.033,.029,.025],bill,normal);
 }
 // A seasonal feather envelope on the crown, chest and scapulars.
 const summer=Math.max(0,Math.cos(2*Math.PI*((day??155)-138)/365));
 const plume=(.26+.74*summer)*(1-.68*spread);
 // The breast feathers grow around the lower bend and lie back towards
 // the crop. When the neck unfolds they sweep along its underside.
 const along=unit(sub(throatPoint(neck,.245),throatPoint(neck,.13)));
 const ventral=unit(cross(along,side)),lateral=cross(ventral,along);
 for(const s of [-1,1]){
  if(full){
   const x=.27*r,y=.14*r,z=.753*r;
   const cheek=(f,h,w)=>face(f,h,s*w);
   const skin=coat?[.485,.416,.158]:[.825,.324,.009];
   link('lore',2,cheek(x-.011,y-.003,z+.002),cheek(1.31*r,-.004,.004),.0104,.0055,skin,bill,normal);
   link('lore',2,cheek(x-.008,y-.008,z),cheek(1.09*r,-.014,.006),.004,.003,[.51,.168,.008],bill,normal);
   const orbit=(name,radius,zOffset,width,color,material)=>{
    link(name,3,cheek(x-radius,y,z+zOffset),cheek(x+radius,y,z+zOffset),
     radius,width,color,material,normal);
   };
   orbit('rim',.0109,-.0012,.0046,skin,bill);
   orbit('lid',.0096,.0016,.0047,ink,bill);
   orbit('iris',.0075,.0035,.0042,[.91,.468,.026],eye);
   orbit('pupil',.0048,.0062,.0032,[.003,.002,.002],eye);
  }
  if(coat&&mid){
   // The black supercilium broadens behind the eye and continues
   // into narrow occipital plumes in the moving head frame.
   link('brow',10,face(.034,.019,s*.029),face(-.066,.013,s*.024),.011,.009,coat.crest,feather,normal);
   link('shoulder',10,body(.174,.046,s*.095),body(.05,-.024,s*.129),.026,.014,coat.rust,feather);
   if(detail>.002)for(let i=0;i<3;i++){
    spray('crest',face(-.044,.021-i*.007,.027*s),face(-.105,.024-i*.012,s*.022),
     face(-.158-.036*plume+i*.013,-.069-i*.015,s*.026),.005,normal,coat.crest);
   }
  }
  if(!coat&&detail>.002)for(let i=0;i<9;i++){
   const f=i/8,t=.92+.068*Math.sin(3.8*i+s);
   spray('crest',face(-.007,.034-.015*f,.024*f*s),
    face(-.061,.047-.026*f,s*.041*f),
    face(-.058-plume*t*(.095+.006*f),-.036-plume*(.084+.019*f),s*(.014+.031*f)),
    .0045,sub(face(0,1,(.42+f)*s),face(0,0,0)));
  }
  if(spread<.44){
   const fold=1-spread/.44;
   link('fold',10,body(.179,.026,s*.073),body(-.367,.019,s*.047),.088,.065,
    back,feather,up,fold);
   // Shingle two ranks around the convex flank. Broad vanes lie flat
   // on this surface, with only their outer portions emerging.
   if(detail>.002)for(let i=0;i<9;i++){
    const t=i/8,theta=(.41-t)*2.11,h=Math.sin(theta),w=Math.cos(theta);
    const tangent=add(up.map(x=>x*w),side,-s*h);
    const shade=lerp(back,outer,.58+.32*Math.sin(3.64*i));
    link('quill',10,body(.022,.04+.078*h,s*(.056+.057*w)),
     body(-.349+.102*t*t,.028+.046*h-.022*t,s*(.032+.05*w)),.030,.005,
     shade,feather,tangent,detail*fold);
    link('covert',10,body(.134,.046+.055*h,s*(.052+.034*w)),
     body(-.24+.131*t*t,.031+.073*h,s*(.046+.056*w)),.031,.006,
     back,feather,tangent,detail*fold);
   }
  }
  if(spread>.02){
   const {sh,wrist,tip:end}=wing(s);
   const root=body(...sh),wristPt=body(...wrist),ext=body(...end);
   // Round the wrist between the two bones. Both rows of coverts turn
   // with the local airfoil, including when the primaries lag the wrist.
   function edge(t){
    const u=Math.max(0,Math.min(1,(t-.36)/.28));
    const inner=lerp(root,wristPt,2*t),outer=lerp(wristPt,ext,2*t-1);
    return lerp(inner,outer,u*u*(3-2*u));
   }
   const count=detail>.002?14:8,primaries=detail>.002?10:6;
   const chord=p.chord*spread,span=Math.hypot(...sub(ext,root))/L;
   const fade=Math.min(1,spread/.34);
   // The long feathers of the hand radiate from the metacarpus.
   // Their tips round the end of the wing and turn forward again.
   // The secondaries have an almost parallel insertion on the arm.
   for(let i=0;i<count+primaries;i++){
    const primary=i>=count,v=primary?(i-count+.5)/primaries:0;
    const angle=2.12*v,fan=Math.sin(1.78*v);
    const t=primary?.5+.5*fan:.5*(i+.5)/count;
    const shaft=primary?.5+.205*v:t*.96;
    const axis=unit(sub(edge(shaft+.01),edge(shaft-.01)));
    const across=unit(cross(axis,forward)).map(x=>s*x);
    const leading=add(add(edge(shaft),forward,chord*L*(.54-.21*v)),across,.009*L*spread);
    const reach=primary?chord*(1.21*Math.cos(angle)+.27*Math.sin(2*angle)):
     chord*(1.10+.11*Math.sin(Math.PI*t));
    const trailing=add(add(edge(t),forward,-L*reach),across,-.021*L*spread);
    const width=primary?(.79-.46*v)*span/primaries:.79*span/count;
    const shade=lerp(back,outer,.55+.39*Math.sin(4.21*i));
    const tangent=cross(across,sub(trailing,leading));
    link(primary?'primary':'secondary',3,leading,trailing,width,.005,shade,feather,tangent,fade);
    // The shorter feathers cover the insertions. The leading edge has
    // a rounded section over the arm and tapers down towards the tip.
    const bow=add(edge(shaft),forward,chord*L*(.56-.12*v));
    if(detail>.002)link(primary?'hand':'arm',10,bow,lerp(bow,trailing,.79-.25*v),
     width*1.17,.020-.014*v,back,feather,tangent,detail*fade);
   }
   const nose=t=>add(edge(t),forward,chord*L*(.37-.51*t**4));
   link('forearm',3,nose(-.09),nose(.60),.42*chord,.031,back,feather,forward,fade);
   link('carpus',10,nose(.35),nose(.86),.33*chord,.024,back,feather,forward,fade);
  }
  if(detail>.002)for(let i=0;i<9;i++){
   const t=i/8,ripple=.014*Math.sin(i*4.6+s);
   spray('mantle',body(-.074,.117-.019*t,s*(.025+.041*t)),
    body(-.31,.043-.041*t,s*(.035+.056*t)),
    body(-.203-(.171+ripple)*plume,.053-.035*t+plume*(.062+ripple),s*(.024+.031*t)),.0045,add(up,side,s*(.65+t)),back);
   const u=.247-.025*t,tuft=throatPoint(neck,u),r=throatRadius(u);
   const phi=s*(.05+1.07*t);
   const out=add(ventral.map(x=>x*Math.cos(phi)),lateral,Math.sin(phi));
   const length=.127+.076*plume+.48*ripple;
   spray('bib',add(tuft,out,.81*r*L),
    add(add(tuft,out,2.11*r*L),along,-.45*length*L),
    add(add(add(tuft,along,-length*L),ventral,(.045-.065*t)*L),lateral,s*(.016+.063*t)*L),
    .010,out,coat&&i%3===1?outer:coat?ivory:white);
  }
 }
 if(!mid||a.tucked)return;
 for(const b of rig?.legs??[]){
  const joint=key=>[b[key+'X'],b[key+'Y'],b[key+'Z']];
  const hip=joint('hip'),heel=joint('knee'),foot=joint('foot');
  link('thigh',10,add(hip,up,.067*L),lerp(hip,heel,.36),.031,.032,coat?.rust??white,feather,side);
  link('leg',9,hip,heel,.0076,.0075,ankle,leg,side);
  const shank=link('leg',9,heel,foot,.0068,.0067,toes,leg,side);
  if(shank&&!coat)shank.bird.tag[2]=.105; // fraction of the tarsus bearing foot pigment
  const jointAxis=unit(sub(foot,hip));
  link('joint',3,add(heel,jointAxis,-.015*L),add(heel,jointAxis,.014*L),.011,.010,ankle,leg,side);
  if(!full)continue;
  const yaw=b.footYaw??a.yaw,c=Math.cos(yaw),sn=Math.sin(yaw);
  const fore=[c,0,sn],lateral=[-sn,0,c];
  // Let the digits hang as the sole rises. The trailing foot sweeps
  // aft behind the hip, bringing the three front digits together.
  const clear=Math.max(0,(foot[1]-(a.bedY??a.y))/L-.006);
  const lift=Math.min(1,clear/p.toe);
  const trail=lift*spread*Math.min(1,Math.max(0,dot(sub(hip,foot),fore)/(.26*L)));
  const fold=.55*lift+2.12*trail;
  const pad=add(fore.map(x=>x*Math.cos(fold)),up,-Math.sin(fold));
  link('foot',3,add(foot,pad,-.011*L),add(foot,pad,.022*L),.009,.0072,toes,leg,lateral);
  for(const k of [-1,0,1,2]){
   const back=k===2;
   const len=p.toe*(back?.49:k?.81:1);
   const fan=back?Math.PI:k*(.62-.433*lift);
   const dir=add(fore.map(x=>x*Math.cos(fan)),lateral,Math.sin(fan));
   const angle=back?.77*lift:fold;
   function advance(point,amount,pitch){
    return add(add(point,dir,L*amount*Math.cos(pitch)),up,-L*amount*Math.sin(pitch));
   }
   const bend=advance(foot,len*.53,angle);
   const nail=advance(bend,len*.47,angle+.042+.16*lift);
   const curl=advance(nail,.010,angle+.18+.16*lift);
   const end=advance(curl,.011,angle+.33+.56*lift);
   link('toe',9,foot,bend,.0049,.0053,toes,leg,lateral);
   link('toe',9,bend,nail,.004,.0044,toes,leg,lateral);
   link('knuckle',3,lerp(foot,bend,.85),lerp(bend,nail,.16),.005,.0054,toes,leg,lateral);
   link('claw',9,lerp(bend,nail,.96),curl,.0031,.0031,ink,leg,lateral);
   link('claw',11,lerp(nail,curl,.5),end,.0025,.0026,ink,leg,lateral);
  }
 }
}
