// Regional shelf cohorts, in the same biomass units as the beach budget.
// Rates are hypotheses. Gulf medusa seasons inform release timing, not a
// target stock. Physalia has no attached scyphistoma or ephyra stage.
const sail='portuguese-man-o-war';
export const drifterSpecies=['moon-jelly','sea-nettle',sail];
// Windage shared by the visible floats and the population transport model.
export const drifterUnits=stage=>stage==='young'?.006:.02;
export const drifterWindage=id=>id===sail?.036:.009;
const peak=id=>id==='moon-jelly'?301:168;
const pulse=(day,center)=>Math.exp(2.2*(Math.cos((day-center)*2*Math.PI/365)-1));
const fraction=(rate,dt)=>-Math.expm1(-rate*dt);
const sat=x=>Math.min(1,Math.max(0,x));

// Seed an established beach once. Later arrivals must spend shelf stock.
export function initialDrifters(day){
 return Object.fromEntries(drifterSpecies.map(id=>{
  const adult=id===sail?.295:.09+.91*pulse(day,peak(id));
  return [id,{young:.45*adult,adult}];
 }));
}

export function initialOffshore(day){
 return Object.fromEntries(drifterSpecies.map(id=>{
  const sailing=id===sail;
  const season=sailing?.6:pulse(day,peak(id));
  return [id,{larvae:.0015*(.2+season),polyps:sailing?0:.014,
   young:.003+.008*(sailing?.6:pulse(day,peak(id)-20)),adult:.009+.026*season,
   foodGain:0,loss:0,spawned:0,released:0,landward:0,seaward:0}];
 }));
}

// Withdraw only what the nearshore patches actually accept. Every patch
// receives the same offer per unit area, so iteration order cannot steer it.
export function advanceShelf(s,id,dt,f,prey){
 const sailing=id===sail;
 const day=f.season.day;
 const warm=sat(((f.waterTempC??f.season.waterTempC??24)-12)/14);
 const edible=Math.max(0,prey-.02);
 const food=edible/((sailing?.08:.18)+edible);
 const transport=sat(f.onshoreWindMs/9);
 const season=pulse(day,peak(id)-30);
 // Offshore prey is outside the active beach. Local prey concentration
 // approximates its availability. Only net growth crosses that boundary.
 const gain=food*(.55+.45*warm)*dt;
 const budding=gain*.042*s.polyps*sat(1-s.polyps/.034);
 const juvenileGain=gain*(sailing?.19:.15)*s.young*sat(1-s.young/.028);
 const adultGain=gain*(sailing?.075:.055)*s.adult*sat(1-s.adult/.05);
 const spawn=s.adult*fraction(.036*food*(sailing?.5+.5*warm:.2+.8*pulse(day,peak(id))),dt);
 const develop=s.larvae*fraction(.17*(.45+.55*warm)*(sailing?1:sat(1-s.polyps/.034)),dt);
 const release=sailing?0:s.polyps*fraction((.002+.061*season)*food*(.4+.6*warm),dt);
 const mature=s.young*fraction(.095*food*(.55+.45*warm),dt);
 s.larvae+=spawn-develop;
 s.polyps+=budding-release+(sailing?0:develop);
 s.young+=juvenileGain+(sailing?develop:release)-mature;
 s.adult+=adultGain+mature-spawn;
 s.foodGain+=budding+juvenileGain+adultGain;
 s.spawned+=spawn;
 s.released+=sailing?develop:release;
 const stress=1-food;
 const larvae=s.larvae*fraction(.055,dt), polyps=s.polyps*fraction(.004+.009*stress,dt);
 const young=s.young*fraction(.013+.06*stress,dt), adult=s.adult*fraction(.018+.043*stress,dt);
 s.larvae-=larvae; s.polyps-=polyps; s.young-=young; s.adult-=adult;
 s.loss+=larvae+polyps+young+adult;
 const drift=sailing?.003+.024*transport:.012+.014*transport;
 return {young:s.young*fraction(drift*1.5,dt),adult:s.adult*fraction(drift,dt)};
}
