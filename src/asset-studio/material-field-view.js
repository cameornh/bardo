import {projectionGLSL} from './vertex-wobble.js';
import {sootRGB} from './fire-spectrum.js';
import {sootOpacity} from './gas-combustion.js';
import {fireFrontGLSL} from './fire-front.js';
import {drawFireDetails} from './fire-light.js';
import * as THREE from 'three';
import {clamp} from './material-air.js';

const capacity=1536;
// Short lived surface bubbles and a cooling, drifting plume of condensed
// droplets. The heat graph supplies the emission rate, never the renderer.
function drawBoiling(liquids,time,wind,put){
 let count=0;
 const drift=.045*Math.min(5,wind.speed),angle=wind.heading*Math.PI/180;
 for(const e of liquids.emissions){
  const age=time-e.time;
  if(age>=1)continue;
  const strength=Math.min(1,Math.sqrt(e.rate/.001)),p=e.position;
  const n=Math.ceil(10*strength);
  for(let i=0;i<n;i++){
   if(++count>350)return;
   const phase=i*2.4+e.time*12.8;
   const r=e.radius*.78*Math.sqrt((i+.35)/n);
   const x=p.x+Math.cos(phase)*r,z=p.z+Math.sin(phase)*r;
   if(!e.jet&&age<.17){
    const w=Math.min(.006,e.radius*.13)*(.45+.34*Math.sin(phase)+age*2.4);
    put(x,e.y+age*.06,z,w,w*.83,mist,.78*strength,0,1,0,0,-1.25);
   }
   if(e.wet&&i%3===0){
    const w=.01+age*.042;
    const travel=e.jet ? .19*(-Math.expm1(-age*5)) : 0;
    put(x+age*(drift*Math.cos(angle)+.015*Math.sin(phase))+travel*(e.jet?.x??0),
     e.y+.012+age*(.19+.05*Math.cos(phase))+travel*(e.jet?.y??0),
     z+age*drift*Math.sin(angle)+travel*(e.jet?.z??0),w,1.7*w,mist,(e.jet?.22:.115)*strength*(1-age)**2);
   }
  }
 }
}
const vertex=`
attribute vec3 center,sigma,majorAxis;attribute vec4 tint;
attribute float phase;
attribute vec3 tip,bodyColor;
varying vec3 cooler,shoulder;
varying vec3 plumePoint;varying vec2 front;
uniform vec2 viewport;
varying vec2 offset;varying vec4 color;varying float glow;
void main(){
 vec4 c=viewMatrix*vec4(center,1.);float z=max(.03,-c.z);
 vec3 dx=vec3(1.,0.,c.x/z)*(projectionMatrix[0][0]*viewport.x*.5/z);
 vec3 dy=vec3(0.,1.,c.y/z)*(projectionMatrix[1][1]*viewport.y*.5/z);
 vec3 x=dx*mat3(viewMatrix),y=dy*mat3(viewMatrix);
 float r2=sigma.x*sigma.x,stretch=sigma.y*sigma.y-r2;
 float u1=dot(x,majorAxis),u2=dot(y,majorAxis);
 float a=r2*dot(x,x)+stretch*u1*u1+.25,b=r2*dot(x,y)+stretch*u1*u2,d=r2*dot(y,y)+stretch*u2*u2+.25;
 float m=(a+d)*.5,e=length(vec2((a-d)*.5,b)),angle=.5*atan(2.*b,a-d+1e-12);
 vec2 u=vec2(cos(angle),sin(angle)),v=vec2(-u.y,u.x);
 offset=position.xy*2.6;vec2 px=u*sqrt(max(.2,m+e))*offset.x+v*sqrt(max(.2,m-e))*offset.y;
 vec2 lens=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
 plumePoint=center+vec3(px*2.*z/(viewport*lens),0.)*mat3(viewMatrix);
 front=vec2(phase,dot(offset,u1*u1+u2*u2>1e-7?normalize(vec2(dot(u,vec2(u1,u2)),dot(v,vec2(u1,u2)))):vec2(0.)));
 vec4 clip=rasterClip(projectionMatrix*c);clip.xy+=px*2./viewport*clip.w;
 // Grounded ash is a thin layer. Put the footprint on its local plane
 // so a constant billboard depth cannot cut a straight chord through it.
 if(phase== -2.){
  vec3 ray=plumePoint-cameraPosition;
  if(abs(ray.y)>.0001){
   float t=clamp((center.y-cameraPosition.y)/ray.y,.6,1.5);
   vec4 bed=projectionMatrix*vec4(c.xyz*t,1.);
   clip.z=bed.z/bed.w*clip.w;
   plumePoint=cameraPosition+t*ray;
  }
 }
 gl_Position=c.z<-.03?clip:vec4(2.,2.,2.,1.);color=tint;glow=sigma.z;cooler=tip;shoulder=bodyColor;
}`;
const hot=[1,.11,.018],cold=[.02,.18,1],neutral=[.1,.55,.27],gold=[1,.68,.08],mist=[.78,.87,.94];
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);

