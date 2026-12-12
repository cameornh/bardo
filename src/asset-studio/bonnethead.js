// Bonnethead anatomy in total-length units. Local +Z is forward, +X is lateral.
// Stations run from the unnotched leading edge of the shovel to the caudal socket.
// Outline and fin proportions follow the Florida Museum's Sphyrna tiburo profile.
import {Vector3} from 'three';

const stations = [
 // distance from snout, half breadth, half depth, midline height
 [0, 0, 0, .004], [.007, .047, .010, .004], [.025, .083, .018, .004],
 [.057, .112, .022, .003], [.086, .119, .023, .002], [.103, .111, .024, .002],
 [.121, .068, .030, .001], [.155, .053, .041, 0], [.205, .058, .053, .001],
 [.28, .065, .062, .002], [.35, .063, .065, .004], [.44, .056, .059, .004],
 [.54, .041, .048, .002], [.64, .026, .034, 0], [.72, .014, .021, .002],
 [.775, .010, .016, .005], [.802, 0, 0, .009],
];
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.max(0,Math.min(1,t));
const TAU=2*Math.PI;
function slope(i,k){
 const a=stations[Math.max(0,i-1)], b=stations[i], c=stations[Math.min(i+1,stations.length-1)];
 if(a===b)return (c[k]-b[k])/(c[0]-b[0]);
 if(b===c)return (b[k]-a[k])/(b[0]-a[0]);
 const l=(b[k]-a[k])/(b[0]-a[0]),r=(c[k]-b[k])/(c[0]-b[0]);
 return l*r<=0?0:2*l*r/(l+r);
}
const tangents=stations.map((_,i)=>[0,slope(i,1),slope(i,2),slope(i,3)]);
function hull(s) {
 let i=0;
 while(i+2<stations.length && s>stations[i+1][0])i++;
 const a=stations[i],b=stations[i+1],d=b[0]-a[0],u=clamp((s-a[0])/d);
 return [1,2,3].map(k=>mix(a[k],b[k],u*u*(3-2*u))+d*u*(1-u)*((1-u)*tangents[i][k]-u*tangents[i+1][k]));
}
const forward=s=>.36-s;
function surface(s,angle) {
 const [w,h,y]=hull(s);
 return new Vector3(w*Math.cos(angle),y+h*Math.sin(angle),forward(s));
}

// Each station describes the leading/trailing edges of a foil, the offset from
// the centerline, its height and half-thickness. Roots begin within the trunk.
const fins=[
 {name:'dorsal-fin',rows:[[.298,.464,0,.043,.013],[.325,.427,0,.081,.009],[.363,.412,0,.129,.005],[.395,.402,0,.154,.0016]]},
 {name:'dorsal-2',rows:[[.657,.748,0,.014,.006],[.687,.728,0,.043,.004],[.710,.718,0,.063,.0014]]},
 {name:'tail-up',rows:[[.732,.824,0,.003,.015],[.782,.879,0,.042,.009],[.868,.954,0,.092,.005],[.930,.961,0,.121,.0035],[.993,1,0,.152,.0014]]},
 {name:'tail-dn',rows:[[.751,.829,0,.008,.013],[.774,.836,0,-.020,.008],[.826,.840,0,-.058,.002]]},
 {name:'anal-fin',rows:[[.615,.728,0,-.014,.007],[.643,.699,0,-.043,.0035],[.677,.687,0,-.058,.0014]]},
];
for(const sign of [-1,1]){
 const suffix=sign<0?'l':'r';
 fins.push({name:'pec-'+suffix,paired:true,rows:[
  [.229,.348,.036,-.019,.014],[.256,.333,.076,-.023,.010],
  [.298,.347,.12,-.035,.0055],[.346,.354,.145,-.042,.0016],
 ].map(([a,b,x,y,h])=>[a,b,x*sign,y,h])});
 fins.push({name:'pelvic-'+suffix,paired:true,rows:[
  [.523,.611,.024,-.024,.007],[.548,.603,.050,-.032,.0045],
  [.590,.600,.069,-.040,.0014],
 ].map(([a,b,x,y,h])=>[a,b,x*sign,y,h])});
}
function foil(fin,v) {
 const n=fin.rows.length-1,index=Math.min(n-1,Math.floor(v*n)),t=v*n-index;
 return fin.rows[index].map((x,i)=>mix(x,fin.rows[index+1][i],t));
}
const back=[.079,.104,.094],flank=[.196,.228,.205],belly=[.685,.714,.638],iris=[.133,.119,.070],pupil=[.008,.012,.012];
const blend=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
// This runs on the interpolated surface normal, including between neighboring
// splats. Countershading must not leave a row of colored scales on smooth skin.
export const bonnetheadPigment = `
 vec3 bonnetheadPigment(float up){
  vec3 flank=vec3(${flank}),dorsum=vec3(${back}),belly=vec3(${belly});
  return mix(mix(flank,dorsum,smoothstep(-.1,.82,up)),belly,1.-smoothstep(-.94,-.18,up));
 }`;
