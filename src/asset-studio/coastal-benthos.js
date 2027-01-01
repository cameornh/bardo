import {flatLeaf,sheetSpans,whorl} from './seagrass-blades.js';
import {OCEAN_SIZE} from './ocean.js';

// Shell Island subtidal colonies. Lengths are in metres. Candidate habitat is a
// continuous world field; growth forms use a site's own seeded random stream.
const TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const ramp = (lo, hi, x) => { const t = clamp((x-lo)/(hi-lo)); return t*t*(3-2*t); };

export function benthicHabitat(depth, shore, slope, patch) {
 const bay = shore > 222;
 const scour = bay ? .12 : .83*(1-ramp(.45,1.8,depth));
 const light = (1-ramp(1.9,3.4,depth))*ramp(.22,.42,depth);
 const cover = light*ramp(.23,.70,patch)*(1-scour*.63)*(1-ramp(.14,.38,slope));
 return {cover, scour,
  shoal: .13+.78*scour+.48*(1-cover),
  turtle: (.24+1.8*cover)*(1-scour)*(.5+.5*ramp(.35,.9,depth)),
  manatee: (.05+.65*ramp(.58,1.45,depth))*(.6+.4*cover)};
}

const grasses = {
 'seagrass-bed': {length:.40, width:.0056, thickness:.0010, color:[.074,.23,.077]},
 'star-grass': {internodeScale:.52},
 'widgeon-grass': {length:.18, internodeScale:.49, width:.00053, thickness:.00011, color:[.14,.325,.045]},
 'shoal-grass': {length:.24, internodeScale:.54, width:.0024, thickness:.0009, color:[.13,.28,.085]},
 'manatee-grass': {length:.47, width:.0025, thickness:.0025, color:[.082,.24,.12]}
};

export function strand(emit, from, to, width, thickness, color, root, trait, range, rough=.55, blade, junction, rim) {
 const dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2];
 const length=Math.hypot(dx,dy,dz);
 if(length<.0001)return;
 const horizontal=Math.hypot(dx,dz);
 const bx=horizontal>1e-6?-dz/horizontal:1,bz=horizontal>1e-6?dx/horizontal:0;
 const nx=dy*bz/length,ny=(dz*bx-dx*bz)/length,nz=-dy*bx/length;
 const cx=(to[0]+from[0])*.5,cy=(to[1]+from[1])*.5,cz=(to[2]+from[2])*.5;
 const overlap=blade?.5:trait>=1&&trait<2?.69:.58;
 emit(cx,cy,cz,[dx*overlap,dy*overlap,dz*overlap,bx*width,0,bz*width,-nx*thickness,-ny*thickness,-nz*thickness],
  color,rough,range,root,trait,blade,junction,rim);
}

export function runnerForm(habitat,random){
 const broad=habitat.turtle+habitat.manatee;
 const choice=random()*(broad+habitat.shoal+(habitat.star??0)+(habitat.widgeon??0));
 return choice<habitat.turtle?'seagrass-bed':choice<broad?'manatee-grass':choice<broad+habitat.shoal?'shoal-grass':
  choice<broad+habitat.shoal+(habitat.star??0)?'star-grass':'widgeon-grass';
}

