import {Color,Matrix4,Sphere,Vector3} from 'three';
import {overlapsLobe} from './prop-contact.js';
import {randomSequence} from '../family.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../coastal-climate.js';
import {sitesNear} from './mound-survey.js';
import {propRadiusSquared} from './timber-surface.js';

const tau=2*Math.PI,up=new Vector3(0,1,0);
const radius=Math.sqrt(propRadiusSquared);
const stock=new WeakMap();
const materials={
 wood:{color:'#98603b',roughness:.74},
 'palm-thatch':{color:'#bfa574',roughness:.92}
};

export function hutPlan(s){
 const rand=randomSequence(s.seed),round=rand()<(s.side?.58:.26);
 const angle=Math.atan2(ALONG_DIR_Z,ALONG_DIR_X)+.50*(rand()-.5);
 const length=s.r*(round?.67+.10*rand():.83+.09*rand());
 const depth=length*(round?.86+.12*rand():.57+.13*rand());
 const eave=2.65+.58*rand(),rise=depth*(.83+.25*rand());
 const ridge=round?0:length*(.33+.18*rand());
 return {round,angle,length,depth,eave,rise,ridge,door:1.44+.50*rand()};
}

// A bent rafter from the drip edge up to the ridge. Cover each successive
// ring with overlapping sheaves, their long axis on the roof tangent.
// A zero ridge length closes the same construction at a single crown.
function ring(plan,t){
 const {length,depth,eave,rise,ridge,round}=plan;
 const f=round?Math.cos(t*Math.PI/2):1-t*(.16+t*(2.01-1.17*t));
 const h=round?Math.sin(t*Math.PI/2):t;
 return {x:ridge+(length-ridge)*f,z:depth*f,y:eave+rise*h};
}
function point(r,a){return new Vector3(r.x*Math.sin(a),r.y,-r.z*Math.cos(a));}
function circumference(x,z){return Math.PI*(3*(x+z)-Math.sqrt((3*x+z)*(x+3*z)));}

