import {
 BufferGeometry, Camera, Float32BufferAttribute, FramebufferTexture, LinearFilter,
 Mesh, NoBlending, Scene, ShaderMaterial, Vector2
} from 'three';

// Fit signed distances (in framebuffer pixels) to two branches of the same visible
// contour. A smooth intersection rounds a convex corner; its dual fills a notch.
const fragmentShader = `
 uniform sampler2D frame;
 uniform vec2 texel;
 uniform float radius, pixelRatio, strength;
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
 void main() {
  vec2 uv = gl_FragCoord.xy * texel;
  if (compare && uv.x < .5) discard;
  vec4 center = texture2D(frame,uv);
  gl_FragColor = center;
  vec3 colors[8];
  for (int i=0; i<8; i++) colors[i]=sampleAt(ring[i]*radius);
  vec3 first=colors[0], second=colors[4];
  float span=0.;
  for (int i=0; i<4; i++) {
   vec3 difference=colors[i]-colors[i+4];
   float separation=dot(difference,difference);
   if (separation>span) { span=separation; first=colors[i]; second=colors[i+4]; }
  }
  if (span<.0144) return;
  vec3 axis=(second-first)/span, middle=(first+second)*.5;
  float signs[8];
  for (int i=0; i<8; i++) signs[i]=dot(colors[i]-middle,axis);
  int entering=-1, leaving=-1, count=0, inside=0;
  for (int i=0; i<8; i++) {
   bool here=signs[i]>0., next=signs[(i+1)%8]>0.;
   if (here) inside++;
   if (here!=next) { count++; if (next) entering=i; else leaving=i; }
  }
  if (count!=2 || inside<2 || inside>6) return;
  int nextA=(entering+1)%8, nextB=(leaving+1)%8;
  vec4 a=boundary(radius*ring[entering],radius*ring[nextA],signs[entering],signs[nextA],axis,middle);
  vec4 b=boundary(radius*ring[leaving],radius*ring[nextB],signs[leaving],signs[nextB],axis,middle);
  float sharpness=min(length(a.zw),length(b.zw));
  if (sharpness<.24) return;
  vec2 na=normalize(a.zw), nb=normalize(b.zw);
  float alignment=clamp(dot(na,nb),-1.,1.);
  if (alignment<-.6) return;
  float turn=dot(b.xy-a.xy,na-nb)>=0. ? 1. : -1.;
  float da=-dot(a.xy,na), db=-dot(b.xy,nb);
  float distanceToEdge=turn*min(turn*da,turn*db);
  float k=radius*min(1.6,1.35*(1.-alignment));
  float h=max(0.,1.-abs(da-db)/max(.0001,k));
  float roundedOffset=-turn*.25*k*h*h;
  // A long, straight contour should have a little hand-drawn variation too.
  // The displacement has a fixed phase, no per-frame randomness.
  vec2 p=gl_FragCoord.xy/pixelRatio;
  vec2 bend=vec2(sin(.116*p.y+.037*p.x+1.4*sin(.041*p.x-.025*p.y)),
                 sin(.109*p.x-.049*p.y+1.2*sin(.033*p.y+.019*p.x)));
  float t=smoothstep(-max(.25,k),max(.25,k),turn*(da-db));
  vec2 gradient=mix(na,nb,t);
  float offset=(roundedOffset+.31*radius*dot(bend,gradient))*strength
               *smoothstep(.24,.54,sharpness)*smoothstep(.12,.30,sqrt(span));
  if (abs(distanceToEdge)>abs(offset)+1.25 || abs(offset)<.005) return;
  // Inverse-map the new zero contour into the original image. Interior pixels
  // and their texture are copied exactly; only the contour's own AA is sampled.
  vec2 sourceOffset=gradient*offset/max(dot(gradient,gradient),.22);
  gl_FragColor=vec4(sampleAt(sourceOffset),center.a);
 }`;

export class ScreenBlend {
 constructor() {
  this.size = new Vector2();
  this.uniforms = {frame:{value:null},texel:{value:new Vector2()},radius:{value:1},pixelRatio:{value:1},strength:{value:0},compare:{value:false}};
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
 draw(renderer, settings) {
  if (!settings.strength || renderer.getRenderTarget()) return;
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
  this.uniforms.pixelRatio.value = renderer.getPixelRatio();
  this.uniforms.radius.value = settings.radius * this.uniforms.pixelRatio.value;
  this.uniforms.strength.value = settings.strength;
  this.uniforms.compare.value = settings.compare;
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

export const screenBlendControls = `<fieldset><legend>Contour blend</legend>
 <label for="studio-screen-blend">Strength <output id="studio-screen-blend-value" for="studio-screen-blend">Off</output><input id="studio-screen-blend" type="range" min="0" max="100" value="0"></label>
 <label for="studio-screen-blend-radius">Contour radius <output id="studio-screen-blend-radius-value" for="studio-screen-blend-radius">4 px</output><input id="studio-screen-blend-radius" type="range" min="1" max="8" step=".5" value="4"></label>
 <label class="studio-check"><input id="studio-screen-blend-compare" type="checkbox"> Compare with original on left</label></fieldset>`;

export function bindScreenBlend(view, $, params) {
 const strength = $('screen-blend'), radius = $('screen-blend-radius'), compare = $('screen-blend-compare');
 if (params.has('blend')) strength.value = String(Math.round(100 * (Number(params.get('blend')) || 0)));
 if (params.has('brushPixels')) radius.value = String(Number(params.get('brushPixels')) || 4);
 compare.checked = params.get('compareBlend') === '1';
 function update() {
  view.blendSettings = {strength:strength.valueAsNumber / 100, radius:radius.valueAsNumber, compare:compare.checked};
  $('screen-blend-value').textContent = strength.valueAsNumber ? strength.value + '%' : 'Off';
  $('screen-blend-radius-value').textContent = radius.value + ' px';
  radius.disabled = compare.disabled = !strength.valueAsNumber;
 }
 strength.oninput = radius.oninput = compare.onchange = update;
 update();
}
