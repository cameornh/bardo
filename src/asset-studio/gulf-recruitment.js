// Offshore supply, growth and loss in the nearshore population. This is
// evaluated once for the island, independent of streamed visual sectors.
// Seasonal peaks from Robinson & Graham (2013), doi:10.4319/lo.2013.58.1.0235.
// Rates and normalized stock equivalents are illustrative.
const species=['moon-jelly','sea-nettle','portuguese-man-o-war'];
function supply(id,day,onshore){
 if(id==='portuguese-man-o-war')return .15+.65*Math.min(1,Math.max(0,onshore)/9);
 const angle=(day-(id==='moon-jelly'?301:168))*2*Math.PI/365;
 return .09+.91*Math.exp(2.2*(Math.cos(angle)-1));
}
export function initialDrifters(day){
 return Object.fromEntries(species.map(id=>{
  const n=supply(id,day,2);
  return [id,{young:.45*n,adult:n}];
 }));
}
export function advanceDrifters(eco,h,f){
 const dt=h/24;
 for(const id of species){
  const p=eco.drifters[id],sailing=id==='portuguese-man-o-war';
  const pool=sailing?eco.guilds:eco.resources,key=sailing?'baitfish':'plankton';
  // Availability of plankton in the upper water column rises after dusk.
  const edible=Math.max(0,pool[key]-.02);
  const food=edible/(.4+edible)*(sailing?1:1.12-.24*f.daylight);
  const arrivals=supply(id,f.season.day,f.onshoreWindMs);
  const growth=.11*food*p.young;
  const stranding=Math.max(0,f.onshoreWindMs)*(sailing?.008:.002);
  const deaths=.012+.034*(1-food)+stranding;
  const abundance=.3*p.young+p.adult;
  pool[key]=Math.max(.02,pool[key]-.004*dt*food*abundance);
  eco.cycles.detritusPool=Math.min(3.2,eco.cycles.detritusPool+.02*dt*stranding*abundance);
  p.young=Math.min(1,p.young+dt*(.06*arrivals*(1-p.young)-growth-deaths*p.young));
  p.adult=Math.min(1,p.adult+dt*(growth+.035*arrivals-(deaths+.038)*p.adult));
 }
}
