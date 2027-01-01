import {birdMaterials as mat} from './organism-materials.js';
import {sampleBird,tailSocket} from './shorebird-motion.js';
import {birdAnatomy,faceFrame,shorebirdWing,tailHalfSpan,tailVaneWidth} from './shorebird-form.js';

const {cos,sin,hypot,min,PI}=Math;
const ash=[.237,.242,.237],slate=[.098,.109,.122],wing=[.045,.054,.073],jet=[.015,.014,.017];
const white=[.88,.87,.82],pale=[.676,.65,.586],feet=[.04,.036,.033];
const blend=(a,b,v)=>a.map((x,i)=>x+(b[i]-x)*v);
const xyz=q=>[q.x,q.y,q.z];

const up=[0,1,0],zero=[0,0,0,0];
const subtract=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

function model(a,out,segment,oval,alpha,detail,fine){
 const s=sin(a.yaw),c=cos(a.yaw),scale=a.sizeScale??1,L=scale*a.len;
 const rig=a.bipedRig,p=birdAnatomy(a.speciesId),spread=rig.spread;
 const warbler=a.kind==='yellow-rumped-warbler';
 const lemon=warbler&&blend([.94,.58,.012],[.86,.67,.04],a.tint);
 const back=warbler?blend([.174,.137,.096],[.268,.241,.199],a.tint):blend(ash,[.284,.236,.192],a.tint*.63);
 const at=(x,y,z=0)=>[a.x+L*(x*c-z*s),a.y+L*(y-x*(a.pitch||0)),a.z+L*(x*s+z*c)];
 const lateral=[-s,0,c],tracts={};
 // The two wide axes of a vane are its shaft and the tangent to its
 // neighbours. Keep the tangent perpendicular even as the wrist rolls.
 function section(name,u,v,w,h,tint,guide=up,mark=0,type=10,material=mat.feather){
  const axis=subtract(v,u),length=hypot(...axis);
  if(length<1e-7)return;
  const dir=axis.map(x=>x/length);
  if(Math.abs(dot(dir,guide))>=.999*hypot(...guide))guide=Math.abs(dir[1])<.9?up:lateral;
  const along=dot(dir,guide),t=guide.map((x,i)=>x-dir[i]*along);
  const k=w*L/hypot(...t);
  const row=oval(out,...blend(u,v,.5),...axis.map(x=>x*.5),...t.map(x=>x*k),h/w,
   ...tint,alpha,.054,0,material===mat.feather?.57:.32,0,0,.002);
  if(!row)return;
  row.micro=true;
  row.materialId=material;
  row.bird={name,tag:[type,-2,mark,-9],frame:zero,pose:zero};
  if(material!==mat.feather)return;
  row.plumage=true;
  row.proceduralPigment=type===10||type===12;
  const ordinal=tracts[name]??0;
  tracts[name]=ordinal+1;
  if(fine)row.down={L,ordinal,rank:a.tint};
  return row;
 }
 function leg(u,v,r,pad=warbler?.035:.1){
  const row=segment(out,...blend(u,v,-pad),...blend(v,u,-pad),L*r,...feet,alpha,.035,0,1,.35,0,0,.002);
  if(row){row.materialId=mat.leg;row.micro=true;}
 }
 function eye(q,r,w,color){
  const row=oval(out,...q,hfx*L*r,0,hfz*L*r,-hfz*L*w,0,hfx*L*w,r/w,...color,alpha,.035,0,.13,0,0,.002);
  if(row){row.materialId=mat.eye;row.micro=true;}
 }

 // Each outer rectrix is pale through its full thickness. Let the
 // central pair overlie the outer pairs as the fan closes.
 const tail=[tailSocket(a,L).root,...rig.motion.tail.nodes].map(xyz);
 const n=tail.length-1;
 const pairs=detail?6:3;
 for(let j=.5-pairs;j<pairs;j++){
  const t=j/(pairs-.5),edge=Math.abs(t),outer=edge>.78;
  const tint=outer&&(!warbler||edge>.94)?blend(white,ash,.052+1.64*(1-edge)):blend(wing,slate,.24+.26*sin(j*2.4));
  const w=tailVaneWidth(p,spread)*(detail?1:2);
  const points=tail.map((q,i)=>{
   const dx=L*t*tailHalfSpan(p,spread,i/n);
   return [q[0]-s*dx,q[1]+L*(.009-.010*edge*edge),q[2]+c*dx];
  });
  for(let i=0;i<n;i++){
   const end=i===n-1;
   const u=blend(points[i],points[i+1],i===0?-.14:-.33);
   const v=blend(points[i],points[i+1],end?1-.52*edge*edge:1.34);
   section('rectrix',u,v,w,end?.0055:.006,tint,lateral,0,end?10:3);
  }
 }
 // A tapered mantle overlaps the breast, nape and rump. The small
 // mantle feathers and crown barbs use the same tracts as the waders.
 const breast=section('breast',at(.218,.006),at(-.267,-.008),warbler?.123:.114,p.keel,pale);
 if(warbler&&breast){
  breast.bird.tag[1]=-5;
  breast.bird.frame=[...lemon,0];
 }
 section('crop',at(.229,.11),at(.045,-.089),.081,.089,warbler?[.51,.414,.306]:blend(pale,white,.22));
 section('mantleBack',at(.158,.126-.04*rig.neckPitch),at(-.302,.033),.081,.097,back);
 if(warbler){
  // Broad upper tail coverts, visible between the folded wings.
  for(let j=-2;j<=2;j++){
   const z=.023*j;
   section('rump',at(-.156,.093-.006*j*j,z),at(-.32,.058-.004*j*j,z*.79),
    .034,.016,blend(lemon,back,.038*j*j),lateral);
  }
 }
 const {headPoint:head,hfx,hfz,tilt}=faceFrame(a,p,L,at,rig.neckPitch);
 section('nape',head(-.024,-.026,0),at(-.048,.053),.068,.07,back);
 section('bibFront',at(.103,-.007),head(.074,.003,0),.066,.063,warbler?white:blend(pale,white,.37));
 section('crown',head(-.122,-.009,0),head(.087,.003,0),warbler?.085:.078,warbler?.081:.074,back,up,0,12);
 if(!warbler)section('cheek',head(-.067,-.047,0),head(.079,-.024,0),.043,.069,blend(pale,back,.25));
 const tip=t=>head(.9*p.head+p.bill*t,-.011+p.bill*tilt*t,0);
 const thickness=warbler?.010:.013;
 section('bill',tip(-.26),tip(1.04),thickness,thickness,jet,up,0,11,mat.bill);
 for(const side of [-1,1]){
  const face=(x,y,z)=>head(x,y,z*side);
  if(warbler&&detail){
   section('eyering',face(.03,-.007,.079),face(-.002,-.011,.08),.005,.004,white);
   eye(face(.014,.006,.081),.016,.006,[.035,.021,.012]);
   eye(face(.014+.003*side*(a.gazeYaw||0),.006+.002*(a.gazePitch||0),.086),.011,.004,jet);
  }else if(detail){
   eye(face(.014,.006,.070),.015,.006,jet);
   eye(face(.014,.006,.073),.012,.005,[.57,.408,.111]);
   eye(face(.015+.002*side*(a.gazeYaw||0),.006+.002*(a.gazePitch||0),.077),.007,.004,jet);
  }

  // Interpolate the roots and tips once between folded and extended
  // landmarks. The wrist in shorebirdWing normally includes spread.
  const w=shorebirdWing(a,p,side,L,{wingSpan:scale*a.wingSpan},1);
  const root=at(...w.sh),wrist=at(...w.wrist),outer=at(...w.tip);
  const body=(x,y,z)=>at(x,y,side*z);
  // The folded tangent can point opposite the outstretched one during
  // an upstroke. Interpolate the roll angle so no vane turns inside out.
  const armSpan=subtract(wrist,root),handSpan=subtract(outer,wrist);
  const roll=span=>PI*.5+Math.atan2(span[1],side*dot(span,lateral));
  const innerRoll=roll(armSpan),handRoll=roll(handSpan);
  const open=spread*side*dot(armSpan,lateral);
  const rollWeight=open/(open+(1-spread)*.14*L);
  const arm=(t,aft,lift=0)=>{
   const x=blend(root,wrist,t);
   return [x[0]-L*aft*c,x[1]+L*lift,x[2]-L*aft*s];
  };
  const folded=(x,theta,h=.084,r=.061)=>body(x,.035+h*sin(theta),.072+r*cos(theta));
  const tangent=(theta,from,to,extended=innerRoll)=>{
   const angle=theta+rollWeight*(extended-theta);
   const z=side*cos(angle);
   const normal=[lateral[0]*z,sin(angle),lateral[2]*z];
   return cross(normal,subtract(to,from));
  };
  const fold=(q,r)=>blend(q,r,spread);
  // The rounded shoulder narrows into the hand. It sits under the
  // coverts and the long flight feathers.
  section('fold',fold(body(.139,.049,.074),arm(0,-.053)),
   fold(body(-.287,.029,.065),arm(1,.062)),.076-.028*spread,.055-.038*spread,back,fold(up,[-c,0,-s]));
  const count=detail?9:5;
  for(let i=0;i<count;i++){
   const t=i/(count-1),angle=.53-1.29*t;
   const shade=blend(wing,slate,.17+.17*sin(3.67*i));
   const hand=blend(wrist,outer,-.048+.087*t);
   const lead=.043-.094*t;
   hand[0]+=L*c*lead;hand[2]+=L*s*lead;
   const from=fold(folded(-.066,angle,.055,.024),hand);
   const end=blend(outer,wrist,.86*t);
   const rake=.169*t+.085*sin(PI*t);
   end[0]-=L*c*rake;end[2]-=L*s*rake;
   const to=fold(body(-.358+.132*t**1.47,.052-.079*t,.068+.045*t),end);
   const guide=tangent(angle,from,to,handRoll);
   const width=(.02+.045*spread)*(detail?1:1.67);
   section('primary',from,to,width,.0047,shade,guide,-.16);
   // Secondaries fan out behind the elbow and tuck beside the flank.
   const r=t*.98,theta=.72-t*1.68;
   const x=fold(folded(.055,theta,.067,.047),arm(r,-.034));
   const y=fold(folded(-.246+.094*t,theta,.068,.045),arm(r,.166+.066*sin(PI*r)));
   section('secondary',x,y,(.022+.049*spread)*(detail?1:1.64),.0059,
    blend(wing,slate,.55+.24*cos(3.11*i)),tangent(theta,x,y));
  }
  // Two staggered ranks. The distal pale pigment belongs to each
  // individual vane, so its boundary curves and breaks at overlaps.
  const coverts=detail?9:4;
  for(let rank=0;rank<2;rank++)for(let j=0;j<coverts;j++){
   const t=(j+.42*rank)/(coverts-.5),theta=.91-1.91*t;
   const base=.056+.061*rank;
   const reach=-.175+.065*rank+.062*t-.009*sin(PI*t)+.004*cos(4.4*j+rank);
   const origin=fold(folded(base,theta,.073,.049),arm(t,-.051,.007+.008*rank));
   const end=fold(folded(reach,theta-.045,.082+.005*rank,.064+.006*rank),
    arm(t,.127-.046*rank+.029*sin(PI*t),.019+.008*rank));
   const col=warbler?blend(wing,back,.24+.2*rank+.11*sin(j*4.)):blend(slate,back,.29+.28*rank+.12*sin(j*4.));
   section('covert',origin,end,(.025+.032*spread)*(detail?1:2.12),.0055,col,tangent(theta,origin,end),(warbler?.838:.735)-.041*rank+.035*cos(j*3.6));
  }
 }
 for(const b of rig.legs){
  const joint=part=>[b[part+'X'],b[part+'Y'],b[part+'Z']];
  const knee=joint('knee'),foot=joint('foot');
  leg(joint('hip'),knee,.009);
  leg(knee,foot,.007,.02);
  if(detail)for(const theta of [-.61,0,.61,PI]){
   const yaw=b.footYaw+theta,reach=theta===PI?.04:theta?.055:.074;
   const toe=[foot[0]+L*reach*cos(yaw),foot[1]-.001*L,foot[2]+L*reach*sin(yaw)];
   leg(foot,toe,.0045);
  }
 }
}

