import {nose} from './residents.js';
// Bake the exterior of a compact smooth union in body space. One covariance
// per surface cell, with both tangent axes on the zero set. Interiors and
// hidden intersections emit nothing. Moving parts retain their own frames.
const {min,max,sqrt,hypot,cos,sin,PI}=Math;
export function blendDistance(a,b,r){
 const t=max(0,r-Math.abs(a-b));
 return min(a,b)-.25*t*t/r;
}

const cache=new Map();
export function skin(key,step,build,paint){
 const id=key+':'+step;
 if(cache.has(id))return cache.get(id);
 const half=Math.ceil(.68/step)+2,n=2*half+1,m=n*n;
 const field=new Float32Array(m*n).fill(1);
 // Rasterize only the support of a stroke. A tapered span uses the
 // projection onto its centreline with interpolated cross-section.
 const bound=(x,r)=>max(0,half+Math.floor((x-r)/step)-2);
 const end=(x,r)=>min(n-1,half+Math.ceil((x+r)/step)+2);
 function stamp(p,q,r,w,blend,axes,angle=0){
  const [x,y,z]=p,dx=q[0]-x,dy=q[1]-y,dz=q[2]-z;
  const l=1/(dx*dx+dy*dy+dz*dz||1),c=cos(angle),s=sin(angle);
  const reach=(axes?max(...axes):max(r,w))+blend;
  const left=bound(min(x,q[0]),reach),right=end(max(x,q[0]),reach);
  const bottom=bound(min(y,q[1]),reach),top=end(max(y,q[1]),reach);
  const near=bound(min(z,q[2]),reach),far=end(max(z,q[2]),reach);
  const scale=axes?min(...axes):1;
  for(let k=near;k<=far;k++)for(let j=bottom;j<=top;j++){
   const b=(j-half)*step-y,d=(k-half)*step-z;
   let index=k*m+j*n+left;
   for(let i=left;i<=right;i++,index++){
    const a=(i-half)*step-x;
    let v;
    if(axes){
     const u=(c*a+s*b)/axes[0],h=(c*b-s*a)/axes[1],t=d/axes[2];
     v=(sqrt(u*u+h*h+t*t)-1)*scale;
    }else{
     const t=min(1,max(0,(a*dx+b*dy+d*dz)*l));
     v=sqrt((a-dx*t)**2+(b-dy*t)**2+(d-dz*t)**2)-r-(w-r)*t;
    }
    field[index]=blendDistance(field[index],v,blend);
   }
  }
 }
 build((p,axes,k=.06,angle=0)=>stamp(p,p,0,0,k,axes,angle),
  (p,q,r,w,k=.04)=>stamp(p,q,r,w,k));
 const rows=[],neighbors=new Map(),offset=[0,1,n,n+1,m,m+1,m+n,m+n+1];
 const edges=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
 const values=new Float32Array(8);
 for(let k=1;k<n-2;k++)for(let j=1;j<n-2;j++)for(let i=1;i<n-2;i++){
  const index=k*m+j*n+i;
  let mask=0;
  for(let u=0;u<8;u++)if((values[u]=field[index+offset[u]])<0)mask|=1<<u;
  if(!mask||mask===255)continue;
  let px=0,py=0,pz=0,count=0;
  for(const [a,b] of edges){
   if((values[a]<0)===(values[b]<0))continue;
   const t=values[a]/(values[a]-values[b]);
   px+=(a&1)+(b-a===1?t:0);py+=((a>>1)&1)+(b-a===2?t:0);pz+=(a>>2)+(b-a===4?t:0);count++;
  }
  const p=[(i-half+px/count)*step,(j-half+py/count)*step,(k-half+pz/count)*step];
  let x=0,y=0,z=0;
  for(let u=0;u<8;u++){
   const v=values[u];
   x+=u&1?v:-v;y+=u&2?v:-v;z+=u&4?v:-v;
  }
  const norm=hypot(x,y,z);
  if(norm<1e-8)continue;
  x/=norm;y/=norm;z/=norm;
  const f=hypot(x,z),w=.776*step;
  const a=f>1e-6?[w*z/f,0,-w*x/f]:[w,0,0];
  const b=[y*a[2],z*a[0]-x*a[2],-y*a[0]];
  const normal=[x,y,z];
  const row={p,a,b,normal,color:paint(...p,normal),thickness:step*.245,index};
  rows.push(row);neighbors.set(index,row);
 }
 // Fit the normal change along each tangent using adjacent surface
 // cells. The fragment shader reconstructs a continuous shading frame.
 for(const v of rows){
  const w=.776*step,project=(a,x,y,z)=>(a[0]*x+a[1]*y+a[2]*z)/w;
  let aa=.08,bb=.08,ab=0,au=0,av=0,bu=0,bv=0;
  for(let dz=-m;dz<=m;dz+=m)for(let dy=-n;dy<=n;dy+=n)for(let dx=-1;dx<=1;dx++){
   const u=neighbors.get(v.index+dz+dy+dx);
   if(!u||u===v)continue;
   const x=u.p[0]-v.p[0],y=u.p[1]-v.p[1],z=u.p[2]-v.p[2];
   if(Math.abs(v.normal[0]*x+v.normal[1]*y+v.normal[2]*z)>.74*step)continue;
   const a=project(v.a,x,y,z)/w,b=project(v.b,x,y,z)/w;
   const du=project(v.a,...u.normal),dv=project(v.b,...u.normal);
   aa+=a*a;ab+=a*b;bb+=b*b;au+=a*du;av+=a*dv;bu+=b*du;bv+=b*dv;
  }
  const det=aa*bb-ab*ab;
  v.bend=[(bb*au-ab*bu)/det,(aa*bv-ab*av)/det,(aa*bu-ab*au)/det,(bb*av-ab*bv)/det];
 }
 if(cache.size>=48)cache.delete(cache.keys().next().value);
 cache.set(id,rows);
 return rows;
}

