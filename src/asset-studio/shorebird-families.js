// Live beach only. Slots identify adults within one territory through saves
// and streaming. Neither an additional brood nor a population count is a mate.
// Bout lengths are simulation timings. See development/ecology/SOURCES.md.
// Egg dimensions are full length and breadth in metres.
export const shoreCare={
 laughingGulls:{egg:[.053,.036],shift:4,leave:3,young:35,food:'regurgitate',
  plot:{lowCover:.65,spread:.2,radius:.23,defence:1.25}},
 royalTerns:{egg:[.065,.044],shift:3,leave:2.5,flight:31,young:120,food:'fish',
  plot:{lowCover:0,spread:.12,radius:.14,defence:.32}},
 snowyPlovers:{egg:[.031,.022],nightMale:true,leave:.18,young:31,food:'self',pairedRank:true},
 wilsonsPlovers:{egg:[.035,.025],nightMale:true,leave:.25,young:22,food:'self'},
 oystercatchers:{egg:[.057,.040],shift:5,leave:.5,flight:35,young:62,food:'shellfish'}
};
const alive=a=>a&&a.alive!==false;
const present=a=>alive(a)&&!a.carried&&!a.releaseAlarm&&a.emerged!==false&&a.visibility!==0;
const near=(a,p,r)=>(a.x-p.x)**2+(a.z-p.z)**2<r*r;
export const partnerOf=a=>a.brood?.parent===a?a.brood.mate:a.brood?.parent;
export const covers=(a,p,r=1.25)=>present(a)&&!a.airborne&&a.state!=='afloat'&&near(a,p,r);
export const onWatch=a=>a.slot!=null&&a.brood?.care?.watch===a.slot;
export const relieving=a=>a.slot!=null&&a.brood?.care?.relief===a.slot;
export const tending=a=>onWatch(a)||relieving(a);
const fitToSit=a=>present(a)&&a.energy>.26&&(a.satiation>.12||a.energy>.55)&&!(a.fear>.22);

export function bindPair(site,first,second,care=site.care){
 const profile=shoreCare[first.guild];
 if(!profile)return;
 if(second&&care&&second.slot===care.anchor)[first,second]=[second,first];
 site.parent=first;site.mate=second;
 site.care={...care,anchor:first.slot,partner:second?.slot};
 site.plan={...site.plan,young:profile.young,flight:profile.flight??profile.young};
 for(const a of [first,second])if(a){
  a.brood=site;a.hasNest=true;a.nestStart=site.start;
  a.nestX=site.x;a.nestZ=site.z;a.nestY=site.y;
 }
}

// A pre-pair save may have a second resident or just the original bird.
// Never fill a vacancy by spawning another adult when the sector reopens.
export function linkResidents(site,roster){
 const p=site.parent;
 if(!shoreCare[p.guild]||site.mate)return;
 const mate=roster.find(a=>a!==p&&a.guild===p.guild&&a.sectorKey===p.sectorKey&&
  alive(a)&&a.lifeStage==='adult'&&!a.brood&&!a.natalSite&&!a.isPlaced&&
  (!a.sex||!p.sex||a.sex!==p.sex));
 p.sex??=mate?.sex==='F'?'M':'F';
 if(mate)mate.sex??=p.sex==='F'?'M':'F';
 bindPair(site,p,mate);
}

// A fresh territory is sampled as a pair. Reuse another adult if the
// survey already has one. Extra habitat slots are generated last so other
// species keep the same seeded locations. Archived rosters replace this
// initial census, including vacancies after a death.
export function seedPairs(sim,key,land,habitat,add){
 for(const site of sim.sectorRecords.get(key).nurseries??[]){
  const p=site.parent;
  if(!shoreCare[p.guild])continue;
  const slots=habitat.get(p.speciesId),home=slots[p.slot];
  p.sex??='F';
  let mate=sim.agents.find(a=>a.sectorKey===key&&a.guild===p.guild&&a!==p&&a.lifeStage==='adult'&&!a.brood);
  if(!mate){
   const x=site.x+.86,z=site.z-.42,bed=land.height(x,z);
   const size=.96+.08*Math.abs(Math.sin(p.phase*13));
   mate=add({...home,hasNest:false,rank:shoreCare[p.guild].pairedRank?p.rank:.17,x,z,bedY:bed,y:bed+p.height,
    len:p.len*size,width:p.width*size,height:p.height*size,wingSpan:p.wingSpan*size,
    state:'standing',stateLabel:'watching the nesting territory',airborne:false});
  }
  mate.sex=p.sex==='F'?'M':'F';
  bindPair(site,p,mate);
  for(const bird of [p,mate])Object.assign(slots[bird.slot],{sex:bird.sex,hasNest:true,
   nestStart:site.start,nestX:site.x,nestZ:site.z,nestY:site.y});
 }
}

