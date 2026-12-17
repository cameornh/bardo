import test from 'node:test';
import assert from 'node:assert/strict';
import {registerNursery} from '../src/asset-studio/coastal-nurseries.js';
import {collectFaunaEllipsoids,CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalGroundContact} from '../src/asset-studio/coastal-ground-contact.js';
import {faunaContact} from '../src/asset-studio/island-shore/support.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);

function nest(speciesId){
 const land={height:(x,z)=>1-.1*x+.15*z},rec={};
 const adult={speciesId,hasNest:true,nestX:.03,nestZ:-.01,phase:.5,rank:.4};
 registerNursery(rec,adult,land);
 const site=rec.nurseries[0];
 site.phase='eggs';
 const sim={land,alignNests:true,sectorRecords:new Map([[0,rec]])};
 const contact=new CoastalGroundContact(),bed=faunaContact(contact);
 const wind={version:1,driftHeight:()=>.17};
 const edits={version:1,node:(i,j)=>-.21+.019*i-.026*j};
 function draw(distance){
  const eye={x:.15,y:1.2,z:distance};
  contact.update(land,eye,wind,edits);
  return collectFaunaEllipsoids(sim,eye,68,[],bed);
 }
 return {site,sim,bed,wind,edits,draw};
}

for(const species of ['laughing-gull','royal-tern','wilsons-plover','american-oystercatcher']){
 test(species+' lining and marked eggs follow the drawn sand once across slopes, edits and camera changes',()=>{
  const {site,bed,wind,edits,draw}=nest(species);
  const laid=structuredClone(site.clutch);
  const lining=species==='laughing-gull'?26:5;
  for(const d of [.4,.4,18]){
   const rows=draw(d);
   assert.equal(rows.length,lining+7*site.plan.count);
   assert.ok(rows.every(e=>e.bedAligned));
   for(const e of rows.slice(0,lining)){
    close(e.cy-bed.height(e.cx,e.cz),.001);
    close(e.ay,.5*(bed.height(e.cx+e.ax,e.cz+e.az)-bed.height(e.cx-e.ax,e.cz-e.az)));
   }
   for(let i=0;i<laid.length;i+=7){
    const shell=rows[lining+i];
    close(shell.cy-bed.height(shell.cx,shell.cz),.018*.71);
    for(let j=1;j<=6;j++){
     const spot=rows[lining+i+j];
     close(spot.cy-shell.cy,laid[i+j][1]-laid[i][1]);
     close(spot.cx,laid[i+j][0]);close(spot.cz,laid[i+j][2]);
    }
   }
   wind.version++;edits.version++;
   wind.driftHeight=()=>-.06;
   edits.node=(i,j)=>.08-.013*i+.007*j;
  }
  site.remaining=0;
  assert.equal(draw(.4).length,lining);
  site.phase='young';
  site.children=[{natalIndex:0,hatchProgress:.5}];
  const halves=draw(.4).slice(lining);
  assert.equal(halves.length,2);
  for(const e of halves){
   assert.ok(e.bedAligned);
   close(e.cy-bed.height(e.cx,e.cz),.018*.71-.004);
  }
  assert.deepEqual(site.clutch,laid);
 });
}

test('the attending bird settles after digging without pinning a held or airborne bird',()=>{
 const land=new Wetland(2187),world=new CoastalFaunaSim(2187);
 world.spawn(land);
 const gull=world.agents.find(a=>a.speciesId==='laughing-gull'&&a.hasNest);
 const a={...gull,visibility:1,airborne:false,onPerch:false,tucked:true,state:'incubating',y:1.15};
 const sim={land:{height:()=>1},agents:[a],alignNests:true};
 const bed={land,height:()=>.81};
 const pose=()=>collectFaunaEllipsoids(sim,null,68,[],bed);
 const lowest=()=>Math.min(...pose().map(e=>e.cy));
 assert.ok(Math.abs(lowest()-.81)<.04);
 assert.equal(a.y,1.15);
 a.y=2;a.carried=true;
 assert.ok(lowest()>1.6);
 a.carried=false;a.airborne=true;
 assert.ok(lowest()>1.6);
});

test('historical scenes retain the original clutch and aquatic eggs keep their own placement',()=>{
 const {sim,draw,site}=nest('royal-tern');
 sim.alignNests=false;
 const rows=draw(.5);
 assert.ok(rows.every(e=>!e.bedAligned));
 close(rows[5].cy,sim.land.height(site.x,site.z)+site.clutch[0][1]);
 sim.alignNests=true;
 site.plan={type:'attached',count:1};
 site.y=-.4;
 const aquatic=draw(.5);
 assert.ok(aquatic.length&&aquatic.every(e=>!e.bedAligned&&Math.abs(e.cy-site.y)<.001));
});
