import * as T from 'three';
import {DX} from './model.js';
import {light} from './shaders.js';

// Surface of the occupied cells. Weld corners before relaxing the skin so
// openings remain open, including the underside of a span. Coordinates are
// in metres and moving scoops use local coordinates for anchored grain detail.
export function skin(points,pitch){
 const key=(i,j,k)=>i+2048*(j+2048*k);
 const cells=new Set(points.map(p=>key(p.i,p.j,p.k)));
 const verts=[],faces=[],wet=[],ids=new Map(),links=[],sources=[];
 for(const c of points){
  const origin=[c.i,c.j,c.k];
  for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
   const near=origin.slice();near[axis]+=side;
   if(cells.has(key(...near)))continue;
   const face=[];
   for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
    const q=origin.slice();
    if(side===1)q[axis]++;
    q[(axis+1)%3]+=a;q[(axis+2)%3]+=b;
    const id=key(...q);
    if(!ids.has(id)){
     ids.set(id,wet.length);wet.push(c.wet);links.push(new Set());
     verts.push(q[0]*pitch,q[1]*pitch,q[2]*pitch);
    }
    const index=ids.get(id);
    if(c.source)(sources[index]??=[]).push(c.source);
    face.push(index);
   }
   if(side<0)face.reverse();
   for(let a=0;a<4;a++){
    links[face[a]].add(face[(a+1)%4]);links[face[a]].add(face[(a+3)%4]);
   }
   faces.push(face[0],face[1],face[2],face[0],face[2],face[3]);
  }
 }
 let p=Float32Array.from(verts),next=new Float32Array(p.length);
 for(let step=0;step<4;step++){
  const gain=step===3?-.24:.55;
  for(let i=0;i<links.length;i++){
   const set=links[i];
   for(let d=0;d<3;d++){
    let mean=0;
    for(const n of set)mean+=p[3*n+d];
    next[3*i+d]=p[3*i+d]*(1-gain)+gain*mean/set.size;
   }
  }
  [p,next]=[next,p];
 }
 const g=new T.BufferGeometry();
 g.setIndex(faces);g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('moist',new T.Float32BufferAttribute(wet,1));g.computeVertexNormals();
 if(sources.length){g.userData.sources=sources;g.userData.rest=p.slice();}
 return g;
}

// Shared vertices recede with the adjoining exposed cells. The shadow
// caster and picking geometry use this same surface, including the soffit.
function updateSkin(g){
 const {sources,rest}=g.userData,{moist,normal,position}=g.attributes;
 for(let i=0;i<sources.length;i++){
  const group=sources[i];
  let saturation=0,wear=0,seat=Infinity;
  for(const c of group){
   saturation+=c.wet;wear+=c.wear;
   if(c.k*DX<=c.bed+.58*DX&&rest[3*i+1]<c.y)seat=Math.min(seat,c.bed);
  }
  moist.array[i]=saturation/group.length;
  const d=.44*DX*wear/group.length;
  for(let j=3*i;j<3*i+3;j++)position.array[j]=rest[j]-d*normal.array[j];
  // The smooth bed can be half a cell below a supported bottom corner.
  // Sink just the contact skirt, leaving the underside of the span alone.
  position.array[3*i+1]=Math.min(position.array[3*i+1],seat-.009);
 }
 moist.needsUpdate=position.needsUpdate=true;
}

// Deposit each packet's volume onto its eight surrounding nodes. Only
// dense clusters get an opaque interior. The same Gaussian grains remain
// visible at the edges and separate into spray during a throw.
function cluster(particles,pitch){
 const bins=new Map();
 for(const p of particles){
  const u=p.x/pitch-.5,v=p.y/pitch-.5,w=p.z/pitch-.5;
  for(let i=Math.floor(u);i<=Math.floor(u)+1;i++)for(let j=Math.floor(v);j<=Math.floor(v)+1;j++)
   for(let k=Math.floor(w);k<=Math.floor(w)+1;k++){
    const key=i+2048*(j+2048*k);
    let b=bins.get(key);
    if(!b){b={i,j,k,mass:0,wet:0};bins.set(key,b);}
    const mass=p.amount*(1-Math.abs(u-i))*(1-Math.abs(v-j))*(1-Math.abs(w-k));
    b.mass+=mass;b.wet+=mass*p.wet;
   }
 }
 const points=[];
 for(const c of bins.values())if(c.mass>.35*pitch**3){c.wet/=c.mass;points.push(c);}
 return skin(points,pitch);
}

