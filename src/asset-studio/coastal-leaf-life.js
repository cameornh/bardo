// Steady age distribution of the leaves retained on one shoot. Site factors
// are sampled at rooting, slow regional water and nutrient pools at display.
// These are dimensionless tissue fractions, not additional litter or uptake.
const palm={reach:1.3,salt:.33,wet:0,season:.14};
const dune={reach:.78,salt:.36,wet:0,season:1};
const marsh={reach:.34,salt:.70,wet:1,season:.84};
const traits=new Map([
 ['saw-palmetto',palm],['cabbage-palm',palm],
 ['dwarf-palmetto',{...palm,salt:.21,wet:1}],['needle-palm',{...palm,salt:.16,wet:1}],
 ['sea-oats',dune],['bitter-panic',dune],['smooth-cordgrass',marsh],
 ['needlerush',{...marsh,russet:.82}]
]);
const unit=x=>Math.max(0,Math.min(1,x));

export function leafHabitat(id,env){
 const p=traits.get(id);
 if(!p)return;
 // Water at depth can support a green crown over dry sand. Salt competes
 // with uptake even on a wet site. Litter improves local retention.
 const water=env.moisture+(1-env.moisture)*Math.exp(-Math.max(0,env.depthToWater)/p.reach);
 const salt=unit((env.salinity-p.salt)*1.8+env.saltSpray*.43);
 const supply=water*(1-.72*salt)*(.73+.27*unit(env.organicMatter));
 return [unit(1-supply+.13*env.sandMobility),p.wet,p.season,p.russet??0];
}

// The live foliage pass already uses all vertex attributes. Store the wet
// nutrient weight (0..1) below an even integer carrying 8 bits of pigment.
// Pack only after pooling, so mixed stands average both traits independently.
export function packLeafTraits(site){
 if(!site)return 0;
 return site[1]+2*Math.round(255*(site[3]??0));
}

// Order each fan separately on a multi-crown palm. Lower insertions on a
// tiller are older. Distal tissue is farther down the hydraulic path.
export function leafCohort(asset,part){
 const p=traits.get(asset.speciesId);
 if(!p)return;
 if(asset.palm){
  if(!part.id.startsWith('petiole-'))return;
  const fan=asset.parts.filter(q=>q.id.startsWith('petiole-')&&q.joint.parentId===part.joint.parentId);
  const age=(1-(fan.indexOf(part)+.5)/fan.length)*(.5+.5*asset.palm.maturity);
  return (mark,t)=>mark&&!/^(fold|fan-web)-/.test(mark.id)?0:age*(.88+.21*t);
 }
 const upper=part.id.startsWith('tip-'),length=part.stamps[0].size[1]*2;
 return (mark,t)=>{
  if(!mark)return upper ? .56+.18*t : .51+.05*t;
  if(!/^(skirt|leaf|blade|needle)-/.test(mark.id))return 0;
  const node=unit(mark.root[1]/length);
  const rank=part.id.startsWith('tussock-')?node*1.55:upper?.68+.32*node:.69*node;
  return (.12+.86*(1-unit(rank)))*(.78+.38*t);
 };
}

export const leafLifeGLSL=`
 #ifdef ISLAND_GRID
 uniform vec2 leafNutrients;
 vec3 ageLeaf(vec3 base,float rank,vec2 xz){
  if(rank<=0.||leafSite.z<=0.)return base;
  float pigment=floor(.5*leafSite.y);
  float nutrient=mix(leafNutrients.x,leafNutrients.y,leafSite.y-2.*pigment);
  float shortage=1.-smoothstep(.08,.83,nutrient);
  float winter=dot(ecoFloraB,vec4(-.14,0.,.32,.68))*leafSite.z;
  float turnover=.63+.72*leafSite.x+.62*shortage+dot(ecoFloraA.zw,vec2(.37,.46))+winter;
  // Site variation in the interval since emergence, under one leaf spacing.
  float age=rank*turnover+.16*(fract(dot(xz,vec2(.513,.387)))-.5);
  float yellow=smoothstep(.64,.99,age),cured=smoothstep(.91,1.19,age);
  float light=clamp(dot(base,vec3(.6,1.55,.23)),.49,1.15);
  vec3 green=mix(base,light*vec3(.29,.358,.102),.53);
  vec3 straw=mix(vec3(.61,.42,.19),vec3(.27,.156,.078),smoothstep(1.14,1.69,age));
  vec3 leaf=mix(mix(green,light*vec3(.47,.409,.094),yellow),light*straw,cured);
  // A darker culm keeps its own green while young. As chlorophyll fades,
  // its underlying russet pigment shows through the same ageing tissue.
  vec3 bronze=mix(base,light*vec3(.34,.075,.041),smoothstep(.43,.81,age));
  return mix(leaf,bronze,pigment/255.);
 }
 #endif
`;
