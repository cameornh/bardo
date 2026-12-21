// Re-test each pair after drying. A wet pair has no cured shear strength.
// Each fresh bath keeps the material it removed. Nothing replenishes the
// binder or charges damage simply because a load cycle has elapsed.
import {sample,bath,immerse,dry,gels} from './studio-coatings.js';
import {fibreShear,shearCapacity} from '../src/asset-studio/surface-film.js';

export function washStudy({rinses=8,seconds=15,load=10,area=.0001,oneSide=false,profile=gels['shell-glue']}={}){
 const fibres=[sample(),sample()];
 for(const fibre of fibres){
  immerse(fibre,bath(profile),50);
  dry(fibre,1800);
 }
 const capacity=()=>shearCapacity(area,...fibres.map(f=>fibreShear(f.treatment)));
 const remaining=()=>fibres.reduce((m,s)=>m+s.treatment.binder,0);
 const initial=remaining(),data=[];
 let removed=0;
 for(let rinse=0;rinse<=rinses;rinse++){
  let wet=null;
  if(rinse&&seconds){
   for(const f of oneSide?[fibres[0]]:fibres){
    const water=bath({},.35,295);
    immerse(f,water,seconds);
    removed+=water.solutes.binder;
   }
   wet=capacity();
  }
  if(rinse)for(const f of fibres)dry(f,1800);
  const dryLimit=capacity();
  data.push({rinse,wet,dryLimit,remaining:remaining(),removed,balance:initial-removed-remaining()});
 }
 const firstBelow=data.find(row=>row.dryLimit<load)?.rinse??null;
 return {data,firstBelow};
}