// If one adult is lost, preserve the same clutch and its remaining carer.
// The survivor can finish that clutch, but cannot start another alone.
export function retainPair(site,roster){
 if(!site.care)return;
 const has=a=>alive(a)&&(!roster||roster.includes(a));
 if(!has(site.parent)&&has(site.mate))bindPair(site,site.mate,null);
 else if(site.mate&&!has(site.mate)){
  site.mate=null;site.care.partner=null;
 }
}

export function rotateCare(site,climate){
 if(!site.care)return;
 retainPair(site);
 const care=site.care;
 const p=site.parent,m=site.mate;
 if(site.phase!=='eggs'||!site.remaining){
  care.watch=care.relief=null;
  return;
 }
 const profile=shoreCare[p.guild],hour=climate?.solarHour??12;
 const preferMale=profile.nightMale?hour<6||hour>=18:
  Math.floor((hour+24*(climate?.dayOfYear??0)+site.start*.37)/profile.shift)%2===1;
 let next=m&&((p.sex==='M')!==preferMale)?m:p;
 const other=next===p?m:p;
 if(!fitToSit(next))next=fitToSit(other)?other:null;
 const current=care.watch===p.slot?p:care.watch===m?.slot?m:null;
 care.relief=null;
 // No changeover at a distance. A capable incumbent continues until its
 // partner lands. A forced absence or depletion triggers immediate relief.
 if(next&&current&&current!==next&&fitToSit(current)&&covers(current,site,.75)&&!covers(next,site,.68)){
  care.relief=next.slot;
 }else care.watch=next?.slot??null;
}

export function caregiver(chick){
 const site=chick.natalSite,p=site.parent,m=site.mate;
 if(!m)return p;
 const score=a=>{
  if(!present(a)||a.airborne||a.state==='afloat')return Infinity;
  const food=a.billMeal>0||a.guild==='laughingGulls'&&a.satiation>.3;
  const distance=Math.hypot(a.x-chick.x,a.z-chick.z);
  return distance-(food&&distance<1.4+(chick.growth??0)*2.8?4.3:0);
 };
 return score(m)<score(p)?m:p;
}

// Adjacent tern families head for a shared patch of dry sand. No extra
// chicks are invented to fill a group. Parents still know their own chick.
export function ternMeeting(chick,sites,land,sea){
 const home=chick.natalSite;
 if(!sites||!home.care||chick.guild!=='royalTerns'||chick.plumageAge<shoreCare.royalTerns.leave||chick.plumageAge>=home.plan.flight)return;
 let other,range=68**2;
 for(const n of sites){
  if(n===home||n.parent.guild!==chick.guild||n.phase!=='young'||!n.care)continue;
  const d=(n.x-home.x)**2+(n.z-home.z)**2;
  if(d>=range||!n.children.some(c=>present(c)&&c.downy&&c.plumageAge>=shoreCare.royalTerns.leave))continue;
  other=n;range=d;
 }
 if(!other)return;
 const x=(other.x+home.x)/2,z=(other.z+home.z)/2;
 // No swimming across a tidal inlet to reach another brood.
 for(let i=1;i<=8;i++){
  const px=home.x+(x-home.x)*i/8,pz=home.z+(z-home.z)*i/8;
  if(land.height(px,pz)<=(sea?.height?.(px,pz)??land.climate?.seaLevelOffset??0)+.04)return;
 }
 const sign=home.x<other.x||home.x===other.x&&home.z<other.z?-1:1;
 return {x:x+sign*.16,z};
}
