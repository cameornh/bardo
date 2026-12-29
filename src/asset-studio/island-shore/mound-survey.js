import {ALONG_DIR_X as X,ALONG_DIR_Z as Z} from '../coastal-climate.js';
import {barrierCell} from '../barrier-geology.js';

// Use the same lattice hash as the rest of the survey, including WebGL.
export function surveyHash(x,z){
 let n=Math.imul(x,1597334677)^Math.imul(z,3812015801);
 n=Math.imul(n^(n>>>16),2246822519);
 return ((n^(n>>>13))>>>8)/16777216;
}

// One possible settlement in the dry interval beyond each inlet. Independent
// adjacent lots share the centre's access to the shore. All coordinates are
// absolute metres along / normal to the coast, before subtracting the survey
// origin. Quantize only the key so that the shader sees the same seed.
const frequency=.18,neighbor=.54;
const cache=new WeakMap();
export function district(profile,i){
 let cells=cache.get(profile);
 if(!cells){cells=new Array(64);cache.set(profile,cells);}
 const slot=i&63;
 if(cells[slot]?.i===i)return cells[slot].sites;
 const sites=[];
 cells[slot]={i,sites};
 const key=Math.floor(Math.fround(profile[3])*8192);
 const draw=k=>surveyHash(i,key+k);
 if(draw(0)>=frequency)return sites;
 const {inlet,period}=barrierCell((i+.5)*2.7*profile[3],profile[3]);
 // Reserve a full apron and the maximum lot offset at either end.
 const lo=inlet+200,hi=(i+1)*period-200,center=lo+(hi-lo)*draw(1);
 for(const side of [0,-1,1]){
  const k=16+8*side;
  if(side&&draw(k)>=neighbor)continue;
  const a=center+side*(96+26*draw(k+1));
  const h=12.5+6*draw(k+2),r=16+.32*(h-12.5)+4*draw(k+3);
  // Keep even the foot of the fill above the wash. Allow an oblique
  // approach on either hand, facing the beach.
  const b=Math.max(r+h/.59+15,17+profile[0]+34*draw(k+4));
  // Expand an inscribed circle into a rounded oblong. The corner
  // radius, long axis and optional intermediate terrace vary separately.
  // Keep the old grade, ramp landing, sand datum and survey addresses.
  const lot=34+side*4;
  const extension=12*draw(lot),flat=.74*r*draw(lot+1);
  const width=Math.min(b-r-h/.59-10.5,Math.max(0,14*draw(lot+2)-6));
  const step=h*(.31+.33*draw(lot+3))/.59;
  // The local demand for floor space is correlated within a settlement.
  const division=.7*draw(k+7)+.3*draw(3);
  sites.push({a,b,h,r,hand:draw(k+5)<.5?-1:1,seed:draw(k+6)*16777216,side,extension,flat,width,step,division});
 }
 return sites;
}

// Finite imported fill on top of the old survey. The upper envelope keeps
// the larger height where two skirts meet, never two layers in the same
// space. Round the slope break over 2 m, with a 5 m wide graded approach.
function rounded(x){return x<=-1?0:x>=1?x:(x+1)*(x+1)*.25;}
export function fillSurface(profile,a,b){
 if(b<10||b>160)return -Infinity;
 const sites=district(profile,Math.floor(a/(2.7*profile[3])));
 let top=-Infinity;
 for(let i=0;i<sites.length;i++){
  const s=sites[i],u=(a-s.a)*s.hand,v=s.b-b;
  if(Math.abs(u)>76||Math.abs(v)>65)continue;
  const dx=Math.max(0,Math.abs(u)-s.flat-s.extension),dz=Math.max(0,Math.abs(v)-s.flat);
  const edge=Math.sqrt(dx*dx+dz*dz)+s.flat-s.r;
  const y=v-s.r,t=.86*u+.51*y,w=.86*y-.51*u;
  // Pausing the descent for a bench never steepens either adjoining bank.
  const shoulder=.59*(rounded(edge)-(s.width?rounded(edge-s.step)-rounded(edge-s.step-s.width):0));
  // Grade through a terrace as well as filling over a steeper bank.
  // The .29 / .53 longitudinal and transverse grades combine below repose.
  const path=.29*Math.max(0,t),side=.53*Math.hypot(rounded(Math.abs(w)-2.5),Math.min(0,t));
  const cut=Math.min(.59*rounded(y),path-side);
  top=Math.max(top,s.h-Math.min(Math.max(shoulder,cut),path+side));
 }
 return top;
}

