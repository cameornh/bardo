// Dimensions in millimetres, +x towards the nose. The head transform is
// shared by the fur surface, pinnae, eyes and vibrissae. Only pose depends
// on the animal clock. Projected size limits small strokes at a distance.
const forward=[1,0,0],up=[0,1,0];
const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]);
const unit=v=>{const length=Math.hypot(...v);return v.map(x=>x/length);};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const paw=[.686,.445,.371],ivory=[.782,.731,.638],sable=[.257,.16,.089];
const paleHair=[.574,.503,.422],darkHair=[.327,.245,.17];
export function mouseHead(a,time=a.stride?.time??0){
 const phase=a.phase??0,seed=a.rank??.5;
 const held=!!a.carried,eating=a.state==='eating seeds'||a.state==='eating cricket';
 const running=a.state==='escaping'||a.state==='stalking';
 const moving=!held&&!eating&&!(a.rest>0)&&a.state!=='resting'&&a.state!=='sheltering';
 const t=time+seed*9,breath=Math.sin(t*9.2),stride=moving?Math.sin(phase):0;
 const lift=a.stride?0:held?0:moving?(running?2.45:1.1)*(1-Math.cos(2*phase)):.33*breath;
 const skull=[22+(running?1:0),lift+(eating?18.3:held?22:moving?20.6:23.2)+.45*Math.sin(t*11),0];
 const rest=eating?-.49+.058*Math.sin(t*26):held?-.32:moving?-.205+.06*stride:-.085+.074*Math.sin(5*t);
 const weight=a.gazeWeight||0;
 const yaw=Math.max(-1.06,Math.min(1.06,(a.gazeYaw||0)*weight));
 const angle=rest+weight*Math.max(-.35,Math.min(.48,a.gazePitch||0))*(eating?.16:1);
 const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(angle),sp=Math.sin(angle);
 const lateral=[-s,0,c],f=[c*cp,sp,s*cp],u=[-c*sp,cp,-s*sp];
 const face=(x,y,z)=>add(add(add(skull,f,x),u,y),lateral,z);
 return {f,u,face,skull,yaw,cp,sp,lateral,lift,t,seed,phase,held,eating,moving,running};
}

export function mouseLandmarks(a){
 const {face,skull}=mouseHead(a);
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),pitch=a.stride?.pitch??0;
 const cp=Math.cos(pitch),sp=Math.sin(pitch);
 function world([x,y,z]){
  const f=x*cp-y*sp;
  return {x:a.x+.001*(c*f-s*z),y:a.y+.001*(sp*x+cp*y),z:a.z+.001*(s*f+c*z)};
 }
 return {eye:world(face(5.15,2.05,0)),head:world(skull),nose:world(face(20.62,-2.69,0))};
}

