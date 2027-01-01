import {birdMaterials as mat} from './organism-materials.js';
import {sampleBird,tailSocket} from './shorebird-motion.js';
import {birdAnatomy,faceFrame,shorebirdWing} from './shorebird-form.js';

const {sin,cos,min,max,hypot,sqrt,atan2}=Math;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const xyz=p=>[p.x,p.y,p.z];
const brown=[.07,.048,.034],ink=[.014,.013,.016],slate=[.056,.057,.062],ivory=[.87,.839,.755],
 blue=[.235,.411,.591],green=[.018,.179,.122],orange=[.63,.246,.046];

function model(a,out,tools,alpha,detail,fine){
 const rig=a.bipedRig,p=birdAnatomy(a.speciesId),scale=a.sizeScale??1,L=a.len*scale;
 const c=cos(a.yaw),s=sin(a.yaw),spread=rig.spread;
 const red=a.kind==='redhead',diving=red||a.kind==='lesser-scaup',male=a.drake;
 const sable=diving?(male?[.036,.034,.043]:[.122,.08,.056]):brown;
 const rust=diving?[.213,.234,.26]:orange;
 const bill=diving?(male?[.33,.531,.681]:[.246,.31,.353]):slate;
 const buff=red&&male?mix([.366,.393,.407],[.512,.535,.544],a.tint):diving?(male?mix([.665,.655,.622],ivory,a.tint):mix(sable,[.48,.319,.23],.42+a.tint*.4)):
  mix([.41,.244,.128],[.58,.42,.25],a.tint);
 const back=red&&male?[.247,.265,.271]:diving?(male?[.399,.427,.46]:mix(sable,buff,.41)):mix(sable,buff,.24);
 const cinnamon=male?mix([.295,.052,.016],[.434,.102,.034],a.tint):mix(sable,buff,.36);
 const cap=red?mix(cinnamon,sable,.22):diving?(male?[.022,.019,.033]:sable):a.drake?[.092,.102,.143]:[.255,.159,.082];
 const headColor=red?cinnamon:diving?(male?[.028,.024,.038]:mix(sable,buff,.14)):a.drake?[.178,.204,.249]:mix(buff,ivory,.29);
 const at=(x,y,z=0)=>[a.x+L*(x*c-z*s),a.y+L*(y-x*(a.pitch||0)+z*(a.roll||0)),a.z+L*(x*s+z*c)];
 function lobe(q,l,w,h,col,yaw=a.yaw,m=mat.feather,slope=0){
  const x=cos(yaw),z=sin(yaw);
  const row=tools.ellipsoid(out,...q,x*L*l,L*slope,z*L*l,-z*L*w,0,x*L*w,h/w,
   ...col,alpha,.037,0,m===mat.eye?.10:m===mat.bill?.26:.52,0,0,.002);
  if(row)row.materialId=m;
  return row;
 }
 function stem(u,v,r,col,h=1,m=mat.feather){
  const row=tools.segment(out,...mix(u,v,-.13),...mix(u,v,1.13),L*r,...col,alpha,.035,0,h,m===mat.leg?.39:.53,0,0,.002);
  if(row)row.materialId=m;
 }
 // Round breast, shallow keel and a tapered dark rump with a pale hip.
 const flank=lobe(at(.013,-.004),.251,p.width,p.keel,buff);
 if(flank&&detail&&(!diving||!male))flank.featherMark={kind:3,tint:mix(sable,buff,a.drake?.06:.27)};
 lobe(at(-.132,.026),.194,.133,.106,sable);
 const mantle=lobe(at(-.042,.078),.212,.139,.089,back);
 if(diving){
  lobe(at(.155,.009),.143,.151,.144,red?sable:headColor);
  lobe(at(-.224,.016),.123,.119,.095,sable);
  if(mantle&&detail)mantle.featherMark={kind:3,tint:mix(back,sable,.65)};
 }
 const tail=[tailSocket(a,L).root,...rig.motion.tail.nodes];
 for(let i=1;i<tail.length;i++)stem(xyz(tail[i-1]),xyz(tail[i]),.071-.006*i,sable,.32);
 const {headPoint:head,hfx,hfz,tilt}=faceFrame(a,p,L,at,rig.neckPitch);
 const yaw=atan2(hfz,hfx);
 stem(at(.112,.021),head(-.033,-.05,0),.104,red?sable:diving?headColor:buff,1.13);
 stem(at(.166,.072),head(-.038,-.027,0),.082,headColor);
 const faceStart=out.length;
 const face=lobe(head(0,0,0),.109,.086,.096,headColor,yaw);
 if(face&&!diving)face.featherMark=a.drake?{kind:1,tint:ivory}:{kind:2,tint:sable};
 if(red){
  lobe(head(-.008,.032,0),.102,.082,.081,cap,yaw);
  if(!male)lobe(head(.062,-.021,0),.048,.069,.054,mix(cinnamon,buff,.75),yaw);
 }else if(diving){
  // The crown rises behind the eye. Hens have a light crescent at
  // the bill base, drakes a continuous dark face and breast.
  lobe(head(-.035,.048,0),.081,.076,.067,cap,yaw,mat.feather,-.018);
  if(!male)lobe(head(.078,-.007,0),.035,.068,.057,ivory,yaw);
 }else lobe(head(-.015,.047,0),.096,.074,.055,cap,yaw);
 if(red)for(let i=faceStart;i<out.length;i++)out[i].shortDown=true;
 // The flattened spoon and the filtering contact use the same centreline.
 const spoon=(t,h=0)=>head(.9*p.head+p.bill*t,h-.011+t*p.bill*tilt,0);
 lobe(spoon(.24),.065,.034,.025,bill,yaw,mat.bill,.065*tilt);
 lobe(spoon(.65,-.004),p.bill*.39,.034,.013,bill,yaw,mat.bill,p.bill*.39*tilt);
 if(red){
  // The dark nail follows the downturned, flattened end of the bill.
  lobe(spoon(.938,-.006),.019,.03,.009,ink,yaw,mat.bill,.019*tilt-.002);
 }else if(detail)lobe(spoon(diving?1:.967,-.004),diving?.016:.011,diving?.021:.014,diving?.015:.008,ink,yaw,mat.bill,.011*tilt);

 for(const side of [-1,1]){
  if(detail){
   const q=(x,y,z)=>head(x,y,z*side);
   lobe(q(.026,.013,.083),.0125,.006,.012,diving&&(!red||male)?[.891,.522,.052]:ink,yaw,mat.eye);
   const iris=diving?.006:.008;
   lobe(q(.026+(diving?.003:.001)*side*(a.gazeYaw||0),.013,.087),iris,.004,iris,diving?ink:[.035,.021,.011],yaw,mat.eye);
   if(fine)lobe(q(.122,-.003+.036*tilt,.031),.009,.003,.0035,ink,yaw,mat.bill,.009*tilt);
  }
  if(a.drake&&!diving)lobe(at(-.21,-.026,.099*side),.059,.029,.058,ivory);
  const w=shorebirdWing(a,p,side,L,{wingSpan:scale*a.wingSpan});
  const root=at(...w.sh),wrist=at(...w.wrist),tip=at(...w.tip);
  const elbow=mix(at(-.163,.052,.134*side),wrist,spread);
  stem(root,elbow,.065,diving?back:sable,1.15);
  stem(elbow,tip,.047,sable,.62);
  if(spread<.96){
   const cover=(x,y,z)=>mix(at(x,y,z*side),root,spread);
   const folded=lobe(cover(-.081,.061,.132),.17*(1-spread),.045,.074,diving?back:mix(sable,buff,.21));
   if(folded&&diving&&detail)folded.featherMark={kind:3,tint:mix(back,sable,.58)};
   if(detail&&!diving){
    for(let j=0;j<3;j++)for(let i=0;i<4;i++){
     const x=-.181+.055*i-.013*j,y=.047+.03*j;
     const z=.132+.045*sqrt(max(.1,1-((x+.081)/.17)**2-((y-.061)/.074)**2));
     const color=j===0&&i<2?green:j===1&&i<2?blue:mix(sable,buff,.2+.11*sin(i+4*j));
     lobe(cover(x,y,z),.054*(1-spread),.013,.019,mix(buff,ivory,.09),a.yaw,mat.feather,.009);
     lobe(cover(x+.008,y+.001,z+.005),.048*(1-spread),.012,.015,color,a.yaw,mat.feather,.008);
    }
   }
  }
  if(spread>.04){
   // The inner wing opens to reveal the speculum or pale flight bar.
   const offset=(q,d)=>[q[0]+L*c*d*spread,q[1],q[2]+L*s*d*spread];
   for(const [x,r,col] of [[.032,.092,diving?back:blue],[-.066,.026,ivory],[-.133,.055,diving?ivory:green]])
    stem(offset(root,x),offset(wrist,x),r*spread,col,.26);
   for(let i=0;i<7;i++){
    const t=i/7;
    stem(mix(wrist,tip,.66*t),offset(mix(wrist,tip,.39+.61*t),-.159+.125*t),.037*spread,sable,.23);
   }
  }
 }
 const first=out.length;
 for(const leg of rig.legs){
  const joint=k=>[leg[k+'X'],leg[k+'Y'],leg[k+'Z']];
  stem(joint('hip'),joint('knee'),.014,rust,1,mat.leg);
  stem(joint('knee'),joint('foot'),.01,rust,1,mat.leg);
  if(detail){
   // The web is carried above the sole and spreads between the three toes.
   const yaw=leg.footYaw??a.yaw,f=cos(yaw),g=sin(yaw),base=joint('foot');
   const pad=(x,z)=>[base[0]+L*(f*x-g*z),base[1],base[2]+L*(g*x+f*z)];
   lobe(pad(.45*p.toe,0),.44*p.toe,.36*p.toe,.006,rust,yaw,mat.leg);
   for(const j of [-1,0,1])stem(base,pad(p.toe*(1-.21*max(j,-j)),p.toe*.41*j),.006,rust,1,mat.leg);
  }
 }
 for(let i=first;i<out.length;i++)out[i].materialId=mat.leg;
}

export function drawTeal(sites,camera,limit,out,tools,record,outside,focal,lag,join){
 for(const raw of sites){
  if(!raw.present||raw.alive===false||outside?.(raw))continue;
  const d=camera?hypot(camera.x-raw.x,camera.y-raw.y,camera.z-raw.z):0;
  if(d>=limit)continue;
  const pixels=focal&&d?focal*raw.len/d:Infinity;
  const first=out.length,a=sampleBird(raw,lag);
  model(a,out,tools,min(1,5*(1-d/limit)),pixels>12,pixels>72);
  join(out,first,a,true,true);
  record?.(raw,first,out.length);
 }
}
