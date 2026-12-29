import {PATCH_COUNT,FAUNA_SECTOR_M} from './coastal-food.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';

// Fraction of rooting space. Live mass stays in duneFloraVigor. The rest
// of the patch is bare. Start with a mixed, established dune.
export const initialCover={pioneer:.22,foredune:.46,scrub:.2};

const sat=x=>Math.max(0,Math.min(1,x));
const fraction=x=>-Math.expm1(-x);

// Mixed crowns within a sector. Estimated projected leaf area per unit
// rooted area at unit vigor, ordered from the tallest layer to the lowest.
// Integrating through each layer gives its mean light per leaf, distinct
// from the total light it intercepts. Empty layers pass all light through.
export function canopyLight(p,green,incident=1){
 const vigor=Math.max(0,green);
 let light=incident;
 function layer(cover,projection){
  const depth=cover*projection*vigor;
  if(!depth)return light;
  const intercepted=light*fraction(depth);
  light-=intercepted;
  return intercepted/depth;
 }
 const scrub=layer(p.scrub,1.2);
 const foredune=layer(p.foredune,.8);
 const pioneer=layer(p.pioneer,.5);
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
 const delta=new Map();
 const drift=fraction(dt*(.006+.005*Math.abs(wind))),east=.5+.46*Math.tanh(wind/5);
 const read=k=>keys.has(k)?c.mean*(c.f.cells[k]?.weight??c.bg):c.rest;
 let balance=0;
 for(const k of keys){
  patches[k]??={...background};
  const split=k.lastIndexOf(':')+1,band=k.slice(0,split),i=Number(k.slice(split));
  if(!split||!Number.isInteger(i))continue;
  const change=drift*(east*read(band+(i-1))+(1-east)*read(band+(i+1))-read(k));
  delta.set(k,change);
  balance-=change;
 }
 delta.set(null,balance/(PATCH_COUNT-keys.size));
 state.cover={pioneer:0,foredune:0,scrub:0};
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
export function growPatch(p,dt,f,salinity,green,availableSeed,warm,litter=.65,light){
 const wash=sat((f.overwashFlux-.35)*1.2),salt=sat((salinity-.18)*1.55);
 const load=Math.max(0,(f.sandPotential??0)-.45)*.31+wash+.6*(f.sandDisturbance??0);
 p.burial+=(load-p.burial)*fraction(dt*(load>p.burial ? .38 : .085));
 const deep=sat((p.burial-.54)*2),moderate=sat(4*p.burial)*(1-deep);
 const occupied=p.pioneer+p.foredune+p.scrub;
 p.pioneer*=Math.exp(-dt*(.0018+.15*wash+.035*deep+.001*salt));
 p.foredune*=Math.exp(-dt*(.0006+.23*wash+.016*deep+.003*salt));
 p.scrub*=Math.exp(-dt*(.0002+.49*wash+.065*deep+.012*salt+.00045*moderate));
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
 const a=(.08+p.pioneer+open*1.7)*(1-.28*salt)*sat((.52-p.pioneer)/.32);
 const b=(.12+p.foredune+moderate*.45)*(1-.65*salt)*ridge;
 const c=(.04+p.scrub)*remaining*(1-salt)*(1-.72*moderate)*shelter;
 const germination=establishment(p,dt,f,salinity,wash);
 // Only established seedlings leave the viable pool. Use relative canopy
 // transmission over the growth interval, so night doesn't reset growth.
 const sprouts=Math.min(open*.12,availableSeed*fraction(dt*.038*germination*stable*open*(a+b+c)*(light?.ground??1)));
 const area=sprouts/.12/Math.max(1e-9,a+b+c);
 p.pioneer+=area*a;p.foredune+=area*b;p.scrub+=area*c;
 // Sustained litter cover shelters advancing runners. Integrate over
 // a week so a single tide cannot immediately expand the grass canopy.
 const mulch=p.mulch??1;
 p.mulch=mulch+(.5+litter/(.65+litter)-mulch)*fraction(dt/7);
 const growth=growing*sat((green-dead)*2);
 const runners=growth*(light?.foredune??1);
 p.foredune+=(open-sprouts/.12)*fraction(dt*.022*mulch*runners*p.foredune*(1+moderate)*(1-salt)*ridge);
 // Established canopies displace neighbours, returning the displaced
 // biomass to litter. Only occupied area can change hands.
 const grass=p.pioneer*fraction(dt*.004*runners*p.foredune*(1+moderate)*ridge);
 p.pioneer-=grass;p.foredune+=grass;
 const shade=fraction(dt*.003*growth*(light?.scrub??1)*p.scrub*(1-salt)*(1-.72*moderate)*shelter);
 const woody=shade*(p.pioneer+p.foredune);
 p.pioneer*=1-shade;p.foredune*=1-shade;p.scrub+=woody;
 return {dead:dead+(green-dead)*sat(grass+woody),sprouts};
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