const vs=`attribute float moist;
varying vec3 wp,n,local;varying float wet;
void main(){
 local=position;wp=(modelMatrix*vec4(position,1.)).xyz;
 n=normal;wet=moist;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;
const fs=light+`
varying vec3 wp,n,local;varying float wet;
void main(){
 vec3 N=normalize(n);
 vec3 weights=pow(abs(N),vec3(4.));weights/=dot(weights,vec3(1.));
 vec4 grain=texture(detail,turn*local.xz*1.43)*weights.y+
  texture(detail,turn*local.zy*1.43)*weights.x+texture(detail,turn*local.xy*1.43)*weights.z;
 vec2 b=local.xz+vec2(.49,.85)*local.y;
 float dust=texture(detail,b*3.77+.3).a;
 float grit=.37*(grain.a-.5)+.29*(dust-.5)+.196*(texture(detail,b*.72+.13).a-.5);
 float mineral=smoothstep(.86,1.,texture(detail,transpose(turn)*b*.56).a)*.26;
 float mottle=fb(b*1.27);
 float damp=smoothstep(.08,.99,wet+.115*(mottle-.5));
 vec3 base=mix(vec3(.865,.749,.597),vec3(.617,.449,.306),damp);
 base+=vec3(1.,.96,.84)*(.105*(mottle-.5)+grit*(1.-.24*damp)-mineral+.11*(grain.r-.5)+.19*smoothstep(.89,1.,grain.a));
 vec3 micro=normalize(N+.17*vec3(grain.g-.5,dust-.5,grain.b-.155));
 float lit=shade(wp,N);
 vec3 V=normalize(cameraPosition-wp);
 vec3 c=illuminate(base,micro,lit)+vec3(1.,.92,.78)*pow(sat(dot(normalize(V+sun),micro)),68.)*lit*(.05+.21*damp);
 gl_FragColor=vec4(c,1.);
}`;

export function sandVolumes(scene,uniforms,hands){
 const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:vs,fragmentShader:fs});
 const meshes=Array.from({length:3},()=>{
  const m=new T.Mesh(new T.BufferGeometry(),material);
  m.visible=false;scene.add(m);return m;
 });
 const [packed,held,falling]=meshes;
 function replace(m,g){
  const proxy=m.userData.proxy;
  m.visible=proxy.visible=!!g?.attributes.position.count;
  if(g){m.geometry.dispose();m.geometry=proxy.geometry=g;}
 }
 let rev=-1,moisture=-1,grip=null,airPitch=DX;
 function update(){
  const h=hands.grip;
  if(rev!==hands.packed.revision){
   rev=hands.packed.revision;
   const points=Array.from(hands.packed.cells.values(),c=>({i:c.i-hands.f.nx/2,j:c.k,k:c.j-hands.f.nz/2,wet:c.wet,source:c}));
   replace(packed,points.length?skin(points,DX):null);
   moisture=-1;
  }
  if(packed.visible&&moisture!==hands.packed.moistureRevision){
   moisture=hands.packed.moistureRevision;updateSkin(packed.geometry);
  }
  if(grip!==h){
   if(grip)airPitch=grip.packed?DX:grip.r*.19;
   grip=h;
   replace(held,h?cluster(h.particles,h.packed?DX:h.r*.19):null);
  }
  if(h)held.position.set(h.x,h.y,h.z);
  if(hands.grains.length>5){
   const parts=hands.grains.filter(p=>p.fromGrip);
   replace(falling,parts.length>5?cluster(parts,airPitch):null);
  }else if(falling.visible)replace(falling,null);
 }
 return {meshes,packed,update};
}
