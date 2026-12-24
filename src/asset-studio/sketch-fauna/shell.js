import {whorl,radii,hood,hoodRadii,opening,crown} from './nautilus.js';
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
 // A growing edge produces a varix (thickened lip). Neighbouring
 // points on it share a direction of growth. Longer extensions branch
 // at the tip, shorter ones remain as bosses in the wall.
 function lip([x,y,z,r,w],n,start,end,flare,lean,depth){
  const size=(r+w)*.5;
  for(let i=0;i<n;i++){
   const q=start+(end-start)*(i+.16*vary())/(n-1),u=cos(q),v=sin(q);
   const reach=flare*(.64+.47*random())*(.94+.29*cos(i*2.84+phase));
   const foot=size*(.21+.11*random()),fork=depth&&reach>.121;
   const at=(h,k,d=0)=>{
    const t=size+h*reach;
    return [x+lean*h*reach+.31*reach*h*h,y+t*u-v*d,z+t*v+u*d,k,k];
   };
   const base=at(-.22,foot),neck=at(.36,foot*.72);
   paths.push([base,neck,at(.79,foot*.44),at(1,.009)]);
   if(fork){
    // A scalloped, splayed fan develops from the lip itself.
    for(const sign of [-1,1])paths.push([neck,at(.62,foot*.49,sign*.048),
     at(.75+.27*random(),.011,sign*(.062+.038*random()))]);
   }
  }
 }
 if(form===0||form===2){
  const hood=form===0;
  const arc=hood?
   [[-.404,.009,0,.054,.064],[-.232,.043,.023,.204,.229],[-.101,-.018,0,.218,.247],
    [.002,.139,-.021,.173,.184],[.149,.205,.021,.137,.148],[.306,.167,0,.095,.1],
    [.426,.068,-.055,.032,.047]]:
   [[-.416,.232,.044,.022,.03],[-.275,.136,.026,.131,.172],[-.174,.027,.012,.193,.216],
    [-.043,-.038,0,.23,.249],[.126,.025,-.024,.212,.205],[.276,.018,.014,.112,.126],
    [.354,.102,.038,.067,.07],[.472,.113+.062*vary(),.065,.031,.038]];
  paths.push(arc);
  if(hood){
   lip(arc[1],6,-1.75,1.84,.202+.055*random(),-1.09,true);
   lip(arc[4],5,-1.85,1.62,.116,.08,false);
  }else{
   for(let j=2;j<=4;j++)lip(arc[j],6,-1.84+.11*j,1.94,j===3?.17:.104,-.81,false);
  }
 }else{
  // Inclined growth fans. Flare one side out and let the other fold
  // inward, with an irregular interrupted row of thorns on each face.
  const core=[-.034,-.031,0,.216,.225],fork=form===3;
  paths.push([[-.397,-.078,.07,.034,.032],[-.24,-.056,-.016,.145,.166],
   core,[.18,-.071,.034,.162,.153],[.348,-.064,0,.061,.056]]);
  const n=fork?3:5,hand=vary(),crest=fork?.498:.397;
  for(let i=0;i<n;i++){
   const f=2*i/(n-1)-1,side=.108*vary(),bend=.086*vary();
   const x=.435*f+.089*hand+.037*vary(),y=crest-.253*f*f+.066*vary()+.071*f*hand;
   const knee=[x*.67+bend,y*.52+.035,side*.53,.09,.076];
   const end=[x,y,side,fork?.016:.029,.022];
   paths.push([[.191*f,-.031,0,.128,.13],knee,
    [x-.044,y-.064,side*.75,fork?.048:.066,.055],end]);
   if(fork||i%2){
    const offset=.104+.052*random();
    paths.push([knee,[knee[0]-offset*.75,knee[1]+.064,side-.04,.046,.044],
     [knee[0]-offset,y-.024,side-.079,.009,.009]]);
   }
   if(!fork)paths.push([knee,[x+.05,y-.056,side+.043,.047,.042],[x+.08,y+.021,side+.066,.012,.013]]);
  }
  for(const sign of [-1,1])lip(core,5,sign*.91,sign*1.89,.159,-1.04,false);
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
 // Branch roots that share the basal bulb thicken the inner lip.
 // Estimate the extra cross section relative to the main chamber,
 // tapering to zero for branches rooted outside the bulb. A narrow
 // opening can lead to a deep chamber. The shell is fictional.
 const [x,y,z,r]=pivot;
 let loading=0;
 for(let i=1;i<tubes.length;i++){
  const [u,v,w,b]=tubes[i][0];
  const distance=hypot(u-x,v-y,w-z);
  loading+=(b/r)**2*Math.min(1,Math.max(0,(r-distance)/b));
 }
 const mouth=.43*r/(1+loading);
 const fit={...growth,tubes,sole,pivot,mouth};
 if(fits.size>=96)fits.delete(fits.keys().next().value);
 fits.set(key,fit);
 return fit;
}