// Sample the same chamber cells as the pressure solver. Incandescence
// and attenuation both depend on the soot actually left in each cell.
// Normal depth testing keeps a closed opaque lid opaque.
function drawChambers(pockets,thermal,put){
 const point=new THREE.Vector3();
 for(const p of pockets){
  if(!thermal&&!p.soot)continue;
  for(const f of thermal?[p.flow,p.bath]:[p.flow]){
   if(!f)continue;
   const h=f.grid.h;
   for(const k of f.grid.cells){
    const opacity=thermal ? .16 : sootOpacity(f.soot[k],h);
    if(opacity<.006)continue;
    point.copy(f.centres[k]);
    let T=f.temperature(k);
    // Preserve the resolved hot sheet in the shared draw budget. One
    // Gaussian per parent, located at the heat-release centroid.
    const front=f.front;
    if(front&&!thermal){
     let E=0,sum=0,dx=0,dy=0,dz=0;
     const F=front.fraction,mid=.5+.5/front.n;
     for(const j of front.byIndex[k]){
      const J=front.released[j];
      if(!J)continue;
      E+=J;sum+=J*front.temperature(j);
      dx+=J*(F[0][j]-mid);dy+=J*(F[1][j]-mid);dz+=J*(F[2][j]-mid);
     }
     if(E>0){
      point.x+=h*dx/E;point.y+=h*dy/E;point.z+=h*dz/E;
      T=sum/E;
     }
    }
    const {x,y,z}=f.region.grid.world(point);
    if(thermal)put(x,y,z,h*.48,h*.48,thermal(T),opacity);
    else{
     const light=clamp((T-750)/620,0,1);
     const col=light?mix([.065,.054,.049],sootRGB(T),light):[.065,.054,.049];
     put(x,y,z,h*.48,h*.48,col,opacity,0,1,0,light,light?0:-1);
    }
   }
  }
 }
}

