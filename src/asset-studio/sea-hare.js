import {randomSequence} from './family.js';
import {coastalDatum,gulfTideState} from './coastal-climate.js';
import {browseInterval,shelfTides,surveyDay,encounter} from './shelf-tides.js';
import {turf} from './island-shore/shell-bed.js';
import {shelfContact,reefFooting} from './intertidal-settlement.js';
import {localStock,reserve} from './coastal-food.js';
import {hareMouth} from './sea-hare-form.js';

const {min,max,hypot,sin,cos,atan2,exp}=Math;
const clamp=x=>min(1,max(0,x));
const saline=s=>clamp((s-.43)/.30);
const tissue=l=>.039*l**3;
const tau=2*Math.PI;
const residence=96; // upper bound in ecological hours for this open shelf census
export const seaHare='dwarf-sea-hare';

export function algalStock(eco,key){
 return eco?.foodPatches?max(0,localStock(eco,'benthicAlgae',key)-reserve('benthicAlgae')):0;
}

// One survey disc per exposed shelf tile, shared with the cirrus feeders.
// The marked point measures influx from unsurveyed rock regardless of
// whether a barnacle occupies it. Its wet area and cover limit encounters.
export function hareArrival(b,h,level,land,stock,cuts,day){
 const clock=b.grazers;
 if(!clock||b.broken||!(h>0&&level>b.y&&stock>0))return;
 const salt=land.environment?.(b.x,b.z,b.y)?.salinity??1;
 const flux=saline(salt)*stock/(.34+stock)*turf(b.x,b.y-land.climate.seaLevelOffset,b.z);
 if(!(flux>0))return;
 const mark=encounter(clock,b.seed,59149,h*.079*flux,day);
 if(mark==null)return;
 const rng=randomSequence(mark^0xa1b65);
 const angle=tau*rng(),r=Math.sqrt(.021+.22*rng());
 const x=b.x+r*cos(angle),z=b.z+r*sin(angle);
 const p=shelfContact(land,b.tile,x,z,level,cuts);
 if(!p||p.ny<.72||p.y<=land.height(x,z)||rng()>turf(x,p.y-land.climate.seaLevelOffset,z))return;
 const len=.019+.018*rng(),height=.38*len;
 if(p.y+height>level)return;
 const massStock=tissue(len)*(.52+.36*rng());
 clock.imported+=massStock;
 const baseId=b.id+':browser';
 return {speciesId:seaHare,commonName:'Dwarf sea hare',scientific:'Aplysia parvula complex',
  id:baseId+':'+clock.count,baseId,tile:b.tile,alive:true,cement:false,rank:rng(),
  x,z,y:p.y+.5*height/p.ny,bedY:p.y,nx:p.nx,ny:p.ny,nz:p.nz,
  len,height,width:.415*len,densityKgM3:1043,age:0,life:residence*(.5+.5*rng()),massStock,
  yaw:tau*rng(),phase:tau*rng(),neck:0,reach:0,pace:0,contact:1,wet:1,
  carried:false,alarm:0,emerged:true,visibility:1,state:'searching',stateLabel:'testing the rock'};
}

// The same mineral film field as the rock shader, limited to intact
// exposed rock under the mouth. Sediment supports locomotion but no film.
function browseAt(a,bed,x,z,datum,level){
 const y=bed.height(x,z);
 if(y<=bed.floor(x,z)||y>=level||Math.abs(y-a.bedY)>.62*a.len)return 0;
 return turf(x,y-datum,z);
}

