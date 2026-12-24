// A bounded visual approximation to a turbulent flame front. Evaluate
// wrinkles in advected world coordinates, shared between overlapping
// Gaussian puffs. No noise is seeded from the camera or frame number.
export const fireFrontGLSL=`
 varying vec3 plumePoint;
 varying vec3 cooler,shoulder;
 varying vec2 front;
 uniform vec3 drift;
 float lattice(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float billow(vec3 p){
  vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec3 u=vec3(1.,0.,0.),v=u.yxz,w=u.yzx;
  return mix(mix(mix(lattice(i),lattice(i+u),f.x),mix(lattice(i+v),lattice(i+u+v),f.x),f.y),
             mix(mix(lattice(i+w),lattice(i+u+w),f.x),mix(lattice(i+v+w),lattice(i+u+v+w),f.x),f.y),f.z);
 }
 vec4 plumeLight(vec3 lit,float r){
  if(front.x< -1.5){
   // Wind-sorted flakes and powdered ash share one patch of deposited
   // residue. Break up both its edge and the darker char inclusions.
   vec3 q=plumePoint*105.;
   float grit=.48*billow(q)+.32*billow(q*2.3)+.2*billow(q*5.1);
   float mask=smoothstep(.14,.60,grit-.082*r);
   vec3 dust=mix(vec3(.046,.038,.032),vec3(.72,.707,.65),smoothstep(.39,.68,grit));
   return vec4(dust*lit,mask*color.a);
  }
  bool flame=front.x>0.;
  vec3 p=plumePoint-drift*(flame?.53:1.);
  p*=flame?vec3(21.,10.,21.):vec3(6.4);
  float roll=billow(p);
  float folds=.54*roll+.31*billow(2.16*p.yzx+roll)+.15*billow(4.8*p.zxy+roll*1.7);
  if(!flame){
   float cloud=exp(-.47*r)*smoothstep(.08,.82,folds);
   return vec4(color.rgb*lit*(.61+folds),color.a*cloud);
  }
  float age=front.x-1.;
  float contour=.86-.42*r+2.4*(folds-.5)*(1.3+age)-.32*front.y;
  float layer=smoothstep(-.17,.28,contour);
  float temp=clamp(.81-.84*age+.50*(folds-.5)+.17*contour-.24*front.y,0.,1.);
  // Each parcel carries the spectrum it had at release. Interpolate
  // three temperature samples along the wrinkled reaction sheet.
  vec3 emission=mix(cooler,shoulder,smoothstep(0.,.57,temp));
  emission=mix(emission,color.rgb,smoothstep(.57,1.,temp));
  float luminous=smoothstep(0.,.4,max(emission.r,max(emission.g,emission.b)));
  return vec4(emission,color.a*luminous*(.91*layer+.09*exp(-.6*r))*(1.-smoothstep(3.4,6.6,r)));
 }
`;

// Visual samples of mineral residue entrained as surface char oxidises.
// They carry no additional combustible mass or heat and cannot ignite fuel.
export class AshFall{
 constructor(){this.grains=[];this.seed=147;}
 rand(){this.seed=Math.imul(this.seed,1664525)+1013904223>>>0;return this.seed/4294967296;}
 shed(site,kg,profile){
  site.ashCredit=(site.ashCredit??0)+kg;
  const amount=.000019,r=Math.min(.45,site.radius??.1);
  for(let k=0;k<6&&site.ashCredit>=amount;k++){
   site.ashCredit-=amount;
   if(this.grains.length>=192)this.grains.shift();
   const a=6.283*this.rand(),d=r*Math.sqrt(this.rand()),p=site.position;
   const up=this.rand()<.37;
   this.grains.push({x:p.x+d*Math.cos(a),y:p.y+.016,z:p.z+d*Math.sin(a),age:0,
    phase:6.283*this.rand(),vy:up?.26+.6*profile.rise:0,size:.003+.006*this.rand(),up});
  }
 }
 step(dt,sim,wx,wz){
  const sea=sim.pondSea??sim.sea;
  let count=0;
  for(const g of this.grains){
   g.age+=dt;
   if(g.age>60)continue;
   if(!g.rest){
    const drift=g.up?.51:.095;
    const v=sim.materialWorld?.air?.currents?.sample(g.x,g.y,g.z,this.velocity??={});
    g.x+=dt*drift*(v?.x??wx);
    g.z+=dt*drift*(v?.z??wz);
    g.vy+=((v?.y??0)-.38-g.vy)*(1-Math.exp(-dt*(g.up?2.3:7)));
    g.y+=dt*g.vy;
   }
   if(!g.rest||g.refresh<=g.age){
    const bed=sim.matter.groundHeight(sim,g.x,g.z);
    if(g.y<=bed+.004){g.y=bed+.004;g.rest=true;}
    else g.rest=false;
    g.refresh=g.age+.25;
    if(g.y<=(sea?.height(g.x,g.z)??-Infinity))continue;
   }
   this.grains[count++]=g;
  }
  this.grains.length=count;
 }
 draw(put){
  for(const g of this.grains){
   const s=g.size,phase=g.phase+(g.rest?0:7*g.age);
   if(g.rest){
    put(g.x,g.y,g.z,s*2.9,.0017,[.33,.31,.3],Math.min(.78,(60-g.age)*.3),0,1,0,0,-2);
   }
   const shade=.29+.24*Math.sin(g.phase);
   put(g.x,g.y,g.z,s,g.rest?.0012:s*.31,[shade,shade*.97,shade*.91],
    Math.min(.83,(60-g.age)*.3),g.rest?0:Math.sin(phase),g.rest?1:Math.cos(phase),0,0,-3);
  }
 }
}
