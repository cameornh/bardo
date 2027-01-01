import {filtrationCapacity} from './coastal-mollusks.js';
import {clearance} from './eastern-oyster.js';

const {PI,cos,sin,min,max,hypot,abs}=Math;
const clamp=x=>max(0,min(1,x));

// Length in metres. Span across the valve, thickness, foot radius,
// stroke and siphon reach are fractions of length. The posterior points
// up at the measured bed. Rates and pressures are model parameters.
export const infauna=[
 {speciesId:'atlantic-surfclam',commonName:'Atlantic surfclam',scientific:'Spisula solidissima similis',
  size:[.055,.103],span:.72,width:.435,tilt:.66,radius:.098,stroke:.138,reach:.16,profile:2},
 {speciesId:'atlantic-jackknife-clam',commonName:'Atlantic jackknife clam',scientific:'Ensis leei',
  size:[.078,.151],span:.169,width:.129,tilt:1.46,radius:.046,stroke:.24,reach:.094,profile:3}
];
export const sandFilters=new Map(infauna.map(f=>[f.speciesId,f]));

// Split the existing arrivals among the inhabitants of open marine
// sand. No extra encounters. Retain the estuarine clam in brackish water.
export function incomingFilter(facies,marine,u){
 if(!facies)return;
 const sand=clamp(1-(facies.cut??0)+(facies.sheet??0)/.13);
 const share=.61*sand*marine**2;
 if(u<share)return infauna[Math.floor(u*infauna.length/share)];
}

export function fitValves(a,p){
 const {speciesId,commonName,scientific}=p;
 Object.assign(a,{speciesId,commonName,scientific});
 const previous=a.len;
 const [low,high]=p.size,L=a.len=a.capacity=low+(high-low)*a.rank;
 const tilt=p.tilt+.14*sin(a.phase);
 const span=p.span*L*(1+.055*cos(a.phase));
 // Volume relative to the thick round clam used for the tissue budget.
 const width=p.width*L;
 a.tissueLength=Math.cbrt(L*span*width/(.81*.59));
 a.massStock*=(a.tissueLength/previous)**3;
 a.width=width;
 a.height=hypot(L*sin(tilt),span*cos(tilt));
 a.y=a.bedY+.5*a.height;
 // Horizontal offset of the upper pole of the inclined shell.
 const offset=.5*(L*L-span*span)*sin(tilt)*cos(tilt)/a.height;
 a.infauna={tilt,span,offset,phase:a.phase,foot:0,anchor:0,squeeze:0,fluid:0};
 return a;
}

export function ventEdge(a){
 const d=a.infauna.offset;
 return {x:a.x+d*cos(a.yaw),y:a.y+.5*a.height-.04*a.len,z:a.z+d*sin(a.yaw)};
}
export const ventHeight=a=>ventEdge(a).y+a.extend*a.len*sandFilters.get(a.speciesId).reach;

// Measure the opening at the siphons between the same two rotating
// inner planes that bound the valves. A lip near the hinge has less room.
export const hingeHeight=a=>.39*a.infauna.span;
export const valveAngle=(a,opening=a.openness)=>opening*(a.emptyShell?.46:.24*a.width/a.infauna.span);
export function ventGap(a,opening=a.openness){
 const {tilt,offset}=a.infauna;
 const v=(ventEdge(a).y-a.y)*cos(tilt)-offset*sin(tilt);
 return 2*max(0,hingeHeight(a)-v)*Math.tan(valveAngle(a,opening));
}

// Displaced grains occupy a local annulus of area pi*length*width.
// Return them to the hole on withdrawal. The terrain grid cannot resolve
// an individual hole. Only the local overburden sees this rim.
export function sedimentRim(a){
 const t=clamp(a.burial/a.height);
 const volume=PI*a.len*a.infauna.span*a.width/6*t*t*(3-2*t);
 return volume/(PI*a.len*a.width);
}

