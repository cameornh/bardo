import {apronWidth,bedKernel,packetKernel,SAND_ISO} from './damp-sand-union.js';

// Contact stress over a partial footprint, limited by the size of the
// supporting mound. Material adhesion adds to moisture-driven capillarity.
export function sandGrip(contact,radius,mass,roughness=.65){
 const area=Math.PI*Math.min(radius,contact.radius)**2;
 const pressure=contact.wet*(450*contact.adhesion+Math.min(2000,contact.bond));
 const ratio=pressure*area*(.08+.92*roughness)/(9.81*Math.max(.001,mass));
 return 1-Math.exp(-ratio);
}

// Find the upper crossing of each independent island, never merging across
// an air gap. No camera, mesh resolution or graphics readback is involved.
export function sandSupport(islands,x,z,bed,heightAt,ceiling,groundId){
 let best=null;
 for(const island of islands){
  if(island.cached){
   const b=island.bounds,d=3.23*island.radius;
   if(x<b.x0-d||x>b.x1+d||z<b.z0-d||z>b.z1+d)continue;
  }
  let column;
  let top=-Infinity,base=Infinity,step=Infinity,apron=0;
  for(const p of island.packets){
   if(p.held||p.sphereHeld||p.group.grip)continue;
   const dx=x-p.position.x,dz=z-p.position.z,r=p.radius,d2=dx*dx+dz*dz;
   if(d2>10.4*r*r)continue;
   const wet=p.shoreWet??p.group.surfaceMoisture??p.group.wet;
   const {width,gain}=packetKernel(wet),s2=(r*width)**2,y=p.position.y;
   if(island.material.id===groundId&&wet>0){
    apron=Math.max(apron,apronWidth(r,wet,y-heightAt(p.position.x,p.position.z),Math.sqrt(d2)));
   }
   if(d2>=3.24*s2)continue;
   const extent=Math.sqrt(3.24*s2-d2);
   top=Math.max(top,y+extent);base=Math.min(base,y-extent);step=Math.min(step,.35*r);
   (column??=[]).push({p,dx,dz,y,wet,s2,gain,d2});
  }
  const floor=Math.max(best?.height??bed,base);
  if(!column||top<=floor||floor>ceiling)continue;
  function density(h){
   let sum=apron?SAND_ISO*bedKernel((h-bed)/apron+.026):0;
   for(const a of column){
    const d=(a.d2+(h-a.y)**2)/a.s2;
    if(d<3.24)sum+=a.gain*(Math.exp(-1.5*d)-.00775);
   }
   return sum;
  }
  // Start in air. A prop below an overhang must not teleport to its roof.
  let hi=Math.min(top,ceiling);
  if(density(hi)>=SAND_ISO)continue;
  while(hi>floor){
   let lo=Math.max(floor,hi-step);
   if(density(lo)<SAND_ISO){hi=lo;continue;}
   for(let j=0;j<10;j++){
    const mid=(lo+hi)/2;
    if(density(mid)<SAND_ISO)hi=mid;else lo=mid;
   }
   let gx=0,gy=0,gz=0,sum=0,wet=0,adhesion=0,radius=0;
   for(const a of column){
    const d=(a.d2+(hi-a.y)**2)/a.s2;
    if(d>=3.24)continue;
    const w=a.gain*Math.exp(-1.5*d),k=w/a.s2;
    gx+=k*a.dx;gy+=k*(hi-a.y);gz+=k*a.dz;
    sum+=w;wet+=w*a.wet;adhesion+=w*a.p.adhesion;radius+=w*a.p.radius;
   }
   if(!sum)break;
   if(apron)gy+=SAND_ISO*4/9/apron*Math.max(0,Math.min(1,2*(.974-(hi-bed)/apron)));
   const denom=Math.max(gy,Math.hypot(gx,gz)/4,1e-8);
   best={height:hi,hx:-gx/denom,hz:-gz/denom,wet:wet/sum,adhesion:adhesion/sum,
    radius:radius/sum,bond:island.material.adhesion??0};
   break;
  }
 }
 return best;
}
