import {Camera,DataTexture,DataUtils,HalfFloatType,LinearFilter,Mesh,NoBlending,
 PlaneGeometry,RGBAFormat,ShaderMaterial,WebGLRenderTarget} from 'three';
import {wetlandGLSL} from '../wetland.js';
import {LEVELS,PITCH,RADIUS,gridOriginGLSL} from './terrain-grid.js';
import {NX,NZ} from '../sediment-volume.js';
import {COUNT} from './aeolian.js';

// One sampler for every consumer, including the foliage and animal shaders.
// The lower rows contain transport, the upper rows hold surveyed elevations
// and gradients. Each level has a halo for the parent interpolation taps.
export const side=3*COUNT;
const halfWidth=RADIUS+3,block=halfWidth*2,cols=Math.floor(side/block);
const terrainHeight=side+Math.ceil(LEVELS/cols)*block;
// A row-aligned strip shares the terrain sampler. Its capacity limits
// simultaneous close-up drawing only, never a dig or an occupied site.
export const sedimentPages=12;
export const sedimentStart=side*terrainHeight,sedimentStride=side;
export const sedimentRoom=sedimentPages*NX*NZ;
const height=terrainHeight+Math.ceil(sedimentRoom/side);
export const atlasSize=`vec2(${side}.,${height}.)`;
export const surveyGLSL=`
 vec3 islandNode(vec2 p,float s){
  int l=islandLevel(s);
  ivec2 tile=ivec2(l%${cols},l/${cols})*${block}+ivec2(${halfWidth},${halfWidth+side});
  ivec2 q=islandIndex(p,s)-islandCenter(l);
  vec4 t=texelFetch(sandBed,tile+q,0);
  return vec3(t.x+t.y,t.zw);
 }
`;
const shader=wetlandGLSL+gridOriginGLSL+`
 uniform highp sampler2D transport,columns;
 void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy);
  if(cell.y<${side}){
   gl_FragColor=texelFetch(transport,cell,0);
   return;
  }
  ivec2 at=cell-ivec2(${sedimentStart%side},${Math.floor(sedimentStart/side)});
  if(at.x>=0&&at.y>=0){
   int i=at.x+at.y*${sedimentStride};
   ivec2 size=textureSize(columns,0);
   if(i>=size.x*size.y)discard;
   gl_FragColor=texelFetch(columns,ivec2(i%size.x,i/size.x),0);
   return;
  }
  cell.y-=${side};
  ivec2 tile=cell/${block};
  int l=tile.x+tile.y*${cols};
  if(l>=${LEVELS}||tile.x>=${cols})discard;
  float s=${PITCH}*float(1<<l);
  vec2 p=vec2(cell-tile*${block}-${halfWidth}+islandCenter(l))*s;
  float h=landHeight(p),hi=floor(h*8.)*.125;
  vec2 g=(h-vec2(landHeight(p+vec2(.3,0.)),landHeight(p+vec2(0.,.3))))/.3;
  gl_FragColor=vec4(hi,h-hi,g);
 }
`;

export class TerrainSurvey{
 constructor(renderer,u,transport){
  this.transport=transport;
  this.columns=u.sedimentGrid;
  this.cell=new Int32Array(2);
  u.landCell={value:this.cell};
  if(renderer?.extensions?.has('EXT_color_buffer_float')||renderer?.extensions?.has('EXT_color_buffer_half_float')){
   this.target=new WebGLRenderTarget(side,height,{type:HalfFloatType,depthBuffer:false,minFilter:LinearFilter,magFilter:LinearFilter});
   this.camera=new Camera();
   this.mesh=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    depthTest:false,depthWrite:false,blending:NoBlending,uniforms:{
     landCell:u.landCell,survey:u.survey,barrierRunup:u.barrierRunup,coastProfile:u.coastProfile,transport:{value:transport},columns:this.columns??{value:null}
    },vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:shader
   }));
   this.mesh.frustumCulled=false;
   this.renderer=renderer;this.texture=this.target.texture;
  }else{
   this.texture=new DataTexture(new Uint16Array(side*height*4),side,height,RGBAFormat,HalfFloatType);
   this.texture.magFilter=this.texture.minFilter=LinearFilter;
  }
  u.sandBed={value:this.texture};
 }
 update(land,eye){
  // The mesh can advance one cell without moving the two-cell survey window.
  this.cell[0]=Math.floor(eye.x/PITCH);this.cell[1]=Math.floor(eye.z/PITCH);
  const x=this.cell[0]>>1,z=this.cell[1]>>1;
  const moved=this.land!==land||this.revision!==land.barrierRevision||this.x!==x||this.z!==z;
  const changed=this.version!==this.transport.version;
  const columns=this.columns?.value;
  const edited=columns&&columns.version!==this.columnsVersion;
  if(!moved&&!changed&&!edited)return;
  if(this.renderer){
   const r=this.renderer,previous=r.getRenderTarget(),auto=r.autoClear;
   try{
    const y=changed?0:moved?side:terrainHeight;
    this.target.scissor.set(0,y,side,(moved||edited?height:side)-y);
    this.target.scissorTest=true;
    r.autoClear=false;r.setRenderTarget(this.target);r.render(this.mesh,this.camera);
   }finally{r.setRenderTarget(previous);r.autoClear=auto;}
  }else{
   if(changed)this.texture.image.data.set(this.transport.image.data);
   if(moved)this.fill(land,x,z);
   if(edited){
    const data=columns.image.data;
    for(let i=0;i<data.length;i+=4*sedimentStride){
     const row=i/(4*sedimentStride);
     this.texture.image.data.set(data.subarray(i,i+4*sedimentStride),4*(sedimentStart+row*side));
    }
   }
   this.texture.needsUpdate=true;
  }
  this.x=x;this.z=z;this.land=land;this.revision=land.barrierRevision;
  this.version=this.transport.version;this.columnsVersion=columns?.version;
 }
 fill(land,x,z){
  const out=this.texture.image.data,half=DataUtils.toHalfFloat;
  for(let l=0;l<LEVELS;l++){
   const step=2**l,s=step*PITCH;
   const a=2*Math.floor(x/step),b=2*Math.floor(z/step);
   if(this.land===land&&this.revision===land.barrierRevision&&
    a===2*Math.floor(this.x/step)&&b===2*Math.floor(this.z/step))continue;
   const row=side+Math.floor(l/cols)*block,col=l%cols*block;
   for(let j=0;j<block;j++)for(let i=0;i<block;i++){
    const u=(i-halfWidth+a)*s,v=(j-halfWidth+b)*s,k=4*((row+j)*side+col+i);
    const h=land.height(u,v),hi=Math.floor(h*8)*.125;
    out[k]=half(hi);out[k+1]=half(h-hi);
    out[k+2]=half((h-land.height(u+.3,v))/.3);
    out[k+3]=half((h-land.height(u,v+.3))/.3);
   }
  }
 }
 dispose(){
  if(!this.target){this.texture.dispose();return;}
  this.target.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose();
 }
}