function surfaceNormal(s,t){
 const h=.00005,lo=Math.max(0,s-h),hi=Math.min(.802,s+h);
 const along=surface(hi,t).sub(surface(lo,t)),around=surface(s,t+h).sub(surface(s,t-h));
 return along.cross(around).normalize();
}
const unit=(x,y,z)=>new Vector3(x,y,z);
function skinTemplate(fine){
 const skin=[];
 function add(p,a,b,depth,color,normal,rough=.38,bend=null){
  skin.push({p,a,b,ratio:depth/b.length(),color,normal,rough,bend});
 }
 // Flattened Gaussian surfels overlap on the same smooth envelope. Extra
 // rings resolve the abrupt turn behind the eyes without adding a head seam.
 const angles=fine?18:10;
 for(let i=1;i<stations.length;i++){
  const lo=stations[i-1][0],hi=stations[i][0],steps=Math.ceil((hi-lo)/(fine?.029:.058));
  for(let j=0;j<steps;j++){
   const ds=(hi-lo)/steps,s=lo+(j+.5)*ds;
   for(let k=0;k<angles;k++){
    const th=TAU*(k+.5*(j%2))/angles, p=surface(s,th);
    const a=surface(s+ds*.48,th).sub(surface(s-ds*.48,th)).multiplyScalar(.87);
    const b=surface(s,th+Math.PI/angles).sub(surface(s,th-Math.PI/angles)).multiplyScalar(.84);
    const normal=surfaceNormal(s,th);
    const eps=Math.min(.001,s*.4,(.802-s)*.4);
    const dnA=surfaceNormal(s+eps,th).sub(surfaceNormal(s-eps,th)).multiplyScalar(ds*.48*.87/eps);
    const dnB=surfaceNormal(s,th+.001).sub(surfaceNormal(s,th-.001)).multiplyScalar(Math.PI*.84/(angles*.001));
    const ta=a.clone().normalize(),tb=b.clone().normalize();
    const bend=[dnA.dot(ta),dnB.dot(tb),dnB.dot(ta),dnA.dot(tb)];
    add(p,a,b,.29*Math.min(a.length(),b.length()),back,normal,.44,bend);
   }
  }
 }
 // The foils are joined, chord-wide slices. Sweep and chord change together
 // along the span, including the small subterminal notch on the caudal blade.
 for(const fin of fins){
  const count=fine?26:8;
  for(let i=0;i<count;i++){
   const v=(i+.5)/count,[lead,trail,x,y,thick]=foil(fin,v);
   const low=foil(fin,i/count),high=foil(fin,(i+1)/count);
   const a=unit(0,0,(trail-lead)*.455);
   const b=unit(high[2]-low[2],high[3]-low[3],((low[0]+low[1])-(high[0]+high[1]))*.5).multiplyScalar(1.28);
   const normal=b.clone().cross(a).normalize();
   add(unit(x,y,forward((lead+trail)*.5)),a,b,thick*.88,blend(back,flank,fin.paired?.27:.12),normal,.39);
  }
 }
 // An inset core closes the polar cap at the front edge of the muzzle.
 add(unit(0,.004,forward(.057)),unit(0,0,.048),unit(.089,0,0),.014,back,null);
 if(fine)for(const side of [-1,1]){
  const p=unit(side*.1186,.005,forward(.086));
  add(p,unit(0,0,.0105),unit(0,.0078,0),.006,iris,null,.17);
  add(p.clone().add(unit(side*.0049,0,.0004)),unit(0,0,.0067),unit(0,.0055,0),.003,pupil,null,.09);
  // Five short gill openings follow the flank just ahead of the pectoral root.
  for(let i=0;i<5;i++){
   const s=.164+i*.012,th=side===1?.025:Math.PI-.025,p=surface(s,th);
   p.x+=side*.0045;
   add(p,unit(0,.0085+i*.0004,-.002),unit(0,0,.00155),.002,blend(back,flank,.10),surfaceNormal(s,th));
  }
 }
 if(fine){
  // A small transverse mouth sits behind the shovel, on the underside.
  for(let i=-5;i<=5;i++){
   const u=i/5,s=.114+.020*u*u,th=-Math.PI/2+.65*u,p=surface(s,th);
   p.y-=.002;
   add(p,unit(.005,.0024*u,-.004*u),unit(0,0,.0016),.0016,blend(flank,pupil,.50),null);
  }
 }
 return skin;
}
let nearSkin,farSkin;