// Soft-sided abdomen, shoulder and forward brow grow into one another.
export function skipperSkin(detail,flexing=false){
 return skin(flexing?'skipper-bridge':'skipper',detail?.034:.066,(body,span)=>{
  body([-.025,-.215,0],[.153,.196,.181]);
  body([-.037,.011,0],[.112,.226,.14],.099,-.16);
  body([.004,.211,0],[.143,.186,.174],.084,-.25);
  body([.035,.338,0],[.139,.144,.168],.099);
  // A continuous bridge hooks down from the brow, with a heavier free tip.
  span([.106,.317,0],nose.bridge,.075,nose.rootRadius,.056);
  if(flexing)return;
  span(nose.bridge,nose.bend,nose.rootRadius,nose.bendRadius,.021);
  span(nose.bend,nose.end,nose.bendRadius,nose.endRadius,.019);
  body(nose.bulb,nose.radii,.028,-.09);
 },(x,y,z)=>{
  const tip=max(0,min(1,(x-.17)*10))*max(0,min(1,(.255-y)*7));
  return [.077+.018*tip,.074,.102].map(c=>c*(1+.025*cos(30*y+3*z)));
 });
}

// Sweep the flexible part of the proboscis through the grip. Fit tangent
// patches along the changing centreline without rebuilding the body field.
export function proboscisSkin(path){
 const points=[],rows=[];
 for(let i=0;i<path.length-1;i++){
  const a=path[max(i-1,0)],b=path[i],c=path[i+1],d=path[min(i+2,path.length-1)];
  const count=max(2,Math.ceil(hypot(c[0]-b[0],c[1]-b[1],c[2]-b[2])/.019));
  for(let j=0;j<count;j++){
   const t=j/count;
   points.push(b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*(v-c[k])+d[k]-a[k])))));
  }
 }
 points.push(path.at(-1));
 for(let i=0;i<points.length;i++){
  const p=points[i],a=points[max(0,i-1)],b=points[min(i+1,points.length-1)];
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=hypot(dx,dy,dz)||1;
  const t=[dx/len,dy/len,dz/len],u=[-dy/(hypot(dx,dy)||1),dx/(hypot(dx,dy)||1),0];
  const v=[-u[1]*t[2],u[0]*t[2],t[0]*u[1]-t[1]*u[0]];
  const f=i/(points.length-1),r=.042+.01*(1-f)**4+.009*f**5;
  const w=4.95*r/12,h=max(.009,len*.42),color=[.077+.018*f*f,.074,.102];
  for(let j=0;j<12;j++){
   const angle=2*PI*j/12,c=cos(angle),s=sin(angle);
   const normal=u.map((x,k)=>x*c+v[k]*s);
   rows.push({p:normal.map((x,k)=>p[k]+x*r),normal,a:u.map((x,k)=>w*(v[k]*c-x*s)),
    b:t.map(x=>x*h),thickness:.004,bend:[w/r,0,0,0],color});
  }
 }
 return rows;
}

