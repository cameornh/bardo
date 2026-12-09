// A failed school search frees some time for smaller fish and shrimp.
// Retain the travel cost, even when every alternative is plentiful.
export const ternPrey={baitfish:.70,surfFish:.10,pinfish:.10,sheepsheadMinnows:.02,seagrassShrimp:.08};
export function ternDiet(eco,key,R=eco?.resources,N=eco?.guilds){
 const stock=id=>(key?eco?.foodAt?.(id,key):undefined)??N?.[id]??R?.[id]??1;
 const spare=.55*ternPrey.baitfish*Math.max(0,1-Math.max(0,stock('baitfish')-.02)/.35);
 if(!spare)return ternPrey;
 const diet={baitfish:ternPrey.baitfish-spare};
 let total=0;
 for(const id in ternPrey)if(id!=='baitfish'){
  const x=Math.max(0,stock(id)-.02);
  total+=diet[id]=ternPrey[id]*x/(x+.12);
 }
 if(!total)return ternPrey;
 for(const id in diet)if(id!=='baitfish')diet[id]=ternPrey[id]+spare*diet[id]/total;
 return diet;
}

// Turbidity shortens the searchable water column. Individual dives also
// check the actual moving surface, local chop and the depth of the target.
export const ternVisibility=(haze=0)=>1-.48*Math.min(1,Math.max(0,haze));
export function ternNestSupply(eco,key){
 const diet=ternDiet(eco,key);
 let supply=0;
 for(const id in diet){
  const x=Math.max(0,eco.foodAt(id,key)-.02);
  supply+=diet[id]*x/(x+.32);
 }
 return Math.min(1,supply*ternVisibility(eco.cycles.waterTurbidity)/.5);
}
