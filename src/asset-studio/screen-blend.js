import {
 BufferGeometry, Camera, Float32BufferAttribute, FramebufferTexture, LinearFilter,
 Mesh, NoBlending, Scene, ShaderMaterial, Vector2
} from 'three';

// Fit signed distances (in framebuffer pixels) to two branches of the same visible
// contour. A smooth intersection rounds a convex corner; its dual fills a notch.
const fragmentShader = `
 uniform sampler2D frame,sceneDepth;
 uniform float clipRatio;
 float inverseRange(vec2 uv){
  return mix(1.,clipRatio,texture2D(sceneDepth,uv).r);
 }
 uniform vec2 texel;
 uniform float radius, pixelRatio, strength, rounding, wander, joining;
 uniform float pigment, pigmentRadius, saturation, warmth;
 uniform bool compare;
 const float diagonal = .70710678;
 const vec2 ring[8] = vec2[8](vec2(1,0), vec2(diagonal,diagonal), vec2(0,1), vec2(-diagonal,diagonal),
                              vec2(-1,0), vec2(-diagonal,-diagonal), vec2(0,-1), vec2(diagonal,-diagonal));
 vec3 sampleAt(vec2 offset) {
  return texture2D(frame, (gl_FragCoord.xy + offset) * texel).rgb;
 }
 float side(vec2 offset, vec3 axis, vec3 middle) {
  return dot(sampleAt(offset) - middle, axis);
 }
 // Refine each crossing on the enclosing ring, then orient its tangent toward
 // the same colour region. Unresolved thin strokes usually cross four times.
 vec4 boundary(vec2 a, vec2 b, float fa, float fb, vec3 axis, vec3 middle) {
  for (int i=0; i<3; i++) {
   vec2 p = .5*(a+b);
   float fp = side(p,axis,middle);
   if ((fp>0.)==(fa>0.)) { a=p; fa=fp; } else { b=p; fb=fp; }
  }
  vec2 p = mix(a,b,abs(fa)/max(abs(fa)+abs(fb),.00001));
  vec2 gradient = vec2(side(p+vec2(1,0),axis,middle)-side(p-vec2(1,0),axis,middle),
                       side(p+vec2(0,1),axis,middle)-side(p-vec2(0,1),axis,middle));
  return vec4(p,gradient);
 }
 // Find the two facing sides of a gap. A smooth union of their signed
 // distances can then grow a neck where the silhouettes nearly meet.
 float gapDistance(vec2 ray,vec3 axis,vec3 middle) {
  float lo=0., hi=radius;
  for(int i=0;i<4;i++){
   float m=.5*(lo+hi);
   if(side(ray*m,axis,middle)>0.) hi=m; else lo=m;
  }
  return .5*(lo+hi);
 }
 vec2 edgeNormal(vec2 p, vec2 ray, vec2 tangent, vec3 axis, vec3 middle) {
  float stepSize=clamp(.22*radius,1.5,4.);
  vec2 r=stepSize*ray,t=stepSize*tangent;
  vec2 g=vec2(side(p+r,axis,middle)-side(p-r,axis,middle),
              side(p+t,axis,middle)-side(p-t,axis,middle));
  return g/max(.001,length(g));
 }
 vec4 bridge(vec3 original,vec3 samples[8],out vec2 donor) {
  donor=vec2(0.);
  float best=.0324; int index=-1;
  for(int i=0;i<4;i++){
   vec3 a=samples[i],b=samples[i+4],delta=.5*(a+b)-original;
   vec3 t=samples[(i+2)%8]-original,u=samples[(i+6)%8]-original;
   float score=dot(delta,delta)-3.*dot(a-b,a-b)-.30*(dot(t,t)+dot(u,u));
   if(score>best){best=score;index=i;}
  }
  if(index<0)return vec4(original,0.);
  vec2 ray=ring[index], tangent=vec2(-ray.y,ray.x);
  vec3 delta=.5*(samples[index]+samples[index+4])-original;
  vec3 axis=delta/dot(delta,delta),middle=original+.5*delta;
  float a=gapDistance(-ray,axis,middle), b=gapDistance(ray,axis,middle);
  // Keep the entire join in reach even from its two ends. With a wider
  // kernel only the middle can see both donors and forms a detached sliver.
  float k=radius*min(1.55,1.55*joining*strength);
  float h=max(0.,1.-abs(a-b)/max(.0001,k));
  float united=min(a,b)-.25*k*h*h;
  if(united>=.5)return vec4(original,0.);
  // A ray across the tip of one convex stroke can also see two crossings.
  // Its normals point to the same side. Only join facing surfaces.
  vec2 normalA=edgeNormal(-ray*a,ray,tangent,axis,middle);
  vec2 normalB=edgeNormal(ray*b,ray,tangent,axis,middle);
  float facing=1.-smoothstep(-.34,.18,dot(normalA,normalB));
  if(facing==0.)return vec4(original,0.);
  vec2 left=-ray*min(radius,a+1.),right=ray*min(radius,b+1.);
  // The gap must open along its tangent. A long, narrow stem between two
  // patches of sky otherwise looks exactly like a gap at its centre.
  vec2 flank=tangent*radius*.91;
  float opening=min(min(side(left+flank,axis,middle),side(right+flank,axis,middle)),
                    min(side(left-flank,axis,middle),side(right-flank,axis,middle)));
  float coverage=(1.-smoothstep(-.5,.5,united))*facing*(1.-smoothstep(-.24,.15,opening));
  donor=a<b?left:right;
  return vec4(mix(sampleAt(left),sampleAt(right),a/(a+b)),coverage);
 }
 // Two centered triangular draws per knot, one for each displacement axis.
 vec2 wanderKnot(ivec2 cell) {
  uint h=uint(cell.x)*1597334677u ^ uint(cell.y)*3812015801u;
  h=(h^(h>>16u))*2246822519u;
  h^=h>>13u;
  vec2 a=vec2(h&255u,(h>>16u)&255u);
  vec2 b=vec2((h>>8u)&255u,h>>24u);
  return (a-b)/255.;
 }
 vec2 wanderNoise(vec2 p) {
  ivec2 cell=ivec2(floor(p));
  vec2 w=smoothstep(0.,1.,fract(p));
  return mix(mix(wanderKnot(cell),wanderKnot(cell+ivec2(1,0)),w.x),
             mix(wanderKnot(cell+ivec2(0,1)),wanderKnot(cell+ivec2(1)),w.x),w.y);
 }
 vec2 edgeWander(vec2 p) {
  vec2 broad=wanderNoise(mat2(.8,.6,-.6,.8)*p/18.+vec2(17.,-31.));
  vec2 fine=wanderNoise(mat2(12.,-5.,5.,12.)*p/(13.*7.5)+vec2(-43.,59.));
  vec2 v=2.1*broad+.85*fine;
  return v*inversesqrt(1.+dot(v,v));
 }
 vec3 reshape(vec3 original,out vec2 origin) {
  origin=vec2(0.);
  vec3 colors[8];
  for (int i=0; i<8; i++) colors[i]=sampleAt(ring[i]*radius);
  if(joining>0.){
   vec2 donor;
   vec4 neck=bridge(original,colors,donor);
   if(neck.a>0.){origin=donor;return mix(original,neck.rgb,neck.a);}
  }
  vec3 first=colors[0], second=colors[4];
  float span=0.;
  for (int i=0; i<4; i++) {
   vec3 difference=colors[i]-colors[i+4];
   float separation=dot(difference,difference);
   if (separation>span) { span=separation; first=colors[i]; second=colors[i+4]; }
  }
  if (span<.0144) return original;
  vec3 axis=(second-first)/span, middle=(first+second)*.5;
  float signs[8];
  for (int i=0; i<8; i++) signs[i]=dot(colors[i]-middle,axis);
  int entering=-1, leaving=-1, count=0, inside=0;
  for (int i=0; i<8; i++) {
   bool here=signs[i]>0., next=signs[(i+1)%8]>0.;
   if (here) inside++;
   if (here!=next) { count++; if (next) entering=i; else leaving=i; }
  }
  if (count!=2 || inside<2 || inside>6) return original;
  int nextA=(entering+1)%8, nextB=(leaving+1)%8;
  vec4 a=boundary(radius*ring[entering],radius*ring[nextA],signs[entering],signs[nextA],axis,middle);
  vec4 b=boundary(radius*ring[leaving],radius*ring[nextB],signs[leaving],signs[nextB],axis,middle);
  float sharpness=min(length(a.zw),length(b.zw));
  if (sharpness<.24) return original;
  vec2 na=normalize(a.zw), nb=normalize(b.zw);
  float alignment=clamp(dot(na,nb),-1.,1.);
  if (alignment<-.6) return original;
  float turn=dot(b.xy-a.xy,na-nb)>=0. ? 1. : -1.;
  float da=-dot(a.xy,na), db=-dot(b.xy,nb);
  float distanceToEdge=turn*min(turn*da,turn*db);
  float k=radius*min(1.6,1.35*(1.-alignment));
  float h=max(0.,1.-abs(da-db)/max(.0001,k));
  float roundedOffset=-turn*.25*k*h*h;
  float t=smoothstep(-max(.25,k),max(.25,k),turn*(da-db));
  vec2 gradient=mix(na,nb,t);
  vec2 normalStep=gradient/max(dot(gradient,gradient),.22);
  float drift=0.;
  if(wander>0.){
   // Both sides of the stroke sample the field at the same fitted contour, in CSS pixels.
   vec2 edge=(gl_FragCoord.xy-normalStep*distanceToEdge)/pixelRatio;
   drift=.35*radius*wander*dot(edgeWander(edge),gradient);
  }
  // Multiplying the fitted corner displacement by the full gain can fold
  // the inverse map over itself. Saturate rounding independently of wander
  // and bound the actual 2-D sample distance, including acute bisectors.
  float cornerGain=rounding*strength;
  if(cornerGain>1.)cornerGain=1.+.35*(1.-exp(1.-cornerGain));
  float highGain=smoothstep(1.,2.,strength);
  // At a three-way junction the two-colour fit can select an unrelated
  // face as its donor. Back off as the colour clusters cease to separate.
  float ambiguity=0.;
  if(highGain>0.){
   for(int i=0;i<8;i++){
    vec3 error=colors[i]-(signs[i]>0.?second:first);
    ambiguity=max(ambiguity,dot(error,error)/span);
   }
   drift*=mix(1.,smoothstep(-.1,.9,alignment),highGain);
  }
  float offset=(roundedOffset*cornerGain+drift*strength)
               *(1.-highGain*smoothstep(.06,.30,ambiguity))
               *smoothstep(.24,.54,sharpness)*smoothstep(.12,.30,sqrt(span));
  // Beyond the original range keep the donor inside the fitted neighbourhood.
  if(strength>1.||rounding>1.||wander>1.){
   float reach=.48*radius/max(1.,length(normalStep));
   offset=clamp(offset,-reach,reach);
  }
  // Ease out across the last pixel of support so subpixel fit differences on
  // textured edges can't switch a full displacement on or off in one frame.
  offset*=1.-smoothstep(.25,1.25,abs(distanceToEdge)-abs(offset));
  if (abs(offset)<.005) return original;
  // Inverse-map the new zero contour into the original image. Interior pixels
  // and their texture are copied exactly; only the contour's own AA is sampled.
  origin=normalStep*offset;
  // The inverse colour warp cannot move the underlying depth. Disallow
  // donors across an occlusion, including an intervening narrow blade.
  if(clipRatio>0.){
   vec2 uv=gl_FragCoord.xy*texel,stepUV=origin*texel;
   float z=inverseRange(uv);
   float jump=max(abs(inverseRange(uv+stepUV)-z),abs(inverseRange(uv+.5*stepUV)-z));
   origin*=1.-smoothstep(.05,.24,jump/max(z,1.e-8));
  }
  return sampleAt(origin);
 }
 const vec3 luma=vec3(.2126,.7152,.0722);
 vec3 colorFinish(vec3 color,vec2 origin){
  float y=dot(color,luma);
  vec3 chroma=color-y;
  if(pigment>0.){
   vec3 sum=vec3(0.); float mass=0.;
   for(int i=0;i<8;i++){
    // Stagger the radii to include nearby strokes as well as the outer neighbourhood.
    vec3 neighbour=sampleAt(origin+ring[i]*pigmentRadius*(i%2==0 ? .59 : 1.));
    float other=dot(neighbour,luma);
    float weight=1./(1.+90.*(other-y)*(other-y));
    sum+=(neighbour-other)*weight;mass+=weight;
   }
   chroma=mix(chroma,sum/(mass+.00001),pigment*min(1.,mass*.25));
  }
  vec3 tint=vec3(.106,.008,-.145);
  chroma=chroma*saturation+(tint-dot(tint,luma))*(warmth*4.*y*(1.-y));
  // Compress chroma to the display gamut around fixed luma. Preserve light
  // and dark structure even when mixing two highly saturated colours.
  vec3 room=mix(vec3(y),vec3(1.-y),step(vec3(0.),chroma));
  vec3 limit=room/max(abs(chroma),vec3(.000001));
  return y+chroma*min(1.,min(limit.r,min(limit.g,limit.b)));
 }
 void main() {
  vec2 uv=gl_FragCoord.xy*texel;
  if(compare&&uv.x<.5)discard;
  vec4 center=texture2D(frame,uv);vec2 origin=vec2(0.);
  vec3 color=center.rgb;
  if(strength>0.)color=reshape(color,origin);
  if(pigment>0.||saturation!=1.||warmth!=0.)color=colorFinish(color,origin);
  gl_FragColor=vec4(color,center.a);
 }`;

