import {Vector4} from 'three';
import {SIDE,STEP,recruit,siteSeed,leafScale} from './runner-sites.js';
import {meadow,benthicWave} from './coastal-benthos.js';
import {randomSequence} from './family.js';
import {animalMass} from './wildlife-anatomy.js';
import {fluidImpulse} from './animal-water.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {notice,advanceGaze} from './animal-attention.js';
import {advanceAlarm} from './wildlife-defence.js';
import {shrimpHabitat} from './coastal-nurseries.js';

export const arrowShrimp={
 id:'arrow-shrimp',commonName:'Arrow shrimp',scientific:'Tozeuma carolinense',guild:'seagrassShrimp',bodyMaterial:'crab-chitin',
 note:'Look along a blade for a fine, slightly upturned saw and a kink in a translucent green or pale abdomen. Six feet hold the shrimp in line with the grass while its front claws pick at the film. A sudden threat can send it backwards in a tail flick.'
};
const {sin,cos,abs,hypot,min,max,floor,atan2,PI}=Math;
const clamp=(v,lo,hi)=>max(lo,min(hi,v));
const wrap=t=>atan2(sin(t),cos(t));
const span=a=>a.len*a.sizeScale;
const wave=new Vector4();
const clearance=.094;

// Seek real spans of the same rooted runners available to the hand.
// Store their undeformed coordinates so a pose can follow seasonal
// shortening, progressive regrowth and oscillatory shear between surveys.
export function seekBlade(land,x,y,z,ctx,minRise=.055){
 const i=floor(x/STEP),j=floor(z/STEP);
 let best,cost=Infinity;
 for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
  const tx=floor(u/SIDE),tz=floor(v/SIDE),cell=u-tx*SIDE+(v-tz*SIDE)*SIDE;
  const site=recruit(land,u,v,cell,siteSeed(land,u,v));
  if(!site)continue;
  const id=tx+','+tz+'/cell/'+cell+'/';
  meadow(land,site.x,site.z,0,site.habitat,randomSequence(site.seed),
   (cx,cy,cz,axes,color,rough,range,root,trait,blade)=>{
    if(!blade||trait<1||trait>=2||cy-root[1]<minRise)return;
    const w=hypot(axes[3],axes[4],axes[5]);
    if(w<.0014)return;
    const score=(cx-x)**2+(cy-y)**2+(cz-z)**2-.0012*w/.005;
    if(score>=cost||ctx?.bladeCuts?.[id+trait]===0)return;
    cost=score;
    best={id:id+trait,trait,root:[...root],cx,cy,cz,w,ax:axes[0],ay:axes[1],az:axes[2]};
   },true);
  if(cost<.0004)break;
 }
 return best;
}

export function poseBlade(b,ctx,canopy){
 if(!b||!(canopy>.15))return;
 const [x,y,z]=b.root,day=ctx.land.climate?.dayOfYear??155;
 const depth=max(0,ctx.seaLevel-y),age=(day*5/365+b.trait)%1;
 const scale=leafScale(day,age,min(1.42,.42+.58*canopy));
 const reach=scale*(ctx.bladeCuts?.[b.id]??1);
 if(reach<.035||depth<=0)return;
 const sea=ctx.sea;
 let surge=0;
 if(sea?.bands)for(let i=0;i<2;i++){
  benthicWave(sea.bands[i],ctx.time,wave);
  surge+=cos(x*wave.x+z*wave.y+wave.z)*wave.w*Math.exp(-hypot(wave.x,wave.y)*depth);
 }
 const shear=.8*surge/(.36+abs(surge)),dx=shear*(sea?.wx??0),dz=shear*(sea?.wz??0);
 const h=(b.cy-y)*reach;
 const ax=b.ax+dx*b.ay,az=b.az+dz*b.ay,d=hypot(ax,b.ay,az);
 if(!d)return;
 return {x:x+(b.cx-x)*reach+dx*h,y:y+h,z:z+(b.cz-z)*reach+dz*h,
  fx:ax/d,fy:b.ay/d,fz:az/d,half:d*reach,w:b.w*scale,
  yaw:atan2(az,ax),pitch:-atan2(b.ay,hypot(ax,az))};
}

