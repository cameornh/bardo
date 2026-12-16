import {sandSupport} from '../sand-support.js';

// Biology consumes the same supported wet deposits as loose props. Transfer
// only resting particle data, never Rapier handles, render LOD or camera state.
export function updateMounds(sim){
 const st=sim.sandTerrain;
 if(!st)return;
 const id=sim.groundMaterial.id,known=st.shoreBed;
 const settled=sim.matter.capillary.islands.filter(i=>i.material.id===id&&i.bounds&&i.support&&
  i.packets.every(p=>p.resting&&!p.sphereHeld&&!p.held&&!p.group.grip));
 if(!settled.length&&!known)return;
 if(known&&known.islands.length===settled.length&&settled.every((island,k)=>{
  const stored=known.islands[k].packets;
  return stored.length===island.packets.length&&island.packets.every((p,j)=>{
   const a=stored[j],b=a.position;
   return p.position.x===b.x&&p.position.y===b.y&&p.position.z===b.z&&p.radius===a.radius&&
    Math.abs((p.shoreWet??p.group.surfaceMoisture??p.group.wet)-a.group.wet)<(p.shoreWet==null?.002:.025);
  });
 }))return;
 st.shoreBed={version:(known?.version??0)+1,id,islands:settled.map(i=>({
  cached:true,bounds:{...i.bounds},radius:i.radius,material:{id},
  packets:i.packets.map(p=>({radius:p.radius,position:{x:p.position.x,y:p.position.y,z:p.position.z},
   adhesion:p.adhesion,group:{wet:p.shoreWet??p.group.surfaceMoisture??p.group.wet}}))
 }))};
}

export function moundHeight(st,x,z,floor){
 const field=st?.shoreBed;
 if(!field?.islands.length)return floor;
 const hit=sandSupport(field.islands,x,z,floor,(u,v)=>st.height(u,v),Infinity,field.id);
 return hit?Math.max(floor,hit.height):floor;
}

// The display correction already used by feet is relative to the drawn
// ground triangles. Preserve that base and add the same wet surface here.
export function faunaContact(contact){
 const proxy=Object.create(contact);
 proxy.height=(x,z)=>moundHeight(contact.edits,x,z,contact.height(x,z));
 Object.defineProperty(proxy,'editVersion',{get:()=>(contact.editVersion??0)+(contact.edits?.shoreBed?.version??0)});
 return proxy;
}