export class ScreenBlend {
 constructor() {
  this.size = new Vector2();
  this.uniforms = {sceneDepth:{value:null},clipRatio:{value:0},frame:{value:null},texel:{value:new Vector2()},radius:{value:1},pixelRatio:{value:1},strength:{value:0},rounding:{value:1},wander:{value:1},joining:{value:0},pigment:{value:0},pigmentRadius:{value:3},saturation:{value:1},warmth:{value:0},compare:{value:false}};
  this.material = new ShaderMaterial({name:'Studio contour blend', uniforms:this.uniforms,
   vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader,
   depthWrite:false, depthTest:false, blending:NoBlending, toneMapped:false});
  this.geometry = new BufferGeometry();
  this.geometry.setAttribute('position', new Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const triangle = new Mesh(this.geometry,this.material);
  triangle.frustumCulled = false;
  this.scene = new Scene();
  this.scene.add(triangle);
  this.camera = new Camera();
 }
 draw(renderer, settings,depth,camera) {
  if (!screenFinishActive(settings) || renderer.getRenderTarget()) return;
  const {x:w,y:h} = renderer.getDrawingBufferSize(this.size);
  if (!w || !h) return;
  if (this.texture?.image.width !== w || this.texture.image.height !== h) {
   this.texture?.dispose();
   this.texture = new FramebufferTexture(w,h);
   this.texture.minFilter = this.texture.magFilter = LinearFilter;
   this.uniforms.frame.value = this.texture;
   this.uniforms.texel.value.set(1/w,1/h);
  }
  renderer.copyFramebufferToTexture(this.texture);
  this.uniforms.sceneDepth.value=depth??null;
  this.uniforms.clipRatio.value=depth?camera.near/camera.far:0;
  this.uniforms.pixelRatio.value = renderer.getPixelRatio();
  // Standalone passes can request just one effect. The studio supplies its full preset.
  for(const {key,initial,fallback=initial} of parameters){
   const value=settings[key]??fallback;
   this.uniforms[key].value=(key==='radius'||key==='pigmentRadius')?value*this.uniforms.pixelRatio.value:value;
  }
  this.uniforms.compare.value = Boolean(settings.compare);
  const clear = renderer.autoClear;
  renderer.autoClear = false;
  try { renderer.render(this.scene,this.camera); }
  finally { renderer.autoClear = clear; }
 }
 dispose() {
  this.texture?.dispose();
  this.material.dispose();
  this.geometry.dispose();
 }
}

const parameters=[
 {key:'strength',id:'screen-blend',query:'blend',label:'Strength',max:350,initial:3.5,fallback:0},
 {key:'radius',id:'screen-blend-radius',query:'brushPixels',label:'Contour radius',min:1,max:18,initial:10,fallback:4,pixels:true},
 {key:'rounding',query:'rounding',label:'Corner rounding',max:200,initial:1},
 {key:'wander',query:'wander',label:'Edge wander',max:200,initial:.2,fallback:1},
 {key:'joining',query:'join',label:'Join nearby shapes',max:100,initial:.1,fallback:0},
 {key:'pigment',query:'pigment',label:'Neighbor color mix',max:100,initial:0},
 {key:'pigmentRadius',query:'mixPixels',label:'Color mix radius',min:1,max:12,initial:10.5,fallback:3,pixels:true},
 {key:'saturation',query:'saturation',label:'Saturation',max:200,initial:1.41,fallback:1},
 {key:'warmth',query:'warmth',label:'Warmth',min:-100,max:100,initial:.02,fallback:0}
];

export function screenFinishActive(s){
 return !!s && (!!s.strength || !!s.pigment || !!s.warmth || (s.saturation??1)!==1);
}

function controlId(p){return p.id??'screen-'+p.key;}
function slider(p){
 const id='studio-'+controlId(p),v=p.initial*(p.pixels?1:100);
 return `<label for="${id}">${p.label}<output id="${id}-value" for="${id}"></output><input id="${id}" type="range" min="${p.min??0}" max="${p.max}" step="${p.pixels ? .5 : 1}" value="${v}"></label>`;
}

export const screenBlendControls=`<fieldset><legend>Contour blend</legend>
 ${parameters.slice(0,2).map(slider).join('')}
 <details><summary>Contour shape</summary>${parameters.slice(2,5).map(slider).join('')}</details>
 <details><summary>Color finish</summary>${parameters.slice(5).map(slider).join('')}</details>
 <label class="studio-check"><input id="studio-screen-blend-compare" type="checkbox"> Compare with original on left</label>
 <button type="button" id="studio-screen-reset">Reset effects</button></fieldset>`;

export function writeScreenBlendParams(params,s){
 for(const {key,query,initial} of parameters){
  const value=s?.[key]??initial;
  if(value!==initial)params.set(query,String(value));
  else params.delete(query);
 }
 if(s?.compare)params.set('compareBlend','1');else params.delete('compareBlend');
}

export function bindScreenBlend(view,$,params){
 const compare=$('screen-blend-compare'),reset=$('screen-reset');
 function update(){
  const settings={compare:compare.checked};
  for(const p of parameters){
   const id=controlId(p),input=$(id),v=input.valueAsNumber;
   settings[p.key]=v/(p.pixels?1:100);
   $(id+'-value').textContent=p.pixels?v+' px':(p.key==='strength'&&v===0?'Off':v+'%');
  }
  view.blendSettings=settings;
  compare.disabled=!screenFinishActive(settings);
  for(const p of parameters.slice(1,5))$(controlId(p)).disabled=!settings.strength;
  $('screen-pigmentRadius').disabled=!settings.pigment;
 }
 function remember(){
  const url=new URL(location.href);
  writeScreenBlendParams(url.searchParams,view.blendSettings);
  history.replaceState(history.state,'',url);
 }
 for(const p of parameters){
  const input=$(controlId(p)),raw=params.get(p.query);
  const v=raw===null||raw.trim()===''?NaN:Number(raw);
  input.value=String((Number.isFinite(v)?v:p.initial)*(p.pixels?1:100));
  input.oninput=update;input.onchange=()=>{update();remember();};
 }
 compare.checked=params.get('compareBlend')==='1';
 compare.onchange=()=>{update();remember();};
 reset.onclick=()=>{
  for(const p of parameters)$(controlId(p)).value=String(p.initial*(p.pixels?1:100));
  compare.checked=false;update();remember();
 };
 update();
}
