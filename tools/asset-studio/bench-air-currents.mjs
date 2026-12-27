// Controlled boundary conditions on the live CPU grids, without drawing.
import {pathToFileURL} from 'node:url';
import {Vector3} from 'three';
import {MaterialAir,AIR_OXYGEN} from '../../src/asset-studio/material-air.js';
import {AirCurrents} from '../../src/asset-studio/air-current.js';
import {sharedVolume} from '../../src/asset-studio/current-remap.js';
import {FireCurrent} from '../../src/asset-studio/fire-current.js';
import {seedLibrary} from '../../src/asset-studio/model.js';
import {MaterialWorld} from '../../src/asset-studio/material-world.js';
import {FireDynamics} from '../../src/asset-studio/fire-dynamics.js';
import {heat,react,surfaceState} from '../../src/asset-studio/material-reactions.js';

function obstacle(containsPoint){
 const body={isFixed:()=>true,handle:2};
 const collider={parent:()=>body,isSensor:()=>false,containsPoint};
 return {world:{collidersWithAabbIntersectingAabb:(center,half,visit)=>visit(collider)}};
}

// A passive tracer changes the location of refinement without adding
// buoyancy. Compare the same faces immediately before and after a move.
export function wakeMove(){
 const air=new MaterialAir(),flow=new AirCurrents(),wind={speed:6,heading:0};
 const sim=obstacle(p=>(p.x-1.5)**2+(p.z-1)**2<.45**2);
 air.cell(0,0,0,true).smoke=.001;
 for(let i=0;i<16;i++)flow.advance(.125,air,wind,sim);
 const before=flow.volumes[0];
 air.cells.clear();air.cell(2,0,0,true).smoke=.001;
 flow.advance(0,air,wind,sim);
 const after=flow.volumes[0],control=new AirCurrents();
 control.advance(0,air,wind,sim);
 const fresh=control.volumes[0],g=after.grid,h=g.h;
 const offset=(after.x-before.x)/h;
 let restart=0,moved=0,count=0,initial=0,carried=0;
 for(let a=0;a<3;a++)for(const k of g.faces[a]){
  const j=k+offset,old=before.grid;
  if(k%g.stride[1]-1+offset>=old.shape[0]||!old.fluid[j]||!old.fluid[j+old.stride[a]])continue;
  const u=old.v[a][j];
  restart+=(fresh.grid.v[a][k]-u)**2;
  moved+=(g.v[a][k]-u)**2;
  initial+=(u-g.wind[a])**2;
  carried+=(g.v[a][k]-g.wind[a])**2;
  count++;
 }
 return {shift:after.x-before.x,count,restart:Math.sqrt(restart/count),moved:Math.sqrt(moved/count),
  wakeBefore:Math.sqrt(initial/count),wakeAfter:Math.sqrt(carried/count)};
}

// Two half-metre thick walls. Integrate the signed flux through the
// opening, retaining the same measurement window if one wall is removed.
export function gust(width=.5,heading=0,walls=2,speed=3,slices=1){
 const air=new MaterialAir(),flow=new AirCurrents();
 const turn=heading%180!==0,axis=turn?2:0;
 const sim=obstacle(p=>{
  const cross=turn?p.x:p.z;
  return Math.abs(turn?p.z:p.x)<.25&&(walls>0&&cross<-width/2||walls>1&&cross>width/2);
 });
 // An upwind tracer centres the same 2 × 3 × 2 m volume even in
 // the open and still controls. Do not advance or heat the tracer.
 air.cell(heading===180?0:-1,0,heading===270?0:-1,true).smoke=.001;
 let peak=0,flux=0,leak=0;
 for(let i=0;i<24;i++){
  const u=speed*Math.min(1/3+Math.min(i,23-i)/9,1);
  for(let j=0;j<slices;j++)flow.advance(.125/slices,air,{speed:u,heading},sim);
  const {grid:g}=flow.volumes[0];
  let q=0,area=0;
  for(let j=0;j<g.shape[1];j++)for(let t=0;t<8;t++){
   const k=turn?g.index(t,j,3):g.index(3,j,t),v=g.v[axis][k];
   if(!g.fluid[k])leak=Math.max(leak,Math.abs(v));
   if(Math.abs((t-3.5)*g.h)<width/2){q+=v*g.h**2;area+=g.h**2;}
  }
  if(Math.abs(q)>Math.abs(flux)){flux=q;peak=q/area;}
 }
 return {width,heading,walls,speed,slices,peak,flux,leak};
}

