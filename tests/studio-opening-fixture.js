import {Vector3} from 'three';
import {AcousticScene} from '../src/asset-studio/sound-paths.js';
import {seedLibrary,stamp} from '../src/asset-studio/model.js';

const library=seedLibrary(),palette=new Map(library.materials.map(m=>[m.id,m]));
const v=(x,y,z)=>new Vector3(x,y,z);
const crown=()=>({type:'crown',angle:0,seed:123});
function course(yaw=0,r=1,h=.23){
 const u=r*Math.cos(yaw),w=r*Math.sin(yaw);
 const planes=[[0,0,1,1],[0,0,-1,1]];
 for(let j=0;j<24;j++)planes.push([Math.cos(j*Math.PI/12),Math.sin(j*Math.PI/12),0,Math.cos(Math.PI/24)]);
 return {cx:0,cy:2,cz:0,ax:u,ay:0,az:w,bx:w,by:0,bz:-u,nx:0,ny:h,nz:0,planes,carving:crown()};
}
function sceneAt(rows=[],wet=false){
 const scene=new AcousticScene(true);
 const g={id:8,outcrop:true,indices:rows.map((_,i)=>i),itemIndices:[0]};
 const tile={ellipsoids:rows,groups:[g],items:[{materialId:'stone'}]};
 const view={camera:{position:v(-3,2,0)},groundSurface:palette.get('sand'),library,groups:new Map(),
  garden:{props:{tiles:new Map([['0,0',tile]])}}};
 if(wet){view.sand={height:()=>0};view.sea={height:()=>4};view.waterMaterial=palette.get('water');}
 scene.sync(view);
 return scene;
}
const panel=(x,z,half=3,top=8,bottom=0)=>stamp('box','add',
 [x,(top+bottom)*.5,z],[.1,(top-bottom)*.5,half],'stone',0);

export {v,palette,sceneAt,crown,course,panel};
