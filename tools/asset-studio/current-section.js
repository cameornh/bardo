import {CurrentGrid} from '../../src/asset-studio/current-grid.js';

// A section through an extruded cylinder. U = dx = 1. One weak transverse
// disturbance at time zero, then a steady inlet. No forcing at the probe.
export function cylinder(D,Re,obstacle){
 const N=16*D,M=7*D,dt=.27,cx=4*D,cz=M/2;
 const g=new CurrentGrid(N,1,M,1,{density:1,viscosity:D/Re},{mixing:false,open:[true,false,false]});
 g.configure((x,y,z)=>obstacle&&Math.hypot(x+.5-cx,z+.5-cz)<D/2,[1,0,0]);
 const [u,,w]=g.v;
 for(const k of g.faces[2]){
  const x=k%(N+2)-.5,z=Math.floor(k/g.stride[2]);
  w[k]=.002*Math.exp(-((x-2*D)**2+(z-cz)**2)/(.3*D*D));
 }
 g.project(450);g.p.fill(0);
 const probe=g.index(6*D,0,M/2-1),crossings=[];
 let before=0,power=0,count=0,error=0,steps=0,n=0,t=0;
 return {g,N,M,D,
  get t(){return t;},
  get measured(){return w[probe];},
  advance(){
   steps+=g.advance(dt,n<10?50:9);
   t=dt*++n/D;
   if(t>48){
    if(before<0&&w[probe]>=0)crossings.push(t);
    power+=w[probe]**2;count++;
    let r=0;
    for(const k of g.cells)r+=(u[k]-u[k-1]+w[k]-w[k-g.stride[2]])**2;
    error=Math.max(error,Math.sqrt(r/g.cells.length));
   }
   before=w[probe];
  },
  stats(){
   const rms=Math.sqrt(power/Math.max(1,count));
   const st=rms>.001&&crossings.length>=3?(crossings.length-1)/(crossings.at(-1)-crossings[0]):null;
   return {Re,obstacle,rms,st,error,steps};
  }
 };
}
