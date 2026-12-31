import {Vector3 as V} from 'three';
import {hareParts,drawHare} from './sea-hare-form.js';
import {reefTraits,scoopSide,marshMudCrab} from './reef-traits.js';
import {gobyPoint,mouthPoint} from './reef-motion.js';

const {sin,cos,PI,abs}=Math;
const up=new V(0,1,0),ink=[.012,.008,.006],cream=[.74,.636,.425],amber=[.49,.254,.061];
const eye='fauna-eye-gloss',fin='fin-web',shell='crab-chitin',hide='smooth-hide';
const between=(p,q,f)=>p.clone().lerp(q,f);

// The envelope and the image use the same axes and physical radii. The
// second pass adds pigment, sensory hairs and the thin rays of the fins.
export function reefParts(a,detail=false){
 if(a.speciesId==='dwarf-sea-hare')return hareParts(a,detail);
 const parts=[],L=a.len,origin=new V().copy(a);
 const c=cos(a.yaw),s=sin(a.yaw),pitch=a.stride?.pitch??0;
 const side=new V(-s,0,c),forward=new V(c*cos(pitch),sin(pitch),s*cos(pitch));
 const normal=side.clone().cross(forward);
 const p=(f,y,r=0)=>a.swim?new V().copy(gobyPoint(a,f,y,r)):
  origin.clone().addScaledVector(forward,L*f).addScaledVector(side,L*r).addScaledVector(normal,L*y);
 const material=a.swim?hide:shell;
 function oval(center,l,h,w,color,x=forward,z=side,materialId=material){
  parts.push({center,x,y:z.clone().cross(x),z,l:l*L,h:h*L,w:w*L,color,materialId});
 }
 function stroke(start,end,h,w,color,mat=material,overlap=.48){
  const axis=end.clone().sub(start),d=axis.length();
  if(d<1e-8)return;
  axis.divideScalar(d);
  const z=axis.clone().cross(abs(axis.y)>.96?side:up).normalize();
  oval(between(start,end,.5),.5*d/L+overlap*Math.min(w,h),h,w,color,axis,z,mat);
 }
 // A different bearing from each eye socket. The pupil is pigment on
 // the moving eye. Specular response comes from the gloss material.
 const weight=a.gazeWeight??0;
 function look(center,k){
  const angle=k*.8*(1-weight)+weight*(a.gazeYaw??0);
  const v=forward.clone().multiplyScalar(cos(angle)).addScaledVector(side,sin(angle));
  v.addScaledVector(normal,.22+weight*(a.gazePitch??0));
  if(a.attention)v.lerp(new V().copy(a.attention).sub(center).normalize(),.32*weight);
  return v.normalize();
 }
 if(a.swim){
  const tip=new V().copy(mouthPoint(a));
  const band=[.144,.091,.043],sand=[.34,.24,.125],belly=[.54,.437,.273],web=[.132,.093,.058];
  // Continuous pigment coordinates follow each spinal arc. No rings
  // of geometry between adjacent bands.
  for(const [u,v,h,w] of [[-.393,-.17,.041,.029],[-.317,.081,.059,.048],[-.193,.347,.077,.074]]){
   stroke(p(u,0),p(v,0),h,w,[.236,.166,.081],hide,0);
   parts.at(-1).pattern=(u+v)*.5;
  }
  oval(p(.312,0),.171,.079,.086,[.218,.159,.074]);
  parts.at(-1).pattern=.312;
  oval(p(.379,-.025),.115,.051,.084,sand);
  stroke(p(.346,-.047),tip,.022,.07,belly);
  stroke(p(.41,-.023),between(p(.501,-.013),tip,.52),.021,.072,band);
  oval(p(.186,-.073),.068,.017,.048,belly);
  const r=a.swim;
  for(const k of [-1,1]){
   const socket=p(.397,.04,k*.052);
   oval(socket,.042,.041,.034,sand);
   const globe=socket.clone().addScaledVector(normal,L*.009).addScaledVector(side,k*L*.009);
   oval(globe,.032,.032,.032,amber,forward,side,eye);
   const pupil=globe.clone().addScaledVector(side,k*L*.013).addScaledVector(normal,L*.009)
    .addScaledVector(look(globe,k),.012*L);
   oval(pupil,.019,.020,.018,ink,forward,side,eye);
   const sweep=.13+.034*r.stroke*sin(a.phase+k)+k*.042*r.fin;
   stroke(p(.262,-.01,k*.061),p(.083,-.027,k*sweep),.045,.009,web,fin);
   if(detail){
    stroke(p(.32,.009,k*.08),p(.27,-.038,k*.071),.009,.01,belly);
    for(let j=-2;j<=2;j++)stroke(p(.239,-.012,k*.063),p(.096,-.02+j*.02,k*sweep),.002,.003,sand,fin);
    for(let j=0;j<3;j++)oval(p(.35-.028*j,.037,k*.068),.009,.005,.006,amber);
   }
  }
  // Split dorsal, pelvic disc and rounded caudal fan.
  for(const [u,v,height] of [[.208,.018,.089],[-.007,-.253,.067]]){
   const rays=detail?26:8;
   for(let j=0;j<rays;j++){
    const f=j/(rays-1),x=u+(v-u)*f,y=.057+.026*x;
    const top=y+height*(.33+.67*sin(PI*(.13+.87*f)));
    stroke(p(x,y),p(x-.044,top),1.35*(u-v)/rays,.005,detail&&j%3===1?sand:web,fin);
   }
  }
  const n=detail?18:6;
  for(let j=-n;j<=n;j++){
   const t=j/n;
   stroke(p(-.354,.024*t),p(-.501+.042*t*t,.087*t),.073/n,.006,
    detail&&j%4===0?sand:web,fin);
  }
  return parts;
 }

 const form=reefTraits(a),{shields}=form,bank=form===marshMudCrab;
 // Plum to earthen brown shields. The cream underside continues
 // along the joints. The major claw has a deeper, heavier palm.
 const shellColor=bank?[.112+.09*a.rank,.047+.033*a.rank,.098-.058*a.rank]:
  [.105+.058*a.rank,.096+.045*a.rank,.047+.036*a.rank];
 const joint=bank?[.237,.116,.083]:[.20,.173,.086];
 const brown=bank?[.104,.044,.018]:[.118,.056,.025],stone=bank?[.475,.366,.246]:[.344,.306,.19];
 for(const offset of shields){
  const tip=new V().copy(mouthPoint(a,offset));
  const at=(f,y,z=0)=>p(f,y,z+offset);
  oval(at(-.022,0),.476,bank?.197:.175,.66,shellColor);
  parts.at(-1).pattern=-.022;
  oval(at(.19,-.039),.299,.135,.56,joint);
  oval(at(-.152,-.093),.306,.107,.49,bank?cream:stone);
  const small=scoopSide(a,offset);
  for(const k of [-1,1]){
   const scoop=k===small,girth=scoop?.72:bank?1.16:1;
   const elbow=at(.262,-.035,k*.91),wrist=at(.53,-.056,k*.779);
   const jaw=scoop?tip:at(1.025-.19*a.alarm,.016,k*.246);
   const palm=between(wrist,jaw,.429);
   stroke(at(.17,-.035,k*.394),elbow,.091,.103,shellColor);
   stroke(elbow,wrist,.104,.138,joint);
   stroke(wrist,palm,.148*girth,.176*girth,shellColor);
   if(bank)parts.at(-1).palm=girth;
   stroke(between(wrist,palm,.58),between(palm,jaw,.38),.154*girth,.184*girth,joint);
   if(bank)parts.at(-1).palm=girth;
   for(const edge of [-1,1]){
    const gap=(scoop?.036+.062*(1-a.probe):.072)*girth;
    const base=palm.clone().addScaledVector(normal,L*edge*.074*girth);
    const end=jaw.clone().addScaledVector(normal,L*edge*gap);
    const knuckle=between(base,end,.59).addScaledVector(normal,L*edge*.043*girth);
    stroke(base,knuckle,.078*girth,.084*girth,brown);
    stroke(between(base,knuckle,.79),between(knuckle,end,.74),.044*girth,.059*girth,brown);
    stroke(between(knuckle,end,.61),end,.032*girth,.039*girth,cream);
   }
   for(let i=0;i<5;i++){
    const f=.36-i*.112,z=.579-.167*(f/.4)**2;
    const tooth=bank&&i===4?.65:1;
    stroke(at(f-.131,.018,k*z),at(f-.033,.026,k*(z+.091*tooth)),.054*tooth,.058*tooth,shellColor);
   }
   const base=at(.327,.051,k*.316),globe=at(.396,.097,k*.314);
   globe.addScaledVector(look(base,k),L*.043);
   stroke(base,globe,.051,.054,bank?[.15,.157,.092]:joint);
   oval(globe,.053,.056,.052,ink,forward,side,eye);
   if(detail){
    const hub=at(.438,-.116,k*.089);
    stroke(hub,at(.51,-.133,k*.042),.036,.055,[.30,.041,.018]);
    stroke(at(.398,.018,k*.19),at(.694,.059,k*.29),.008,.009,stone);
   }
  }
 }
 // Split the available limb cross section between the walking rows.
 const girth=1/Math.sqrt(shields.length);
 for(const f of a.stride?.feet??[]){
  const hip=new V(f.hx,f.hy,f.hz),knee=new V(f.kx,f.ky,f.kz),end=new V(f.x,f.y,f.z);
  stroke(hip,knee,.057*girth,.066*girth,joint);
  stroke(knee,between(knee,end,.77),.042*girth,.046*girth,shellColor);
  stroke(between(knee,end,.67),end,.027*girth,.025*girth,brown);
  if(detail)for(const t of [.24,.58])stroke(between(knee,end,t),between(knee,end,t+.091),.042*girth,.048*girth,stone);
 }
 return parts;
}

export function drawResident(a,pixels,out,oval){
 if(a.speciesId==='dwarf-sea-hare')return drawHare(a,out,oval);
 for(const {center:p,x,z,l,h,w,color,materialId,pattern,palm} of reefParts(a,pixels>=12)){
  const e=oval(out,p.x,p.y,p.z,x.x*l,x.y*l,x.z*l,z.x*w,z.y*w,z.z*w,h/w,...color,1,.055,a.wet,
   materialId===eye?.1:.34,0,materialId===fin?.48:0,0);
  if(e){
   e.micro=true;e.materialId=materialId;
   if(palm)e.reefPigment=[x.x,x.z,1/(a.len*palm),0,a.rank,-1];
   else if(pattern!=null)e.reefPigment=[x.x,x.z,1/a.len,pattern,a.rank,a.swim?1:0];
  }
 }
}
