// A shell grows along one or more curved axes. Each station records forward,
// height, lateral drift and the two radii of its aperture, in body lengths.
const {sin,cos,PI,hypot}=Math;
const tau=2*PI;
export function shellGrowth(form,seed){
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const vary=()=>2*random()-1;
 const paths=[];
 const tilt=.17*vary(),wide=.93+.15*random(),rise=.98+.12*vary();
 const wash=random(),phase=tau*random();
 if(form===0||form===2){
  // Expand around a displaced umbilicus, then extend the lip into either
  // a hanging crook or a short upturned spout.
  const coil=[],hang=form===0,turn=hang?1.22:1.05;
  const spread=.27+.034*vary(),end=hang?-.67:-1.24;
  for(let i=0;i<=14;i++){
   const t=i/14,q=end+(1-t)*tau*turn;
   const radius=.018+spread*t**1.45;
   const r=.033+.158*t**.84;
   coil.push([-.11+radius*cos(q),.093+radius*sin(q),.147*(1-t)+tilt*radius,r,r*1.13]);
  }
  if(hang){
   // Leave an arch of daylight beneath the snout.
   coil.splice(-3);
   coil.push([.158,.308,0,.114,.125],[.282,.28,-.012,.085,.093],
    [.339,.118,-.026,.064,.071],[.36,-.117,-.04,.054,.063],[.47+.044*vary(),-.17,-.036,.079,.094]);
  }else{
   coil.push([.233,-.127,.01,.129,.143],[.365,-.062,.015,.084,.10],[.463,.054+.056*vary(),.02,.051,.072]);
  }
  paths.push(coil);
 }else{
  paths.push([[-.345,-.093,0,.03,.034],[-.246,-.085,-.016,.132,.153],
   [-.039,-.044,0,.209,.236],[.194,-.071,.034,.157,.158],[.329,-.099,0,.046,.059]]);
  const fork=form===3;
  const n=fork?3+Math.floor(2*random()):5;
  for(let i=0;i<n;i++){
   const u=i/(n-1),f=2*u-1,side=.085*vary(),bend=.077*vary();
   const tipX=f*.43+.045*vary(),tipY=(fork?.527:.46)-f*f*(fork?.26:.375)+.067*vary();
   const knee=[tipX*.69+bend,tipY*.49+.025,side*.55,.069,.075];
   paths.push([[.19*f,-.048,0,.134,.136],[.242*f,.045-.069*f*f,side*.26,.101,.104],knee,
    [tipX-.024,tipY-.063,side,fork?.041:.079,fork?.044:.086],
    [tipX,tipY,side+.025,fork?.019:.047,fork?.021:.052]]);
   if(fork&&i!==0)paths.push([knee,[knee[0]-.095,knee[1]+.06,side-.031,.039,.039],
    [knee[0]-.114+bend,tipY-.024,side-.08,.017,.02]]);
  }
 }
 for(const station of new Set(paths.flat())){
  station[0]=station[0]*wide+tilt*station[1];
  station[1]*=rise;
 }
 return {paths,wash,phase};
}

function spline(path,t){
 const i=Math.min(path.length-2,Math.floor(t)),u=t-i;
 const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(path.length-1,i+2)];
 return b.map((v,k)=>v+.5*u*(c[k]-a[k]+u*(2*a[k]-5*v+4*c[k]-d[k]+u*(3*(v-c[k])+d[k]-a[k]))));
}