// Alternating short shoots advance along a curved rhizome. The youngest leaf
// emerges inside older splayed leaves; a clone shares blade width and posture.
export function meadow(land, x, z, sea, habitat, random, emit, live=false,round=live) {
 const id=runnerForm(habitat,random);
 const form=grasses[id],size=.65+.54*random(),breadth=.77+.46*random();
 let heading=random()*TAU,rx=x,rz=z,branch;
 const female=random()<.5,reproductive=random()<.23,bloom=random()*.999;
 const initialFan=heading+1.2;
 const finePatch=live && !!form.internodeScale;
 // A similar length of runner carries more nodes on short-internode
 // species. Preserve the old patch survey where no length was supplied.
 const spacing=live?(form.internodeScale??1):1;
 const shoots=habitat.runnerLength!=null
  ?Math.max(1,Math.round(habitat.runnerLength/((.055+.095*.5)*spacing)))
  :(finePatch?9:5)+Math.floor(4*habitat.cover+random()*2);
 const roots=[];
 for(let s=0;s<shoots;s++){
  const y=land.height(rx,rz),root=[rx,y,rz],room=sea-y-.09;
  const fan=initialFan+(finePatch?3.8:1.9)*(random()-.5),leaves=3+(random()<habitat.cover?1:0),cohort=random();
  if(room>.11)roots.push(root);
  if(s===Math.floor(shoots/2))branch={x:rx,z:rz,heading:heading+(random()<.5?-1:1)*(1.05+.52*random())};
  if(room>.11&&id==='star-grass')whorl(emit,root,fan,size,breadth,cohort,random);
  else if(room>.11)for(let b=0;b<leaves;b++){
   const rank=b/(leaves-1),length=Math.min(room*.90,form.length*size*(.44+.55*rank)*(.88+.24*random()));
   const angle=fan+(b%2)*Math.PI+(id==='manatee-grass'?b*.72:0)+1.05*(random()-.5);
   const curl=.15+rank*.55+.23*random(),twist=(random()-.5)*1.05;
   const age=(cohort+b/leaves+.09*random())%1,trait=1+age*.999;
   if(live && id!=='manatee-grass'){
    if(id==='widgeon-grass'){
     flatLeaf(emit,root,angle+twist*.24,length,breadth*form.width,curl,rank,age,trait,false,form);
     continue;
    }
    const shoal=id==='shoal-grass';
    flatLeaf(emit,root,angle+twist*.24,length*(shoal?.62:.94),
     breadth*(shoal?.0011:.0047),curl,rank,age,trait,shoal);
    continue;
   }
   let from=root;
   const sections=round?8:4;
   for(let j=1;j<=sections;j++){
    const t=j/sections,run=length*(.035*t+curl*t*t),a=angle+twist*t;
    const to=[rx+run*Math.cos(a),y+length*(t-.42*curl*t*t*t),rz+run*Math.sin(a)];
    const tip=j===sections?1:0,wear=tip*rank*(.10+.25*age);
    const color=form.color.map((c,k)=>c*(.6+.44*t)*(1-wear)+[.35,.28,.105][k]*wear);
    strand(emit,from,to,form.width*breadth*(1-.25*tip),form.thickness,color,root,trait,46,.55,round?7:undefined);
    from=to;
   }
  }
  if(id==='seagrass-bed'&&reproductive&&s===1&&room>.12){
   const base=[rx,y+.018,rz];
   for(let k=0;k<3;k++){
    const a=fan+TAU*k/3;
    strand(emit,base,[rx+.011*Math.cos(a),y+.043,rz+.011*Math.sin(a)],
     female?.0016:.004,.0014,female?[.50,.44,.27]:[.43,.22,.20],root,5+bloom,12);
   }
   if(female)strand(emit,base,[rx,y+.041,rz],.010,.010,[.19,.30,.082],root,6+bloom,13);
  }
  heading+=(random()-.5)*1.06+(id==='widgeon-grass'?(s%2?.78:-.78):0);
  if(branch&&s===shoots-3){rx=branch.x;rz=branch.z;heading=branch.heading;}
  const step=(.055+random()*.095)*spacing;
  rx+=step*Math.cos(heading);rz+=step*Math.sin(heading);
 }
 if(!roots.length)return;
 const focus=roots[Math.floor(roots.length/2)];
 const extent=Math.max(...roots.map(p=>Math.hypot(p[0]-focus[0],p[2]-focus[2])));
 return {materialId:id,x:focus[0],y:focus[1]+.085,z:focus[2],r:extent+.13,viewAngle:initialFan+.45};
}