// Integrate flux across the sides and top of nested boxes above a floor.
// Use the same grid for a heated and a cold release of 20 mg/s of tracer.
// Oxygen is the supply at the inlet, before any surface uptake.
export function entrainment(watts,oxygen=1){
 const air=new MaterialAir(),patch=new FireCurrent(air),h=.1;
 const site={position:new Vector3(0,.065,0),area:Math.PI*.04};
 const sim={wind:{speed:0,heading:0},matter:{groundHeight:()=>0}};
 patch.create(site.position,h,sim.wind);patch.configure(sim,site.position);
 patch.interval=.125;
 const g=patch.grid,sections=[2,5,8].map(level=>({level,inflow:0,outflow:0,oxygen:0,up:0,net:0,soot:0}));
 const sides=[];
 for(const {a,k,face,sign} of g.sides)if(a!==1){
  const p=patch.locations[k],outside={...p};
  outside[a===0?'x':'z']+=sign*h;
  const cell=air.at(outside);
  cell.oxygenUsed=AIR_OXYGEN*(1-oxygen);
  sides.push({a,face,sign,y:p.y,cell});
 }
 const transfer=patch.transport.afterProjection;
 let elapsed=0;
 const sample=dt=>{
  for(const s of sections){
   for(const {a,face,sign,y,cell} of sides)if(y<s.level*h){
    const q=dt*h*h*sign*g.v[a][face];
    if(q<0){s.inflow-=q;s.oxygen-=q*air.read(cell).oxygen;}
    else s.outflow+=q;
   }
   for(let z=0;z<g.shape[2];z++)for(let x=0;x<g.shape[0];x++){
    const k=g.index(x,s.level,z),q=dt*h*h*g.v[1][k];
    s.net+=q;
    if(q>0){s.up+=q;s.soot+=q*patch.smoke[k]/h**3;}
   }
  }
  elapsed+=dt;transfer(dt);
 };
 for(let i=0;i<32;i++){
  if(i===16)patch.transport.afterProjection=sample;
  patch.deposit(site,watts/8,20e-6/8);
  for(let j=0;j<5;j++)patch.step(.025,9.81);
 }
 return sections.map(s=>({height:s.level*h,inflow:s.inflow/elapsed,outflow:s.outflow/elapsed,
  oxygen:s.oxygen/elapsed,up:s.up/elapsed,mgPerM3:s.up?1e6*s.soot/s.up:null,
  residual:(s.net-s.inflow+s.outflow)/elapsed}));
}

// Three independently reacting wood surfaces beside a fixed bank. Move
// the largest along the bank without changing its temperature or fuel.
export function fires(seconds,moving,count=3){
 const wood=seedLibrary().materials.find(m=>m.id==='wood');
 const w=new MaterialWorld([wood]),fire=w.fire=new FireDynamics(w);
 w.ground=()=>null;w.air.currents=new AirCurrents();
 const patch=w.plume.patch=new FireCurrent(w.air);
 const sim={materialWorld:w,wind:{speed:1.35,heading:0},
  matter:{groundHeight:(_,x,z)=>z>.18&&z<.6&&Math.abs(x)<.6 ? .65 : 0}};
 const nodes=[.14,.07,.055].slice(0,count).map((area,i)=>{
  const s=surfaceState(wood,'source'+i,new Vector3(0,.09,[0,1.25,-1.25][i]),area,1.2);
  s.radius=Math.sqrt(area/Math.PI);
  heat(s,(800-s.t)*s.mass*wood.heatCapacity);
  return s;
 });
 const costs=[];
 let moves=0,errorJ=0,errorKg=0,concurrent=0,overlaps=0;
 for(let i=0;i<seconds*8;i++){
  sim.time=i/8;
  if(moving)nodes[0].position.x=1.4*Math.sin(Math.PI*sim.time/2);
  const prev=patch.grid,t=performance.now();
  fire.prepare(sim);
  for(const s of nodes)react(s,w.air,w.air.at(s.position),.125,sim.wind.speed,fire);
  fire.transfer(sim,nodes,.125);w.air.advance(.125,sim.wind,sim);
  w.plume.setSources(nodes);w.plume.step(.125,sim.wind,sim);
  if(i>=16)costs.push(performance.now()-t);
  if(fire.flux.length===count)concurrent++;
  const [a,b]=w.air.currents.volumes;
  if(b&&sharedVolume(a,b)>0)overlaps++;
  if(prev&&patch.grid&&patch.grid!==prev)moves++;
  let J=patch.pendingJ+patch.outJ+patch.deliveredJ,kg=patch.pendingKg+patch.outKg;
  if(patch.grid)for(const k of patch.grid.cells){J+=patch.heat[k];kg+=patch.smoke[k];}
  errorJ=Math.max(errorJ,Math.abs(J-patch.inJ));errorKg=Math.max(errorKg,Math.abs(kg-patch.inKg));
 }
 costs.sort((a,b)=>a-b);
 return {count,moving,seconds,concurrent:concurrent/8,overlap:overlaps/8,moves,errorJ,errorKg,
  median:costs[Math.floor(.5*costs.length)],p95:costs[Math.floor(.95*costs.length)]};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 console.log('CPU • change in wake velocity (m/s RMS)',wakeMove());
 console.table([gust(1),gust(),gust(.5,0,1),gust(.5,0,0),gust(.5,90),gust(.5,180),gust(.5,0,2,0),gust(.5,0,2,3,8)]);
 console.table(entrainment(3000));console.table(entrainment(0));
 const seconds=Number(process.argv[2]??120);
 console.table([fires(seconds,false,1),fires(seconds,false),fires(seconds,true)]);
}
