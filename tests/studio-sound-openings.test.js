import assert from 'node:assert/strict';
import test from 'node:test';
import {Matrix4,Ray} from 'three';
import {AcousticScene,authoredProxy} from '../src/asset-studio/sound-paths.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {v,palette,sceneAt,crown,course,panel} from './studio-opening-fixture.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {court} from '../src/asset-studio/island-shore/offshore-stelae.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {cachedSections,loftGeometry,sampledLoft} from '../src/asset-studio/island-shore/carved-solid.js';
import {BoundaryChords} from '../src/asset-studio/island-shore/section-rays.js';
import {axes,cutCell,piece} from '../src/asset-studio/island-shore/rock-shape.js';

const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<=tol,a+' vs '+b);
function path(scene,a,b){
 const p=scene.transport(a,b),q=scene.transport(b,a);
 for(const key of ['transmission','seconds','cutoff'])near(p[key],q[key]);
 assert.equal(!!p.bend,!!q.bend);
 if(p.bend){
  for(const key of ['length','seconds','gain','cutoff'])near(p.bend[key],q.bend[key]);
  assert.ok(p.transmission**2+p.bend.gain**2<=1);
 }
 return p;
}
const thickness=spans=>spans.reduce((t,s)=>t+s.b-s.a,0);

test('a pierced course passes sound along the throat, but returns echoes from the side pockets',()=>{
 for(const [yaw,r,h,wet] of [[0,1,.23,false],[.62,.49,.36,true],[2.01,1.22,.18,true]]){
  const e=course(yaw,r,h),s=sceneAt([e],wet),o=v(0,2,0);
  const [x,y]=axes(e).map(a=>a.normalize());
  const at=(u,d)=>o.clone().addScaledVector(u,d);
  assert.equal(cachedSections(e.carving),undefined);
  const front=path(s,at(x,-3),at(x,3));
  assert.equal(front.bend,undefined);
  assert.equal(s.spans(at(x,-3),at(x,3)).length,0);
  near(front.seconds,6/(wet?1480:343));
  assert.equal(s.hit(at(x,-3),x,6),null);
  const spans=s.spans(at(y,-3),at(y,3));
  assert.equal(spans.length,2);
  near(spans[0].a,3-.507*r);
  near(spans[0].b,6-spans[1].a);
  assert.ok(spans[0].b<3);
  const reflected=s.hit(at(y,-3),y,6);
  near(reflected.t,spans[0].a);
  assert.ok(reflected.n.dot(y)<-.9);
  const side=path(s,at(y,-3),at(y,3));
  assert.ok(side.transmission<front.transmission);
  assert.ok(side.bend);
  near(thickness(s.spans(at(y,.35*r),at(y,.42*r))),.07*r);
  near(thickness(s.spans(o,at(y,3))),thickness(spans)/2);
  assert.equal(cachedSections(e.carving),undefined);
 }
});

test('splitting a pierced stone preserves traversed material until a fragment moves',()=>{
 const e=course(.31,.81,.34),frame=axes(e);
 const {a,b}=cutCell(e,v(.3,1,.26));
 const pieces=[a,b].map(c=>{
  const center=v(0,2,0);
  for(let i=0;i<3;i++)center.addScaledVector(frame[i],c.center.getComponent(i));
  return piece(e,c,frame,center);
 });
 const intact=sceneAt([e]),cut=sceneAt(pieces);
 const [x,y]=frame;
 const across=(u,d)=>v(0,2,0).addScaledVector(x,u).addScaledVector(y,d);
 const trace=(s,u)=>thickness(s.spans(across(u,-3),across(u,3)));
 for(const u of [-.55,-.17,0,.24,.6])near(trace(intact,u),trace(cut,u),1e-5);
 near(thickness(cut.spans(across(-2,0),across(2,0))),0);
 const left=trace(cut,0);
 pieces[0].cy+=2;
 const opened=trace(sceneAt(pieces),0);
 assert.ok(opened>0&&opened<left);
});