const whipColors=[[.58,.25,.046],[.69,.46,.105],[.41,.091,.22],[.64,.59,.47]];
// A single holdfast feeds a curved axial whip. Laterals grow from actual
// nodes, longest near the base, with fine secondary forks on older colonies.
export function seaWhip(root, room, scour, random, emit, live=false) {
 const juvenile=random()<.28,age=random(),angle=TAU*random();
 const height=Math.min(room*.80,juvenile?.035+.072*age:((live?.16:.10)+(live?.55:.36)*age)*(1-.3*scour));
 if(height<.032)return;
 const trait=(juvenile?2:3)+random()*.999,color=whipColors[Math.floor(random()*whipColors.length)];
 const width=live?.0016+.00115*age:.0018+.010*height,lean=(random()-.5)*.77,twist=(random()-.5)*.47;
 const at=(u,v,h)=>[root[0]+height*(u*Math.cos(angle)-v*Math.sin(angle)),root[1]+height*h,
  root[2]+height*(u*Math.sin(angle)+v*Math.cos(angle))];
 const axis=t=>at(lean*t*t+.044*Math.sin(4*t)*t,twist*t*t,t);
 const joint=i=>i===nodes?1:live?.34*i/nodes:i/nodes;
 const nodes=juvenile?2:4+Math.floor(age*2);
 let from=root;
 for(let i=1;i<=nodes;i++){
  const t=joint(i),to=axis(t);
  const segments=live&&i===nodes?5:1;
  for(let k=1;k<=segments;k++){
   const u=joint(i-1)+(t-joint(i-1))*k/segments,point=axis(u);
   strand(emit,from,point,width*(1-.44*u),width*(1-.44*u),color,root,trait,45);
   from=point;
  }
  from=to;
  if(i===nodes||(juvenile&&age<.58))continue;
  const side=i%2?1:-1,span=(.35+.49*random())*(1-.45*t),spread=.28+.33*random();
  if(live){
   // A few basal forks carry long, nearly bare rods. The higher growing
   // tips tend to sweep together, while lower branches bow outwards.
   let last=to;
   for(let k=1;k<=5;k++){
    const s=k/5,bow=.48*s+.52*Math.sin(s*Math.PI*.58);
    const heightGain=span*(.86+.12*spread);
    const point=at(lean*t*t+.044*Math.sin(4*t)*t + side*span*spread*bow + (lean+.25)*.65*s*s,
     twist*t*t+(.14*Math.sin(i*2.4)*bow+twist*.52*s*s),t+heightGain*s);
    const radius=width*(.80-.32*s);
    strand(emit,last,point,radius,radius,color,root,trait,45);
    if(!juvenile && k>1 && (i+k)%3===0){
     const tint=color.map(c=>c*.72+.21);
     // Small patches of pale extended calyces follow the living axis.
     for(let p=1;p<=3;p++){
      const f=p*.23,side=p%2?1:-1;
      const base=point.map((v,j)=>last[j]+f*(v-last[j]));
      const end=[base[0]+side*radius*1.32*Math.cos(angle),base[1]+radius*.7,base[2]+side*radius*1.32*Math.sin(angle)];
      strand(emit,base,end,radius*.62,radius*.62,tint,root,trait,5,.7);
     }
    }
    last=point;
   }
   continue;
  }
  const out=s=>at(lean*t*t+.044*Math.sin(4*t)*t+side*span*spread*(.3*s+.7*s*s),
   twist*t*t+.08*side*s,t+Math.min(1.18-t,span)*s*(1-.22*s));
  const fork=out(.46),bend=out(.76),end=out(1);
  strand(emit,to,fork,width*.70,width*.70,color,root,trait,45);
  strand(emit,fork,bend,width*.59,width*.59,color,root,trait,44);
  strand(emit,bend,end,width*.44,width*.44,color,root,trait,44);
  if(!juvenile&&age>.32&&i%2===1){
   const tip=[end[0]-.095*height*side*Math.cos(angle),end[1]+height*.025,end[2]-.095*height*side*Math.sin(angle)];
   strand(emit,fork,tip,width*.34,width*.34,color,root,trait,39);
  }
 }
 return {x:root[0],y:root[1]+height*.30,z:root[2],r:height*.45,materialId:'sea-whip',
  viewAngle:angle+Math.PI*.5,stage:juvenile?'recruit':'established',root:[...root]};
}

export function reefSponge(root, room, random, emit) {
 const radius=Math.min(room*.52,.045+.108*random()),height=radius*(.78+.45*random());
 const tone=.74+.43*random(),color=[.21*tone,.125*tone,.082*tone],lobes=5+Math.floor(random()*3);
 // Fused walls surround a real opening; the depression remains visible from above.
 const a0=random()*TAU;
 for(let i=0;i<lobes;i++){
  const a=a0+TAU*i/lobes,c=Math.cos(a),s=Math.sin(a);
  const base=[root[0]+radius*.53*c,root[1]-.006,root[2]+radius*.53*s];
  const mouth=[root[0]+radius*.35*c,root[1]+height*(.85+.15*random()),root[2]+radius*.35*s];
  strand(emit,base,mouth,radius*.32,radius*.28,color,root,0,40,.86);
 }
 return {x:root[0],y:root[1]+height*.45,z:root[2],r:radius,materialId:'sea-sponge'};
}

