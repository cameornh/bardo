// Only forced absences accumulate exposure. One adult can cover for the
// other, but a bird still on its way back cannot protect the eggs.
import {covers,partnerOf,onWatch} from './shorebird-families.js';
import {activeNest} from './coastal-reproduction.js';
import {startEscape} from './island-shore/release-response.js';
import {stepBipedIK} from './coastal-kinematics.js';

const seabird=a=>a.guild==='laughingGulls'||a.guild==='royalTerns';
const distance2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;

const displaced=(a,site)=>a&&(a.carried||a.alive===false||a.releaseAlarm||
 (a.fear>.35&&(a.airborne||distance2(a,site)>=1.25**2)));
export function attendClutch(site,hours,eco){
 const parent=site.parent;
 if(!(hours>0)||site.phase!=='eggs'||(!site.care&&!seabird(parent))||!activeNest(site))return;
 const p=displaced(parent,site),m=displaced(site.mate,site);
 if(!p&&!m&&!site.exposureHours)return;
 const sitting=(!p&&covers(parent,site))||(!m&&covers(site.mate,site));
 const forced=!sitting&&(p||m);
 site.exposureHours=Math.max(0,(site.exposureHours??0)+hours*(forced?1:sitting?-2:0));
 if(site.exposureHours<3)return;
 // Settle just the remaining eggs. The spent clutch stays empty through
 // reload and the calendar transition to the chick stage.
 const lost=site.remaining??site.plan.count;
 site.remaining=0;
 if(seabird(parent))eco?.recordAbandonedEggs?.(parent.guild,parent.sectorKey,lost);
 else if(eco?.energyFlow)eco.energyFlow.abandonedEggs=(eco.energyFlow.abandonedEggs??0)+lost;
}

// Look near real eggs or a vulnerable chick. Only a hungry, mobile raider
// can draw the parent out. The two lists already come from the sector index.
function intruder(a,ctx){
 const site=a.brood,eggs=site.phase==='eggs';
 let best,d2=2.35**2;
 for(const kind of eggs?['ghostCrabs','birds','raccoons']:['ghostCrabs','raccoons']){
  const birds=kind==='birds';
  for(const r of (kind==='raccoons'?ctx.raccoons:ctx.nearList?.(kind,a))??ctx[kind]??[]){
   if(kind==='raccoons'&&!r.foraging)continue;
   if(r===a||r.alive===false||r.emerged===false||r.isPlaced||r.carried||r.airborne||
      r.releaseAlarm||r.alertStage>=2||r.visibility<=.05||!(r.hunger>=.34)||
      ctx.time<(r.digestUntil??0)||r.natalSite||r.brood===site)continue;
   if(birds&&(r.guild!=='laughingGulls'||r.state==='incubating'||r.state==='brood-guard'))continue;
   if(distance2(r,site)>3.5**2)continue;
   let range=eggs?distance2(r,site):Infinity;
   if(!eggs)for(const chick of site.children){
    if(chick.alive!==false&&!chick.carried&&chick.downy&&chick.growth<=.25&&chick.len<=3*r.len)
     range=Math.min(range,distance2(r,chick));
   }
   if(range>=d2||ctx.land.height(r.x,r.z)<(ctx.sea?.height?.(r.x,r.z)??ctx.seaLevel)-.02)continue;
   d2=range;best=r;
  }
 }
 return best;
}

// A short low pass spends reserve and exposes the scrape while airborne.
// The raider can still get there first. No area-wide protection or teleport.
export function defendNest(a,dt,ctx){
 const site=a.brood;
 if(!site||!(dt>0)||ctx.paused||a.isPlaced||a.alive===false||a.carried||a.releaseAlarm||a.fear>.21||
    a.energy<.35||a.stamina<.22||a.state==='afloat'||a.divePhase==='diving'||a.divePhase==='rising'||
    ctx.windSpd>13.5||ctx.weather?.rainIntensity>.46||!activeNest(site)||distance2(a,site)>4.5**2)return false;
 const partner=site.care&&partnerOf(a);
 // The free adult can intercept an intruder without flushing its mate.
 if(onWatch(a)&&partner&&partner.alive!==false&&!partner.carried&&partner.emerged!==false&&
    partner.energy>.35&&partner.stamina>.22&&partner.fear<.21&&distance2(partner,site)<4.5**2)return false;
 const r=intruder(a,ctx);
 if(!r)return false;
 const dx=r.x-a.x,dz=r.z-a.z,d=Math.hypot(dx,dz);
 const speed=Math.min(4.4,d/dt);
 const prevYaw=a.yaw,angle=Math.atan2(dz,dx);
 const turn=Math.atan2(Math.sin(angle-prevYaw),Math.cos(angle-prevYaw));
 a.yaw+=Math.max(-7*dt,Math.min(7*dt,turn));
 a.yawRate=(a.yaw-prevYaw)/dt;
 a.speed=speed*Math.max(0,Math.cos(angle-a.yaw));
 a.vx=Math.cos(a.yaw)*a.speed;a.vz=Math.sin(a.yaw)*a.speed;
 a.x+=a.vx*dt;a.z+=a.vz*dt;
 a.bedY=ctx.land.height(a.x,a.z);
 const floor=Math.max(a.bedY,ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel);
 const height=floor+.22+.37*Math.min(1,d);
 a.y=Math.max(floor+.13,a.y+Math.max(-2.7*dt,Math.min(2.7*dt,height-a.y)));
 a.airborne=true;a.tucked=false;a.onPerch=false;a.preening=false;
 a.pitch=Math.atan2(height-a.y,1);a.roll=.04*a.yawRate;a.headYaw=0;
 a.state='nest-defense';a.stateLabel=r.guild==='raccoons'?'driving a raccoon from the brood':r.guild==='ghostCrabs'?'driving a crab from the brood':'driving a gull from the eggs';
 stepBipedIK(a,dt,ctx.land,a.vx,a.vz,a.speed,true,false,ctx.time);
 if(distance2(a,r)<.54**2&&Math.abs(a.y-r.y)<.62){
  startEscape(r,angle,a,1,'interception',ctx.time,a.id);
  if(ctx.ecology?.energyFlow){
   const flow=ctx.ecology.energyFlow;
   flow.nestRepulses=(flow.nestRepulses??0)+1;
  }
 }
 return true;
}
