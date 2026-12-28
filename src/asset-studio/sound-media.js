// Perceptual, broadband transport coefficients. Speeds are in m/s and bulk
// losses in nepers/m. Compress the impedance contrast for audible gameplay.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const air={name:'Air',speed:343,density:1.2,loss:0,treble:0,phase:'gas'};

export function acousticMedium(material){
 if(!material)return air;
 const density=Math.max(.1,material.density??1600),phase=material.phase??'solid';
 const pore=clamp(material.porosity??.12,0,1),wet=clamp(material.moisture??0,0,1);
 let speed,loss,treble;
 if(phase==='gas'){
  speed=343*Math.sqrt((material.initialTemperature??293)/293);
  loss=.001;treble=.002;
 }else if(phase==='liquid'){
  speed=clamp(1480*Math.sqrt(1000/density),600,2500);
  const drag=Math.log1p(Math.max(0,material.viscosity??.001));
  loss=.0008+.006*drag;treble=.018+.045*drag;
 }else{
  const granular=phase==='granular'?1-wet*.7:0;
  speed=clamp(Math.sqrt(Math.max(0,material.youngModulus??1e8)/density),110,6500);
  if(granular)speed=Math.max(speed,160+650*wet);
  loss=.035+.24*pore+.48*granular;
  treble=.12+1.3*pore+1.85*granular;
 }
 return {name:material.name??material.id??phase,phase,speed,density,loss,treble};
}

// Each layer occupies the space below its top down to the preceding layer.
// Relative tops handle deposits on the edited bed. Missing sea on a dry shore
// is represented by a zero-thickness layer, including along sloping rays.
export function worldLayers(view,sim){
 const bed=sim?.sandTerrain??view.sand??view.garden?.land,sea=view.sea, layers=[];
 if(bed||!sea)layers.push({material:view.groundSurface,
  height:(x,z)=>(bed?.height(x,z)??0)+(sim?.cuts?.offset(x,z)??0),
  variable:!!bed||!!sim?.cuts?.nodes?.size});
 const deposits=Array.from(sim?.matter?.beds?.values()??[]);
 for(const deposit of deposits.filter(b=>!b.liquid))
  layers.push({material:deposit.material,relative:true,variable:true,height:(x,z)=>deposit.sample(x,z)});
 if(sea)layers.push({material:view.waterMaterial??view.groundSurface,variable:true,height:(x,z)=>sea.height(x,z)});
 for(const deposit of deposits.filter(b=>b.liquid))
  layers.push({material:deposit.material,relative:true,variable:true,height:(x,z)=>deposit.sample(x,z)});
 return layers;
}

export function layerTops(layers,x,z){
 let top=-Infinity;
 return layers.map(layer=>{
  const height=layer.height(x,z);
  top=layer.relative?(Number.isFinite(top)?top:0)+Math.max(0,height):Math.max(top,height);
  return top;
 });
}

function clearances(layers,p){
 return layerTops(layers,p.x,p.z).map(top=>p.y-top);
}

// Fraction of the ears covered by liquid. Resolve thin films and the bottom
// as well as the top, so a wave behind a dune cannot change the mix on land.
export function earImmersion(layers,ear){
 const tops=layerTops(layers,ear.x,ear.z),half=.045;
 let amount=0;
 for(let i=0;i<tops.length;i++){
  if(layers[i].material?.phase!=='liquid')continue;
  const top=Math.min(ear.y+half,tops[i]),bottom=Math.max(ear.y-half,tops[i-1]??-Infinity);
  amount+=Math.max(0,top-bottom)/(2*half);
 }
 const u=clamp(amount,0,1);
 return u*u*(3-2*u);
}

// Interpolate signed height, including each crossing within a sample interval.
// Flat ground and vertical rays are exact. Use the finer profile for live
// source paths only. The same samples define the ridge and its shadow.
export function integrateMedia(from,to,layers,objects,profile,survey){
 const distance=from.distanceTo(to),delta=to.clone().sub(from);
 const run=Math.hypot(delta.x,delta.z);
 const steps=!layers.some(l=>l.variable)?1:survey?clamp(2*Math.ceil(run/.7),2,96):clamp(Math.ceil(run/2.5),1,24);
 const boundaries=[0,1],sections=[];
 let a=clearances(layers,from);
 for(let i=0;i<steps;i++){
  const b=clearances(layers,from.clone().addScaledVector(delta,(i+1)/steps));
  if(survey&&i+1<steps)for(let j=layers.length-1;j>=0;j--){
   if(b[j]<0&&profile(layers[j].material).phase!=='liquid'){
    survey.ridge.push({t:(i+1)/steps,lift:-b[j]});break;
   }
  }
  for(let k=0;k<layers.length;k++)if((a[k]<0)!==(b[k]<0))
   boundaries.push((i+a[k]/(a[k]-b[k]))/steps);
  sections.push([a,b]);a=b;
 }
 for(const span of objects)boundaries.push(span.a/distance,span.b/distance);
 boundaries.sort((a,b)=>a-b);
 let seconds=0,gain=1,trebleLoss=0,previous,first;
 for(let i=1;i<boundaries.length;i++){
  const left=boundaries[i-1],right=boundaries[i];if(right-left<1e-9)continue;
  const mid=(left+right)*.5,pos=mid*steps,k=Math.min(steps-1,Math.floor(pos)),u=pos-k;
  const [lo,hi]=sections[k];
  let medium=air;
  for(let j=0;j<layers.length;j++)if(lo[j]+(hi[j]-lo[j])*u<0){medium=profile(layers[j].material);break;}
  for(const span of objects)if(span.a<=mid*distance&&span.b>=mid*distance){medium=profile(span.material);break;}
  if(survey){
   if(medium.phase==='liquid'||medium.phase==='gas'){
    if(survey.fluid&&survey.fluid!==medium)survey.mixed=true;
    survey.fluid=medium;
   }else survey.blocked=true;
  }
  if(previous&&previous!==medium){
   const z1=previous.density*previous.speed,z2=medium.density*medium.speed;
   const coupling=4*z1*z2/(z1+z2)**2;
   // Porous and structural paths also carry a low-frequency body vibration.
   const freeSurface=(previous.phase==='gas'&&medium.phase==='liquid')||(previous.phase==='liquid'&&medium.phase==='gas');
   gain*=coupling**(freeSurface?.5:.124);
   trebleLoss-=(freeSurface?.52:.26)*Math.log(coupling);
  }
  const metres=(right-left)*distance;
  gain*=Math.exp(-medium.loss*metres);trebleLoss+=medium.treble*metres;seconds+=metres/medium.speed;
  first??=medium;previous=medium;
 }
 return {direct:distance,seconds,speed:seconds?distance/seconds:343,transmission:gain,
  cutoff:180+15300*Math.exp(-trebleLoss),listenerMedium:first??air,sourceMedium:previous??air};
}
