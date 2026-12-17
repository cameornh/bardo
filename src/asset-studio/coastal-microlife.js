import {drawSmallBed} from './coastal-small-bed.js';
import {Frustum,Matrix4,Sphere,Vector3} from 'three';
import {drawAggregates} from './coastal-aggregates.js';
import {waterSites} from './coastal-microhabitat.js';

const glass=[.48,.76,.74],ivory=[.9,.81,.54],honey=[.79,.39,.045],umber=[.24,.084,.017];
const brown=[.088,.038,.012],rust=[.64,.093,.043];
const {sin,cos,PI}=Math;

// Local coordinates are fractions of the real span, even on a survey jump.
function anatomy(p,t,stroke){
 const phase=p.phase,beat=t+phase;
 switch(p.s.pool){
  case 'plankton':{
   // Antennules lead a segmented thorax, paddles and forked caudal rami.
   for(const side of [-1,1]){
    let x=-.21,y=side*.038;
    for(let i=1;i<=7;i++){
     const u=i/7,nx=-.21-.19*sin(2.1*u)+.28*u*u,ny=side*(.038+.31*u+.02*u*sin(2*beat));
     stroke(x,y,nx,ny,.011-.006*u,ivory);
     if(i>2)stroke(nx,ny,nx-.027,ny+side*.044,.003,glass);
     x=nx;y=ny;
    }
    for(let i=0;i<5;i++){
     const a=-.13+.053*i,b=.07+.037*sin(beat*5+i*.73);
     stroke(a,side*.052,a+b,side*.13,.011,glass);
     stroke(a+b,side*.13,a+b+.054,side*.17,.006,ivory);
    }
    for(let i=0;i<3;i++)stroke(.349,.018*side,.47-.02*i,side*(.033+i*.032),.0045,ivory);
   }
   stroke(-.235,0,.045,0,.095,glass,.53);
   for(let i=0;i<7;i++){
    const x=-.074+i*.061;
    stroke(x,0,x+.053,0,.087-i*.011,i<4?[.28,.54,.48]:ivory,.16);
   }
   stroke(-.196,0,-.078,0,.037,honey,.18,.083);
   stroke(-.244,0,-.234,0,.026,rust,0,.062);
   stroke(-.244,0,-.234,0,.014,brown,0,.084);
   break;
  }
  case 'swaleLarvae':{
   let x=-.42,y=0;
   for(let i=1;i<=14;i++){
    const u=i/14,nx=-.42+.84*u,ny=.15*sin(u*PI*1.53)*(.85+.28*sin(beat*2.9+5*u));
    stroke(x,y,nx,ny,.031+.007*sin(PI*u),i%2?rust:[.45,.043,.022],.12);
    if(i===2||i===14)for(const d of [-1,1])stroke(x,y,x+.018,y+d*.069,.008,honey);
    x=nx;y=ny;
   }
   stroke(-.46,-.026,-.414,0,.034,brown);
   for(const d of [-1,1])stroke(-.451,-.024,-.486,-.045+d*.016,.006,umber);
   break;
  }
 }
}

export function drawMicroLife({land,eco,eye,bed,time,level,pixels,camera},rows,ellipsoid,record){
 if(!eco?.foodAt||!eye)return;
 const patches=[];
 let frustum,bounds;
 function emit(p){
  const {s,x,z}=p;
  const y=s.bed?bed.height(x,z):p.y;
  if((s.animal||s.pool==='bedDiatoms')&&y>=(level??land.climate.seaLevelOffset)-.01)return;
  const dist=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
  if(dist>.49)return;
  const size=p.size;
  const width=size*pixels/Math.max(.03,dist);
  if(width<.65)return;
  if(s.aggregate||s.animal){
   if(camera?.isPerspectiveCamera){
    if(!frustum){
     camera.updateWorldMatrix(true,false);
     frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
     bounds=new Sphere();
    }
    bounds.center.set(x,y,z);bounds.radius=size*.85;
    if(!frustum.intersectsSphere(bounds))return;
   }
   if(s.aggregate){
    patches.push({p,width});
    return;
   }
  }
  const start=rows.length;
  if(s.animal){
   drawSmallBed(p,time,bed,width,rows,ellipsoid);
   record({speciesId:s.id,commonName:s.name,scientific:s.scientific,state:s.form},start,rows.length);
   return;
  }
  const a=s.bed?p.yaw:.32*sin(p.phase+time*.37);
  const X=s.bed?new Vector3(cos(a),0,sin(a)):new Vector3(cos(a),sin(a),0);
  const Y=s.bed?new Vector3(sin(a),0,-cos(a)):new Vector3(-sin(a),cos(a),0);
  const Z=s.bed?new Vector3(0,1,0):new Vector3(0,0,1);
  const center=new Vector3(x,y,z);
  if(s.bed)center.y+=size*.055;
  function stroke(u,v,U,V,r,c,soft=.08,h=0){
   const pos=center.clone().addScaledVector(X,size*(u+U)/2).addScaledVector(Y,size*(v+V)/2).addScaledVector(Z,h*size);
   if(s.bed)pos.y+=bed.height(pos.x,pos.z)-y;
   const A=X.clone().multiplyScalar(U-u).addScaledVector(Y,V-v);
   const B=Z.clone().cross(A).normalize().multiplyScalar(r*size);
   A.multiplyScalar(size*(.5+.45*Math.min(.6,r/A.length())));
   const e=ellipsoid(rows,pos.x,pos.y,pos.z,A.x,A.y,A.z,B.x,B.y,B.z,1,...c,1,soft,1,.48,0,0,0);
   if(e){e.bedAligned=true;e.micro=true;}
  }
  if(width<10)stroke(-.29,0,.29,0,s.bed?.039:.12,s.swale?rust:glass,.49);
  else anatomy(p,time,stroke);
  record({speciesId:s.id,commonName:s.name,state:s.form},start,rows.length);
 }
 waterSites(land,eco,eye,time,emit,null,level);
 if(patches.length)drawAggregates(patches,bed,time,rows,ellipsoid,record);
}
