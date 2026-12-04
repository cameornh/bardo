// Air is a visual tracer. Keep impact origins, reconstruct the swarm at
// sea time, and let the water shader attach it to the moving interface.
export const MAX_BUBBLES=1400;
function random(n){
 n=Math.imul(n^(n>>>16),0x7feb352d);
 n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
const clamp=x=>Math.min(1,Math.max(0,x));

export function entrain(sea,x,z,energy,vx=0,vz=0,secondary=false){
 if(!sea.shoreBreak||energy<.06)return;
 const sources=secondary?(sea.dropAir??=[]):(sea.impactAir??=[]);
 if(sources.length>=32)sources.shift();
 sources.push({x,z,t:sea.time,energy:Math.min(2.5,energy),vx,vz,
  id:Math.imul(Math.floor(x*931),73856093)^Math.imul(Math.floor(z*769),19349663)^Math.floor(sea.time*1000)});
}

export function bubbleEmitter(sea,eye,write){
 let count=0;
 function plume(id,x,z,age,energy,vx,vz,width=0){
  if(age<=0||age>5||count>=MAX_BUBBLES)return;
  const drift=1-Math.exp(-1.7*age);
  const cx=x+vx*drift+.011*sea.airX*age,cz=z+vz*drift+.011*sea.airZ*age;
  const fade=clamp((10-Math.hypot(cx-eye.x,cz-eye.z))/4);
  if(!fade)return;
  const size=Math.sqrt(energy),amount=Math.ceil((width?68:94)*energy);
  const speed=Math.hypot(vx,vz)||1;
  for(let i=0;i<amount&&count<MAX_BUBBLES;i++){
   const seed=id^Math.imul(i+1,83492791);
   const t=age-random(seed)*(.08+.32*width);
   if(t<=0)continue;
   const s=random(seed+1)**2;
   const radius=(.0016+.009*s)*Math.min(1.25,.65+.35*size);
   const plunge=(.12+.36*random(seed+2))*size;
   const rise=.082+.21*Math.sqrt(s);
   const depth=plunge*(1-Math.exp(-7*t))-rise*t;
   const cap=clamp(-depth/(radius*2));
   const life=Math.min(4.8,plunge/rise+.14+(.25+.65*sea.organicLoad)*random(seed+3));
   if(t>=life)continue;
   const angle=random(seed+4)*6.283185;
   const spread=(.045+.26*drift+.042*t)*size*Math.sqrt(random(seed+5));
   const along=width*(random(seed+6)-.5);
   const wobble=(1-cap)*.014*drift*Math.sin(13*t+angle);
   const px=cx+spread*Math.cos(angle)+wobble-along*vz/speed;
   const pz=cz+spread*Math.sin(angle)-wobble+along*vx/speed;
   const opacity=fade*clamp(t*18)*clamp((life-t)*5)*(.64+.32*random(seed+7));
   write(px,Math.max(depth,radius*(1-.55*cap)),pz,radius,1-.15*s-.45*cap,opacity);
   count++;
  }
 }
 for(const sources of [sea.impactAir,sea.dropAir]){
  if(sources)for(let i=sources.length-1;i>=0;i--){
   const p=sources[i];
   plume(p.id,p.x,p.z,sea.time-p.t,p.energy,p.vx,p.vz);
  }
 }
 return plume;
}

// Two advected populations, evaluated in a moving coordinate system.
// Only enumerate the cells near the eye. The extra margin accommodates
// lateral sway and makes particles invisible before a cell drops out.
export const MAX_SUSPENSION=2*11**3;
export function visitSuspension(sea,eye,pigment,write){
 const t=sea.time,wind=clamp(sea.speed/12),organic=clamp(sea.organicLoad??0);
 for(let kind=0;kind<2;kind++){
  const ox=.028*t+.12*Math.sin(.52*t),oz=.017*t+.09*Math.sin(.43*t);
  const oy=(kind?.092:-.012)*t;
  const cx=Math.floor(eye.x-ox),cy=Math.floor(eye.y-oy),cz=Math.floor(eye.z-oz);
  for(let i=cx-5;i<=cx+5;i++)for(let j=cy-5;j<=cy+5;j++)for(let k=cz-5;k<=cz+5;k++){
   // Mix coordinates in sequence so opposite octants do not repeat.
   const row=Math.imul(Math.imul(i+31,73856093)+j,19349663);
   const id=Math.imul(row+k,83492791)+Math.imul(kind,2654435761);
   const weight=clamp(6*((kind?.18+.60*wind:.47+.41*pigment+.12*organic)-random(id)));
   if(!weight)continue;
   const x=i+random(id+1)+ox,y=j+random(id+2)+oy,z=k+random(id+3)+oz;
   const size=random(id+4),sway=.09*Math.sin(t*.72+size*32);
   const d2=(x+sway-eye.x)**2+(y-eye.y)**2+(z-.6*sway-eye.z)**2;
   if(d2>=22||d2<.0144)continue;
   const d=Math.sqrt(d2),fade=clamp((22-d2)/11)*clamp((d-.12)/.32);
   // Most grains stay fine, with a long tail of larger flocs.
   const radius=(kind?.003:.0025)+(kind?.007:.0075)*size**3;
   write(x+sway,y,z-.6*sway,radius,weight*fade*(kind?.56:.27+.14*pigment),!!kind);
  }
 }
}
