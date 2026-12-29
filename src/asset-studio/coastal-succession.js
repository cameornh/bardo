import {PATCH_COUNT,FAUNA_SECTOR_M} from './coastal-food.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';

// Fraction of rooting space. Live mass stays in duneFloraVigor. The rest
// of the patch is bare. Start with a mixed, established dune.
export const initialCover={pioneer:.22,foredune:.46,scrub:.2};

const sat=x=>Math.max(0,Math.min(1,x));
const fraction=x=>-Math.expm1(-x);

// Normalized soil and tissue stocks have different units. A unit of
// growth charges this many soil units, including when tissue space binds.
export const duneMineralsPerGrowth=.8;

// One accessible mineral pool per 48 m stretch. Root surface per unit
// cover is relative to shallow runners. The extra half-saturation term
// represents depletion around overlapping roots. No demand is processed
// before its neighbours, even if the soil or the space for tissue runs out.
export function rootUptake(p,vigor,minerals,capacity,room){
 const pioneer=vigor*p.pioneer,foredune=vigor*1.35*p.foredune,scrub=vigor*1.1*p.scrub;
 const roots=pioneer+foredune+scrub;
 const supply=minerals/(minerals+.40+.40*roots);
 // Reference bed has 0.9 units of active root surface per unit vigor.
 const rate=roots>0?Math.min(capacity*supply/.9,minerals/roots,room*duneMineralsPerGrowth/roots):0;
 return {pioneer:rate*pioneer,foredune:rate*foredune,scrub:rate*scrub,
  total:rate*roots,growth:rate*roots/duneMineralsPerGrowth};
}

// Mixed crowns within a sector. Estimated projected leaf area per unit
// rooted area at unit vigor, ordered from the tallest layer to the lowest.
// Integrating through each layer gives its mean light per leaf, distinct
// from the total light it intercepts. Empty layers pass all light through.
export function canopyLight(p,green,incident=1,uptake){
 // Existing tissue is mixed at stretch resolution. New growth intercepts
 // light on its own layer before joining that pool next interval.
 const vigor=Math.max(0,green-(uptake?.growth??0));
 const area=uptake?(p.scrub+p.foredune+p.pioneer)/duneMineralsPerGrowth:0;
 let light=incident;
 function layer(cover,projection,gain=0){
  const depth=uptake?(cover*vigor+area*gain)*projection:cover*projection*vigor;
  if(!depth)return light;
  const intercepted=light*fraction(depth);
  light-=intercepted;
  return intercepted/depth;
 }
 const scrub=layer(p.scrub,1.2,uptake?.scrub);
 const foredune=layer(p.foredune,.8,uptake?.foredune);
 const pioneer=layer(p.pioneer,.5,uptake?.pioneer);
 return {scrub,foredune,pioneer,ground:light};
}
export function initialSuccession(){
 return {background:{...initialCover,burial:0},patches:{},cover:{...initialCover},days:0,revision:0,history:[]};
}

// Read both neighbours before mutating any row. Untracked stretches exchange
// with the pooled coast, including at the boundary of the active sector set.
export function prepareSuccession(state,keys,c,dt,wind=0){
 const {background,patches}=state;
 let count=PATCH_COUNT-Object.keys(patches).length;
 for(const k in patches)if(!keys.has(k)){
  count++;
  for(const name in background)background[name]+=((patches[k][name]??background[name])-background[name])/count;
  delete patches[k];
 }
 for(const k of keys)patches[k]??={...background};
 state.cover={pioneer:0,foredune:0,scrub:0};
 return seedDrift(keys,c,dt,wind);
}

export function seedDrift(keys,c,dt,wind=0){
 const delta=new Map();
 const drift=fraction(dt*(.006+.005*Math.abs(wind))),east=.5+.46*Math.tanh(wind/5);
 const read=k=>keys.has(k)?c.mean*(c.f.cells[k]?.weight??c.bg):c.rest;
 let balance=0;
 for(const k of keys){
  const split=k.lastIndexOf(':')+1,band=k.slice(0,split),i=Number(k.slice(split));
  if(!split||!Number.isInteger(i))continue;
  const change=drift*(east*read(band+(i-1))+(1-east)*read(band+(i+1))-read(k));
  delta.set(k,change);
  balance-=change;
 }
 delta.set(null,balance/(PATCH_COUNT-keys.size));
 return delta;
}

