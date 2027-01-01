// Shore deposits are sampled along the shoreline, independently of the tiles
// used to stream them. Blades and branches in one fragment move together.
import {backshoreExtension,strandCenter} from './coastal-morphology.js';
import {hammockTrees,crownRadius} from './woodland-edge.js';
import {randomSequence} from './family.js';
import {ALONG_DIR_X as ax, ALONG_DIR_Z as az, INLAND_DIR_X as ix, INLAND_DIR_Z as iz} from './coastal-climate.js';

const rootOffset=.45;
const strokes={weed:12,grassWrack:3,grass:3,leaf:2,needle:3,frond:8};
const scatterRadius={grass:.44,leaf:.65,needle:1.05,frond:.86};
export function wrackEdge(x,z,form,yaw,size){
 const d=litter[form].length*size*rootOffset;
 return {x:x-d*Math.cos(yaw),z:z-d*Math.sin(yaw),r:.5*litter[form].width*size};
}
const litter = {
 grass: {id:'reed-husk', label:'Loose dune grass', length:.36, width:.011, color:[.48,.38,.21]},
 leaf: {id:'oak-leaf', label:'Curled leaf litter', length:.10, width:.023, color:[.30,.19,.094]},
 needle: {id:'pine-needle', label:'Fallen pine needles', length:.18, width:.0038, color:[.36,.24,.13]},
 frond: {id:'palmetto-frond', label:'Fallen fan frond', length:.53, width:.019, color:[.43,.32,.17]},
 grassWrack: {id:'seagrass-wrack', label:'Seagrass wrack', length:.43, width:.010, color:[.13,.145,.059]},
 weed: {id:'sargassum-wrack', label:'Sargassum seaweed wrack', length:.31, width:.012, color:[.22,.145,.048]},
};

// Sample exposed ends in the same windows as strandWrack. Keep the
// survey density bounded without favouring the first windrow in a sector.
export function sampleWrackEdges(land,start,end,center,rand,fit,limit){
 const sea=land.climate?.seaLevelOffset??0,sites=[];
 if(!land.environment||!land.shoreDistance)return sites;
 visitWrack(land,start,end,false,sea,center,(along,x,z,form,yaw,scale,age,seed)=>{
  if(along<start||along>=end)return;
  const h=land.height(x,z);
  if(h<sea+.025||h>sea+1.45)return;
  const patch=wrackEdge(x,z,form,yaw,scale);
  const y=land.height(patch.x,patch.z);
  if(y<=sea)return;
  const quality=fit(age,land.environment(patch.x,patch.z,y).moisture);
  if(!quality)return;
  const edge={...patch,y,id:'wrack/'+seed};
  sites.push({edge,x,z,origin:litter[form].id,age,quality,priority:-Math.log1p(-rand())/quality});
 });
 sites.sort((a,b)=>a.priority-b.priority);
 return sites.slice(0,limit);
}

export const litterLabels = Object.fromEntries(Object.values(litter).map(spec => [spec.id, spec.label]));

const canopyLeaves=new Map(hammockTrees.map(tree=>[tree.id,tree]));
const sourceForms = new Map([
 ...hammockTrees.map(tree=>[tree.id,'leaf']),
 ...['adams-needle','dune-sandspur','sea-oats','bitter-panic','gulf-bluestem','coastal-reed','smooth-cordgrass','needlerush','southern-cattail','maidencane','sand-cordgrass'].map(id=>[id,'grass']),
 ...['sand-live-oak','myrtle-oak','chapman-oak','beach-elder','wax-myrtle','dune-sunflower','railroad-vine','goldenaster','beach-bean','beach-croton','seabeach-amaranth','seaside-spurge','beach-evening-primrose','blanketflower','coastal-groundcherry','seaside-goldenrod','gopher-apple','dune-blueberry','woody-goldenrod','frostweed','coastalplain-honeycombhead','yaupon-holly','sand-holly','red-bay','sparkleberry'].map(id=>[id,'leaf']),
 ['sand-pine','needle'],['slash-pine','needle'],['saw-palmetto','frond'],['cabbage-palm','frond'],
]);
const leafMaterials = {...Object.fromEntries(hammockTrees.map(tree=>[tree.id,tree.leafMaterial])),'adams-needle':'glaucous-blade','coastalplain-honeycombhead':'woolly-leaf',frostweed:'elder-leaf','woody-goldenrod':'woolly-leaf','dune-blueberry':'myrtle-leaf','yaupon-holly':'myrtle-leaf','red-bay':'myrtle-leaf',sparkleberry:'myrtle-leaf','sand-holly':'myrtle-leaf','beach-elder':'elder-leaf','wax-myrtle':'myrtle-leaf','beach-evening-primrose':'woolly-leaf',blanketflower:'woolly-leaf','beach-croton':'woolly-leaf','goldenaster':'woolly-leaf','railroad-vine':'succulent-leaf','beach-bean':'succulent-leaf','seabeach-amaranth':'succulent-leaf','seaside-spurge':'succulent-leaf','coastal-groundcherry':'elder-leaf','seaside-goldenrod':'succulent-leaf'};

