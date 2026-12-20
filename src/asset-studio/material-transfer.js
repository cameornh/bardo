// Combine active inventories before solving phase equilibrium. Enthalpy
// and fuel are specific quantities. Water and surface film are masses.
// A phase fraction is never a conserved quantity in a transfer.
import {addShare,dissolved,soluteKeys} from './surface-film.js';
import {activeMass,phaseState,surfaceState} from './material-reactions.js';

export function emptyInventory(material,key,position,area){
 const s=surfaceState(material,key,position,area);
 s.mass=s.water=s.bulkWater=0;
 return s;
}

export function mixInventory(dest,source,kg){
 const prior=dest.mass*(1-dest.lost),total=prior+kg;
 if(!(kg>0))return;
 const fraction=kg/activeMass(source);
 for(const name of ['h','fuel','trapped','charFuel']){
  if(name==='charFuel'&&!dest[name]&&!source[name])continue;
  dest[name]=(prior*(dest[name]??0)+kg*(source[name]??0))/total;
 }
 if(source.solutes||dest.solutes||soluteKeys.some(k=>source.material[k]||dest.material[k])){
  addShare(dissolved(dest),dissolved(source),fraction);
 }
 dest.water+=source.water*fraction;
 dest.bulkWater+=source.bulkWater*fraction;
 dest.mass=total;dest.lost=0;
}

export function withdraw(source,kg){
 const prior=activeMass(source),remaining=Math.max(0,1-kg/prior);
 source.mass=prior*remaining;source.lost=0;
 if(source.solutes)addShare(source.solutes,source.solutes,remaining-1);
 source.water*=remaining;source.bulkWater*=remaining;
}

// Called after both the withdrawal and the receipt. Query the actual
// receiving volume, even if it is on the opposite side of a wall.
export function equilibrate(sim,sites,liquid){
 const liquids=liquid&&sim?.materialWorld?.liquids;
 if(!liquids){
  for(const s of sites)Object.assign(s,phaseState(s.material,s.h,s.boilK));
  return;
 }
 for(const s of sites)if(s.deposit){
  const p=s.position;
  p.y=sim.matter.groundHeight(sim,p.x,p.z)+s.deposit.h;
 }
 liquids.pressureSolver.transfer(sim,liquids,sites);
}
