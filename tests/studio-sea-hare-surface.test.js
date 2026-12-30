import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V,Ray} from 'three';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {hareDepth,hareDistance,hareMouth,hareParts,hareTag,tentacles} from '../src/asset-studio/sea-hare-form.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';
import {dielectric,volumeTransport} from '../src/asset-studio/volume-transport.js';

function hare(len=.028,reach=1,neck=0){
 return {speciesId:'dwarf-sea-hare',alive:true,x:2,y:.32,z:-.4,nx:0,ny:1,nz:0,len,height:.38*len,width:.415*len,
  reach,neck,phase:1.4,pace:.76,rank:.34,yaw:0,wet:1};
}
function draw(a,distance,hover){
 const sim={agents:[],land:{height:()=>0},sectorRecords:new Map([['gulf:0',{encrusters:[a]}]])};
 return collectFaunaEllipsoids(sim,new V(a.x,a.y+distance,a.z),68,[],null,hover?.record,1,820);
}
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
test('dwarf sea hare occupies one continuous volume through scale, orientation, detail and restore',()=>{
 for(const len of [.019,.037])for(const reach of [0,.54,1])for(const neck of [-.92,0,.92]){
  const a=hare(len,reach,neck);
  Object.assign(a,{yaw:1.16,nx:.6,ny:.8});
  const initial=structuredClone(a);
  const rows=draw(a,.08);
  assert.equal(rows.length,1);
  const [e]=rows;
  assert.equal(e.materialId,'smooth-hide');
  assert.ok(e.soft>=.42&&e.micro);
  assert.deepEqual(e.seaForm.tag,[len,neck,len,hareTag]);
  assert.deepEqual(draw(a,9),rows);
  assert.deepEqual(draw(structuredClone(a),.08),rows);
  const f=new V(e.ax,e.ay,e.az).normalize(),z=new V(e.sx,e.sy,e.sz).normalize();
  const n=new V(a.nx,a.ny,a.nz);
  near(new V().crossVectors(z,f).dot(n),1);
  const field=p=>{
   const q=p.clone().sub(a).divideScalar(len);
   return hareDistance(e.seaForm,q.dot(f),q.dot(z),q.dot(n));
  };
  assert.ok(field(hareMouth(a))<0);
  for(const {center} of hareParts(a,true))assert.ok(field(center)<.005,'unseated contact '+field(center));
  assert.deepEqual(initial,a);
 }
});
test('the feelers grow continuously out of the turned head, leaving a gap between them',()=>{
 for(const reach of [.1,.6,1])for(const angle of [-.87,.87]){
  const a=hare(.03,reach,angle),[e]=draw(a,.1);
  const d=.047+.197*reach,c=Math.cos(angle),s=Math.sin(angle);
  const field=(x,y,z)=>hareDistance(e.seaForm,.136+c*(x+d)-s*y,s*(x+d)+c*y,z-.19);
  for(const side of [-1,1]){
   for(const [x,y,z,u,v,w] of tentacles(reach,side,a.rank)){
    for(let i=0;i<18;i++){
     const t=i/20;
     assert.ok(field(x+(u-x)*t,side*(y+(v-y)*t),z+(w-z)*t)<0);
    }
   }
  }
  if(reach===1)assert.ok(field(-.075,0,.33)>.023);
 }
});
test('a pointer hits the curved folds and misses water inside their projection',()=>{
 const a=hare(),hover=new WildlifeHover({surfacePicking:true}),rows=draw(a,.18,hover);
 const pick=(x,y)=>hover.pick(new Ray(new V(a.x+x*a.len,a.y+.18,a.z+y*a.len),new V(0,-1,0)),rows);
 const crest=pick(-.094,.074);
 assert.equal(crest.animal,a);
 assert.ok(crest.distance<pick(-.09,0).distance);
 assert.equal(pick(.2,.256),undefined);
 assert.equal(pick(.38,0).animal,a);
});

test('a shallow ray skimming the near ridge still finds the far fold',()=>{
 const a={...hare(),neck:.19604,rank:.48139,pace:0};
 const [{seaForm:form}]=draw(a,.12);
 // Projected origin and view vector in covariance units for the
 // head-on view of the grazing individual on shelf tile 9,-10.
 const o=new V(-.490337,.220113,-.622358),ray=new V(.781509,-.021997,-.623506).normalize();
 const d=hareDepth(form,o,ray);
 assert.ok(Number.isFinite(d));
 const p=o.addScaledVector(ray,d);
 near(.525*p.x,-.213,.006);
 near(hareDistance(form,.525*p.x,.348*p.y,-.24*p.z),0,.0003);
});

test('the mantle scatters light while the thinner tips and foot transmit it',()=>{
 const direct=[];
 for(const len of [.019,.028,.037]){
  const [{seaForm:form}]=draw(hare(len),.12);
  const [ior,peak,g]=form.optics;
  const extinction=form.frame[1],F=dielectric(1,1.333/ior).reflection;
  function light(x,y){
   let chord=0;
   for(let i=0;i<1200;i++)if(hareDistance(form,x,y,(i-600)*.0005)<0)chord+=len*.0005;
   const albedo=peak*Math.sqrt(.74);
   return volumeTransport(chord,extinction*(1-albedo),extinction*albedo,g,chord?F:0,chord?F:0);
  }
  const mantle=light(-.12,.08),oral=light(.525,.139),tail=light(-.422,0);
  assert.ok(mantle.direct<.003&&mantle.front>0&&mantle.rear>0);
  assert.ok(tail.direct>mantle.direct&&oral.direct>tail.direct&&oral.direct<.65);
  for(const band of [mantle,oral,tail]){
   near(band.direct+band.reflection+band.front+band.rear+band.absorbed,1);
  }
  near(light(.18,.23).direct,1);
  direct.push(oral.direct);
 }
 assert.ok(direct[0]>direct[1]&&direct[1]>direct[2]);
});
