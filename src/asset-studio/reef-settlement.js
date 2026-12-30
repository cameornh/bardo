import {randomSequence} from './family.js';
import {shelfContact} from './intertidal-settlement.js';
import {localStock,reserve} from './coastal-food.js';

const {sin,cos,min,max,PI}=Math;
const sat=x=>max(0,min(1,x));
export const reefResidence=1440;
export const flatback={id:'flatback-mud-crab',name:'Flatback mud crab',scientific:'Eurypanopeus depressus',
 salt:.62,length:.008,spread:.006,width:1.34,height:.402,density:1160,food:'sedimentFood',half:.42,
 rate:.032,assimilation:.29,maintenance:.00068,exposure:.0016,seed:69173};
export const goby={id:'naked-goby',name:'Naked goby',scientific:'Gobiosoma bosc',
 salt:.5,length:.026,spread:.019,width:.158,height:.174,density:1043,food:'meiofauna',half:.001,
 rate:.027,assimilation:.43,maintenance:.00064,exposure:.009,seed:85931};
export const colonists=[flatback,goby];

export function reefFood(eco,key){
 const excess=k=>max(0,(localStock(eco,k,key)??0)-reserve(k));
 return {sedimentFood:excess(flatback.food),meiofauna:excess(goby.food)};
}

// Integrate encounters per metre of flooded, attached shell. Independent
// exponential clocks persist across tides and change rate as a valve grows.
// A gap in the shell bed is not itself a guarantee of food or protection.
export function recruitRim(b,shell,traits,h,level,land,cuts,water){
 if(b.broken||!h||!shell.alive||!shell.cement||shell.carried||!water.larvae)return;
 const rim=max(0,shell.len-traits.length);
 const depth=sat((level-b.y)/(.6*traits.length));
 const salt=b.salt??=land.environment?.(b.x,b.z,b.y)?.salinity??1;
 const suitable=sat(salt/.24)/(1+4*(salt-traits.salt)**2);
 const exposure=h*traits.rate*rim*depth*suitable*sat(water.oxygen*3)*water.larvae/(water.larvae+.08);
 if(!exposure)return;
 const clock=(b.rim??={})[traits.id]??={count:0};
 const seed=b.seed^Math.imul(traits.seed,clock.count+1);
 clock.left??=-Math.log1p(-randomSequence(seed)());
 clock.left-=exposure;
 if(clock.left>0)return;
 clock.count++;
 clock.left-=Math.log1p(-randomSequence(b.seed^Math.imul(traits.seed,clock.count+1))());
 const rnd=randomSequence(seed^0x15e379);
 const len=traits.length+traits.spread*rnd(),width=len*traits.width,height=len*traits.height;
 const t=2*PI*rnd(),r=.55*shell.len+.75*max(width,len);
 const x=b.x+r*cos(t),z=b.z+r*sin(t);
 const p=shelfContact(land,b.tile,x,z,b.y+.06,cuts);
 if(!p||p.ny<.78||p.y+height>=level||p.y<=land.height(x,z)||Math.abs(p.y-b.y)>.05)return;
 const fish=traits===goby,capacity=.037*len*width*height;
 const baseId=b.id+':'+traits.id;
 const a={id:baseId+':'+clock.count,baseId,reefMobile:true,speciesId:traits.id,
  commonName:traits.name,scientific:traits.scientific,alive:true,emerged:true,visibility:1,
  carried:false,cement:false,x,y:p.y+.52*height,z,bed:p.y,bedY:p.y,tile:b.tile,
  nx:p.nx,ny:p.ny,nz:p.nz,yaw:t+PI,vx:0,vy:0,vz:0,
  len,width,height,densityKgM3:traits.density,rank:rnd(),phase:rnd()*2*PI,
  capacity,massStock:capacity*(.63+.29*rnd()),age:0,life:reefResidence*(.38+.62*rnd()),
  alarm:0,wet:1,feeding:0,state:'settling',stateLabel:'settling on the shelf'};
 if(fish)a.swim={turn:0,stroke:0,fin:0,joints:Array.from({length:3},()=>({bend:0,rate:0}))};
 return a;
}

// The quadrature of past tides treats the bed as quiet. In the live
// solve the feeding appendage has to reach the bed and be submerged.
export function reefDemand(a,h,level,hour,food,contact=true){
 const spec=a.swim?goby:flatback;
 const stock=food[spec.food];
 a.wet=sat(.5+(level-a.y)/a.height);
 const visibility=a.swim?sat(4*sin(PI*(hour-6)/12)):1;
 const available=stock>0?stock/(stock+spec.half):0;
 a.feeding=!a.carried&&contact?a.wet*visibility*available*sat((food.oxygen-.06)*5)*sat(1-3*a.alarm):0;
 a.state=a.carried?'held':a.alarm>.1?'retreating':a.coverGoal?'seeking':a.feeding?'feeding':a.refuge?'sheltering':'resting';
 a.stateLabel=a.state==='feeding'?(a.swim?'taking tiny prey from the bed':'sifting deposits with the smaller claw'):
  a.state==='seeking'?'seeking cover':a.state;
 return a.capacity*h*a.feeding*(a.swim?.012:.006);
}

export function reefBalance(a,h,intake){
 const spec=a.swim?goby:flatback;
 const old=a.massStock;
 a.age+=h;
 const loss=h*a.capacity*(spec.maintenance+spec.exposure*(1-a.wet));
 const next=min(a.capacity,old+spec.assimilation*intake-loss);
 a.alive=next>0&&a.age<a.life;
 a.massStock=a.alive?next:0;
 return old+intake-a.massStock;
}
