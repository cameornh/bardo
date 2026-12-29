// Fixture for bench-pool-exchange --mixed. Prescribe the same boundaries
// for each checkout, including the launch state, never the contact pairs.
import assert from 'node:assert/strict';

export async function mixedSwash(base,stones,land,dt,observe){
 const load=name=>import(new URL('island-shore/'+name+'.js',base));
 const {RockContacts}=await load('rock-contact');
 const {TimberSwash}=await load('timber-swash');
 const {jointPlanes}=await load('rock-shape');
 const {bindCase}=await load('case-contact');
 const {gels}=await load('gels');
 // Initial placements use the uncut beach. The solver samples the
 // edited floor from the four surrounding water stations each tick.
 const {motion,sea}=stones,bed=land.height;
 // Passive moving targets use the animal envelope and recoil solver.
 // No decisions, streaming or publication timing in the paired replay.
 const animal=(x,y,z,vx)=>({x,y,z,vx,vy:0,vz:0,len:.08,width:.057,height:.055,emerged:true,alive:true});
 const agents=[animal(.04,.37,.09,0)];
 for(let i=-20;i<20;i++)for(let j=-10;j<10;j++)
  agents.push(animal(i*.19,.25+.07*Math.cos(i+j),j*.19,.025*Math.sin(i-2*j)));
 const sim={materialWorld:{palette:new Map()}},dynamicGroups=new Map();
 const props=motion.props={view:{garden:{fauna:{sim:{agents,sectorRecords:new Map()}}},activePhysics:sim},land,dynamicGroups};
 const shore=sim.shore={sim,props,land,sea,stones};
 const rocks=motion.rocks=new RockContacts(shore);
 const timber=motion.timber=shore.timber=new TimberSwash(shore);
 // A tilted jointed shelf and a fixed length of driftwood straddle the
 // tracks of loose stones. Both are external supports in this experiment.
 const slab={cx:-1.25,cy:bed(-1.25,.23)+.025,cz:.23,ax:.36,ay:.03,az:0,
  bx:0,by:0,bz:.23,nx:-.008,ny:.095,nz:0,boundR:.54};
 slab.planes=jointPlanes(slab);
 const shelf={id:0,outcrop:true,indices:[0],x:slab.cx,z:slab.cz,r:slab.boundR};
 const tile={groups:[shelf],ellipsoids:[slab]};
 props._loadTile=()=>tile;
 rocks.shelf('ledge',tile,shelf);
 const log={id:0,x:1.22,z:-.47,baseH:bed(1.22,-.47)+.045,timber:true,fixed:true,r:.31,indices:[0],mass:3};
 timber.track('wood',log);
 dynamicGroups.set('wood:0',{g:log,dx:0,dy:0,dz:0,supported:true,tile:{ellipsoids:[
  {cx:log.x,cy:log.baseH,cz:log.z,ax:.25,ay:0,az:.04,nx:0,ny:.055,nz:0}
 ]}});
 const add=(x,z,h,attributes)=>stones.track({x,z,baseH:bed(x,z),grain:{
  thickness:h,length:h*1.6,relativeDensity:2.6,ux:1,uz:0,slopeX:0,slopeZ:0,...attributes
 }});
 // Most of the strand lies above the water. Leave sleeping neighbours
 // in the same list throughout changes in sea level.
 for(let i=-9;i<=9;i++)for(let j=0;j<=10;j++)
  add(.226*i,4*j-.21,.022+.008*((i+2*j+20)%5),{stone:true});
 for(const [gel,z] of [['wrack-gel',-.79],['slick-film',.77]]){
  const sections=Array.from({length:8},(_,section)=>add(.033*section-.11,z,.013,
   {gel,section,matKey:gel,relativeDensity:gels[gel].density,length:.092}));
  sections[0].mat.active=true;
  for(const s of sections){s.peeled=true;s.lift=.025;}
 }
 const totals={};
 // The standalone run checks the workload. Leave observers off in
 // timed two-checkout comparisons, including on the reference build.
 if(observe)motion.observeContacts=row=>{
  for(const [k,v] of Object.entries(row))totals[k]=(totals[k]??0)+v;
 };
 let recoil=false;
 return {
  prepare(tick){
   if(tick>=140||tick%10)return;
   const n=tick/10,x=[0,-1.22,1.18,.035][n%4],z=[.09,.235,-.47,.77][n%4]+n*.0001;
   const s=add(x,z,.011+.002*(n%3),{stone:true});
   s.lift=.56-bed(x,z);s.vy=-1.7;s.vx=.19;s.speed=.19;
   // A spinning valve falls alongside each stone. Its sweep sets a
   // finer cadence only while there is a candidate within reach.
   const u=x+.031,h=.007,baseH=bed(u,z);
   const valve=add(u,z,h,{length:.048});
   bindCase(valve,{x:u,z,baseH},[{cx:u,cy:baseH+h/2,cz:z,
    ax:.024,ay:0,az:0,bx:0,by:.0035,bz:0,nx:0,ny:0,nz:.018}]);
   valve.lift=s.lift;valve.vy=-1.65;valve.vx=.15;valve.speed=.15;valve.wy=36;
  },
  record(){
   for(const a of agents){
    if(a.recoil)recoil=true;
    a.x+=dt*a.vx;a.y+=dt*a.vy;a.z+=dt*a.vz;
   }
  },
  state(){
   const targets=new Float64Array(agents.length*6);
   let i=0;
   for(const a of agents){
    targets[i++]=a.x;targets[i++]=a.y;targets[i++]=a.z;
    targets[i++]=a.vx;targets[i++]=a.vy;targets[i++]=a.vz;
   }
   assert.ok(targets.every(Number.isFinite));
   const links=[...motion.mats.deposits.values()].flatMap(m=>m.edges.map(e=>[e.rest,e.creep,e.damage,e.broken]));
   return [targets,links,shore.contactHeatJ,motion.active,motion.pairs.length,rocks.near.length,timber.pairs.length];
  },
  verify(){
   assert.ok(recoil,'missing wildlife recoil');
   if(motion.observeContacts){
    console.log('Mixed workload',totals);
    for(const key of ['overlaps','links','rockHits','surfaceHits','recoils','projections','patches'])
     assert.ok(totals[key]>0,'missing '+key);
   }
  }
 };
}
