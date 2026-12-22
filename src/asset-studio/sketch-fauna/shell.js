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
  // A single broad mantle with a folded canopy or a flared prow. The
  // growth front never circles back around an axis. Its shoulder sprouts
  // short flutes at intervals set by the expansion of the mantle.
  const hood=form===0;
  const arc=hood?
   [[-.39,.018,0,.055,.063],[-.232,.043,.023,.205,.22],[-.103,-.024,0,.218,.247],
    [.015,.149,-.016,.167,.19],[.193,.249,.013,.121,.146],[.34,.199,0,.075,.112],
    [.403,.082,-.035,.061,.079],[.481,.057,-.043,.079,.096]]:
   [[-.426,.267,.014,.058,.077],[-.275,.176,.026,.145,.177],[-.194,.021,.012,.198,.21],
    [-.055,-.038,0,.221,.246],[.14,.004,-.024,.176,.185],[.26,.018,.014,.094,.123],
    [.375,.096,.038,.065,.071],[.461,.116+.059*vary(),.045,.045,.073]];
  paths.push(arc);
  const count=hood?5:7;
  for(let i=0;i<count;i++){
   const q=(i/(count-1)-.5)*3.55+.09*vary(),c=cos(q),s=sin(q);
   const d=.265+.088*random(),x=(hood?-.206:-.074)+.05*vary();
   const y=hood?.05:.023;
   paths.push([[x,y+.115*c,.116*s,.079,.079],[x-.021,y+.197*c,.196*s,.062,.066],
    [x-.083,y+d*c,d*s,.025,.032],[x-.101,y+(d+.012)*c,(d+.012)*s,.016,.022]]);
  }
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
 return {paths,wash,phase,style:form+(wash<.5?4:0)};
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
 const {tubes,phase,wash,style}=shellFit(form,seed);
 const step=[.115,.079,.052][lod];
 const rows=skin('shell:'+form+':'+seed,step,(_,span)=>{
  for(const path of tubes)for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];
   span(a,b,a[3],b[3],Math.min(.043,.55*Math.min(a[3],b[3])));
  }
 },(x,y,z)=>{
  // Older pigment comes through where wear has stripped the chalky coat.
  const v=y+.36*z,angle=7*x+3*v+phase;
  const clay=(.5+.5*cos(angle+sin(12*v-3*x)))*(.65+.35*sin(4*z+phase));
  const blush=.5+.5*cos(phase+v*19-5*x);
  const mineral=.32+.64*wash+.28*cos(2.4*form);
  const c=.775+.065*wash-.38*clay*mineral;
  return [c,(.93-.27*clay*mineral-.059*blush)*c,(.825-.39*clay*mineral+.056*blush-.088*mineral)*c];
 });
 for(const row of rows){
  if(row.etch)break;
  row.etch=growthFrame(row,phase,step,style);
 }
 return rows;
}

// Encode two coordinates and their tangent frame in the two spare floats
// shared by live and loose surface patches. Each integer fits exactly in
// float32. The frame is in shell space, so handling cannot move the grain.
export function growthFrame({p:[x,y,z],normal:[u,v,w]},phase,step,style,trim=1){
 const quant=t=>Math.max(0,Math.min(4095,Math.round(2048+2048*t)));
 const center=quant(x+.16*z+.064*sin(phase))+4096*quant(y+.36*z+.057*cos(phase));
 const az=Math.round(256*Math.atan2(u,w)/tau)&255;
 const el=Math.round(255*Math.acos(Math.max(-1,Math.min(v,1)))/PI);
 return [-center,az+256*el+65536*(Math.round(250*step*trim)+32*style)];
}