// These are real dimensions in metres. Only the final conversion divides by
// the opaque Gaussian isosurface radius. Keep pieces in the surveyed frame,
// never on an independently resampled bed under each end of a roof.
export function hutStock(site,coarse=false){
 const plan=hutPlan(site),rand=randomSequence(site.seed^0x214ae4);
 const {length,depth,rise,eave,ridge,angle,door}=plan;
 const center=new Vector3(site.x,site.h,site.z),parts=[];
 const rotate=p=>p.applyAxisAngle(up,-angle);
 const anchor={x:site.x,z:site.z,baseH:site.h,footing:true,fixed:true};
 const straw=.83+.25*rand(),wood=.47+.26*rand();
 function add(id,p,a,b,c,tone){
  rotate(p).add(center);
  for(const v of [a,b,c])rotate(v).divideScalar(radius);
  const e={cx:p.x,cy:p.y,cz:p.z,ax:a.x,ay:a.y,az:a.z,bx:b.x,by:b.y,bz:b.z,nx:c.x,ny:c.y,nz:c.z,
   boundR:Math.max(a.length(),b.length(),c.length())*radius,anchor,materialId:id,tone,
   maxRange:890,ecoKind:id==='wood'?.375:.25};
  // Coating coordinates for the prop shader. Both sides of the same
  // sheet use the actual covariance gradient, including from indoors.
  e.deposit=[a.y,b.y,c.y,-2-(p.y-site.h)];
  parts.push(e);
 }
 function pole(p,q,r,tone=wood){
  const a=q.clone().sub(p),b=a.clone().cross(up),span=a.length();
  if(b.lengthSq()<1e-8)b.set(1,0,0);
  const c=a.clone().cross(b);
  // Overlap consecutive cuts along a shaft so it keeps its thickness at
  // the lashings instead of pinching to a point at every joint.
  const n=coarse?1:Math.ceil(span/1.25);
  const half=span/(2*n);
  for(let i=0;i<n;i++){
   const along=half+Math.min(half*1.6,r*3.4);
   add('wood',p.clone().lerp(q,(i+.5)/n),a.clone().setLength(along),
    b.clone().setLength(r),c.clone().setLength(r),tone);
  }
 }
 const wall={x:length-1.32,z:depth-1.32,y:eave+.36};
 const perimeter=circumference(wall.x,wall.z);
 const uprights=2*Math.ceil(perimeter/4),step=tau/uprights;
 const panels=Math.ceil(perimeter/(coarse?1.35:.39));
 for(let i=0;i<panels;i++){
  const a=i*tau/panels,p=point(wall,a);
  if(Math.abs(p.x)<door)continue;
  const tangent=new Vector3(wall.x*Math.cos(a),0,wall.z*Math.sin(a));
  const normal=up.clone().cross(tangent).normalize();
  const w=tangent.length()*tau/panels;
  add('palm-thatch',p.setY(wall.y*.46),up.clone().multiplyScalar(.78*wall.y),
   tangent.setLength(.99*w),normal.multiplyScalar(.108),straw*(.40+.17*rand()));
 }
 for(let i=0;i<uprights;i++){
  const a=i*step,p=point(wall,a),q=point(wall,a+step);
  pole(p,q,.14);
  if(Math.abs(p.x)>door+.3) pole(p.clone().setY(-1.45),p,.16+.055*rand());
  if(!coarse){
   if(Math.abs(p.x)>door&&Math.abs(q.x)>door&&p.x*q.x>0){
    for(const h of [.68,1.97]){
     const tie=v=>v.clone().multiplyScalar(1+.13/depth).setY(h);
     pole(tie(p),tie(q),.067);
    }
   }
   let foot=p;
   for(let j=1;j<=5;j++){
    const top=point(ring(plan,j/5),a);
    top.y-=.22;
    pole(foot,top,.105);
    foot=top;
   }
  }
 }
 // Door jambs and projecting lintels. Approach either side of the hall.
 for(const side of [-1,1]){
  const z=side*wall.z*Math.sqrt(1-(door/wall.x)**2);
  for(const x of [-door,door])pole(new Vector3(x,-1.4,z),new Vector3(x,wall.y,z),.205);
  pole(new Vector3(-door-.42,eave-.08,z),new Vector3(door+.42,eave-.08,z),.175);
  // A short gable straddles the entrance and sheds rain clear of it.
  const front=z+side*2.64,crest=eave+1.25;
  pole(new Vector3(0,crest,z),new Vector3(0,crest-.32,front),.115);
  for(const hand of [-1,1]){
   const x=hand*(door+.52),edge=new Vector3(x,eave-.12,front);
   pole(new Vector3(0,crest-.32,front),edge,.135);
   pole(new Vector3(hand*door,1.75,z),edge,.104);
   const runs=coarse?3:13;
   for(let j=0;j<runs;j++){
    const f=(j+.5)/runs;
    const p=new Vector3(x*f,crest+.09-1.05*f,z+side*1.55);
    const a=new Vector3(0,-.34,side*3.1).normalize();
    const n=a.clone().cross(new Vector3(x,-1.05,0)).normalize().multiplyScalar(side*hand);
    const b=n.clone().cross(a).setLength(2.65/runs);
    add('palm-thatch',p,a.multiplyScalar(2.08),b,n.multiplyScalar(.10),straw*(.82+.19*rand()));
   }
  }
 }
 const courses=coarse?8:Math.ceil((rise+depth)*.76);
 for(let row=0;row<courses;row++){
  const base=ring(plan,row/courses),end=ring(plan,(row+1)/courses),r=ring(plan,(row+.5)/courses);
  const count=Math.max(12,Math.ceil(circumference(r.x,r.z)/(coarse?2.15:.59)));
  const pitch=tau/count,offset=rand(),courseTint=straw*(.91+.16*rand());
  for(let i=0;i<count;i++){
   const a=(i+offset)*pitch;
   const tangent=new Vector3(r.x*Math.cos(a),0,r.z*Math.sin(a));
   const p=point(r,a),slope=point(end,a).sub(point(base,a));
   const normal=slope.clone().cross(tangent).normalize(),meridian=tangent.clone().cross(normal).normalize();
   const w=tangent.length()*pitch,span=slope.dot(meridian);
   const height=coarse?.22:.079+.018*rand();
   p.addScaledVector(normal,(rand()-.5)*.037);
   // Shingle the lower edge slightly outward. Adjacent bundles break
   // the drip line without introducing gaps through the thatch.
   const tilt=.025+.024*rand();
   const axis=meridian.clone().addScaledVector(normal,-tilt);
   const face=normal.clone().addScaledVector(meridian,tilt);
   const shade=courseTint*(.86+.25*rand());
   add('palm-thatch',p.clone(),axis.setLength(Math.max(.3,span*1.06)),tangent.clone().setLength(w*1.1+.05),face.setLength(height),shade);
   if(coarse)continue;
   for(let j=0;j<(row?2:5);j++){
    const v=p.clone().addScaledVector(tangent,(rand()-.5)*pitch).addScaledVector(normal,height*.91);
    v.addScaledVector(meridian,-span*(row?.15:.45)*rand());
    const fibre=meridian.clone().addScaledVector(normal,-tilt);
    add('palm-thatch',v,fibre.setLength(span*(.68+.37*rand())),tangent.clone().setLength(.019+.025*rand()),
     face.clone().setLength(.017),shade*(.67+.52*rand()));
   }
  }
 }
 const peak=eave+rise;
 if(ridge){
  for(const sign of [-1,1]){
   const x=sign*ridge*.82;
   pole(new Vector3(x,-1.7,0),new Vector3(x,peak,0),.28);
  }
  pole(new Vector3(-ridge-1,peak,0),new Vector3(ridge+1,peak,0),.31);
  const n=Math.ceil(ridge/1.3);
  for(let i=-n;i<=n;i++){
   const x=i*ridge/n;
   pole(new Vector3(x,peak-.23,-.42),new Vector3(x,peak+.35,.37),.094);
   pole(new Vector3(x,peak-.23,.42),new Vector3(x,peak+.35,-.37),.094);
  }
 }else pole(new Vector3(0,-1.6,0),new Vector3(0,peak+.57,0),.29);
 return parts;
}

