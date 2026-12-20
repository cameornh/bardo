import {charFibres,fuelState} from './fibre-heat.js';
import {Color,Vector3} from 'three';
import {REED_TILE} from '../wetland.js';
import {contactStroke,scoreCut} from './cutting.js';

// Leaf ribbons have one physical connection, at the sheath. Transfer the
// bent shape to the loose stock journal before hiding that connection.
export function appendBlade(tile,blade){
 const {x,y,z,r,mass,materialId,rows}=blade;
 const g={id:tile.groups.length,x,z,r,baseH:y,mass,blade:true,fixed:false,
  indices:[],itemIndices:[tile.items.length]};
 tile.groups.push(g);
 tile.items.push({x,y,z,r,anchor:g,materialId,label:'Cut leaf'});
 for(const row of rows){
  g.indices.push(tile.ellipsoids.length);
  tile.ellipsoids.push({...row,anchor:g});
 }
 if(blade.fuel<1)charFibres(tile,g,blade.fuel,blade.charFuel??0);
 return g;
}

export function hideBlade(h){
 h.severed=h.hidden=true;
 const f=h.owner.field;
 const site=f.sites.find(s=>s.mark===h.mark.id);
 if(!site)return;
 f.sites=f.sites.filter(s=>s!==site);
 f.pairs=f.pairs.filter(([a,b])=>a!==site&&b!==site);
 return site;
}

export function cutBlade(sim,sweeps,record,p,reach){
 const shore=sim.shore;
 if(!shore?.props)return false;
 for(const h of sim.paintedHinges.parts.get(record.sawn?.root.key??record.key)??[]){
  if(record.sawn&&h.owner!==record)continue;
  const m=h.mark;
  if(h.hidden||m.kind!=='ribbon')continue;
  const root=new Vector3(...m.root),matrix=record.matrix,length=m.length*record.scale.x;
  if(root.clone().applyMatrix4(matrix).distanceToSquared(p)>(reach+1.6*length)**2)continue;
  const axis=new Vector3(...m.axis),up=new Vector3(...m.up),side=axis.clone().cross(up).normalize();
  axis.applyAxisAngle(side,h.angle);up.applyAxisAngle(side,h.angle);
  const at=t=>root.clone().addScaledVector(axis,t*m.length).addScaledVector(up,.48*m.length*m.curl*t*t).applyMatrix4(matrix);
  const points=[0,.25,.5,.75,1].map(at),width=m.width*length;
  const mat=sim.materialWorld.palette.get(m.materialId);
  const thickness=.001;
  let cut=false;
  for(let i=0;i<4;i++){
   const a=points[i],b=points[i+1],hit=contactStroke(sweeps,a,b,width*.75);
   if(!hit)continue;
   hit.u=(i+.5)*length/4;
   cut=scoreCut(hit,h,b.clone().sub(a).normalize(),Math.sqrt(width*thickness/Math.PI),mat);
   break;
  }
  if(!cut)continue;
  const {props,land}=shore,{x,y,z}=points[2];
  const key=Math.floor(x/REED_TILE)+','+Math.floor(z/REED_TILE);
  const tile=props._loadTile(key,land,sim.sandTerrain);
  const site=hideBlade(h);
  const color=new Color(mat.color),rows=[];
  side.transformDirection(matrix);
  for(let i=0;i<4;i++){
   const c=points[i].clone().lerp(points[i+1],.5);
   const a=points[i+1].clone().sub(points[i]).multiplyScalar(.66);
   const b=side.clone().multiplyScalar(width*(i===3 ? .45 : .82));
   const n=a.clone().cross(b).normalize().multiplyScalar(thickness);
   rows.push({cx:c.x,cy:c.y,cz:c.z,ax:a.x,ay:a.y,az:a.z,bx:b.x,by:b.y,bz:b.z,nx:n.x,ny:n.y,nz:n.z,
    boundR:a.length()+width,r:color.r,g:color.g,b:color.b,rough:mat.roughness??.78,maxRange:35});
  }
  const mass=site?.mass??(width*length*thickness*mat.density);
  const blade={x,y,z,r:length*.65,mass,materialId:m.materialId,rows,
   fuel:mat.fuelEnergy>0?site?.fuel:undefined,charFuel:site?.charFuel};
  const journal=props.cuts.get(key)??[];
  journal.push({blade});props.cuts.set(key,journal);
  const st=props._activateGroup(key,tile,appendBlade(tile,blade));
  const world=sim.materialWorld;
  if(site&&world.fire&&mat.fuelEnergy>0){
   const loose=world.liquids?.target(sim,{propGroup:st.g,point:points[2]});
   if(loose){
    Object.assign(loose,fuelState(site));
    if(loose.treatment){
     st.g.treatment=loose.treatment;
     loose.treatment.carried=loose.treatment.binder; // already in site.mass
    }
    if(world.probe===site)world.probe=loose;
   }
  }
  const velocity=record.body.linvel();
  st.vx=velocity.x;st.vy=velocity.y;st.vz=velocity.z;st.sleeping=false;
  props.signature=undefined;
  return true;
 }
 return false;
}