const stars=[];
export function starSkin(detail){
 if(stars[+detail])return stars[+detail];
 // Six soft rays alternate with three low, hollow siphons. Raised rims
 // and recessed mouths belong to the same shell as the basal plate.
 const plate=skin('star',detail?.031:.074,(body,span)=>{
  body([0,-.054,0],[.353,.146,.353]);
  for(let j=0;j<6;j++){
   const f=cos(PI*j/3),s=sin(PI*j/3),high=!(j%2);
   const at=(r,h)=>[r*f,h,r*s];
   span(at(.165,-.063),at(high?.302:.324,high?.028:-.081),.116,high?.127:.109,.092);
   if(high)span(at(.30,.018),at(.356,.117),.113,.087,.055);
  }
 },(x,h,z)=>{
  const r=hypot(x,z),q=Math.atan2(z,x);
  const line=1-.12*Math.exp(-((r-.252)**2)/.00084)*max(0,cos(3*q))+.045*cos(18*q)*r;
  return [.81,.745,.621].map(v=>v*line);
 });
 if(!detail)return stars[0]=plate;
 // The rolled lip is narrower than a plate cell. Sweep a continuous
 // cross-section around each mouth with analytic tangent and normal frames.
 // Remove the old cap, leaving the wall open down to its recessed cup.
 const rows=plate.filter(({p:[x,h,z]})=>{
  if(h<.121)return true;
  for(let j=0;j<3;j++){
   const q=2*PI*j/3;
   if(hypot(x-.356*cos(q),z-.356*sin(q))<.1)return false;
  }
  return true;
 });
 for(let j=0;j<3;j++){
  const q=2*PI*j/3,cx=.356*cos(q),cz=.356*sin(q);
  function ring(r,h,tilt,width,bend,dye){
   const a=cos(tilt),b=sin(tilt),n=max(8,Math.ceil(2*PI*r/.017)),w=4.95*r/n;
   for(let i=0;i<n;i++){
    const t=(i+.5)*2*PI/n,x=cos(t),z=sin(t);
    rows.push({p:[cx+r*x,h,cz+r*z],a:[-z*w,0,x*w],b:[-b*x*width,a*width,-b*z*width],
     normal:[x*a,b,z*a],bend:[w*a/r,bend*width,0,0],thickness:.0036,
     color:[.81,.745,.621].map((c,k)=>c*dye*(1-(1-dye)*.19*k))});
   }
  }
  ring(.089,.115,.19,.017,9,1);
  ring(.085,.133,.31,.014,9,1);
  ring(.079,.149,.38,.012,8,.965);
  ring(.074,.162,.32,.011,3,.93);
  for(let i=0;i<=8;i++){
   const tilt=.27+i*(PI-.27)/8;
   ring(.057+.015*cos(tilt),.166+.015*sin(tilt),tilt,.0047,1/.015,1-.14*i/8);
  }
  ring(.042,.157,PI,.011,0,.71);
  ring(.041,.142,PI-.1,.014,-6,.52);
  ring(.037,.126,2.68,.015,-17,.37);
  ring(.026,.112,2.15,.014,-31,.3);
  ring(.011,.107,1.76,.013,-20,.27);
 }
 return stars[1]=rows;
}
