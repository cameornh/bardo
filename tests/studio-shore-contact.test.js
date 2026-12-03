import test from 'node:test';
import assert from 'node:assert/strict';
import {WindSea} from '../src/asset-studio/ocean.js';
import {WindSand,entrainment} from '../src/asset-studio/wind-sand.js';
import {seedLibrary} from '../src/asset-studio/model.js';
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

test('successive breakers stay curved after wind has reshaped the sand for minutes',()=>{
 const wind=8.55,heading=65*Math.PI/180,sea=new WindSea(wind,65),land=new Wetland(2187),sand=new WindSand(land);
 const material=seedLibrary().materials.find(m=>m.id==='sand');
 const excess=wind-entrainment(material);
 sea.coastal={land};sea.bedHeight=(x,z)=>sand.height(x,z);
 const surf=sea.shoreBreak;
 for(let tick=1;tick<=3600;tick++){
  sand.transfer(Math.cos(heading),Math.sin(heading),excess,material,1/12);
  if(tick!==1440&&tick!==3600)continue;
  const age=tick/12;
  sea.sampleTime(age);
  assert.ok(Math.max(...sand.bed)-Math.min(...sand.bed)>.3);
  for(const tide of [-.2,0,.2]){
   sea.seaLevel=tide;
   let checked=0;
   for(let i=-250;i<250;i++){
    const sites=[surf.site(i-1),surf.site(i),surf.site(i+1)],centre=sites[1];
    const cycle=Math.round((age*centre.omega-centre.phase)/(2*Math.PI));
    for(const k of [cycle,cycle+1]){
     const events=sites.map(s=>surf.event(s,k));
     for(const phase of [-.16,0,.23]){
      const time=events[1].peak+phase*events[1].duration,rows=events.map(e=>surf.at(e,time));
      if(rows.some(r=>r[2]<.3))continue;
      // Deviation from the chord between neighbours two metres either side.
      const kink=Math.abs(rows[1][0]-(rows[0][0]+rows[2][0])/2);
      assert.ok(kink<.20,`Crest bent ${kink} m at section ${i}, tide ${tide}, bed age ${age} s`);
      checked++;
     }
    }
   }
   assert.ok(checked>2000);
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
