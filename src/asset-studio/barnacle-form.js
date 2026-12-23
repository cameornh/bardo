import {Vector3 as V} from 'three';

const {sin,cos,abs,PI,min,max}=Math;
export function shellFrame(a){
 const n=new V(a.nx,a.ny,a.nz);
 const u=new V(cos(a.yaw),0,sin(a.yaw));
 u.addScaledVector(n,-n.dot(u)).normalize();
 const v=new V().crossVectors(n,u);
 const r=a.len*.5,h=a.height;
 const pos=(x,y,z)=>new V(a.x,a.y,a.z).addScaledVector(u,x*r).addScaledVector(n,(y-.5)*h).addScaledVector(v,z*r);
 const radial=t=>u.clone().multiplyScalar(cos(t)).addScaledVector(v,sin(t));
 return {n,u,v,r,h,pos,radial};
}

// Three long pairs of branched feeding legs. Their backs bow under the
// stroke. Both the hand and drawing sample the solved aperture and bend.
export function cirri(a,frame){
 const {pos}=frame,out=[];
 if(a.plume<.06)return out;
 const t=a.plume;
 for(const side of [-1,1])for(let i=-1;i<=1;i++){
  const path=[];
  for(let j=0;j<=4;j++){
   const f=j*.25,bend=t*f;
   const curve=a.sweep*(.24+.76*f)+.35*f*f;
   path.push(pos(i*.12+bend*(i*.26+curve),.78+bend*(1.13-.3*curve*curve-.09*i*i),side*(.045+bend*.48)));
  }
  out.push(path);
 }
 return out;
}

export function drawBarnacles(list,camera,limit,out,oval,span,record,pixels,outside){
 for(const a of list){
  if(!a.alive)continue;
  const distance=camera?Math.hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
  if(distance>limit||distance>14||outside?.(a))continue;
  const width=pixels&&distance?pixels*a.len/distance:100;
  if(width<.48)continue;
  const first=out.length,frame=shellFrame(a),{u,v,r,pos,radial}=frame;
  function plate(p,q,across,w,thickness,color,soft=.082){
   const x=q.clone().sub(p).multiplyScalar(.62),s=across.clone().normalize().multiplyScalar(r*w);
   const c=p.clone().lerp(q,.5);
   oval(out,c.x,c.y,c.z,x.x,x.y,x.z,s.x,s.y,s.z,thickness/w,...color,1,soft,a.wet,.65);
  }
  const age=.91-.22*a.rank;
  if(width<3){
   plate(pos(-.73,.44,0),pos(.73,.44,0),v,.88,.51,[.61*age,.56*age,.44*age]);
  }else{
   // Six parietes narrow around a flattened diamond-shaped opening.
   const fine=width>30,steps=fine?5:width>10?3:1;
   const ivory=(s)=>[s*age,s*age*.918,s*age*(.74+.066*a.rank)];
   plate(pos(-.73,.19,0),pos(.73,.19,0),v,.88,.31,ivory(.47));
   plate(pos(-.48,.69,0),pos(.48,.69,0),v,.46,.22,[.071,.047,.028]);
   for(let k=0;k<6;k++){
    const tint=.87+.119*sin(13.29*k+39*a.rank);
    for(let i=0;i<steps;i++){
     const f=(i+.5)/steps-.5,t=(k+f)*PI/3,c=cos(t),s=sin(t);
     const base=1+.043*sin(3*t+a.rank*12)+.036*cos(7*t);
     const lip=1/(abs(c)*1.43+abs(s)*1.89);
     const top=.85+.14*(1-abs(f)*2)+.049*sin(4*t+10*a.rank);
     const pt=h=>{const d=base*(1-h)+lip*h;return pos(c*d+h*.064,h*top,s*d);};
     const across=radial(t+PI/2);
     if(steps===1)plate(pt(.13),pt(.84),across,.48,.183,ivory(tint*.86));
     else{
      const shade=tint*(1-.33*abs(f)**2-.18*(i===steps-1));
      plate(pt(.055),pt(.74),across,.83/steps,.096,ivory(.86*shade));
      plate(pt(.29),pt(.93),across,.64/steps,.084,ivory(shade));
      if(fine){
       plate(pt(.822),pt(1),across,.089,.054,ivory(1.06*shade));
       for(const h of [.24+.015*sin(k),.47+.04*sin(3*k)]){
        const p=pt(h).addScaledVector(radial(t),.092*r);
        const d=across.clone().multiplyScalar(r*.099);
        plate(p.clone().sub(d),p.clone().add(d),frame.n,.016,.018,ivory(.74*shade));
       }
      }
     }
    }
   }
   // Paired scuta and terga slide apart, leaving a real gap for feeding.
   for(const side of [-1,1])for(const end of [-1,1]){
    const gap=.13+.21*a.openness;
    const p=pos(.03,.877-.117*a.openness,side*gap);
    const q=pos(.064+end*.49,.863,side*gap*.73);
    plate(p,q,v,.148,.087,ivory(end<0?.54:.68));
    if(fine)for(let j=0;j<4;j++){
     const base=p.clone().lerp(q,j*.24);
     plate(base.clone().addScaledVector(v,-side*.075*r).addScaledVector(frame.n,.077*r),
      base.clone().addScaledVector(v,side*.112*r).addScaledVector(frame.n,.049*r),u,.016,.016,ivory(.83));
    }
   }
   if(width>6)for(const path of cirri(a,frame)){
    for(let i=1;i<path.length;i++){
     const p=path[i-1],q=path[i];
     span(out,p.x,p.y,p.z,q.x,q.y,q.z,r*(.047-.007*i),.46,.29,.137,.94,.14,a.wet);
     if(fine&&i>1)for(const side of [-1,1])for(let k=0;k<5;k++){
      const start=p.clone().lerp(q,k/5);
      const end=start.clone().addScaledVector(u,side*r*(.11-.009*k)).addScaledVector(frame.n,r*.113);
      span(out,start.x,start.y,start.z,end.x,end.y,end.z,r*.006,.72,.56,.32,.72,.22,a.wet);
     }
    }
   }
  }
  record?.(a,first,out.length);
 }
}
