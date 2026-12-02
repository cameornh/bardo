// CPU reference in display RGB. Pixels follow WebGL's bottom-left origin.
export function blendPixel(pixels, width, height, x, y, radius, strength) {
 const weights = [.299,.587,.114];
 const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
 function read(px,py) {
  px = clamp(px,0,width-1); py = clamp(py,0,height-1);
  const ix = Math.floor(px), iy = Math.floor(py), fx = px-ix, fy = py-iy;
  const at = (i,j,c) => pixels[(Math.min(j,height-1)*width + Math.min(i,width-1))*4+c]/255;
  return weights.map((_,c) => (1-fy)*((1-fx)*at(ix,iy,c)+fx*at(ix+1,iy,c))+
   fy*((1-fx)*at(ix,iy+1,c)+fx*at(ix+1,iy+1,c)));
 }
 const center = read(x,y), left = read(x-1,y), below = read(x,y-1);
 const dx = read(x+1,y).map((v,c)=>v-left[c]), dy = read(x,y+1).map((v,c)=>v-below[c]);
 const dot = (a,b) => weights.reduce((sum,w,c)=>sum+w*a[c]*b[c],0);
 const xx = dot(dx,dx), yy = dot(dy,dy), xy = dot(dx,dy);
 const k = .83/(xx+yy+.003);
 const sample = (i,j) => read(x+radius*.55*((1-k*xx)*i-k*xy*j),
  y+radius*.55*((1-k*yy)*j-k*xy*i)).map((v,c)=>v-center[c]);
 const shift = [0,0,0];
 let total = 0;
 for (const i of [-1,1]) for (const j of [-1,1]) {
  const values = [sample(i,0),sample(0,j),sample(i,j),sample(1.65*i,1.65*j),
   read(x+i,y).map((v,c)=>v-center[c]),read(x,y+j).map((v,c)=>v-center[c])];
  const mean = [0,0,0];
  let variance = 0;
  for(let c=0;c<3;c++){
   let second = 0;
   for(let n=0;n<6;n++){
    const w = (n===2?1.5:n>=4?.75:1)/7;
    mean[c] += w*values[n][c]; second += w*values[n][c]**2;
   }
   variance += weights[c]*(second-mean[c]**2);
  }
  const w = (1+900*Math.max(0,variance))**-2;
  total += w;
  for(let c=0;c<3;c++) shift[c] += w*mean[c];
 }
 const contrast = Math.max(...shift.map(v=>Math.abs(v/total)));
 const t = clamp((contrast-.11)/.20,0,1);
 return center.map((v,c)=>Math.round(255*(v+strength*(1-t*t*(3-2*t))*shift[c]/total)));
}
