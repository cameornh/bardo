import {skin} from './skin.js';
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


// The foot sockets share the growth path with the shell. Compute the
// lowest point once per individual, independent of the rendering cut.
const fits=new Map();
export function shellFit(form,seed){
 const key=form+':'+seed;
 if(fits.has(key))return fits.get(key);
 const growth=shellGrowth(form,seed);
 let sole=Infinity,pivot;
 const tubes=growth.paths.map(path=>{
  const points=[];
  for(let i=0;i<=(path.length-1)*2;i++){
   const p=spline(path,i/2);
   const r=.5*(p[3]+p[4]);
   if(p[1]-r<sole){sole=p[1]-r;pivot=[p[0],p[1],p[2],r];}
   points.push([p[0],p[1],p[2],r]);
  }
  return points;
 });
 const fit={...growth,tubes,sole,pivot};
 if(fits.size>=96)fits.delete(fits.keys().next().value);
 fits.set(key,fit);
 return fit;
}

export function shellSurface(form,seed,lod){
 const {tubes,phase,wash}=shellFit(form,seed);
 return skin('shell:'+form+':'+seed,[.115,.079,.05][lod],(_,span)=>{
  for(const path of tubes)for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];
   span(a,b,a[3],b[3],Math.min(.039,.51*Math.min(a[3],b[3])));
  }
 },(x,y,z)=>{
  const arc=form%2===0?hypot(x+.11,y-.093)+.047*z:y+.46*x*x+.125*z;
  const band=cos(34*arc+phase+.32*sin(9*x+2*z));
  const clay=.5+.5*sin(8*x-4*z+phase+2*y);
  const c=.794+.064*wash+.041*band-.089*Math.max(0,-band)**6;
  return [.838*c,(.754-.081*clay)*c,(.646-.111*clay+.04*wash)*c];
 });
}
