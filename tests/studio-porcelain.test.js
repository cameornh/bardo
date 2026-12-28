import test from 'node:test';
import assert from 'node:assert/strict';
import {capFace,capProfile} from '../src/asset-studio/night-life/porcelain.js';
import {nightById} from '../src/asset-studio/night-life/residents.js';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';

const species=nightById.get('porcelain-cap');

test('the full mouth, including its softened edge, clears both deformed pits as the cap grows',()=>{
 let low=0,high=0;
 for(let i=0;i<2048;i++){
  const profile=capProfile(i/2048),{fan,lean,shape}=profile;
  for(const growth of [.04,.32,1]){
   const W=species.length*Math.sqrt(growth);
   const w=W*(.164+.145*fan),h=species.height*growth*(.303-.079*fan),unit=Math.min(w,h);
   const tilt=Math.atan(Math.tan(lean)*Math.sqrt(growth));
   const {pits,radius,mouth}=capFace(profile,w,h,W*(.13+.048*fan),tilt);
   const [x,y,length,angle]=mouth;
   const slant=angle+tilt;
   low=Math.min(low,slant);
   high=Math.max(high,slant);
   assert.ok(length>0&&Math.abs(slant)<.35);
   // The entire rotated ellipse fits inside this disk. The fragment
   // shader's transition can extend a further .055 in the same units.
   for(const pit of pits){
    const distance=Math.hypot(x-pit.across/unit,y-pit.high/unit);
    assert.ok(distance-length-.055-radius/unit>.10);
   }
   // Invert the shoulder deformation at the lip, as in capBud. The
   // pigment must stay on the visible front even on a flared cap.
   for(let j=0;j<16;j++){
    const a=j*Math.PI/8,dx=length*Math.cos(a),dy=Math.min(.105,.36*length)*Math.sin(a);
    const X=(x+dx*Math.cos(angle)-dy*Math.sin(angle))*unit/w;
    const Y=(y+dx*Math.sin(angle)+dy*Math.cos(angle))*unit/h;
    const u=X/(1+shape[1]*X),brim=fan*u*u;
    const v=(Y+.607*brim-shape[2]*u)/(.975-.188*fan+.51*brim+shape[1]*u);
    assert.ok(u*u+v*v<1-.4**2);
   }
  }
 }
 assert.ok(low<-.2&&high>.2);
});

test('a tighter pair of pits shortens the mouth, with no mark when the gap closes',()=>{
 const shape=[0,0,0,-12],slit=[0,0,.4,0];
 const width=d=>capFace({shape,slit,pores:[-d,0,d,0]},1,1,.8,0).mouth[2];
 assert.equal(width(.8),.4);
 assert.ok(width(.43)>0&&width(.43)<width(.8));
 assert.equal(width(.1),0);
});

test('turning or scaling a cap and changing viewing distance preserve the fitted mouth',()=>{
 const render=(yaw,scale,distance,growth=1)=>{
  const a={id:42,speciesId:species.id,rank:.385,sessile:true,decomposer:true,visibility:1,
   alive:true,emerged:true,nightGrowth:growth,x:0,y:0,z:0,bedY:0,yaw,phase:0,
   len:species.length*scale,height:species.height*scale,width:species.width*scale,color:species.color};
  return collectFaunaEllipsoids({agents:[a],land:{height:()=>0}},{x:0,y:.05,z:distance},30,[],null,null,1,800)
   .find(row=>row.porcelain)?.mouth;
 };
 const original=render(0,1,.5);
 assert.ok(original?.[2]>0);
 assert.deepEqual(render(1.31,2,7),original);
 assert.deepEqual(render(-2,.5,.3),original);
 assert.equal(render(0,1,.5,0),undefined);
});
