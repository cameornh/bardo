import {Vector3} from 'three';

// These animals are owned by their habitat sector, not by the resident
// roster. Never insert another copy into the food web to make one pickable.
export const groups=['callSites','duneSites','visitors','mackerel','squid'];
export const bodyLength=a=>a.len??(a.size==null ? .023 : a.speciesId ? 2*a.size : a.size);
export function animalMass(a){
 const l=bodyLength(a),snake=a.kind==='snakes';
 const width=a.width??(snake ? .027 : .3*l);
 // A bee's height field is the height of its flower above the sand.
 const height=a.kind?width:a.height??.3*l;
 return 600*l*width*height;
}
export function available(a){
 if(a.alive===false||a.carried||a.sessile)return false;
 if(a.kind)return !!a.present;
 if(a.len!=null)return a.emerged&&a.visibility>=.15;
 return a.state!=='consumed'&&a.state!=='dried'&&a.visibility*(a.presence??(a.speciesId==='brief-squid'?0:1))>=.15;
}

export function collectHand(sim,point,radius,hand,aimed){
 function contact(a,key){
  if(!available(a))return;
  const x=a.x-point.x,y=a.y-point.y,z=a.z-point.z;
  // The aimed skin sample is already inside the sphere. A wing tip or tail
  // can be well outside the torso, but should not inflate nearby grabs.
  const extent=a.kind?Math.min(.05,bodyLength(a)*.6):.5*Math.max(bodyLength(a),a.width??0);
  if(a!==aimed&&x*x+y*y+z*z>(radius+extent)**2)return;
  // A broad grip on the roof must leave the hidden floor occupant.
  // A direct pick through the entrance is still a normal animal grab.
  if(a.refuge?.gap!=null&&a!==aimed&&(a.refuge.door||point.y>a.y+.5*(a.height??.008)*(a.sizeScale??1)))return;
  a.carried=true;
  hand.push({animal:a,offset:new Vector3(x,y,z),mass:animalMass(a),sector:key});
 }
 for(const a of sim.agents)contact(a,a.sectorKey);
 for(const [key,rec] of sim.sectorRecords)for(const group of groups){
  const list=rec[group];if(!list)continue;
  for(const a of list)contact(a,key);
 }
}
