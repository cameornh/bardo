import assert from 'node:assert/strict';
import test from 'node:test';
import {Color,InstancedBufferAttribute} from 'three';
import {MatterView,sandWetness} from '../src/asset-studio/matter-view.js';
import {beachSandSurface} from '../src/asset-studio/wetland-view.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {bindBedload} from '../src/asset-studio/shore-bedload.js';
import {displayedLobe} from '../src/asset-studio/island-shore/prop-contact.js';

test('held and deposited beach sand track the live ground palette, with independent volume-weighted wetness',()=>{
 const groundSurface={id:'sand',phase:'granular'};
 const terrain={uniforms:{color:{value:new Color('#e8dec8')},grainMap:{value:{}},properties:{value:{}}},
  fragmentShader:'gl_FragColor=vec4(groundColor,1.);'};
 const view={islandShore:true,groundSurface,garden:{sandSurface:deposit=>beachSandSurface(terrain,deposit)}};
 const matter=new MatterView(view);
 const held=matter.material(groundSurface,false,.03),placed=matter.material(groundSurface,false,0,true);
 assert.equal(held.transparent,false);
 assert.equal(placed.transparent,true);
 for(const [name,u] of Object.entries(terrain.uniforms)){
  assert.equal(held.uniforms[name],u);
  assert.equal(placed.uniforms[name],u);
 }
 held.uniforms.pileWet.value=sandWetness([{radius:2,shoreWet:.25,group:{wet:1}},{radius:1,group:{surfaceMoisture:.7}}],1);
 close(held.uniforms.pileWet.value,.3);
 assert.equal(placed.uniforms.pileWet.value,-1);
 assert.equal(sandWetness([{radius:1,shoreWet:0}],1),0);
 assert.equal(sandWetness([{radius:1}],.72),.72);
 assert.equal(terrain.uniforms.color.value.getHexString(),'e8dec8');
 assert.equal(terrain.uniforms.pileWet,undefined);
 held.dispose();placed.dispose();
});

function lobe(g,x,y){
 return {anchor:g,cx:x,cy:y,cz:0,ax:.08,ay:0,az:0,bx:0,by:0,bz:.03,nx:0,ny:.01,nz:0,boundR:.08,maxRange:68};
}
function fixture(height,wrack=false){
 const g={baseH:0,x:0,z:0,indices:[0,1],itemIndices:[],wrackBank:wrack,wrackSector:wrack?'gulf:0':null};
 const rows=[lobe(g,-.2,.08),lobe(g,.2,.08)];
 const load=bindBedload({ellipsoids:rows},g);
 if(wrack)rows.push({...rows[1],matStem:rows[1]});
 const bedShift=new InstancedBufferAttribute(new Float32Array(rows.length),1);
 const props={view:{islandShore:true},contact:{update:()=>true,height},contactStamp:0,
  mesh:{geometry:{attributes:{bedShift},userData:{rows}}},softMesh:{geometry:{userData:{}}}};
 const update=()=>{CoastalPropsView.prototype.updateContact.call(props);return [...bedShift.array];};
 return {g,rows,load,update};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);

test('each sliding wrack lobe follows the local bed, including its fine fronds, shadow and pickup',()=>{
 const {g,rows,load,update}=fixture(x=>x>.15?.02:0,true);
 load.drawSize=.5;load.pose.dx=.1;
 const offsets=update();
 close(offsets[0],-.038);close(offsets[1],-.018);close(offsets[2],offsets[1]);
 const picked=displayedLobe(rows[1],{});
 close(picked.cx,.2);close(picked.cy,.022);
 assert.equal(rows[1].cy,.08);
 assert.deepEqual(update(),offsets);
 for(const manual of [{held:true},{onSand:true},{sleeping:false,supported:false}]){
  g.manual=manual;
  assert.deepEqual(update(),[0,0,0]);
  close(displayedLobe(rows[1],{}).cy,.04);
 }
});

test('a loose shell or stone seats as one rigid shape and never lifts a buried or rolling find',()=>{
 const {g,rows,load,update}=fixture(x=>x>0?.05:0);
 let offsets=update();
 close(offsets[0],-.02);close(offsets[1],offsets[0]);
 rows[1].cy=.04;
 assert.deepEqual(update(),[0,0]);
 rows[1].cy=.08;
 load.pose.rotation=true;load.pose.lift=.06;
 assert.deepEqual(update(),[0,0]);
 delete load.pose.rotation;
 delete g.load;g.litter=rows;
 offsets=update();
 close(offsets[0],-.02);close(offsets[1],offsets[0]);
});

test('timber spanning a hollow moves only if the whole log clears the displayed bed',()=>{
 let ridge=0;
 const {g,rows,update}=fixture(x=>x<-.2?ridge:0);
 delete g.load;
 g.timber=true;
 g.woodSupport={g,tile:{ellipsoids:rows}};
 const source=rows.map(e=>e.cy);
 const offsets=update();
 close(offsets[0],-.07);close(offsets[1],offsets[0]);
 close(displayedLobe(rows[1],{}).cy,.01);
 assert.equal(g.shift,0);
 assert.deepEqual(rows.map(e=>e.cy),source);
 ridge=.08;
 assert.deepEqual(update(),[0,0]);
 ridge=0;g.manual={held:true};
 assert.deepEqual(update(),[0,0]);
});