export class MaterialFieldView {
 constructor(uniforms,lighting){
  this.scene=new THREE.Scene();
  const g=new THREE.InstancedBufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
  for(const [name,size] of [['center',3],['sigma',3],['majorAxis',3],['tint',4],['phase',1],['tip',3],['bodyColor',3]])g.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(capacity*size),size).setUsage(THREE.DynamicDrawUsage));
  const mat=new THREE.ShaderMaterial({uniforms:{...uniforms,drift:{value:new THREE.Vector3()},debug:{value:0}},vertexShader:projectionGLSL(uniforms)+vertex,
   fragmentShader:lighting+`
   varying vec4 color;varying vec2 offset;varying float glow;uniform float debug;
   ${fireFrontGLSL}
   void main(){float r=dot(offset,offset);if(r>6.7)discard;
    vec3 n=normalize(vec3(offset.x*.32,1.,offset.y*.32));
    vec3 lit=mix(.5+env(n,1.),vec3(1.),max(debug,glow));
    #ifdef SHORE_PLUME
    if(debug==0.&&(front.x== -1.||front.x== -2.||front.x== -3.)){
     vec3 eye=normalize(cameraPosition-plumePoint),spec;
     // Smoke scatters even when lit from behind. A flake has two faces,
     // while deposited ash only receives light from above the bed.
     bool smoke=front.x== -1.,dust=front.x== -2.;
     vec3 normal=dust?vec3(0.,1.,0.):normalize(eye+.21*vec3(offset.x,offset.y,0.));
     float vis=sampleSunShadow(plumePoint,normal);
     vec3 local=studioIrradiance(plumePoint,normal,eye,1.,spec);
     if(!dust)local+=studioIrradiance(plumePoint,-normal,eye,1.,spec);
     float mu=dot(eye,normalize(sunDirection));
     float direct=smoke?.26+.52*pow(max(0.,-mu),4.):dust?max(0.,sunDirection.y):abs(mu);
     vec3 sky=smoke?.282094792*environment[0]:env(normal,1.);
     lit=max(vec3(.001),sky+vis*sunColor*direct+local*(smoke?.68:1.));
    }
    #endif
    float density=exp(-.5*r);
    vec3 edge=mix(vec3(1.),vec3(1.,.32,.10),glow*(1.-density));
    gl_FragColor=(front.x==0.||front.x== -3.)?vec4(color.rgb*lit*edge,color.a*density):plumeLight(lit,r);
    if(front.x==-1.25){
     float rim=exp(-3.6*pow(abs(r-1.36),2.));
     vec2 glint=offset-vec2(-.43,.62);
     float shine=exp(-9.*dot(glint,glint));
     gl_FragColor=vec4(lit*color.rgb*(.44*rim+shine),color.a*(.69*rim+shine+.12*density));
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,transparent:true,depthWrite:false});
  this.mesh=new THREE.Mesh(g,mat);this.mesh.frustumCulled=false;this.scene.add(this.mesh);
 }
 draw(renderer,camera,world,mode='natural',shore=false){
  if(!world)return;
  const g=this.mesh.geometry,m=this.mesh.material;
  if(shore!==!!m.defines.SHORE_PLUME){
   if(shore)m.defines.SHORE_PLUME=1;else delete m.defines.SHORE_PLUME;
   m.needsUpdate=true;
  }
  const fieldChanged=world!==this.world||mode!==this.mode||world.version!==this.version;
  const visiblePlume=mode==='natural'||mode==='reaction';
  const boiling=world.liquids?.emissions.length;
  const pockets=world.liquids?.pressureSolver?.pockets;
  if(fieldChanged||(visiblePlume&&(world.plume.version!==this.plumeVersion||boiling||pockets?.size))){
   const debug=mode!=='natural';m.depthTest=!debug;m.uniforms.debug.value=Number(debug);
   let n=fieldChanged?0:this.fieldCount;
   const put=(x,y,z,r,h,col,alpha,ax=0,ay=1,az=0,glow=0,phase=0,spectrum=null)=>{
    if(alpha<.006||n>=capacity)return;
    g.attributes.center.setXYZ(n,x,y,z);g.attributes.sigma.setXYZ(n,r,h,glow);
    g.attributes.phase.setX(n,phase);
    g.attributes.majorAxis.setXYZ(n,ax,ay,az);
    if(spectrum){
     g.attributes.tip.setXYZ(n,...spectrum.cool);
     g.attributes.bodyColor.setXYZ(n,...spectrum.mid);
    }
    g.attributes.tint.setXYZW(n,...col,Math.min(.94,alpha));n++;
   };
   const fromTemperature=t=>t<293?mix(neutral,cold,clamp((293-t)/40,0,1)):mix(neutral,hot,clamp((t-293)/220,0,1));
   if(fieldChanged){
    if(debug)for(const s of world.nodes){
     const p=s.position,r=clamp(s.radius*.47,.04,.55);
     if(mode==='temperature')put(p.x,p.y,p.z,r,r,fromTemperature(s.t),.8);
     else if(mode==='fusion')put(p.x,p.y,p.z,r,r,mix([.51,.34,.19],[.08,.77,1],s.core?.melt??s.melt),.83);
     else if(mode==='charge'){
      const active=s.electrode!=null||Math.abs(s.volts)>.02||s.watts>.01;
      if(active||s.material.electricalConductivity>.01)
       put(p.x,p.y,p.z,r*.70,r*.70,mix(cold,gold,clamp(s.volts/48,0,1)),s.electrode!=null?.78:active?.42:.16);
     }
     else if(mode==='moisture'){
      const wet=clamp((s.material.waterContent*s.melt+s.water/(s.area*.12)),0,1);
      put(p.x,p.y,p.z,r*.75,r*.75,[.04,.52,1],.56*wet);
     }
    }
    for(const c of world.air.cells.values()){
     const air=world.air.read(c),x=c.x+.5,y=c.y+.5,z=c.z+.5;
     if(mode==='temperature'){const a=clamp(Math.abs(air.temperature-world.air.temperature)/160,0,.35);put(x,y,z,.46,.46,fromTemperature(air.temperature),a);}
     if(mode==='moisture')put(x,y,z,.42,.42,[.09,.57,1],Math.min(.20,Math.abs(air.humidity-world.air.humidity)*.36));
     if(mode==='natural'||mode==='reaction'){
      const fog=air.humidity>1?air.water*(1-1/air.humidity)+c.vapour:c.vapour;
      put(x,y,z,.42,.48,mist,1-Math.exp(-35*fog));
     }
    }
    // The last few grams of dry solute can lie below the minimum
    // thickness for a continuous liquid surface.
    if(visiblePlume&&world.liquids?.crust.size){
     let grains=0;
     for(const s of world.liquids.crust){
      if(grains>=140)break;
      const {x,y,z}=s.position,phase=52*x+87*z;
      const count=Math.min(60,Math.ceil(s.mass*2400));
      for(let i=0;i<count;i++){
       const a=phase+i*2.4+.48*Math.sin(i*41.7);
       const r=.059*(1+.26*Math.cos(a*3)+.23*Math.sin(a*8))*Math.sqrt((i+1)/count);
       const size=.0027+.0019*Math.sin(i*52+phase);
       put(x+r*Math.cos(a),y+.001,z+r*Math.sin(a),size,size*.62,[.79,.77,.69],.65);
       grains++;
      }
     }
    }
    this.fieldCount=n;
   }
   if(visiblePlume){
    if(boiling)drawBoiling(world.liquids,world.liquids.time,world.liquids.wind,put);
    if(world.fire)m.uniforms.drift.value.fromArray(world.plume.drift);
    // Overlap oriented ellipses along two successive segments of each path.
    // A bright narrow foot and a cooling, tapering tip read as one tongue.
    for(const kind of [1,0])for(const p of world.plume.particles){
     if(p.kind!==kind)continue;
     const u=p.age/p.life;
     const alpha=Math.min(1,u*12)*(1-u)**(kind?1.25:.68);
     let x=p.x,y=p.y,z=p.z;
     if(p.fire){
      const dx=x-p.tail[0],dy=y-p.tail[1],dz=z-p.tail[2],len=Math.hypot(dx,dy,dz)||1;
      const flow=p.excess!=null;
      const warmth=flow?clamp(p.excess/420,0,1):1;
      const width=kind?p.size*(flow?.54+1.82*u:.95+2.48*u):p.size*(flow?.365-.26*u:.52-.36*u);
      const height=kind?width+(flow?.36:.13)*len:Math.min(2*p.size,.92*width+(flow?.56:.39)*len);
      const col=kind?mix([.065,.054,.049],[.34,.36,.39],Math.min(1,u*1.7)):p.spectrum.hot;
      const opacity=kind?clamp(.51+p.soot,.51,.7):.76*p.brightness*(.64+.36*warmth);
      put(x-.41*dx,y-.41*dy,z-.41*dz,width,height,col,opacity*alpha,dx/len,dy/len,dz/len,1-kind,kind?-1:1+u+.17*(1-warmth),p.spectrum);
      continue;
     }
     for(let k=0;k<2;k++){
      const end=k?p.tail:p.prev;
      const dx=x-end[0],dy=y-end[1],dz=z-end[2],d=Math.hypot(dx,dy,dz);
      if(d>.00001){
       const radius=p.size*(kind?.30+.98*u:(.31-.21*u)*(k?1:.69));
       const h=Math.min(p.size*(kind?3:2.4),radius*1.15+d*.52);
       const color=kind?mix([.21,.15,.105],[.29,.30,.32],Math.min(1,u*2)):
        mix([2.3,.87,.12],[1.35,.061,.005],Math.min(1,.12+u*.90+(k?0:.10)));
       put((x+end[0])*.5,(y+end[1])*.5,(z+end[2])*.5,radius,h,color,
        alpha*(kind?.19:.74),dx/d,dy/d,dz/d,1-kind);
      }
      [x,y,z]=end;
     }
    }
    if(world.fire)drawFireDetails(world,put);
   }
   if(pockets?.size&&(visiblePlume||mode==='temperature'))drawChambers(pockets,mode==='temperature'&&fromTemperature,put);
   const first=fieldChanged?0:this.fieldCount;
   for(const a of ['center','sigma','majorAxis','tint','phase','tip','bodyColor']){
    const attr=g.attributes[a];attr.clearUpdateRanges();
    if(n>first){attr.addUpdateRange(first*attr.itemSize,(n-first)*attr.itemSize);attr.needsUpdate=true;}
   }
   this.plumeVersion=world.plume.version;
   g.instanceCount=n;this.world=world;this.version=world.version;this.mode=mode;
  }
  if(g.instanceCount){renderer.autoClear=false;renderer.render(this.scene,camera);}
 }
 dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();}
}
