import {birdMaterials as mat} from './organism-materials.js';
import {sampleBird,tailSocket} from './shorebird-motion.js';
import {birdAnatomy,faceFrame,shorebirdWing} from './shorebird-form.js';

const {cos,sin,hypot,min,PI}=Math;
const ash=[.237,.242,.237],slate=[.098,.109,.122],wing=[.045,.054,.073],jet=[.015,.014,.017];
const white=[.88,.87,.82],pale=[.676,.65,.586],feet=[.04,.036,.033];
const blend=(a,b,v)=>a.map((x,i)=>x+(b[i]-x)*v);
const xyz=q=>[q.x,q.y,q.z];

// The long central tail feathers share their spine with the white
// outer pair. Feather overlap follows the four solved links.
function model(a,out,segment,oval,alpha,detail,fine){
 const s=sin(a.yaw),c=cos(a.yaw),scale=a.sizeScale??1,L=scale*a.len;
 const rig=a.bipedRig,p=birdAnatomy(a.speciesId),spread=rig.spread;
 const back=blend(ash,[.284,.236,.192],a.tint*.63);
 const at=(x,y,z=0)=>[a.x+L*(x*c-z*s),a.y+L*(y-x*(a.pitch||0)),a.z+L*(x*s+z*c)];
 function stroke(u,v,r,color,h=1,m=mat.feather,pad=.1){
  const row=segment(out,...blend(u,v,-pad),...blend(v,u,-pad),L*r,...color,alpha,.035,0,h,m===mat.feather?.51:.35,0,0,.002);
  if(row)row.materialId=m;
 }
 function patch(q,l,w,h,color,angle=a.yaw,m=mat.feather){
  const x=cos(angle),z=sin(angle);
  const row=oval(out,...q,x*L*l,0,z*L*l,-z*L*w,0,x*L*w,h/w,...color,alpha,.035,0,m===mat.eye?.13:.49,0,0,.002);
  if(row)row.materialId=m;
 }
 const tail=[tailSocket(a,L).root,...rig.motion.tail.nodes];
 for(let i=1;i<tail.length;i++){
  const q=tail[i-1],r=tail[i],width=.052+.015*i/4;
  const edge=(v,k)=>[v.x-L*s*k,v.y,v.z+L*c*k];
  stroke(xyz(q),xyz(r),width,slate,.36,mat.feather,.37);
  if(detail)for(const side of [-1,1]){
   const offset=side*(width-.003);
   stroke(edge(q,offset),edge(r,offset),.016,i>1?white:ash,.57,mat.feather,.24);
  }
 }
 // The breast narrows to a grey mantle and rump above the tail root.
 patch(at(.028,-.009),.172,.104,.105,pale);
 patch(at(-.087,.007),.173,.089,.082,pale);
 patch(at(-.059,.054),.195,.097,.068,back);
 const {headPoint:head,hfx,hfz,tilt}=faceFrame(a,p,L,at,rig.neckPitch);
 const yaw=Math.atan2(hfz,hfx);
 stroke(at(.052,.03),head(-.018,-.022,0),.085,back,1.07);
 stroke(at(.128,-.014),head(.012,-.041,0),.068,pale,1);
 patch(head(0,0,0),.084,.076,.077,back,yaw);
 patch(head(.032,-.036,0),.066,.066,.043,pale,yaw);
 const tip=t=>head(.9*p.head+p.bill*t,-.011+p.bill*tilt*t,0);
 stroke(tip(-.18),tip(.67),.015,jet,.9,mat.bill,.04);
 stroke(tip(.31),tip(1.04),.008,jet,.89,mat.bill,.025);
 for(const side of [-1,1]){
  const face=(x,y,z)=>head(x,y,z*side);
  if(detail){
   stroke(face(-.018,.001,.066),face(.068,.001,.038),.011,slate);
   stroke(face(-.039,.03,.060),face(.051,.026,.046),.006,blend(pale,back,.69));
   patch(face(.021,.011,.073),.018,.007,.017,jet,yaw,mat.eye);
   patch(face(.021,.011,.078),.014,.006,.013,[.64,.465,.137],yaw,mat.eye);
   patch(face(.022+.002*side*(a.gazeYaw||0),.011+.002*(a.gazePitch||0),.082),.008,.004,.009,jet,yaw,mat.eye);
  }
  const w=shorebirdWing(a,p,side,L,{wingSpan:scale*a.wingSpan});
  const root=at(...w.sh),wrist=at(...w.wrist),outer=at(...w.tip);
  const folded=at(-.183,.019,side*.09);
  const elbow=blend(folded,wrist,spread);
  stroke(root,elbow,.058,slate,1.19);
  stroke(elbow,outer,.044,wing,.59);
  if(detail){
   // A fan of dark primaries exposes white bases as the wrist opens.
   for(let i=0;i<7;i++){
    const t=i/6;
    const a0=blend(at(-.077,.064-.08*t,side*.115),wrist,spread);
    const a1=blend(at(-.354+.145*t,.056-.069*t,side*(.068+.03*t)),
     blend(outer,wrist,.76*t),spread);
    a1[0]-=.146*L*c*t*spread;a1[2]-=.146*L*s*t*spread;
    stroke(a0,a1,.012+.051*spread,i%2?slate:wing,.69);
    if(spread>.06)stroke(a0,blend(a0,a1,.48),.014+.05*spread,white,.82);
   }
   if(spread<.8){
    const cover=(x,h,z)=>blend(at(x,h,side*z),wrist,spread);
    stroke(cover(.063,.054,.096),cover(-.118,.02,.123),.038,back,1.39);
    // Pale edges across the folded rows of coverts.
    for(const x of [-.068,-.129]){
     const mid=cover(x,.04,.151);
     stroke(cover(x-.021,.075,.136),mid,.0085,white);
     stroke(mid,cover(x+.021,.002,.137),.0085,white);
    }
    if(fine)for(let i=0;i<5;i++)
     stroke(cover(-.157,.006+i*.013,.118),cover(-.276+.014*i,.013+i*.01,.098),.004,blend(back,pale,.22));
   }
  }
 }
 for(const b of rig.legs){
  const joint=part=>[b[part+'X'],b[part+'Y'],b[part+'Z']];
  const knee=joint('knee'),foot=joint('foot');
  stroke(joint('hip'),knee,.012,feet,1,mat.leg);
  stroke(knee,foot,.009,feet,1,mat.leg,.02);
  if(detail)for(const theta of [-.61,0,.61,PI]){
   const yaw=b.footYaw+theta,reach=theta===PI?.04:theta?.055:.074;
   const toe=[foot[0]+L*reach*cos(yaw),foot[1]-.001*L,foot[2]+L*reach*sin(yaw)];
   stroke(foot,toe,.005,feet,1,mat.leg);
  }
 }
}

