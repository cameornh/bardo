import {
 AlwaysDepth, BufferGeometry, DepthTexture, Float32BufferAttribute, HalfFloatType,
 Mesh, NoBlending, ShaderMaterial, UnsignedByteType, UnsignedIntType, Vector2, WebGLRenderTarget
} from 'three';

// Polynomial smooth minimum of the two distances to a gap's facing boundaries.
// The CPU version is also the reference for the GPU image test.
export function smoothUnionDistance(a,b,k){
 if(k<=0)return Math.min(a,b);
 const h=Math.max(0,1-Math.abs(a-b)/k);
 return Math.min(a,b)-.25*k*h*h;
}

const controls=[
 ['strength','Join strength',0,200,100,5,'%'],
 ['radius','Join radius',1,12,5,.5,' px'],
 ['depth','Depth tolerance',25,300,100,5,'%'],
 ['definition','Distant edge definition',0,200,100,5,'%']
];
export const depthUnionControls='<fieldset><legend>Scene depth union</legend>'+controls.map(
 ([key,label,min,max,value,step])=>'<label>'+label+' <output id="studio-union-'+key+'-value"></output>'+
 '<input type="range" id="studio-union-'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>'
).join('')+'<label><input type="checkbox" id="studio-union-compare"> Compare union on right</label></fieldset>';

export function bindDepthUnion($,enabled){
 const settings={};
 for(const [key,,,,value,,unit] of controls){
  const input=$('union-'+key);
  input.value=!enabled&&(key==='strength'||key==='definition')?0:value;
  input.oninput=()=>{
   settings[key]=input.valueAsNumber/(unit==='%'?100:1);
   $('union-'+key+'-value').textContent=input.value+unit;
  };
  input.oninput();
 }
 const compare=$('union-compare');
 compare.onchange=()=>{settings.compare=compare.checked;};
 return settings;
}

