import {randomSequence} from '../family.js';
import {solidVolume} from './rock-shape.js';

// Sparse sites on a common bearing. The stones are quarried to a range
// of lengths independent of the present tide and sea level. Each group
// is surveyed from one terrain cell, including all the footing points.
export function court(land,i,j,size){
 if(land.coastVersion!==1)return;
 const seed=land.seed^Math.imul(i,0xcb1ab31)^Math.imul(j,0x1f123bb5)^0x7405e6;
 const rand=randomSequence(seed);
 if(rand()>.0056)return;
 const x=(i+.41+.18*rand())*size,z=(j+.41+.18*rand())*size;
 const offshore=-land.shoreDistance(x,z);
 if(offshore<111||offshore>425)return;
 const a=rand()*6.283,n=2+Math.floor(4*rand()),sites=[];
 for(let k=0;k<n;k++){
  const t=a+6.283*(k+.24*rand())/n,r=3.05+2.15*rand();
  const u=x+r*Math.cos(t),v=z+r*Math.sin(t),y=land.height(u,v);
  if(y> -7||Math.abs(land.height(u+1,v)-y)>.72||Math.abs(land.height(u,v-1)-y)>.72)continue;
  const width=1.19+.63*rand();
  sites.push({x:u,y,z:v,a:a+.15*(rand()-.5),width,h:5.7+2.96*rand()+2.5*rand()**8,
   seed:Math.floor(2147483647*rand())});
 }
 return sites.length>1?sites:null;
}

// Round courses. A 24-plane ring differs from the ideal radius by <0.86%. The capital, recessed courses and plinth
// are actual clipped volumes. The shallow incisions use the material
// coordinates preserved by mineral fracture.
export function raiseStela(sites,begin,append,item,rows){
 for(const s of sites){
  const {x,y,z,width:w,h,a,seed}=s;
  const rand=randomSequence(seed);
  const u=Math.cos(a),v=Math.sin(a),g=begin(x,z,w,0,true);
  Object.assign(g,{outcrop:true,stela:s,formation:4,roughBed:true,datum:0});
  const pigment=.84+.29*rand(),blue=.45+.24*rand();
  function course(low,high,radius,style){
   const r=radius*w,t=(high-low)*.5;
   const joint=g.indices.length;
   const tone=pigment*(.86+.18*rand());
   append(rows,g,x,y+low+t,z,[u*r,0,v*r,v*r,0,-u*r,0,t,0],
    .061*tone,.63*tone,blue*tone,.66,85,0);
   const e=rows.at(-1);
   e.planes=[[0,0,1,1],[0,0,-1,1]];
   const sides=24;
   for(let i=0;i<sides;i++){
    const phi=i*2*Math.PI/sides;
    e.planes.push([Math.cos(phi),Math.sin(phi),0,Math.cos(Math.PI/sides)]);
   }
   e.bedding=[r,t,-style,rand()];e.shoreStone=true;
   e.joint=joint;
   g.mass+=2350*solidVolume(e);
  }
  course(-.63,.45,.73,1);
  course(.45,.70,.625,2);
  const count=Math.max(3,Math.round((h-1.48)/(w*1.18)));
  const span=(h-1.48)/count;
  for(let k=0;k<count;k++){
   const at=.70+k*span;
   course(at,at+span-.127,.492-.012*k,3+(k+seed)%3);
   course(at+span-.127,at+span,.53-.012*k,1);
  }
  course(h-.78,h-.59,.561,1);
  course(h-.59,h-.23,.59,2);
  course(h-.23,h,.486,1);
  item({x,y:y+.5*h,z,r:.53*h,materialId:'limestone-ledge',label:'Carved turquoise stele'});
 }
}

