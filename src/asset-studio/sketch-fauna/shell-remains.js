import {shellFit,shellSurface,growthFrame} from './shell.js';
import {sketchById} from './residents.js';
import {grainMass,looseGrain} from '../shore-bedload.js';

// The resident is retired once, after both predation and natural deaths.
// Only the mineral shell goes to the beach. Tissue stays in the food ledger.
export function leaveShell(a,ecology){
 const events=ecology?.emptyHobbleshells;
 if(!events||a.isPlaced||!Number.isFinite(a.x+a.z+a.len))return;
 const serial=(events.at(-1)?.serial??0)+1;
 events.push({serial,x:a.x,z:a.z,len:a.len*(a.sizeScale??1),yaw:a.yaw??0,
  form:a.shellForm??0,seed:a.shellSeed??a.id});
 if(events.length>128)events.shift();
}

// The strand already contains shells from earlier cohorts. Use a separate
// tile stream so finding one cannot reroll the living population or props.
export function oldShell(land,x0,z0,width,random){
 if(random()>.32)return;
 const sea=land.climate?.seaLevelOffset??0;
 for(let i=0;i<10;i++){
  const x=x0+random()*width,z=z0+random()*width;
  const h=land.height(x,z)-sea,d=land.shoreDistance(x,z);
  if(h<.12||h>1.14||(d>58&&d<210))continue;
  return {x,z,len:sketchById.get('hobbleshell').length*(.82+.34*random()),
   yaw:random()*Math.PI*2,form:Math.floor(random()*4),seed:Math.floor(random()*4294967296)};
 }
}

// Reuse the animal's fitted surface and foot socket. The empty case lies
// on its flank, with a pale lip and a recessed cavity in the exposed sole.
export function appendShell(tile,land,shell,append){
 const {form,seed,x,z,len,yaw,serial}=shell;
 const {pivot:[px,py,pz,r],phase,style,mouth}=shellFit(form,seed);
 const baseH=land.height(x,z);
 const sx=(land.height(x+.16,z)-baseH)/.16,sz=(land.height(x,z+.16)-baseH)/.16;
 const normal={nx:-sx,ny:1,nz:-sz};
 const grain=looseGrain(len,.095*len,1.45,normal,land.shoreDistance(x,z)>135);
 const mass=grainMass(len,grain.thickness,grain.relativeDensity);
 const g={x,z,baseH,id:tile.groups.length,indices:[],itemIndices:[tile.items.length],fixed:false,
  mass,r:len*.84,grain,emptyShell:shell,stoneId:'hobbleshell:'+x+','+z+':'+(serial??0)};
 const roll=(seed%2?1:-1)*(1.45+.29*Math.sin(phase));
 const c=Math.cos(roll),s=Math.sin(roll),u=Math.cos(yaw),v=Math.sin(yaw);
 function rotate([f,h,b],scale=len){
  const side=s*h+c*b;
  return [(u*f-v*side)*scale,(c*h-s*b)*scale,(v*f+u*side)*scale];
 }
 let bottom=Infinity;
 const relative=([x,y,z])=>y-sx*x-sz*z;
 function patch(p,a,b,n,color,bend){
  const [dx,dy,dz]=rotate(p);
  bottom=Math.min(bottom,dy-sx*dx-sz*dz-Math.hypot(relative(a),relative(b),relative(n)));
  append(tile.ellipsoids,g,x+dx,baseH+dy,z+dz,[...a,...b,...n],...color,.72,24,0);
  // A rigid shell has no benthic motion. Its stroke stores the local
  // curvature from the living skin, including the shared cross term.
  if(bend)tile.ellipsoids.at(-1).shellBend=[bend[0],bend[1],.5*(bend[2]+bend[3]),.5];
 }
 const wall=.16*r,throat=mouth+wall,lip=throat+.1*r;
 const aperture=lip+.19*r;
 for(const row of shellSurface(form,seed,1)){
  const [f,h,b]=row.p;
  const edge=Math.hypot(f-px,b-pz);
  if(h<py-.2*r&&edge<aperture)continue;
  // Keep broad tangent splats from spanning the mouth on small forms.
  const reach=Math.hypot(...row.a,...row.b);
  const trim=h<py+.4*r?Math.min(1,Math.max(.15,(edge-throat+.1*r)/(1.25*reach))):1;
  const tint=serial?row.color:row.color.map((c,i)=>.69*c+[.273,.245,.214][i]);
  patch(row.p,rotate(row.a,len*trim),rotate(row.b,len*trim),rotate(row.normal,len*row.thickness),tint,row.bend);
  tile.ellipsoids.at(-1).etch=trim===1?row.etch:growthFrame(row,phase,.079,style,trim);
 }
 // Barrel extends into the same bulb that holds the feet in a live
 // animal. The lip narrows toward the recessed inner wall.
 const rim=[];
 for(let i=0;i<14;i++){
  const a=i*Math.PI/7,X=Math.cos(a),Z=Math.sin(a);
  patch([px+lip*X,py-.85*r,pz+lip*Z],rotate([-.305*lip*Z,0,.305*lip*X]),
   rotate([.175*r*X,0,.175*r*Z]),rotate([0,-.11*r,0]),[.83,.746,.612]);
  if(i===0||i===7)rim.push(tile.ellipsoids.length-1);
  patch([px+throat*X,py-.14*r,pz+throat*Z],rotate([-.265*throat*Z,0,.265*throat*X]),
   rotate([0,.62*r,0]),rotate([-wall*X,0,-wall*Z]),[.34,.246,.169]);
 }
 patch([px,py+.53*r,pz],rotate([.56*r,0,0]),rotate([0,0,.56*r]),rotate([0,-.075*r,0]),[.083,.056,.037]);
 g.openings=[{rim,base:tile.ellipsoids.length-1,radius:mouth*len,kind:'shell'}];
 // Seat the lowest part just into the bed. Rocking and pickup both read
 // the same axes. Put the rotation pivot near the middle of the shell.
 const rise=-bottom-.025*len;
 let first=0,best=Infinity;
 for(const [i,index] of g.indices.entries()){
  const e=tile.ellipsoids[index];
  e.cy+=rise;
  const d=(e.cx-x)**2+(e.cz-z)**2+(e.cy-baseH-.19*len)**2;
  if(d<best){first=i;best=d;}
 }
 [g.indices[0],g.indices[first]]=[g.indices[first],g.indices[0]];
 tile.groups.push(g);
 tile.items.push({x,y:baseH+rise,z,r:g.r,anchor:g,materialId:'empty-hobbleshell',label:'Empty hobbleshell'});
 return g;
}
