import {fishHead} from './fish-form.js';
import {canHunt} from './coastal-diets.js';
import {notice,advanceGaze,obscured} from './animal-attention.js';
import {finStroke,swimNearBed} from './bottom-swimming.js';
import {gulfPassages} from './gulf-cohorts.js';
import {dimensions} from './wildlife-anatomy.js';

const id='gulf-flounder';
const {hypot,cos,sin,max,min,PI}=Math;

// Conditional on a quiet bottom the unloaded spine and zero slip are
// the resting solution. Preserve the phase at which the next stroke starts.
export function restOnBed(a,land,level){
 a.surface=level;
 a.bed=land.height(a.x,a.z);
 a.y=a.bed+.5*dimensions(a).h;
 a.state='ambushing';
 a.vx=a.vy=a.vz=a.turn=a.pitch=a.speed=0;
 finStroke(a,0,0,0,0);
}

export function seedFlatfish(land,atShore,mid,rng){
 const level=land.climate?.seaLevelOffset??0;
 const sites=[];
 // Search shallow sand between the beach and the outer grass beds.
 // Reject ledges across the footprint, and leave room to turn and rise.
 for(let i=0;i<36&&sites.length<3;i++){
  const [x,z]=atShore(land,-4-24*rng(),mid+47*(rng()-.5));
  const bed=land.height(x,z),L=gulfPassages[id].ambush.length*(.72+.48*rng());
  if(level-bed<1.25*L||level-bed>2.6||sites.some(a=>hypot(a.x-x,a.z-z)<5*L))continue;
  const yaw=rng()*2*PI,u=.39*L*cos(yaw),v=.39*L*sin(yaw);
  if(max(Math.abs(land.height(x+u,z+v)-bed),Math.abs(land.height(x-u,z-v)-bed))>.034*L)continue;
  const a={speciesId:id,guild:id,commonName:'Gulf flounder',scientific:'Paralichthys albigutta',
   size:L/2,phase:2*PI*rng(),rank:rng(),x,z,homeX:x,homeZ:z,yaw,visibility:1};
  restOnBed(a,land,level);
  sites.push(a);
 }
 return sites;
}

function targetVisible(a,p,eye,ctx){
 if(!p.emerged||p.guild!==gulfPassages[a.guild].prey||p.outOfHabitat||p.visibility<=.05)return false;
 const bed=ctx.land.height(p.x,p.z),top=ctx.sea?.height?.(p.x,p.z)??ctx.seaLevel;
 return p.y>=bed&&p.y<top&&canHunt(a,p,ctx.ecology)&&!obscured(ctx.land,eye,p.x,p.y,p.z);
}

export function ambush(a,dt,ctx,escape,hunting,eat){
 const {l:L,h:H}=dimensions(a),{eye}=fishHead(a);
 let prey,reach=2.9*L;
 if(hunting)for(const p of ctx.nearList?.('forageFish',a)??ctx.forageFish??[]){
  const d=hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
  if(d>=reach||p.y-a.bed>1.3*L||!targetVisible(a,p,eye,ctx))continue;
  prey=p;reach=d;
 }
 if(prey)notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.9,ctx.time,.22);
 advanceGaze(a,dt,ctx.time);
 // A remembered school can draw a turn after breaking line of sight,
 // but the lip must still meet an actual fish for the ration to change.
 const goal=prey??(hunting&&a.attention?.kind==='prey'&&a.attention.until>ctx.time?a.attention:null);
 const halfHeight=.5*H/L;
 const run=goal?hypot(goal.x-a.x,goal.z-a.z):0;
 const pace=min(1,max(0,3*(run/L-.425)));
 const depth=escape?.67:goal?max(halfHeight,(goal.y-a.bed)/L):halfHeight;
 swimNearBed(a,dt,ctx,escape,goal??a,goal,{trackBed:true,lip:.423,halfHeight,depth,pace,
  drive:goal?.11+.87*pace:0,pitch:0});
 a.state=escape?'evading':goal?'striking':a.y-a.bed>H*.55||a.speed>.12*L?'settling':'ambushing';
 if(prey&&eat(a,prey,.23,ctx))a.state='feeding';
}