// A shallow seed bed dries faster than established roots. Overwash wets it
// but leaves salt until fresh recharge leaches it. Indices and response
// times are estimates for a mixed seed bank, not measured pore salinities.
function establishment(p,dt,f,salinity,wash){
 const rain=f.rainRecharge,evap=f.evapDemand??1;
 const retention=.82+.32*p.foredune+.21*p.scrub+.18*((p.mulch??1)-1);
 const wet=sat(rain*retention/(rain+.48*evap)+wash);
 const salt=sat(salinity+.74*wash);
 const oldWet=p.seedMoisture??wet,oldSalt=p.seedSalt??salinity;
 p.seedMoisture=oldWet+(wet-oldWet)*fraction(dt*(wet>oldWet?2.4:.75*evap));
 p.seedSalt=oldSalt+(salt-oldSalt)*fraction(dt*(salt>oldSalt?2.8:.12+.64*rain));
 const temp=.65*f.airTemperature+.35*(f.sandTempC??f.airTemperature);
 const heat=sat((temp-11)/12)*sat((44-temp)/9);
 const water=sat((p.seedMoisture-.18)/.33);
 // Newly germinated shoots are less tolerant of burial than runners.
 return heat*water*sat((.87-p.seedSalt)/.55)*sat((.8-p.burial)/.46);
}

