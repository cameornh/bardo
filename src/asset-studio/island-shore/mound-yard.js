import {randomSequence} from '../family.js';
import {ALONG_DIR_X as X,ALONG_DIR_Z as Z} from '../coastal-climate.js';
import {looseGrain} from '../shore-bedload.js';
import {houseLots} from './mound-huts.js';
import {sitesNear} from './mound-survey.js';
import {joinedRadiusScale} from './timber-surface.js';
import {jointPlanes} from './rock-shape.js';

const tau=Math.PI*2,vertical={nx:0,ny:1,nz:0};

// Available clear floor inside each line of posts, or open ground outside
// the drip edge. Keep the walkway through both doors and the ramp free.
function clearance(site,houses,x,z,inside){
 const dx=x-site.x,dz=z-site.z;
 const u=Math.abs(X*dx+Z*dz),v=Math.abs(X*dz-Z*dx);
 let room=site.r-site.flat-1-Math.hypot(Math.max(0,u-site.extension-site.flat),Math.max(0,v-site.flat));
 for(const h of houses){
  const c=Math.cos(h.angle),s=Math.sin(h.angle);
  const a=Math.abs((x-h.x)*c+(z-h.z)*s),b=Math.abs((z-h.z)*c-(x-h.x)*s);
  if(b<h.depth+4)room=Math.min(room,a-h.door-.54);
  if(h===inside){
   const l=h.length-h.overhang,d=h.depth-h.overhang;
   const wall=Math.min(l,d)*(1-Math.hypot(a/l,b/d));
   room=Math.min(room,wall-.36,Math.hypot(a-h.ridge*.82,b)-.36);
  }else{
   const outside=Math.min(h.length,h.depth)*(Math.hypot(a/h.length,b/h.depth)-1-h.swell*.5);
   room=Math.min(room,outside-.32);
  }
 }
 return room;
}

// One inherited household inventory per plot. Fit whole arrangements on
// the surveyed summit before dividing them among the streaming tiles.
export function yardLayout(site){
 const houses=houseLots(site),groups=[];
 const random=randomSequence(site.seed^0x97531d);
 function fit(kind,r,h,preferInside){
  const seed=Math.floor(random()*0x1000000),rand=randomSequence(seed);
  for(const indoor of [preferInside,!preferInside]){
   for(let i=0;i<32;i++){
    const side=rand()<.5?-1:1;
    const a=side*(indoor?h.length*(.23+.49*rand()):h.length+1.3+4*rand());
    const b=(rand()-.5)*h.depth*(indoor?1.02:1.85);
    const c=Math.cos(h.angle),s=Math.sin(h.angle);
    const x=h.x+a*c-b*s,z=h.z+a*s+b*c;
    if(clearance(site,houses,x,z,indoor?h:null)<r)continue;
    if(groups.some(p=>Math.hypot(p.x-x,p.z-z)<r+p.r+.48))continue;
    groups.push({kind,r,x,z,angle:h.angle,indoor,seed});
    return;
   }
  }
 }
 // A central fire can serve several dwellings. A small room may only
 // have room outdoors. Empty sites and cold, unused hearths are possible.
 if(houses.length>1&&clearance(site,houses,site.x,site.z,null)>.9&&random()<.76){
  groups.push({kind:'hearth',r:.83,x:site.x,z:site.z,angle:houses[0].angle,indoor:false,seed:site.seed});
 }else if(random()<.85)fit('hearth',.81,houses[0],random()<.57);
 for(const h of houses)if(random()<.88)fit('wares',.71,h,random()<.72);
 return groups;
}

