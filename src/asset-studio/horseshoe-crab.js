import {looseGrain} from './shore-bedload.js';
import {createWalker,horseshoe,tailPose} from './benthic-walker.js';

const {sin,cos,hypot,sqrt,abs,max,exp}=Math;
const horn=[.239,.158,.066],umber=[.092,.052,.022],rim=[.344,.218,.084];
const joint=[.115,.078,.036],eye=[.018,.013,.009];
const tint=(c,k)=>c.map(v=>v*k);
const ridge=(x,w)=>exp(-(x*x)/(w*w));

// Cross sections of the two shields. u runs across the animal, v along
// each shield from the hinge. The helmet sweeps back into genal spines.
// The median ridge, eye ridges and axial furrows are part of the surface.
function helmet(u,v){
 const a=abs(u),t=(v-.33)/.67,r=sqrt(max(0,1-u*u)),b=max(0,-t)*2.03;
 const z=u*.25*(1-.07*b*b);
 const x=t<0?.056-b*(.109+.133*a**8):.056+.257*t*r;
 const flank=(1-u*u)*max(0,1-t*t);
 const ridgeHeight=.012*ridge(a-.54+.18*t,.072)+.009*ridge(a,.053)-.007*ridge(a-.405,.067);
 const y=-.034+(.112+ridgeHeight)*sqrt(flank)+.005*ridge(flank-.064,.042)
  -.018*b*a+.009*ridge(b-.88,.085);
 return [x,y,z];
}
function abdomen(u,v){
 const a=abs(u),t=v*v;
 const x=horseshoe.hinge-horseshoe.back*v+.022*t*a;
 const z=u*(.172-.014*v-.093*t);
 const y=-.028+(.07-.038*v)*sqrt(1-u*u)+(.015-.009*v)*ridge(u,.13)
  -.011*ridge(a-.41-.17*t,.089)+.003*cos(38*v)*a;
 return [x,y,z];
}
const diff=(p,q,k=1)=>p.map((v,i)=>(v-q[i])*k);
const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
const unit=p=>{const n=hypot(...p)||1;return p.map(v=>v/n);};
function normal(a,b){
 const n=unit([a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]);
 return n[1]<0?n.map(v=>-v):n;
}

// Fit tangent covariances and normal gradients once per tessellation.
// Keep both plates separate, so the joint can flex without a rubber seam.
const atlas=new Map();
function plate(body,n,m){
 const key=(body===helmet?'p':'o')+n;
 if(atlas.has(key))return atlas.get(key);
 const grid=[];
 const at=(i,j)=>body(sin(Math.PI*(i/n-.5)),sin(.5*Math.PI*j/m));
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){
  const u=sin(Math.PI*((i+.5)/n-.5)),v=sin(.5*Math.PI*(j+.5)/m);
  const p=body(u,v),a=diff(at(i+1,j+.5),at(i,j+.5),1.02);
  const b=diff(at(i+.5,j+1),at(i+.5,j),1.02);
  // Orthogonalize the sheared rows near the helmet's recurved corners.
  const tangent=unit(a),shear=dot(tangent,b);
  const side=b.map((v,k)=>v-shear*tangent[k]);
  const axis=a.map((w,k)=>w+.46*abs(shear)*tangent[k]);
  const edge=body===helmet?max(abs(u),v):abs(u);
  const molt=.042*sin(p[0]*98+sin(p[2]*55))+.036*cos(146*p[2]-88*p[0]);
  const band=body===helmet?.19*ridge(abs(u)-.36,.082):.18*ridge(abs(u)-.45,.085);
  const margin=body===helmet?.48*ridge(v,.042):.37*ridge(v,.15);
  const color=tint(edge>.974?rim:horn,(body===helmet?.96:.78)+molt-band-margin+.12*v+.091*cos(12*u-5*v));
  grid.push({p,a:axis,b:side,normal:normal(a,b),color});
 }
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){
  const patch=grid[i*m+j],A=unit(patch.a),B=unit(patch.b);
  const d=(stride,k,count)=>{
   const prev=grid[i*m+j-(k?stride:0)],next=grid[i*m+j+(k<count-1?stride:0)];
   return diff(next.normal,prev.normal,1.02/(k===0||k===count-1?1:2));
  };
  const da=d(m,i,n),db=d(1,j,m);
  patch.bend=[dot(da,A),dot(db,B),dot(db,A),dot(da,B)];
 }
 atlas.set(key,grid);
 return grid;
}

