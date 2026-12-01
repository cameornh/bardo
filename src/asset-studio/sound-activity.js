import {workSound} from './sound-work.js';
import {SAND_METRES} from './wind-sand.js';
import {isDrySandAt,REED_TILE} from './wetland.js';

// Read existing world state at acoustic cadence. Listener proximity limits
// synthesis only; it never changes where the animals, plants or grains move.
export class StudioActivity {
 constructor(){
  this.tracks=new WeakMap();this.crowns=new Map();
 }
 animals(fauna,ear,sea,ground,water,report){
  for(const flock of [fauna.agents,fauna.placedLinks])for(const a of flock){
   const size=a.len;
   if(!(size>0)||a.alive===false||a.emerged===false||a.visibility<.1)continue;
   const radius=Math.min(32,2+50*size);
   const dx=a.x-ear.x,dy=a.y-ear.y,dz=a.z-ear.z;
   if(dx*dx+dy*dy+dz*dz>radius*radius)continue;
   const wing=a.bipedRig?.wingFlap;
   let last=this.tracks.get(a);
   if(!last){this.tracks.set(a,{x:a.x,y:a.y,z:a.z,t:fauna.time,travel:0,wing});continue;}
   const dt=fauna.time-last.t;
   if(dt<=0)continue;
   const travel=Math.hypot(a.x-last.x,a.y-last.y,a.z-last.z);
   const stroke=wing===undefined?undefined:Math.abs(wing-(last.wing??wing))*(a.wingSpan??size)*.5;
   Object.assign(last,{x:a.x,y:a.y,z:a.z,t:fauna.time,wing});
   if(dt>.85||travel>Math.max(.8,size*28)*dt){last.travel=0;last.wet=undefined;continue;}
   if(Math.max(travel,stroke??0)<.001)continue;
   const mass=600*size*Math.max(.002,a.width??size*.3)*Math.max(.002,a.height??size*.3);
   const surface=sea?.height(a.x,a.z)??-Infinity,wet=surface>(a.bedY??-Infinity)&&a.y<surface;
   const flying=!wet&&(a.airborne||a.wingSpan&&a.y>(a.bedY??a.baseY??a.y)+size*.75);
   if(last.wet!==undefined&&wet!==last.wet){
    const crossing=workSound('splash',{x:a.x,y:surface+.012,z:a.z},water,water,size,.07*mass*(travel/dt)**2,travel/dt);
    if(crossing)report(crossing);
   }
   last.wet=wet;
   // Use actual wing travel for rigged animals, including a quiet glide and
   // beats while hovering. Body displacement drives unrigged locomotion.
   const displacement=flying?(stroke??travel):travel;
   last.travel+=displacement;
   if(last.travel<Math.max(.008,size*.35))continue;
   const speed=displacement/dt,kind=wet?'swish':flying?'flutter':'scrape';
   const energy=.5*mass*speed*speed*Math.min(2,last.travel/size)*(wet?.19:flying?.065:.12);
   const e=workSound(kind,a,wet?water:ground,undefined,size,energy,speed,true);
   if(e)report(e);
   last.travel=0;
  }
 }
 foliage(garden,ear,wind,palette,sea,report){
  const {land,reeds}=garden;
  if(!reeds?.assets?.length||wind<.6)return;
  const tx=Math.floor(ear.x/REED_TILE),tz=Math.floor(ear.z/REED_TILE);
  if(this.land!==land||this.assets!==reeds.assets){this.crowns.clear();this.land=land;this.assets=reeds.assets;}
  let best=null,bestScore=0,generated=false;
  const consider=c=>{
   const height=c.size??1,d2=(ear.x-c.x)**2+(ear.y-c.y-height)**2+(ear.z-c.z)**2;
   const score=height*height/(1+d2);
   if(d2<19**2&&score>bestScore&&!(sea?.height(c.x,c.z)>c.y+height*.65)){best=c;bestScore=score;}
  };
  for(const c of reeds.placed??[])consider(c);
  const keep=new Set();
  for(const [dx,dz] of neighborhood){
   const key=(tx+dx)+','+(tz+dz);keep.add(key);
   let sites=this.crowns.get(key)??reeds.tiles?.get(key);
   if(!sites&&!generated){sites=land.crowns(tx+dx,tz+dz,reeds.assets);generated=true;}
   if(sites){this.crowns.set(key,sites);for(const c of sites)consider(c);}
  }
  for(const key of this.crowns.keys())if(!keep.has(key))this.crowns.delete(key);
  if(!best)return;
  const size=best.size??1,point={x:best.x,y:best.y+size*.65,z:best.z};
  const localWind=wind*(land.windExposure?.(point.x,point.z)??1);
  const plant=reeds.assets[best.variant];
  const matId=plant?.parts.find(p=>p.marks?.length)?.marks[0].materialId??plant?.parts[0]?.stamps[0]?.materialId;
  const material=palette?.find(m=>m.id===matId);
  const event=workSound('rustle',point,material,undefined,size,.000017*size*size*localWind**3,localWind*.2,true);
  if(event)report(event);
 }
 sample(view,physics,ear,wind,report){
  const garden=view.garden,sea=view.sea,ground=view.groundSurface,water=view.waterMaterial;
  if(garden?.fauna?.sim)this.animals(garden.fauna.sim,ear,sea,ground,water,report);
  if(garden)this.foliage(garden,ear,wind,view.library?.materials,sea,report);
  const sand=physics?.sand??view.sand;
  if(sand?.grains.length){
   // The drifting bed repeats in space. Locate its real grains on the
   // listener's tile and ignore copies over water or outside hearing range.
   let best=null,work=0,peak=0;
   for(const g of sand.grains){
    const x=g.x+SAND_METRES*Math.round((ear.x-g.x)/SAND_METRES);
    const z=g.z+SAND_METRES*Math.round((ear.z-g.z)/SAND_METRES);
    const d2=(x-ear.x)**2+(z-ear.z)**2;
    if(d2>9)continue;
    const E=.5*ground.density*g.load*(g.vx*g.vx+g.vy*g.vy+g.vz*g.vz);
    const score=E/(1+d2);
    if(score>peak){peak=score;best={x,z,y:g.y};}
    work+=E;
   }
   if(best&&(!sand.landscape||isDrySandAt(sand.landscape,best.x,best.z,wind))){
    best.y+=sand.landscape?.height(best.x,best.z)??0;
    const event=workSound('rustle',best,ground,undefined,.32,work*.0008,wind*.25,true);
    if(event&&!(sea?.height(best.x,best.z)>best.y))report(event);
   }
  }
  const rain=garden?.weather?.rainRateMmHr;
  if(rain>0){
   const bed=(physics?.sandTerrain??view.sand??garden.land).height(ear.x,ear.z);
   const surface=sea?.height(ear.x,ear.z)??-Infinity;
   const e=workSound('patter',{x:ear.x,y:Math.max(bed,surface)+.02,z:ear.z},
    water,surface>bed?water:ground,.8,rain*.002,Math.sqrt(rain),true);
   if(e)report(e);
  }
 }
}

const neighborhood=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
