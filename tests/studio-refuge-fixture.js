import {Shelters} from '../src/asset-studio/animal-shelter.js';
import {bindBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {predatorAccess} from '../src/asset-studio/feeding-path.js';

// The same cut surfaces in the two geometry feeds. One is a crevice
// between rock faces. The other uses separate placed rigid colliders.
const faces=[[1,0,0,1],[-1,0,0,1],[0,1,0,1],[0,-1,0,1],[0,0,1,1],[0,0,-1,1]];
export function tunnel({width=.016,height=.016,angle=0,plug=false}={}){
 const c=Math.cos(angle),s=Math.sin(angle);
 const point=(x,y,z)=>({x:x*c-z*s,y,z:z*c+x*s});
 const natural=new Shelters(),built=new Shelters();
 const land={height:()=>0},bed={height:()=>0};
 natural.tile=built.tile=()=>[];
 const rocks=[],bodies=new Map();
 function slab(x,y,z,hx,hy,hz){
  const p=point(x,y,z);
  rocks.push({cx:p.x,cy:p.y,cz:p.z,ax:hx*c,ay:0,az:hx*s,bx:0,by:hy,bz:0,
   nx:-hz*s,ny:0,nz:hz*c,planes:faces});
  bodies.set(bodies.size,{colliders:[{
   translation:()=>p,rotation:()=>({x:0,y:-Math.sin(angle/2),z:0,w:Math.cos(angle/2)}),
   shape:{halfExtents:{x:hx,y:hy,z:hz}}
  }]});
 }
 for(const side of [-1,1])slab(.035,height/2,side*(width/2+.02),.035,height/2,.02);
 slab(.035,height+.018,0,.035,.018,width/2+.04);
 if(plug)slab(.003,height/2,0,.00015,height/2,width/2);
 natural.bind(land,-.1,new Map([['0,0:1',rocks]]));
 bindBarriers(bed,{bodies});
 built.bind(bed,-.1);
 return {natural,built,point};
}

export function trial({width=.008,height=.016,depth=.012,angle=0,plug=false,turn=0,
   juvenile=false,scale=1,stand=.04,lift=.05}={}){
 const {natural,built,point}=tunnel({width,height,angle,plug});
 const hunter={speciesId:'sanderling',len:.17,width:.0578,height:.0612,
  plumageAge:juvenile?10:Infinity,sizeScale:scale,...point(-stand,lift,0),yaw:angle+turn};
 const prey={...point(depth,.003,0),len:.004,width:.003,height:.006,
  refuge:{gap:height}};
 function check(geo){
  const trace={};
  const caught=predatorAccess(geo,hunter,prey,true,trace);
  return {caught,...trace};
 }
 return {hunter,prey,natural,built,rock:check(natural),placed:check(built)};
}
