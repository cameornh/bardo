import {driftwoodRig} from './driftwood-rig.js';
import {Vector3} from 'three';
// Descriptors are also accepted by StudioPhysics.addRod and by the live curve solver.
export function curlingVine(){
  const points=Array.from({length:19},(_,i)=>{
    const a=1.65*Math.PI*2*i/18;
    return [.26*Math.sin(a),1.45-.65*i/18,.26*(1-Math.cos(a))];
  });
  return {points,selfContact:true,pins:[0],clampFrames:[0],radius:.018,lineDensity:.18,bend:.018,twist:.012,stretch:2e-7};
}
export function loadedCord(friction=.5){
  const branch={points:Array.from({length:6},(_,i)=>[0,1.15,-.55+i*.15]),pins:[0],clampFrames:[0],radius:.085,lineDensity:1.7,bend:.004,twist:.005,stretch:1e-7,friction};
  const points=[],r=.106;
  for(let i=0;i<5;i++)points.push([-r,1.15-.43+i*.086,.04]);
  for(let i=0;i<=6;i++){const a=Math.PI*(1-i/6);points.push([r*Math.cos(a),1.15+r*Math.sin(a),.04]);}
  for(let i=1;i<=6;i++)points.push([r,1.15-i*.085,.04]);
  const cord={points,selfContact:true,radius:.014,endRadius:.053,lineDensity:.19,endMass:.065,stretch:3e-7,bend:95,twist:8,friction};
  return {branch,cord};
}
export function coilSpring(){
  return {points:Array.from({length:25},(_,i)=>{const a=i*Math.PI/4;return [.13*Math.cos(a),1.5-i*.024,.13*Math.sin(a)];}),
    pins:[0],clampFrames:[0],selfContact:true,radius:.014,endRadius:.033,lineDensity:.22,endMass:.025,bend:.013,twist:.018,stretch:1e-7,damping:1.1};
}
export function installRodLoad(physics){
  const x=3,z=-29,y=physics.sandTerrain?.height(x,z)??0;
  const rig=driftwoodRig(physics,new Vector3(x,y,z)),vine=curlingVine();
  const rod=physics.addRod({...vine,points:vine.points.map(p=>[p[0]+x-1,p[1]+y,p[2]+z])});
  return {rods:[rig.rod,rod],rig,remove(){rig.remove();physics.removeRod(rod);}};
}

export function foldingSheet(material,side=5){
  const positions=[],triangles=[],pins=[];
  const mid=(side-1)/2;
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    positions.push((x-mid)*.26/mid,1.05,(y-mid)*.27/mid);
    if(x<=mid)pins.push(y*side+x);
    if(x>0&&y>0){const a=y*side+x;triangles.push(a-side-1,a-1,a,a-side-1,a,a-side);}
  }
  return {positions,triangles,pins,material};
}
export function slimeBall(){
  const positions=[0,1.02,0],triangles=[],lanes=12,rings=5,rad=.22;
  for(let i=1;i<=rings;i++)for(let j=0;j<lanes;j++){
    const a=Math.PI*i/(rings+1),b=2*Math.PI*j/lanes;
    positions.push(rad*Math.sin(a)*Math.cos(b),.8+rad*Math.cos(a),rad*Math.sin(a)*Math.sin(b));
  }
  const south=positions.length/3;positions.push(0,.8-rad,0);
  for(let j=0;j<lanes;j++){
    const k=(j+1)%lanes;triangles.push(0,1+k,1+j);
    for(let i=0;i<rings-1;i++){
      const a=1+i*lanes+j,b=1+i*lanes+k;
      triangles.push(a,b,b+lanes,a,b+lanes,a+lanes);
    }
    triangles.push(south,1+(rings-1)*lanes+j,1+(rings-1)*lanes+k);
  }
  return {positions,triangles,material:{density:.8,stretchCompliance:.002,volumeCompliance:2e-6,restitution:.8}};
}
