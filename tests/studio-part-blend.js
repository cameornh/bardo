import * as T from 'three';
import {PartUnions} from '../src/asset-studio/part-union.js';
const check=document.querySelector('button'),output=document.querySelector('pre');
check.onclick=()=>{
 check.disabled=true;
 let renderer,unions;
 try{
  renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
  renderer.setSize(240,144);renderer.setClearColor(0x182126);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,240/144,.1,20);
  camera.position.z=5.6;
  const group=new T.Group();scene.add(group);
  const parts=[],materials=new Map();
  for(const [i,color] of ['#8f9061','#b29570'].entries()){
   const id=String(i),part={id,partBlend:0,stamps:[{shape:'sphere',mode:'add',position:[0,0,0],size:[1,1,1],materialId:id,blend:0}]};
   parts.push(part);
   materials.set(id,{color,phase:'solid',opacity:1,roughness:.75,metallic:0,emission:0});
   const sphere=new T.Mesh(new T.SphereGeometry(1,80,60),new T.MeshBasicMaterial({color}));
   sphere.userData.partId=id;sphere.position.x=i?.82:-.82;group.add(sphere);
  }
  unions=new PartUnions(scene,{},'vec3 shade(vec3 c, vec3 n, vec3 p, vec4 props){return c;}','bool belowReflector(vec3 p){return false;}');
  const counts=[],gl=renderer.getContext();
  function draw(blend,separated=false){
   for(const p of parts)p.partBlend=blend;
   unions.clear();unions.add({parts},group,materials);unions.prune();
   if(separated)group.children[1].position.x=3.4;
   group.updateMatrixWorld(true);unions.update();renderer.render(scene,camera);
   const data=new Uint8Array(240*144*4);gl.readPixels(0,0,240,144,gl.RGBA,gl.UNSIGNED_BYTE,data);
   let pixels=0;
   for(let y=0;y<144;y++)for(let x=116;x<124;x++)if(data[(y*240+x)*4]>65)pixels++;
   counts.push(pixels);
   if(!separated){const fig=document.createElement('figure'),c=document.createElement('canvas');
    c.width=240;c.height=144;c.getContext('2d').drawImage(renderer.domElement,0,0);
    fig.append(c,document.createTextNode('Blend '+blend));document.querySelector('section').append(fig);}
  }
  draw(0);draw(.32);draw(.85);
  parts[0].stamps.push({...parts[0].stamps[0],mode:'subtract',position:[-.7,.35,0],size:[.15,.15,.15]});
  draw(.85);draw(.85,true);
  const active=unions.pairs.filter(p=>p.mesh.visible).length;
  const error=gl.getError(),pass=counts[1]>counts[0]+12&&counts[2]>counts[1]+18&&Math.abs(counts[3]-counts[2])<40&&active===0&&error===0&&!gl.isContextLost();
  output.textContent=JSON.stringify({pass,centralStripPixels:counts,visibleJoinsAfterSeparation:active,error});
  for(const obj of group.children){obj.geometry.dispose();obj.material.dispose();}
 }catch(e){output.textContent=String(e);}
 finally{unions?.dispose();renderer?.dispose();}
};