test('thin plates intercept a broad face regardless of which axis is thin',()=>{
 for(const yaw of [0,.92]){
  const e=course(yaw,.3,.006);
  delete e.carving;
  const a=v(0,3,0),b=v(0,1,0);
  near(thickness(sceneAt([e]).spans(a,b)),.012);
  // Tilting the plate on edge increases the path through the material.
  const turn=n=>{const y=e[n+'y'];e[n+'y']=e[n+'x'];e[n+'x']=-y;};
  for(const n of ['a','b','n'])turn(n);
  assert.ok(thickness(sceneAt([e]).spans(a,b))>.58);
  e.bx*=.01;e.by*=.01;e.bz*=.01;
  near(thickness(sceneAt([e]).spans(a,b)),0);
 }
});

test('oblique sound chords track the full carving in either direction',()=>{
 for(const d of [crown(),{type:'story',role:3,register:'coil',seed:10403,angle:.064}]){
  const coarse=new BoundaryChords(sampledLoft(d));
  assert.equal(cachedSections(d),undefined);
  const exact=new BoundaryChords(loftGeometry(d));
  const errors=[];
  for(let i=0;i<128;i++){
   const x=i*2.31,y=.91*Math.sin(i*.951),z=.86*Math.cos(i*.412);
   const dir=v(Math.sin(x),Math.cos(x),.02*Math.sin(i*9)).normalize();
   const start=v(y*Math.cos(x),-y*Math.sin(x),z).addScaledVector(dir,-2);
   const ray=new Ray(start,dir);
   const reverse=new Ray(ray.at(4,v()),dir.clone().negate());
   const sampled=thickness(coarse.intervals(ray,4));
   near(sampled,thickness(coarse.intervals(reverse,4)));
   errors.push(Math.abs(sampled-thickness(exact.intervals(ray,4))));
  }
  errors.sort((a,b)=>a-b);
  assert.ok(errors[64]<.03&&errors[121]<.12);
 }
});

function screens(rows,turn=0,wet=false){
 const s=sceneAt([],wet),m=new Matrix4().makeRotationY(turn);
 s.objects=rows.map(row=>authoredProxy([row],m,palette));
 const at=x=>v(x,2,0).applyMatrix4(m);
 return path(s,at(-3),at(3));
}

test('sound threads alternating wall edges and stays in the participating fluid',()=>{
 for(const [turn,wet] of [[0,false],[.73,false],[-1.2,true]]){
  // Offsets of the only accessible edges are -0.5 and +0.8 metres.
  const left=panel(-1,2.5),right=panel(1,-2.2);
  const route=screens([left,right],turn,wet);
  const expected=Math.hypot(1.9,.5)+.4+Math.hypot(1.8,1.3)+Math.hypot(1.9,.8);
  assert.ok(route.bend);
  near(route.bend.length,expected,.004);
  near(route.bend.seconds,route.bend.length/(wet?1480:343));
  assert.ok(route.bend.direction.clone().applyAxisAngle(v(0,1,0),-turn).z<0);
  // Overlapping bodies cannot create extra edges or power.
  const again=screens([right,left,left],turn,wet);
  near(again.bend.gain,route.bend.gain);
  near(again.bend.length,route.bend.length);
  const sealed=screens([left,right,panel(0,0,6)],turn,wet);
  assert.equal(sealed.bend,undefined);
  const clear=screens([panel(-1,3.1),panel(1,-3.1)],turn,wet);
  assert.equal(clear.bend,undefined);
  assert.ok(clear.transmission>route.transmission);
 }
});