// Each stroke has a lifted middle and ends sampled on the local bed. Long
// ribbons curve in plan, and fallen leaves turn up at one end.
function fragment(sink, x, z, form, yaw, size, age, rng, source) {
 const spec=litter[form], len=spec.length*size;
 const budget=strokes[form];
 if(sink.remaining()<budget)return;
 const color=spec.color.map((c,i)=>(c*(1-age)+[.51,.42,.29][i]*age)*(.92+.12*rng()));
 const width=spec.width*size, rough=.56+.35*age;
 sink.begin(x,z,len*.66,Math.max(.03,len*.24));
 const stroke=(sx,sz,angle,span,w,lift,curve=0,pieces=1,startY=sink.height(sx,sz)+.001,path)=>{
  let px=sx,pz=sz,py=startY;
  for(let i=1;i<=pieces;i++){
   const t=i/pieces,dir=angle+curve*((i-.5)/pieces-.5);
   const ex=px+Math.cos(dir)*span/pieces,ez=pz+Math.sin(dir)*span/pieces;
   const ey=sink.height(ex,ez)+.001+lift*((form==='leaf'?.18:0)*t+Math.sin(Math.PI*t));
   sink.ribbon(px,py,pz,ex,ey,ez,w*(1-.38*t),Math.max(.0015,w*.22),color,rough);
   if(path)path.push([ex,ey,ez]);
   px=ex;pz=ez;py=ey;
  }
 };
 const dx=Math.cos(yaw),dz=Math.sin(yaw);
 const bx=x-dx*len*rootOffset,bz=z-dz*len*rootOffset;
 if(form==='frond'||form==='needle'){
  const n=form==='frond'?7:3,fan=form==='frond'?1.8:.40;
  let sx=bx,sz=bz,sy=sink.height(sx,sz)+.001,fanLength=len;
  if(form==='frond'){
   const junction=[];
   stroke(sx,sz,yaw,len*.33,width*.38,.018,0,1,sy,junction);
   [sx,sy,sz]=junction[0];fanLength*=.67;
  }
  for(let i=0;i<n;i++)stroke(sx,sz,yaw+fan*(i/(n-1)-.5),fanLength*(.7+.3*rng()),width,.009,0,1,sy);
 }else{
  const bend=(rng()-.5)*1.9;
  const spine=form==='weed'?[]:undefined;
  stroke(bx,bz,yaw,len,spine?width*.63:width,len*(.015+.055*rng()),bend,form==='leaf'?2:3,undefined,spine);
  if(spine){
   for(let i=0;i<3;i++){
    const [xx,yy,zz]=spine[i],side=i%2===0?1:-1,dir=yaw+side*(.52+.56*rng());
    const reach=len*(.18+.15*rng());
    const tip=[];
    stroke(xx,zz,dir,reach,width*.68,.013,0,1,yy,tip);
    const [ex,ey,ez]=tip[0];
    stroke(ex,ez,dir+.55*side,len*(.10+.065*rng()),width*1.55,.008,0,1,ey);
    // Small floats sit on a branch beside its flattened blade.
    const bead=len*(.013+.012*rng());
    sink.ribbon(ex,ey,ez,ex+bead*Math.cos(dir-side),ey+bead,ez+bead*Math.sin(dir-side),bead*.78,bead*.73,color,rough);
   }
  }
 }
 sink.end(x,z,len*.66,leafMaterials[source]??spec.id,spec.label,source);
}

export function wrackLoad(seed,along){
 const supply=i=>randomSequence((Math.imul(i,0x9e3779b1)^seed^0x42dcbe1)>>>0)();
 const u=along/24,k=Math.floor(u),t=u-k,left=supply(k);
 return left+(supply(k+1)-left)*t*t*(3-2*t);
}