const fragmentShader=`
 uniform sampler2D colorMap,depthMap;
 uniform vec2 clipPlanes;
 uniform float radius,strength,depthScale,metresPerPixel,definition;
 uniform bool compare;
 varying vec2 screenUV;
 const vec2 axes[4]=vec2[4](vec2(1.,0.),vec2(.70710678,.70710678),vec2(0.,1.),vec2(-.70710678,.70710678));
 float eyeDepth(float d){
  return clipPlanes.x/((1.-d)+d*clipPlanes.x/clipPlanes.y);
 }
 // The world-space gate follows the angular footprint. A cap keeps separate
 // banks and tree lines separate even in an aerial view.
 float reach(float z){return depthScale*clamp(.035+1.8*z*radius*metresPerPixel,.035,8.);}
 vec4 at(vec2 offset){
  // Read both channels from the same resolved sample. Linear colour filtering
  // at a depth boundary would assign foreground pigment to a background depth.
  ivec2 p=clamp(ivec2(floor(gl_FragCoord.xy+offset)),ivec2(0),textureSize(depthMap,0)-1);
  return vec4(texelFetch(colorMap,p,0).rgb,eyeDepth(texelFetch(depthMap,p,0).x));
 }
 vec3 perceptual(vec3 c){return sqrt(max(c,vec3(0.)));}
 float matchDepth(float a,float b,float scale){return 1.-smoothstep(.45,1.,abs(a-b)/scale);}
 float smoothMin(float a,float b,float k){
  float h=max(0.,1.-abs(a-b)/k);
  return min(a,b)-.25*k*h*h;
 }
 float membership(ivec2 p,vec4 tap,vec3 base,vec3 dyeAxis,float scale,float geometric){
  p=clamp(p,ivec2(0),textureSize(depthMap,0)-1);
  float z=eyeDepth(texelFetch(depthMap,p,0).x);
  float belongs=matchDepth(z,tap.a,scale);
  if(geometric>=1.)return belongs;
  vec3 pigment=perceptual(texelFetch(colorMap,p,0).rgb);
  return mix(clamp(dot(pigment-base,dyeAxis),0.,1.)*belongs,belongs,geometric);
 }
 float crossing(vec2 offset,vec4 tap,vec3 base,float scale,float geometric){
  // Filter membership after checking each sample's depth. Filtering colour
  // or hardware depth first would invent an intermediate surface during a pan.
  vec2 p=gl_FragCoord.xy+offset-.5;ivec2 ij=ivec2(floor(p));vec2 f=fract(p);
  vec3 delta=perceptual(tap.rgb)-base,axis=delta/max(.00001,dot(delta,delta));
  float m=mix(mix(membership(ij,tap,base,axis,scale,geometric),
                  membership(ij+ivec2(1,0),tap,base,axis,scale,geometric),f.x),
              mix(membership(ij+ivec2(0,1),tap,base,axis,scale,geometric),
                  membership(ij+ivec2(1),tap,base,axis,scale,geometric),f.x),f.y);
  // Half-coverage crossing on the centre–midpoint–endpoint profile.
  return .25*radius*(m>=.5?1./m:2.+(1.-2.*m)/(1.-m));
 }
 vec3 finishColor(vec4 c){
  vec4 ring[8];
  vec3 lo=c.rgb,hi=c.rgb,average=vec3(0.);float count=0.;
  float centerScale=reach(c.a);
  for(int i=0;i<8;i++){
   vec2 dir=axes[i%4]*(i<4?1.:-1.);
   vec4 tap=at(dir*radius);
   ring[i]=tap;
   // High-pass only among visible, same-layer radiances. Clamping to the
   // observed range protects the air/water veil and prevents bright halos.
   float w=matchDepth(c.a,tap.a,centerScale);
   lo=min(lo,mix(c.rgb,tap.rgb,w));hi=max(hi,mix(c.rgb,tap.rgb,w));
   average+=w*tap.rgb;count+=w;
  }
  vec3 defined=c.rgb;
  if(definition>0.&&count>.01&&c.a>6.&&c.a<clipPlanes.y*.999){
   // Small splats can fit entirely inside the outer ring. Include their
   // inner core in the measured bounds so their shoulders can tighten.
   const vec2 cardinal[4]=vec2[4](vec2(1.,0.),vec2(0.,1.),vec2(-1.,0.),vec2(0.,-1.));
   for(int i=0;i<4;i++){
    vec4 inner=at(cardinal[i]*max(1.,radius*.44));
    float w=matchDepth(c.a,inner.a,centerScale);
    lo=min(lo,mix(c.rgb,inner.rgb,w));hi=max(hi,mix(c.rgb,inner.rgb,w));
   }
   float amount=definition*smoothstep(6.,42.,c.a);
   defined=clamp(c.rgb+.82*amount*(c.rgb-average/count),lo,hi);
  }
  if(strength<=0.)return defined;
  vec4 surfacePaint=vec4(0.),frontPaint=vec4(0.);vec2 coverage=vec2(0.);
  vec3 base=perceptual(c.rgb);
  for(int i=0;i<4;i++){
   vec4 a=ring[i],b=ring[i+4];
   float z=min(a.a,b.a),scale=reach(z);
   if(max(a.a,b.a)>=clipPlanes.y*.999)continue;
   float pair=matchDepth(a.a,b.a,scale);
   // Only a notch opening onto the same surface or onto deeper geometry
   // can receive a join. A nearer silhouette always owns its pixel.
   float gap=c.a-max(a.a,b.a);
   pair*=smoothstep(-.65,.05,gap/scale+.35);
   if(pair<=.01)continue;
   float geometric=smoothstep(.5,1.5,gap/scale);
   vec3 da=perceptual(a.rgb)-base,db=perceptual(b.rgb)-base;
   float agreement=max(0.,dot(da,db))/max(.0001,max(dot(da,da),dot(db,db)));
   float contrast=smoothstep(.022,.11,min(length(da),length(db)));
   float surface=agreement*contrast;
   // For coplanar pigments keep isolated thin lines: if the surrounding
   // diagonals are all the donor colour, there is no facing pair of tips.
   vec3 donor=(da+db)*.5;float power=max(.0001,dot(donor,donor));
   float openSide=1.;
   for(int j=1;j<8;j+=2){
    float pigment=dot(perceptual(ring[(i+j)%8].rgb)-base,donor)/power;
    openSide=min(openSide,clamp(pigment,0.,1.));
   }
   surface*=1.-smoothstep(.55,.95,openSide);
   pair*=mix(surface,1.,geometric);
   if(pair<=.01)continue;
   vec2 halfRay=.5*radius*axes[i];
   float left=crossing(halfRay,a,base,scale,geometric);
   float right=crossing(-halfRay,b,base,scale,geometric);
   float d=smoothMin(left,right,radius*2.55*strength);
   float alpha=pair*(1.-smoothstep(-.75,.75,d))*min(1.,strength);
   vec3 pigment=mix(a.rgb,b.rgb,left/(left+right));
   // Resolve a foreground bridge over coplanar pigment. Averaging them
   // together made the same bridge darken as it rotated past a sample.
   vec2 layer=alpha*vec2(1.-geometric,geometric);
   surfacePaint+=layer.x*vec4(pigment,1.);
   frontPaint+=layer.y*vec4(pigment,1.)/max(.1,z);
   coverage=max(coverage,layer);
  }
  vec3 surfaceColor=mix(defined,surfacePaint.rgb/max(.000001,surfacePaint.a),coverage.x);
  return mix(surfaceColor,frontPaint.rgb/max(.00000001,frontPaint.a),coverage.y);
 }
 void main(){
  float depth=texture2D(depthMap,screenUV).r;
  vec4 center=vec4(texture2D(colorMap,screenUV).rgb,eyeDepth(depth));
  vec3 color=(compare&&screenUV.x<.5)?center.rgb:finishColor(center);
  gl_FragDepth=depth;
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

export class SceneDepthUnion{
 constructor(renderer){
  const type=renderer.extensions.has('EXT_color_buffer_float')?HalfFloatType:UnsignedByteType;
  this.frame=new WebGLRenderTarget(1,1,{type,depthTexture:new DepthTexture(1,1,UnsignedIntType)});
  this.size=new Vector2();
  const u=this.uniforms={colorMap:{value:this.frame.texture},depthMap:{value:this.frame.depthTexture},
   clipPlanes:{value:new Vector2()},radius:{value:5},strength:{value:1},
   metresPerPixel:{value:0},depthScale:{value:1},definition:{value:1},compare:{value:false}};
  const tri=new BufferGeometry();
  tri.setAttribute('position',new Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  this.mesh=new Mesh(tri,new ShaderMaterial({name:'Scene depth union',uniforms:u,
   blending:NoBlending,depthFunc:AlwaysDepth,
   vertexShader:'varying vec2 screenUV;void main(){screenUV=position.xy*.5+.5;gl_Position=vec4(position,1.);}',fragmentShader}));
  this.mesh.frustumCulled=false;
 }
 begin(r){
  r.getDrawingBufferSize(this.size);
  this.frame.setSize(this.size.x,this.size.y);
  r.setRenderTarget(this.frame);
 }
 finish(r,camera,settings,compareOriginal=false){
  const u=this.uniforms;
  u.clipPlanes.value.set(camera.near,camera.far);
  u.metresPerPixel.value=2/(camera.projectionMatrix.elements[5]*this.size.y);
  u.radius.value=Math.max(1,settings.radius*r.getPixelRatio());
  u.strength.value=settings.strength;u.definition.value=settings.definition;
  u.depthScale.value=settings.depth;u.compare.value=compareOriginal||!!settings.compare;
  r.render(this.mesh,camera);
 }
 dispose(){this.frame.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();}
}
