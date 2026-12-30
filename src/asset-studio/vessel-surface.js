import {waterline} from './vessel-geometry.js';

// Project the same exact void boxes onto y - sx*x - sz*z. A horizontal
// slice of this projected distribution clips a tilted plane through the
// original vessel, even across steps, internal walls and rotated boxes.
function projected(g,sx,sz){
 const spans=g.grid.axes.map(a=>Math.abs(a.y-sx*a.x-sz*a.z));
 const section={bottom:Infinity,top:-Infinity,volume:g.volume,cells:[]};
 for(const {lo,hi,center,volume} of g.cells){
  const ext=spans.map((v,i)=>v*(hi[i]-lo[i])).filter(x=>x>1e-7);
  const r=ext.reduce((s,v)=>s+v,0)*.5;
  const y=center.y-sx*(center.x-g.center.x)-sz*(center.z-g.center.z);
  section.bottom=Math.min(section.bottom,y-r);section.top=Math.max(section.top,y+r);
  section.cells.push({bottom:y-r,top:y+r,spans:ext,volume});
 }
 return section;
}

export function levelAt(p,point){
 const s=p.surface;
 if(!s)return p.level;
 return p.level+s.x*(point.x-p.g.center.x)+s.z*(point.z-p.g.center.z);
}
export function sectionAt(p,volume){
 const s=p.surface;
 if(!s||!(s.x||s.z))p.section=p.g;
 else if(s.changed||p.section===p.g){
  p.section=projected(p.g,s.x,s.z);s.changed=false;
 }
 p.level=waterline(p.section,volume);
}
function width(g,axis){
 let lo=Infinity,hi=-Infinity;
 for(const c of g.cells){
  let r=0;
  for(let j=0;j<3;j++)r+=Math.abs(g.grid.axes[j][axis])*(c.hi[j]-c.lo[j])*.5;
  lo=Math.min(lo,c.center[axis]-r);hi=Math.max(hi,c.center[axis]+r);
 }
 return hi-lo;
}

// Fundamental lateral gravity modes. Acceleration, not translation or
// speed, excites the liquid. The small-amplitude standing wave is fitted
// to a plane for wall, thermal, flooding and free-volume queries.
export function advanceSurface(p,dt,gravity){
 const g=p.g;
 if(!p.fill||gravity<1e-6||(!g.outlets&&p.fill>=g.volume)){
  if(p.surface){p.surface=null;sectionAt(p,p.fill+(p.voidVolume??0));}
  return;
 }
 // Use the walls driving each direction. Picking a single collider
 // here makes a sliding lid accelerate the entire bath.
 const v={x:0,z:0};
 let wx=0,wz=0;
 for(const f of g.faces){
  const u=f.record.body.velocityAtPoint(f.point);
  const x=f.area*f.normal.x**2,z=f.area*f.normal.z**2;
  wx+=x;wz+=z;v.x+=u.x*x;v.z+=u.z*z;
 }
 if(wx)v.x/=wx;if(wz)v.z/=wz;
 const s=p.surface??={x:0,z:0,dx:0,dz:0,vx:v.x,vz:v.z};
 if(s.region!==g){
  s.region=g;s.widthX=width(g,'x');s.widthZ=width(g,'z');s.changed=true;
 }
 const ax=(v.x-s.vx)/dt,az=(v.z-s.vz)/dt;
 s.vx=v.x;s.vz=v.z;
 if(!(ax||az||s.x||s.z||s.dx||s.dz))return;
 let mobile=0,nu=0;
 for(const a of p.members){
  const m=a.material,f=a.mass*(1-a.lost)/(m.density*p.fill);
  mobile+=a.melt*f;nu+=f*(m.viscosity??0)/m.density;
 }
 const H=Math.max(.0001,p.fill/g.volume*(g.top-g.bottom));
 function integrate(key,L,a){
  const k=Math.PI/L,w2=gravity*k*Math.tanh(k*H),rate='d'+key;
  if(mobile<.01){s[key]=s[rate]=0;return;}
  const damping=4*nu*k*k+Math.sqrt(2*nu*Math.sqrt(w2))*(2/L+1/H);
  const count=Math.max(1,Math.ceil(dt*Math.sqrt(w2)/.22)),t=dt/count;
  for(let i=0;i<count;i++){
   s[rate]=(s[rate]-t*w2*(s[key]+mobile*a/gravity))/(1+damping*t);
   s[key]+=t*s[rate];
  }
  if(Math.abs(s[key])+Math.abs(s[rate])<1e-7)s[key]=s[rate]=0;
 }
 integrate('x',s.widthX,ax);integrate('z',s.widthZ,az);
 // Break steep waves at the limit of the single-valued approximation.
 const steepness=Math.hypot(s.x,s.z);
 if(steepness>1){
  s.x/=steepness;s.z/=steepness;
  const out=Math.max(0,s.x*s.dx+s.z*s.dz);
  s.dx-=s.x*out;s.dz-=s.z*out;
 }
 s.changed=true;
 sectionAt(p,p.fill+(p.voidVolume??0));
}

// Area mean of max(0, head) across a rectangular patch. A wall with
// its centroid above the free surface still feels the submerged part.
export function meanHead(p,face){
 const {point,spans}=face,head=levelAt(p,point)-point.y;
 if(!spans)return Math.max(0,head);
 let a=0,b=0;
 for(let j=0;j<3;j++)if(spans[j]){
  const axis=p.g.grid.axes[j],s=p.surface;
  const h=spans[j]*Math.abs(axis.y-(s?.x??0)*axis.x-(s?.z??0)*axis.z);
  if(h>1e-6){if(!a)a=h;else b=h;}
 }
 if(head>=(a+b)*.5)return head;
 const d=head+(a+b)*.5;
 if(d<=0)return 0;
 if(!b)return d*d/(2*a);
 return (d**3-Math.max(0,d-a)**3-Math.max(0,d-b)**3)/(6*a*b);
}