// Effective rates per day, calibrated for relative responses rather than a
// particular storm. Burial integrates deposition and relaxes as shoots emerge.
export function growPatch(p,dt,f,salinity,green,availableSeed,warm,litter=.65,light,ready){
 const wash=sat((f.overwashFlux-.35)*1.2),salt=sat((salinity-.18)*1.55);
 const load=Math.max(0,(f.sandPotential??0)-.45)*.31+wash+.6*(f.sandDisturbance??0);
 p.burial+=(load-p.burial)*fraction(dt*(load>p.burial ? .38 : .085));
 const deep=sat((p.burial-.54)*2),moderate=sat(4*p.burial)*(1-deep);
 const occupied=p.pioneer+p.foredune+p.scrub;
 // The strand and dune face see the incoming wash. Behind the ridge,
 // use rooted foredune area to estimate the share of paths with a crest.
 // Gaps pass the full pulse. A uniformly distributed crest threshold
 // gives an overtopped fraction equal to the normalized pulse height.
 const leeWash=ready?wash*(1-p.foredune*(1-wash)):wash;
 p.pioneer*=Math.exp(-dt*(.0018+.15*wash+.035*deep+.001*salt));
 p.foredune*=Math.exp(-dt*(.0006+.23*wash+.016*deep+.003*salt));
 p.scrub*=Math.exp(-dt*(.0002+.49*leeWash+.065*deep+.012*salt+.00045*moderate));
 const remaining=p.pioneer+p.foredune+p.scrub;
 const dead=occupied>0?green*sat(1-remaining/occupied):0;
 const open=sat(1-remaining),stable=(1-wash)*(1-deep);
 const growing=warm*stable*sat(f.rainRecharge+.36);
 // Recruitment favours fast colonists on open ground. Grasses can spread
 // laterally from live rhizomes without drawing on the seed bank.
 // Upper beach, exposed ridges and sheltered backdunes overlap only
 // partially within a sector. As a guild fills its niche the marginal
 // chance of finding another suitable microsite declines.
 const ridge=sat((.57+.09*moderate-p.foredune)/.24);
 const shelter=sat((.39-.14*moderate-p.scrub)/.23);
 const gaps=sat((.52-p.pioneer)/.32);
 const strand=(1-.28*salt)*gaps;
 const colonists=.08+p.pioneer+open*1.7;
 const a=ready?colonists*strand:colonists*(1-.28*salt)*gaps;
 const b=(.12+p.foredune+moderate*.45)*(1-.65*salt)*ridge;
 const c=(.04+p.scrub)*remaining*(1-salt)*(1-.72*moderate)*shelter;
 const germination=establishment(p,dt,f,salinity,wash);
 // Only established seedlings leave the viable pool. Use relative canopy
 // transmission over the growth interval, so night doesn't reset growth.
 const exposure=dt*.038*germination*stable*open;
 const opportunity=exposure*(light?.ground??1);
 let mixed=availableSeed*fraction(ready?opportunity*(a+b+c):exposure*(a+b+c)*(light?.ground??1));
 let sprouts=Math.min(open*.12,mixed);
 let pioneer=0,foredune=0;
 if(ready){
  // Identified seed can only recruit into its own layer. All applicants
  // compete for the same free area and the remaining live tissue capacity.
  pioneer=ready.pioneer*fraction(opportunity*a);
  foredune=ready.foredune*fraction(opportunity*b);
  const demand=mixed+pioneer+foredune;
  sprouts=Math.min(open*.12,ready.room,demand);
  const scale=demand?sprouts/demand:0;
  mixed*=scale;pioneer*=scale;foredune*=scale;
 }
 const area=(ready?mixed:sprouts)/.12/Math.max(1e-9,a+b+c);
 p.pioneer+=area*a+pioneer/.12;p.foredune+=area*b+foredune/.12;p.scrub+=area*c;
 // Sustained litter cover shelters advancing runners. Integrate over
 // a week so a single tide cannot immediately expand the grass canopy.
 const mulch=p.mulch??1;
 p.mulch=mulch+(.5+litter/(.65+litter)-mulch)*fraction(dt/7);
 const growth=growing*sat((green-dead)*2);
 const runners=growth*(light?.foredune??1);
 const space=Math.max(0,open-sprouts/.12);
 // Keep the original order of integration for the single-pool scenes.
 const interval=ready?1:dt;
 const spread=interval*.022;
 const rhizome=spread*mulch*runners*p.foredune*(1+moderate)*(1-salt)*ridge;
 const canopy=interval*.003*growth*(light?.scrub??1)*p.scrub*(1-salt)*(1-.72*moderate)*shelter;
 if(ready){
  // Surviving stolons, rhizomes and woody crowns can reach the same
  // uncovered sand. Partition it by their competing rates. Rooted area
  // can expand without creating new tissue or consuming seed.
  const stolon=spread*growth*light.pioneer*p.pioneer*strand;
  const rate=stolon+rhizome+canopy;
  const colonized=rate?space*fraction(dt*rate)/rate:0;
  p.pioneer+=colonized*stolon;
  p.foredune+=colonized*rhizome;
  p.scrub+=colonized*canopy;
 }else p.foredune+=(open-sprouts/.12)*fraction(rhizome);
 // Established canopies displace neighbours, returning the displaced
 // biomass to litter. Only occupied area can change hands.
 const grass=p.pioneer*fraction(dt*.004*runners*p.foredune*(1+moderate)*ridge);
 p.pioneer-=grass;p.foredune+=grass;
 const shade=fraction(ready?dt*canopy:canopy);
 const woody=shade*(p.pioneer+p.foredune);
 p.pioneer*=1-shade;p.foredune*=1-shade;p.scrub+=woody;
 const result={dead:dead+(green-dead)*sat(grass+woody),sprouts};
 if(ready)result.used=[mixed,foredune,pioneer];
 return result;
}

export function recordSuccession(state,dt){
 const before=state.days;
 state.days+=dt;
 if(Math.floor(before)!==Math.floor(state.days))state.revision++;
 if(Math.floor(before/365)<Math.floor(state.days/365)){
  state.history.push({year:Math.floor(state.days/365),...state.cover});
  if(state.history.length>20)state.history.shift();
 }
}

export function crownScale(state,guild,x,z){
 if(!state||!initialCover[guild])return 1;
 const i=Math.floor((x*ALONG_DIR_X+z*ALONG_DIR_Z)/FAUNA_SECTOR_M);
 const p=state.patches['gulf:'+i]??state.background;
 return Math.min(1.14,Math.sqrt(p[guild]/initialCover[guild]));
}
