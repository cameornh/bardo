import {coastalAirColumn,cloudTransmission,makeCloudNoise} from './coastal-air.js';

// Camera-local receiver grid in metres. Reuse overlapping terrain samples
// when scrolling. Sand displacement and water follow the simulation clock.
export function plantEnvironment(land){
 const data=new Float32Array(129*129*4),noise=makeCloudNoise(land.seed);
 const clouds=new Float32Array(18*18);
 let bed=new Float32Array(129*129),spare=bed.slice(),lastTime,dx=0,dz=0;
 return {data,grid:null,seaLevel:0,
  update(sim,camera,sun,weather,atmosphere){
   const x0=Math.floor(camera.position.x)-64,z0=Math.floor(camera.position.z)-64;
   const sea=sim.pondSea,terrain=sim.sandTerrain;
   const ox=x0-(this.grid?.[0]??Infinity),oz=z0-(this.grid?.[1]??Infinity);
   if(ox||oz){
    for(let j=0;j<=128;j++)for(let i=0;i<=128;i++){
     const a=i+ox,b=j+oz;
     spare[j*129+i]=a>=0&&b>=0&&a<=128&&b<=128?bed[b*129+a]:land.height(x0+i,z0+j);
    }
    [bed,spare]=[spare,bed];
   }
   this.grid=[x0,z0,1];this.seaLevel=sea.seaLevel;
   const norm=Math.hypot(...sun),dir=sun.map(v=>v/norm);
   const active=weather?.mode==='steady'?null:weather,speed=active?.windSpeed??sim.wind.speed;
   const col=coastalAirColumn(atmosphere?.climate??land.climate,atmosphere?.solar.sunDirection[1]??dir[1],speed,weather,atmosphere?.season?.waterTempC);
   const angle=sim.wind.heading*Math.PI/180,dt=sim.time-(lastTime??0);
   dx+=dt*(active?.wx??Math.cos(angle)*speed);
   dz+=dt*(active?.wz??Math.sin(angle)*speed);
   lastTime=sim.time;
   // Anchor the low-frequency shadow lattice in world space.
   const u=x0&7,v=z0&7;
   for(let j=0;j<18;j++)for(let i=0;i<18;i++)
    clouds[j*18+i]=cloudTransmission(noise,col,(x0-u+8*i-dx)*.001,(z0-v+8*j-dz)*.001,dir);
   for(let j=0;j<=128;j++)for(let i=0;i<=128;i++){
    const k=4*(j*129+i),x=x0+i,z=z0+j;
    const h=((j+v)>>3)*18+((i+u)>>3),fx=((i+u)&7)/8,fz=((j+v)&7)/8;
    data[k+2]=(1-fz)*((1-fx)*clouds[h]+fx*clouds[h+1])+fz*((1-fx)*clouds[h+18]+fx*clouds[h+19]);
    data[k+1]=bed[k/4]+sim.sand.driftHeight(x,z)+terrain.offset(x,z);
    data[k]=sea.height(x,z);
   }
   return this;
  }
 };
}
