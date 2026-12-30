// Compare tissue leaving each life stage with the independent receipts kept
// by its predators. All values here are regional normalized biomass.
export const insectMass=Object.freeze({eggs:.003,nymphs:.012,adults:.025});
const stages=Object.keys(insectMass);
const paths=['observed','background'];
const hunters=['racerunners','tigerBeetles','mice','spiders'];
function receipts(eco,kind,path,hunter,stage){
 const b=eco.duneHunterBudgets[hunter]??eco.duneBudgets[hunter];
 return b[path][kind+'.'+stage]??0;
}

// Earlier saves have cumulative catches without a stage split. Keep those
// totals intact and start comparing both endpoints at the same instant.
export function startInsectAudit(eco,kind,b){
 const opening={},deaths={},baseline={},caught={};
 for(const stage of stages){
  opening[stage]=eco.insects[kind][stage]*insectMass[stage];
  deaths[stage]=0;
 }
 for(const field of ['hatched','laid','growth','molted','mortality','waste'])baseline[field]=b[field];
 for(const path of paths){
  caught[path]={};
  baseline[path]={...b[path]};
  for(const hunter of hunters){
   const row=caught[path][hunter]={};
   for(const stage of ['nymphs','adults']){
    row[stage]=0;
    const prior=receipts(eco,kind,path,hunter,stage);
    if(prior)baseline[path][hunter+'.'+stage]=prior;
   }
  }
 }
 return {opening,baseline,deaths,caught,returned:0,exported:0,carrion:0};
}

export function insectTransferError(eco,kind){
 const b=eco.insectBudgets[kind];
 const {opening,baseline,deaths,caught,returned,exported,carrion}=b.audit;
 const delta=k=>b[k]-baseline[k];
 const expected={
  eggs:opening.eggs+delta('laid')-delta('hatched'),
  nymphs:opening.nymphs+delta('hatched')+delta('growth')-delta('molted'),
  adults:opening.adults+delta('molted')
 };
 let error=Math.abs(b.leaves+b.litter+(b.wrack??0)-b.growth-b.laid-b.respiration-b.waste);
 for(const path of paths)for(const hunter of hunters){
  const row=caught[path][hunter];
  for(const stage of ['nymphs','adults']){
   expected[stage]-=row[stage];
   const paid=receipts(eco,kind,path,hunter,stage)-(baseline[path][hunter+'.'+stage]??0);
   error=Math.max(error,Math.abs(row[stage]-paid));
  }
  error=Math.max(error,Math.abs((b[path][hunter]??0)-(baseline[path][hunter]??0)-row.nymphs-row.adults));
 }
 for(const [name,book] of [['anoles',b.audit.departures],['songbirds',b.audit.songbirdDepartures]])if(book)for(const path of paths){
  const row=book[path];
  expected.nymphs-=row.nymphs;
  expected.adults-=row.adults;
  error=Math.max(error,Math.abs((b[path][name]??0)-(baseline[path][name]??0)-row.nymphs-row.adults));
 }
 for(const stage of stages){
  error=Math.max(error,Math.abs(expected[stage]-deaths[stage]-eco.insects[kind][stage]*insectMass[stage]));
 }
 return Math.max(error,Math.abs(delta('mortality')-deaths.eggs-deaths.nymphs-deaths.adults),
  Math.abs(delta('mortality')+delta('waste')-returned-exported-carrion));
}
