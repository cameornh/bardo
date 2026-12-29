// Repeat a route through the same seed and tide phases. Isolate the CPU
// loose-body work from tile generation, drawing and the ocean solve.
import assert from 'node:assert/strict';
import {Wetland} from '../../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../../src/asset-studio/coastal-props.js';
import {RollingStones} from '../../src/asset-studio/island-shore/stones.js';
import {trackRoof} from '../../src/asset-studio/shelter-geometry.js';
import {SandBearing} from '../../src/asset-studio/island-shore/sand-bearing.js';

const land=new Wetland(2187),height=(x,z)=>land.height(x,z);
const flow={x:0,y:0,z:0};
const sea={height(){return this.seaLevel;},flow:()=>flow,seaLevel:0};
const stones=sea.stones=new RollingStones(sea,height,0,0);
const soil=stones.motion.soil=new SandBearing({sandTerrain:{base:{landscape:land},height},pondSea:sea,
 groundMaterial:{density:1600,porosity:.4,friction:.6}});
const dt=1/24,cycle=144,cycles=Number(process.argv[2]??10);
assert.ok(Number.isInteger(cycles)&&cycles>0);

function visit(j,revisit){
 const count=stones.local.size;
 for(let i=-3;i<=2;i++){
  const tile=coastalPropsForTile(land,i,j,null,true,true,true);
  for(const g of tile.groups){
   if(!g.grain||g.wrackSector||!g.indices.length||g.outcrop||g.timber||g.cord||g.shaft)continue;
   const old=stones.body(g);
   const body=stones.track(g,i+','+j);
   if(revisit)assert.equal(old,body);
   trackRoof(body,tile,g);
  }
 }
 if(revisit)assert.equal(count,stones.local.size);
}

function measure(stage){
 const timings=[];
 let active=0,wide=0;
 for(let i=0;i<cycle*cycles;i++){
  const phase=2*Math.PI*(i%cycle)/cycle;
  sea.seaLevel=.2*Math.sin(phase);
  flow.x=.3*Math.cos(phase);flow.z=.6*Math.cos(phase);
  const start=performance.now();
  soil.advance(dt);stones.advance(dt);
  timings.push(performance.now()-start);
  active=Math.max(active,stones.motion.active);
 }
 for(const s of stones.local.values()){
  assert.ok(Number.isFinite(s.px+s.pz+s.floor+s.lift+s.speed+s.vy+s.rotation.length()));
  if(s.wideBed)wide++;
 }
 timings.sort((a,b)=>a-b);
 const ms=q=>+timings[Math.floor(q*timings.length)].toFixed(3);
 console.log({stage,seconds:timings.length*dt,bodies:stones.local.size,wide,active,median:ms(.5),p95:ms(.95),p99:ms(.99)});
}

visit(-3);measure('6 tiles');
visit(-4);measure('12 tiles');
visit(-2);visit(-1);measure('24 tiles');
visit(-3,true);measure('return to first 6');
