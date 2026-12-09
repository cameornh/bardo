// Independent pixel-space reference. Pixel centres use integer indices, bottom-left origin.
const diagonal=Math.SQRT1_2;
const ring=[[1,0],[diagonal,diagonal],[0,1],[-diagonal,diagonal],[-1,0],[-diagonal,-diagonal],[0,-1],[diagonal,-diagonal]];
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(a,s)=>a.map(v=>v*s);
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function smooth(lo,hi,v){const t=clamp((v-lo)/(hi-lo),0,1);return t*t*(3-2*t);}

function wanderNoise(x,y){
 const ix=Math.floor(x),iy=Math.floor(y);
 function knot(i,j){
  let h=Math.imul(i,1597334677)^Math.imul(j,3812015801);
  h=Math.imul(h^(h>>>16),2246822519);
  h^=h>>>13;
  return [((h&255)-((h>>>8)&255))/255,(((h>>>16)&255)-(h>>>24))/255];
 }
 const wx=smooth(0,1,x-ix),wy=smooth(0,1,y-iy);
 return mix(mix(knot(ix,iy),knot(ix+1,iy),wx),mix(knot(ix,iy+1),knot(ix+1,iy+1),wx),wy);
}

function edgeWander(x,y){
 const broad=wanderNoise((.8*x-.6*y)/18+17,(.6*x+.8*y)/18-31);
 const fine=wanderNoise((12*x+5*y)/97.5-43,(-5*x+12*y)/97.5+59);
 const v=broad.map((n,i)=>2.1*n+.85*fine[i]);
 return scale(v,1/Math.sqrt(1+dot(v,v)));
}

export function blendPixel(pixels,width,height,x,y,radius,strength,pixelRatio=1,rounding=1,wander=1) {
 const index=4*(y*width+x), original=Array.from(pixels.subarray(index,index+3));
 if(!strength)return original;
 function sample([offsetX,offsetY]){
  const px=clamp(x+offsetX,0,width-1),py=clamp(y+offsetY,0,height-1);
  const ix=Math.floor(px),iy=Math.floor(py),nextX=Math.min(width-1,ix+1),nextY=Math.min(height-1,iy+1);
  const read=(i,j,c)=>pixels[4*(j*width+i)+c]/255;
  return [0,1,2].map(c=>(1-(py-iy))*((1-(px-ix))*read(ix,iy,c)+(px-ix)*read(nextX,iy,c))+
   (py-iy)*((1-(px-ix))*read(ix,nextY,c)+(px-ix)*read(nextX,nextY,c)));
 }
 const sites=ring.map(p=>scale(p,radius)), colors=sites.map(sample);
 let span=0,pair=0;
 for(let i=0;i<4;i++){
  const d=minus(colors[i+4],colors[i]),s=dot(d,d);
  if(s>span){span=s;pair=i;}
 }
 if(span<.0144)return original;
 const axis=scale(minus(colors[pair+4],colors[pair]),1/span), middle=mix(colors[pair],colors[pair+4],.5);
 const signed=color=>dot(minus(color,middle),axis);
 const mask=colors.map(c=>signed(c)>0),inside=mask.filter(Boolean).length;
 const crossings=sites.map((_,i)=>i).filter(i=>mask[i]!==mask[(i+1)%8]);
 if(inside<2||inside>6||crossings.length!==2)return original;
 function fit(i){
  let a=sites[i],b=sites[(i+1)%8],sa=signed(colors[i]),sb=signed(colors[(i+1)%8]);
  for(let n=0;n<3;n++){
   const p=mix(a,b,.5),s=signed(sample(p));
   if((s>0)===(sa>0)){a=p;sa=s;}else{b=p;sb=s;}
  }
  const p=mix(a,b,Math.abs(sa)/Math.max(.00001,Math.abs(sa)+Math.abs(sb)));
  const [px,py]=p;
  const gradient=[signed(sample([px+1,py]))-signed(sample([px-1,py])),
                  signed(sample([px,py+1]))-signed(sample([px,py-1]))];
  const size=Math.hypot(...gradient);
  return {p,size,n:scale(gradient,1/(size||1))};
 }
 const [a,b]=crossings.map(fit),sharpness=Math.min(a.size,b.size);
 const alignment=clamp(dot(a.n,b.n),-1,1);
 if(sharpness<.24||alignment<-.6)return original;
 const turn=dot(minus(b.p,a.p),minus(a.n,b.n))>=0?1:-1;
 const da=-dot(a.p,a.n),db=-dot(b.p,b.n),d=turn*Math.min(turn*da,turn*db);
 const k=radius*Math.min(1.6,1.35*(1-alignment)),h=Math.max(0,1-Math.abs(da-db)/Math.max(.0001,k));
 const widthK=Math.max(.25,k),g=mix(a.n,b.n,smooth(-widthK,widthK,turn*(da-db)));
 const normalStep=scale(g,1/Math.max(dot(g,g),.22));
 const bend=edgeWander((x+.5-normalStep[0]*d)/pixelRatio,(y+.5-normalStep[1]*d)/pixelRatio);
 const raw=strength*rounding,corner=raw<=1?raw:1+.35*(1-Math.exp(1-raw));
 const high=smooth(1,2,strength);
 const ambiguity=Math.max(...colors.map((c,i)=>{
  const err=minus(c,colors[pair+(mask[i]?4:0)]);
  return dot(err,err)/span;
 }));
 const drift=.35*radius*dot(bend,g)*strength*wander*(1-high+high*smooth(-.1,.9,alignment));
 let displacement=(-turn*.25*k*h*h*corner+drift)*(1-high*smooth(.06,.30,ambiguity))*smooth(.24,.54,sharpness)*smooth(.12,.30,Math.sqrt(span));
 if(strength>1||rounding>1||wander>1){
  const reach=.48*radius/Math.max(1,Math.hypot(...normalStep));
  displacement=clamp(displacement,-reach,reach);
 }
 const offset=displacement*(1-smooth(.25,1.25,Math.abs(d)-Math.abs(displacement)));
 if(Math.abs(offset)<.005)return original;
 return sample(scale(normalStep,offset)).map(v=>Math.round(v*255));
}