// The tangents to neighboring rings give two axes of each flattened splat.
// Cache the local surface only. Body motion and lighting remain live.
const cache=new Map();
export function shellSurface(form,seed,lod){
 const key=form+':'+seed+':'+lod;
 if(cache.has(key))return cache.get(key);
 const {paths,wash,phase}=shellGrowth(form,seed);
 const rows=[];
 for(const [index,path] of paths.entries()){
  const main=index===0,last=path.length-1;
  const n=Math.ceil(last*(lod===2?(main?2.74:1.79):lod===1?1:.58));
  const m=lod===2?(main?14:8):lod===1?(main?8:5):4;
  const rings=[];
  for(let i=0;i<=n;i++){
   const t=last*i/n,[x,y,z,r,w]=spline(path,t);
   const a=spline(path,Math.max(0,t-.05)),b=spline(path,Math.min(last,t+.05));
   const l=hypot(b[1]-a[1],b[0]-a[0])||1;
   const nx=(a[1]-b[1])/l,ny=(b[0]-a[0])/l;
   const ring=[];
   for(let j=0;j<m;j++){
    const angle=tau*(j+.23*sin(i*1.32))/m,cs=cos(angle),sn=sin(angle);
    const grain=sin(3*angle+t*.81+phase)+.53*sin(5*angle-t*1.4);
    const rib=sin(5.3*t+grain*.7+phase),wear=sin(12.1*t+7*angle)*sin(t*7.3-3*angle);
    const scale=1+.066*grain+.032*rib+.025*wear;
    const edge=cos(angle+.38*sin(1.67*t));
    const seam=main&&form%2===0?.32*Math.exp(-36*edge*edge):0;
    const c=.71+.109*rib+.091*wear+.081*grain+.08*wash-seam;
    const stain=.5+.5*cos(t*1.7+angle+phase);
    const color=[.82*c,(.761-.16*stain)*c,(.636-.184*stain+.072*wash)*c];
    ring.push({p:[x+nx*r*cs*scale,y+ny*r*cs*scale,z+w*sn*scale],color,r,normal:[nx*cs,ny*cs,sn]});
   }
   rings.push(ring);
  }
  const diff=(a,b,k)=>a.p.map((v,j)=>(v-b.p[j])*k);
  for(let i=0;i<=n;i++)for(let j=0;j<m;j++){
   const ring=rings[i],{p,color,r,normal}=ring[j];
   const a=diff(rings[Math.min(n,i+1)][j],rings[Math.max(0,i-1)][j],i===n||i===0?.66:.544);
   const b=diff(ring[(j+1)%m],ring[(j+m-1)%m],m<=5?.67:.524);
   if(hypot(...a)<.001||hypot(...b)<.001)continue;
   rows.push({p,a,b,normal,thickness:Math.max(.005,r*(lod===2?.218:.37)),color});
  }
  if(lod===2&&main){
   // Interrupted ochre sutures follow the whorl. On branched shells
   // raised transverse growth lines instead wrap the central chamber.
   const thread=(v,u)=>{
    const a=diff(v,u,.66),normal=v.normal;
    const cross=[normal[1]*a[2]-normal[2]*a[1],normal[2]*a[0]-normal[0]*a[2],normal[0]*a[1]-normal[1]*a[0]];
    const norm=hypot(...cross);
    if(norm<.001)return;
    const r=(v.r+u.r)*.5;
    const p=v.p.map((x,j)=>(x+u.p[j])*.5+.157*r*(normal[j]+u.normal[j]));
    const b=cross.map(x=>x*.041*r/norm);
    rows.push({p,a,b,normal,thickness:.034*r,color:v.color.map((c,i)=>c*[.66,.55,.43][i])});
   };
   if(form%2===0){
    for(let i=1;i<n;i++)for(const j of [3,10])thread(rings[i][j],rings[i-1][j]);
   }else{
    for(let i=2;i<n;i+=3)for(let j=0;j<m;j++)thread(rings[i][j],rings[i][(j+1)%m]);
   }
  }
  // A recessed, darker aperture remains at the free end of the tube.
  for(const end of [0,last]){
   const [x,y,z,r,w]=path[end];
   rows.push({p:[x,y,z],a:[r*.88,0,0],b:[0,0,w*.87],thickness:r*.82,
    color:end===last?[.42,.314,.206]:[.64,.556,.421]});
  }
 }
 if(cache.size>=96)cache.delete(cache.keys().next().value);
 cache.set(key,rows);
 return rows;
}