function inventory(p,put){
 const rand=randomSequence(p.seed),phase=tau*rand();
 function at(kind,angle,d,r,h){
  put({kind,x:p.x+Math.cos(angle)*d,z:p.z+Math.sin(angle)*d,r,h,angle,seed:Math.floor(rand()*0x1000000)});
 }
 if(p.kind==='wares'){
  if(rand()<.88)at('basket',phase,.335,.195+.079*rand(),.23+.21*rand());
  at('bowl',phase+Math.PI,.284,.119+.062*rand(),.075+.044*rand());
  for(const side of [-1,1])if(rand()<.74)at('cup',phase+side*Math.PI/2,.193+.09*rand(),.052+.017*rand(),.104+.047*rand());
  return;
 }
 const radius=.455+.103*rand(),count=10+Math.floor(rand()*4);
 const span=radius*Math.sin(Math.PI/count);
 for(let i=0;i<count;i++){
  at('stone',phase+tau*i/count,radius+.029*rand(),span*(.81+.15*rand()),.107+.093*rand());
 }
 // Lay out fuel on the ground. Each available chord leaves clearance
 // for the stone ring. Split thinner kindling between the large billets.
 const sticks=4+Math.floor(rand()*3),clear=radius-span-.023;
 const pitch=clear*1.35/sticks,c=Math.cos(phase),s=Math.sin(phase);
 for(let i=0;i<sticks;i++){
  const v=(i-(sticks-1)*.5)*pitch;
  const reach=Math.sqrt(clear**2-(Math.abs(v)+pitch*.45)**2);
  const r=reach*(.59+.34*rand()),u=(reach-r)*(rand()*2-1);
  const h=pitch*(i&&i<sticks-1?.25+.34*rand():.57+.20*rand());
  const angle=phase+(rand()<.5?Math.PI:0)+.15*(rand()-.5);
  put({kind:'wood',x:p.x+c*u-s*v,z:p.z+s*u+c*v,r,h,angle,seed:Math.floor(rand()*0x1000000)});
 }
}

// Physical half axes. The long axis follows each course round the wall,
// the second follows its slope. Alternate the weft across each upright.
function vessel(item,emit,rand){
 const {kind,r,h,angle}=item,woven=kind==='basket';
 const n=woven?26:24,rows=woven?12:kind==='cup'?5:7;
 const thick=woven?.010:kind==='cup'?.009:.013;
 const profile=t=>r*(kind==='cup'?.76+.24*t:woven?.72+.36*t-.08*t*t:.46+.54*Math.sin(t*1.36));
 const foot=profile(0),pitch=tau/n;
 let area=Math.PI*foot*foot;
 // A continuous floor closes the base of the wall. The raised lip and
 // sides are separate patches so material can pass through the opening.
 emit(0,thick*.5,0,[foot+thick*.36,0,0,0,0,foot+thick*.36,0,thick*.5,0],.91);
 const warp=Array.from({length:n},()=>.81+.36*rand());
 function band(a,radius,y,width,along,normal,dr,dy,tone){
  const c=Math.cos(a),s=Math.sin(a),len=Math.hypot(dr,dy);
  emit(radius*c,y,radius*s,[-width*s,0,width*c,
   c*dr*along/len,dy*along/len,s*dr*along/len,
   c*dy*normal/len,-dr*normal/len,s*dy*normal/len],tone);
 }
 for(let j=0;j<rows;j++){
  const t=(j+.5)/rows,lo=profile(j/rows),hi=profile((j+1)/rows),dy=(h-thick)/rows;
  const dr=hi-lo,radius=profile(t),span=Math.hypot(dr,dy);
  area+=tau*radius*span;
  const tint=(woven&&(j===2||j===9)?.49:1)*(.91+.16*rand());
  for(let i=0;i<n;i++){
   const a=angle+pitch*i,y=thick+t*(h-thick);
   if(woven){
    band(a,radius,y,pitch*radius*.32,span*.94,thick*.38,dr,dy,warp[i]*.65);
    const offset=(i+j)%2?thick*.64:-thick*.64;
    band(a,radius+offset,y,pitch*radius*.84,span*.57,thick*.36,dr,dy,tint*warp[i]);
   }else{
    band(a,radius,y,pitch*radius*.91,span*.87,thick*.52,dr,dy,tint*(.6+.4*warp[i]));
   }
  }
 }
 const lip=profile(1),bead=thick*(woven?1.18:.68);
 for(let i=0;i<n;i++)band(angle+i*pitch,lip,h,lip*pitch*.91,bead,bead,0,1,warp[i]*1.08);
 return {volume:area*thick+tau*lip*Math.PI*bead**2,area:2*area+tau*tau*lip*bead};
}