export function drawSongbirds(rec,camera,limit,out,segment,oval,record,outside,focal,lag,display,land,joinBodySkin){
 const distance=a=>camera?hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
 for(const p of rec.windfalls??[]){
  const q=p.fruit;
  if(!q?.exposed||q.eaten||distance(q)>min(limit,7))continue;
  const r=q.radius;
  const row=oval(out,q.x,q.y,q.z,r,0,0,0,0,r,.97,.54,.022,.009,1,.04,0,.39,0,0,0);
  if(row)row.materialId='berry-pulp';
 }
 for(const raw of rec.mockingbirds){
  if(!raw.present||raw.alive===false||!raw.bipedRig||outside?.(raw))continue;
  const d=distance(raw),range=min(limit,37);
  if(d>=range)continue;
  const first=out.length,a=sampleBird(raw,lag);
  const dy=display&&land&&display!==land&&!a.carried&&!a.airborne?display.height(a.x,a.z)-land.height(a.x,a.z):0;
  const pixels=focal&&d?focal*a.len/d:Infinity;
  model(a,out,segment,oval,min(1,5*(1-d/range)),pixels>12,pixels>70);
  joinBodySkin(out,first,a,true,true);
  if(dy)for(let i=first;i<out.length;i++)out[i].cy+=dy;
  record?.(raw,first,out.length);
 }
}