// Bend the entire covering in one moving frame. Use the swim rig's local
// offsets so grabbing or teleporting an animal cannot leave its skin behind.
export function drawBonnethead(out,animal,near,density,emit,dimensions=animal){
 const patches=near?(nearSkin??=skinTemplate(true)):(farSkin??=skinTemplate(false));
 const nodes=animal.fishSpine?.nodes;
 const fx=Math.cos(animal.yaw),fz=Math.sin(animal.yaw),len=dimensions.len;
 const bank=animal.roll||0,cr=Math.cos(bank),sr=Math.sin(bank);
 let lastZ=Infinity,cx=0,cz=0,tx=fx,tz=fz;
 for(const patch of patches){
  const {p,a,b,color,normal}=patch;
  if(p.z!==lastZ){
   lastZ=p.z;
   const s=clamp(.36-p.z);
   let offset=0,gradient=0;
   if(nodes){
    const i=s<=nodes[1].s?0:s<=nodes[2].s?1:2,l=nodes[i],r=nodes[i+1];
    const ds=r.s-l.s,t=clamp((s-l.s)/ds),ll=nodes[Math.max(0,i-1)],rr=nodes[Math.min(3,i+2)];
    const dl=(r.offset-ll.offset)/(r.s-ll.s),dr=(rr.offset-l.offset)/(rr.s-l.s);
    offset=mix(l.offset,r.offset,t*t*(3-2*t))+ds*t*(1-t)*((1-t)*dl-t*dr);
    gradient=(6*t*(1-t)*(r.offset-l.offset)/ds+(1-t)*(1-3*t)*dl+t*(3*t-2)*dr)/len;
   }
   const inv=1/Math.hypot(1,gradient);
   tx=(fx+fz*gradient)*inv;tz=(fz-fx*gradient)*inv;
   cx=animal.x+fx*p.z*len-fz*offset;cz=animal.z+fz*p.z*len+fx*offset;
  }
  const side=p.x*cr-p.y*sr,as=a.x*cr-a.y*sr,bs=b.x*cr-b.y*sr;
  const row=emit(out,cx-tz*side*len,animal.y+(p.x*sr+p.y*cr)*len,cz+tx*side*len,
   (tx*a.z-tz*as)*len,(a.x*sr+a.y*cr)*len,(tz*a.z+tx*as)*len,
   (tx*b.z-tz*bs)*len,(b.x*sr+b.y*cr)*len,(tz*b.z+tx*bs)*len,
   // The continuous skin uses the tint channels for its local dorsal direction.
   patch.ratio,patch.bend?tz*sr:color[0],patch.bend?cr:color[1],patch.bend?-tx*sr:color[2],
   density,.065,1,patch.rough,0,0,.07);
  if(!row)break;
  if(color===pupil)row.retroreflection=.32;
  if(normal){
   const ns=normal.x*cr-normal.y*sr;
   row.bend=patch.bend;
   row.nx=tx*normal.z-tz*ns;row.ny=normal.x*sr+normal.y*cr;row.nz=tz*normal.z+tx*ns;
  }
 }
}