const femaleDays=180,maleDays=150;
export function arrowBuild(female,size){
 const len=(female?.049:.036)*(.8+.38*size);
 return {sex:female?'F':'M',len,width:len*.066,height:len*.074};
}
export function newArrow(random){
 const female=random()>=.5;
 return {...arrowBuild(female,random()),maxAge:(female?femaleDays:maleDays)*24*(.8+.4*random())};
}
export function arrowQuality(eco,key,stock){
 const film=max(0,(eco?.foodAt?.('epiphytes',key)??1)-.02);
 return Math.sqrt(max(0,stock-.02))*shrimpHabitat(eco,key)*film/(film+.065);
}
// The colony exchange admits q * (1 - p / sqrt(q)) settlers per
// site per brood interval. Balance these against p / mean lifespan
// in a connected bed with mates available. A depleted or isolated
// colony can subsequently die out and must be recolonized by movement.
export const broodDays=12;
export function arrowOccupancy(q){
 return q>0?min(1,q/(Math.sqrt(q)+2*broodDays/(femaleDays+maleDays))):0;
}

// Continuous settlement in a sheltered meadow. Weight a new individual's
// possible lifetime by its duration when sampling living residents. The
// fraction of its life already lived is uniform under constant arrivals.
export function arrowAge(female,duration,elapsed){
 const days=(female?femaleDays:maleDays)*Math.sqrt(.8**2+.8*duration);
 const growth=min(1,elapsed/.15);
 return {maxAge:days*24,age:elapsed*days*24,growth,
  lifeStage:growth<1?'juvenile':'adult'};
}
export function surveyArrows(land,flats,eco,key,random,push){
 const {id,commonName,scientific,guild,bodyMaterial}=arrowShrimp;
 const fraction=arrowOccupancy(arrowQuality(eco,key,eco.foodAt(guild,key)));
 const n=min(9,flats.length);
 for(let i=0;i<n;i++){
  const p=flats[floor((i+random())*flats.length/n)];
  const rank=(i+random())/n,seed=random()*4294967296>>>0;
  if(p.patch<.35)continue;
  const blade=seekBlade(land,p.x,p.bed+.125,p.z);
  if(!blade)continue;
  const rng=randomSequence(seed);
  const female=rng()<femaleDays/(femaleDays+maleDays);
  const build=arrowBuild(female,rng());
  const green=rng()<.63;
  const vacant=rng()>=fraction;
  const [x,bedY,z]=blade.root;
  push({speciesId:id,commonName,scientific,guild,bodyMaterial,...build,rank,blade,sampledOccupancy:true,vacant,
   x,y:bedY+.11,z,homeX:x,homeZ:z,homeAlong:p.a,homeD:p.d,bedY,
   color:green?[.193,.401,.084]:[.59,.54,.395],
   accent:green?[.41,.55,.172]:[.73,.58,.41],...arrowAge(female,rng(),rng())},seed);
 }
}

// Body-local units are fractions of adult length scaled at the current
// growth stage. The tail hinges about the transverse axes. The serrated
// rostrum is continuous with the carapace.
export function arrowFrame(a){
 const l=span(a),c=cos(a.yaw),s=sin(a.yaw),v=sin(a.pitch),u=cos(a.pitch);
 return (x,y=0,z=0)=>{
  const d=l*(u*x+v*y);
  return {x:a.x+d*c-l*z*s,y:a.y+l*(u*y-v*x),z:a.z+d*s+l*z*c};
 };
}
const rest=[-.19,-.13,.73,-.08,-.18,-.09];
const lengths=[.061,.061,.071,.061,.088,.091];
const radii=[.041,.041,.040,.043,.032,.025,.017];
// A ground forager has a longer abdomen, without the sharp bend
// needed to lie against a blade. The solver and the skin share the links.
const sifterRest=[-.113,-.065,.095,.164,.092,-.055];
const sifterLengths=[.082,.086,.088,.086,.088,.091];
const sifterRadii=[.066,.063,.06,.052,.042,.032,.019];
const carapace=[[.066,.005,.042],[.156,.008,.024],[.376,.013,.009],[.5,.034,.002]];
const sifterHead=[[.066,.005,.063],[.156,.008,.041],[.241,.026,.012],[.322,.049,.002]];
export function shrimpSpine(a,point=arrowFrame(a)){
 const nodes=[],sift=a.arrow.sifter;
 const radiiHere=sift?sifterRadii:radii,links=sift?sifterLengths:lengths;
 let x=-.067,y=0,theta=0;
 nodes.push({...point(x,y),r:radiiHere[0]});
 for(const [i,q] of a.arrow.tail.entries()){
  theta+=q.angle;
  x-=links[i]*cos(theta);y-=links[i]*sin(theta);
  nodes.push({...point(x,y),r:radiiHere[i+1]});
 }
 nodes.reverse();
 for(const [x,y,r] of sift?sifterHead:carapace)
  nodes.push({...point(x,y),r});
 return nodes;
}