export function drawSongbirds(rec,camera,limit,out,segment,oval,record,outside,focal,lag,display,land){
 const distance=a=>camera?hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
 for(const p of rec.windfalls??[]){
  const q=p.fruit;
  if(!q?.exposed||q.eaten||distance(q)>min(limit,7))continue;
  const r=q.radius;
  const skin=p.speciesId==='sparkleberry'?[.021,.014,.036]:p.speciesId==='red-bay'?[.019,.031,.077]:[.54,.022,.009];
  const row=oval(out,q.x,q.y,q.z,r,0,0,0,0,r,.97,...skin,1,.04,0,.39,0,0,0);
  if(row)row.materialId='berry-pulp';
 }
 for(const group of [rec.mockingbirds,rec.warblers])for(const raw of group??[]){
  if(!raw.present||raw.alive===false||!raw.bipedRig||outside?.(raw))continue;
  const d=distance(raw),range=min(limit,37);
  if(d>=range)continue;
  const first=out.length,a=sampleBird(raw,lag);
  const dy=display&&land&&display!==land&&!a.carried&&!a.airborne?display.height(a.x,a.z)-land.height(a.x,a.z):0;
  const pixels=focal&&d?focal*a.len/d:Infinity;
  model(a,out,segment,oval,min(1,5*(1-d/range)),pixels>34,pixels>70);
  if(dy)for(let i=first;i<out.length;i++)out[i].cy+=dy;
  record?.(raw,first,out.length);
 }
}
