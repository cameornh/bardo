// A resident's reserve update has no world side effects. Birth, death, nest
// expenditure and feeding are committed in the original animal turn order.
import {predators} from './coastal-predators.js';
export const aquaticSpecies=new Set(['sargassum-crab','planehead-filefish','checker-curl','blue-veilfin',...Object.keys(predators),'spanish-mackerel','bluefish','atlantic-croaker','spot','gulf-flounder','gulf-menhaden','scaled-sardine','gulf-pipefish','lined-seahorse','naked-goby','striped-mullet','cownose-ray','baitfish','pompano','pinfish','killifish','blue-crab','speckled-crab','bay-scallop','atlantic-stingray','bonnethead-shark','grass-shrimp','arrow-shrimp','pink-shrimp','arbacia-urchin','heart-urchin']);
const resting=new Set(['ambushing','afloat','burrowed','buried-resting','resting','incubating','loafing','roosting','perched','alighted','hiding','burrow-watching','shell-retracted','basking']);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const reserveInputs=14,reserveOutputs=3;
const gutRate=.055;
export function packReserves(a,dt,ctx,exposure,row,i=0){
 const sp=a.speciesId,bird=sp==='least-tern'||sp==='black-skimmer'||sp==='sanderling'||sp==='royal-tern'||sp==='laughing-gull';
 const fly=sp==='kelp-fly'||sp==='shore-fly'||sp==='sand-gnat';
 const rest=resting.has(a.state)||a.alertStage===1||(fly&&a.state==='sheltering');
 const airborne=a.airborne||(!rest&&(fly||sp==='dragonlet'));
 const wind=ctx.windSpd||0,windCost=airborne&&wind*exposure>.5;
 const water=(a.bedAnimal||aquaticSpecies.has(sp))&&!a.ashore;
 const hungerOverride=a.hunger!==undefined && a._calcHunger!==undefined && Math.abs(a.hunger-a._calcHunger)>.02;
 const fastWalker=sp==='ghost-crab'||sp==='bonnethead-shark'||sp==='pompano';
 const cruise=a.airborne ? 5.2 : a.walkCruise??predators[sp]?.cruise??(fastWalker ? .65 : .25);
 // A yolk sac is one finite meal. Digest it on the developmental clock
 // so the same reserves last through the same stage at any playback speed.
 row[i]=a.yolkHours?(ctx.elapsedHours??dt*.08)/(gutRate*a.yolkHours):dt;
 row[i+1]=a.energy??.7;
 row[i+2]=hungerOverride?clamp(1-a.hunger,0,1):a.satiation??0;
 row[i+3]=a.fatigue!==undefined&&Math.abs(a.fatigue-(1-(a.stamina??.8)))>.02?clamp(1-a.fatigue,0,1):a.stamina??.8;
 row[i+4]=(a.len||.08)*(a.sizeScale??1);
 row[i+5]=bird?2:water?1:0;
 row[i+6]=water?(ctx.ecology?.waterTempC??25):(ctx.land?.climate?.airTemperature??ctx.ecology?.airTempC??27);
 row[i+7]=bird?wind:0;
 row[i+8]=rest?.35:clamp(.65+((a.speed||0)/cruise)*.95+(a.alertStage===2?.65:0),.5,2.4);
 // A stationary animal can still be working against sand or water.
 if(a.urchin&&!a.carried)row[i+8]=Math.min(2.4,row[i+8]+.35*a.urchin.effort);
 if(a.pumping&&!a.carried)row[i+8]=Math.min(2.4,row[i+8]+.35*a.pumping);
 row[i+9]=windCost?wind*exposure:0;
 row[i+10]=windCost?(ctx.windX||0)*exposure:0;
 row[i+11]=windCost?(ctx.windZ||0)*exposure:0;
 row[i+12]=windCost?(a.yaw||0):0;
 row[i+13]=a.satiation===undefined && !hungerOverride?1:0;
}
// Rate coefficients remain valid across intervening meals. Apply them to the
// live gut, energy and stamina only when it is this animal's turn.
export function reserveRates(row,i,rates,j){
 const kind=row[i+5],temp=row[i+6],work=row[i+8],spd=row[i+9];
 const q=kind===2?1+clamp((18-temp)*.015,0,.22)+clamp((row[i+7]-10)*.015,0,.14):clamp(Math.pow(1.45,(temp-(kind===1?25:27))/10),.65,1.30);
 let power=1;
 if(spd>.5){
  const align=(Math.cos(row[i+12])*row[i+10]+Math.sin(row[i+12])*row[i+11])/Math.max(.1,spd);
  power=1+.45*clamp(-align,0,1)*clamp(spd/6,0,1.5)+.04*spd;
 }
 const bmr=clamp(.0022*Math.pow(.08/clamp(row[i+4],.005,.65),.22),.0014,.0048);
 rates[j]=kind===2?1:q;
 rates[j+1]=bmr*(.45+.90*work*power)*q;
 rates[j+2]=power;
}
export function muscleReserve(stamina,dt,work,power=1){
 return work>1.25?Math.max(0,stamina-dt*.14*(work-1)*power):Math.min(1,stamina+dt*(work<.75?.22:.07));
}
export function advanceReserves(row,rates,result){
 const dt=row[0],energy=row[1],gut=row[2],stamina=row[3],work=row[8];
 const digest=Math.min(gut,dt*gutRate*rates[0]);
 result[0]=clamp((digest>0?Math.min(1,energy+digest*.88):energy)-rates[1]*dt,0,1);
 result[1]=digest>0?Math.max(0,gut-digest):gut;
 result[2]=muscleReserve(stamina,dt,work,rates[2]);
}
