// Energy is a fraction of an adult's reserve. Counts represent nursery cohorts
// for broadcast spawners, individual offspring for the bird scrapes.
const investment={nest:.059,nursery:.105,attached:.027,pelagic:.018,brooding:.044,pouch:.021,buried:.052};
export function spendReserve(parent,amount,eco){
 parent.energy=Math.max(0,(parent.energy??1)-amount);
 if(eco?.energyFlow)eco.energyFlow.breedingCost+=amount;
}

export function fundBrood(site,eco){
 const {parent,plan}=site,unit=investment[plan.type];
 const available=Math.max(0,(parent.energy??1)-.19);
 const count=Math.min(plan.count,Math.floor(available/unit));
 spendReserve(parent,count*unit,eco);
 if(plan.type==='nest'&&eco?.energyFlow)eco.energyFlow.nestEggs+=count;
 return count;
}

export function activeNest(site){
 return site?.phase==='eggs' ? (site.remaining??site.plan.count)>0 :
  site?.phase==='young' && site.children.some(a=>a.alive!==false);
}

export function chickMetabolism(a,dt,ctx){
 if(dt<=0||a.alive===false)return;
 const digest=Math.min(a.satiation??.4,dt*.012);
 a.satiation=Math.max(0,(a.satiation??.4)-digest);
 a.energy=Math.min(1,(a.energy??.6)+digest*.88-dt*(.004+.002*(1-a.growth)));
 if(a.energy<=0){
  a.energy=0;a.alive=false;a.visibility=0;a.deathCause='starvation';
  ctx.onDeath?.(a,'starvation');
 }
}

// Only a nearby, unguarded scrape or a very young chick is accessible.
// Shelter shortens discovery distance. The adult has to actually be there.
export function broodTarget(crab,ctx,limit2){
 if(!ctx.nests||ctx.paused||crab.isPlaced||crab.hunger<.34||ctx.time<(crab.digestUntil??0))return;
 let best;
 for(const site of ctx.nests){
  const eggs=site.phase==='eggs';
  if(!activeNest(site))continue;
  const adult=site.parent;
  for(const p of eggs?[site]:site.children){
   if(!eggs&&(!p.downy||p.alive===false||p.carried||p.growth>.25||p.len>crab.len*3))continue;
   const d2=(crab.x-p.x)**2+(crab.z-p.z)**2;
   if(d2>=limit2||d2>36)continue;
   if(adult.alive!==false&&!adult.carried&&!adult.airborne&&adult.state!=='afloat'&&
      Math.hypot(adult.x-p.x,adult.z-p.z)<1.25)continue;
   const cover=ctx.ecology?.foodAt?.('duneFloraVigor',adult.sectorKey)??1;
   const reach=(.6+5.4*crab.hunger)*Math.exp(-.78*cover)*(eggs?1:1-3*p.growth);
   if(d2>=reach*reach)continue;
   const bed=ctx.land.height(p.x,p.z);
   if(bed<(ctx.sea?.height?.(p.x,p.z)??ctx.seaLevel)-.02)continue;
   limit2=d2;best=p;
  }
 }
 return best;
}

export function raidBrood(crab,target,ctx){
 if(ctx.paused||crab.isPlaced||ctx.time<(crab.digestUntil??0)||Math.hypot(crab.x-target.x,crab.z-target.z)>.26)return false;
 const egg=target.phase==='eggs',site=egg?target:target.natalSite;
 if(!site||!activeNest(site)||target.alive===false)return false;
 const gain=egg?.32:.48,eco=ctx.ecology;
 const fraction=eco?.recordPredation?.(crab.guild,site.parent.guild,gain,undefined,site.parent.sectorKey)??1;
 if(!(fraction>0))return false;
 if(egg)site.remaining--;
 else {target.alive=false;target.visibility=0;target.deathCause='predation';}
 if(eco?.energyFlow)eco.energyFlow[egg?'eggsTaken':'chicksTaken']++;
 crab.digestUntil=ctx.time+9+gain*12;
 crab.satiation=Math.min(1,crab.satiation+gain*fraction);
 crab.energy=Math.min(1,crab.energy+.35*gain*fraction);
 crab.captures=(crab.captures??0)+1;
 crab.feedTimer=1.3;crab.state='feeding';crab.stateLabel=egg?'feeding on a nest egg':'feeding on a hatchling';
 return true;
}
