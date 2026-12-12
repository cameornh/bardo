// Four-connected components in the presented RGB image. Tolerance is the
// largest allowed difference in any one 8-bit display channel, per edge.
export class ColorPatches {
 resize(w,h){
  if(w===this.width&&h===this.height)return;
  this.width=w;this.height=h;
  const n=w*h;
  this.labels=new Uint32Array(n);
  this.parent=new Uint32Array(n+1);this.area=new Uint32Array(n+1);
  this.runIds=new Uint32Array(n);this.runData=null;this.rows=null;
  this.runHeight=0;
  this.left=new Int32Array(w);this.secondLeft=new Int32Array(w);
 }
 build(rgb,w,h,tolerance){
  this.resize(w,h);
  const {labels,parent,area,left,secondLeft}=this;
  let count=0;
  function root(id){
   while(parent[id]!==id){parent[id]=parent[parent[id]];id=parent[id];}
   return id;
  }
  function alike(a,b){
   return Math.abs(rgb[a]-rgb[b])<=tolerance&&Math.abs(rgb[a+1]-rgb[b+1])<=tolerance&&Math.abs(rgb[a+2]-rgb[b+2])<=tolerance;
  }
  for(let y=0,p=0;y<h;y++){
   let run=0;
   for(let x=0;x<w;x++,p++){
    const i=p*4,across=x>0&&alike(i,i-4),above=y>0&&alike(i,i-4*w);
    if(!across){
     if(above)run=labels[p-w];
     else{run=++count;parent[run]=run;}
    }else if(above&&run!==labels[p-w]){
     const a=root(run),b=root(labels[p-w]);
     run=Math.min(a,b);parent[Math.max(a,b)]=run;
    }
    labels[p]=run;
   }
  }
  area.fill(0,0,count+1);
  for(let i=1;i<=count;i++)parent[i]=root(i);
  let runs=h;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x,id=parent[labels[i]];labels[i]=id;area[id]++;
   if(x&&id!==labels[i-1])runs++;
  }
  const needed=Math.ceil(runs/w);
  if(needed>this.runHeight){
   this.runHeight=Math.min(h,2**Math.ceil(Math.log2(needed)));
   this.runData=new Uint32Array(4*w*this.runHeight);
  }

  // Store one description per horizontal run. The two nearest different
  // regions in each direction suffice regardless of how long a run is.
  let runIndex=0;
  const absent=-1;
  for(let y=0;y<h;y++){
   const row=y*w;
   let last=absent,next=absent,third=absent;
   for(let x=0;x<w;){
    const id=labels[row+x],start=x;
    while(++x<w&&labels[row+x]===id){}
    left[start]=last;
    secondLeft[start]=next>=0&&labels[row+next]===id?third:next;
    third=secondLeft[start];next=last;last=x-1;
   }
   last=next=third=absent;
   for(let x=w-1;x>=0;){
    const end=x,id=labels[row+x];
    while(--x>=0&&labels[row+x]===id){}
    const start=x+1,l=left[start],ll=secondLeft[start],r=last;
    const rr=next>=0&&labels[row+next]===id?third:next;
    const slot=4*runIndex;
    this.runData[slot]=id;
    this.runData[slot+1]=(l+1)|((ll+1)<<16);
    this.runData[slot+2]=(r+1)|((rr+1)<<16);
    this.runData[slot+3]=Math.min(255,Math.ceil(8*Math.log2(1+area[id])));
    this.runIds.fill(runIndex++,row+start,row+end+1);
    third=rr;next=r;last=start;
   }
  }
  return this;
 }

 // CPU reference and fallback for the integer render target. The live GPU
 // expands these same runs and constructs the contour normals in parallel.
 expand(){
  const {width:w,height:h,labels,runData,runIds}=this;
  const rows=this.rows??=new Uint32Array(4*w*h);
  const encode=d=>Math.abs(d)<=120?d+128:0;
  for(let y=0;y<h;y++){
   const row=y*w,upper=Math.min(h-1,y+2)*w,lower=Math.max(0,y-2)*w;
   for(let q=0;q<w;q++){
    const slot=4*runIds[row+q],id=runData[slot],size=runData[slot+3];
    const l=(runData[slot+1]&65535)-1,ll=(runData[slot+1]>>>16)-1;
    const r=(runData[slot+2]&65535)-1,rr=(runData[slot+2]>>>16)-1;
    const same=l>=0&&r>=0&&labels[row+l]===labels[row+r];
    const firstIsLeft=l>=0&&(r<0||q-l<=r-q);
    const a=firstIsLeft?l:r;
    const bl=firstIsLeft||same?ll:l,br=!firstIsLeft||same?rr:r;
    const b=bl>=0&&(br<0||q-bl<=br-q)?bl:br;
    const alt=same?(firstIsLeft?r:l):-1;
    const i=4*(row+q);
    rows[i]=id;
    rows[i+1]=a<0?0:labels[row+a];
    // An inward contour normal over a four-pixel footprint. Unlike the
    // direction to one raster pixel this is stable beside stair-step edges.
    const lo=Math.max(0,q-2),hi=Math.min(w-1,q+2);
    const tl=+(labels[upper+lo]===id),tr=+(labels[upper+hi]===id);
    const lowLeft=+(labels[lower+lo]===id),lowRight=+(labels[lower+hi]===id);
    const nx=tr+lowRight-tl-lowLeft+(labels[row+hi]===id)-(labels[row+lo]===id);
    const ny=tr+tl-lowRight-lowLeft+(labels[upper+q]===id)-(labels[lower+q]===id);
    rows[i+2]=(nx+3)|((ny+3)<<3);
    rows[i+3]=(size<<24)|((alt<0?0:encode(alt-q))<<16)|((b<0?0:encode(b-q))<<8)|(a<0?0:encode(a-q));
   }
  }
  return rows;
 }
}

export function smoothMinimum(a,b,k){
 if(k<=0)return Math.min(a,b);
 const h=Math.max(0,1-Math.abs(a-b)/k);
 return Math.min(a,b)-.25*k*h*h;
}