// A single vertical degree of freedom against saturated grains. Alternate
// extension and shortening. Expanding the distal foot carries load only
// when it has sediment to grip. Valve contraction loosens the neighbouring
// sand. Work is debited even if the foot slips. The bed takes the reaction
// in the overdamped limit. No impulses leave this unresolved pore volume.
function dig(a,p,soft,drive,dt){
 const m=a.infauna,L=a.len;
 const r=L*p.radius,stroke=L*p.stroke;
 const area=PI*r*r,face=a.width*L*m.span/a.height;
 const hz=.64*Math.sqrt(.10/L);
 let work=0;
 // Resolve the loaded half-stroke even in a half-hour tidal replay.
 const n=max(1,Math.ceil(dt*hz*16)),step=dt/n;
 for(let i=0;i<n;i++){
  const rim=sedimentRim(a),cover=a.bedY+rim;
  const gap=a.y+.5*a.height-.04*L-cover;
  // An exposed shoulder calls for shelter. A blocked siphon needs to
  // surface. In between, a clam can feed without turning over more sand.
  const need=clamp((gap-.22*m.span)/stroke)-clamp((-gap-.44*p.reach*L)/stroke);
  const effort=drive*clamp((soft-a.burial)/r);
  // Stop when the error is below the width of the sensing lip, or
  // the distal pad no longer fits. Relax over the remaining interval.
  if(abs(need)*stroke<.18*r||!effort||soft-a.burial<=r){
   const rest=step*(n-i);
   m.foot*=Math.exp(-rest*18);m.anchor*=Math.exp(-rest*19);
   m.squeeze*=Math.exp(-rest*13);m.fluid*=Math.exp(-rest*3.4);
   break;
  }
  const last=m.foot;
  m.phase=(m.phase+2*PI*hz*step)%(2*PI);
  const pulling=need>0;
  const grip=clamp((pulling?-1:1)*sin(m.phase)*3);
  const extend=.5-.5*cos(m.phase);
  m.foot+=(min(soft-a.burial,r+stroke*extend*abs(need))*effort-m.foot)*-Math.expm1(-step*18);
  m.anchor+=(grip*effort-m.anchor)*-Math.expm1(-step*19);
  m.squeeze+=(grip*effort-m.squeeze)*-Math.expm1(-step*13);
  m.fluid+=(m.squeeze-m.fluid)*-Math.expm1(-step*(m.squeeze>m.fluid?9:3.4));
  const delta=last-m.foot;
  if(delta*need<=0)continue;
  // Effective foot pressure and submerged overburden in pascals.
  const load=area*19000*m.anchor*clamp(m.foot/r);
  const drag=face*(155+7400*(a.burial+rim))*(1-.86*m.fluid);
  const travel=delta*max(0,1-drag/max(1e-8,load));
  const depth=max(0,min(soft,a.burial+travel));
  a.y-=depth-a.burial;
  a.burial=depth;
  work+=load*abs(delta);
 }
 return work;
}

export function pumpSand(a,soft,wet,water,level,dt,h){
 const p=sandFilters.get(a.speciesId),m=a.infauna;
 const grounded=!a.carried&&!a.falling;
 const effort=grounded?wet*filtrationCapacity(water.oxygen)*clamp(1-3*a.alarm):0;
 const old=a.burial;
 const joules=dig(a,p,soft,effort,h>0?dt:0);
 const cover=a.bedY+sedimentRim(a);
 const buried=grounded&&ventEdge(a).y+p.reach*a.len<=cover;
 const demand=clearance(a,dt,h,water,grounded&&!buried?wet:0);
 a.extend+=((1-m.squeeze)*a.openness-a.extend)*-Math.expm1(-dt*4);
 const lip=ventHeight(a),r=.10*a.width;
 const flow=grounded?clamp((lip-cover)/r)*clamp((level-lip)/r)*a.extend:0;
 if(abs(a.burial-old)>1e-8){
  a.state='digging';
  a.stateLabel=a.burial>old?'pulling into the sand':'pushing up through the sand';
 }else if(a.state==='filtering'&&!flow){
  a.state='closed';a.stateLabel='siphons out of water';
 }
 // Mechanical work in nutrient equivalents at 1 MJ per stock unit.
 return {a,demand:demand*flow,buried,work:joules/1e6};
}
