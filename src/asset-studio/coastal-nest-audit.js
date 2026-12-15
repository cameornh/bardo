// Relative tissue mass. Stage counts are adult equivalents and include no
// free mass at emergence. Old saves start this finer audit at their census.
const stages={bees:['beeNest','provisions','pupae'],spiders:['spiderBrood','eggs','spiderlings']};
function census(eco,name,unit){
 const [house,first,second]=stages[name],pool=eco[house];
 return [pool[first]*unit,pool[second]*unit,pool[name]*unit];
}
const total=row=>Object.values(row).reduce((s,x)=>s+x,0);
const intake=b=>total(b.observed)+total(b.background);
const caught=b=>total(b.predators)+total(b.catches);

export function openNestAudit(eco,name,b,unit){
 const opening={food:intake(b),waste:b.waste,cost:b.respiration,loss:b.mortality,caught:caught(b)};
 return {opening,stock:census(eco,name,unit),unit,funded:0,grown:0,advanced:0,emerged:0,
  firstLoss:0,secondLoss:0,adultLoss:0,recycled:0,exported:0};
}

export function nestDisposal(a,debris,fraction){
 a.recycled+=debris*fraction;
 a.exported+=debris*(1-fraction);
}

// A total census alone cannot detect a duplicated hatch or catch credited to
// the wrong hunter. Match both sides of observed and unobserved transfers.
export function nestResiduals(eco,name){
 const b=eco.duneBudgets[name],a=b.nest,o=a.opening;
 const [first,second,adult]=census(eco,name,a.unit);
 const loss=b.mortality-o.loss,waste=b.waste-o.waste;
 const errors={
  food:intake(b)-o.food-(b.respiration-o.cost)-waste-a.grown-a.funded,
  first:first-a.stock[0]-a.funded+a.advanced+a.firstLoss,
  second:second-a.stock[1]-a.advanced+a.emerged+a.secondLoss,
  adult:adult-a.stock[2]-a.grown-a.emerged+a.adultLoss+caught(b)-o.caught,
  mortality:loss-a.firstLoss-a.secondLoss-a.adultLoss,
  debris:loss+waste-a.recycled-a.exported
 };
 const food=name==='bees'?'nectar':'bees',source=eco.duneBudgets[food];
 for(const [path,account] of [['observed','predators'],['background','catches']]){
  errors[path]=(b[path]['dune.'+food]??0)-(source[account][name]??0);
 }
 return errors;
}