// A power stroke bends the abdomen and sweeps a spread fan forwards.
// The fan folds on recovery. Return resistance to the body, including
// the smaller passive load of the abdominal segments.
function flex(r,h,L,normal,along,wet){
 let theta=0,turn=0,drive=0,lift=0,dx=0,dy=0;
 const neutral=r.sifter?sifterRest:rest,links=r.sifter?sifterLengths:lengths;
 const curl=clamp(r.flick/.052,0,1);
 r.flick=max(0,r.flick-h);
 for(const [i,q] of r.tail.entries()){
  const target=neutral[i]+curl*(i===2?.23:.355);
  const drag=clamp((normal+dy)*cos(theta)-(along+dx)*sin(theta),-.55,.55);
  q.rate+=h*(1450*(target-q.angle)-52*q.rate+wet*1.12*drag/L);
  const next=q.angle+h*q.rate;
  q.angle=clamp(next,neutral[i]-.33,neutral[i]+.5);
  if(q.angle!==next)q.rate=0;
  theta+=q.angle;turn+=q.rate;
  dx+=turn*L*links[i]*sin(theta);dy-=turn*L*links[i]*cos(theta);
  const area=i===5?(turn>0?1:.09):.026;
  drive-=wet*area*dx*abs(dx)/L;
  lift-=wet*area*dy*abs(dy)/L;
 }
 return {drive,lift};
}
export function holdArrow(a,dt,burst,flow,surface){
 const r=a.arrow;
 r.grip=0;r.support=r.blade=null;r.scan=0;
 if(burst>.45&&r.cool<=0){r.cool=.54;r.flick=.097;}
 r.cool-=dt;
 const n=Math.ceil(dt*180);
 for(let i=0;i<n;i++)flex(r,dt/n,span(a),(a.vy??0)-(flow?.y??0),0,Number(a.y<surface));
}

// A braced foot has a fixed purchase along the moving blade. Resolve two
// links to it in the leg's bend plane. If it is beyond reach, the limb
// extends and loses purchase. The shorter front pairs rake the surface.
export function arrowLimbs(a,draw){
 const r=a.arrow,L=span(a),at=arrowFrame(a),b=r.support;
 let planted=0,picking=0;
 for(const side of [-1,1])for(let i=0;i<5;i++){
  const fore=i>=3,reach=(i===3?.132:i===4?.118:.137)*L;
  const u=-.052+.04*i,along=u+(i-2)*.022+(fore?.022*sin(r.beat+side):0);
  const hip=at(u,-.019,.024*side);
  let foot=at(along,-.068-.022*cos(i+side+r.beat),side*.048),contact=false;
  if(b&&abs(along)*L<=b.half){
   const edge=side*min(b.w,.039*L);
   const x=b.x+b.fx*along*L-sin(b.yaw)*edge;
   const y=b.y+b.fy*along*L;
   const z=b.z+b.fz*along*L+cos(b.yaw)*edge;
   if(hypot(x-hip.x,y-hip.y,z-hip.z)<reach){
    foot={x,y,z};contact=true;
    if(fore)picking++;else planted++;
   }
  }
  if(!draw)continue;
  const dx=foot.x-hip.x,dy=foot.y-hip.y,dz=foot.z-hip.z;
  const d=max(1e-8,hypot(dx,dy,dz)),s=sin(a.yaw),c=cos(a.yaw);
  const dot=(dz*c-dx*s)/(d*d);
  const x=-s-dot*dx,y=-dot*dy,z=c-dot*dz;
  const bend=side*.5*Math.sqrt(max(0,reach*reach-d*d))/max(1e-8,hypot(x,y,z));
  const knee={x:hip.x+dx*.5+x*bend,y:hip.y+dy*.5+y*bend,z:hip.z+dz*.5+z*bend};
  draw(hip,knee,foot,i,side,contact);
 }
 return {grip:planted/6,bite:picking/4};
}

