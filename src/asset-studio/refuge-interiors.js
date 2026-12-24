// Each passage is tied to three patches of its actual wall. Opposite lip
// samples and a recessed floor recover the axis after any rigid motion.
import {posedLobe} from './island-shore/prop-contact.js';

export function openings(tile,g,moving=false){
 return g.openings.map(({rim,base,radius,kind},index)=>{
  const read=i=>moving?posedLobe(tile.ellipsoids[i],0,{}):tile.ellipsoids[i];
  const a=read(rim[0]),b=read(rim[1]),c=read(base);
  const x=(a.cx+b.cx)/2,y=(a.cy+b.cy)/2,z=(a.cz+b.cz)/2;
  const dx=c.cx-x,dy=c.cy-y,dz=c.cz-z;
  const span=Math.hypot(dx,dy,dz);
  const collar=kind==='sponge'?{outer:Math.hypot(a.cx-b.cx,a.cy-b.cy,a.cz-b.cz)*.92}:null;
  return {kind,index,x,y,z,radius,...collar,dx:dx/span,dy:dy/span,dz:dz/span,
   depth:span-1.31*Math.hypot(c.nx,c.ny,c.nz)};
 });
}

// Replace the solid lobes *after* site selection. Adding walls cannot
// consume another organism's site budget or renumber saved prop edits.
export function hollowSponges(tile,append){
 for(const item of tile.items){
  const mound=item.materialId==='pore-sponge';
  if(!mound&&item.materialId!=='sea-sponge')continue;
  const g=item.anchor,rows=tile.ellipsoids;
  const lobes=mound?g.indices.slice(1,3):[...g.indices];
  const old=lobes.map(i=>rows[i]);
  const origin=mound?old[0]:null;
  const x=origin?.cx??item.x,z=origin?.cz??item.z;
  const r=mound?.73*item.r:item.r;
  const h=mound?.91*item.r:(item.y-g.baseH-g.seat)/.45;
  if(!(r>.018&&h>.02))continue;
  const y=mound?origin.cy-.22*item.r:g.baseH+g.seat;
  const tone=mound?[.56,.352,.171]:[old[0].r,old[0].g,old[0].b];
  // Reuse the host's slots. Keep limestone, broken rim fragments and
  // all other groups untouched. Larger lobes have two separate canals.
  function patch(cx,cy,cz,axes,tint){
   const slot=lobes.pop();
   append(rows,g,cx,cy,cz,axes,...tone.map(v=>v*tint),.84,39,0);
   const e=rows.at(-1);
   e.porous=true;e.wallOnly=true;
   if(slot==null)return rows.length-1;
   rows[slot]=rows.pop();g.indices.pop();
   return slot;
  }
  const phase=x*13+z*17;
  g.openings=[];
  const count=r>.072?2:1;
  for(let l=0;l<count;l++){
   const R=r*(count===1?.94:l?.39:.59);
   const offset=count===1?0:r*(l?.54:-.38);
   const X=x+offset*Math.cos(phase),Z=z+offset*Math.sin(phase);
   const H=h*(l?.64:.93);
   const rim=[];
   // A flared rim, a dark inner wall and a floor above the substrate.
   for(let i=0;i<12;i++){
    const a=phase+Math.PI*i/6,u=Math.cos(a),v=Math.sin(a);
    const bulge=1+.24*Math.sin(3*a+phase)+.12*Math.cos(a*2);
    const height=H*(.93+.12*Math.sin(a*2+phase)+.057*Math.cos(a*3));
    // Broad fused sides slope into a denser, narrower collar. Irregular
    // shoulders stay outside the measured throat of the canal.
    const side=.23+.075*bulge;
    patch(X+(.45+.22*bulge)*R*u,y+.43*height,Z+(.45+.22*bulge)*R*v,
      [-.414*R*v,0,.414*R*u,-.153*R*u,.459*height,-.153*R*v,
       side*R*u,.12*height,side*R*v],.79+.095*Math.cos(a*3));
    const lip=i===0||i===6;
    const w=(lip?.44:.44+.051*Math.cos(2*a))*R;
    const j=patch(X+w*u,y+(lip?.93*H:height),Z+w*v,
      [-.285*R*v,0,.285*R*u,.18*R*u,-.047*H,.18*R*v,
       .029*R*u,.087*H,.029*R*v],.94+.082*Math.sin(a));
    if(lip)rim.push(j);
   }
   const c=.51*R*Math.cos(phase),s=.51*R*Math.sin(phase);
   const base=patch(X,y+.115*H,Z,[c,0,s,-s,0,c,0,.104*H,0],1);
   // Keep the wall samples for contact, grabs and measuring both portals.
   // Only the first floor submits the blended exterior to the renderer.
   if(!l){rows[base].wallOnly=false;rows[base].sponge=count;}
   g.openings.push({rim,base,radius:.148*R,kind:'sponge'});
  }
 }
}

// Rotate both covariance tangents with the resident. In a vertical canal
// the original yaw picks the lateral direction of the body.
export function orientTenant(rows,start,a,props){
 const o=a.refuge.door;
 // Match only the render offset between the physical and displayed bed.
 const [key,id]=o.key.split(':');
 const tile=props?.tiles?.get(key),host=tile?.groups[id];
 let correction=0;
 if(host?.openings){
  const port=openings(tile,host,true)[o.index];
  if(port)correction=port.y+(host.shift??0)-(host.restDrop??0)-o.y;
 }
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),v=-o.dy,u=Math.hypot(o.dx,o.dz);
 const x=u>1e-6?-o.dx/u:c,z=u>1e-6?-o.dz/u:s;
 function rotate(e,k,j,i,x0=0,y0=0,z0=0){
  const X=e[k]-x0,Y=e[j]-y0,Z=e[i]-z0;
  const f=c*X+s*Z,b=c*Z-s*X,t=f*u-Y*v;
  e[k]=x0+x*t-z*b;e[j]=y0+v*f+u*Y;e[i]=z0+z*t+x*b;
 }
 for(let i=start;i<rows.length;i++){
  const e=rows[i];
  rotate(e,'cx','cy','cz',a.x,a.y,a.z);
  rotate(e,'ax','ay','az');rotate(e,'sx','sy','sz');
  e.cy+=correction;e.bedAligned=true;
 }
}
