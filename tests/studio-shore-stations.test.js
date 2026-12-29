import test from 'node:test';
import assert from 'node:assert/strict';
import {CELL as GROUND,GroundCuts} from '../src/asset-studio/ground-tools.js';
import {solidBed} from '../src/asset-studio/island-shore/structure.js';
import {CELL,key,Pools} from '../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';

test('the cut survey bounds follow compression, relaxation and newly distant edits',()=>{
 const cuts=new GroundCuts();
 const check=(x,z)=>{
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
   const u=x+CELL*i,v=z+CELL*j;
   assert.equal(cuts.surveyOffset(u,v)||0,cuts.offset(u,v)||0);
  }
 };
 cuts.displace(-GROUND,2*GROUND,.16,1);
 check(-GROUND,2*GROUND);
 cuts.relax(.1);
 check(-GROUND,2*GROUND);
 cuts.relax(3);
 assert.equal(cuts.nodes.size,0);
 check(-GROUND,2*GROUND);
 cuts.displace(0,0,.02,.6);
 check(0,0);
 const n=cuts.node(44*GROUND,-29*GROUND);
 n.bearing=.06;n.compaction=.04;
 check(n.x,n.z);
 assert.equal(cuts.surveyOffset(n.x,n.z),-.1);
});

test('a fixed water footprint reuses spans but a changing floor still opens and closes the gap',()=>{
 let reads=0;
 const pile=(y,version)=>{
  const packets=[y+.1,y].map(h=>({position:{x:.06,y:h,z:0},radius:.05}));
  const island={bounds:{x0:.06,x1:.06,z0:0,z1:0},radius:.05,get packets(){reads++;return packets;}};
  return {version,islands:[island]};
 };
 const station={},st={shoreBed:pile(.14,1)};
 const sample=(bed,x=0,w=.06)=>solidBed(st,x,0,bed,w,station);
 assert.equal(sample(0),0);
 assert.ok(Math.abs(sample(.08)-.29)<1e-12);
 assert.equal(sample(.04),.04);
 assert.equal(reads,1);
 assert.equal(sample(.08,0,0),.08);
 assert.ok(sample(.08,.06,0)>.28);
 const field=st.shoreBed;
 field.islands=pile(.36,2).islands;field.version++;
 assert.equal(sample(.08,.06,0),.08);
 st.shoreBed=pile(.14,2);
 assert.ok(sample(.08,.06,0)>.28);
 st.shoreBed=pile(.14,undefined);
 assert.ok(sample(.08)>.28);
 st.shoreBed.islands=pile(.36).islands;
 assert.equal(sample(.08),.08);
 st.shoreBed=undefined;
 assert.equal(sample(.08),.08);
});

test('packed face order agrees with a direct neighbour walk through drying, removal and regrowth',()=>{
 const dt=1/24;
 let level=.2;
 const p=new Pools({openHeight:()=>level},()=>0);
 const m=new FaceMomentum();
 p.setTransport(m);
 // Trace entry to the pressure law before it rejects quiet or blocked faces.
 const propose=m.propose,visited=[];
 m.propose=function(k,f,...args){
  visited.push([k,f]);
  return propose.call(this,k,f,...args);
 };
 const directions=[key(1,0),key(-1,0),key(0,1),key(0,-1)];
 let swapped=false,dry=false,open=false,still=false;
 const solve=m.solve;
 m.solve=function(){
  const slots=new Map(this.slots.slice(1).map(links=>[links.column,links.slot]));
  const expected=[];
  let last=0;
  for(const c of p.cells.values()){
   const k=slots.get(c);
   swapped||=k<last;last=k;
   const active=c.finite||c.isolated||c.du||c.dw||c.diff||c.pressure||c.tx||c.tz||c.qx||c.qz;
   for(const [f,step] of directions.entries()){
    const b=p.cells.get(c.k+step);
    if(b){
     if(f%2||!(c.d||b.d))continue;
     dry||=!b.d||!c.d;
     still||=!active;
    }else{
     if(!active||!(level>0||c.carried))continue;
     open=true;
    }
    expected.push([k,f]);
   }
  }
  assert.deepEqual(visited,expected);
  visited.length=0;
  return solve.call(this);
 };
 p.activate(-5,0);
 p.activate(0,0,.3);
 const keep=p.get(0,0);
 keep.finite=1;
 for(let t=0;t<74;t++){
  // Keep the second patch wet while the first one retires underneath
  // its slots, then add the first patch back at the end of map order.
  if(t===28)p.activate(0,0,.3);
  if(t===42)p.activate(-5,0);
  if(t===44)p.fluidLoad({x:-CELL,z:0,jx:.13,jy:-.05,jz:.04,dt});
  if(t===50)level=0;
  if(t===58)level=.2;
  p.advance(dt);
  assert.ok(Math.abs(p.volume()+p.transit+p.infiltration-p.initial-p.exchange)<1e-11);
 }
 assert.ok(swapped&&dry&&open&&still,JSON.stringify({swapped,dry,open,still}));
});
