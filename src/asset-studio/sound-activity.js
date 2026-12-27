import {workSound} from './sound-work.js';
import {footContact,rigFoot} from './sound-footfalls.js';
import {birdSounds} from './sound-synthesis.js';
import {SAND_METRES} from './wind-sand.js';
import {driftOffsetX,driftOffsetZ} from './coastal-drift.js';
import {isDrySandAt,REED_TILE} from './wetland.js';

// Read existing world state at acoustic cadence. Listener proximity limits
// synthesis only; it never changes where the animals, plants or grains move.
export class StudioActivity {
 constructor(){
  this.tracks=new WeakMap();this.crowns=new Map();this.blades=new WeakMap();
 }
 animals(fauna,ear,sea,ground,water,report,palette){
  for(const flock of [fauna.agents,fauna.placedLinks])for(const a of flock){
   const size=a.len;
   if(!(size>0)||a.alive===false||a.emerged===false||a.visibility<.1)continue;
   const radius=Math.min(32,2+50*size);
   const dx=a.x-ear.x,dy=a.y-ear.y,dz=a.z-ear.z;
   if(dx*dx+dy*dy+dz*dz>radius*radius)continue;
   const wing=a.bipedRig?.wingFlap;
   let last=this.tracks.get(a);
   if(!last){this.tracks.set(a,{x:a.x,y:a.y,z:a.z,t:fauna.time,travel:0,wing});continue;}
   const previous=last.t,dt=fauna.time-previous;
   if(dt<=0)continue;
   const vx=(a.x-last.x)/dt,climb=(a.y-last.y)/dt,vz=(a.z-last.z)/dt;
   const speed=Math.hypot(vx,climb,vz),travel=speed*dt,previousWing=last.wing;
   const acceleration=last.vx===undefined?0:Math.hypot(vx-last.vx,climb-last.vy,vz-last.vz)/dt;
   Object.assign(last,{x:a.x,y:a.y,z:a.z,t:fauna.time,wing});
   if(dt>.85||travel>Math.max(.8,size*28)*dt){last.travel=0;last.wet=undefined;last.vx=undefined;last.drive=0;continue;}
   Object.assign(last,{vx,vy:climb,vz});
   const mass=600*size*Math.max(.002,a.width??size*.3)*Math.max(.002,a.height??size*.3);
   const surface=sea?.height(a.x,a.z)??-Infinity,wet=surface>(a.bedY??-Infinity)&&a.y<surface;
   const flying=!wet&&(a.airborne??(a.wingSpan&&a.state!=='perched'&&a.state!=='alighted'&&a.y>(a.bedY??a.baseY??a.y)+size*.75));
   if(last.wet!==undefined&&wet!==last.wet&&Math.abs(climb)>.18&&(wet?climb<0:climb>0)){
    const crossing=workSound('splash',{x:a.x,y:surface+.012,z:a.z},water,water,size,.07*mass*climb**2,Math.abs(climb));
    if(crossing)report(crossing);
   }
   last.wet=wet;
   if(flying&&(a.bipedRig||birdSounds.has(a.speciesId))){
    // Mid-downstroke is the loaded part of this rig's beat. Translation,
    // small balancing movements and a tern's folded plunge are quiet.
    last.travel=0;
    if(!(previousWing>0&&wing<=0)||a.airborne===false||a.downy||a.state==='soaring'||a.divePhase==='diving')continue;
    const span=a.wingSpan??size*2,tipSpeed=(previousWing-wing)*span/(2*dt);
    const loading=-Math.expm1(-(tipSpeed**2)/24);
    const lift=1+.8*Math.min(3,Math.max(0,climb));
    const level=Math.min(.055,.026*Math.min(1.35,span)**1.4*loading*lift);
    if(level>0)report({kind:'wingbeat',point:{x:a.x,y:a.y,z:a.z},material:air,size:span,
     speed:tipSpeed,level,continuous:true});
    continue;
   }
   const rig=a.crabRig??a.bipedRig;
   if(rig?.legs?.length&&!flying&&!(wet&&(!a.crabRig||rig.pelagicSwim>.25))){
    // Count only completed swings. A rig can re-seat a foot on spawn or
    // after a teleport without having taken a step. Group simultaneous tips.
    let touches=0,fastest=0,x=0,y=0,z=0;
    for(const leg of rig.legs){
     if(!(leg.touchdownTime>previous&&leg.touchdownTime<=fauna.time))continue;
     touches++;x+=leg.footX;y+=leg.footY;z+=leg.footZ;
     fastest=Math.max(fastest,leg.swingLift/Math.max(.03,leg.swingDur));
    }
    if(touches){
     const point={x:x/touches,y:y/touches+.008,z:z/touches};
     let support=ground;
     if(a.perch){
      const p=a.perch.read();
      if(Math.abs(p.y-point.y)<.045&&Math.hypot(point.x-p.x,point.z-p.z)<a.perch.radius)
       support=palette?.find(m=>m.id===a.perch.material)??ground;
     }
     const e=footContact(point,support,rigFoot(a),
      mass*.16*touches/rig.legs.length,Math.min(2.4,fastest));
     if(e){
      // A pointed leg barely displaces sand. A hard contact still excites
      // the foot tip. Use the footprint rather than a species volume preset.
      const width=e.foot.width;
      const coupling=width/(width+.004);
      e.level*=support?.phase==='granular'?coupling:Math.sqrt(coupling);
      e.movementReach=.18+45*width;
      e.animalId=a.id;
      report(e);
     }
    }
    last.travel=0;continue;
   }
   // Retain a short burst through the next stroke, independently of the
   // acoustic sampling rate. A turn accelerates water even at steady speed.
   last.drive=wet?Math.max((last.drive??0)*Math.exp(-dt/.22),acceleration):0;
   if(travel<.0001)continue;
   last.travel+=travel;
   if(last.travel<Math.max(.008,size*.35)||fauna.time<(last.nextMotion??0))continue;
   if(wet){
    // Dynamic pressure scales with speed squared and loaded cross-section.
    // The audible tail of a wake grows during abrupt manoeuvres.
    const area=(a.width??size*.3)*(a.height??size*.3);
    const effort=Math.min(1,last.drive/(2+4*size));
    const level=Math.min(.035,area*speed**2*(.025+.25*effort));
    report({kind:'swim-wake',animalId:a.id,point:{x:a.x,y:a.y,z:a.z},material:water,size,
     speed:.2+5*effort,level,movementReach:.12+1.1*size,continuous:true});
   }else{
    const energy=.5*mass*speed*speed*Math.min(2,last.travel/size)*(flying?.065:.12);
    const e=workSound(flying?'flutter':'scrape',a,flying?air:ground,undefined,flying?(a.wingSpan??size):size,energy,speed,true);
    if(e){
     e.level*=Math.min(.7,Math.sqrt(size))*(flying?.28:.15);
     e.movementReach=.12+(flying?8:2)*e.size;
     e.animalId=a.id;
     report(e);
    }
   }
   last.nextMotion=fauna.time+(flying?.24:wet?.30:.19);
   last.travel=0;
  }
 }
 bladeProfile(asset){
  if(!asset)return null;
  let profile=this.blades.get(asset);
  if(profile)return profile;
  const weights=new Map();let reach=0,height=0,count=0;
  for(const part of asset.parts){
   const stem=part.stamps?.[0];
   height=Math.max(height,(part.transform?.position?.[1]??0)+(stem?.size?.[1]??.5)*2);
   for(const m of part.marks??[]){
    const length=m.length??.25,flex=m.flex??.5;
    const rubbingArea=length**2*(m.width??.1)*flex;
    weights.set(m.materialId,(weights.get(m.materialId)??0)+rubbingArea);
    reach=Math.max(reach,length);count++;
   }
  }
  profile={weights,reach,height,count};this.blades.set(asset,profile);return profile;
 }
 foliage(garden,ear,wind,palette,sea,report){
  const {land,reeds}=garden;
  if(!reeds?.assets?.length||wind<.6)return;
  const tx=Math.floor(ear.x/REED_TILE),tz=Math.floor(ear.z/REED_TILE);
  if(this.land!==land||this.assets!==reeds.assets){this.crowns.clear();this.blades=new WeakMap();this.land=land;this.assets=reeds.assets;}
  const near=[];
  let best=null,bestScore=0,generated=false;
  const consider=c=>{
   const scale=c.size??1,dx=c.x-ear.x,dz=c.z-ear.z;
   if(dx*dx+dz*dz>16**2)return;
   const profile=this.bladeProfile(reeds.assets[c.variant]);
   if(!profile?.count)return;
   const y=c.y+scale*profile.height*.72,d2=dx*dx+(ear.y-y)**2+dz*dz;
   if(d2>16**2||sea?.height(c.x,c.z)>y)return;
   let area=0,rough=0,largest=0,material;
   for(const [id,weight] of profile.weights){
    const m=palette?.find(item=>item.id===id);
    const dry=1-Math.min(1,m?.moisture??.30);
    const drag=weight*(.12+.88*dry*dry)*(.35+.65*(m?.roughness??.6));
    area+=drag;rough+=drag*dry;
    if(drag>largest){largest=drag;material=m;}
   }
   const strength=scale*Math.sqrt(area),score=strength/(1+d2);
   if(!(score>0))return;
   const site={x:c.x,y,z:c.z,reach:profile.reach*scale,strength,dry:rough/area,material,count:profile.count};
   near.push(site);
   if(score>bestScore){best=site;bestScore=score;}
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
  let neighbors=0;
  for(const site of near){
   if(site===best)continue;
   const separation=Math.hypot(best.x-site.x,best.y-site.y,best.z-site.z);
   neighbors+=Math.max(0,1-separation/Math.max(.01,best.reach+site.reach));
  }
  const exposure=Math.max(0,land.windExposure?.(best.x,best.z)??1);
  const bending=1-Math.exp(-Math.max(0,wind*exposure-.6)/9);
  // Blades rub within one crown and where neighbouring crowns overlap.
  const contact=(1-Math.exp(-Math.max(0,best.count-1)/8))+.75*Math.min(2,neighbors);
  const level=.095*(-Math.expm1(-best.strength*contact))*bending**1.6;
  const rubRate=Math.min(1.65,.55+.64*bending/Math.sqrt(Math.max(.16,best.reach)));
  if(level>0)report({kind:'foliage',point:best,material:best.material,level,frequency:1250+2300*best.dry,rate:rubRate});
 }
 sample(view,physics,ear,wind,report,bed=report){
  const garden=view.garden,sea=view.sea,ground=view.groundSurface,water=view.waterMaterial;
  if(garden)this.foliage(garden,ear,wind,view.library?.materials,sea,bed);
  const sand=physics?.sand??view.sand;
  if(sand?.grains.length){
   // The drifting bed repeats in space. Locate its real grains on the
   // listener's tile and ignore copies over water or outside hearing range.
   let best=null,work=0,peak=0;
   const u=sand.fetch?ear.x+driftOffsetX(ear.z):ear.x;
   const v=sand.fetch?ear.z+driftOffsetZ(u):ear.z;
   for(const g of sand.grains){
    let x=g.x+SAND_METRES*Math.round((u-g.x)/SAND_METRES);
    let z=g.z+SAND_METRES*Math.round((v-g.z)/SAND_METRES);
    if(sand.fetch){z-=driftOffsetZ(x);x-=driftOffsetX(z);}
    const d2=(x-ear.x)**2+(z-ear.z)**2;
    if(d2>9)continue;
    const E=.5*ground.density*g.load*(g.vx*g.vx+g.vy*g.vy+g.vz*g.vz);
    const score=E/(1+d2);
    if(score>peak){peak=score;best={x,z,y:g.y};}
    work+=E;
   }
   if(best&&(!sand.landscape||isDrySandAt(sand.landscape,best.x,best.z,wind))){
    best.y+=sand.landscape?.height(best.x,best.z)??0;
    if(work>0&&!(sea?.height(best.x,best.z)>best.y))bed({kind:'saltation',point:best,material:ground,
     level:.023*(-Math.expm1(-Math.sqrt(work)*.32)),frequency:2600+750*(ground.roughness??.65)});
   }
  }
  const rain=garden?.weather?.rainRateMmHr;
  if(rain>0){
   const floor=(physics?.sandTerrain??view.sand??garden.land).height(ear.x,ear.z);
   const surface=sea?.height(ear.x,ear.z)??-Infinity;
   const e=workSound('patter',{x:ear.x,y:Math.max(floor,surface)+.02,z:ear.z},
    water,surface>floor?water:ground,.8,rain*.002,Math.sqrt(rain),true);
   // The weather sampler controls a continuous rain field. Re-triggering a
   // short attack on every acoustic update makes the update clock audible.
   if(e)bed({...e,frequency:surface>floor?1250:950+850*(1-(ground?.porosity??.4)),
    rate:.72+.52*rain/(rain+15),level:.48*e.level*Math.sqrt(rain/(rain+5))});
  }
 }
}

const neighborhood=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
const air={id:'air',phase:'gas',density:1.2,youngModulus:142000};