// Original geometric relief: stepped frets, a split feather crest, ear
// spools, lenticular eyes, paired teeth and nested lintels. Distances
// below are fractions of a panel half-width in its own stone frame.
export const reliefGLSL=/* glsl */`
 float tablet(vec2 p,vec2 r){return max(abs(p.x)-r.x,abs(p.y)-r.y);}
 float groove(vec2 p,float style,float seed){
  p.x=abs(p.x);
  vec2 q=abs(p);
  float edge=max(q.x,q.y);
  float d=min(abs(edge-.832)-.022,abs(edge-.75)-.016);
  if(style<2.5){
   vec2 uv=vec2(fract(p.x*4.+seed)-.5,p.y*.44);
   if(style<1.5)return min(abs(abs(p.y)-.55)-.065,abs(uv.x)-.069);
   float band=abs(max(abs(uv.x),abs(uv.y))-.33)-.044;
   return min(band,min(tablet(uv-vec2(.17,.08),vec2(.19,.047)),tablet(uv-vec2(.03,-.04),vec2(.051,.132))));
  }
  if(edge>.775)return d;
  if(style<3.5){
   // A pierced sun disc with stepped, interlocking rays.
   float r=length(p);
   float tooth=abs(fract(atan(p.y,max(.0001,p.x))*1.90986)-.5);
   float ring=abs(r-.466-.108*step(.236,tooth))-.026;
   d=min(d,min(ring,abs(r-.355)-.022));
   d=min(d,min(abs(q.x+q.y-.265)-.029,r-.102));
   return min(d,abs(tablet(q-.584,vec2(.081)))-.021);
  }
  if(style>4.5){
   // Feathered zigzags curling around an inset diamond.
   float stepX=.148*floor(q.x/.148);
   d=min(d,max(abs(q.y+stepX-.535)-.031,q.x-.59));
   d=min(d,abs(q.x+q.y-.34)-.032);
   d=min(d,abs(tablet(q-.553,vec2(.125)))-.027);
   d=min(d,tablet(q-.553,vec2(.041)));
   return min(d,abs(length(p)-.134)-.025);
  }
  float eye=.25;
  vec2 e=p-vec2(eye,.113);
  e.y-=.12*e.x;
  float lens=length(e*vec2(.78,1.05));
  d=min(d,min(abs(lens-.119)-.024,lens-.056));
  vec2 ear=p-vec2(.58,-.092);
  d=min(d,min(abs(length(ear)-.127)-.023,length(ear)-.044));
  float brow=max(abs(p.y-.32-.092*step(.14,p.x)+.115*step(.49,p.x))-.031,p.x-.662);
  d=min(d,min(brow,tablet(p-vec2(.073,-.016),vec2(.024,.245))));
  vec2 mouth=p-vec2(0.,-.383);
  d=min(d,abs(tablet(mouth,vec2(.39,.119)))-.025);
  d=min(d,max(abs(fract((p.x+.047)*10.)-.5)-.138,tablet(mouth,vec2(.34,.118))));
  d=min(d,abs(tablet(p-vec2(.524,-.48),vec2(.064,.18)))-.017);
  vec2 crest=vec2(fract((p.x-.13*p.y)*(4.+floor(2.9*seed)))-.5,p.y);
  d=min(d,max(abs(crest.x)-.123,abs(crest.y-.586)-.107));
  d=min(d,abs(tablet(p-vec2(.163,-.608),vec2(.12,.043)))-.017);
  return d;
 }
 void carvedStone(vec3 p, vec3 f, vec4 block, vec3 grain, float wear,
                  mat3 frame, vec3 tint, inout vec3 pigment,inout vec3 normal){
  vec2 radial=p.xy/max(length(p.xy),.0001);
  vec3 axis=normalize(frame*(abs(f.z)>.65?f:vec3(radial,0.)));
  // Four continuous repeats around the shaft. Estimate the footprint
  // before wrapping to avoid a visible seam across the angle branch.
  vec2 uv=vec2(fract(atan(p.y,p.x)*.63661977+.5)*2.-1.,p.z);
  float pixel=1.27324*max(length(dFdx(p)),length(dFdy(p)));
  float seed=block.w;
  float d=groove(uv+.007*(grain.xy-.5),-block.z,seed);
  float width=.009+.38*min(.12,pixel);
  float visible=(1.-smoothstep(.035,.14,pixel))*(1.-smoothstep(.22,.59,abs(axis.y)));
  float cut=visible*(1.-smoothstep(-width,width,d));
  float ridge=visible*(1.-smoothstep(.0,.021+width,abs(d-.034)));
  vec3 u=normalize(frame*vec3(-radial.y,radial.x,0.)),v=normalize(frame[2]);
  float slope=visible*exp(-abs(d)*56.);
  vec2 grad=vec2(groove(uv+vec2(.004,0.),-block.z,seed)-groove(uv-vec2(.004,0.),-block.z,seed),
                 groove(uv+vec2(0.,.004),-block.z,seed)-groove(uv-vec2(0.,.004),-block.z,seed))/.008;
  normal=normalize(axis-.75*slope*(u*grad.x+v*grad.y*min(2.,block.x/block.y))+.15*(grain-.5));
  pigment=mix(tint,tint*vec3(.52,.82,.67),grain.z)*(.86+.29*grain.y+.18*wear);
  pigment=mix(pigment,vec3(.009,.065,.078),cut*.94);
  pigment+=ridge*vec3(.108,.185,.126);
 }`;
