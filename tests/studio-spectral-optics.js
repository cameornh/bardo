import * as T from 'three';
import {benchSkyGLSL} from './studio-spectral-sky.js';
import {benchCamera} from './studio-spectral-camera.js';
import {nacreSpecimenGLSL} from './studio-nacre-specimen.js';
import {spectralGLSL,finishes,spectralBands,materialBands,integrateSpectrum,finishResponse} from '../src/asset-studio/spectral-optics.js';
import {photometeorGLSL,phaseTexture} from '../src/asset-studio/photometeors.js';
import {prismReceiver,greenLine} from '../src/asset-studio/spectral-prism.js';
import {prismFootprints,prismStudyGLSL,primaryBands} from '../src/asset-studio/prism-study.js';
const $=id=>document.getElementById(id),canvas=document.querySelector('canvas');
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:false});}catch{
 import('./studio-spectral-reference.js').then(m=>m.startCPUReference());
}
if(renderer)startGPU();
function startGPU(){
renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));
const scene=new T.Scene(),cam=new T.Camera(),u={};
for(const k of ['mode','id','spacing','light','turn','weather','elevation','beam','aspect','probe','incidence','single','bandCount'])u[k]={value:0};
u.depositCount={value:0};u.deposits={value:Array.from({length:64},()=>new T.Vector4())};u.prismLayout={value:0};
u.nacreParameters={value:new T.TextureLoader().load('/optics-references/nacre-parameters.png',()=>scheduleView())};
u.phaseOptics={value:phaseTexture()};u.receiver={value:null};u.prismWeights={value:[]};
u.viewBasis={value:new T.Matrix3()};u.eyeWorld={value:new T.Vector3()};u.skyZoom={value:1};
const shader=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,
 vertexShader:'varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:spectralGLSL+photometeorGLSL+`
 varying vec2 v;uniform int mode,id,weather,bandCount;uniform float aspect,spacing,light,turn,elevation,beam,probe,incidence,single;
 uniform sampler2D nacreParameters,receiver;uniform vec3 prismWeights[64];
 uniform vec3 eyeWorld;uniform mat3 viewBasis;uniform float skyZoom;
 ${nacreSpecimenGLSL}
 mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 vec3 room(vec3 p,vec3 ray){
  vec3 col=mix(vec3(.033,.043,.055),vec3(.32,.40,.48),smoothstep(-.25,.9,ray.y));
  if(ray.y<-.001){
   vec2 floorP=p.xz+ray.xz*max(0.,(p.y+1.05)/-ray.y);
   col=mix(vec3(.076,.093,.11),vec3(.16,.19,.205),.5+.5*cos(2.1*floorP.x)*cos(2.1*floorP.y));
  }
  vec3 r=ray;r.xz=spin(light)*r.xz;
  col+=vec3(3.4)*smoothstep(.963,.981,dot(r,normalize(vec3(.32,.69,.66))));
  col+=vec3(.63)*smoothstep(.74,.77,r.x)*(1.-smoothstep(.21,.27,abs(r.y-.28)));
  return col;
 }
 vec3 specimen(vec2 screen){
  vec3 eye=eyeWorld,ray=normalize(viewBasis*vec3(.48*screen,-1.));
  vec3 size=id==4?vec3(1.1,.81,.20):id==6?vec3(1.13,.77,1.):id==5?vec3(.72,.96,.65):vec3(.90);
  vec3 o=eye,d=ray;o.xz=spin(turn)*o.xz;d.xz=spin(turn)*d.xz;
  vec3 od=o/size,dd=d/size,normal;float dist;bool backing=false;
  if(id==6){
   if(!shellHit(od,dd,dist,normal,backing))return room(eye,ray);
  }else{
   float a=dot(dd,dd),b=dot(od,dd),disc=b*b-a*(dot(od,od)-1.);
   if(disc<=0.)return room(eye,ray);
   dist=(-b-sqrt(disc))/a;normal=od+dd*dist;
  }
  vec3 p=eye+dist*ray,local=od+dd*dist;
  vec3 n=normalize(normal/size);n.xz=spin(-turn)*n.xz;
  vec3 axis=vec3(cos(turn),0.,sin(turn)),l=normalize(vec3(sin(light),.55,cos(light)));
  vec3 reflected=room(p,reflect(ray,n)),bg=room(p,ray);
  vec3 base=id==3?vec3(.75,.68,.55):id==4?vec3(.033,.023,.016):vec3(.15,.135,.107);
  if(backing)return mix(vec3(.12,.083,.054),vec3(.32,.28,.20),nacreNoise(local*25.))*(.26+.85*max(0.,dot(n,l)))+.045*reflected;
  if(id==6){
   vec2 uv=local.xy*.5+.5;
   vec3 sampleData=texture2D(nacreParameters,uv).rgb;
   float relief=sampleData.b-textureLod(nacreParameters,uv,3.).b;
   vec2 stepUV=vec2(.0025,0.);
   vec2 slope=vec2(textureLod(nacreParameters,uv+stepUV,2.).b-textureLod(nacreParameters,uv-stepUV,2.).b,
                   textureLod(nacreParameters,uv+stepUV.yx,2.).b-textureLod(nacreParameters,uv-stepUV.yx,2.).b);
   vec3 bump=vec3(-.58*slope,0.);bump.xz=spin(-turn)*bump.xz;
   n=normalize(n+bump);
   float layer=spacing*(.73+.58*sampleData.r);
   vec3 h=normalize(l-ray),r=reflect(ray,n);
   vec3 fromLamp=finishSpectrum(id,dot(-ray,h),layer);
   vec3 fromRoom=finishSpectrum(id,dot(-ray,n),layer);
   float nl=max(0.,dot(n,l)),nh=max(0.,dot(n,h)),gloss=clamp(sampleData.g+.05,0.,1.);
   float strength=.10+.96*sampleData.b;
   vec3 substrate=mix(vec3(.31,.158,.085),vec3(.24,.26,.24),gloss)*strength*(.35+.65*nl);
   float flash=pow(nh,22.);
   vec3 incident=room(p,r);
   vec3 coating=fromLamp*(.17+1.6*flash)*nl+fromRoom*(.12+.86*incident);
   return max(vec3(0.),substrate+strength*gloss*coating+(.035+.20*gloss)*incident+
     vec3(.45*flash*gloss+.24*relief));
  }
  vec3 lit=base*(.13+max(0.,dot(n,l))*.74);
  if(id==1||id==2){
   vec3 film=finishSpectrum(id,-dot(n,ray),spacing*localSpacing(id,local));
   return mix(id==1?bg:vec3(.033,.067,.073),reflected,film)+film*pow(max(0.,dot(reflect(ray,n),l)),54.)*3.;
  }
  vec3 body=structuralLight(lit,vec2(float(id),spacing),local,n,-ray,l,vec3(2.1),axis);
  vec3 coat=finishSpectrum(id,-dot(n,ray),spacing*localSpacing(id,local));
  return body+reflected*(.038+.19*coat);
 }
 ${benchSkyGLSL}
 float boundaryPower(float n1,float n2,float c1,float c2){
  float s=(n1*c1-n2*c2)/(n1*c1+n2*c2),p=(n2*c1-n1*c2)/(n2*c1+n1*c2);return 1.-.5*(s*s+p*p);
 }
 vec3 sampledPrism(float x){
  vec3 col=vec3(0.);for(int j=0;j<64;j++){
   if(j>=bandCount)break;
   float nm=single>.5?546.1:bandCount==3?(j==0?610.:j==1?550.:460.):380.+340.*(float(j)+.5)/float(bandCount);
   float n=1.62+(.62/36.)*(1./(nm*nm)-1./(587.56*587.56))/(1./(486.13*486.13)-1./(656.27*656.27));
   float sr=sin(incidence)/n,cr=sqrt(1.-sr*sr);
   float s2=.86602540378*cr-.5*sr,c2=.5*cr+.86602540378*sr;
   float se=n*s2;if(abs(se)>=1.)continue;
   float ce=sqrt(1.-se*se),relative=radians(x+60.)-incidence,width=.095;
   // Compare the two ray directions directly. At subdegree beam widths
   // the sine residual avoids cancellation of several nearly equal angles.
   float dx=(sin(relative)*ce-cos(relative)*se)/radians(width);
   vec3 weight=prismWeights[j];
   col+=weight*exp(-.5*dx*dx)*boundaryPower(1.,n,cos(incidence),cr)*boundaryPower(n,1.,c2,ce)/(width*sqrt(6.2831853)*512./39.);
  }return max(vec3(0.),col);
 }
 ${prismStudyGLSL}
 uniform float prismLayout;
 void main(){
  if(probe>1.5){gl_FragColor=vec4(sampledPrism(35.+39.*(.5+.5*v.x)),1.);return;}
  if(probe>.5){gl_FragColor=vec4(finishSpectrum(id,light,spacing),1.);return;}
  vec2 p=v*vec2(aspect,1.);vec3 col;
  if(mode==0)col=specimen(p/max(.32,min(1.,aspect))*.85);
  else if(mode==1)col=sky(p);
  else if(prismLayout<.5)col=prismRoom(p/max(.4,min(1.,aspect)));
  else{
   float x=(v.x*.5+.5),stripe=1.-smoothstep(.12,.16,abs(abs(v.y)-.19));
   vec3 flux=v.y>0.?sampledPrism(35.+39.*x):texture2D(receiver,vec2(x,.5)).rgb;
   col=vec3(.027,.034,.042)+stripe*max(vec3(0.),flux)*5.;
  }
  gl_FragColor=vec4(col/(1.+col*.55),1.);
  #include <colorspace_fragment>
 }`});
const mesh=new T.Mesh(new T.PlaneGeometry(2,2),shader);mesh.frustumCulled=false;scene.add(mesh);
for(const [i,f] of finishes.entries())if(i)$('finish').add(new Option(f.name,i));
$('finish').value='6';
function update(){
 const choice=$('study').value;
 for(const id of ['material','sky','prism'])$(id).hidden=id!==choice;
 const chart=choice==='prism'&&$('layout').selectedIndex===1;
 $('camera-help').hidden=chart;$('reset-camera').hidden=chart;
 $('shell-reference').hidden=choice!=='material'||+$('finish').value!==6;
 $('comparison').hidden=choice!=='prism';
 for(const el of document.querySelectorAll('input'))el.previousElementSibling.value=el.value;
 const rad=Math.PI/180;
 Object.assign(u.mode,{value:['material','sky','prism'].indexOf(choice)});
 u.id.value=+$('finish').value;u.spacing.value=+$('spacing').value;
 u.light.value=+$('light').value*rad;u.turn.value=+$('rotate').value*rad;
 u.weather.value=$('weather').selectedIndex;u.beam.value=+$('beam').value;u.elevation.value=+$('elevation').value*rad;
 if(choice==='prism'){
  const angle=+$('incidence').value,single=$('source').selectedIndex===1,primaries=$('bands').value==='rgb',n=primaries?3:+$('bands').value;
  u.prismLayout.value=$('layout').selectedIndex;$('comparison').hidden=!u.prismLayout.value;
  const deposits=prismFootprints(angle,n,single,primaries);u.depositCount.value=deposits.length;
  deposits.forEach((p,i)=>u.deposits.value[i].set(p.x,...p.rgb));
  const dense=prismReceiver(angle,340,single),sample=prismReceiver(angle,n,single,512,primaries?primaryBands:null);
  const data=new Float32Array(512*4);
  for(let i=0;i<512;i++)for(let c=0;c<3;c++)data[4*i+c]=dense.image[3*i+c];
  u.receiver.value?.dispose();u.receiver.value=new T.DataTexture(data,512,1,T.RGBAFormat,T.FloatType);u.receiver.value.needsUpdate=true;
  const weights=single?[greenLine]:primaries?primaryBands:spectralBands(n);u.prismWeights.value=Array.from({length:64},(_,i)=>new T.Vector3(...(weights[i]?.rgb??[0,0,0])));
  u.bandCount.value=single?1:n;u.single.value=Number(single);u.incidence.value=angle*rad;
  $('reading').textContent='Transmitted power '+(100*dense.power).toFixed(1)+'% · reference · sampled power '+(100*sample.power).toFixed(1)+'%';
 }else $('reading').textContent=choice==='material'?'20 visible wavelengths · '+finishes[u.id.value].name:
 ['Primary and reversed secondary arcs face away from the sun.','Small droplets broaden and desaturate the bow.','Uniform droplets diffract light around the sun.','Changes in droplet size distort the corona into patches of color.','Hexagonal ice prisms redirect light around the sun.'][u.weather.value];
 orbit.select(chart?'chart':choice==='sky'?'sky'+u.weather.value:choice,u.elevation.value);
 const rect=canvas.getBoundingClientRect();renderer.setSize(rect.width,rect.height,false);u.aspect.value=rect.width/rect.height;renderView();
}
function verify(){
 const target=new T.WebGLRenderTarget(1,1),pixel=new Uint8Array(4);
 let error=0,count=0;u.probe.value=1;renderer.setRenderTarget(target);
 for(let id=1;id<9;id++)for(const cos of [.23,.63,.98]){
  u.id.value=id;u.light.value=cos;u.spacing.value=.97;renderer.render(scene,cam);renderer.readRenderTargetPixels(target,0,0,1,1,pixel);
  const rgb=integrateSpectrum(materialBands,nm=>finishResponse(id,cos,.97,nm));
  error=Math.max(error,...rgb.map((v,c)=>Math.abs(pixel[c]/255-Math.min(1,v))));count++;
 }
 target.setSize(512,1);
 const pixels=new Uint8Array(512*4);u.probe.value=2;
 let prismError=0;const angle=54;
 u.incidence.value=angle*Math.PI/180;
 for(const [bands,single,primaries] of [[3,false,true],[20,false,false],[64,false,false],[1,true,false]]){
  const weights=single?[greenLine]:primaries?primaryBands:spectralBands(bands);
  weights.forEach((w,i)=>u.prismWeights.value[i].fromArray(w.rgb));
  u.single.value=Number(single);u.bandCount.value=bands;renderer.setRenderTarget(target);
  renderer.render(scene,cam);renderer.readRenderTargetPixels(target,0,0,512,1,pixels);
  const cpu=prismReceiver(angle,bands,single,512,weights).image;
  for(let x=0;x<512;x++)for(let c=0;c<3;c++)
   prismError=Math.max(prismError,Math.abs(pixels[4*x+c]/255-Math.min(1,Math.max(0,cpu[3*x+c]))));
 }
 renderer.setRenderTarget(null);target.dispose();u.probe.value=0;
 const glError=renderer.getContext().getError();
 const result={samples:count,maxLinearError:error,prismReceiverPixels:2048,prismError,glError,pass:error<.006&&prismError<.006&&!glError};
 document.body.dataset.validation=JSON.stringify(result);
 document.getElementById('validation').textContent=(result.pass?'GPU checks passed':'GPU check failed')+' · maximum linear RGB error '+Math.max(error,prismError).toFixed(4);
}
u.prismWeights.value=Array.from({length:64},()=>new T.Vector3());
$('check-coast').onclick=async function(){
 this.disabled=true;
 try{
  const {checkCoastalOptics}=await import('./studio-spectral-coast.js');
  const r=checkCoastalOptics(renderer);
  $('coast-result').textContent=(r.pass?'Passed':'Failed')+' · primary '+r.primary+' pixels · secondary '+r.secondary+' · outside angular range '+r.elsewhere+' · changed without direct light '+r.darkPixels;
 }catch(e){$('coast-result').textContent=e.message;}finally{this.disabled=false;update();}
};
let pending=false,lastDraw=-Infinity;
function scheduleView(){
 if(pending)return;
 pending=true;
 function frame(t){
  if(t-lastDraw<1000/60-.4){requestAnimationFrame(frame);return;}
  pending=false;lastDraw=t;renderView();
 }
 requestAnimationFrame(frame);
}
const orbit=benchCamera(canvas,scheduleView);
function renderView(){
 orbit.camera.updateMatrixWorld();u.viewBasis.value.setFromMatrix4(orbit.camera.matrixWorld);
 u.eyeWorld.value.copy(orbit.camera.position);u.skyZoom.value=orbit.skyZoom;renderer.render(scene,cam);
}
$('reset-camera').onclick=()=>orbit.reset();
const params=new URLSearchParams(location.search);
if(params.get('study')==='sky'){
 $('study').value='sky';
 const weather=Number(params.get('weather'));
 if(Number.isInteger(weather)&&weather>=0&&weather<=4)$('weather').selectedIndex=weather;
}
verify();update();document.querySelector('aside').addEventListener('input',update);new ResizeObserver(update).observe(canvas.parentElement);
}