function aim(a,dt,time){
 const f=a.attention;
 for(const [i,e] of a.arrow.eyes.entries()){
  const side=i*2-1;
  const dx=f?.x-a.x,dz=f?.z-a.z;
  const cross=side*(cos(a.yaw)*dz-sin(a.yaw)*dx);
  const forward=dx*cos(a.yaw)+dz*sin(a.yaw);
  const visible=f&&time<f.until&&cross>-.2*span(a);
  const pan=visible?clamp(atan2(cross,forward),.47,2.4):1.08+.5*cos(a.phase+3*i);
  const gain=-Math.expm1(-16*dt);
  e.pan+=gain*(pan-e.pan);
  e.tilt+=gain*((visible?clamp(atan2(f.y-a.y,hypot(dx,dz))+a.pitch,-.6,.6):0)-e.tilt);
 }
}
function perch(b,L){
 return {x:b.x+sin(b.pitch)*cos(b.yaw)*clearance*L,y:b.y+cos(b.pitch)*clearance*L,
  z:b.z+sin(b.pitch)*sin(b.yaw)*clearance*L};
}

export function startArrow(a,land,seaLevel,ecology,time,opening){
 if(a.arrow)return;
 const phase=a.phase??0;
 const sifter=!!a.siftsBed;
 const r=a.arrow={sifter,blade:a.blade,turn:0,dip:0,beat:phase,cool:0,flick:0,scan:0,
  grip:0,effort:0,tail:(sifter?sifterRest:rest).map(angle=>({angle,rate:0})),
  eyes:[{pan:1,tilt:0},{pan:1,tilt:0}]};
 a.pitch=0;
 const ctx={land,ecology,seaLevel,time};
 const b=poseBlade(r.blade,ctx,ecology?.canopyAt?.(a.sectorKey,a.bedY,a.homeAlong));
 if(b){
  Object.assign(a,perch(b,span(a)),{yaw:b.yaw,pitch:b.pitch});
  r.support=b;
 }
 if(!opening){r.grip=arrowLimbs(a).grip;return;}
 // Carry a prior resting or swimming stroke through the first survey.
 // No meals or water impulses from before the visit are replayed.
 const n=30+floor(10*(1+cos(phase)));
 for(let i=n;i>0;i--){
  ctx.time=time-i/40;
  swimArrow(a,.025,ctx);
  advanceGaze(a,.025,ctx.time);
 }
}

// Sample a reachable patch of the actual bed. The feet use a local
// tangent over less than a third of a body length. Release the old
// contacts before rowing to fresh sediment. Inactive animals brace.
function bedTarget(a,land,r,L,active){
 if(!r.blade||r.scan<=0){
  const yaw=a.yaw+.87*sin(r.beat*.37+a.phase);
  const step=r.blade&&active?L*(.61+.23*cos(r.beat)):0;
  r.blade={x:a.x+step*cos(yaw),z:a.z+step*sin(yaw),yaw:step?yaw:a.yaw,id:'sediment'};
  r.scan=active?.8+.46*sin(r.beat):1.4;
 }
 const {x,z,yaw}=r.blade,dx=cos(yaw),dz=sin(yaw);
 const y=land.height(x,z),up=land.height(x+.17*L*dx,z+.17*L*dz)-y;
 const pitch=-atan2(up,.17*L);
 return {x,y,z,yaw,pitch,fx:dx*cos(pitch),fy:-sin(pitch),fz:dz*cos(pitch),half:.26*L,w:.071*L};
}