export function drawBeachMouse(a,base,bed,time,pixels,alpha,out,oval){
 const c=Math.cos(a.yaw),s=Math.sin(a.yaw),rig=a.stride;
 const {f,u,face,skull,yaw,cp:fc,sp:fs,lateral,lift,t,seed,phase,held,eating,moving,running}=mouseHead(a,rig?.time??time);
 const vector=([x,y,z],k)=>[(x*c-z*s)*k*.001,y*k*.001,(x*s+z*c)*k*.001];
 const ground=(x,z)=>bed?.height?1000*(bed.height(a.x+.001*(c*x-s*z),a.z+.001*(s*x+c*z))-base):0;
 // Fit a plane to the two contact regions. Keep the torso and face in
 // one frame even on a dune. Paws and the tail follow local relief.
 const pitch=rig?.pitch??(held?0:Math.atan(Math.max(-.75,Math.min(.75,(ground(23,0)-ground(-23,0))/46))));
 const cp=Math.cos(pitch),sp=Math.sin(pitch);
 const floor=(x,z)=>(ground(x*cp,z)-x*sp)/cp;
 const tilt=([x,y,z])=>[cp*x-sp*y,sp*x+cp*y,z];
 const gait=(rear,side)=>phase+(rear?Math.PI:0)+(side>0?(running?.58:Math.PI):0);
 const local=q=>{
  const dx=1000*(q.x-a.x),dy=1000*(q.y-base),dz=1000*(q.z-a.z),forward=c*dx+s*dz;
  return [forward*cp+dy*sp,dy*cp-forward*sp,c*dz-s*dx];
 };
 const limb=(rear,side)=>rig?.feet[(side>0?2:0)+(rear?0:1)];
 const reach=(rear,side)=>rig?Math.max(-12,Math.min(12,local(limb(rear,side))[0]-(rear?-20:17))):moving?Math.cos(gait(rear,side))*(running?10:7):0;
 const frame=[skull[0],skull[1],fc,fs],pose=[lift,seed,Math.min(1,pixels/92),reach(true,1)];
 function shape(name,type,at,d,v,l,h,w,col,rough=.63,extra=0){
  const [x,y,z]=vector(tilt(at),1);
  const row=oval(out,a.x+x,base+y,a.z+z,...vector(tilt(d),l),...vector(tilt(v),h),w/h,...col,alpha,.04,0,rough);
  if(row){
   row.micro=true;
   row.mouse={name,tag:[type,extra,type===0?yaw:seed,-10],frame,pose};
  }
 }
 function link(name,p,q,r,color,type=1,extra=0,width=r){
  const delta=add(q,p,-1),length=Math.hypot(...delta);
  if(length<.001)return;
  const d=delta.map(x=>x/length),v=unit(cross(cross(d,Math.abs(d[1])>.95?forward:up),d));
  shape(name,type,add(p,delta,.5),d,v,length*.5+(type===3?1:.53)*r,r,width,color,.66,extra);
 }
 // Each side of the coat follows its own hind leg through a stride.
 shape('coat',0,[3,20+lift,0],forward,up,43,20.5,18.2+6*Math.abs(Math.sin(yaw)),sable,.84,reach(true,-1));
 const close=pixels>=42,macro=pixels>=108;
 for(const side of [-1,1]){
  const back=running?.55:.16+.062*Math.cos(8*t+side);
  const v=unit(add(add(u,f,-back),lateral,.30*side));
  const normal=unit(add(f,lateral,1.47*side));
  // Local +z points out of the bowl on both ears.
  const across=unit(cross(v,normal));
  shape('pinna',2,face(-5-3*back,11.1,side*9.5),across,v,5.95,7.7,2.18,sable,.69,side);
  if(pixels>=13){
   const eyeAxis=unit(add(f,lateral,-.435*side));
   const eyeUp=unit(cross(cross(eyeAxis,u),eyeAxis));
   shape('eye',1,face(5.15,2.05,side*9.48),eyeAxis,eyeUp,3.23,2.92,2.09,[.008,.005,.004],.13);
  }
  if(macro)for(let j=0;j<6;j++){
   const sweep=(j-2.5)*.29+.12*Math.sin(13*t+side);
   let p=face(16.6,-3.9+.37*j,side*4.05);
   const length=12.2+6*Math.sin(j*.58)+seed*1.1;
   for(let k=1;k<=3;k++){
    const r=k/3;
    const q=face(16.6+length*r*(sweep-.24*r),-3.9+.37*j+r*((j-2.5)*2.2+1.7*r),side*(4.05+length*r*(1-.22*sweep*sweep)));
    link('whisker',p,q,.087-.014*k,j%3?paleHair:darkHair);
    p=q;
   }
  }
  if(pixels<18)continue;
  for(const rear of [true,false]){
   const step=reach(rear,side),swing=Math.max(0,Math.sin(gait(rear,side)));
   const x=(rear?-20:17)+step,z=side*(rear?11.5:7.3);
   const y=held?-4.6+side*1.1:Math.max(-6,Math.min(6,floor(x,z)))+1.55+(moving?swing*(running?6:4):0);
   const toe=rear?9.3:4.45;
   const joint=limb(rear,side);
   const heel=joint?local(joint):[x,y,z];
   const elbow=joint?local({x:joint.kx,y:joint.ky,z:joint.kz}):[rear?-23+step*.58:13+step*.45,Math.max(y+2.7,(rear?8.4:9)+lift),z];
   const hip=joint?local({x:joint.hx,y:joint.hy,z:joint.hz}):[11,16+lift,side*6.2];
   if(!rear)link('limb',hip,elbow,3.1,ivory);
   const feeding=eating&&!rear&&!held;
   const wrist=feeding&&!joint?face(16,-8.2,side*3.1):heel;
   link('ankle',elbow,wrist,rear?2.34:1.81,ivory);
   const contact=joint&&(joint.plant||feeding);
   const tip=feeding&&!joint?face(19,-6.3,side*2.2):contact?
    local({x:joint.x+.001*toe*Math.cos(joint.yaw),y:joint.y-.00026,z:joint.z+.001*toe*Math.sin(joint.yaw)}):
    add(heel,[held?.63*toe:toe,held?-5:-.26,side*.6]);
   link('foot',wrist,tip,1.35,paw,1,0,rear?2.46:1.91);
   if(close)for(let j=-1;j<=1;j++){
    const start=add(tip,[-1.7,0,j*.95]);
    const end=add(tip,[3.65-.69*Math.abs(j),held?-1.8:-.55,j*2.11]);
    link('digit',start,end,.57,paw);
   }
  }
 }
 if(pixels>=13)shape('nose',4,face(20.62,-2.69,0),f,u,1.33,1.21,1.89,[.412,.192,.154],.38);
 // Smoothly taper a pale, furred tail from the underside of the rump.
 // Its dorsal stripe varies between animals. Release the tip when held.
 const count=rig?pixels>14?rig.tail.nodes.length:3:close?14:pixels>14?7:3;
 let prev=[-34,15+lift,0];
 for(let i=1;i<=count;i++){
  const r=i/count,dx=held?24+14*(1-r):53;
  const x=-34-dx*r,z=r*(9*Math.sin(4.4*r+seed*6)+5*Math.sin(phase-3*r));
  const free=1.38+(14+lift)*(1-r)**3+(running?5:1.1)*Math.sin(r*Math.PI);
  // A steep step beyond the haunch can lift the tail, but must not
  // stretch a few millimetres of tail into a vertical column.
  const y=held?15-52*r**1.32:Math.min(prev[1]+prev[0]-x,Math.max(free,floor(x,z)+1.53-r*.66));
  const q=rig?local(rig.tail.nodes[Math.round(r*rig.tail.nodes.length)-1]):[x,y,z];
  link('tail',prev,q,1.82-1.13*(r-.5/count),ivory,3,r);
  prev=q;
 }
}