// A heavy landing leaves a ridge of tangled rafts. Interpolate the supply
// over tens of metres, then let small gaps open towards the ends of the ridge.
// Sample in alongshore metres so streaming order cannot move the rafts.
export function wrackBanks(land,x0,z0,tileSize,sea,wrackCenter,sink){
 const ox=land.x??0,oz=land.z??0;
 const a0=ax*(x0+ox)+az*(z0+oz),step=.71;
 for(let i=Math.floor((a0+az*tileSize)/step);i<=Math.floor((a0+ax*tileSize)/step);i++){
  const rng=randomSequence((Math.imul(i,0x4f1bbcdc)^land.seed^0xd389ab)>>>0);
  const along=(i+.18+.64*rng())*step;
  const load=wrackLoad(land.seed,along);
  const fill=Math.max(0,(load-.35)/.65);
  if(rng()>fill*1.65)continue;
  const d=wrackCenter(along,sea)+.16*Math.sin(along*.91)+(.14+.52*fill)*(rng()+rng()-1);
  const bx=ax*along-ox,bz=az*along-oz,shift=d-land.shoreDistance(bx,bz);
  // Follow the upper wash on the actual slope. Keep yesterday's higher,
  // drier strandline for the individual blades and storm fragments.
  let x=bx+ix*shift,z=bz+iz*shift;
  const target=sea+.37+.095*Math.sin(along*.32)+.065*(rng()+rng()-1);
  for(let pass=0;pass<2;pass++){
   const delta=Math.max(-4,Math.min(4,(target-land.height(x,z))*7));
   x+=ix*delta;z+=iz*delta;
  }
  if(x<x0||x>=x0+tileSize||z<z0||z>=z0+tileSize)continue;
  const h=land.height(x,z);
  if(h<sea+.025||h>sea+1.45)continue;
  const size=(.24+.85*fill)*(.73+.45*rng()),count=4+Math.floor(size*4);
  if(sink.remaining()<count)continue;
  const angle=Math.atan2(az,ax)+Math.atan(wrackCenter(along+.5,sea)-wrackCenter(along-.5,sea));
  const brown=.08+.075*rng(),gold=.46+.19*rng();
  sink.begin(x,z,.62*size,.9*size*size);
  for(let j=0;j<count;j++){
   const core=j===0,twig=j>=5;
   const a=angle+(rng()-.5)*(core?.4:3.1);
   const span=size*(core?.43:twig?.12+.16*rng():.15+.21*rng());
   const dx=Math.cos(a)*span,dz=Math.sin(a)*span;
   const lateral=core?0:(rng()-.5)*size*.81,offset=core?0:(rng()-.5)*size*.77;
   const px=x+ix*lateral+ax*offset,pz=z+iz*lateral+az*offset;
   const width=size*(core?.235:twig?.013+.025*rng():.09+.11*rng());
   const depth=size*(core?.066:twig?.013:.044+.062*rng());
   const value=brown*(core?.66:twig?1.6+.75*rng():.85+.63*rng());
   const base=twig?.004:depth*.46;
   sink.ribbon(px-dx,land.height(px-dx,pz-dz)+base,pz-dz,
    px+dx,land.height(px+dx,pz+dz)+base+(twig?.10*size:0),pz+dz,
    width,depth,[value,gold*value,.166*value],.93);
  }
  sink.end(x,z,.62*size,litter.weed.id,litter.weed.label,'strandline');
  // Loose blades trail off either side of the compacted centre.
  if(rng()<.47 && sink.remaining()>=3){
   const off=(rng()<.5?-1:1)*(.46+.71*rng())*size;
   const sx=x+ix*off,sz=z+iz*off;
   fragment(sink,sx,sz,'grassWrack',angle+2*rng()-1,.52+.58*rng(),.13,rng,'strandline');
  }
 }
}

export function strandWrack(land, x0,z0, tileSize, bay, sea, wrackCenter, sink) {
 const ox=land.x??0,oz=land.z??0;
 const a0=ax*(x0+ox)+az*(z0+oz),aMin=a0+az*tileSize,aMax=a0+ax*tileSize;
 visitWrack(land,aMin,aMax,bay,sea,wrackCenter,(along,x,z,form,angle,size,age,pieceSeed,row)=>{
  if(x<x0||x>=x0+tileSize||z<z0||z>=z0+tileSize)return;
  const h=land.height(x,z);
  if(h<sea+.025||h>sea+1.45)return;
  fragment(sink,x,z,form,angle,size,age,randomSequence(pieceSeed),row>0?'storm line':'strandline');
 });
}

