import {CELL as step,key} from './hydraulic-grid.js';
import {CELL} from '../ground-tools.js';
import {bedKey} from '../material-bed.js';

// Bed load only, in the finite region around submerged obstacles. Estimate
// effective grain diameter from the same porosity and intrinsic permeability
// used by bearing. The bulk flux per metre of wet face is proportional to
// excess Shields stress to the 3/2 power. No suspended offshore reservoir.
export function bedLoad(law,speed,depth){
 const {grain,fluidDensity,gravity,n,permeability}=law;
 const g=gravity*(grain/fluidDensity-1);
 if(depth<=0||g<=0)return 0;
 const d=Math.sqrt(180*permeability*(1-n)**2/n**3);
 if(depth<=d)return 0;
 const friction=.4/Math.log(1+12*depth/d);
 const excess=(speed*friction)**2/(g*d)-.047;
 return excess>0?8*Math.sqrt(g*d**3)*excess**1.5/(1-n):0;
}

// Integrate over the oscillation before touching the coarser editable
// height field. Equal and opposite transfers between basis functions
// conserve volume even where currents turn, stop or reverse. The bed
// dissipates slip work. This dilute limit neglects feedback on water drag.
export function moveBed(shore,dt){
 const cells=shore.pools.screenCells,bed=shore.sim.sandTerrain;
 if(!shore.soil||!cells?.length||!bed?.change)return;
 const {law}=shore.soil;
 const changes=new Map();
 shore.bedTime=(shore.bedTime??0)+dt;
 const commit=shore.bedTime>=.75;
 if(commit)shore.bedTime=0;
 for(const c of cells){
  if(c.wall||c.rock>=c.bed)continue;
  const speed=Math.hypot(c.vx,c.vz);
  if(speed>.015&&c.d>.003){
   const q=Math.min(bedLoad(law,speed,c.d),.002*c.d*speed);
   if(q){
    const scale=q*dt*step*c.skirt/speed;
    c.loadX=(c.loadX??0)+c.vx*scale;
    c.loadZ=(c.loadZ??0)+c.vz*scale;
   }
  }
  if(!commit||!(c.loadX||c.loadZ))continue;
  const x=c.loadX,z=c.loadZ;
  c.loadX=c.loadZ=0;
  const i=Math.round(c.x/CELL),j=Math.round(c.z/CELL);
  if(bed.holding(bedKey(i,j)))continue;
  const shift=(di,dj,volume)=>{
   if(!volume)return;
   const b=shore.pools.cells.get(key(c.x/step+di,c.z/step+dj));
   if(!b||b.wall||b.rock>=b.bed||bed.holding(bedKey(i+di,j+dj)))return;
   const slope=(b.bed-c.bed)/step;
   // Project the hop from the fluid grid to the sand lattice. Keep
   // its first moment and stop transport up a face steeper than repose.
   const amount=volume*step/(CELL**3)*Math.max(0,Math.min(2,1-slope/Math.max(.05,law.mu)));
   if(!amount)return;
   const add=(u,v,dh)=>{
    const id=bedKey(u,v);
    let point=changes.get(id);
    if(!point)changes.set(id,point={u,v,h:0});
    point.h+=dh;
   };
   add(i,j,-amount);add(i+di,j+dj,amount);
  };
  shift(Math.sign(x),0,Math.abs(x));shift(0,Math.sign(z),Math.abs(z));
 }
 for(const {u,v,h} of changes.values())bed.change(u,v,h);
}
