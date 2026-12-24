import test from 'node:test';
import assert from 'node:assert/strict';
import {DoubleSide,Mesh,MeshBasicMaterial,Ray,Raycaster,Vector3} from 'three';
import {carve,programme} from '../src/asset-studio/island-shore/procession.js';
import {loftGeometry,loftVolume,radialContact,radiusAt,sections} from '../src/asset-studio/island-shore/carved-solid.js';
import {boundaryVolume,trimBoundary} from '../src/asset-studio/island-shore/section-boundary.js';
import {axes,cutCell,hitCell,piece,projectSurface,solidVolume} from '../src/asset-studio/island-shore/rock-shape.js';
import {overlapsLobe} from '../src/asset-studio/island-shore/prop-contact.js';

const approx=(a,b,err=1e-6)=>assert.ok(Math.abs(a-b)<err,a+' vs '+b);
const site={seed:10403,a:1.385};
const desc=programme(site,0,4,.6)('story',8,3);
function block(desc,r=.82,h=.92,angle=.7){
 const u=r*Math.cos(angle),v=r*Math.sin(angle);
 const e={cx:0,cy:0,cz:0,ax:u,ay:0,az:v,bx:v,by:0,bz:-u,nx:0,ny:h,nz:0,
  planes:[[0,0,1,1],[0,0,-1,1]],carving:desc,boundR:2*r+h};
 for(let i=0;i<24;i++){
  const a=i*Math.PI/12;
  e.planes.push([Math.cos(a),Math.sin(a),0,Math.cos(Math.PI/24)]);
 }
 return e;
}

test('the court assigns distinct fronts and a changing procession, stable across reload',()=>{
 const choices=new Set(),layouts=new Set();
 for(let i=0;i<5;i++){
  const design=programme(site,i,5,1);
  const series=Array.from({length:5},(_,j)=>design('story',2*j+2,j));
  assert.equal(new Set(series.map(s=>s.role)).size,5);
  choices.add(series.at(-1).role);
  layouts.add(series.map(s=>s.register).join(','));
  assert.equal(series.at(-1).register,null);
  if(i===0)assert.deepEqual(series.slice(-3).map(s=>s.register),['greaves','armour',null]);
 }
 assert.equal(choices.size,5);
 assert.equal(layouts.size,5);
 const loft=sections(desc),{around:n,rows:m,radii:r}=loft;
 assert.deepEqual(carve(structuredClone(desc)).radii,r);
 assert.notDeepEqual(carve({...desc,seed:desc.seed+1873}).radii,r);
 let low=1,high=0,change=0,count=0;
 for(let j=9;j<m-9;j++)for(let i=0;i<n;i++){
  const s=r[j*n+i];
  low=Math.min(s,low);high=Math.max(s,high);
  change+=Math.abs(s-r[j*n+(i+n/4)%n]);count++;
 }
 assert.ok(high-low>.18&&change/count>.035);
 const a=radiusAt(desc,-1,1e-9,.113),b=radiusAt(desc,-1,-1e-9,.113);
 approx(a,b);
});

test('all friezes fit the old joint planes and retain their rim across the seam',()=>{
 for(const register of ['march','coil','armour','greaves']){
  const {around:n,rows:m,radii:r}=sections({...desc,register});
  let range=0;
  for(let i=0;i<n;i++){
   const angle=i*2*Math.PI/n;
   const theta=angle-Math.round(i*24/n)*Math.PI/12;
   const rim=Math.cos(Math.PI/24)/Math.cos(theta);
   approx(r[i],rim);approx(r[m*n+i],rim);
   for(let j=1;j<m;j++){
    const radius=r[j*n+i];
    assert.ok(radius>.6&&radius<=rim+1e-6);
    range=Math.max(range,rim-radius);
   }
  }
  assert.ok(range>.18);
 }
});

test('signed volume agrees with the closed triangle boundary, unchanged by display detail',()=>{
 const v=loftVolume(desc);
 assert.ok(v>3&&v<6);
 for(const step of [1,2,4,8]){
  const g=loftGeometry(desc,step),p=g.attributes.position;
  assert.ok(g.index.count>2000);
  for(let i=0;i<p.count;i+=31){
   assert.ok(Number.isFinite(g.attributes.normal.getX(i)));
   assert.ok(Math.hypot(p.getX(i),p.getY(i))<=1.00001);
  }
  approx(boundaryVolume(g),v,step===1?1e-6:.25);
  approx(solidVolume(block(desc,2,3)),12*v);
  g.dispose();
 }
});

test('rays hit the first carving rather than the convex blank at oblique angles and across the seam',()=>{
 const e=block(desc);
 const mesh=new Mesh(loftGeometry(desc),new MeshBasicMaterial({side:DoubleSide}));
 mesh.updateMatrixWorld();
 for(let j=0;j<19;j++){
  const a=j*2.311;
  const eye=new Vector3(2*Math.cos(a),2*Math.sin(a),Math.sin(4.1*a)*1.2);
  const aim=new Vector3(Math.sin(a)*.77,-Math.cos(a)*.77,Math.cos(a)*.72);
  const ray=new Ray(eye,aim.sub(eye).normalize());
  const ref=new Raycaster(eye,ray.direction).intersectObject(mesh)[0];
  const p=hitCell(ray,e.planes,new Vector3(),desc);
  assert.ok(ref&&p);
  approx(p.distanceTo(ref.point),0,2e-6);
 }
 for(const [o,d] of [[[.37,0,0],[-1,0,0]],[[.01,0,0],[0,0,1]],[[0,0,2],[0,0,-1]]]){
  const eye=new Vector3(...o),dir=new Vector3(...d);
  const ref=new Raycaster(eye,dir).intersectObject(mesh)[0];
  const p=hitCell(new Ray(eye,dir),e.planes,new Vector3(),desc);
  approx(p.distanceTo(ref.point),0,2e-6);
 }
 mesh.geometry.dispose();mesh.material.dispose();
});

test('grips and substrate probes reach the recessed stone in rotated and scaled frames',()=>{
 for(const [r,h,a] of [[.64,.81,.71],[1.1,.64,1.3]]){
  const e=block(desc,r,h,a),n=axes(e)[0].normalize(),q=projectSurface(e,n,new Vector3());
  const outer=n.clone().multiplyScalar(r*.974);
  assert.ok(q.length()<outer.length()-.04);
  assert.equal(overlapsLobe(e,outer,.007),false);
  assert.equal(overlapsLobe(e,q,.007),true);
  assert.ok(radialContact(desc,.974,0,0,.003,.003)<0);
  delete e.carving;
  assert.equal(overlapsLobe(e,outer,.007),true);
 }
});

test('cuts cap the surviving stone and clipped fragments retain the carving and volume through another split',()=>{
 const e=block(desc);
 const g=loftGeometry(desc);
 for(const f of [[1,0,0,.677],[0,0,1,0],[.42,.765,-.31,.45]]){
  const a=trimBoundary(g,f),b=trimBoundary(g,f.map(x=>-x));
  approx(boundaryVolume(a)+boundaryVolume(b),boundaryVolume(g));
  a.dispose();b.dispose();
 }
 g.dispose();
 let next=e;
 for(const normal of [new Vector3(1,.4,.3),new Vector3(.2,.1,1)]){
  const before=solidVolume(next),{a,b}=cutCell(next,normal);
  const cells=[a,b].map(c=>piece(next,c,axes(next),new Vector3()));
  for(const cell of cells)assert.ok(cell.carving.blank);
  approx(cells.reduce((sum,c)=>sum+solidVolume(c),0),before,2e-5);
  next=structuredClone(cells[0]);
 }
});
