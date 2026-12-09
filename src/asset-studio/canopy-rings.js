import {HORIZON_TILE} from './coastal-lod.js';

// Fixed world lattices. A coarser sample covers a wider patch of ground,
// while plant height and the elevation of its roots stay in world metres.
export const canopyRings=[
 {stride:1,from:190,to:310,end:1150,fade:780},
 {stride:3,from:780,to:1150,end:3450,fade:2340},
 {stride:9,from:2340,to:3450,end:9600,fade:4500}
];
export const canopyFadeGLSL=canopyRings.map(({stride,from,to,fade,end})=>
 `if(rootDelta==-${stride}.){tIn=smoothstep(${from}.,${to}.,distanceToRoot);tOut=1.-smoothstep(${fade}.,${end}.,distanceToRoot);}`
).join('\n');

export function visibleCanopyTiles(reeds,land,camera,continuous,visit){
 const {bounds,frustum,horizonTiles}=reeds;
 for(const ring of canopyRings){
  const {stride,from,end}=ring;
  if(!continuous&&stride>1)break;
  const size=HORIZON_TILE*stride,pad=4*stride;
  const cx=Math.floor(camera.x/size),cz=Math.floor(camera.z/size);
  const radius=Math.ceil((end+pad)/size);
  // Include altitude in both bounds, even directly below the viewer.
  if(camera.y>end+18||camera.y< -120)continue;
  for(let z=cz-radius;z<=cz+radius;z++)for(let x=cx-radius;x<=cx+radius;x++){
   bounds.min.set(x*size-pad,-4,z*size-pad);
   bounds.max.set((x+1)*size+pad,18,(z+1)*size+pad);
   const dist=bounds.distanceToPoint(camera);
   if(dist>end||dist+1.6*size+24<from||!frustum.intersectsBox(bounds))continue;
   // The ocean side of the coast has no rooted stands.
   if(continuous&&land.shoreDistance((x+.5)*size,(z+.5)*size)<-size)continue;
   const key=x+','+z+','+stride;
   visit({x,z,key,stride,dist,horizon:true,continuous,ring});
  }
 }
 for(const key of horizonTiles.keys()){
  const [x,z,stride]=key.split(',').map(Number),size=HORIZON_TILE*stride;
  const max=canopyRings.find(r=>r.stride===stride).end+size*2;
  if(Math.abs(x*size-camera.x)>max||Math.abs(z*size-camera.z)>max)horizonTiles.delete(key);
 }
}
