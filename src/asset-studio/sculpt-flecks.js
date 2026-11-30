// A periodic pigment layer, prepared once in the spare channel of the surface
// relief atlas. Every mark is an oriented tangent-plane Gaussian. Signed pigment
// varies the colour of the continuous skin without punching holes in the solid.
export function fleckPigment(size){
 const field=new Float32Array(size*size);
 let seed=173931;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
 for(let i=0;i<260;i++){
  const x=random()*size,y=random()*size;
  const angle=.35+.9*Math.sin(y/size*2*Math.PI)+.7*(random()-.5);
  const c=Math.cos(angle),s=Math.sin(angle),major=2.5+random()*5,minor=1+random()*1.65;
  const pigment=(random()-.5)*1.8,bound=Math.ceil(3*major);
  for(let py=Math.floor(y)-bound;py<=y+bound;py++)for(let px=Math.floor(x)-bound;px<=x+bound;px++){
   const dx=px-x,dy=py-y,u=(dx*c+dy*s)/major,v=(dy*c-dx*s)/minor;
   field[(px+size)%size+size*((py+size)%size)]+=pigment*Math.exp(-.5*(u*u+v*v));
  }
 }
 return Uint8Array.from(field,v=>Math.min(255,Math.max(0,Math.round(128+85*v))));
}

export const fleckShading=/*glsl*/`
 void pigmentFlecks(vec3 coord,vec3 normal,float strength,inout vec3 base){
  if(strength<=0.)return;
  // Continuous triplanar weights avoid a change of brushwork at projection seams.
  vec3 w=normal*normal;w*=w;w/=max(.0001,w.x+w.y+w.z);
  vec3 p=coord*1.35;
  vec3 layers=vec3(texture2D(grainMap,p.yz+vec2(.21,.38)).a,
                   texture2D(grainMap,p.zx+vec2(.62,.15)).a,
                   texture2D(grainMap,p.xy+vec2(.34,.83)).a);
  float pigment=(dot(layers,w)-.5)*2.;
  base*=exp2(strength*pigment*vec3(.93,.75,.59));
 }`;