const stock={
 stone:['coquina-rock','Hearth stone',2350,[.41,.365,.295],.88],
 basalt:['pebble-dark','Hearth stone',2950,[.071,.061,.054],.74],
 wood:['wood','Firewood',650,[.147,.078,.036],.76],
 basket:['reed-husk','Woven basket',270,[.56,.346,.119],.90],
 bowl:['wood','Wooden bowl',650,[.309,.126,.045],.64],
 cup:['wood','Wooden cup',650,[.37,.172,.059],.66]
};

function furnish(tile,item,y,append){
 const {x,z,kind,r,h,angle,seed}=item,{groups,items,ellipsoids}=tile;
 const rand=randomSequence(seed),tone=.75+.43*rand();
 const [materialId,label,density,color,rough]=stock[kind==='stone'&&rand()<.46?'basalt':kind];
 const woven=kind==='basket';
 const g={x,z,baseH:y,id:groups.length,r,fixed:false,indices:[],itemIndices:[items.length]};
 const emit=(u,v,w,axes,t)=>{
  const k=tone*t;
  append(ellipsoids,g,x+u,y+v,z+w,axes,color[0]*k,color[1]*k,color[2]*k,rough,34,woven?.25:materialId==='wood'?.375:0);
 };
 if(kind==='wood'||kind==='stone'){
  const stone=kind==='stone',a=angle+(stone?Math.PI/2+.15*(rand()-.5):0);
  const c=Math.cos(a),s=Math.sin(a);
  if(stone){
   const width=r*(.64+.17*rand());
   emit(0,h/2,0,[r*c,0,r*s,-width*s,0,width*c,0,h/2,0],1);
   g.mass=Math.PI*2/3*r*width*h*density;
   g.grain=looseGrain(2*r,h,density/1000,vertical,false);
   g.grain.stone=materialId;
   g.grain.faceted=true;
   const e=ellipsoids.at(-1);
   e.planes=jointPlanes(e);
  }else{
   // One finite piece of timber. Overlap short sections along the
   // grain to keep nearly parallel sides and blunt ends. Integrate the
   // gauge along the cut once, independent of the patch overlap.
   const rad=h*.5,taper=.12+.19*rand(),bend=rad*(rand()-.5);
   const n=9,step=2*r/n,scale=joinedRadiusScale(2);
   let volume=0;
   for(let j=0;j<n;j++){
    const t=(j+.5)/n,u=(2*t-1)*r,v=bend*Math.sin(Math.PI*t);
    const w=rad*(1-taper*t)*(.91+.1*rand()),l=step*(j===0||j===n-1?.53:1);
    const b=w*scale;
    emit(c*u-s*v,w*.84,s*u+c*v,[l*c,0,l*s,-b*s,0,b*c,0,.84*b,0],.88+.17*rand());
    volume+=Math.PI*w*w*.84*step;
   }
   g.mass=density*volume;
   g.timber=true;
   Object.defineProperty(g,'woodSupport',{value:{g,tile:{ellipsoids}}});
  }
 }else{
  const {volume,area}=vessel(item,emit,rand);
  g.mass=density*volume;
  g.grain=looseGrain(2*r,h,density/1000,vertical,false);
  g.r=Math.hypot(r,h);
  g.sections=[{id:0,parent:-1,index:items.length,mass:g.mass,area,lobes:g.indices}];
  const walls=g.indices.map(i=>ellipsoids[i]);
  for(const e of walls)e.section=0;
  Object.defineProperty(g,'walls',{value:walls});
 }
 // Placed above the reach of the tide, at rest on the level terrace.
 if(g.grain)g.release={y,vx:0,vy:0,vz:0,wy:0};
 groups.push(g);
 items.push({x,y:y+h*.5,z,r:g.r,materialId,label,anchor:g});
}

export function furnishYards(tile,land,x0,z0,size,append){
 for(const site of sitesNear(land,x0+size/2,z0+size/2,size*.71+36)){
  for(const pad of yardLayout(site))inventory(pad,item=>{
   if(item.x>=x0&&item.x<x0+size&&item.z>=z0&&item.z<z0+size)furnish(tile,item,site.h,append);
  });
 }
}