export function drawHorseshoe(p,bed,pixels,rows,ellipsoid,visibility){
 const w=p.walk??createWalker(p),l=p.len*p.sizeScale,s=sin(p.yaw),c=cos(p.yaw);
 const y=bed&&!p.carried&&!p.falling?bed.height(p.x,p.z)+.5*p.height*p.sizeScale:p.y;
 const hue=1+.085*sin(p.len*108+2.7);
 const pale=p.cast?.78:Math.max(.29*(1-p.sizeScale),.62*(p.softHours??0)/18);
 const rotate=([u,v,b])=>[c*u-s*b,v,s*u+c*b];
 function emit(pos,a,b,ratio,col,rough=.53){
  const [x,h,z]=rotate(pos),[X,Y,Z]=rotate(a),[U,V,W]=rotate(b);
  const e=ellipsoid(rows,p.x+x*l,y+h*l,p.z+z*l,l*X,l*Y,l*Z,l*U,l*V,l*W,ratio,
   col[0]*hue+pale*.48,col[1]*hue+pale*.385,col[2]*hue+pale*.245,visibility,.055,p.ashore?0:1,rough,0,0,.04);
  if(e)e.micro=e.bedAligned=e.skin=true;
  return e;
 }
 function bar(a,b,r,color,thickness=1,rough=.5){
  const [x,h,z]=diff(b,a),m=hypot(x,h,z),k=.5+.31*r/(m||1);
  const width=hypot(x,z),side=width?[z*r/width,0,-x*r/width]:[r,0,0];
  emit(a.map((v,i)=>(v+b[i])*.5),[k*x,k*h,k*z],side,thickness,color,rough);
 }
 const H=cos(w.hinge),S=sin(w.hinge);
 const pitch=([x,y,z])=>[x*H+y*S,y*H-x*S,z];
 const rear=([x,y,z])=>{
  const [u,v]=pitch([x-horseshoe.hinge,y+.013,z]);
  return [horseshoe.hinge+u,v-.013,z];
 };
 const fine=pixels>=148,mid=pixels>=48;
 const {root,tip}=tailPose(w);
 const tailAt=t=>root.map((v,k)=>v+(tip[k]-v)*t);
 const segments=w.tailScale===0?0:fine?20:mid?7:2;
 for(let i=0;i<segments;i++){
  const t=i/segments;
  bar(tailAt(t-.54/segments),tailAt((i+1)/segments),.015-.012*t,tint(horn,1-.48*t),.8);
 }
 if(pixels<19){
  emit([.086,.006,0],[.221,0,0],[0,0,.231],.33,horn);
  emit(rear([-.138,0,0]),pitch([.131,0,0]),[0,0,.15],.32,umber);
  return;
 }
 for(const body of [helmet,abdomen]){
  const front=body===helmet,N=front?(fine?32:mid?16:8):(fine?22:mid?12:6);
  const M=front?(fine?22:mid?12:6):(fine?14:mid?8:4);
  for(const f of plate(body,N,M)){
   const e=emit(front?f.p:rear(f.p),front?f.a:pitch(f.a),front?f.b:pitch(f.b),.21,f.color);
   if(!e)return;
   [e.nx,e.ny,e.nz]=rotate(front?f.normal:pitch(f.normal));
   e.bend=f.bend;e.skin=true;
  }
  // A raised marginal rim wraps beneath the helmet. The posterior
  // margin carries six movable spine bases on either side.
  for(const side of [-1,1]){
   const edge=t=>front?(t<.35?helmet(side,t/.35*.33):helmet(side*cos((t-.35)*2.41661),1)):
    rear(abdomen(side,t));
   const steps=front?N:M;
   for(let i=0;i<steps;i++)bar(edge(i/steps),edge((i+1)/steps),front?.008:.006,rim,.76);
   if(!front&&w.tailScale!==0)for(let i=0;i<6;i++){
    const t=(i+.4)/6,[x,h,z]=abdomen(side,t);
    const r=rear([x+.006,h+.003,z*.93]);
    const q=rear([x-.021,h+.002,z+side*.018]);
    bar(r,q,.011,horn);
    bar(q,rear([x-.062+.025*t,h+.011,z+side*(.053-.019*t)]),.005,rim);
    if(fine){
     const pit=abdomen((.41+.14*t)*side,t);
     pit[1]+=.005;
     emit(rear(pit),pitch([.006,0,0]),[0,0,.009],.5,umber);
     const stud=abdomen(.21*side,t);stud[1]+=.003;
     emit(rear(stud),pitch([.009,0,0]),[0,0,.0085],.96,rim);
    }
   }
   if(front){
    // Thick posterior edge overlaps the darker hinge and casts a lip
    // down the back of the plate without closing the joint.
    for(let i=0;i<N/2;i++){
     const u=side*2*i/N,v=u+2*side/N;
     const a=helmet(u,0),b=helmet(v,0);
     bar(a,b,.007,umber,1.32);
     if(mid)bar(helmet(u,.041),helmet(v,.041),.0037,rim);
    }
    const [x,h,z]=helmet(.495*side,.51);
    bar([x-.021,h+.003,z+side*.012],[x+.022,h+.006,z-side*.013],.014,umber);
    bar([x-.016,h+.013,z+side*.009],[x+.014,h+.014,z-side*.01],.009,eye,.68,.19);
    if(fine){
     for(let i=0;i<16;i++){
      const u=side*i*.037;
      bar(helmet(u,.963),helmet(u+side*.037,.963),.0025,umber);
     }
    }
   }
  }
 }
 if(p.cast)return;
 emit([.094,-.024,0],[.192,0,0],[0,0,.211],.14,umber);
 emit(rear([-.145,-.022,0]),pitch([.101,0,0]),[0,0,.113],.18,umber);
 if(!mid)return;
 for(const [i,f] of w.feet.entries()){
  const knee=[f.kx,f.ky,f.kz],foot=[f.fx,f.fy,f.fz];
  bar([f.hx,-.022,f.hz],knee,.018,joint);
  bar(knee,foot,.013,horn);
  const pusher=i%5===4;
  for(let j=0;j<(pusher?4:2);j++){
   const angle=pusher?(j-1.5)*.36:(j-.5)*.38;
   bar(foot,[f.fx+(pusher?-.027:.018)*cos(angle),f.fy-.002,f.fz+.033*sin(angle)],pusher?.005:.0035,rim,.66);
  }
 }
 if(fine){
  for(let i=0;i<5;i++)emit(rear([-.092-i*.029,-.043,0]),pitch([.039,.006,0]),[0,0,.123-.011*i],.065,tint(rim,.67+.07*i));
  for(const side of [-1,1])bar(horseshoe.mouth,[.115,-.056,side*.018],.009,rim);
 }
}