test('a shorter winding route wins over a long common detour, and gaps in height count',()=>{
 const rows=[panel(-1.5,1.55,2,4.5),panel(0,-1.55,2,4.5),panel(1.5,1.55,2,4.5)];
 const v1=screens(rows),v2=screens(rows.slice().reverse());
 const expected=2*Math.hypot(1.4,.45)+.6+2*Math.hypot(1.3,.9);
 near(v1.bend.length,expected,.005);
 near(v1.bend.length,v2.bend.length);
 assert.ok(v1.bend.direction.z<0);
 const high=screens([panel(-1,0,7,2.4),panel(1,0,7,8,1.6)]);
 assert.ok(high.bend.direction.y>0);
 near(high.bend.length,2*Math.hypot(1.9,.4)+.4+Math.hypot(1.8,.8),.004);
});

test('moving rigid screens expose the gap, ignore their own vibration and close the passage',async t=>{
 const {default:R}=await import('@dimforge/rapier3d-compat');
 await R.init();
 const world=new R.World(v(0,0,0));
 t.after(()=>world.free());
 const scene=sceneAt(),stone=palette.get('stone');
 scene.physics={R,world,groundMaterial:stone};
 const walls=[panel(-1,2.5),panel(1,-2.2)];
 const bodies=walls.map(({position,size})=>{
  const body=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(...position));
  world.createCollider(R.ColliderDesc.cuboid(...size),body).soundMaterial=stone;
  return body;
 });
 world.step();
 const a=v(-3,2,0),b=v(3,2,0);
 const p=path(scene,a,b);
 assert.ok(p.bend);
 near(p.bend.length,screens(walls).bend.length,.002);
 assert.equal(scene.transport(a,b,bodies.map(q=>q.handle)).transmission,1);
 const slot=scene.transport(a,b,[bodies[0].handle]);
 assert.ok(slot.bend.direction.z>0&&slot.bend.length<p.bend.length);
 bodies[0].setTranslation(v(-1,4,4),true);
 bodies[1].setTranslation(v(1,4,-4),true);
 world.step();
 assert.equal(path(scene,a,b).transmission,1);
 bodies[0].setTranslation(v(-1,4,2.5),true);
 bodies[1].setTranslation(v(1,4,-2.2),true);
 world.step();
 near(path(scene,a,b).bend.length,p.bend.length);
});

test('an offshore court in seed 2187 uses its physical openings before any display work',()=>{
 const beach=seedLibrary();
 installCoastalMaterials(beach,true);
 const land=new Wetland(2187,undefined,palette.get('sand'),1,1.65);
 const i=-93,j=12;
 const tile=coastalPropsForTile(land,i,j,null,true,true,true);
 const props={tiles:new Map([[i+','+j,tile]])};
 const rings=tile.ellipsoids.filter(e=>e.carving?.type==='crown');
 assert.equal(rings.length,court(land,i,j,REED_TILE).length);
 const scene=new AcousticScene(true),e=rings[0];
 // Existing contact probes may already have sampled some stone.
 const previous=rings.map(e=>cachedSections(e.carving));
 const camera={position:v(e.cx,e.cy,e.cz)};
 const view={library:beach,camera,groups:new Map(),garden:{props,land},sea:{height:()=>0},
  groundSurface:palette.get('sand'),waterMaterial:palette.get('water')};
 scene.sync(view);
 const rows=scene.shore.flatMap(c=>c.rows);
 assert.equal(rows.filter(q=>q.carving).length,tile.ellipsoids.filter(q=>q.carving).length);
 for(const [i,e] of rings.entries()){
  const a=Math.round(e.carving.angle*48)/48*2*Math.PI,[x,y]=axes(e),center=v(e.cx,e.cy,e.cz);
  const trace=angle=>{
   const d=x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(y,Math.sin(angle));
   return scene.spans(center.clone().addScaledVector(d,-1.3),center.clone().addScaledVector(d,1.3));
  };
  assert.equal(trace(a).length,0);
  const spans=trace(a+Math.PI/2);
  assert.equal(spans.length,2);
  assert.ok(spans.every(s=>s.material.id==='limestone-ledge'));
  assert.equal(cachedSections(e.carving),previous[i]);
 }
 assert.equal(props.tiles.size,1);
});