export function worldSite(land,s){
 const norm=X*X+Z*Z;
 return {...s,x:(X*s.a-Z*s.b)/norm-land.x,z:(Z*s.a+X*s.b)/norm-land.z};
}

export function sitesNear(land,x,z,range){
 const out=[];
 if(!land?.barrierRunup||!land.coastProfile)return out;
 const a=(x+land.x)*X+(z+land.z)*Z,b=(z+land.z)*X-(x+land.x)*Z;
 if(b<10-range||b>160+range)return out;
 const span=2.7*land.coastProfile[3];
 for(let i=Math.floor((a-range)/span);i<=Math.floor((a+range)/span);i++){
  for(const s of district(land.coastProfile,i)){
   if((s.a-a)**2+(s.b-b)**2<=range*range)out.push(worldSite(land,s));
  }
 }
 return out;
}

// A survey shortcut, never a request to create a site. Aim obliquely
// along the beach so the neighboring summits remain visible.
export function moundView(land){
 if(!land?.barrierRunup||!land.coastProfile)return;
 const a=land.x*X+land.z*Z,span=2.7*land.coastProfile[3],mid=Math.floor(a/span);
 let best;
 for(let n=0;n<64;n++){
  for(const i of n?[mid-n,mid+n]:[mid]){
   const sites=district(land.coastProfile,i),s=sites[0];
   if(s&&(!best||Math.abs(s.a-a)<Math.abs(best[0].a-a)))best=sites;
  }
  if(best&&Math.abs(best[0].a-a)<n*span)break;
 }
 if(!best)return;
 const s=worldSite(land,best[0]);
 const offset=(u,y,v)=>[s.x+X*u-Z*v,y,s.z+Z*u+X*v];
 const first=best.find(p=>p.side===-1)??s;
 const start=first.a-s.a;
 const target=offset(start+(best.length>1?58:0),s.h*.82,0);
 const position=offset(start-(best.length>1?90:72),s.h+2, -s.b-(best.length>1?43:34));
 return {target,position};
}

export const moundGLSL=/* glsl */`
 float roundBank(float v){return v<=-1.?0.:v>=1.?v:.25*(v+1.)*(v+1.);}
 float moundSurface(float a,float b){
  if(barrierRunup<=0.||b<10.||b>160.)return -100.;
  float period=2.7*coastProfile.w,cell=floor(a/period);
  ivec2 key=ivec2(int(cell),int(floor(coastProfile.w*8192.)));
  if(landHash(key)>=${frequency})return -100.;
  float lo=surveyCenters(cell,period).x+200.,hi=(cell+1.)*period-200.;
  float center=mix(lo,hi,landHash(key+ivec2(0,1))),top=-100.;
  if(abs(a-center)>198.)return top;
  for(int j=-1;j<=1;j++){
   ivec2 k=key+ivec2(0,16+j*8);
   if(j!=0&&landHash(k)>=${neighbor})continue;
   float u=a-center-float(j)*(96.+26.*landHash(k+ivec2(0,1)));
   if(abs(u)>76.)continue;
   float h=12.5+6.*landHash(k+ivec2(0,2));
   float r=16.+.32*(h-12.5)+4.*landHash(k+ivec2(0,3));
   float centerB=max(r+h/.59+15.,17.+coastProfile.x+34.*landHash(k+ivec2(0,4)));
   float v=centerB-b;
   if(abs(v)>65.)continue;
   if(landHash(k+ivec2(0,5))<.5)u=-u;
   float y=v-r,t=.86*u+.51*y,w=.86*y-.51*u;
   ivec2 lot=key+ivec2(0,34+j*4);
   float ext=12.*landHash(lot),sideLen=.74*r*landHash(lot+ivec2(0,1));
   float edge=length(max(abs(vec2(u,v))-vec2(sideLen+ext,sideLen),vec2(0.)))+sideLen-r;
   float width=min(centerB-r-h/.59-10.5,max(0.,14.*landHash(lot+ivec2(0,2))-6.));
   float shelf=h*(.31+.33*landHash(lot+ivec2(0,3)))/.59;
   float bank=.59*(roundBank(edge)-(roundBank(edge-shelf)-roundBank(edge-shelf-width)));
   float path=.29*max(0.,t),side=.53*length(vec2(roundBank(abs(w)-2.5),min(0.,t)));
   float cut=min(.59*roundBank(y),path-side);
   top=max(top,h-min(max(bank,cut),path+side));
  }
  return top;
 }
`;