export function shellSurface(form,seed,lod){
 const {tubes,phase,wash,style}=shellFit(form,seed);
 const step=[.115,.079,.054][lod];
 const rows=skin('shell:'+form+':'+seed,step,(_,span)=>{
  for(const path of tubes)for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i];
   span(a,b,a[3],b[3],Math.min(.043,.55*Math.min(a[3],b[3])));
  }
 },(x,y,z)=>{
  // Older pigment comes through where wear has stripped the chalky coat.
  const v=y+.36*z,angle=7*x+3*v+phase;
  const clay=(.5+.5*cos(angle+sin(12*v-3*x)))*(.65+.35*sin(4*z+phase));
  const blush=.5+.5*cos(phase+v*16-5*x+3*z);
  const mineral=.38+.54*wash+.24*cos(2.4*form);
  const c=.747+.071*wash-.45*clay*mineral;
  return [c,(.924-.21*clay*mineral-.028*blush)*c,(.835-.32*clay*mineral+.036*blush-.096*mineral)*c];
 });
 if(!rows[0]?.etch){
  for(const row of rows)row.etch=growthFrame(row,phase,step,style);
  // Resolve tips narrower than the surface lattice analytically. Sample
  // conical rings down the growth axis, tapering the covariance as well
  // as the radius, so a thorn can end in a point smaller than one cell.
  if(lod)for(const path of tubes)if(path.at(-1)[3]<.021)tipRows(rows,path,phase,style,lod);
 }
 return rows;
}

function tipRows(rows,path,phase,style,lod){
 const tip=path.at(-1),base=path.at(-3),d=tip.slice(0,3).map((x,i)=>x-base[i]);
 const len=hypot(...d);
 if(len<.009)return;
 const u=d.map(x=>x/len),h=hypot(u[0],u[2]);
 const a=h?[u[2]/h,0,-u[0]/h]:[1,0,0];
 const b=[u[1]*a[2],h,-u[1]*a[0]];
 const sides=lod===2?3:2;
 // Use the same north/east frame as the rest of the mantle. Project
 // the circumferential curvature onto it, leaving the spine straight
 // along the direction of growth. The inner ring straddles the last
 // reliable contour of the sampled wall.
 const slope=.39,inv=1/hypot(1,slope);
 // Extend the taper into the last full-width section even when no
 // vertex of the coarser sampling grid landed inside the narrow neck.
 const extra=Math.max(0,Math.ceil((len-.074)/.046));
 for(let j=-extra;j<2;j++){
  const r=j===1?.006:Math.min(.035,.024-.007*j);
  const pitch=j===1?.020:j===0?.044:.052,w=.776*pitch;
  for(let i=0;i<sides;i++){
   const angle=tau*i/sides+.43*j,C=cos(angle),S=sin(angle);
   const wall=a.map((v,k)=>v*C+b[k]*S);
   const normal=wall.map((v,k)=>(v+slope*u[k])*inv);
   const p=tip.slice(0,3).map((v,k)=>v+(.045*j-.017)*u[k]+r*wall[k]);
   const [x,y,z]=normal,f=hypot(x,z);
   const east=f>1e-6?[w*z/f,0,-w*x/f]:[w,0,0];
   const north=[y*east[2],z*east[0]-x*east[2],-y*east[0]];
   const cross=a.map((v,k)=>b[k]*C-v*S);
   const project=v=>(v[0]*cross[0]+v[1]*cross[1]+v[2]*cross[2])/w;
   const m=project(east),n=project(north),k=Math.min(.84,w*inv/r);
   const row={p,a:east,b:north,normal,thickness:pitch*.245,
    bend:[k*m*m,k*n*n,k*m*n,k*m*n],color:[.793,.722+.039*Math.max(0,j),.632+.055*Math.max(0,j)]};
   row.etch=growthFrame(row,phase,pitch,style);
   rows.push(row);
  }
 }
}

// All three coordinates relative to the growth nucleus survive rotation,
// even on the underside of a flare. Split the 27-bit position across two
// exact 24-bit integers. The remaining bits carry the tangent basis and LOD.
export function growthFrame({p:[x,y,z],normal},phase,step,style,trim=1){
 return mantleFrame(x+.096*cos(phase),y+.109,z+.07*sin(phase),normal,step*trim,style);
}

function mantleFrame(x,y,z,[u,v,w],step,style){
 const quant=t=>Math.max(0,Math.min(511,Math.round(256+320*t)));
 const depth=quant(z);
 const center=quant(x)+512*quant(y)+262144*(depth&63);
 const az=Math.round(128*Math.atan2(u,w)/tau)&127;
 const el=Math.round(63*Math.acos(Math.max(-1,Math.min(v,1)))/PI);
 return [-center,az+128*el+8192*(depth>>6)+65536*(Math.round(250*step)+32*style)];
}

// One exterior from the swollen chamber down through a flared lip. The
// pigment follows the local aperture axis, so the staggered checks sit
// flush with the growing wall instead of reading as separate beads.
export function nautilusSkin(lod){
 const step=[.12,.076,.044,.024][lod];
 const c=.539,s=.842;
 const rows=skin('nautilus',step,(body,span)=>{
  body(whorl,radii,.08,-.38);
  span([opening[0]+.135*c,opening[1]+.135*s,0],crown,.168,.18,.096);
  body(hood,hoodRadii,.08);
  for(const side of [-1,1])body([.306,.076,.111*side],[.084,.081,.046],.041);
  body([opening[0]+c*.095,opening[1]+s*.095,0],[.134,.172,.173],.045,1.002);
  for(const k of [0,.062]){
   body([opening[0]+c*k,opening[1]+s*k,0],[.194,.036,.194],.029,-.569);
  }
 },(x,y)=>{
  const along=c*(x-opening[0])+s*(y-opening[1]);
  const lip=Math.max(0,Math.min(1,(.108-along)*40));
  const ivory=.058*Math.max(0,Math.min(1,(x-.11)*5));
  return [.733+ivory+.14*lip,.646+ivory+.158*lip,.536+ivory+.194*lip];
 });
 if(!rows[0]?.etch)for(const row of rows){
  row.etch=mantleFrame(...row.p,row.normal,step,0);
  row.checkered=true;
 }
 return rows;
}