// A fan of thin, ruffled Ulva blades. Each has its own growing tip,
// material line and renewal phase. Cross sections roll around the local
// tangent, leaving the two ends of a joint at the same point in space.
export function seaLettuce(root,room,random,emit){
 const size=Math.min(.62*room,.118+.147*random());
 const count=4+Math.floor(random()*4),az=TAU*random(),phase=random();
 const green=.74+.39*random();
 for(let j=0;j<count;j++){
  const a=az+TAU*(j+random()*.46)/count,c=Math.cos(a),s=Math.sin(a);
  const angle=.47+random()*.95,len=size*(.68+.44*random());
  const width=len*(.22+.106*random()),curl=TAU*random();
  const trait=4+(phase+j/count)%1,pigment=green*(.83+.35*random());
  const n=sheetSpans;
  let last=root;
  for(let k=1;k<=n;k++){
   const t=k/n,u=(k-.5)/n;
   const out=len*(.12*t+.62*angle*t*t+.042*Math.sin(curl+8*t)*t);
   const rise=len*(t-.34*angle*t**3);
   const offset=len*.121*t*Math.sin(6*t+curl);
   const tip=[root[0]+out*c-offset*s,root[1]+rise,root[2]+out*s+offset*c];
   const dx=tip[0]-last[0],dy=tip[1]-last[1],dz=tip[2]-last[2];
   const inv=1/Math.hypot(dx,dy,dz),x=dx*inv,y=dy*inv,z=dz*inv;
   const roll=.41*Math.sin(11*u+curl)+.29*Math.sin(4*u-curl);
   // Start across the fan, remove the tangent component, then roll.
   const dot=c*z-s*x,q=1/Math.sqrt(1-dot*dot);
   const bx=(-s-dot*x)*q,by=-dot*y*q,bz=(c-dot*z)*q;
   const R=Math.cos(roll),S=Math.sin(roll);
   const i=R*bx+S*(y*bz-z*by),m=R*by+S*(z*bx-x*bz),l=R*bz+S*(x*by-y*bx);
   const w=width*(.11+.96*Math.sin(2.86*u)**.72)*(.94+.14*Math.sin(17*u+curl));
   const h=.0014*(1-.46*u),tint=pigment*(.93+.07*Math.cos(3*u+curl));
   emit(last[0]+dx/2,last[1]+dy/2,last[2]+dz/2,
    [dx/2,dy/2,dz/2,i*w,m*w,l*w,(y*l-z*m)*h,(z*i-x*l)*h,(x*m-y*i)*h],
    [(.058+.051*u)*tint,.26*tint,.018*tint],.46,29,root,trait,9+u);
   last=tip;
  }
 }
 return {x:root[0],y:root[1]+size*.39,z:root[2],r:size,materialId:'sea-lettuce',form:'sheet'};
}

export function macroalga(root, room, drift, random, emit, turf=false,live=false){
 const height=Math.min(room*.72,.055+random()*.15)*(turf?.58:1),branches=(turf?7:3)+Math.floor(random()*3),az=TAU*random();
 const trait=4+random()*.999;
 for(let i=0;i<branches;i++){
  const a=az+TAU*(i+random()*.54)/branches,c=Math.cos(a),s=Math.sin(a);
  const len=height*(.61+.48*random()),reach=drift?1.1:.54;
  const at=(r,h,w)=>[root[0]+len*(c*r-s*w),root[1]+len*h,root[2]+len*(s*r+c*w)];
  const fork=at(reach*.5,drift?.21:.51,0),top=at(reach,drift?.38:.98,.1);
  const color=drift?[.28,.072,.058]:turf?(Math.sin(3.45*root[0]-root[2]*1.2)>.3?[.114,.037,.033]:[.057,.14,.029]):[.16,.32,.11];
  const width=drift?.0048:len*(turf?.084:.17);
  const thick=drift?width:width*.19;
  // The two distal lobes meet the same junction on each frond.
  const stem=live&&!drift,cohort=stem?4+(trait-4+i/branches)%1:trait;
  strand(emit,root,fork,width,thick,color,root,cohort,35,.55,stem?4:undefined);
  strand(emit,fork,top,width*.82,thick,color,root,cohort,35,.55,stem?5:undefined);
  strand(emit,fork,at(reach*.76,drift?.51:.88,-.28),width*.73,thick,color,root,cohort,stem?35:34,.55,stem?5:undefined);
 }
 return {x:root[0],y:root[1]+height*.27,z:root[2],r:height,materialId:turf?'algal-crust':'benthic-algae',form:turf?'turf':drift?'drift':'rooted'};
}

