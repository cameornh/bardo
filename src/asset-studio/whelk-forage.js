import {ventEdge,ventGap,sedimentRim} from './burrowing-valves.js';
import {filtrationCapacity} from './coastal-mollusks.js';
import {solidBelow} from './intertidal-settlement.js';

const {max,min,atan2,hypot,exp,sin,cos,tanh}=Math;
const clamp=x=>max(0,min(1,x));
export const whelkStock=L=>.033*L**3;

// The posterior margin of an upright clam or the distal lip of a
// reclining valve. Approach the free edge, never the hinge or the centre.
export function valveEdge(p){
 if(p.infauna)return ventEdge(p);
 const d=p.siphons?.32:.42;
 return {x:p.x+d*p.len*cos(p.yaw),z:p.z+d*p.len*sin(p.yaw),
  y:p.y+(p.siphons?.30*p.len:.08*p.height)};
}

// Metres per body length along the spire, starting at the last whorl.
// The leading edge of the canal supplies the lever, the head the reach.
const incline=.377,ca=cos(incline),sa=sin(incline);
export function shellPoint(a,d){
 const f=(-.108-d*ca)*a.len;
 return {x:a.x+f*cos(a.yaw),y:a.y+(.036+d*sa)*a.len,z:a.z+f*sin(a.yaw)};
}
export const canalTip=-.61;
export function whelkHead(a){
 const f=.17+.19*a.extend,u=a.yaw+a.neck;
 return {x:a.x+a.len*(.15*cos(a.yaw)+f*cos(u)),z:a.z+a.len*(.15*sin(a.yaw)+f*sin(u)),
  y:a.y+(.02-.185*a.extend)*a.len};
}
function sense(a,prey){
 let best=0,goal;
 for(const p of prey){
  if(!p.alive||p.carried||p.falling||!p.wet||p.massStock<=0)continue;
  const q=valveEdge(p);
  const d=hypot(a.x-q.x,a.z-q.z,a.y-q.y)/a.len;
  if(d>6||q.y<p.bedY+(p.infauna?sedimentRim(p):0))continue;
  const cue=(.15+p.openness)*p.massStock**.67/(.35+d*d);
  if(cue>best){goal={...q,body:p};best=cue;}
 }
 return goal;
}

// The pedal wave pushes back against each supported part of the sole.
// At this scale assume overdamped sliding. A difference in traction
// between the sides turns the shell. A probing head can turn at rest.
function creep(a,land,cuts,h,drive,turn){
 const L=a.len,c=cos(a.yaw),s=sin(a.yaw);
 const floor=(x,z)=>solidBelow(land,x,z,a.bedY+.46*L,land.height(x,z),cuts);
 let grip=0;
 for(const f of [-.24,0,.24]){
  const y=floor(a.x+f*L*c,a.z+f*L*s);
  grip+=clamp(1-Math.abs(y-a.bedY)/(.145*L))/3;
 }
 const effort=grip*drive;
 const step=L*.68*h*effort*(1-.86*Math.abs(turn));
 const angle=h*effort*1.45*turn;
 const x=a.x+step*cos(a.yaw+.5*angle),z=a.z+step*sin(a.yaw+.5*angle);
 const y=floor(x,z);
 if(Math.abs(y-a.bedY)>.15*L)return 0;
 a.x=x;a.z=z;a.bedY=y;a.y=y+.5*a.height;
 a.yaw=atan2(sin(a.yaw+angle),cos(a.yaw+angle));
 return grip;
}

// Thin leading edge of the outer lip versus the opposing adductor.
// Traction and closing load both scale with area. Entry needs an existing
// crack. Once loaded, elastic deflection can hold the valves apart even
// as alarm shuts the siphons. Unloading leaves no attachment or credit.
function pry(a,q,h,effort){
 const p=q.body,L=a.len;
 const lip=shellPoint(a,canalTip),head=whelkHead(a);
 const gapTo=v=>hypot(v.x-q.x,v.y-q.y,v.z-q.z)/L;
 const pressure=effort*clamp((.145-gapTo(lip))/.094);
 if(gapTo(head)>.19)return 0;
 if(!pressure)return 0;
 const gap=p.infauna?ventGap(p):.063*p.len*p.openness;
 if(gap<.007*L)return 0;
 const spread=clamp(.52*pressure*(L/(p.tissueLength??p.len))**2-.35);
 p.alarm=1;
 a.state='prying';
 if(spread<=0)return 0;
 p.wedge=max(p.wedge??0,spread);
 p.openness=max(p.openness,spread);
 const room=p.infauna?ventGap(p,spread):.063*p.len*spread;
 const access=clamp((room/L-.017)/.013);
 const take=min(p.massStock,h*.00032*L*L*access*effort);
 p.massStock-=take;
 if(take>0)a.state='feeding';
 if(p.massStock<=0)p.alive=false;
 return take;
}

export function huntValves(a,prey,water,land,level,h,dt,cuts){
 const L=a.len,cap=whelkStock(L),old=a.massStock;
 a.wet=clamp((level-a.y+.5*a.height)/a.height);
 a.alarm=a.carried?1:a.alarm*exp(-dt*1.45);
 const active=a.carried||a.falling||a.burial>.15*L?0:a.wet*clamp(1-4*a.alarm)*filtrationCapacity(water.oxygen);
 a.extend+=(active-a.extend)*-Math.expm1(-dt*(active<a.extend?12:1.85));
 const hungry=clamp((1-old/cap)*6);
 const q=active&&hungry?sense(a,prey):null;
 const dx=q?q.x-a.x:0,dz=q?q.z-a.z:0;
 const bearing=q?atan2(dz,dx)-a.yaw:.49*sin(a.phase);
 const error=atan2(sin(bearing),cos(bearing));
 // Only retain coordinates, so a hand or a save cannot copy a prey body.
 a.attention=q?{x:q.x,y:q.y,z:q.z,id:q.body.id,kind:'prey'}:null;
 a.neck+=(active*.79*tanh(1.4*error)-a.neck)*-Math.expm1(-dt*2.1);
 a.phase=(a.phase+active*h*1.13)%(2*Math.PI);
 const turn=tanh(1.75*error),drive=active*a.extend;
 const approach=q?clamp(6*(hypot(dx,dz)/L-.46)+Math.abs(turn)):.45;
 a.contact=active?creep(a,land,cuts,h,drive*approach,turn):0;
 a.state=!active?'withdrawn':q?'tracking':'searching';
 const meal=q?pry(a,q,h,drive*a.contact*hungry):0;
 a.stateLabel=labels[a.state];
 a.age+=h;
 const load=a.state==='prying'||a.state==='feeding'?drive*a.contact:0;
 const cost=h*cap*(.0028+.002*drive*approach+.003*load+.019*(1-a.wet));
 a.massStock=max(0,min(cap,old+.68*meal-cost));
 a.alive=a.massStock>0&&a.age<a.life;
 if(!a.alive)a.massStock=0;
 return old+meal-a.massStock;
}
const labels={withdrawn:'withdrawn into the shell',searching:'sampling the bottom',
 tracking:'following a feeding current',prying:'wedging the valve edge',feeding:'feeding between valves'};