// Deposit the animal's actual pre-expansion shields and telson. They retain
// the last hinge pose, but have only a thin wall and no living underside.
export function appendExuvia(tile,land,cast,append){
 const {x,z,len,serial}=cast,baseH=land.height(x,z);
 const d=len*.25,sx=(land.height(x+d,z)-baseH)/d,sz=(land.height(x,z+d)-baseH)/d;
 const grain=looseGrain(len,.011*len,1.16,{nx:-sx,ny:1,nz:-sz},land.shoreDistance(x,z)>135);
 const g={x,z,baseH,id:tile.groups.length,indices:[],itemIndices:[tile.items.length],fixed:false,
  mass:1000*.19*len*len*grain.thickness*grain.relativeDensity,r:len*.73,grain,exuvia:cast,
  stoneId:'exuvia:'+x+','+z+':'+serial};
 const rows=[];
 drawHorseshoe({...cast,cast:true,walk:cast,y:baseH,ashore:true,sizeScale:1},null,64,rows,
  (out,cx,cy,cz,ax,ay,az,bx,by,bz,ratio,r,green,b)=>{
   const row={cx,cy,cz,a:[ax,ay,az],side:[bx,by,bz],depth:ratio*hypot(bx,by,bz),r,green,b};
   out.push(row);
   return row;
  },1);
 const relative=([u,v,w])=>v-sx*u-sz*w;
 let bottom=Infinity,first=0,nearest=Infinity;
 for(const row of rows){
  const {cx,cy,cz,a,side,depth,bend,r,green,b}=row;
  const n=(bend?[row.nx,row.ny,row.nz]:normal(a,side)).map(v=>v*depth);
  bottom=Math.min(bottom,relative([cx-x,cy-baseH,cz-z])-hypot(relative(a),relative(side),relative(n)));
  const dist=hypot(cx-x,cy-baseH,cz-z);
  if(dist<nearest){nearest=dist;first=g.indices.length;}
  append(tile.ellipsoids,g,cx,cy,cz,[...a,...side,...n],r,green,b,.69,24,0);
  if(bend)tile.ellipsoids.at(-1).shellBend=[bend[0],bend[1],.5*(bend[2]+bend[3]),.5];
 }
 const rise=-bottom-.006*len;
 for(const i of g.indices)tile.ellipsoids[i].cy+=rise;
 [g.indices[0],g.indices[first]]=[g.indices[first],g.indices[0]];
 tile.groups.push(g);
 tile.items.push({x,y:baseH+rise,z,r:g.r,anchor:g,materialId:'horseshoe-exuvia',label:'Horseshoe crab molt'});
 return g;
}