// The most energetic component of each of two *actual* ocean bands drives
// coherent near-bed surge. Only the temporal phase changes between wind edits.
const dominantModes=new WeakMap();
export function benthicWave(band, time, out){
 const modes=band?.modes;
 if(!modes?.length)return out.set(0,0,0,0);
 let m=dominantModes.get(modes);
 if(!m){
  m=modes.reduce((a,b)=>a.a>=b.a?a:b);
  let ix=m.index%OCEAN_SIZE;
  if(ix>OCEAN_SIZE/2)ix-=OCEAN_SIZE;
  const iz=Math.floor(m.index/OCEAN_SIZE),scale=TAU/band.metres;
  m={kx:scale*(ix*band.cos-iz*band.sin),kz:scale*(ix*band.sin+iz*band.cos),
   phase:m.phase,omega:m.omega,a:2*m.a*band.orbitalGain};
  dominantModes.set(modes,m);
 }
 return out.set(m.kx,m.kz,m.phase+time*m.omega,m.a);
}

export const benthicPoseGLSL = /* glsl */`
 attribute vec4 benthicStroke;
 uniform vec4 benthicWaveA,benthicWaveB;
 uniform vec2 benthicHeading,benthicFeeding;
 uniform float benthicDay,benthicDatum;
 float bedSurge(vec4 wave,vec2 root,float depth){
  return cos(dot(root,wave.xy)+wave.z)*wave.w*exp(-length(wave.xy)*depth);
 }
 bool poseBenthos(inout vec3 center,inout vec3 A,inout vec3 B,inout vec3 C,inout vec3 tint,float biomass){
  float kind=floor(benthicStroke.w);
  if(kind<.5)return true;
  float trait=fract(benthicStroke.w),size=1.,flex=.18;
  vec3 offset=benthicStroke.xyz,root=center-offset;
  if(kind==7.||kind==8.){
   // A shared phase per mouth. Fold the tentacles inward during capture,
   // pause, then extend to intercept another drifting particle.
   float cycle=fract(trait+benthicFeeding.x*(.10+.064*trait));
   float open=(1.-smoothstep(.54,.77,cycle))+smoothstep(.81,1.,cycle);
   float extension=kind==8.?.32:mix(.13,1.,open*smoothstep(0.,.32,benthicFeeding.y));
   mat3 fold=mat3(extension,0.,0., 0.,.48+.52*extension,0., 0.,0.,extension);
   center=root+fold*offset; A=fold*A; B=fold*B; C=fold*C;
   return true;
  }
  if(kind<1.5){
   float summer=.5+.5*cos((benthicDay-221.)*.017214);
   float age=fract(benthicDay*(5./365.)+trait);
   float leaf=smoothstep(0.,.28,age)*(1.-smoothstep(.72,1.,age));
   size=biomass*(.58+.42*summer)*(.31+.69*leaf);
   tint=mix(tint,vec3(.30,.25,.095),.43*smoothstep(.68,.97,age));
   flex=.80;
  }else if(kind<2.5){
   // A pulse of short-lived recruits coexists with established size classes.
   float days=mod(benthicDay-(148.+trait*46.)+365.,365.);
   size=smoothstep(0.,72.,days)*(1.-smoothstep(177.,260.,days));
  }else if(kind>4.5){
   float days=benthicDay-(120.+trait*32.);
   size=kind<5.5?smoothstep(-7.,2.,days)*(1.-smoothstep(7.,21.,days)):
                   smoothstep(9.,39.,days)*(1.-smoothstep(54.,76.,days));
   flex=.28;
  }else if(kind>3.5){
   // Fronds grow in overlapping cohorts and lose terminal tissue after maturity.
   float age=fract(benthicDay*(2./365.)+trait);
   size=biomass*(.64+.36*smoothstep(0.,.44,age)*(1.-smoothstep(.78,1.,age)));
   flex=.42;
  }
  if(size<.035)return false;
  float depth=max(0.,benthicDatum-root.y);
  float surge=bedSurge(benthicWaveA,root.xz,depth)+bedSurge(benthicWaveB,root.xz,depth);
  vec2 shear=benthicHeading*(surge/(.36+abs(surge)))*flex;
  // One anchored affine deformation for the centers AND covariance axes, also
  // used in the shadow pass. Adjacent strokes share their deformed endpoints.
  center=root+size*offset;center.xz+=shear*(size*offset.y);
  A.xz+=shear*A.y;B.xz+=shear*B.y;C.xz+=shear*C.y;
  A*=size;B*=size;C*=size;
  return true;
 }`;
