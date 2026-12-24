import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,MeshBasicMaterial,DoubleSide,Raycaster,Ray,Vector3} from 'three';
import {boundaryVolume,trimBoundary} from '../src/asset-studio/island-shore/section-boundary.js';
import {raiseStela} from '../src/asset-studio/island-shore/offshore-stelae.js';
import {cachedSections,loftGeometry,loftVolume,hitLoft,radialContact} from '../src/asset-studio/island-shore/carved-solid.js';

const crown={type:'crown',angle:0,seed:123},up=new Vector3(0,0,1);
const shot=(x,y,z,dx,dy,dz)=>new Ray(new Vector3(x,y,z),new Vector3(dx,dy,dz));
test('through bores pass a ray and an undersized probe at every draw stride, side pockets stop both',()=>{
 for(const step of [1,2,4,8]){
  const g=loftGeometry(crown,step),mesh=new Mesh(g,new MeshBasicMaterial({side:DoubleSide}));
  for(const ray of [shot(2,0,0,-1,0,0),shot(-2,0,0,1,0,0),shot(0,2,0,0,-1,0)]){
   const ref=new Raycaster(ray.origin,ray.direction).intersectObject(mesh)[0];
   const p=hitLoft(crown,ray,0,4,new Vector3());
   if(ray.origin.x)assert.ok(!p&&!ref);
   else assert.ok(Math.abs(p.y-.507)<1e-5&&p.distanceTo(ref.point)<1e-5);
  }
  g.dispose();mesh.material.dispose();
 }
 assert.ok(radialContact(crown,0,0,0,.05,.05)<0);
 assert.ok(radialContact(crown,0,0,0,.29,.29)>0);
 assert.ok(radialContact(crown,0,.47,0,.01,.01)>0);
 const radius=x=>hitLoft(crown,new Ray(new Vector3(x,0,0),up),0,1,new Vector3()).z;
 assert.ok(radius(.62)>radius(.83)+.09);
});
test('pierced geometry is closed at the joint, undercuts and bore, including when split across a hole',()=>{
 for(const desc of [crown,{...crown,angle:.468},{...crown,type:'story',role:3,register:'coil'}]){
  const g=loftGeometry(desc),v=boundaryVolume(g);
  assert.ok(v>0&&Math.abs(v-loftVolume(desc))<1e-6);
  for(const f of [[1,0,0,.239],[.53,.33,.14,.053]]){
   const a=trimBoundary(g,f),b=trimBoundary(g,f.map(x=>-x));
   assert.ok(Math.abs(boundaryVolume(a)+boundaryVolume(b)-v)<1e-5);
  }
  const coarse=loftGeometry(desc,4),edges=new Set(),p=coarse.attributes.position;
  const id=i=>[p.getX(i),p.getY(i),p.getZ(i)].join(',');
  const t=coarse.index.array;
  for(let i=0;i<t.length;i+=3)for(let j=0;j<3;j++){
   const a=id(t[i+j]),b=id(t[i+(j+1)%3]);
   if(!edges.delete(b+'|'+a))edges.add(a+'|'+b);
  }
  assert.equal(edges.size,0);
 }
});

test('a thin body pressing upward in a squat bore receives a downward normal in the course frame',()=>{
 const n=new Vector3();
 const depth=z=>radialContact(crown,0,0,z,.04,.08,n,null,4);
 assert.ok(depth(.37)<0);
 const a=depth(.41),b=depth(.45);
 assert.ok(a>0&&Math.abs((b-a)-.01)<1e-5&&n.z<-.99);
});

test('streaming a court or its provisional outline requires no narrative carving, weighing it uses the original stock',()=>{
 const g={indices:[]},rows=[];
 const site={x:1,z:2,a:1.3,y:-8,seed:1497,width:1.4,h:7};
 const add=(rows,g,x,y,z,[ax,ay,az,bx,by,bz,nx,ny,nz])=>{
  g.indices.push(rows.length);rows.push({ax,ay,az,bx,by,bz,nx,ny,nz});
 };
 raiseStela([site],()=>g,add,()=>{},rows);
 assert.ok(rows.length>5);
 for(const e of rows){
  const coarse=loftGeometry(e.carving,8,[],true);
  coarse.dispose();
  assert.equal(cachedSections(e.carving),undefined);
 }
 const snapshot=rows.map(e=>({...e}));
 rows[0].ax=0;rows[0].by=0;rows[0].az=0;
 const original=g.mass;
 const expected=snapshot.reduce((s,e)=>s+loftVolume(e.carving)*e.bedding[0]**2*e.bedding[1]*2350,0);
 assert.ok(original>0&&Math.abs(original-expected)<1e-6);
 g.mass-=.12;assert.equal(g.mass,original-.12);
});