// Display-space opponent colour reference, independent of contour fitting.
export function colorPixel(pixels,w,h,x,y,{pigment=0,pigmentRadius=3,saturation=1,warmth=0}={}){
 const weights=[.2126,.7152,.0722],at=(i,j,c)=>pixels[4*(j*w+i)+c]/255;
 const center=[0,1,2].map(c=>at(x,y,c)),light=dot(center,weights);
 const chroma=center.map(v=>v-light),sum=[0,0,0];
 let mass=0;
 if(pigment){
  ring.forEach(([dx,dy],i)=>{
   const r=pigmentRadius*(i%2?1:.59),px=clamp(x+dx*r,0,w-1),py=clamp(y+dy*r,0,h-1);
   const ix=Math.floor(px),iy=Math.floor(py),fx=px-ix,fy=py-iy,x1=Math.min(w-1,ix+1),y1=Math.min(h-1,iy+1);
   const other=[0,1,2].map(c=>(1-fy)*((1-fx)*at(ix,iy,c)+fx*at(x1,iy,c))+fy*((1-fx)*at(ix,y1,c)+fx*at(x1,y1,c)));
   const l=dot(other,weights),weight=1/(1+90*(l-light)**2);
   for(let c=0;c<3;c++)sum[c]+=weight*(other[c]-l);
   mass+=weight;
  });
 }
 const tint=[.106,.008,-.145],gray=dot(tint,weights);
 const result=chroma.map((v,c)=>{
  const mix=pigment*Math.min(1,mass/4);
  return saturation*((1-mix)*v+mix*sum[c]/Math.max(.00001,mass))+(tint[c]-gray)*warmth*4*light*(1-light);
 });
 let gamut=1;
 for(const c of result)if(c!==0)gamut=Math.min(gamut,(c>0?1-light:light)/Math.abs(c));
 return result.map(c=>Math.round(255*(light+gamut*c)));
}