// Prop tiles and the animal survey sample the same individual landings.
// Keep the caller's spatial bounds separate from the landing sequence.
export function visitWrack(land,aMin,aMax,bay,sea,wrackCenter,visit){
 const ox=land.x??0,oz=land.z??0;
 // Independent, overlapping throws of wrack leave clean stretches between them.
 // Sample the identical event on either side of a tile edge, with one owner per strand.
 const intervals=bay?[8]:land.coastProfile?[8,15,22]:[8,15];
 for(const [row,interval] of intervals.entries()){
  for(let bin=Math.floor((aMin-8)/interval);bin<=Math.floor((aMax+8)/interval);bin++){
   const seed=Math.imul(bin,1597334677)^Math.imul(1+row+(bay?2:0),2246822519)^land.seed;
   const r=randomSequence(seed>>>0);
   if(r()<(row>0?.50:.26))continue;
   const center=(bin+r())*interval,span=1.4+5.4*r(),turn=r()-.5;
   const age=row===2?.78+.21*r():row===1?.56+.32*r():.04+.34*r();
   const n=6+Math.floor(13*r());
   for(let i=0;i<n;i++){
    const u=r()+r()-1,along=center+u*span;
    let line;
    if(bay)line=232+2.4*Math.sin(along*.11);
    else if(row===0)line=wrackCenter(along,sea);
    else if(land.coastProfile)line=strandCenter(along,backshoreExtension(land.coastProfile,along),row===2);
    else line=18.2+sea*4;
    const d=line+turn*u*u+(.12+.35*(1-Math.abs(u)))*(r()+r()-1);
    const baseX=ax*along-ox,baseZ=az*along-oz;
    const shift=d-land.shoreDistance(baseX,baseZ),x=baseX+ix*shift,z=baseZ+iz*shift;
    const form=!bay&&r()<.48?'weed':'grassWrack';
    const angle=Math.atan2(az,ax)+(r()<.5?Math.PI:0)+turn*u+(r()+r()-1)*1.15;
    const size=.60+1.04*r(),pieceSeed=Math.floor(r()*4294967296);
    visit(along,x,z,form,angle,size,age,pieceSeed,row);
   }
  }
 }
}

export function shedLitter(land, crowns, logs, rng, sea, sink, sampleArea=false) {
 if(!crowns.length&&!logs.length)return;
 const wind=Math.atan2(land.windDirZ??iz,land.windDirX??ix);
 // Put a small lee deposit against obstacles; wood and its catch remain
 // separate physical objects when either is picked up or uncovered.
 for(const log of logs){
  if(log.r<.68||sink.remaining()<9)continue;
  const reach=Math.min(.32,log.r*.27);
  const shore=land.shoreDistance(log.x,log.z);
  const caught=shore<27||shore>218?'grassWrack':sourceForms.get(log.source)??'grass';
  for(let i=0;i<3;i++){
   const a=wind+(rng()-.5)*1.8,rad=reach+.18*rng();
   const x=log.x+rad*Math.cos(a),z=log.z+rad*Math.sin(a);
   if(land.height(x,z)>sea+.035)
    fragment(sink,x,z,caught,a+(rng()-.5)*1.6,.5+.52*rng(),.48+.3*rng(),rng,'driftwood');
  }
 }
 // A tile holds only a sample of the leaves that fell there. When
 // crowded, thin the whole survey by the same fraction so a low herb
 // and a broad tree compete by lit area, independent of roster order.
 // Historical scenes retain the earlier cyclic batches per plant.
 const radius=(site,form)=>(crownRadius(canopyLeaves.get(site.speciesId),site)??scatterRadius[form])*(site.size??1);
 const load=(site,reach)=>.42*reach*reach*(site.light??1);
 let fraction=1;
 if(sampleArea){
  let demand=0;
  for(const site of crowns){
   const form=sourceForms.get(site.speciesId);
   if(form&&site.y>sea+.045)demand+=load(site,radius(site,form))*strokes[form];
  }
  if(!demand)return;
  fraction=Math.min(1,sink.remaining()/demand);
 }
 // A deterministic cyclic start samples a different portion of each colony.
 const start=Math.floor(rng()*crowns.length);
 for(let j=0;j<crowns.length&&sink.remaining()>=3;j++){
  const site=crowns[(start+j)%crowns.length],form=sourceForms.get(site.speciesId);
  if(!form||site.y<=sea+.045)continue;
  const canopy=canopyLeaves.get(site.speciesId);
  const reach=radius(site,form);
  const scale=canopy?canopy.leafLength/litter.leaf.length:1;
  // A sparse sample of retained fall, proportional to lit leaf area.
  // Draw counts by stochastic rounding, so a sapling can shed nothing.
  const q=sampleArea?Math.floor(rng()+fraction*load(site,reach)):
   form==='frond'?1:2+Math.floor(rng()*4);
  if(!q)continue;
  const lee=wind+(rng()-.5)*2.0;
  for(let i=0;i<q;i++){
   const angle=lee+(rng()+rng()-1)*1.9,radius=reach*(.08+.95*rng());
   const x=site.x+radius*Math.cos(angle),z=site.z+radius*Math.sin(angle);
   if(land.height(x,z)<=sea+.025)continue;
   fragment(sink,x,z,form,lee+(rng()-.5)*3.4,scale*(.66+.75*rng()),.20+.57*rng(),rng,site.speciesId);
  }
 }
}