function hall(land,site){
 let cache=stock.get(land);
 if(!cache){cache=new Map();stock.set(land,cache);}
 let entry=cache.get(site.a);
 if(!entry){
  if(cache.size>=10)cache.delete(cache.keys().next().value);
  cache.set(site.a,entry={site});
 }
 return entry;
}
function finish(parts,library){
 const palette={};
 for(const [id,m] of Object.entries(materials)){
  const material=library?.materials?.find(m=>m.id===id)??m;
  palette[id]={color:new Color(material.color),rough:material.roughness};
 }
 for(const e of parts){
  const {color,rough}=palette[e.materialId];
  e.r=color.r*e.tone;e.g=color.g*e.tone;e.b=color.b*e.tone;e.rough=rough;
 }
}

// Stream whole buildings independently of the small wrack tiles. The same
// instance packet participates in sunlight, the water reflection and picking.
export function drawHuts(land,eye,rows,library){
 for(const site of sitesNear(land,eye.x,eye.z,920)){
  const entry=hall(land,site);
  const coarse=Math.hypot(eye.x-site.x,eye.y-site.h,eye.z-site.z)>185;
  const parts=coarse?(entry.far??=hutStock(site,true)):(entry.near??=hutStock(site));
  finish(parts,library);
  for(const e of parts)rows.push(e);
 }
}

// Static stock is a fixed boundary like the buried rock shelf. Partition the
// full-size axes in metres, once per site, independently of draw distance.
// The resulting blocks use the bed-body contract for thrown objects.
function blocks(entry){
 if(entry.blocks)return entry.blocks;
 const bins=new Map();
 for(const e of entry.near??=hutStock(entry.site)){
  const i=Math.floor(e.cx/3),j=Math.floor(e.cy/3),k=Math.floor(e.cz/3);
  const key=i+','+j+','+k;
  let b=bins.get(key);
  if(!b){
   const a={x:i*3+1.5,y:j*3+1.5,z:k*3+1.5,sessile:true};
   b={a,pose:a,site:entry.site,parts:[],reach:0,shape:{w:3,h:3},dx:0,dy:0,dz:0};
   bins.set(key,b);
  }
  const center=new Vector3(e.cx,e.cy,e.cz);
  const x=new Vector3(e.ax,e.ay,e.az),y=new Vector3(e.bx,e.by,e.bz),z=new Vector3(e.nx,e.ny,e.nz);
  const l=radius*x.length(),h=radius*y.length(),w=radius*z.length();
  b.parts.push({center,x:x.normalize(),y:y.normalize(),z:z.normalize(),l,h,w,e});
  b.reach=Math.max(b.reach,center.distanceTo(b.a)+e.boundR);
 }
 return entry.blocks=Array.from(bins.values());
}