// A muscular sole creeps in the overdamped limit. Pedal thrust is
// transmitted only by the fraction of the foot in contact. Equal and
// opposite traction goes to the bed, and work against drag becomes heat.
// Forward speed falls as more time is spent rasping the local film.
export function browse(a,land,level,stock,h,seconds,cuts){
 const L=a.len;
 a.wet=clamp((level-(a.carried||a.falling?a.y-.5*a.height:a.bedY))/a.height);
 a.alarm=a.carried?1:a.alarm*exp(-1.6*seconds);
 const active=a.wet&&!a.carried&&!a.falling&&a.alarm<.14?
  a.wet*saline(land.environment?.(a.x,a.z,a.bedY)?.salinity??1):0;
 a.reach+=(active-a.reach)*(-Math.expm1(-3.8*seconds));
 a.contact=0;a.pace=0;
 if(!active){
  a.state='withdrawn';
  a.stateLabel=a.alarm>.14?'drawing in the head':a.falling?'settling':'waiting for water';
  return 0;
 }
 const floor=land.height(a.x,a.z);
 const bed=reefFooting(land,a,floor,cuts,.64*L);
 const datum=land.climate.seaLevelOffset??0;
 const film=(x,z)=>browseAt(a,bed,x,z,datum,level);
 const height=(x,z)=>max(bed.floor(x,z),bed.height(x,z));
 const c=cos(a.yaw),s=sin(a.yaw);
 for(const r of [-.32,0,.32]){
  const x=a.x+r*L*c,z=a.z+r*L*s;
  const plane=a.bedY-(a.nx*c+a.nz*s)*r*L/a.ny;
  if(Math.abs(height(x,z)-plane)<.135*L)a.contact+=1/3;
 }
 // Paired chemical sensors sample to either side. The neck can change
 // its bearing while the foot is still on its previous stroke.
 const sample=k=>film(a.x+L*(.6*c-k*s),a.z+L*(.6*s+k*c));
 const contrast=(sample(.44)-sample(-.44))*stock/(.17+stock);
 const intent=.92*Math.tanh(5*contrast+.46*sin(a.phase));
 a.neck+=(intent-a.neck)*(-Math.expm1(-seconds*2.5));
 const mouth=hareMouth(a),patch=film(mouth.x,mouth.z)*stock;
 const appetite=clamp(5*(1-a.massStock/tissue(L)));
 const handling=Math.abs(mouth.y-height(mouth.x,mouth.z))<.074*L?appetite*patch/(.27+patch):0;
 const effort=active*a.contact*a.reach;
 const push=effort*(1-.86*handling);
 const step=.55*h*push;
 const angle=a.yaw+step*1.7*sin(a.neck);
 const x=a.x+step*L*cos(angle),z=a.z+step*L*sin(angle);
 const y=height(x,z);
 if(step>0&&Math.abs(y-a.bedY)<.18*L){
  const rock=shelfContact(land,a.tile,x,z,a.bedY+.18*L,cuts);
  const support=rock&&rock.y>bed.floor(x,z)?rock:{nx:0,ny:1,nz:0};
  if(support.ny>.6){
   a.x=x;a.z=z;a.nx=support.nx;a.ny=support.ny;a.nz=support.nz;
   a.bedY=y;a.y=y+.5*a.height/a.ny;
   a.yaw=atan2(sin(angle),cos(angle));a.pace=push;
  }
 }
 a.phase=(a.phase+active*h*1.6)%tau;
 a.state=effort*handling>.12?'grazing':'searching';
 a.stateLabel=a.state==='grazing'?'rasping algal cover':'testing the rock';
 return h*.075*tissue(L)*effort*handling;
}

export function assimilateHare(a,h,meal){
 const before=a.massStock,limit=tissue(a.len);
 const upkeep=h*limit*(.005+.006*a.pace+.018*(1-a.wet));
 a.age+=h;
 const next=min(limit,before+.39*meal-upkeep);
 a.alive=next>0&&a.age<a.life;
 a.massStock=a.alive?next:0;
 return before+meal-a.massStock;
}

// With bounded residence and memoryless arrivals, nothing before the
// last residence interval can contribute a survivor. Replay those tides
// at half-hour resolution under the same local food and salinity boundary.
// These meals predate the opening inventory.
export function seedHares(rec,land,eco,key){
 const tiles=new Set(),sites=[];
 for(const b of rec.bases){
  if(!b.tile||b.oyster||b.onSupport||tiles.has(b.tile))continue;
  tiles.add(b.tile);
  if(b.grazers)continue;
  b.grazers={count:0,imported:0};sites.push(b);
 }
 if(!sites.length)return;
 const stock=algalStock(eco,key),residents=[],h=browseInterval;
 // Encounter thresholds reset at the solar day boundary. Include the
 // whole first day even when the oldest possible survivor arrived at
 // midday, so the earlier wet hours have already spent their exposure.
 let history=residence;
 while(surveyDay(land,history+h/2)===surveyDay(land,history-h/2))history+=h;
 for(const [index,level] of shelfTides(land,history).entries()){
  const day=surveyDay(land,history-h*(index+.5));
  for(const b of sites){
   const a=hareArrival(b,h,level,land,stock,null,day);
   if(a)residents.push(a);
  }
  let i=0;
  for(const a of residents){
   const meal=browse(a,land,level,stock,h,h/.08);
   assimilateHare(a,h,meal);
   if(a.alive)residents[i++]=a;
  }
  residents.length=i;
 }
 for(const b of sites)b.grazers.imported=0;
 const now=coastalDatum(gulfTideState(land.climate));
 for(const a of residents){
  browse(a,land,now,stock,0,1);
  rec.encrusters.push(a);
 }
}
