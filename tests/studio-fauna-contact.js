import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,results=document.createElement('section'),report=document.createElement('pre');
 results.id='results';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<150&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {garden,renderer,camera,sea,controls}=view,land=garden.land;
  const errors=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  land.setClimate({...land.climate,dayOfYear:155,solarHour:12,cloudCover:0,relativeHumidity:.62},view.groundSurface);
  view.applyClimate(land.climate,view.groundSurface);
  Object.assign(garden.weather,{cloudCover:0,targetRH:.62,pressureHpa:1018});
  sea.reset();sea.setWind(4,48);
  sea.sampleTime(5);
  const sim=garden.fauna.sim;
  const wind={speed:4,x:2,z:2};
  for(let i=0;i<5;i++)sim.step(.04,land,wind,sea,garden.ecology,view.activePhysics);
  for(const species of ['ghost-crab','fiddler-crab','mole-crab','hermit-crab']){
   const animals=sim.agents.filter(a=>a.speciesId===species&&a.visibility>.1&&a.alive!==false&&a.state!=='burrowed'&&(species!=='mole-crab'||a.state==='swash-riding'));
   const a=animals.sort((a,b)=>species==="mole-crab"?b.len-a.len:b.y-a.y)[0];
   if(!a)throw Error('Missing '+species);
   const d=Math.max(.105,a.width*4);
   const eye={x:a.x-d*.65,z:a.z-d*.75};
   const contact=garden.props.contact;
   contact.update(land,eye,view.sand,view.activePhysics?.sandTerrain);
   const y=contact.height(a.x,a.z)+a.y-sim.land.height(a.x,a.z);
   camera.position.set(eye.x,Math.max(y+d*.65,contact.height(eye.x,eye.z)+.04),eye.z);
   controls.target.set(a.x,y,a.z);
   controls.minDistance=.04;
   controls.update();
   controls.enableDamping=false;
   draw.call(view);
   if(errors.length || renderer.getContext().isContextLost())throw Error(errors.join(' ')||'Lost graphics context');
   const figure=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();
   const err=Math.min(...garden.fauna.ellipsoids.map(e=>Math.hypot(e.cx-a.x,e.cy-y,e.cz-a.z)));
   caption.textContent=img.alt=species+' · '+a.state+' · nearest part '+(err*1000).toFixed(1)+' mm';
   figure.append(img,caption);
   results.append(figure);
  }
  report.textContent='Rendered '+results.childElementCount+' views.';
 }catch(e){report.textContent=String(e.stack||e);}
 finally{
  window.dispatchEvent(new Event('pagehide'));
  StudioView.prototype.draw=draw;
  results.append(report);
  document.body.append(results);
 }
};
