import {FabricContacts} from '../fabric-contact.js';
import {groomDescriptors,startCrumple,squeezeSheet,crumpleRest,clearPackedCreases} from './material-manipulation.js';
import {Vector3,Quaternion} from 'three';
import {RodWorld} from '../xpbd-rod.js';
import {createFabricBody} from '../fabric-mesh.js';
import {creaseMaterials} from '../xpbd-materials.js';
import {curlingVine,loadedCord,coilSpring,foldingSheet,slimeBall} from './rod-fixtures.js';

export const studyNames={vine:'Curling vine',cord:'Cord over a movable branch',spring:'Coil spring',slime:'Bouncy slime',paper:'Paper',foil:'Foil',fabric:'Woven fabric',hair:'Hair',fur:'Fur'};

// Find which material point is above the support axis. Measuring along the
// undeformed cord excludes elastic stretch and vertical motion of the branch.
export function cordCoordinate(rod,x,minY=-Infinity,maxY=Infinity){
  let run=0,highest=-Infinity,result=null;
  for(let i=0;i<rod.edges.length;i++){
    const a=rod.p[i],b=rod.p[i+1],dx=b.x-a.x;
    if(Math.abs(dx)>1e-10){
      const t=(x-a.x)/dx,y=a.y+t*(b.y-a.y);
      if(t>=0&&t<=1&&y>highest&&y>=minY&&y<=maxY){highest=y;result=run+t*rod.edges[i].len;}
    }
    run+=rod.edges[i].len;
  }
  return result;
}
export class RodMaterialStudy {
  constructor(kind,{friction=.5,gravity=-9.81}={}){
    this.kind=kind;this.time=0;this.peakStretch=0;this.slip=0;this.peakVolumeError=0;
    this.world=new RodWorld({gravity,floor:()=>0});
    if(kind==='cord'){
      const {branch,cord}=loadedCord(friction);this.branch=this.world.add(branch);this.rod=this.world.add(cord);
      this.initialContact=cordCoordinate(this.rod,0);
    }else if(kind==='hair'||kind==='fur'){
      this.groom=groomDescriptors(kind==='fur').map(source=>this.world.add(source));this.rod=this.groom[0];
      for(const rod of this.groom)rod.pickMargin=.007;
    }else if(kind==='vine'||kind==='spring')this.rod=this.world.add(kind==='vine'?curlingVine():coilSpring());
    else{
      if(!['slime','paper','foil','fabric'].includes(kind))throw Error('Unknown material fixture');
      this.descriptor=kind==='slime'?slimeBall():foldingSheet(creaseMaterials[kind]??{density:.18,stretchCompliance:3e-6,bendCompliance:.24},kind==='fabric'?9:11);
      if(kind==='fabric')this.descriptor.pins=[0,8];
      this.body=createFabricBody(this.descriptor);
      if(this.body.folds){
        // A crease is millimetres wide, even hundreds of metres from the
        // world origin. Preserve local separations across translation and rollback.
        for(const key of ['positions','rest','previous'])this.body[key]=new Float64Array(this.body[key]);
        crumpleRest(this);
      }
      if(kind!=='slime'){
        this.surfaceContacts=new FabricContacts(.003);
        this.surfaceContacts.add(this.body,this.descriptor.triangles);
      }
    }
  }
  get hasSupports(){
    if(this.body)return this.body.inverseMass.includes(0);
    for(const rod of this.world.rods)if(rod!==this.branch&&(rod.w.includes(0)||rod.edges.some(e=>!e.iw)))return true;
    return false;
  }
  releaseSupports(){
    this.foldStart=undefined;
    if(this.tipGrip){this.rod.edges.at(-1).iw=this.tipGrip.inertia;this.tipGrip=null;}
    for(const rod of this.world.rods){
      if(rod===this.branch)continue;
      rod.w.forEach((w,i)=>{if(!w)rod.w[i]=1/rod.mass[i];});
      for(const e of rod.edges)if(!e.iw&&e.unclampedInertia)e.iw=e.unclampedInertia;
    }
    if(this.body){
      const b=this.body;
      for(let i=0;i<b.count;i++){b.pinned[i]=0;b.inverseMass[i]=1/b.mass[i];}
    }
  }
  crumple(){startCrumple(this);}
  excite(){
    if(this.groom){for(const r of this.groom)for(let i=1;i<r.p.length;i++)r.vel[i].x+=1.5*i/r.edges.length;return;}
    if(this.kind==='fabric'){this.body.impulse([0,.8,1.4]);return;}
    if(this.kind==='paper'||this.kind==='foil'){
      if(this.crumpled){
        const b=this.body;clearPackedCreases(b);b.positions.set(b.rest);b.previous.set(b.rest);b.velocities.fill(0);b.settleCreases();
      }
      this.squeeze=null;this.crumpled=false;delete this.body.creaseCompliance;delete this.body.palmYield;
      // Regrip the authored left half before making a fold, including after a crumple.
      for(const i of this.descriptor.pins){this.body.pinned[i]=1;this.body.inverseMass[i]=0;this.body.positions.set(this.body.rest.subarray(3*i,3*i+3),3*i);}
      this.foldStart=this.time;return;}
    if(this.kind==='slime'){this.body.impulse([0,2.8,0]);return;}
    if(this.kind==='vine'){
      const tip=this.rod.edges.at(-1);
      this.tipGrip??={frame:tip.frame.clone(),inertia:tip.iw};this.tipGrip.start=this.time;tip.iw=0;return;
    }
    this.rod.vel.at(-1).y-=1.8;
  }
  updateTip(dt){
    if(!this.tipGrip)return;
    const grip=this.tipGrip,elapsed=this.time-grip.start,tip=this.rod.edges.at(-1);
    if(elapsed<.95)tip.frame.copy(grip.frame).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.min(1,(elapsed+dt)/.4)*Math.PI/2));
    else{tip.iw=grip.inertia;this.tipGrip=null;}
  }
  updateFold(h,at,originX=0){
    const b=this.body;
    if(this.squeeze)squeezeSheet(this,at,h);
    if(this.foldStart===undefined)return;
    const t=at-this.foldStart,angle=2.15*Math.min(1,(t+h)/.22);
    for(let i=0;i<b.count;i++){
      const x=b.rest[i*3]-originX;
      if(x<=1e-5)continue;
      if(t>=.8){b.inverseMass[i]=1/b.mass[i];continue;}
      b.inverseMass[i]=0;
      b.positions[i*3]=originX+x*Math.cos(angle);
      b.positions[i*3+1]=b.rest[i*3+1]+x*Math.sin(angle);
      b.positions[i*3+2]=b.rest[i*3+2];
      b.velocities.fill(0,i*3,i*3+3);
    }
    if(t>=.8)this.foldStart=undefined;
  }
  step(){
    const dt=1/60;
    if(this.rod){
      this.updateTip(dt);
      this.world.advance(dt);this.peakStretch=Math.max(this.peakStretch,this.rod.maxStrain());
      if(this.branch){
        const support=this.branch.p[4],radius=this.branch.edges[3].r+this.rod.edges[0].r;
        const coordinate=cordCoordinate(this.rod,support.x,support.y,support.y+radius*1.25);
        if(coordinate!==null)this.slip=Math.max(this.slip,Math.abs(coordinate-this.initialContact));
      }
    }else{
      const b=this.body,h=dt/3;
      for(let sub=0;sub<3;sub++){
        // Hold a fold with a virtual hand for 0.8 s, then let go under gravity.
        this.updateFold(h,this.time+sub*h);
        b.begin(h,{gravity:-this.world.gravity,damping:this.squeeze?28:this.crumpled?9:.5});
        for(let i=0;i<4;i++){b.solve(h);b.collide(null,h,.006);this.surfaceContacts?.solve();}
        if(this.crumpled)b.collide(null,h,.006);
        b.finish(h);
        if(b.volume)this.peakVolumeError=Math.max(this.peakVolumeError,Math.abs(b.volume()/b.restVolume-1));
      }
    }
    this.time+=dt;
  }
}