export function swimArrow(a,dt,ctx,graze){
 if(dt<=0)return;
 const {land,ecology,time,sea}=ctx,r=a.arrow,L=span(a),key=a.foodSector??a.sectorKey;
 const canopy=a.bedCanopy??ecology?.canopyAt?.(key,a.bedY,a.homeAlong)??0;
 const water=ctx.waterHeightAtFn?.(sea,land,a.x,a.z)??ctx.seaLevel;
 const wet=clamp((water-a.y)/L*10+.5,0,1);
 const threat=ctx.stimuli?.senseThreat(a,ctx.nearList?.('predatorsSea',a)??ctx.predatorsSea??[],ctx.seaLevel);
 a.fear=max(0,(a.fear??0)-dt*.74,threat?.threat??0);
 const danger=a.fear>.32||!!a.releaseAlarm;
 if(threat?.threat>.32&&Number.isFinite(threat.threatX+threat.threatZ)){
  a.escapeX=a.x-threat.threatX;a.escapeZ=a.z-threat.threatZ;
 }
 r.cool-=dt;r.scan-=dt;
 if(danger){
  r.blade=null;
  if(wet&&r.cool<=0){r.flick=.11;r.cool=.69;}
  if(a.releaseAlarm)advanceAlarm(a,dt,1);
 }
 if(!r.sifter&&!danger&&canopy>.15&&!r.blade&&r.scan<=0){
  r.blade=seekBlade(land,a.x,a.y,a.z,ctx);
  r.scan=.67+.26*cos(a.phase);
 }
 const b=r.sifter?(!danger&&bedTarget(a,land,r,L,ctx.foraging)):poseBlade(r.blade,ctx,canopy);
 const dist=b?hypot(b.x-a.x,b.y-a.y,b.z-a.z):Infinity;
 if(!b||!r.sifter&&dist>.43||b.y>water||b.half<.075*L)r.blade=null;
 r.support=r.blade&&b;
 const target=r.support?perch(b,L):null;
 const dx=target?target.x-a.x:0,dz=target?target.z-a.z:0;
 const dy=target?target.y-a.y:a.bedY+.13-a.y;
 if(target){
  const pick=min(b.half,.13*L);
  notice(a,r.blade.id,'food',b.x+b.fx*pick,b.y+b.fy*pick,b.z+b.fz*pick,.46,time,.4);
 }
 const {grip,bite}=arrowLimbs(a);
 r.grip=grip;
 const range=hypot(dx,dy,dz);
 const line=target&&range<L*.72;
 const yaw=line?b.yaw:target?atan2(dz,dx):danger?atan2(-(a.escapeZ??0),-(a.escapeX??0)):a.yaw+.29*sin(a.phase);
 const incline=line?b.pitch:clamp(-atan2(dy,max(L,hypot(dx,dz))),-.99,.99);
 const flow=sea?.flow?.(a.x,a.z),cell=ctx.exchange?.at(a.x,a.z,water,a.bedY,flow);
 const m=animalMass(a);
 const field=barriers(land),solid=field||ctx.shellField;
 const old=solid&&{x:a.x,y:a.y,z:a.z,yaw:a.yaw,pitch:a.pitch,tail:r.tail.map(q=>({...q})),nodes:shrimpSpine(a)};
 const n=Math.ceil(dt*180),h=dt/n;
 // The paired paddles can scull sideways while the body aligns.
 // Taper the stroke as the toes approach their contact plane.
 const effort=wet*(danger?0:target?min(1,Math.sqrt(1.75*range/L)):.62)*(1-grip);
 const norm=max(range,.002*L);
 const rx=target?dx/norm:0,ry=target?dy/norm:0,rz=target?dz/norm:0;
 r.row=target?{x:rx,y:ry,z:rz}:null;
 for(let i=0;i<n;i++){
  // Rowing legs sweep backwards with the broad face open and fold
  // on recovery. Drag acts on speed relative to this water parcel.
  r.effort+=(effort-r.effort)*-Math.expm1(-17*h);
  r.beat=(r.beat+h*(12+47*r.effort))%(2*PI);
  const c=cos(a.yaw),s=sin(a.yaw),u=cos(a.pitch),v=sin(a.pitch);
  const vx=a.vx-(cell?.u??flow?.x??0),vy=a.vy-(cell?.v??flow?.y??0),vz=a.vz-(cell?.w??flow?.z??0);
  const along=vx*c+vz*s;
  const tail=flex(r,h,L,along*v+vy*u,along*u-vy*v,wet);
  let thrust=0;
  for(let j=0;j<5;j++){
   const stroke=cos(r.beat-j*1.04)*r.effort;
   thrust+=stroke*abs(stroke)*(stroke>0?1:.15);
  }
  const drive=thrust*27*L;
  const axial=tail.drive*u+tail.lift*v,lift=tail.lift*u-tail.drive*v;
  const drag=(8+min(70,2*hypot(vx,vy,vz)/L))*wet;
  fluidImpulse(a,m,cell,
   h*(wet*(axial*c+drive*(target?rx:u*c))-vx*drag),
   h*(wet*(lift+drive*(target?ry:-v))-vy*drag),
   h*(wet*(axial*s+drive*(target?rz:u*s))-vz*drag),drag*h);
  // Finite reach and limited holding force. Current can overcome
  // planted contacts. The roots transmit their load to the fixed bed.
  if(grip){
   const pull=(d,speed)=>h*grip*clamp(440*d-28*speed,-55*L,55*L);
   a.vx+=pull(dx,a.vx);a.vy+=pull(dy,a.vy);a.vz+=pull(dz,a.vz);
  }
  const steer=wet*(line||danger?1:.2+.8*r.effort)+grip;
  r.turn+=h*(65*steer*wrap(yaw-a.yaw)-12*r.turn);
  r.dip+=h*(70*steer*(incline-a.pitch)-13*r.dip);
  a.yaw+=h*clamp(r.turn,-5,5);a.pitch=clamp(a.pitch+h*r.dip,-1.56,1.56);
  a.vy-=9.81*(1-wet)*h;
  a.x+=a.vx*h;a.y+=a.vy*h;a.z+=a.vz*h;
 }
 a.bedY=land.height(a.x,a.z);
 const nodes=shrimpSpine(a);
 let lift=0;
 for(const [j,p] of nodes.entries()){
  const rad=L*p.r;
  if(p.y<a.bedY+.18*L)lift=max(lift,land.height(p.x,p.z)+rad-p.y);
  if(!solid)continue;
  const q=old.nodes[j];
  if(blocked(field,q.x,q.y,q.z,p.x,p.y,p.z,rad,true)||blocked(ctx.shellField,q.x,q.y,q.z,p.x,p.y,p.z,rad,true)){
   Object.assign(a,{x:old.x,y:old.y,z:old.z,yaw:old.yaw,pitch:old.pitch,vx:0,vy:0,vz:0});
   r.tail=old.tail;r.blade=r.support=null;r.grip=0;
   break;
  }
 }
 if(lift>0){a.y+=lift;a.vy=max(0,a.vy);}
 a.speed=hypot(a.vx,a.vz);
 aim(a,dt,time);
 const meal=wet&&r.grip&&bite&&b.y<water&&(r.sifter?ctx.foraging:ecology?.foodAt?.('epiphytes',key)>.02);
 if(meal&&graze)graze(a,ctx,dt*.032*grip*bite,dt);
 if(r.sifter){
  a.state=danger?'tail-flipping':meal?'sifting':r.grip?'resting':'swimming';
  a.stateLabel=danger?'flexing tail to escape':meal?'raking sand for amphipods':r.grip?'braced on the bed':'rowing over the bottom';
  return;
 }
 a.state=danger?'tail-flipping':meal?'grazing':r.grip?'resting':'swimming';
 a.stateLabel=danger?'flexing tail to escape':meal?'picking algae from a blade':r.grip?'holding a seagrass blade':'swimming between shoots';
}
