const legacyFoliageControl='<label>Foliage blend <output id="studio-patch-value">100%</output><input type="range" id="studio-patch-blend" min="0" max="175" value="100" step="5"></label>';
export const beachRenderingControls=(sceneUnion=false,extra='')=>`<fieldset><legend>Rendering</legend>
 <label>Resolution <output id="studio-pixels"></output><input type="range" id="studio-resolution" min="10" max="125" step="1" title="Percentage of the displayed width and height"></label>
 <label>LOD distance <output id="studio-lod-value"></output><input type="range" id="studio-lod" min="25" max="500" step="1" title="Higher values retain more detail at distance. Above 100% can be expensive."></label>
 ${sceneUnion?'':legacyFoliageControl}
 <button id="studio-lod-auto" type="button">Auto LOD</button>
 ${extra}
</fieldset>`;

export const beachControls=beachRenderingControls();

// Use the presented frame interval including GPU stalls. Ignore startup and
// background tabs. Never chase load after calibration or touch resolution.
export function chooseDistance(cores,ms){
 const initial=cores<=4?30:cores<=8?36:45;
 return ms==null?initial:Math.max(25,Math.min(100,Math.round(initial*Math.sqrt(55/ms))));
}
export function bindBeachDetail($,view,compactMidrange=false){
 const lod=$('lod'),res=$('resolution'),auto=$('lod-auto');
 let frames=[],start,last,resizeAt=0;
 const settings={
  compactMidrange,
  distance:view.balancedBeach?chooseDistance(navigator.hardwareConcurrency):100,
  automatic:view.balancedBeach,
  ratio(w,h,fallback){
   const scale=settings.scale??fallback;
   res.value=Math.round(scale*100);
   $('pixels').textContent=res.value+'% · '+Math.floor(w*scale)+' × '+Math.floor(h*scale);
   return scale;
  },
  sample(now){
   if(resizeAt&&now>=resizeAt){resizeAt=0;view.resize();}
   if(!settings.automatic||!view.garden||document.hidden)return;
   start??=now;
   const dt=now-last;last=now;
   if(now-start<1400||!(dt>0&&dt<1000))return;
   frames.push(dt);
   if(frames.length>=24){
    settings.distance=chooseDistance(navigator.hardwareConcurrency,frames.sort((a,b)=>a-b)[12]);
    settings.automatic=false;show(true);
   }
  }
 };
 const patch=$('patch-blend');
 if(!patch)settings.patchBlend=0;
 if(patch)patch.oninput=()=>{settings.patchBlend=patch.valueAsNumber/100;$('patch-value').textContent=patch.value+'%';};
 function show(selected=false){
  lod.value=settings.distance;
  $('lod-value').textContent=lod.value+'%'+(settings.automatic?' · measuring':selected?' · auto':'');
  auto.disabled=settings.automatic;
  if(view.garden)view.garden.reeds.signature=undefined;
 }
 lod.oninput=()=>{settings.automatic=false;settings.distance=+lod.value;show();};
 auto.onclick=()=>{settings.automatic=true;start=last=undefined;frames=[];show();};
 res.oninput=()=>{settings.scale=+res.value/100;resizeAt=performance.now()+100;$('pixels').textContent=res.value+'%';};
 show();return settings;
}
