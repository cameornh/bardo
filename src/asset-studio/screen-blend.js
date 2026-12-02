import {
 BufferGeometry, Camera, Float32BufferAttribute, FramebufferTexture, LinearFilter,
 Mesh, NoBlending, Scene, ShaderMaterial, Vector2
} from 'three';

// A single-frame, display-space adaptation of sector-variance (Kuwahara) filtering.
// Sample positions follow local colour contours. No grain seed or previous frame.
const fragmentShader = `
 uniform sampler2D frame;
 uniform vec2 texel;
 uniform float radius, strength;
 uniform bool compare;
 const vec3 channels = vec3(.299, .587, .114);
 vec3 readAt(vec2 uv, vec2 pixels) {
  return texture2D(frame, uv + pixels * texel).rgb;
 }
 // Each quadrant shares the centre and its two axial neighbours. Use deviations
 // from the centre to keep the variance accurate on nearly constant colour.
 vec4 sector(vec3 a, vec3 b, vec3 diagonal, vec3 outer, vec3 nearA, vec3 nearB) {
  vec3 mean = (a + b + 1.5 * diagonal + outer + .75*(nearA+nearB)) / 7.;
  vec3 square = (a*a + b*b + 1.5 * diagonal*diagonal + outer*outer + .75*(nearA*nearA+nearB*nearB)) / 7.;
  float variance = max(0., dot(square - mean*mean, channels));
  float weight = 1. / (1. + 900. * variance);
  weight *= weight;
  return vec4(mean, 1.) * weight;
 }
 void main() {
  vec2 uv = gl_FragCoord.xy * texel;
  if (compare && uv.x < .5) discard;
  vec4 center = texture2D(frame, uv);
  vec3 e = readAt(uv,vec2(1,0))-center.rgb, w = readAt(uv,vec2(-1,0))-center.rgb;
  vec3 n = readAt(uv,vec2(0,1))-center.rgb, s = readAt(uv,vec2(0,-1))-center.rgb;
  vec3 dx = e-w, dy = n-s;
  float xx = dot(dx*dx,channels), xy = dot(dx*dy,channels), yy = dot(dy*dy,channels);
  mat2 shape = mat2(1.) - (.83 / (xx + yy + .003)) * mat2(xx, xy, xy, yy);
  vec2 x = shape[0] * (.55 * radius), y = shape[1] * (.55 * radius);
  vec3 east = readAt(uv,x) - center.rgb, west = readAt(uv,-x) - center.rgb;
  vec3 north = readAt(uv,y) - center.rgb, south = readAt(uv,-y) - center.rgb;
  vec2 ne = x+y, nw = y-x;
  vec4 sum = sector(east,north,readAt(uv,ne)-center.rgb,readAt(uv,1.65*ne)-center.rgb,e,n)
           + sector(west,north,readAt(uv,nw)-center.rgb,readAt(uv,1.65*nw)-center.rgb,w,n)
           + sector(west,south,readAt(uv,-ne)-center.rgb,readAt(uv,-1.65*ne)-center.rgb,w,s)
           + sector(east,south,readAt(uv,-nw)-center.rgb,readAt(uv,-1.65*nw)-center.rgb,e,s);
  vec3 shift = sum.rgb / sum.a;
  // An isolated glint or a distant dark bird can be narrower than every sector.
  float contrast = max(abs(shift.r), max(abs(shift.g), abs(shift.b)));
  gl_FragColor = vec4(center.rgb + strength * (1.-smoothstep(.11,.31,contrast)) * shift, center.a);
 }`;

export class ScreenBlend {
 constructor() {
  this.size = new Vector2();
  this.uniforms = {frame:{value:null},texel:{value:new Vector2()},radius:{value:1},strength:{value:0},compare:{value:false}};
  this.material = new ShaderMaterial({name:'Studio painterly blend', uniforms:this.uniforms,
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
  this.uniforms.radius.value = settings.radius * renderer.getPixelRatio();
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

export const screenBlendControls = `<fieldset><legend>Painterly blend</legend>
 <label for="studio-screen-blend">Strength <output id="studio-screen-blend-value" for="studio-screen-blend">Off</output><input id="studio-screen-blend" type="range" min="0" max="100" value="0"></label>
 <label for="studio-screen-blend-radius">Brush radius <output id="studio-screen-blend-radius-value" for="studio-screen-blend-radius">4 px</output><input id="studio-screen-blend-radius" type="range" min="1" max="8" step=".5" value="4"></label>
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
