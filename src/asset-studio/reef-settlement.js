import {flatback,goby,reefTraits} from './reef-traits.js';
import {randomSequence} from './family.js';
import {shelfContact,solidBelow} from './intertidal-settlement.js';
import {encounter} from './shelf-tides.js';
import {localStock,reserve} from './coastal-food.js';

export {flatback,goby,colonists} from './reef-traits.js';

const {sin,cos,min,max,PI}=Math;
const sat=x=>max(0,min(1,x));
export const reefResidence=1440;
export function reefFood(eco,key){
 const excess=k=>max(0,(localStock(eco,k,key)??0)-reserve(k));
 return {sedimentFood:excess(flatback.food),meiofauna:excess(goby.food)};
}

// At a rooted bank the sediment itself bears the legs. A shelf
// recruit needs exposed rock. In either case reject steep landing
// faces and resolve any higher support under the incoming animal.
function landing(land,b,x,z,len,cuts){
 const bed=land.height(x,z);
 if(!b.stem){
  const p=shelfContact(land,b.tile,x,z,b.y+.06,cuts);
  return p&&p.y>bed?{...p,tile:b.tile}:null;
 }
 const u=(bed-land.height(x+len,z))/len,v=(bed-land.height(x,z+len))/len;
 const ny=1/Math.hypot(u,1,v),p={nx:ny*u,ny,nz:ny*v,tile:null};
 p.y=solidBelow(land,x,z,b.y+.06,bed,cuts,p);
 return p;
}

// Integrate encounters per metre of flooded, attached shell. Independent
// exponential clocks persist across tides and change rate as a valve grows.
// A gap in the shell bed is not itself a guarantee of food or protection.
export function recruitRim(b,shell,traits,h,level,land,cuts,water,day,neighbors){
 if(b.broken||!h||!shell.alive||!shell.cement||shell.carried||!water.larvae)return;
 const rim=max(0,shell.len-traits.length);
 const depth=sat((level-b.y)/(.6*traits.length));
 const salt=b.salt??=land.environment?.(b.x,b.z,b.y)?.salinity??1;
 const suitable=sat(salt/.24)/(1+4*(salt-traits.salt)**2);
 const exposure=h*traits.rate*rim*depth*suitable*sat(water.oxygen*3)*water.larvae/(water.larvae+.08);
 if(!exposure)return;
 const clock=(b.rim??={})[traits.id]??={count:0};
 const seed=encounter(clock,b.seed,traits.seed,exposure,day);
 if(seed==null)return;
 const rnd=randomSequence(seed^0x15e379);
 const len=traits.length+traits.spread*rnd(),width=len*traits.width,height=len*traits.height;
 const t=2*PI*rnd(),r=.55*shell.len+.75*max(width,len);
 // A byssal thread fixes one end of the valve. Its center moves
 // away from the stem as it grows. Sample the rim about that center.
 const origin=b.stem?shell:b;
 const x=origin.x+r*cos(t),z=origin.z+r*sin(t);
 if(traits.clearance&&neighbors?.some(a=>a.alive&&!a.carried&&
  Math.hypot(x-a.x,z-a.z)<traits.clearance*(width+a.width)/2))return;
 const p=landing(land,b,x,z,len,cuts);
 if(!p||p.ny<.78||p.y+height>=level||Math.abs(p.y-b.y)>.05)return;
 const fish=traits===goby,bulkWidth=traits.volumeWidth?len*traits.volumeWidth:width;
 const capacity=.037*len*bulkWidth*height;
 const baseId=b.id+':'+traits.id;
 const a={id:baseId+':'+clock.count,baseId,reefMobile:true,speciesId:traits.id,
  commonName:traits.name,scientific:traits.scientific,alive:true,emerged:true,visibility:1,
  carried:false,cement:false,x,y:p.y+.52*height,z,bed:p.y,bedY:p.y,tile:p.tile,
  nx:p.nx,ny:p.ny,nz:p.nz,yaw:t+PI,vx:0,vy:0,vz:0,
  len,width,height,densityKgM3:traits.density,rank:rnd(),phase:rnd()*2*PI,
  capacity,massStock:capacity*(.63+.29*rnd()),age:0,life:reefResidence*(.38+.62*rnd()),
  alarm:0,wet:1,feeding:0,state:'settling',stateLabel:b.stem?'settling on the bank':'settling on the shelf'};
 if(traits.volumeWidth)a.displacedVolume=PI/6*len*bulkWidth*height;
 if(fish)a.swim={turn:0,stroke:0,fin:0,joints:Array.from({length:3},()=>({bend:0,rate:0}))};
 return a;
}

// The quadrature of past tides treats the bed as quiet. In the live
// solve the feeding appendage has to reach the bed and be submerged.
export function reefDemand(a,h,level,hour,food,contact=true){
 const spec=reefTraits(a);
 const stock=food[spec.food];
 a.wet=sat(.5+(level-a.y)/a.height);
 const visibility=a.swim?sat(4*sin(PI*(hour-6)/12)):1;
 const available=stock>0?stock/(stock+spec.half):0;
 a.feeding=!a.carried&&contact?Number(contact)*a.wet*visibility*available*sat((food.oxygen-.06)*5)*sat(1-3*a.alarm):0;
 a.state=a.carried?'held':a.alarm>.1?'retreating':a.coverGoal?'seeking':a.feeding?'feeding':a.refuge?'sheltering':'resting';
 const meal=spec.meal??(a.swim?'taking tiny prey from the bed':
  spec.shields.length>1?'sifting deposits with the inner claws':'sifting deposits with the smaller claw');
 a.stateLabel=a.state==='feeding'?meal:a.state==='seeking'?'seeking cover':a.state;
 return a.capacity*h*a.feeding*(a.swim?.012:.006);
}

export function reefBalance(a,h,intake){
 const spec=reefTraits(a);
 const old=a.massStock;
 a.age+=h;
 const loss=h*a.capacity*(spec.maintenance+spec.exposure*(1-a.wet));
 const next=min(a.capacity,old+spec.assimilation*intake-loss);
 a.alive=next>0&&a.age<a.life;
 a.massStock=a.alive?next:0;
 return old+intake-a.massStock;
}
