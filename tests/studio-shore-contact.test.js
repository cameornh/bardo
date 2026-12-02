import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CELL} from '../src/asset-studio/ground-tools.js';
import {CoastalGroundContact} from '../src/asset-studio/coastal-ground-contact.js';
import {buildSandPatchGeometry} from '../src/asset-studio/wetland-view.js';

test('a breaking swell stays on one continuous front over the offshore bar and down the coast',()=>{
 const sea=new WindSea(8.55,65),land=new Wetland(2187),sand=new WindSand(land);
 sea.coastal={land};sea.bedHeight=(x,z)=>sand.height(x,z);
 const surf=sea.shoreBreak;
 sea.sampleTime(137.981276);
 const l=surf.section(2),r=surf.section(3);
 assert.equal(l.cycle,36);assert.equal(r.cycle,l.cycle);
 const [left,right]=[l,r].map(s=>s.rows[s.cycle&1]);
 assert.ok(Math.min(left[2],right[2])>.75);
 assert.ok(Math.abs(left[0]-right[0])<.35,'A single triangle used to span over 7 m here');
 for(const tide of [-.2,0,.2]){
  sea.seaLevel=tide;
  for(const start of [-650,500])for(let i=start;i<start+100;i++){
   const a=surf.site(i),b=surf.site(i+1);
   for(const cycle of [2,11,43]){
    const e=surf.event(a,cycle),f=surf.event(b,cycle);
    const t=e.peak+.16*e.duration,aa=surf.at(e,t),bb=surf.at(f,t);
    if(Math.min(aa[2],bb[2])>.15)assert.ok(Math.abs(aa[0]-bb[0])<1,'Downshore active crest forms a spike');
   }
  }
 }
});

test('coastal contacts follow wind drift, coarse terrain triangles and the edited sand mesh',()=>{
 const contact=new CoastalGroundContact(),eye={x:0,z:0};
 const land={height:(x,z)=>.017*x*x+.024*z*z+.01*x*z};
 const wind={version:0,displacement:.15,driftHeight(){return this.displacement;}};
 contact.update(land,eye,wind);
 // First cell has corners spaced 0.375 m. Away from its vertices the displayed
 // bed differs from a fresh evaluation of the continuous procedural function.
 const step=.375,x=step*.25,z=step*.30;
 const expected=land.height(step,0)*.25+land.height(0,step)*.30;
 assert.ok(Math.abs(contact.height(x,z)-(expected+.15))<1e-10);
 wind.version++;wind.displacement=-.08;
 contact.update(land,eye,wind);
 assert.ok(Math.abs(contact.height(x,z)-(expected-.08))<1e-10);
 const edits={version:1,node:(x,z)=>x===0&&z===0?-.37:0,active:new Map([[0,[0,0]]])};
 contact.update(land,eye,wind,edits);
 const mesh=buildSandPatchGeometry(edits),points=mesh.attributes.position,indices=mesh.index.array;
 let checked=0;
 for(let i=0;i<indices.length;i+=3){
  const tri=indices.slice(i,i+3);
  if(!tri.every(k=>Math.abs(points.getX(k))<=CELL*1.001&&Math.abs(points.getZ(k))<=CELL*1.001))continue;
  let x=0,z=0,h=0;
  for(const k of tri){
   const px=points.getX(k),pz=points.getZ(k);
   x+=px/3;z+=pz/3;h+=(land.height(px,pz)+points.getY(k)+wind.displacement)/3;
  }
  assert.ok(Math.abs(contact.height(x,z)-h)<1e-6);checked++;
 }
 mesh.dispose();
 assert.ok(checked>=60);
});
