import {shellFrame} from './barnacle-form.js';
import {drillHead,drillTip} from './oyster-drill.js';

// The last whorl is inflated at the entrance. Each earlier turn rises
// towards the apex, offset around the same oblique axis.
export function drillPose(a){
 const {pos,n,v,u}=shellFrame(a),L=a.len;
 const axis=u.clone().multiplyScalar(-.81).addScaledVector(n,.586).normalize();
 const top=axis.clone().cross(v).normalize();
 const body=pos(.09,.52,0);
 const whorls=[],flesh=[];
 const shell=(p,l,h,w)=>whorls.push({center:p,x:axis,y:top,z:v,l:l*L,h:h*L,w:w*L});
 shell(body,.316,.269,.268);
 let rise=.237,r=.178;
 for(let i=0;i<5;i++){
  const p=body.clone().addScaledVector(axis,rise*L).addScaledVector(v,r*.10*L);
  shell(p,.92*r,.94*r,r);
  rise+=1.03*r;r*=.61;
 }
 const fleshAt=(p,l,h,w)=>flesh.push({center:p,x:u,y:n,z:v,l:l*L,h:h*L,w:w*L});
 const head=drillHead(a);
 fleshAt(pos(.02,.117,0),.27+.156*a.feel,.079,.117);
 fleshAt(head,.104,.079,.085);
 const tentacles=[];
 for(const s of [-1,1]){
  const root=head.clone().addScaledVector(v,.035*s*L);
  const end=root.clone().addScaledVector(u,.16*a.feel*L)
   .addScaledVector(v,(s*.103+.033*Math.sin(a.sweep+s))*a.feel*L)
   .addScaledVector(n,.066*L*a.feel);
  tentacles.push({root,end,eye:root.clone().lerp(end,.38)});
 }
 return {whorls,flesh,head,tip:drillTip(a),tentacles,canal:pos(.96,.41,0)};
}

export function drawDrill(a,width,out,oval,span){
 const {whorls,flesh,head,tip,tentacles,canal}=drillPose(a),L=a.len;
 const clay=[.57+.19*a.rank,.395+.18*a.rank,.267+.16*a.rank];
 const skin=[.34,.216,.13];
 function part({center:p,x,z,l,h,w},color,id){
  const e=oval(out,p.x,p.y,p.z,x.x*l,x.y*l,x.z*l,z.x*w,z.y*w,z.z*w,h/w,...color,1,.066,a.wet,.49,0,0,0);
  if(e){e.micro=true;e.materialId=id;}
  return e;
 }
 function line(p,q,r,color,id){
  const start=out.length;
  span(out,p.x,p.y,p.z,q.x,q.y,q.z,r*L,...color,1,.068,a.wet,1,.51,0,0,0);
  for(let i=start;i<out.length;i++){out[i].micro=true;out[i].materialId=id;}
 }
 for(const e of flesh)part(e,skin,'animal-hide');
 for(let i=0;i<whorls.length;i++){
  const e=part(whorls[i],clay,'shell-calc');
  if(e&&width>5)e.relief=[9+Math.floor(a.rank*3),a.phase+.64*i,0,-11.25];
 }
 line(whorls[0].center,canal,.069,clay,'shell-calc');
 if(width<5)return;
 if(a.extension>0)line(head,tip,.022,skin,'animal-hide');
 for(const {root,end,eye} of tentacles){
  line(root,end,.012,skin,'animal-hide');
  part({...flesh[0],center:eye,l:L*.012,w:L*.013,h:L*.012},[.057,.034,.022],'fauna-eye-gloss');
 }
}
