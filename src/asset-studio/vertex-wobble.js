// Quantize after the perspective divide. The virtual raster belongs to
// the camera, independent of display scale, render resolution and SSAA.
// For a Gaussian the projected centre is the vertex. Move its entire
// footprint together, retaining the covariance and all local coordinates.
export const vertexWobbleControls=`
 <label for="studio-wobble">Vertex wobble <output for="studio-wobble" id="studio-wobble-value"></output>
  <input id="studio-wobble" type="range" min="0" max="100" step="1" value="100"></label>
 <label for="studio-wobbleRows">Grid height <output for="studio-wobbleRows" id="studio-wobbleRows-value"></output>
  <input id="studio-wobbleRows" type="range" min="60" max="540" step="1" value="280"></label>
 <small>Fewer rows give larger steps as you move. The grid leaves image resolution unchanged.</small>`;

export function vertexGrid(aspect,rows,amount){
 return [Math.max(1,Math.round(aspect*rows)),rows,amount];
}

// CPU projection reference in homogeneous clip coordinates.
export function snapClip([x,y,z,w],[cols,rows,amount]){
 if(w<=0||amount===0)return [x,y,z,w];
 function snap(axis,size){
  const u=(axis/w+1)*(.5*size);
  return axis+(Math.floor(u+.5)-u)*(2*amount/size)*w;
 }
 return [snap(x,cols),snap(y,rows),z,w];
}

export function bindVertexWobble($,params){
 const grid={value:null,aspect:1,resize(aspect){
  this.aspect=aspect;
  this.value=vertexGrid(aspect,$('wobbleRows').valueAsNumber,$('wobble').valueAsNumber/100);
 }};
 for(const [key,unit] of [['wobble','%'],['wobbleRows',' rows']]){
  const slider=$(key),initial=slider.defaultValue;
  const value=params.get(key);
  if(value?.trim()&&Number.isFinite(Number(value)))slider.value=String(Math.round(Number(value)));
  slider.oninput=()=>{
   $(key+'-value').textContent=slider.value+unit;
   grid.resize(grid.aspect);
  };
  slider.onchange=()=>{
   slider.oninput();
   const url=new URL(location.href);
   if(slider.value===initial)url.searchParams.delete(key);
   else url.searchParams.set(key,slider.value);
   history.replaceState(history.state,'',url);
  };
  slider.oninput();
 }
 return grid;
}

// A splat that reconstructs its local intersection from gl_FragCoord needs
// the inverse translation for its ray. Screen textures still use the actual pixel.
export function rayShiftGLSL(uniforms){
 return uniforms?.vertexGrid?'flat varying vec2 rasterDelta;\n':'\n#define rasterDelta vec2(0.)\n';
}

// Historical sessions have no grid. Never modify the projection matrix
// itself. Picking, physical state, bounds and light cameras use full precision.
export function projectionGLSL(uniforms,withRay=false){
 if(!uniforms?.vertexGrid)return `
 #define rasterClip(p) (p)
 #define rasterShift(p) vec2(0.)
 `;
 return `
 ${withRay?rayShiftGLSL(uniforms):''}
 uniform vec3 vertexGrid;
 vec2 rasterShift(vec4 p){
  if(vertexGrid.z==0.||p.w<=0.)return vec2(0.);
  vec2 u=(p.xy/p.w+1.)*(.5*vertexGrid.xy);
  return (floor(u+.5)-u)*(2.*vertexGrid.z/vertexGrid.xy);
 }
 vec4 rasterClip(vec4 p){
  vec2 shift=rasterShift(p);
  ${withRay?'rasterDelta=shift;':''}
  p.xy+=shift*p.w;
  return p;
 }
 `;
}