export function nearbyStock(land,x,y,z,r,visit){
 if(!land?.barrierRunup||y+r<9)return;
 for(const site of sitesNear(land,x,z,26+r)){
  if(y+r<site.h-3||y-r>site.h+26)continue;
  for(const b of blocks(hall(land,site))){
   if((b.a.x-x)**2+(b.a.y-y)**2+(b.a.z-z)**2<=(b.reach+r)**2)visit(b);
  }
 }
}

// Sample the walker's vertical capsule at <= one radius along the path
// and along the spine. Stop at the last clear point, as for shell chambers.
export function sweepHuts(land,from,to,eye,height,r){
 const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,span=Math.hypot(dx,dy,dz);
 if(!span||!land?.barrierRunup)return false;
 const count=Math.ceil(span/r),steps=Math.ceil((height-2*r)/r);
 const p=new Vector3(),parts=[];
 const x=from.x+dx/2,y=from.y+dy/2-eye+height/2,z=from.z+dz/2;
 nearbyStock(land,x,y,z,(span+height)/2,b=>{
  for(const {e} of b.parts){
   const reach=e.boundR+span/2;
   if(Math.abs(e.cy-y)>reach+height/2||(e.cx-x)**2+(e.cz-z)**2>(reach+r)**2)continue;
   // Allow a walker placed inside a post to step clear. Other members
   // of the same building still block the sweep.
   p.set(from.x,from.y-eye+r,from.z);
   let j=0;
   for(;j<=steps;j++){
    if(overlapsLobe(e,p,r,radius))break;
    p.y+=(height-2*r)/steps;
   }
   if(j>steps)parts.push(e);
  }
 });
 if(!parts.length)return false;
 for(let i=1;i<=count;i++){
  const t=i/count;
  p.set(from.x+t*dx,from.y+t*dy-eye+r,from.z+t*dz);
  for(let j=0;j<=steps;j++){
   for(const e of parts){
    if(!overlapsLobe(e,p,r,radius))continue;
    const f=(i-1)/count;
    to.set(from.x+dx*f,from.y+dy*f,from.z+dz*f);
    return true;
   }
   p.y+=(height-2*r)/steps;
  }
 }
 return false;
}

export function pickHut(land,ray,nearest){
 const eye=ray.origin;
 for(const site of sitesNear(land,eye.x,eye.z,Math.min(890,nearest?.distance??Infinity)+26)){
  const cap=new Vector3(site.x,site.h+8,site.z);
  if(ray.distanceSqToPoint(cap)>26**2)continue;
  const local=ray.clone(),transform=new Matrix4(),inverse=new Matrix4();
  const hit=new Vector3(),sphere=new Sphere(new Vector3(),radius);
  for(const b of blocks(hall(land,site))){
   if(ray.distanceSqToPoint(b.a)>b.reach**2)continue;
   for(const {center,e} of b.parts){
    if(ray.distanceSqToPoint(center)>e.boundR**2)continue;
    transform.set(e.ax,e.bx,e.nx,e.cx,e.ay,e.by,e.ny,e.cy,e.az,e.bz,e.nz,e.cz,0,0,0,1);
    local.copy(ray).applyMatrix4(inverse.copy(transform).invert());
    if(!local.intersectSphere(sphere,hit))continue;
    const point=hit.clone().applyMatrix4(transform),distance=point.distanceTo(eye);
    if(nearest&&nearest.distance<=distance)continue;
    const normal=hit.clone().transformDirection(inverse.transpose());
    nearest={distance,point,normal,materialId:e.materialId,propLabel:e.materialId==='wood'?'Timber frame':'Palm thatch'};
   }
  }
 }
 return nearest;
}