// The library version is regular editable clay. Work at a larger local scale
// to resolve the little eyes and foil tips with the studio's minimum brush size.
export function sculptBonnethead(body,addStamp,mountMark,up){
 const detail=3, length=.62*detail, datum=.11*detail;
 body.transform.scale=body.transform.scale.map(x=>x/detail);
 const spot=(s,y,x)=>[x*length,datum+y*length,forward(s)*length];
 const sculpt=(s,y,x,side,height,chord,material,blend)=>{
  addStamp('sphere','add',spot(s,y,x),[side*length,height*length,chord*length],material,blend*length);
 };
 for(let i=1;i<stations.length-1;i++){
  const [s,w,h,y]=stations[i], prev=stations[i-1][0],next=stations[i+1][0];
  const chord=Math.min(s,.802-s,1.16*Math.max(s-prev,next-s));
  sculpt(s,y,0,w,h,chord,'shark-skin',.009);
 }
 // Sculpt the load-bearing base of each fin into the body. Only the flexible
 // outer blade is a mounted stroke, so a bent fin keeps a full root.
 for(const fin of fins){
  const base=foil(fin,0),[lead,trail,x,y,thick]=foil(fin,.20);
  const side=fin.paired?Math.abs(x-base[2])*1.72:thick;
  const height=fin.paired?thick:Math.abs(y-base[3])*1.72;
  sculpt((lead+trail)*.5,y,x,side,height,(trail-lead)*.52,'shark-skin',.005);
 }
 // Paint the underside through the existing solid, preserving its outline.
 for(const s of [.083,.20,.33,.46,.59,.71]){
  const [w,h,y]=hull(s);
  addStamp('sphere','paint',spot(s,y-h*1.4,0),[w*1.30*length,h*.96*length,(s<.1?.10:.14)*length],'shark-ventrum',0);
 }
 for(const sign of [-1,1]){
  sculpt(.086,.005,sign*.116,.0055,.0065,.009,'fauna-eye-gloss',.0008);
  addStamp('sphere','paint',spot(.086,.005,sign*.121),[.004*length,.004*length,.006*length],'tapetal-eye',0);
  for(let i=0;i<5;i++){
   const s=.164+i*.012,[w,h,y]=hull(s);
   mountMark(body,'gill-'+(sign<0?'l':'r')+i,spot(s,y+.19*h,sign*w),[0,-.96,-.28],up,
    .021*length,.09,-.03,'shark-skin','ribbon',1,.68);
  }
 }
 for(const fin of fins){
  const [lead,trail,x,y]=foil(fin,.37),tip=fin.rows.at(-1);
  const root=spot((lead+trail)*.5,y,x);
  const end=spot((tip[0]+tip[1])*.5,tip[3],tip[2]);
  const axis=new Vector3(...end).sub(new Vector3(...root)),span=axis.length();
  const markUp=fin.paired?[0,1,0]:[1,0,0];
  mountMark(body,fin.name,root,axis.normalize().toArray(),markUp,span,
   Math.min(.88,(trail-lead)*length/span),0,'shark-skin','ribbon',.85,.94);
 }
}
