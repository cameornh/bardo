import {Quaternion,Vector3} from 'three';
import {DX,DT,sample,clamp,random,stamp,scoop,makeRocks} from './model.js';
import {seedDebris,moveDebris} from './debris.js';
import {PackedSand} from './packed.js';
import {weather} from './weathering.js';
import {bond} from './deposition.js';
import {lift,carry,release} from './handful.js';

export class Hands {
 constructor(f){
  this.f=f;this.packed=new PackedSand(f);this.stockWater=0;this.rocks=makeRocks();this.debris=seedDebris(f);this.stepIndex=0;this.rng=random(615);
  this.grip=null;this.grains=[];this.stock=0;this.damp=0;this.drag=null;
  for(const r of this.rocks)this.support(r);
 }
 grab(x,z,r){
  if(!this.grip)this.grip=lift(this.f,x,z,r,this.rng);
  return this.grip;
 }
 drop(){release(this);}
 liquidTotal(){
  let water=this.stockWater+this.packed.liquid+(this.grip?.liquid??0);
  for(const g of this.grains)water+=g.liquid??0;
  for(const r of this.rocks)for(const c of r.coats)water+=c.liquid;
  return water;
 }
 support(r,distance=0){
  const f=this.f;
  // Seat the stone on the highest contact under its curved underside.
  // A narrow cut should not swallow a boulder, even when centred on it.
  let seat=sample(f,f.soil,r.x,r.z),surface=seat+sample(f,f.water,r.x,r.z);
  for(let i=0;i<8;i++){
   const a=Math.PI*i/4,x=r.x+Math.cos(a)*r.r*.62,z=r.z+Math.sin(a)*r.r*.62;
   seat=Math.max(seat,sample(f,f.soil,x,z)-r.r*.17);
   const u=r.x+(x-r.x)*1.68,v=r.z+(z-r.z)*1.68;
   const h=sample(f,f.water,u,v);
   if(h>.001)surface=Math.max(surface,sample(f,f.soil,u,v)+h);
  }
  const base=seat+r.r*.52;
  r.y=Math.min(r.y===undefined?base:r.y+distance*.96,base);
  const cover=Math.max(0,seat-(r.y+.23*r.r));
  r.exposure=clamp(1-cover/(r.r*.62));
  r.hydraulicRadius=r.r*Math.sqrt(r.exposure);
  r.depth=Math.max(0,surface-seat);
  r.wet=Math.max(r.wet*.9995,clamp(r.depth/r.r*2));
 }
 basin(){
  this.last=null;
  this.cut(-.52,1.28,.145);this.cut(-.24,1.19,.145);this.cut(.16,1.29,.145);
  this.last=null;
 }
 // Optional example, built with exactly the same stock and support rules
 // as clicking Pack sand on the beach.
 arch(){
  const x=.21,z=1.92,base=sample(this.f,this.f.soil,x,z);
  for(const sign of [-1,1]){
   for(const [offset,height] of [[.2,.02],[.2,.11],[.175,.2],[.12,.275],[.05,.31]]){
    this.packed.build(this,x+sign*offset,base+height,z,.09);
   }
  }
 }
 // A stroke is a sequence of overlapping volumes, with spacing independent
 // of input event rate. A second press in the same location deepens the cut.
 dig(x,z,r,continuing=false){
  const f=this.f;
  if(Math.abs(x)>f.w/2-r||Math.abs(z)>f.d/2-r)return;
  const vol=continuing?-stamp(f,x,z,r,-.31*r**3):scoop(f,x,z,r);
  if(vol<=0)return;
  const wet=Math.max(clamp(sample(f,f.soil,x,z,1)/.024),clamp(sample(f,f.water,x,z)/.012));
  // Debit local pore water for the dig stock just as for a carried scoop.
  const u=x/DX+f.nx/2,v=z/DX+f.nz/2;
  for(let j=Math.floor(v-r/DX);j<v+r/DX;j++)for(let i=Math.floor(u-r/DX);i<u+r/DX;i++){
   const p=j*f.nx+i,depth=Math.sqrt(Math.max(0,r*r-DX*DX*((i+.5-u)**2+(j+.5-v)**2)));
   const pore=Math.min(Math.max(0,f.soil[4*p+1]+f.moisture[p]),depth*wet*(continuing ? .044:.30));
   if(pore){f.moisture[p]-=pore;this.stockWater+=pore*DX*DX;f.moistureDirty=true;}
  }
  this.damp=(this.damp*this.stock+vol*wet)/(this.stock+vol);
  this.stock+=vol;
 }
 cut(x,z,r){
  if(!this.last){this.dig(x,z,r);this.last={x,z};return;}
  const p=this.last,span=Math.hypot(x-p.x,z-p.z),step=.26*r;
  for(let t=step;t<=span;t+=step){
   this.last={x:p.x+(x-p.x)*t/span,z:p.z+(z-p.z)*t/span};
   this.dig(this.last.x,this.last.z,r,true);
  }
 }
 // The example channel is cut by the same hand as a freehand stroke.
 outlet(){
  this.last=null;
  this.cut(-.31,-.56,.18);
  this.cut(-.36,.62,.18);
  this.cut(-.27,1.17,.18);
  this.last=null;
 }
 pour(x,z,r){
  const f=this.f;
  if(this.stock<1e-10||Math.abs(x)>f.w/2-.5||Math.abs(z)>f.d/2-.5)return;
  const rock=this.hit(x,z),bed=sample(f,f.soil,x,z);
  const y=Math.max(rock?rock.y+rock.r:bed,this.pouring?.height??bed)+.38;
  const amount=Math.min(this.stock,DT*Math.max(.003,1.4*r**3));
  const liquid=this.stockWater*amount/this.stock;
  this.stockWater-=liquid;this.stock-=amount;
  const n=this.damp>.65?5:10;
  for(let k=0;k<n;k++){
   const a=this.rng()*Math.PI*2,d=(.034+r*.32)*Math.sqrt(this.rng()),v=(.22-.14*this.damp)*this.rng();
   this.grains.push({x:x+d*Math.cos(a),y:y+this.rng()*.065,z:z+d*Math.sin(a),spin:a,
    vx:v*Math.cos(a),vz:v*Math.sin(a),vy:-this.rng()*.28,amount:amount/n,liquid:liquid/n,wet:this.damp});
  }
 }
 hit(x,z){
  return this.rocks.find(r=>r.exposure>.005&&Math.hypot(x-r.x,z-r.z)<r.r*.98);
 }
 land(g){
  const f=this.f;
  g.x=clamp(g.x,-f.w/2+.05,f.w/2-.05);g.z=clamp(g.z,-f.d/2+.05,f.d/2-.05);
  // A shallow impact skids along the bed. Saturated or submerged grains
  // lose their horizontal momentum much sooner than dry grains.
  const slide=.056*(1-.81*g.wet)/(1+sample(f,f.water,g.x,g.z)*30);
  const x=clamp(g.x+g.vx*slide,-f.w/2+.05,f.w/2-.05);
  const z=clamp(g.z+g.vz*slide,-f.d/2+.05,f.d/2-.05);
  stamp(f,x,z,Math.max(.048,Math.cbrt(g.amount)*(1.72-.55*g.wet)),g.amount,g.liquid);
 }
 // The first crossing launches a pressure pulse plus a directional wake.
 // Splat into adjacent cells to avoid nearest-cell jumps. The solver turns
 // this into paired face discharges, so splashing creates no new water.
 splash(g){
  const f=this.f;
  const x=g.x/DX+f.nx/2-.5,z=g.z/DX+f.nz/2-.5;
  const i=Math.floor(x),j=Math.floor(z);
  for(let b=j;b<=j+1;b++)for(let a=i;a<=i+1;a++){
   if(a<0||a>=f.nx||b<0||b>=f.nz)continue;
   const k=4*(b*f.nx+a),w=(1-Math.abs(x-a))*(1-Math.abs(z-b))*g.amount/(DX*DX);
   f.impact[k]+=.24*w*g.vx;f.impact[k+1]+=.24*w*g.vz;
   f.impact[k+2]+=.31*w*Math.max(0,-g.vy);
  }
  f.impactDirty=true;
 }
 fall(g){
  g.vy-=9.81*DT;g.x+=g.vx*DT;g.y+=g.vy*DT;g.z+=g.vz*DT;
  if(this.packed.cells.size){
   const c=this.packed.at(g.x,g.y,g.z)??this.packed.at(g.x,g.y-g.vy*DT*.5,g.z);
   if(c){
    if(g.batch?.intact)bond(this,g,c.y+DX*.5);
    if(g.spent)return true;
    // Loose parcels slide off the occupied face and rejoin the bed.
    g.y=c.y+DX*.51;g.vy=.06;
    g.vx=.77*Math.cos(g.spin);g.vz=.77*Math.sin(g.spin);
    return false;
   }
  }
  const r=this.hit(g.x,g.z);
  if(r&&g.skip!==r){
   const a=(g.x-r.x)/r.r,b=(g.z-r.z)/r.r,up=Math.sqrt(1-a*a-b*b);
   if(g.y<=r.y+.83*r.r*up){
    if(g.batch)g.batch.intact=false;
    const n=new Vector3(a,up,b).applyQuaternion(new Quaternion().fromArray(r.rotation).invert());
    const retained=Math.min(Math.max(0,r.r*r.r*.018-r.load),g.amount*clamp((up-.33)*(.86+.65*g.wet)));
    if(retained>0){
     let site=r.coats.find(c=>c.n.dot(n)>.955);
     if(!site&&r.coats.length<24){site={n,amount:0,liquid:0,wet:g.wet};r.coats.push(site);}
     if(site){
      const pore=(g.liquid??0)*retained/g.amount;
      site.wet=(site.wet*site.amount+g.wet*retained)/(site.amount+retained);
      site.liquid+=pore;g.liquid=(g.liquid??0)-pore;
      site.amount+=retained;r.load+=retained;g.amount-=retained;
     }
    }
    if(g.amount<1e-12)return true;
    const az=Math.atan2(b,a);
    g.skip=r;g.vx=1.25*Math.cos(az);g.vz=1.25*Math.sin(az);g.vy=.12;
   }
  }
  const f=this.f,bed=sample(f,f.soil,g.x,g.z),depth=sample(f,f.water,g.x,g.z);
  if(g.y<bed+depth&&depth>.001){
   if(!g.submerged){this.splash(g);g.submerged=true;}
   // Settling grains pick up local current as they descend.
   g.vy*=.88;
   g.vx+=.07*(sample(f,f.water,g.x,g.z,1)/depth-g.vx);
   g.vz+=.07*(sample(f,f.water,g.x,g.z,2)/depth-g.vz);
  }
  if(g.y<=bed&&g.batch?.intact){
   bond(this,g,bed);
   if(g.spent)return true;
  }
  // A low, glancing dry throw saltates before friction arrests it.
  if(g.y<=bed&&depth<.001&&!g.bounced&&Math.hypot(g.vx,g.vz)>.72+1.5*g.wet){
   g.bounced=true;g.y=bed+.001;
   const loss=.55-.36*g.wet;
   g.vx*=loss;g.vz*=loss;g.vy=Math.min(.73,Math.abs(g.vy)*.16)*(1-.82*g.wet);
   return false;
  }
  if(g.y<=bed||g.y<-2){this.land(g);return true;}
  return false;
 }
 roll(r){
  const f=this.f,drag=this.drag?.r===r?this.drag:null;
  const m=2400*3.1*r.r**3,step=DT;
  if(drag){
   const dx=drag.x-r.x,dz=drag.z-r.z;
   const ax=55*dx-9*r.vx,az=55*dz-9*r.vz;
   const gain=r.exposure*Math.min(1,825/(Math.max(1e-5,Math.hypot(ax,az))*m));
   r.vx+=ax*gain*step;r.vz+=az*gain*step;
  }
  // A moving stone sweeps a furrow. Split displaced stock between the lip
  // in the direction of motion and two ridges at the sides of the contact.
  const resistance=drag?(drag.press ? 0.962:.993):Math.max(0,1-.035/Math.max(.001,Math.hypot(r.vx,r.vz)));
  r.vx*=resistance;r.vz*=resistance;
  const margin=r.r*1.85+.12;
  let x=clamp(r.x+r.vx*step,margin-f.w/2,f.w/2-margin),z=clamp(r.z+r.vz*step,margin-f.d/2,f.d/2-margin);
  for(const other of this.rocks)if(r!==other){
   const dx=x-other.x,dz=z-other.z,d=Math.hypot(dx,dz),gap=r.r+other.r;
   if(d<gap&&d>.0001){
    x+=dx*(gap-d)/d;z+=dz*(gap-d)/d;
    const impulse=Math.min(0,(r.vx-other.vx)*dx/d+(r.vz-other.vz)*dz/d);
    const fraction=r.r**3/(r.r**3+other.r**3);
    r.vx-=impulse*(1-fraction)*dx/d;r.vz-=impulse*(1-fraction)*dz/d;
    other.vx+=impulse*fraction*dx/d;other.vz+=impulse*fraction*dz/d;
   }
  }
  const distance=Math.hypot(x-r.x,z-r.z),rot=new Quaternion().fromArray(r.rotation);
  if(distance>.000001){
   const a=(x-r.x)/distance,b=(z-r.z)/distance;
   const w=r.r*.57,n=Math.ceil(distance/(DX*.5));
   const volume=distance*r.r**2*(drag?.press ? 0.21:.115)*(.85+.15*clamp(Math.hypot(r.vx,r.vz)))/n;
   for(let j=1;j<=n;j++){
    const u=r.x+a*distance*j/n,v=r.z+b*distance*j/n;
    stamp(f,u,v,w,-volume);
    for(const side of [-1,1])stamp(f,u-b*side*w,v+a*side*w,w*.57,volume*.38);
    stamp(f,u+a*w,v+b*w,w*.85,volume*.24);
   }
   rot.premultiply(new Quaternion().setFromAxisAngle(new Vector3(b,0,-a),distance/r.r)).normalize().toArray(r.rotation);
   r.x=x;r.z=z;
  }
  this.support(r,distance);
  for(let i=r.coats.length-1;i>=0;i--){
   const c=r.coats[i],n=c.n.clone().applyQuaternion(rot);
   if(n.y>.59-.36*c.wet&&r.depth<r.r*(.52+.8*n.y))continue;
   const amount=c.amount*.12+(c.amount<1e-6?c.amount*.88:0);
   const liquid=c.liquid*amount/c.amount;
   c.liquid-=liquid;c.amount-=amount;r.load-=amount;
   this.grains.push({x:r.x+n.x*r.r,y:r.y+r.r*n.y,z:r.z+n.z*r.r,spin:this.rng()*6.28,vx:n.x,vy:0,vz:n.z,skip:r,amount,liquid,wet:c.wet});
   if(c.amount<1e-12)r.coats.splice(i,1);
  }
 }
 step(refresh){
  for(const r of this.rocks)this.roll(r);
  if(++this.stepIndex%6===0){
   moveDebris(this,DT*6);
   if(this.packed.cells.size&&this.stepIndex%18===0)weather(this.packed,18*DT,refresh);
   this.packed.support(this,this.stepIndex%18===0?18*DT:0);
  }
  if(this.grip)carry(this);
  if(this.pouring)this.pour(this.pouring.x,this.pouring.z,this.pouring.radius);
  for(let i=this.grains.length-1;i>=0;i--)if(!this.grains[i].spent&&this.fall(this.grains[i]))this.grains[i].spent=true;
  if(this.grains.length)this.grains=this.grains.filter(g=>!g.spent);
 }
 total(){
  return this.packed.volume+(this.grip?.volume??0)+this.stock+this.grains.reduce((s,g)=>s+g.amount,0)+this.rocks.reduce((s,r)=>s+r.load,0);
 }
}
