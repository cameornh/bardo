const {max}=Math;
const wingVein=[.128,.069,.032];

// Coupled fore and hind wings share a stroke and fold over the abdomen.
export function pairedWings(s,wing,ellipse,out,line,marked,fine){
 for(const rear of [true,false]){
  const r=rear?.49:.68;
  const at=(t,y)=>wing(s,rear,(rear?-.055:0)+.042*t+y*(rear?.079:.09)*Math.sqrt(max(0,4*t*(1-t))),t*r);
  // A continuous membrane spans each pair of veins. Its two
  // covariance axes follow the stroke, including on a folded wing.
  const q=at(.5,0),u=at(1,0),v=at(.5,1);
  const e=ellipse(out,...q,...u.map((x,i)=>x-q[i]),...v.map((x,i)=>x-q[i]),.05,
   .116,.091,.068,.62,.46,0,.2,0,.21);
  if(e){e.micro=true;e.materialId='insect-wing';}
  if(marked)for(const f of fine?[-1,.12,1]:[1]){
   let last=at(0,0);
   for(let k=1;k<=8;k++){
    const end=at(k/8,f);
    line(last,end,f===1?.0048:.0024,wingVein,.63);last=end;
   }
  }
  if(fine){
   line(at(.36,.12),at(.56,-1),.003,wingVein);
   line(at(.56,.12),at(.65,1),.003,wingVein);
   line(at(.67,.12),at(.8,-1),.003,wingVein);
  }
 }
}
