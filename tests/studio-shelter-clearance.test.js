import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {rockTop} from '../src/asset-studio/island-shore/rock-shape.js';
import {sketchById} from '../src/asset-studio/sketch-fauna/residents.js';
import {Vector3} from 'three';
import {appendShell} from '../src/asset-studio/sketch-fauna/shell-remains.js';

// Feasibility study only. Slide the resting body envelope from open sand
// to the centre of a real cobble. The flat floor and ridge are fixtures.
test('a roof is usable only if the animal can traverse the whole approach',()=>{
 const tile=coastalPropsForTile(new Wetland(2187),-4,-2,null,true,true,true);
 const [stone]=tile.groups.filter(g=>g.grain?.stone==='coquina-rock').sort((a,b)=>b.grain.length-a.grain.length);
 const e=tile.ellipsoids[stone.indices[0]],rock=rockTop(e);
 const gap=rock.height(e.cx,e.cz,true);
 assert.ok(gap<stone.baseH&&rock.height(e.cx,e.cz)>stone.baseH);
 function fits(id,bed){
  const {length:l,width:w,height:h}=sketchById.get(id);
  for(let i=0;i<=100;i++){
   const x=e.cx-.2+.002*i;
   let roof=Infinity,ground=-Infinity;
   for(let j=-4;j<=4;j++)for(let k=-4;k<=4;k++){
    const u=x+j*l/8,v=e.cz+k*w*l/8;
    const y=rock.height(u,v,true);
    if(Number.isFinite(y))roof=Math.min(roof,y);
    else if(i===100)return false;
    ground=Math.max(ground,bed(u,v));
   }
   if(roof-ground<h*l)return false;
  }
  return true;
 }
 const floor=gap-.019;
 assert.equal(fits('pink-thread',()=>stone.baseH),false);
 assert.equal(fits('pink-thread',()=>floor),true);
 assert.equal(fits('mudbean',()=>floor),false);
 assert.equal(fits('mudbean',()=>gap-.043),true);
 assert.equal(fits('pink-thread',x=>Math.abs(x-e.cx+.047)<.006?gap+.013:floor),false);
});

// Measure the actual inner ring and recessed back. A short case can
// still have a wide enough lip without admitting a whole worm.
test('empty hobbleshells have usable depth and retain variation in clearance',()=>{
 const shell=sketchById.get('hobbleshell'),worm=sketchById.get('pink-thread');
 const mite=sketchById.get('petal-mite'),crab=sketchById.get('mudbean');
 const sockets=[0,1,2,3].map(form=>{
  const tile={groups:[],items:[],ellipsoids:[]};
  appendShell(tile,{height:()=>0,shoreDistance:()=>0},
   {x:0,z:0,len:shell.length,yaw:.3,seed:2187,form},(rows,g,cx,cy,cz,axes)=>{
    g.indices.push(rows.length);rows.push({cx,cy,cz,axes});
   });
  const center=e=>new Vector3(e.cx,e.cy,e.cz);
  // Measure the face-on projection of the last inner lip about the socket axis.
  const [lip,inner,back]=tile.ellipsoids.slice(-3);
  const axis=new Vector3().fromArray(back.axes,6),wall=axis.length();
  axis.normalize();
  const radial=center(inner).sub(center(back)).projectOnPlane(axis);
  const span=radial.length();
  radial.normalize();
  const rim=Math.hypot(...[0,3,6].map(i=>new Vector3().fromArray(inner.axes,i).dot(radial)));
  return {diameter:2*(span-rim),depth:center(lip).sub(center(back)).dot(axis)-wall};
 });
 assert.ok(sockets.every(s=>s.diameter>worm.width*worm.length&&s.depth>0));
 assert.ok(sockets.some(s=>s.depth>worm.length));
 assert.ok(sockets.some(s=>s.diameter>mite.width*mite.length));
 assert.ok(sockets.some(s=>s.diameter<mite.width*mite.length));
 assert.ok(sockets.every(s=>s.diameter<crab.width*crab.length));
});
